// Weldwise cost engine. Pure functions: no page, no storage.
// Weld metal is computed in inches and pounds, then shown in the job's units.
// Pricing treats the hourly rate as what you charge. Materials and consumables
// are your cost, with their own markups. A comeback allowance adds labour only.

export const STEEL_LB_PER_IN3 = 0.283;
export const IN_PER_M = 39.37007874015748;
export const LB_PER_KG = 2.2046226218;

export const METALS = {
  steel: { label: 'Mild steel', lbPerIn3: 0.283 },
  stainless: { label: 'Stainless', lbPerIn3: 0.289 },
  aluminum: { label: 'Aluminum', lbPerIn3: 0.098 },
};

// Deposition rates are typical shop defaults for steel, not a procedure.
// Efficiency is the share of filler that stays in the weld (the rest is spatter and stubs).
export const PROCESSES = {
  MIG: { label: 'MIG (GMAW)', depositionLbPerHr: 8, efficiency: 0.95, wire: 'MIG wire' },
  FCAW: { label: 'Flux-core (FCAW)', depositionLbPerHr: 10, efficiency: 0.85, wire: 'Flux-core wire' },
  STICK: { label: 'Stick (SMAW)', depositionLbPerHr: 3, efficiency: 0.65, wire: 'Stick electrodes' },
  TIG: { label: 'TIG (GTAW)', depositionLbPerHr: 1.5, efficiency: 0.98, wire: 'TIG filler rod' },
};

export const PRESETS = {
  shop: { label: 'Shop', rate: '95', trip: '0' },
  mobile: { label: 'Mobile', rate: '125', trip: '200' },
};

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function parseNumber(raw) {
  if (raw == null) return NaN;
  const s = String(raw).trim().replace(',', '.');
  if (s === '') return NaN;
  return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
}

