// The phone from a garage (ui/bench.js), and the app on it that calls the driver to a passenger. It rings with somebody in the back too, but then nobody can accept. It needs the GPS: that is what leads to whoever has called.
// A passenger from the app pays something on top of the meter, more for a longer way to them. Whoever comes very late finds nobody there, and the app trusts them less: it rings more seldom then, and pays less on top.
import { bought } from './bought.js';
import { raised } from './decks.js';
import { motorway, waits } from './motorways.js';
import { called } from './way.js';

const SOONEST = [20, 45], FREE = [50, 110], RIDE = [90, 200], AGAIN = 6; // seconds to the first call, from one to the next in an empty cab and with a passenger, and until it looks once more where nobody was found
const RINGS = 15, SHORT = 6; // seconds that it rings, and when nobody can accept
const TONE = 2.4; // seconds from one ring to the next
const FAR = [300, 1000], WAY = [200, 1900], REACH = 120; // metres to whoever calls, as the crow flies and by the streets, and how far the next street may be from there
const START = 2.5, PER_KM = 2; // euros on top of the meter
const SPARE = 1.25, MORE = 45; // how much longer than a good driver one may take, and seconds besides
const LATE = [30, 90]; // seconds after that until they give up: nobody knows when
const SEEN = 260, NEAR = 60; // metres from where on they stand at the kerb, and from where on they see the cab and stay
const OPEN = 12; // seconds that the app stays open by itself
/** What the app thinks of the driver, from 0 to 100, and what changes it: there in time, too late, and one who has accepted and does not go. */
export const TRUST = { most: 100, came: 3, late: -5, left: -8 };

const between = ([a, b]) => a + Math.random() * (b - a);
/** Euros on top, for so many metres to the passenger. */
export const extra = (metres, trust = TRUST.most) => Math.round((START + (metres / 1000) * PER_KM) * (0.4 + (0.6 * trust) / TRUST.most) * 2) / 2;
/** How many seconds one has for so many metres. pace: of this driver's rank (fares.js). */
export const allowed = (metres, pace) => (metres / pace) * SPARE + MORE;

