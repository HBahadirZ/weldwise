import * as C from './calc.js';
import { load, save, uid, newJob, newMaterial, sampleJob } from './storage.js';
import { initPro, isPro, onProChange, buyPro, restorePro, proState, storeLink } from './pro.js';
import { CONFIG } from './config.js';

const state = load();
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = $('#main');
const side = $('#side');

const activeJob = () => state.jobs.find((j) => j.id === state.activeId) || null;
const persist = (now = false) => save(state, now);
const touch = (j) => { j.updatedAt = new Date().toISOString(); persist(); };

const nf = (d) => new Intl.NumberFormat(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
const fmt = (n, d = 2) => (Number.isFinite(n) ? nf(d).format(n) : '–');
const trimNum = (n) => String(roundLoose(n));
function roundLoose(n) {
  const v = Math.round(n * 100) / 100;
  return Number.isInteger(v) ? String(v) : String(v);
}
function money(n) {
  if (!Number.isFinite(n)) return '–';
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: state.settings.currency }).format(n); }
  catch { return `$${n.toFixed(2)}`; }
}
function currencySymbol() {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: state.settings.currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((x) => x.type === 'currency').value;
  } catch { return '$'; }
}
function unitsOf(job) {
  const metric = (job?.units || state.settings.units) === 'metric';
  return metric
    ? { metric: true, leg: 'mm', run: 'm', weight: 'kg', flow: 'L/min', cyl: 'L', dep: 'kg/h', per: 'kg' }
    : { metric: false, leg: 'in', run: 'ft', weight: 'lb', flow: 'CFH', cyl: 'cu ft', dep: 'lb/h', per: 'lb' };
}
const weightOf = (lb, u) => (u.metric ? lb / C.LB_PER_KG : lb);

const ICON = {
  plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>',
  x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  lock: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/></svg>',
};

function field(o) {
  const id = o.id || `f-${o.path.replace(/[^a-z0-9]/gi, '-')}`;
  const label = `<span class="label">${esc(o.label)}${o.locked ? ` <span class="pro-tag">${ICON.lock}Pro</span>` : ''}</span>`;
  if (o.type === 'select') {
    return `<label class="field${o.wide ? ' wide' : ''}" for="${id}">${label}
      <select id="${id}" data-path="${o.path}"${o.rerender ? ' data-rerender' : ''}>
        ${o.options.map((op) => `<option value="${esc(op.value)}"${String(op.value) === String(o.value) ? ' selected' : ''}>${esc(op.label)}</option>`).join('')}
      </select>${o.hint ? `<span class="hint">${o.hint}</span>` : ''}</label>`;
  }
  return `<label class="field${o.wide ? ' wide' : ''}" for="${id}">${label}
    <span class="control"><input id="${id}" data-path="${o.path}" value="${esc(o.value)}" inputmode="${o.inputmode || 'decimal'}" placeholder="${esc(o.placeholder || '')}"
      autocomplete="off" spellcheck="false"${o.kind ? ` data-kind="${o.kind}"` : ''}${o.rerender ? ' data-rerender' : ''}>${o.suffix ? `<span class="suffix">${esc(o.suffix)}</span>` : ''}</span>
    ${o.hint ? `<span class="hint">${o.hint}</span>` : ''}</label>`;
}

function render() {
  renderBar();
  const job = activeJob();
  if (!job) renderWelcome();
  else renderQuote(job);
}

