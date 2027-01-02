// What the phone's screen says about a call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.location = new URL('http://localhost/');
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { clock, far, words } = await import('./phone.js');

const pressed = (s) => [...words(s)[1].matchAll(/data-does="(\w+)"/g)].map((m) => m[1]);
test('metres and minutes', () => {
  assert.deepEqual([3, 648, 949, 950, 1219].map(far), ['10 μ.', '650 μ.', '950 μ.', '0,9 χλμ.', '1,2 χλμ.'].with(3, `${(0.95).toFixed(1).replace('.', ',')} χλμ.`));
  assert.deepEqual([0, 9, 65, 260].map(clock), ['0:00', '0:09', '1:05', '4:20']);
});
test('a call says what it pays, and with a passenger that nobody can accept', () => {
  const ring = { is: 'ring', extra: 4.5, street: 'Ριζάρη <b>', metres: 400 };
  assert.match(words(ring)[0], /\+4,50 €.*Ριζάρη &lt;b&gt;.*400 μ\./s);
  assert.deepEqual([words(ring)[1], pressed({ is: 'busy', extra: 3 })], ['', []]);
  assert.match(words({ is: 'busy', extra: 3 }).join(), /Έχετε πελάτη.*<button disabled>/s);
});
test('on the way one can cancel, and in the app stop the calls, if there can be any', () => {
  const trip = { is: 'trip', extra: 4.5, street: 'Ριζάρη', metres: 400, secs: 65 };
  assert.match(words(trip)[0], /Σας περιμένουν.*1:05/s), assert.match(words({ ...trip, secs: 0 })[0], /Έχετε αργήσει.*class="late"/s);
  assert.deepEqual([pressed(trip), ...['', 'still', 'off', 'gps'].map((why) => pressed({ is: 'open', trust: 92, why }))], [['press'], ['turn', 'press'], ['turn', 'press'], ['press'], ['press']]);
});
