// The phone: when it rings and for whom, the way to whoever has called, how long they wait, and what it does to the money and to what the app thinks of the driver.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { everything } from '../../tools/dividers.mjs';

globalThis.location = new URL('http://localhost/?q=light');
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const kept = {};
globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => void (kept[k] = v), removeItem: (k) => void delete kept[k] };
const { Bought, PRICES, bought } = await import('./bought.js'), { Calls, TRUST, allowed, extra } = await import('./calls.js'), { Fares } = await import('./fares.js'), { Answers } = await import('./answers.js'), { Gps } = await import('./gps.js'), { Way } = await import('./way.js');

const nav = everything(), known = nav.places.famous.map((f) => [f[0], f[1], f[2] / 10, f[3] / 10]), none = () => {};
/** An empty cab in the centre, whose driver has a phone and a GPS. */
function cab({ state = 'free', ride = null } = {}) {
  const at = nav.nearest(60, 20, 200, (e) => e.main && e.cls < 5), notes = [], toasts = [], seen = [], rings = [], held = new Map(), f = Object.create(Fares.prototype);
  Object.assign(f, {
    t: 100, state, ride, hail: [], queue: [], hush: -9, done: 9, good: 9, shift: 1, lately: [], money: 0, stars: [], talk: { busy: false }, ways: new Way(nav, known),
    addHailer(min, max, ahead, fits, road, own) { const { x, z } = road(), p = { x, z, ...own }; this.hail.push(p); return p; },
    drop(p) { this.hail = this.hail.filter((q) => q !== p); },
    g: { nav, car: { x: at.x, z: at.z, h: 0, v: 0, travel: 0 }, map: { open: false }, sound: { phone: () => rings.push(1), left: 0 }, record: { note: (what, more) => what === 'call' && notes.push(more) }, hud: { toast: (t) => toasts.push(t), choices: (says) => (f.shown = says), runs: none, phone: (s) => seen.push(s) }, pieces: { along: () => [], hold: async (name, l) => void held.set(name, l) } },
  });
  f.answers = new Answers(f), f.calls = new Calls(f);
  const go = async (secs, until = () => false) => { for (let t = 0; t < secs && !until(); t += 0.1) f.answers.update(0.1), f.calls.update(0.1), await null, await null, await null, await null, await null; };
  return { f, calls: f.calls, car: f.g.car, notes, toasts, rings, held, go, get screen() { return seen.at(-1); }, rung: async () => (await go(900, () => f.calls.ring), go(0.1)) };
}
/** One that has been accepted. */
async function going() {
  const c = cab();
  await c.rung(), c.f.answers.give(0, 'key');
  return c;
}
beforeEach(() => (bought.clear(), bought.add('gps'), bought.add('phone')));