function renderBar() {
  const sel = $('#jobSelect');
  const jobs = [...state.jobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  sel.innerHTML = jobs.length
    ? jobs.map((j) => `<option value="${j.id}"${j.id === state.activeId ? ' selected' : ''}>${esc(j.name || 'Untitled quote')}</option>`).join('')
    : '<option>No quotes yet</option>';
  sel.disabled = !jobs.length;
  $('#proBadge').hidden = !isPro();
  $('#getPro').hidden = isPro();
}

function renderWelcome() {
  side.innerHTML = '';
  main.innerHTML = `<div class="welcome">
    <h1>What should this weld cost?</h1>
    <p>Price a job from your hours, or from the leg size and length of the weld. Weldwise adds filler, gas, materials and the trip, then prints a quote you can hand over.</p>
    <div class="row">
      <button class="btn primary" data-action="sample">Start with a sample quote</button>
      <button class="btn" data-action="new-job">${ICON.plus}New quote</button>
    </div>
    <p class="fine">Quotes stay on this PC. The hourly rate is what you charge, not your wage.</p>
  </div>`;
}

function renderQuote(job) {
  const u = unitsOf(job);
  const proc = C.PROCESSES[job.process] || C.PROCESSES.MIG;
  const cards = isPro() ? state.settings.cards : [];
  main.innerHTML = `
    <div class="job-head">
      <label class="sr-only" for="f-j-name">Quote name</label>
      <input id="f-j-name" class="job-name" data-path="j.name" value="${esc(job.name)}" placeholder="Quote name" autocomplete="off">
      <div class="grid">
        ${field({ path: 'j.client', label: 'Customer', value: job.client, inputmode: 'text', placeholder: 'Optional' })}
      </div>
      <div class="job-actions">
        <button class="btn quiet" data-action="duplicate-job">Duplicate quote</button>
        <button class="btn quiet danger" data-action="delete-job">Delete quote</button>
      </div>
    </div>

    <section class="block">
      <div class="block-head"><h2>How to price the labour</h2></div>
      <div class="seg" role="group" aria-label="How to price the labour">
        <button type="button" data-action="mode" data-mode="simple" aria-pressed="${job.mode !== 'detailed'}">Hours you enter</button>
        <button type="button" data-action="mode" data-mode="detailed" aria-pressed="${job.mode === 'detailed'}">From the weld size</button>
      </div>
    </section>

    ${job.mode === 'detailed' ? weldBlock(job, u, proc) : hoursBlock(job, u)}

    <section class="block" aria-labelledby="h-mat">
      <div class="block-head"><h2 id="h-mat">Materials</h2>
        <p class="block-note">What you paid. Markup is added below.</p></div>
      <div class="materials">
        ${job.materials.map((m) => `<div class="mat-row">
          <label class="sr-only" for="f-m-${m.id}-label">Material</label>
          <input id="f-m-${m.id}-label" data-path="m.${m.id}.label" value="${esc(m.label)}" placeholder="Tube, plate, hardware" autocomplete="off">
          <span class="control"><input aria-label="Your cost" data-path="m.${m.id}.cost" data-kind="number" value="${esc(m.cost)}" inputmode="decimal" placeholder="0.00"><span class="suffix">${esc(currencySymbol())}</span></span>
          <button class="icon-btn" data-action="remove-material" data-id="${m.id}" aria-label="Remove material">${ICON.x}</button>
        </div>`).join('')}
      </div>
      <button class="btn link" data-action="add-material">${ICON.plus}Add a material</button>
    </section>

    <section class="block" aria-labelledby="h-rate">
      <div class="block-head"><h2 id="h-rate">What you charge</h2>
        <p class="block-note">The hourly rate is the price to the customer. Leave extra markup at 0 if that rate already includes your profit.</p></div>
      <div class="seg" role="group" aria-label="Rate preset">
        <button type="button" data-action="preset" data-preset="shop" aria-pressed="${job.preset === 'shop'}">Shop · ${esc(money(+C.PRESETS.shop.rate))}/h</button>
        <button type="button" data-action="preset" data-preset="mobile" aria-pressed="${job.preset === 'mobile'}">Mobile · ${esc(money(+C.PRESETS.mobile.rate))}/h + trip</button>
      </div>
      <div class="grid">
        ${field({ path: 'j.rate', label: 'Hourly rate', value: job.rate, suffix: `${currencySymbol()}/h`, kind: 'number' })}
        ${field({ path: 'j.trip', label: 'Trip fee', value: job.trip, suffix: currencySymbol(), kind: 'number', hint: 'Covers the drive. Shop work is usually 0.' })}
        ${field({ path: 'j.materialMarkupPct', label: 'Material markup', value: job.materialMarkupPct, suffix: '%', kind: 'number' })}
        ${field({ path: 'j.consumableMarkupPct', label: 'Filler and gas markup', value: job.consumableMarkupPct, suffix: '%', kind: 'number', hint: 'Leave at 0 if the hourly rate covers them.' })}
        ${field({ path: 'j.comebackPct', label: 'Comeback allowance', value: job.comebackPct, suffix: '%', kind: 'number', hint: 'Extra labour for rework. Not added to materials.' })}
        ${field({ path: 'j.extraMarkupPct', label: 'Extra markup', value: job.extraMarkupPct, suffix: '%', kind: 'number' })}
        ${field({ path: 'j.taxPct', label: 'Sales tax', value: job.taxPct, suffix: '%', kind: 'number' })}
        ${field({ path: 'j.minimum', label: 'Minimum charge', value: job.minimum, suffix: currencySymbol(), kind: 'number', hint: 'The quote rises to this before tax.' })}
      </div>
      <div class="card-row">
        ${cards.length ? `<label class="field"><span class="label">Saved rate card</span>
          <select id="cardPick">
            <option value="">Rates on this quote</option>
            ${cards.map((c) => `<option value="${c.id}"${c.id === job.cardId ? ' selected' : ''}>${esc(c.name)} · ${esc(money(+c.rate))}/h</option>`).join('')}
          </select></label>` : ''}
        <button class="btn" data-action="save-card">${isPro() ? '' : ICON.lock}Save rate card</button>
        ${job.cardId ? `<button class="btn quiet danger" data-action="delete-card">Delete this card</button>` : ''}
      </div>
    </section>

    <section class="block">
      <div class="block-head"><h2>Notes on the quote</h2></div>
      <label class="sr-only" for="f-j-notes">Notes</label>
      <textarea id="f-j-notes" data-path="j.notes" rows="3" placeholder="What's included, lead time, what you will not do">${esc(job.notes)}</textarea>
    </section>`;
  updateQuote();
  validate(main);
}

function hoursBlock(job, u) {
  return `<section class="block" aria-labelledby="h-hours">
    <div class="block-head"><h2 id="h-hours">Hours, filler and gas</h2></div>
    <div class="grid">
      ${field({ path: 'j.hours', label: 'Labour hours', value: job.hours, suffix: 'h', kind: 'number', hint: 'Arc time, fit-up, grinding. Everything you bill by the hour.' })}
      ${field({ path: 'j.fillerQty', label: 'Filler used', value: job.fillerQty, suffix: u.weight, kind: 'number' })}
      ${field({ path: 'j.fillerPrice', label: 'Filler price', value: job.fillerPrice, suffix: `${currencySymbol()}/${u.per}`, kind: 'number' })}
      ${field({ path: 'j.gasHours', label: 'Gas hours', value: job.gasHours, suffix: 'h', kind: 'number', hint: 'Blank uses the labour hours. Gas only flows while you weld.' })}
      ${field({ path: 'j.gasFlow', label: 'Gas flow', value: job.gasFlow, suffix: u.flow, kind: 'number' })}
      ${field({ path: 'j.cylinderPrice', label: 'Cylinder price', value: job.cylinderPrice, suffix: currencySymbol(), kind: 'number', hint: 'What you pay to fill it.' })}
      ${field({ path: 'j.cylinderSize', label: 'Gas in the cylinder', value: job.cylinderSize, suffix: u.cyl, kind: 'number' })}
      ${field({ path: 'j.gasFlat', label: 'Or a flat gas cost', value: job.gasFlat, suffix: currencySymbol(), kind: 'number', hint: 'If you fill this in, it replaces the cylinder math.' })}
    </div>
  </section>`;
}

function weldBlock(job, u, proc) {
  return `<section class="block" aria-labelledby="h-weld">
    <div class="block-head"><h2 id="h-weld">Weld size</h2>
      <p class="block-note">Equal-leg fillet. Each pass is another bead of this leg size. For a finished weld, leave passes at 1.</p></div>
    <div class="grid">
      ${field({ path: 'j.process', label: 'Process', type: 'select', value: job.process, rerender: true, options: Object.entries(C.PROCESSES).map(([value, p]) => ({ value, label: p.label })) })}
      ${field({ path: 'j.metal', label: 'Metal', type: 'select', value: job.metal, rerender: true, options: Object.entries(C.METALS).map(([value, m]) => ({ value, label: m.label })) })}
      ${field({ path: 'j.leg', label: 'Leg size', value: job.leg, suffix: u.leg, kind: 'leg', inputmode: 'text', placeholder: u.metric ? '6' : '1/4' })}
      ${field({ path: 'j.length', label: 'Weld length', value: job.length, suffix: u.run, kind: 'run', inputmode: 'text', placeholder: u.metric ? '5.5' : "18'" })}
      ${field({ path: 'j.passes', label: 'Passes', value: job.passes, kind: 'number', hint: '1 when the leg is the finished weld.' })}
      ${field({ path: 'j.fitupHours', label: 'Fit-up and cleanup', value: job.fitupHours, suffix: 'h', kind: 'number', hint: 'Added to the arc time. 0.4 h is a starting point.' })}
      ${field({ path: 'j.extraHours', label: 'Extra hours', value: job.extraHours, suffix: 'h', kind: 'number', hint: 'Layout, grinding, or anything else you bill.' })}
      ${field({ path: 'j.fillerPrice', label: 'Filler price', value: job.fillerPrice, suffix: `${currencySymbol()}/${u.per}`, kind: 'number', hint: proc.wire })}
      ${field({ path: 'j.deposition', label: 'Deposition rate', value: job.deposition, suffix: u.dep, kind: 'number', placeholder: String(Math.round((u.metric ? proc.depositionLbPerHr / C.LB_PER_KG : proc.depositionLbPerHr) * 10) / 10), hint: 'Blank uses the process default. Steel rates; change this for aluminum.' })}
      ${field({ path: 'j.efficiency', label: 'Deposition efficiency', value: job.efficiency, suffix: '%', kind: 'number', placeholder: String(Math.round(proc.efficiency * 100)), hint: 'Share of filler that stays in the weld. 95 or 0.95.' })}
      ${field({ path: 'j.gasFlow', label: 'Gas flow', value: job.gasFlow, suffix: u.flow, kind: 'number', hint: 'Used for the arc time only.' })}
      ${field({ path: 'j.cylinderPrice', label: 'Cylinder price', value: job.cylinderPrice, suffix: currencySymbol(), kind: 'number' })}
      ${field({ path: 'j.cylinderSize', label: 'Gas in the cylinder', value: job.cylinderSize, suffix: u.cyl, kind: 'number' })}
      ${field({ path: 'j.gasFlat', label: 'Or a flat gas cost', value: job.gasFlat, suffix: currencySymbol(), kind: 'number', hint: 'Replaces the cylinder math.' })}
    </div>
  </section>`;
}

function lineItems(r) {
  const u = unitsOf({ units: r.units });
  const lines = [];
  if (r.mode === 'detailed' && r.metal) {
    const bits = [`${C.formatHours(r.metal.arcHours)} arc`, `${C.formatHours(r.metal.fitupHours)} fit-up`];
    if (r.metal.extraHours > 0) bits.push(`${C.formatHours(r.metal.extraHours)} extra`);
    lines.push({ label: 'Labour', detail: `${C.formatHours(r.hours)} · ${bits.join(' + ')} × ${money(r.rate)}/h`, amount: r.labor });
  } else {
    lines.push({ label: 'Labour', detail: `${C.formatHours(r.hours)} × ${money(r.rate)}/h`, amount: r.labor });
  }
  if (r.comeback > 0) lines.push({ label: 'Comeback allowance', detail: `${trimNum(r.comebackPct)}% of labour`, amount: r.comeback });
  for (const m of r.materials) {
    lines.push({ label: m.label, detail: r.materialMarkupPct ? `Cost ${money(m.cost)} + ${trimNum(r.materialMarkupPct)}%` : 'Material', amount: m.sell });
  }
  let fillerAmt = r.fillerCost;
  let gasAmt = r.gasCost;
  let consExtra = C.round2(r.consumableSell - fillerAmt - gasAmt);
  if (consExtra !== 0 && r.consumableMarkupPct === 0) {
    gasAmt = C.round2(gasAmt + consExtra);
    consExtra = 0;
  }
  if (fillerAmt > 0) lines.push({ label: r.metal?.process.wire || 'Filler', detail: `${fmt(r.fillerQty, 2)} ${u.weight}`, amount: fillerAmt });
  if (gasAmt > 0) lines.push({ label: 'Shielding gas', detail: `${C.formatHours(r.gasHours)} at the torch`, amount: gasAmt });
  if (consExtra > 0) lines.push({ label: 'Filler and gas markup', detail: `${trimNum(r.consumableMarkupPct)}%`, amount: consExtra });
  if (r.trip > 0) lines.push({ label: 'Trip fee', detail: 'Travel to the job', amount: r.trip });
  if (r.extra > 0) lines.push({ label: 'Extra markup', detail: `${trimNum(r.extraPct)}%`, amount: r.extra });
  if (r.raised) lines.push({ label: 'Minimum charge', detail: `Raised from ${money(r.beforeMinimum)}`, amount: C.round2(r.price - r.beforeMinimum) });
  return lines;
}

function updateQuote() {
  const job = activeJob();
  if (!job) { side.innerHTML = ''; return; }
  const r = C.costJob(job);
  const lines = lineItems(r);
  const u = unitsOf(job);
  side.innerHTML = `<div class="price-card">
    <div class="bead" aria-hidden="true"></div>
    <div class="price-body">
      <p class="price-label">${r.tax > 0 ? 'Customer pays' : 'Quote'}</p>
      <p class="price-big">${money(r.total)}</p>
      <p class="price-sub">${r.tax > 0 ? `${money(r.price)} plus ${money(r.tax)} tax` : C.formatHours(r.hours) + ' of labour'}${r.raised ? ' · minimum applied' : ''}</p>
      <dl class="breakdown">
        ${lines.map((ln) => `<div><dt>${esc(ln.label)}</dt><dd>${money(ln.amount)}</dd></div>`).join('')}
        ${r.tax > 0 ? `<div><dt>Sales tax ${trimNum(r.taxPct)}%</dt><dd>${money(r.tax)}</dd></div>` : ''}
        <div class="sum strong"><dt>Total</dt><dd>${money(r.total)}</dd></div>
      </dl>
      ${r.mode === 'detailed' && r.metal && r.metal.weightLb > 0 ? `<ul class="assumptions">
        <li>${esc(r.metal.metal.label)} · ${esc(r.metal.process.label)}</li>
        <li>${fmt(weightOf(r.metal.weightLb, u), 2)} ${u.weight} of weld metal</li>
        <li>${fmt(r.fillerQty, 2)} ${u.weight} of filler at ${trimNum(r.metal.efficiency * 100)}% efficiency</li>
      </ul>` : ''}
      ${r.warnings.length ? `<ul class="warns">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      <div class="price-actions">
        <button class="btn primary" data-action="print">Print quote</button>
        <div class="row">
          <button class="btn" data-action="copy">Copy summary</button>
          <button class="btn" data-action="export-csv">${isPro() ? '' : ICON.lock}CSV</button>
        </div>
      </div>
    </div>
  </div>`;
}

function businessLines() {
  if (!isPro()) return [];
  const b = state.settings.business || {};
  return [b.name, b.phone, b.email, b.website].map((s) => String(s || '').trim()).filter(Boolean);
}

function buildQuote(job) {
  const r = C.costJob(job);
  const lines = lineItems(r);
  const biz = businessLines();
  const when = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const ref = `W-${job.id.slice(-4).toUpperCase()}`;
  return `<article class="quote">
    <header class="q-head">
      <div>
        <h1>${esc(biz[0] || 'Quote')}</h1>
        ${biz.slice(1).map((l) => `<p>${esc(l)}</p>`).join('')}
      </div>
      <div class="q-meta">
        <p><strong>${esc(ref)}</strong></p>
        <p>${esc(when)}</p>
        ${job.client ? `<p>For ${esc(job.client)}</p>` : ''}
      </div>
    </header>
    <h2>${esc(job.name || 'Welding quote')}</h2>
    <table class="q-table">
      <thead><tr><th>Item</th><th>Detail</th><th class="n">Amount</th></tr></thead>
      <tbody>
        ${lines.map((ln) => `<tr><td>${esc(ln.label)}</td><td>${esc(ln.detail)}</td><td class="n">${money(ln.amount)}</td></tr>`).join('')}
      </tbody>
    </table>
    <table class="q-totals">
      <tbody>
        ${r.tax > 0 ? `<tr><td>Subtotal</td><td class="n">${money(r.price)}</td></tr><tr><td>Sales tax ${trimNum(r.taxPct)}%</td><td class="n">${money(r.tax)}</td></tr>` : ''}
        <tr class="grand"><td>Total</td><td class="n">${money(r.total)}</td></tr>
      </tbody>
    </table>
    ${job.notes ? `<h2>Notes</h2><p>${esc(job.notes)}</p>` : ''}
    <p class="q-foot">${r.mode === 'detailed'
      ? 'Weld metal is estimated for an equal-leg fillet from the size on this quote. Deposition rates are shop defaults unless a rate is shown as yours. This is not a welding procedure or a structural certification.'
      : 'Hours, filler and prices are as entered on this quote.'}
      ${isPro() ? '' : ' Quoted with Weldwise.'}</p>
  </article>`;
}

function summaryText(job) {
  const r = C.costJob(job);
  const lines = lineItems(r).map((ln) => `${ln.label}: ${money(ln.amount)} (${ln.detail})`);
  if (r.tax > 0) lines.push(`Sales tax: ${money(r.tax)}`);
  lines.push(`Total: ${money(r.total)}`);
  return [`${job.name || 'Quote'}`, job.client ? `For ${job.client}` : '', ...lines, '', r.mode === 'detailed'
    ? 'Estimated for an equal-leg fillet. Not a welding procedure.'
    : ''].filter((x) => x !== undefined).join('\n');
}

function csvFor(job) {
  const r = C.costJob(job);
  const rows = [['Item', 'Detail', 'Amount'], ...lineItems(r).map((ln) => [ln.label, ln.detail, ln.amount.toFixed(2)])];
  if (r.tax > 0) rows.push(['Sales tax', `${trimNum(r.taxPct)}%`, r.tax.toFixed(2)]);
  rows.push(['Total', '', r.total.toFixed(2)]);
  const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

let toastTimer, undoFn = null;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="btn link" data-action="undo">Undo</button>' : ''}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 7000 : 3200);
}

function allowJob() {
  if (isPro() || state.jobs.length < CONFIG.freeJobLimit) return true;
  openPro(`The free version keeps ${CONFIG.freeJobLimit} quotes. Get Pro for unlimited.`);
  return false;
}

function openPro(reason) {
  const s = proState();
  $('#proReason').textContent = reason || '';
  $('#proReason').hidden = !reason;
  $('#proPrice').textContent = s.price;
  $('#buyPro').hidden = !s.available || s.owned;
  $('#restorePro').hidden = !s.available || s.owned;
  $('#proStoreNote').hidden = s.available;
  $('#proStoreLink').href = storeLink();
  $('#proOwned').hidden = !s.owned;
  $('#proDialog').showModal();
}

function addJob(job, focusName = false) {
  state.jobs.push(job);
  state.activeId = job.id;
  persist(true);
  render();
  if (focusName) $('#f-j-name')?.select();
}

const actions = {
  sample() {
    if (!allowJob()) return;
    addJob(sampleJob(state.settings));
  },
  'new-job'() {
    if (!allowJob()) return;
    addJob(newJob(state.settings), true);
  },
  'duplicate-job'() {
    if (!allowJob()) return;
    const src = activeJob();
    if (!src) return;
    const j = JSON.parse(JSON.stringify(src));
    j.id = uid();
    j.name = `${src.name || 'Quote'} (copy)`;
    j.createdAt = j.updatedAt = new Date().toISOString();
    j.materials = (j.materials || []).map((m) => ({ ...m, id: uid() }));
    addJob(j, true);
    toast('Quote duplicated');
  },
  'delete-job'() {
    const j = activeJob();
    if (!j) return;
    const idx = state.jobs.indexOf(j);
    state.jobs.splice(idx, 1);
    state.activeId = [...state.jobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.id || null;
    persist(true);
    render();
    undoFn = () => { state.jobs.splice(idx, 0, j); state.activeId = j.id; persist(true); render(); };
    toast(`Deleted ${j.name || 'quote'}`, true);
  },
  mode(el) {
    const j = activeJob();
    if (!j || j.mode === el.dataset.mode) return;
    j.mode = el.dataset.mode;
    touch(j);
    render();
  },
  preset(el) {
    const j = activeJob();
    const p = C.PRESETS[el.dataset.preset];
    if (!j || !p) return;
    j.preset = el.dataset.preset;
    j.cardId = '';
    j.rate = p.rate;
    j.trip = p.trip;
    touch(j);
    render();
  },
  'add-material'() {
    const j = activeJob();
    j.materials.push(newMaterial());
    touch(j);
    render();
    $('.mat-row:last-child input')?.focus();
  },
  'remove-material'(el) {
    const j = activeJob();
    const idx = j.materials.findIndex((m) => m.id === el.dataset.id);
    const [m] = j.materials.splice(idx, 1);
    touch(j);
    render();
    undoFn = () => { j.materials.splice(idx, 0, m); touch(j); render(); };
    toast('Material removed', true);
  },
  'save-card'() {
    if (!isPro()) return openPro('Saved rate cards are part of Pro.');
    const j = activeJob();
    if (!j) return;
    $('#cardName').value = j.preset === 'mobile' ? 'Mobile' : '';
    $('#cardDialog').showModal();
    $('#cardName').focus();
  },
  'delete-card'() {
    const j = activeJob();
    if (!j?.cardId) return;
    const idx = state.settings.cards.findIndex((c) => c.id === j.cardId);
    if (idx < 0) return;
    const [card] = state.settings.cards.splice(idx, 1);
    j.cardId = '';
    j.preset = 'custom';
    persist(true);
    render();
    undoFn = () => { state.settings.cards.splice(idx, 0, card); j.cardId = card.id; j.preset = 'card'; persist(true); render(); };
    toast(`Deleted ${card?.name || 'rate card'}`, true);
  },
  print() {
    const j = activeJob();
    if (!j) return;
    $('#printArea').innerHTML = buildQuote(j);
    window.print();
  },
  async copy() {
    const j = activeJob();
    if (!j) return;
    const text = summaryText(j);
    try { await navigator.clipboard.writeText(text); toast('Summary copied'); }
    catch { toast('Copying is blocked here. Use Print quote instead.'); }
  },
  'export-csv'() {
    if (!isPro()) return openPro('CSV export is part of Pro.');
    const j = activeJob();
    const blob = new Blob(['\uFEFF' + csvFor(j)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(j.name || 'weldwise').replace(/[^\w\- ]+/g, '').trim() || 'weldwise'}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('CSV exported');
  },
  'open-settings'() {
    const s = state.settings;
    $('#set-units').value = s.units;
    $('#set-currency').value = s.currency;
    for (const k of ['name', 'phone', 'email', 'website']) $(`#setBiz-${k}`).value = s.business[k] || '';
    $('#bizNote').hidden = isPro();
    $('#settingsDialog').showModal();
  },
  'open-pro'() { openPro(); },
  async 'buy-pro'(el) {
    el.disabled = true;
    try { if (await buyPro()) { $('#proDialog').close(); toast('Weldwise Pro is unlocked. Thank you.'); } }
    catch (e) { if (!e || e.name !== 'AbortError') toast('The purchase did not go through. You have not been charged.'); }
    finally { el.disabled = false; }
  },
  async 'restore-pro'() {
    try {
      const owned = await restorePro();
      toast(owned ? 'Pro restored' : 'No Pro purchase found for this Microsoft account.');
      if (owned) $('#proDialog').close();
    } catch { toast('Could not reach the Microsoft Store. Try again when you are online.'); }
  },
  'close-dialog'(el) { el.closest('dialog').close(); },
  undo() { if (undoFn) { undoFn(); undoFn = null; } $('#toast').classList.remove('show'); },
};

