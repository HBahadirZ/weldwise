import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calc.js';

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `expected ${b}, got ${a}`);

test('parseMixed and weld sizes', () => {
  assert.equal(C.parseMixed('1/4'), 0.25);
  assert.equal(C.parseMixed('5/16'), 0.3125);
  assert.equal(C.parseMixed('6-1/2'), 6.5);
  close(C.parseLeg('1/4', 'imperial'), 0.25);
  close(C.parseLeg('6mm', 'metric'), 6 / 25.4);
  close(C.parseRun("18'", 'imperial'), 216);
  close(C.parseRun('18\' 6"', 'imperial'), 222);
  close(C.parseRun('216"', 'imperial'), 216);
  close(C.parseRun('5.5', 'metric'), 5.5 * C.IN_PER_M);
  close(C.parseRun('550cm', 'metric'), 5.5 * C.IN_PER_M);
  assert.ok(Number.isNaN(C.parseLeg('fat', 'imperial')));
  assert.ok(Number.isNaN(C.parseRun('', 'imperial')));
});

test('quarter-inch fillet, 18 feet, one pass of mild steel MIG', () => {
  const metal = C.weldMetal({
    units: 'imperial', process: 'MIG', metal: 'steel', leg: '1/4', length: "18'", passes: '1',
  });
  close(metal.weightLb, 6.75 * 0.283);
  close(metal.fillerLb, metal.weightLb / 0.95);
  close(metal.arcHours, metal.weightLb / 8);
  assert.equal(metal.passes, 1);
  assert.equal(metal.warnings.length, 0);
});

test('two passes deposit twice the metal, and aluminum is lighter', () => {
  const one = C.weldMetal({ units: 'imperial', process: 'MIG', metal: 'steel', leg: '1/4', length: "18'", passes: '1' });
  const two = C.weldMetal({ units: 'imperial', process: 'MIG', metal: 'steel', leg: '1/4', length: "18'", passes: '2' });
  const alum = C.weldMetal({ units: 'imperial', process: 'MIG', metal: 'aluminum', leg: '1/4', length: "18'", passes: '1' });
  close(two.weightLb, one.weightLb * 2);
  close(alum.weightLb, one.weightLb * (0.098 / 0.283));
});

test('efficiency accepts 95 or 0.95', () => {
  const a = C.weldMetal({ units: 'imperial', process: 'STICK', metal: 'steel', leg: '1/4', length: '10', passes: '1', efficiency: '95' });
  const b = C.weldMetal({ units: 'imperial', process: 'STICK', metal: 'steel', leg: '1/4', length: '10', passes: '1', efficiency: '0.95' });
  close(a.fillerLb, b.fillerLb);
  close(a.efficiency, 0.95);
});

test('simple quote: billable hours, material markup, comeback on labour only', () => {
  const r = C.costJob({
    mode: 'simple', units: 'imperial', hours: '2', rate: '95', trip: '0',
    comebackPct: '10', materialMarkupPct: '30', consumableMarkupPct: '0', extraMarkupPct: '0',
    taxPct: '', minimum: '',
    materials: [{ label: 'Plate', cost: '100' }],
    fillerQty: '2', fillerPrice: '4', gasFlat: '12',
  });
  assert.equal(r.labor, 190);
  assert.equal(r.comeback, 19);
  assert.equal(r.materialSell, 130);
  assert.equal(r.consumableSell, 20);
  assert.equal(r.price, 359);
  assert.equal(r.total, 359);
});

test('gas from cylinder flow, unless a flat cost is entered', () => {
  const fromBottle = C.costJob({
    mode: 'simple', units: 'imperial', hours: '1', rate: '0', gasHours: '1',
    gasFlow: '20', cylinderPrice: '80', cylinderSize: '80',
    materials: [],
  });
  assert.equal(fromBottle.gasCost, 20);
  const flat = C.costJob({
    mode: 'simple', units: 'imperial', hours: '1', rate: '0', gasHours: '1',
    gasFlow: '20', cylinderPrice: '80', cylinderSize: '80', gasFlat: '7',
    materials: [],
  });
  assert.equal(flat.gasCost, 7);
});

test('detailed mobile sample lands on a quote a shop could send', () => {
  const r = C.costJob({
    mode: 'detailed', units: 'imperial', process: 'MIG', metal: 'steel',
    leg: '1/4', length: "18'", passes: '1', fitupHours: '0.4', extraHours: '',
    rate: '125', trip: '200', fillerPrice: '3.50',
    gasFlow: '25', cylinderPrice: '40', cylinderSize: '80',
    materialMarkupPct: '30', consumableMarkupPct: '0', comebackPct: '0', extraMarkupPct: '0',
    taxPct: '', minimum: '250',
    materials: [{ label: 'Tube', cost: '48' }, { label: 'Plates', cost: '16' }],
  });
  close(r.metal.weightLb, 1.91025, 1e-4);
  assert.equal(r.labor, 79.85);
  assert.equal(r.materialSell, 83.2);
  assert.equal(r.price, 373.07);
  assert.equal(r.raised, false);
  assert.equal(r.warnings.length, 0);
});

test('a short job is raised to the minimum, then tax is added', () => {
  const r = C.costJob({
    mode: 'simple', units: 'imperial', hours: '0.5', rate: '95', trip: '0',
    comebackPct: '0', materialMarkupPct: '0', extraMarkupPct: '0', taxPct: '10', minimum: '150',
    materials: [], fillerQty: '', fillerPrice: '',
  });
  assert.equal(r.beforeMinimum, 47.5);
  assert.equal(r.raised, true);
  assert.equal(r.price, 150);
  assert.equal(r.tax, 15);
  assert.equal(r.total, 165);
});

test('empty inputs cost nothing and do not warn', () => {
  const r = C.costJob({ mode: 'simple', units: 'imperial', materials: [{ label: '', cost: '' }] });
  assert.equal(r.total, 0);
  assert.equal(r.warnings.length, 0);
});

test('metric 6 mm by 5.5 m uses millimetres and metres', () => {
  const metal = C.weldMetal({ units: 'metric', process: 'MIG', metal: 'steel', leg: '6', length: '5.5', passes: '1' });
  const leg = 6 / 25.4;
  const length = 5.5 * C.IN_PER_M;
  close(metal.weightLb, (leg * leg) / 2 * length * 0.283);
});
