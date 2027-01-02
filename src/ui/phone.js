// The phone's screen over the road (game/calls.js): who calls and what it pays, how far it is to them and how long they wait, and the app itself with what it thinks of the driver. No maker's name is on it.
import { APP } from '../game/bought.js';
import { el, esc, euro, kbd, presses } from './bits.js';

const KEY = '3'; // the usual one (keys.js)
const WHY = { gps: 'Για να έρχονται κλήσεις χρειάζεται GPS. Το πουλάνε τα γκαράζ.', off: 'Το GPS σας είναι σβηστό. Ανάψτε το για να έρχονται κλήσεις.', still: 'Δεν δέχεστε κλήσεις τώρα.', '': 'Περιμένετε κλήση. Όταν φτάνετε στην ώρα σας, χτυπάει πιο συχνά και δίνει περισσότερα.' };
/** «650 μ.», or «1,2 χλμ.» */
export const far = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} μ.` : `${(m / 1000).toFixed(1).replace('.', ',')} χλμ.`);
/** «2:05» */
export const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

/** s: what `shows` in game/calls.js says. The words on the screen, and the buttons under them. */
export function words(s) {
  const top = (text, sum) => `<p>${text}</p><strong>+${euro(sum)}</strong><small>πάνω από την κούρσα</small>`;
  if (s.is === 'busy') return [`${top('Νέα κλήση', s.extra)}<p>Έχετε πελάτη. Η κλήση πάει σε άλλο ταξί.</p>`, '<button disabled>Αποδοχή</button>'];
  if (s.is === 'ring') return [`${top('Νέα κλήση', s.extra)}<p><b>${esc(s.street)}</b><br>${far(s.metres)} από εσάς</p>`, ''];
  if (s.is === 'trip') return [`<p>${s.secs ? 'Σας περιμένουν' : 'Έχετε αργήσει'}</p><strong class="${s.secs ? '' : 'late'}">${s.secs ? clock(s.secs) : '0:00'}</strong><p><b>${esc(s.street)}</b><br>${far(s.metres)} ακόμη, +${euro(s.extra)}</p>`, `<button data-does="press">${kbd(KEY)}Ακύρωση</button>`];
  return [`<p>Αξιοπιστία</p><strong>${s.trust}%</strong><i style="--trust: ${s.trust}%"></i><p>${WHY[s.why]}</p>`, `${s.why === 'gps' || s.why === 'off' ? '' : `<button data-does="turn">${s.why ? 'Δεχτείτε κλήσεις' : 'Σταματήστε τις κλήσεις'}</button>`}<button data-does="press">${kbd(KEY)}Κλείσιμο</button>`];
}

export class Phone {
  /** press: as on its key. turn: no calls for now, or calls again. */
  constructor(root, { press, turn }) {
    Object.assign(this, { press, turn, was: ['', ''] });
    this.e = el('div', 'phone', `<h3>${esc(APP)}</h3><section></section><footer></footer>`);
    root.append(this.e);
  }
  /** s: null for nothing. The seconds run, and the buttons stay meanwhile: somebody may be pressing one. */
  show(s) {
    if (!s !== !this.on) this.e.classList.toggle('on', (this.on = !!s));
    if (!s) return; // it still reads the same while it goes
    const [text, buttons] = words(s), { was } = this, [, body, foot] = this.e.children;
    this.was = [text, buttons];
    this.e.dataset.is = s.is;
    if (text !== was[0]) body.innerHTML = text;
    if (buttons === was[1]) return;
    foot.innerHTML = buttons;
    for (const b of foot.querySelectorAll('[data-does]')) presses(b, () => this[b.dataset.does]());
  }
}