function setPath(path, value) {
  const job = activeJob();
  if (!job) return;
  const [kind, a, b] = path.split('.');
  if (kind === 'j') {
    job[a] = value;
    if (a === 'rate' || a === 'trip') { job.preset = 'custom'; job.cardId = ''; }
  } else if (kind === 'm') {
    const row = job.materials.find((m) => m.id === a);
    if (row) row[b] = value;
  }
  touch(job);
}

function validKind(kind, raw, units) {
  if (String(raw ?? '').trim() === '') return true;
  if (kind === 'leg') return Number.isFinite(C.parseLeg(raw, units));
  if (kind === 'run') return Number.isFinite(C.parseRun(raw, units));
  const n = C.parseNumber(raw);
  return Number.isFinite(n) && n >= 0;
}
function validate(root) {
  const units = activeJob()?.units || 'imperial';
  for (const input of root.querySelectorAll('[data-kind]')) input.classList.toggle('invalid', !validKind(input.dataset.kind, input.value, units));
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) { e.preventDefault(); fn(el); }
});

main.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.dataset.path) return;
  setPath(t.dataset.path, t.value);
  if (t.dataset.path === 'j.name') renderBar();
  if (t.dataset.kind) t.classList.toggle('invalid', !validKind(t.dataset.kind, t.value, activeJob()?.units));
  if (!t.hasAttribute('data-rerender')) updateQuote();
});