/** "6", "6.5", "1/4", "5/16", "6 1/2", "6-1/2". */
export function parseMixed(raw) {
  if (raw == null) return NaN;
  const s = String(raw).trim().replace(/-(?=\d+\/\d+)/, ' ');
  if (s === '') return NaN;
  let m = s.match(/^(\d+(?:\.\d+)?)$/) || s.match(/^(\.\d+)$/);
  if (m) return parseFloat(m[1]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return +m[2] === 0 ? NaN : +m[1] / +m[2];
  m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return +m[3] === 0 ? NaN : +m[1] + +m[2] / +m[3];
  return NaN;
}

const pos = (raw, fallback = 0) => {
  const v = parseNumber(raw);
  return isNum(v) && v >= 0 ? v : fallback;
};

/** Leg size to inches. Imperial is inches (fractions allowed). Metric is millimetres. */
export function parseLeg(raw, units) {
  if (raw == null) return NaN;
  let s = String(raw).trim().toLowerCase().replace(/[”″]/g, '"');
  if (s === '') return NaN;
  if (units === 'metric') {
    s = s.replace(',', '.').replace(/\s*(mm|millimetres|millimeters)$/i, '').trim();
    const v = parseNumber(s);
    return isNum(v) && v >= 0 ? v / 25.4 : NaN;
  }
  s = s.replace(/\s*(inches|inch|in)\.?$/i, '').replace(/"$/g, '').trim();
  const v = parseMixed(s);
  return isNum(v) && v >= 0 ? v : NaN;
}

/**
 * Weld length to inches.
 * Imperial accepts feet: 18 | 18' | 18' 6" | 18ft 6in | 216"
 * Metric accepts metres: 5.5 | 5,5 | 550cm | 5500mm
 */
export function parseRun(raw, units) {
  if (raw == null) return NaN;
  let s = String(raw).trim().toLowerCase();
  if (s === '') return NaN;
  if (units === 'metric') {
    s = s.replace(',', '.').replace(/\s+/g, '');
    const m = s.match(/^(\d*\.?\d+)(mm|cm|m)?$/);
    if (!m) return NaN;
    const v = parseFloat(m[1]);
    const metres = m[2] === 'mm' ? v / 1000 : m[2] === 'cm' ? v / 100 : v;
    return metres * IN_PER_M;
  }
  s = s
    .replace(/[’′]/g, "'").replace(/[”″]/g, '"')
    .replace(/\s*(feet|foot|ft)\.?/g, "'")
    .replace(/\s*(inches|inch|in)\.?/g, '"')
    .trim();
  let feet = 0, inches = 0;
  if (s.includes("'")) {
    const [ft, rest = ''] = s.split("'");
    feet = parseMixed(ft);
    const r = rest.replace(/"/g, '').trim();
    inches = r === '' ? 0 : parseMixed(r);
  } else if (s.endsWith('"')) {
    inches = parseMixed(s.slice(0, -1));
  } else {
    const t = s.split(/\s+/);
    if (t.length === 1) feet = parseMixed(t[0]);
    else if (t.length === 2 && t[1].includes('/')) feet = parseMixed(s);
    else if (t.length === 2) { feet = parseMixed(t[0]); inches = parseMixed(t[1]); }
    else if (t.length === 3) { feet = parseMixed(t[0]); inches = parseMixed(`${t[1]} ${t[2]}`); }
    else return NaN;
  }
  if (!isNum(feet) || !isNum(inches) || feet < 0 || inches < 0) return NaN;
  return feet * 12 + inches;
}

/** 95 → 0.95, 0.95 stays 0.95. Empty → fallback. Out of range → NaN. */
export function parseRatio(raw, fallback) {
  const s = String(raw ?? '').trim();
  if (s === '') return fallback;
  const v = parseNumber(s);
  if (!isNum(v) || v <= 0) return NaN;
  const ratio = v > 1 ? v / 100 : v;
  return ratio > 0 && ratio <= 1 ? ratio : NaN;
}

export function formatHours(hours) {
  if (!isNum(hours) || hours <= 0) return '0 min';
  const totalMin = Math.round(hours * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return h === 1 ? '1 h' : `${h} h`;
  return `${m} min`;
}

function blank(raw) {
  return String(raw ?? '').trim() === '';
}

/**
 * Equal-leg fillet: cross-section is leg² / 2.
 * Each pass is another bead of that leg. For a finished weld, passes should be 1.
 */
export function weldMetal(job) {
  const warnings = [];
  const units = job.units === 'metric' ? 'metric' : 'imperial';
  const proc = PROCESSES[job.process] || PROCESSES.MIG;
  const metal = METALS[job.metal] || METALS.steel;
  const legIn = parseLeg(job.leg, units);
  const lengthIn = parseRun(job.length, units);
  const passes = Math.max(1, Math.round(pos(job.passes, 1)));
  if (!blank(job.leg) && !isNum(legIn)) warnings.push('Check the leg size.');
  if (!blank(job.length) && !isNum(lengthIn)) warnings.push('Check the weld length.');
  if (!blank(job.passes) && !(pos(job.passes, NaN) >= 1)) warnings.push('Passes should be at least 1.');

  const deposition = (() => {
    const entered = parseNumber(job.deposition);
    if (blank(job.deposition)) return proc.depositionLbPerHr;
    if (!isNum(entered) || entered <= 0) { warnings.push('Check the deposition rate.'); return proc.depositionLbPerHr; }
    return units === 'metric' ? entered * LB_PER_KG : entered;
  })();
  const efficiency = parseRatio(job.efficiency, proc.efficiency);
  if (!isNum(efficiency)) warnings.push('Efficiency should be a percent, like 95, or a fraction, like 0.95.');

  const leg = isNum(legIn) ? legIn : 0;
  const length = isNum(lengthIn) ? lengthIn : 0;
  const areaIn2 = (leg * leg) / 2 * passes;
  const volumeIn3 = areaIn2 * length;
  const weightLb = volumeIn3 * metal.lbPerIn3;
  const eff = isNum(efficiency) ? efficiency : proc.efficiency;
  const fillerLb = weightLb / eff;
  const arcHours = deposition > 0 ? weightLb / deposition : 0;
  if (leg > 0 && length > 0 && deposition <= 0) warnings.push('Enter a deposition rate.');

  return {
    warnings,
    process: proc,
    metal,
    passes,
    legIn: leg,
    lengthIn: length,
    areaIn2,
    volumeIn3,
    weightLb,
    fillerLb,
    arcHours,
    depositionLbPerHr: deposition,
    efficiency: eff,
    usedDefaultDeposition: blank(job.deposition),
    usedDefaultEfficiency: blank(job.efficiency),
  };
}

function gasCost(job, hours, warnings) {
  if (!blank(job.gasFlat)) {
    const flat = parseNumber(job.gasFlat);
    if (!isNum(flat) || flat < 0) { warnings.push('Check the flat gas cost.'); return 0; }
    return flat;
  }
  if (blank(job.cylinderPrice)) return 0;
  const price = parseNumber(job.cylinderPrice);
  const size = parseNumber(job.cylinderSize);
  const flow = parseNumber(job.gasFlow);
  if (!isNum(price) || price < 0) { warnings.push('Check the cylinder price.'); return 0; }
  if (!isNum(size) || size <= 0) { warnings.push('Enter the amount of gas in the cylinder.'); return 0; }
  if (!isNum(flow) || flow < 0) { warnings.push('Check the gas flow.'); return 0; }
  return hours * flow * (price / size);
}

function materialLines(job, warnings) {
  const markup = pos(job.materialMarkupPct);
  if (!blank(job.materialMarkupPct) && !isNum(parseNumber(job.materialMarkupPct))) warnings.push('Check the material markup.');
  return (job.materials || []).map((m) => {
    const empty = blank(m.label) && blank(m.cost);
    if (empty) return null;
    const cost = parseNumber(m.cost);
    if (!blank(m.cost) && (!isNum(cost) || cost < 0)) warnings.push(`Check the cost for ${m.label || 'a material'}.`);
    const paid = isNum(cost) && cost > 0 ? cost : 0;
    return { label: m.label || 'Material', cost: round2(paid), sell: round2(paid * (1 + markup / 100)) };
  }).filter(Boolean);
}

/**
 * job fields are strings, as stored from the form.
 * Returns money rounded to cents so the lines add up to the total.
 */
export function costJob(job) {
  const warnings = [];
  const units = job.units === 'metric' ? 'metric' : 'imperial';
  const rate = pos(job.rate);
  const trip = pos(job.trip);
  const comebackPct = pos(job.comebackPct);
  const consMarkup = pos(job.consumableMarkupPct);
  const extraPct = pos(job.extraMarkupPct);
  const taxPct = pos(job.taxPct);
  const minimum = pos(job.minimum);
  if (!blank(job.rate) && !isNum(parseNumber(job.rate))) warnings.push('Check the hourly rate.');

  let billedHours = 0;
  let fillerQty = 0;
  let fillerCost = 0;
  let metal = null;

  if (job.mode === 'detailed') {
    metal = weldMetal(job);
    warnings.push(...metal.warnings);
    const fitup = blank(job.fitupHours) ? 0.4 : pos(job.fitupHours);
    if (!blank(job.fitupHours) && !isNum(parseNumber(job.fitupHours))) warnings.push('Check the fit-up time.');
    const extraH = pos(job.extraHours);
    metal.fitupHours = fitup;
    metal.extraHours = extraH;
    billedHours = metal.arcHours + fitup + extraH;
    const pricePer = pos(job.fillerPrice);
    fillerQty = units === 'metric' ? metal.fillerLb / LB_PER_KG : metal.fillerLb;
    fillerCost = fillerQty * pricePer;
    if (metal.fillerLb > 0 && blank(job.fillerPrice)) warnings.push('Add what you pay for filler.');
  } else {
    if (!blank(job.hours) && !isNum(parseNumber(job.hours))) warnings.push('Check the labour hours.');
    billedHours = pos(job.hours);
    fillerQty = pos(job.fillerQty);
    fillerCost = fillerQty * pos(job.fillerPrice);
    if (!blank(job.fillerQty) && blank(job.fillerPrice) && fillerQty > 0) warnings.push('Add what you pay for filler.');
  }

  const gasHours = job.mode === 'detailed'
    ? (metal ? metal.arcHours : 0)
    : (blank(job.gasHours) ? billedHours : pos(job.gasHours));
  const gas = gasCost(job, gasHours, warnings);

  const labor = round2(billedHours * rate);
  const comeback = round2(labor * comebackPct / 100);
  const materials = materialLines(job, warnings);
  const materialCost = round2(materials.reduce((a, m) => a + m.cost, 0));
  const materialSell = round2(materials.reduce((a, m) => a + m.sell, 0));
  const consumableCost = round2(fillerCost + gas);
  const consumableSell = round2(consumableCost * (1 + consMarkup / 100));
  const work = round2(labor + comeback + materialSell + consumableSell + round2(trip));
  const extra = round2(work * extraPct / 100);
  const beforeMinimum = round2(work + extra);
  const raised = minimum > 0 && beforeMinimum < minimum;
  const price = raised ? round2(minimum) : beforeMinimum;
  const tax = round2(price * taxPct / 100);
  const total = round2(price + tax);

  return {
    mode: job.mode === 'detailed' ? 'detailed' : 'simple',
    units,
    warnings,
    metal,
    hours: billedHours,
    gasHours,
    rate,
    labor,
    comeback,
    comebackPct,
    materials,
    materialCost,
    materialSell,
    materialMarkupPct: pos(job.materialMarkupPct),
    fillerQty,
    fillerCost: round2(fillerCost),
    gasCost: round2(gas),
    consumableCost,
    consumableSell,
    consumableMarkupPct: consMarkup,
    trip: round2(trip),
    extra,
    extraPct,
    beforeMinimum,
    raised,
    minimum: round2(minimum),
    price,
    taxPct,
    tax,
    total,
  };
}
