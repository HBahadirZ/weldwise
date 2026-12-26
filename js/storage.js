// Local persistence. Jobs stay on this PC; nothing is sent anywhere.
import { PRESETS } from './calc.js';

const KEY = 'weldwise.v1';
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function guessCurrency(locale) {
  const region = (locale.split('-')[1] || '').toUpperCase();
  const map = { US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', IE: 'EUR', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', TR: 'TRY', IN: 'INR', MX: 'MXN', ZA: 'ZAR' };
  return map[region] || 'USD';
}

function guessUnits(locale) {
  // Fillet legs in the US and Canada are still called out in inches.
  return /^en(-(US|CA|LR|MM))?$/i.test(locale) ? 'imperial' : 'metric';
}

export function defaultSettings() {
  const locale = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  return {
    units: guessUnits(locale),
    currency: guessCurrency(locale),
    business: { name: '', phone: '', email: '', website: '' },
    cards: [],
  };
}

export function newMaterial() {
  return { id: uid(), label: '', cost: '' };
}

export function newJob(settings, name = 'New quote') {
  const units = settings?.units === 'metric' ? 'metric' : 'imperial';
  const now = new Date().toISOString();
  return {
    id: uid(),
    name,
    client: '',
    mode: 'simple',
    preset: 'shop',
    cardId: '',
    units,
    createdAt: now,
    updatedAt: now,
    hours: '',
    rate: PRESETS.shop.rate,
    trip: PRESETS.shop.trip,
    comebackPct: '0',
    materialMarkupPct: '30',
    consumableMarkupPct: '0',
    extraMarkupPct: '0',
    taxPct: '',
    minimum: units === 'metric' ? '' : '',
    materials: [newMaterial()],
    fillerQty: '',
    fillerPrice: '',
    gasHours: '',
    gasFlow: units === 'metric' ? '12' : '25',
    cylinderPrice: '',
    cylinderSize: units === 'metric' ? '2000' : '80',
    gasFlat: '',
    process: 'MIG',
    metal: 'steel',
    leg: units === 'metric' ? '6' : '1/4',
    length: '',
    passes: '1',
    fitupHours: '0.4',
    extraHours: '',
    deposition: '',
    efficiency: '',
    notes: '',
  };
}

export function sampleJob(settings) {
  const units = settings?.units === 'metric' ? 'metric' : 'imperial';
  const metric = units === 'metric';
  const j = newJob(settings, 'Sample: stair railing repair');
  j.client = 'Elena Vasquez';
  j.mode = 'detailed';
  j.preset = 'mobile';
  j.rate = PRESETS.mobile.rate;
  j.trip = PRESETS.mobile.trip;
  j.process = 'MIG';
  j.metal = 'steel';
  j.leg = metric ? '6' : '1/4';
  j.length = metric ? '5.5' : "18'";
  j.passes = '1';
  j.fitupHours = '0.4';
  j.fillerPrice = metric ? '8' : '3.50';
  j.gasFlow = metric ? '12' : '25';
  j.cylinderPrice = '40';
  j.cylinderSize = metric ? '2000' : '80';
  j.materialMarkupPct = '30';
  j.minimum = '250';
  j.materials = [
    { id: uid(), label: metric ? '25 mm square tube, 6 m' : '1 in square tube, 20 ft', cost: '48' },
    { id: uid(), label: 'Mounting plates', cost: '16' },
  ];
  j.notes = 'Includes one site visit. Paint and rust removal are not included. Quote is for mild steel and is not a welding procedure.';
  return j;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.jobs)) {
        data.settings = { ...defaultSettings(), ...(data.settings || {}) };
        data.settings.business = { ...defaultSettings().business, ...(data.settings.business || {}) };
        data.settings.cards = Array.isArray(data.settings.cards) ? data.settings.cards : [];
        return data;
      }
    }
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return { jobs: [], activeId: null, settings: defaultSettings() };
}

let saveTimer = null;
export function save(state, immediate = false) {
  const write = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch { return false; }
  };
  clearTimeout(saveTimer);
  if (immediate) return write();
  saveTimer = setTimeout(write, 250);
  return true;
}