main.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'cardPick') {
    const j = activeJob();
    const card = state.settings.cards.find((c) => c.id === t.value);
    if (j && card) {
      j.cardId = card.id;
      j.preset = 'card';
      j.rate = card.rate;
      j.trip = card.trip;
      touch(j);
      render();
    }
    return;
  }
  if (t.hasAttribute('data-rerender')) {
    const y = window.scrollY;
    const focusId = t.id;
    render();
    window.scrollTo(0, y);
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  }
});

$('#jobSelect').addEventListener('change', (e) => {
  state.activeId = e.target.value;
  persist(true);
  render();
  window.scrollTo(0, 0);
});

$('#settingsForm').addEventListener('submit', (e) => {
  e.preventDefault();
  state.settings.units = $('#set-units').value;
  state.settings.currency = $('#set-currency').value;
  for (const k of ['name', 'phone', 'email', 'website']) state.settings.business[k] = $(`#setBiz-${k}`).value.trim();
  persist(true);
  $('#settingsDialog').close();
  render();
  toast('Settings saved');
});

$('#cardForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const j = activeJob();
  if (!j) return;
  const card = { id: uid(), name: $('#cardName').value.trim() || 'Rate card', rate: j.rate, trip: j.trip };
  state.settings.cards.push(card);
  j.cardId = card.id;
  j.preset = 'card';
  persist(true);
  $('#cardDialog').close();
  render();
  toast(`Saved ${card.name}`);
});

window.addEventListener('beforeprint', () => { const j = activeJob(); if (j) $('#printArea').innerHTML = buildQuote(j); });

onProChange(() => render());
if (!state.activeId && state.jobs.length) state.activeId = state.jobs[0].id;
render();
initPro().then(() => {
  const q = new URLSearchParams(location.search);
  if (q.get('action') === 'new') actions['new-job']();
  else if (q.get('sample') === '1' && !state.jobs.length) {
    actions.sample();
    if (q.get('mode') === 'simple') {
      const j = activeJob();
      j.mode = 'simple';
      j.hours = '3.5';
      j.fillerQty = '2';
      j.fillerPrice = j.fillerPrice || '3.50';
      touch(j);
      render();
    }
  }
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});

window.__weldwise = { state, costJob: C.costJob };