test('it rings only for whoever has the phone, and a GPS that is on, and wants calls', async () => {
  for (const [why, without] of [[undefined, () => bought.has.delete('phone')], ['gps', () => bought.has.delete('gps')], ['off', () => (bought.off = true)], ['still', () => (bought.still = true)]]) {
    bought.clear(), bought.add('gps'), bought.add('phone'), without();
    const c = cab();
    await c.rung(), assert.deepEqual([c.calls.ring, c.rings.length], [null, 0], why);
    if (why) c.calls.press(), await c.go(0.2), assert.deepEqual([c.screen.is, c.screen.why], ['open', why]);
    else assert.equal(c.calls.press(), false);
  }
});
test('somebody some streets away, whom one can accept with the two buttons', async () => {
  const c = cab();
  await c.rung();
  const { ring } = c.calls;
  assert.ok(ring.metres >= 200 && ring.metres <= 1900 && ring.extra > 0 && ring.at.street, `${ring.metres}`);
  assert.deepEqual([c.f.shown, c.screen.is], [['Αποδοχή', 'Απόρριψη'], 'ring']);
  c.f.answers.give(0, 'key'), await c.go(0.2);
  assert.deepEqual([c.calls.trip.at, c.screen.is, c.f.shown], [ring.at, 'trip', null]);
});
test('a no costs nothing, and neither does saying nothing', async () => {
  for (const no of [(c) => c.f.answers.give(1, 'key'), (c) => c.go(16)]) {
    const c = cab();
    await c.rung(), await no(c);
    assert.deepEqual([c.calls.ring, c.calls.trip, bought.trust, c.notes[0].yes, c.held.get('call')], [null, null, TRUST.most, false, null]);
  }
});
test('with a passenger it rings too, and nobody can accept', async () => {
  const c = cab({ state: 'ride', ride: { t: 60, p: {} } });
  await c.rung(), await c.go(0.2);
  assert.deepEqual([c.calls.ring.busy, c.screen.is, c.f.answers.now, c.rings.length], [true, 'busy', undefined, 1]);
  await c.go(7), assert.deepEqual([c.calls.ring, c.calls.trip, c.screen, bought.trust], [null, null, null, TRUST.most]);
  await c.rung(), (c.f.state = 'leaving'), await c.go(0.2);
  assert.deepEqual([c.calls.ring, c.screen], [null, null], 'the receipt needs the room');
});
test('somebody gets in from the street while it rings: it is too late to accept', async () => {
  const c = cab();
  await c.rung(), (c.f.state = 'boarding'), await c.go(0.3);
  assert.deepEqual([c.calls.ring, c.calls.trip, c.f.answers.now], [null, null, undefined]);
});
test('the GPS leads to them, and not where the driver had put a pin, until they are in', async () => {
  const c = cab(), gps = new Gps(c.f.g = Object.assign(c.f.g, { fares: c.f }));
  await gps.set(-610, -984);
  const { goal } = gps;
  await c.rung(), c.f.answers.give(0, 'key');
  const { at } = c.calls.trip;
  assert.deepEqual([gps.dest, gps.free, await gps.set(-610, -984)], [at, false, false]);
  c.calls.over(), assert.equal(gps.dest, null, 'whoever tapped the map meanwhile has taken the pin out'), assert.ok(goal);
});
test('they stand at the kerb once the cab comes near, pay what was promised, and the app is pleased', async () => {
  bought.trust = 50;
  const c = await going(), { trip } = c.calls;
  await c.go(1), assert.equal(trip.p, null);
  Object.assign(c.car, { x: trip.at.x, z: trip.at.z }), await c.go(1);
  assert.deepEqual([trip.p.app, c.f.hail], [trip.extra, [trip.p]]);
  const R = { p: trip.p };
  c.calls.board(R);
  assert.deepEqual([R.app, c.calls.trip, bought.trust, c.notes.at(-1).over], [trip.extra, null, 50 + TRUST.came, 'in']);
  const other = { p: {} };
  c.calls.board(other), assert.equal(other.app, undefined);
});
test('whoever is late is told so first, then the passenger cancels, and that costs some trust', async () => {
  const c = await going(), { trip } = c.calls;
  await c.go(trip.due + 0.5), assert.deepEqual([c.toasts.length, c.screen.secs, c.calls.trip], [1, 0, trip]);
  await c.go(25), assert.equal(c.calls.trip, trip, 'not at once');
  await c.go(100, () => !c.calls.trip), assert.deepEqual([c.calls.trip, bought.trust, c.notes.at(-1).over], [null, TRUST.most + TRUST.late, 'late']);
  const near = await going(), to = near.calls.trip;
  Object.assign(near.car, { x: to.at.x, z: to.at.z }), await near.go(to.ends + 20);
  assert.equal(near.calls.trip, to, 'they see the cab');
});
test('the driver can cancel as well, but is asked first', async () => {
  const c = await going(), { trip } = c.calls;
  c.calls.press(), c.f.answers.give(1, 'key'), assert.equal(c.calls.trip, trip);
  c.calls.press(), await c.go(9), assert.equal(c.calls.trip, trip, 'nothing is no');
  c.calls.press(), c.f.answers.give(0, 'key');
  assert.deepEqual([c.calls.trip, bought.trust, c.notes.at(-1).over], [null, TRUST.most + TRUST.left, 'left']);
});
test('a longer way pays more, and less trust pays less. There is always time enough', () => {
  assert.ok(extra(1500) > extra(300) && extra(300) >= 3 && extra(1500) <= 6);
  assert.ok(extra(800, 20) < extra(800, 60) && extra(800, 60) < extra(800) && extra(300, 0) > 0);
  for (const pace of [5.5, 7.6]) for (const m of [200, 1900]) assert.ok(allowed(m, pace) > m / pace + 40);
});
test('what the app thinks of them is kept, and a new game begins with a new phone', () => {
  const { calls } = cab();
  calls.trusts(-30), calls.turn();
  const again = new Bought();
  assert.deepEqual([again.trust, again.still, again.has.has('phone')], [70, true, true]);
  calls.trusts(-500), assert.equal(bought.trust, 0);
  calls.trusts(500), assert.equal(bought.trust, TRUST.most);
  calls.trusts(-9), bought.clear(), assert.deepEqual([bought.trust, bought.still, bought.has.size], [TRUST.most, false, 0]);
  kept['tarifas-bought'] = JSON.stringify({ has: ['phone'], trust: 'much', still: 1 });
  const odd = new Bought(); assert.deepEqual([odd.trust, odd.still], [100, false]);
  assert.ok(PRICES.phone > PRICES.gps);
});