/** Part of Fares. ring: a call that nobody has answered yet, trip: the passenger to whom the cab is on its way. */
export class Calls {
  constructor(fares) {
    Object.assign(this, { f: fares, ring: null, trip: null, seeks: false, open: 0, wait: between(SOONEST), had: bought.has.has('phone') });
  }
  get has() {
    return bought.has.has('phone');
  }
  /** Why it does not ring, or ''. */
  get why() {
    return !bought.has.has('gps') ? 'gps' : bought.off ? 'off' : bought.still ? 'still' : '';
  }
  /** Whether a call would disturb nobody. */
  get fits() {
    const { f } = this, { g, ride: R } = f;
    if (f.hush > 0 || f.queue.length || f.talk.busy || f.answers.now || f.paper > 0 || g.map?.open || g.followers?.busy) return false;
    return f.state === 'free' ? !f.stranger && !f.second : f.state === 'ride' && R.t > 20 && !R.host && !R.out && !R.ask;
  }
  update(dt) {
    const { has } = this;
    if (has && !this.had) this.open = OPEN; // they drive out of the garage with it
    this.had = has;
    if (!has) return this.clear(), this.shows();
    if (this.open > 0) this.open -= dt;
    if (this.trip) this.going(dt);
    else if (this.ring) this.rings(dt);
    else if (!this.why && !this.seeks && (this.wait -= dt) <= 0 && this.fits) void this.call();
    this.shows();
  }
  /** Until the next one. */
  rest() {
    this.wait = between(this.f.state === 'ride' ? RIDE : FREE) * (2 - bought.trust / TRUST.most);
  }
  /** Somebody looks for a cab. */
  async call() {
    const { f } = this, { record } = f.g;
    if (f.state !== 'free') {
      this.ring = { busy: true, extra: extra(between(FAR), bought.trust), left: SHORT, next: 0 };
      return void record.note('call', { busy: true });
    }
    this.seeks = true;
    const at = await this.finds().catch(() => null); // the line may be bad
    this.seeks = false;
    if (!at || !this.has || this.why || f.state !== 'free' || !this.fits) return this.hold(null), void (this.wait = AGAIN);
    const ring = (this.ring = { ...at, extra: extra(at.metres, bought.trust), left: RINGS, next: 0 });
    // own: there is nothing to hear first. Whoever says nothing has not accepted
    ring.q = f.answers.ask({ to: 'app', says: ['Αποδοχή', 'Απόρριψη'], silent: 1, secs: RINGS, own: true, give: (i, by) => this.ring === ring && this.answer(!i, by) });
  }
  /** A place by a street some way off, with the streets to it: { at, metres }, or null. */
  async finds() {
    const { f } = this, { car, nav, pieces } = f.g, a = Math.random() * 2 * Math.PI, d = between(FAR), spot = { x: car.x + Math.cos(a) * d, z: car.z + Math.sin(a) * d };
    await pieces?.hold('call', pieces.along(spot)); // the streets there have to come first
    const hit = nav.nearest(spot.x, spot.z, REACH, (e) => e.main && e.cls <= 4 && e.name && e.len > 24 && !motorway(nav, e) && !nav.shut.has(e));
    if (!hit || raised(hit.e, hit.x, hit.z)) return null;
    const { e } = hit, s = Math.min(Math.max(hit.s, 9), e.len - 9), [x, z] = nav.at(e, s, 1);
    if (!waits(nav, e, x, z)) return null;
    const at = { x, z, px: x, pz: z, e, s, en: '', street: called(nav.names[e.name])[0] }, plan = f.ways.plan(car, at);
    if (!plan || plan.dist < WAY[0] || plan.dist > WAY[1]) return null;
    await pieces?.hold('call', pieces.along(at, plan.legs));
    return { at, metres: plan.dist };
  }
  rings(dt) {
    const { f, ring } = this;
    if (ring.q && f.state !== 'free') return this.answer(false, 'boarding'); // somebody gets in from the street
    if ((ring.next -= dt) <= 0) (ring.next = TONE), f.g.sound.phone?.();
    if (ring.busy && ((ring.left -= dt) <= 0 || f.state !== 'ride')) (this.ring = null), this.rest();
  }
  answer(yes, by) {
    const { f, ring } = this, { record, sound } = f.g;
    this.ring = null;
    f.answers.drop(ring.q);
    record.note('call', { yes, by, metres: Math.round(ring.metres), extra: ring.extra });
    if (!yes) return this.hold(null), this.rest();
    const due = allowed(ring.metres, f.level.pace);
    this.trip = { at: ring.at, metres: ring.metres, extra: ring.extra, t: 0, due, ends: due + between(LATE), p: null, tries: 0, warned: false };
    this.open = 0;
    sound.card?.();
  }
  /** On the way to them. */
  going(dt) {
    const { f, trip } = this, { car, hud, followers } = f.g, { at } = trip, d = Math.hypot(at.x - car.x, at.z - car.z);
    if (f.state !== 'free') return; // they are getting in
    if (followers?.busy) return this.over(); // somebody who watches has been picked meanwhile
    trip.t += dt;
    if (trip.p && !f.hail.includes(trip.p)) trip.p = null; // the cab was far away for a while
    if (!trip.p && d < SEEN && (trip.tries -= dt) <= 0) this.stands(d);
    if (this.trip !== trip) return;
    if (!trip.warned && trip.t > trip.due) (trip.warned = true), hud.toast('Ο πελάτης περιμένει ώρα. Αν αργήσετε κι άλλο, θα ακυρώσει.', 6);
    if (trip.t > trip.ends && d > NEAR) this.over('late');
  }
  /** They come out to the kerb. */
  stands(d) {
    const { f, trip } = this, { nav } = f.g, { at } = trip, { e } = at;
    trip.tries = 0.5;
    let spot;
    const road = () => {
      const s = Math.min(Math.max(at.s + (Math.random() - 0.5) * 50, 9), e.len - 9), [x, z] = nav.at(e, s, 1);
      return (spot = { e, s, x, z });
    };
    trip.p = f.addHailer(0, 0, false, null, road, { app: trip.extra }) ?? null;
    if (trip.p) return void Object.assign(at, spot, { px: trip.p.x, pz: trip.p.z }); // the GPS goes there now
    if (d < NEAR / 2) this.over('nobody'); // no room for them there: it is not the driver's fault
  }
  /** It comes to nothing. why: 'late' (they have cancelled), 'left' (the driver has), 'nobody', or nothing for what needs no word. */
  over(why) {
    const { f, trip } = this, { hud, record } = f.g;
    if (!trip) return;
    this.trip = null;
    if (trip.p) f.drop(trip.p);
    if (trip.q) f.answers.drop(trip.q);
    this.hold(null);
    this.rest();
    if (!why) return;
    const by = TRUST[why] ?? 0;
    this.trusts(by);
    record.note('call', { over: why, secs: Math.round(trip.t), trust: bought.trust });
    hud.toast({ late: `Ο πελάτης ακύρωσε, αργήσατε. Αξιοπιστία ${by}%`, left: `Ακυρώσατε την κλήση. Αξιοπιστία ${by}%`, nobody: 'Ο πελάτης δεν φάνηκε. Η αξιοπιστία σας μένει όπως ήταν.' }[why].replace('-', '−'), 6);
  }
  trusts(by) {
    bought.trust = Math.min(TRUST.most, Math.max(0, bought.trust + by));
    bought.save();
  }
  /** Somebody has got in. */
  board(R) {
    const { trip } = this;
    if (!R.p.app || !trip) return;
    R.app = trip.extra;
    if (trip.q) this.f.answers.drop(trip.q);
    this.trip = null;
    this.hold(null);
    if (trip.t <= trip.due) this.trusts(TRUST.came);
    this.rest();
    this.f.g.record.note('call', { over: 'in', secs: Math.round(trip.t), trust: bought.trust });
  }
  /** The driver presses the phone, or its key: the app opens and closes, or asks whether they will not go after all. False if there is none. */
  press() {
    const { f, trip } = this;
    if (!this.has) return false;
    if (this.ring) return true; // it has its own two buttons
    if (!trip) return (this.open = this.open > 0 ? 0 : Infinity), true;
    if (!trip.q && f.state === 'free' && !f.answers.now) trip.q = f.answers.ask({ to: 'app', says: ['Ακυρώστε την κλήση', 'Συνεχίζω'], silent: 1, secs: 8, own: true, give: (i) => { trip.q = null; if (!i && this.trip === trip) this.over('left'); } });
    return true;
  }
  /** No calls for now, or calls again. */
  turn() {
    bought.still = !bought.still;
    bought.save();
    if (bought.still && this.ring?.q) this.answer(false, 'still');
  }
  /** What the sign over the road says on the way. p: whoever is nearest, d: how far. */
  line(p, d) {
    const { f } = this, { car } = f.g;
    if (!p) return '';
    return f.comes(p, d) ? 'Σταματήστε εδώ. Είναι ο πελάτης της κλήσης' : `Ο πελάτης σας, ${f.whereTo(p, (p.x - car.x) * Math.cos(car.h) + (p.z - car.z) * Math.sin(car.h) > 0)}`;
  }
  /** What stands on the phone: see ui/phone.js. */
  shows() {
    const { f, ring, trip } = this, { hud, map, car } = f.g, to = trip?.p ?? trip?.at;
    if (map?.open) return hud.phone?.(null); // it has the whole screen
    if (ring) return hud.phone?.(ring.busy ? { is: 'busy', extra: ring.extra } : { is: 'ring', extra: ring.extra, street: ring.at.street, metres: ring.metres });
    if (trip && f.state === 'free') return hud.phone?.({ is: 'trip', extra: trip.extra, street: trip.at.street, metres: (!trip.p && map?.guide?.dest === trip.at && map.guide.plan && map.guide.left) || Math.hypot(to.x - car.x, to.z - car.z), secs: Math.max(0, Math.ceil(trip.due - trip.t)) });
    hud.phone?.(this.has && this.open > 0 && !(f.paper > 0) && f.state !== 'leaving' ? { is: 'open', trust: bought.trust, why: this.why } : null);
  }
  hold(spots) {
    void this.f.g.pieces?.hold('call', spots);
  }
  /** Without a word: a new game, or there is no phone any more. */
  clear() {
    if (this.ring?.q) this.f.answers.drop(this.ring.q);
    this.ring = null;
    this.open = 0;
    this.over();
  }
}
