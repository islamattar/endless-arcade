/* Endless Arcade: sharing and friend challenges, used by the launcher and all six games.
 *
 * There is no server. A challenge is a short code (game, score, name) that travels inside the shared
 * message, so it works in any chat app. The checksum only catches typos and cut-off codes; it does not
 * stop somebody inventing a score.
 */
(() => {
'use strict';

// Public web address of this folder. Shared messages carry a link to it that opens the challenge in any browser.
// Leave it empty ('') to share a code to paste instead.
const PLAY_URL = 'https://islamattar.github.io/endless-arcade/';

const GAMES = {
  orbitsnap:  { id: 'o', name: 'Orbit Snap',  path: 'orbit-snap',  color: '#5ab8ff' },
  swinglatch: { id: 's', name: 'Swing Latch', path: 'swing-latch', color: '#ffd166' },
  fliprun:    { id: 'f', name: 'Flip Run',    path: 'flip-run',    color: '#ff4fd8' },
  coreguard:  { id: 'c', name: 'Core Guard',  path: 'core-guard',  color: '#53f3c3' },
  tightfit:   { id: 't', name: 'Tight Fit',   path: 'tight-fit',   color: '#a6f35a' },
  wallkick:   { id: 'w', name: 'Wall Kick',   path: 'wall-kick',   color: '#ff7a45' },
};
const NAME_MAX = 14, SCORE_MAX = 99999;

const ROOT = new URL('.', document.currentScript.src).href;
const Cap = window.Capacitor;
const NATIVE = !!(Cap && Cap.Plugins && Cap.Plugins.Share);

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------- challenge codes ---------- */
// Names come from other people: keep them short, on one line, and free of characters that could reorder text.
function cleanName(s) {
  s = String(s == null ? '' : s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}|]/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, NAME_MAX).join('').trim();
}
// Keeps a right-to-left name from pulling the score next to it out of order.
const iso = s => '\u2068' + s + '\u2069';
const who = name => name ? iso(name) : 'your friend';

function checksum(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return (h % 1296).toString(36).padStart(2, '0');
}
function encode(key, score, name) {
  const bytes = new TextEncoder().encode(`${GAMES[key].id}|${score}|${cleanName(name)}`);
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `EA1-${body}.${checksum(body)}`;
}
// Finds a code anywhere in the text, so a whole message or link can be pasted. Returns null when there is none.
function decode(text) {
  for (const m of String(text || '').matchAll(/EA1-([A-Za-z0-9_-]{4,120})\.([0-9a-z]{2})/g)) {
    if (checksum(m[1]) !== m[2]) continue;
    try {
      const raw = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
      const [id, score, name] = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, c => c.charCodeAt(0))).split('|');
      const key = Object.keys(GAMES).find(k => GAMES[k].id === id);
      if (key && /^[1-9]\d{0,4}$/.test(score) && +score <= SCORE_MAX) return { key, score: +score, name: cleanName(name) };
    } catch (e) {}
  }
  return null;
}

/* ---------- saved challenges: one per game, the latest accepted ---------- */
function goalFor(key) {
  const g = store.get('arcade.challenges', {})[key];
  return g && g.score > 0 ? g : null;
}
function saveGoal(key, goal) {
  const all = store.get('arcade.challenges', {});
  all[key] = goal;
  store.set('arcade.challenges', all);
}

/* ---------- message, link and picture ---------- */
function baseUrl() {
  if (PLAY_URL) return PLAY_URL.replace(/\/*$/, '/');
  if (NATIVE || !/^https?:$/.test(location.protocol) || /^(localhost|127\.|\[::1\])/.test(location.hostname)) return '';
  return ROOT;
}
function message(key, score, name) {
  const game = GAMES[key].name, goal = goalFor(key), code = encode(key, score, name), base = baseUrl();
  const brag = goal && goal.won && score > goal.score
    ? `I beat your ${goal.score} in ${game} with ${score}. Your turn!`
    : `My best in ${game} is ${score}. Can you beat it?`;
  const link = base ? `${base}?c=${code}` : '';
  return { brag, link, full: link ? `${brag}\n${link}` : `${brag}\nOpen Endless Arcade, tap \u201cEnter a challenge\u201d and paste this message.\n${code}` };
}

function drawCard(cv, key, score, name) {
  const S = 1080, c = cv.getContext('2d'), game = GAMES[key];
  cv.width = cv.height = S;
  c.fillStyle = '#07060f'; c.fillRect(0, 0, S, S);
  const glow = c.createRadialGradient(S / 2, 520, 40, S / 2, 520, 620);
  glow.addColorStop(0, game.color + '55'); glow.addColorStop(1, game.color + '00');
  c.fillStyle = glow; c.fillRect(0, 0, S, S);
  c.strokeStyle = game.color; c.lineWidth = 10; c.lineCap = 'round'; c.setLineDash([46, 40]);
  c.beginPath(); c.arc(S / 2, 560, 275, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(S / 2 - 194, 560 - 194, 24, 0, Math.PI * 2); c.fill();

  c.textAlign = 'center'; c.textBaseline = 'middle';
  const put = (str, y, size, color, weight, max = 940) => {
    const font = px => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    c.font = font(size);
    const w = c.measureText(str).width;
    if (w > max) c.font = font(size * max / w);
    c.fillStyle = color; c.fillText(str, S / 2, y);
  };
  put(game.name.toUpperCase(), 130, 104, '#fff', 900);
  put(name ? `${iso(name)} scored` : 'My best', 455, 44, 'rgba(255,255,255,.75)', 700, 420);
  put(String(score), 585, 210, game.color, 900, 470);
  put('CAN YOU BEAT IT?', 925, 72, '#fff', 900);
  const base = baseUrl();
  put(base ? base.replace(/^https?:\/\//, '').replace(/\/$/, '') : 'ENDLESS ARCADE', 1005, 34, 'rgba(255,255,255,.6)', 700);
}

/* ---------- styles ---------- */
const css = document.createElement('style');
css.textContent = `
.ea-act { position: fixed; z-index: 3; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; gap: 12px;
  padding: 0 16px; pointer-events: none; opacity: 0; visibility: hidden; transition: opacity .2s ease;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #fff; text-align: center; }
.ea-act.on { opacity: 1; visibility: visible; }
.ea-act.on button { pointer-events: auto; }
.ea-act p { margin: 0; font-size: 16px; font-weight: 800; }
.ea-act p:empty { display: none; }
@media (orientation: landscape) and (max-height: 480px) {          /* a phone on its side: use the empty corner */
  .ea-act { left: auto; right: 16px; padding: 0; top: auto !important; bottom: 16px !important; align-items: flex-end; }
}
.ea-toast { position: fixed; z-index: 3; left: 50%; top: 21%; transform: translateX(-50%); white-space: nowrap; pointer-events: none;
  padding: 10px 18px; border-radius: 999px; background: #ffd166; color: #07060f; opacity: 0; transition: opacity .2s ease;
  font: 900 17px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.ea-toast.on { opacity: 1; }
.ea-btn { min-height: 48px; padding: 0 20px; border-radius: 14px; border: 1px solid rgba(255,255,255,.2); background: #1b1930; color: #fff;
  font: 800 15px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent; }
.ea-btn:active { transform: scale(.97); }
.ea-btn:focus-visible, .ea-x:focus-visible, .ea-in:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.ea-btn.main { background: var(--c, #ffd166); border-color: transparent; color: #07060f; }
.ea-shade { position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; overflow: auto; overscroll-behavior: contain; touch-action: pan-y;
  padding: calc(env(safe-area-inset-top, 0px) + 16px) 16px calc(env(safe-area-inset-bottom, 0px) + 16px); background: rgba(3,3,10,.86); }
.ea-panel { position: relative; box-sizing: border-box; width: 100%; max-width: 400px; padding: 20px; border-radius: 22px; background: #12101f;
  border: 1px solid rgba(255,255,255,.12); color: #fff; font: 500 15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.ea-panel h2 { margin: 0 44px 14px 0; font-size: 21px; line-height: 1.2; font-weight: 900; }
.ea-panel p { margin: 0 0 14px; color: rgba(255,255,255,.8); }
.ea-panel canvas { position: static; inset: auto; display: block; width: min(100%, 34vh); height: auto; aspect-ratio: 1; margin: 0 auto 14px; border-radius: 16px; }
.ea-panel label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 700; color: rgba(255,255,255,.75); }
.ea-in { box-sizing: border-box; width: 100%; padding: 12px 14px; margin-bottom: 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,.22);
  background: #07060f; color: #fff; font: 600 16px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; resize: none;
  -webkit-user-select: text; user-select: text; }
.ea-in::placeholder { color: rgba(255,255,255,.5); }
.ea-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ea-row .ea-btn { padding: 0 8px; }
.ea-row .wide { grid-column: 1 / -1; }
.ea-x { position: absolute; top: 10px; right: 10px; width: 44px; height: 44px; border: 0; border-radius: 22px; background: transparent; color: #fff; cursor: pointer; }
.ea-x svg { display: block; margin: auto; width: 20px; height: 20px; }
.ea-note { min-height: 22px; margin: 12px 0 0 !important; text-align: center; font-size: 14px; font-weight: 700; }
@media (prefers-reduced-motion: reduce) { .ea-act, .ea-toast { transition: none; } }`;
document.head.appendChild(css);

/* ---------- small DOM helpers (text only, never HTML, because names come from other people) ---------- */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(label, onClick, cls = '') {
  const b = el('button', 'ea-btn ' + cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
// The games listen for keys and presses on the whole window: keep ours to ourselves.
function shield(node) {
  for (const t of ['pointerdown', 'keydown', 'keyup', 'contextmenu']) node.addEventListener(t, e => e.stopPropagation());
}

/* ---------- panel ---------- */
let closePanel = null;
function openPanel(title, color, build) {
  if (closePanel) closePanel();
  const before = document.activeElement;
  const shade = el('div', 'ea-shade'), panel = el('div', 'ea-panel');
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', title);
  panel.style.setProperty('--c', color);
  const x = el('button', 'ea-x');
  x.type = 'button'; x.setAttribute('aria-label', 'Close');
  x.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 4 16 16M16 4 4 16"/></svg>';
  panel.append(x, el('h2', '', title));
  // While the panel is open no key may reach the game behind it, even when nothing in the panel has focus.
  const keys = e => {
    if (e.key === 'Escape' && e.type === 'keydown') { e.stopPropagation(); close(); }
    else if (!shade.contains(e.target)) { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); x.focus(); } }
  };
  document.addEventListener('keydown', keys, true); document.addEventListener('keyup', keys, true);
  const close = closePanel = () => {
    closePanel = null; shade.remove();
    document.removeEventListener('keydown', keys, true); document.removeEventListener('keyup', keys, true);
    if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
  };
  x.addEventListener('click', close);
  shade.addEventListener('click', e => { if (e.target === shade) close(); });
  shade.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;                       // keep Tab inside the panel
    const f = [...panel.querySelectorAll('button, input, textarea')];
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  shield(shade);
  build(panel, close);
  shade.append(panel);
  document.body.append(shade);
  x.focus({ preventScroll: true });
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  const t = el('textarea', 'ea-in', text);             // older WebViews, or a page without https
  t.style.cssText = 'position:fixed;top:0;opacity:0';
  (document.querySelector('.ea-panel') || document.body).append(t); t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  t.remove();
  return ok;
}

/* ---------- share ---------- */
function openShare(key, score) {
  openPanel('Challenge a friend', GAMES[key].color, panel => {
    const card = el('canvas'), note = el('p', 'ea-note');
    note.setAttribute('role', 'status');
    let name = cleanName(store.get('arcade.name', ''));
    const paint = () => {
      drawCard(card, key, score, name);
      card.setAttribute('role', 'img');
      card.setAttribute('aria-label', `Score card: ${GAMES[key].name}, ${score}`);
    };
    paint();

    const label = el('label', '', 'Your name, so they know who to beat');
    const input = el('input', 'ea-in');
    input.id = 'ea-name'; label.htmlFor = 'ea-name';
    input.maxLength = NAME_MAX; input.value = name; input.placeholder = 'Name or nickname'; input.dir = 'auto';
    input.autocomplete = 'nickname'; input.enterKeyHint = 'done';
    input.addEventListener('input', () => { name = cleanName(input.value); store.set('arcade.name', name); paint(); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });

    const msg = () => message(key, score, name);
    const open = url => { window.open(url, '_blank'); };
    const blob = () => new Promise((ok, no) => card.toBlob(b => b ? ok(b) : no(new Error('no image')), 'image/png'));
    const cancelled = e => e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''));

    async function shareSheet() {
      note.textContent = '';
      const text = msg().full;
      try {
        if (NATIVE) {
          const P = Cap.Plugins, files = [];
          try {
            const data = card.toDataURL('image/png').split(',')[1];
            files.push((await P.Filesystem.writeFile({ path: 'endless-arcade-score.png', data, directory: 'CACHE' })).uri);
          } catch (e) {}                               // no picture is fine, the message still goes out
          await P.Share.share(files.length ? { text, files, dialogTitle: 'Challenge a friend' } : { text, dialogTitle: 'Challenge a friend' });
        } else {
          const data = { text };
          const file = new File([await blob()], 'endless-arcade-score.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ text, files: [file] })) data.files = [file];
          await navigator.share(data);
        }
      } catch (e) { if (!cancelled(e)) note.textContent = 'Sharing did not open. Try Copy message instead.'; }
    }
    async function savePicture() {
      const a = el('a'), url = URL.createObjectURL(await blob());
      a.href = url; a.download = 'endless-arcade-score.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      note.textContent = 'Picture saved.';
    }

    const row = el('div', 'ea-row');
    if (NATIVE || navigator.share) row.append(button('Share picture and challenge', shareSheet, 'main wide'));
    row.append(button('WhatsApp', () => open('https://wa.me/?text=' + encodeURIComponent(msg().full))));
    row.append(button('Telegram', () => {
      const m = msg();
      open(m.link ? `https://t.me/share/url?url=${encodeURIComponent(m.link)}&text=${encodeURIComponent(m.brag)}` : 'https://t.me/share/url?url=' + encodeURIComponent(m.full));
    }));
    row.append(button('X', () => open('https://x.com/intent/post?text=' + encodeURIComponent(msg().full))));
    // Facebook only accepts a link, so its button needs a public address. Without one it is still in the phone's share sheet.
    if (msg().link) row.append(button('Facebook', () => open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(msg().link))));
    row.append(button('Copy message', async () => { note.textContent = await copyText(msg().full) ? 'Copied. Paste it to a friend.' : 'Could not copy on this device.'; }));
    if (!NATIVE) row.append(button('Save picture', () => savePicture().catch(() => { note.textContent = 'Could not save the picture.'; })));
    if (row.children.length % 2 === (row.querySelector('.wide') ? 0 : 1)) row.lastChild.classList.add('wide');
    panel.append(card, label, input, row, note);
  });
}

/* ---------- receiving a challenge (launcher) ---------- */
function openInvite(ch) {
  const game = GAMES[ch.key];
  openPanel(`${ch.name ? iso(ch.name) : 'A friend'} challenged you`, game.color, (panel, close) => {
    const best = store.get(ch.key + '.best', 0);
    panel.append(el('p', '', `Score more than ${ch.score} in ${game.name} to win.` + (best > ch.score ? ` Your best is already ${best}, but this one starts fresh.` : best > 0 ? ` Your best so far is ${best}.` : '')));
    const row = el('div', 'ea-row');
    row.append(
      button('Play now', () => { saveGoal(ch.key, { score: ch.score, name: ch.name, won: false }); location.href = `${ROOT}${game.path}/index.html?hub`; }, 'main wide'),
      button('Not now', close, 'wide'));
    panel.append(row);
  });
}
function openEnter() {
  openPanel('Enter a challenge', '#ffd166', panel => {
    const label = el('label', '', 'Paste the message your friend sent'), box = el('textarea', 'ea-in'), note = el('p', 'ea-note');
    box.id = 'ea-code'; label.htmlFor = 'ea-code'; box.rows = 4; box.placeholder = 'EA1-\u2026'; box.dir = 'auto';
    box.autocapitalize = 'off'; box.spellcheck = false;
    note.setAttribute('role', 'status');
    const go = () => {
      const ch = decode(box.value);
      if (ch) openInvite(ch);
      else note.textContent = box.value.trim() ? 'No valid code in there. Copy the whole message, including the part that starts with EA1.' : 'Paste the message first.';
    };
    box.addEventListener('input', () => { note.textContent = ''; const ch = decode(box.value); if (ch) openInvite(ch); });
    panel.append(label, box, button('Open challenge', go, 'main'), note);
    panel.querySelector('.main').style.width = '100%';
  });
}

/* ---------- in a game: call tick() every frame ---------- */
function game(key) {
  const box = el('div', 'ea-act'), line = el('p'), toast = el('div', 'ea-toast');
  let best = 0, seen = '', since = 0, shown = false;
  let goal = goalFor(key), toastTimer = 0;
  const btn = button('Challenge a friend', () => openShare(key, best), 'main');
  toast.setAttribute('role', 'status');
  box.style.setProperty('--c', GAMES[key].color);
  shield(btn);
  box.append(line, btn);
  document.body.append(box, toast);

  function place(state) {
    if (state === 'menu') { box.style.top = 'auto'; box.style.bottom = 'calc(env(safe-area-inset-bottom, 0px) + 20px)'; return; }
    const u = Math.min(innerWidth, innerHeight * 0.62) / 400;        // the games' own text unit
    box.style.bottom = 'auto'; box.style.top = innerHeight * 0.3 + 180 * u + 'px';
  }
  function show(state, score) {
    shown = true;
    const need = goal && !goal.won ? goal.score - score + 1 : 0;
    line.textContent = !goal || state === 'menu' ? ''               // the menu shows it in the game's own best line
      : goal.won ? (score > goal.score ? `You beat ${who(goal.name)}\u2019s ${goal.score}!` : '')
      : `${need} more to beat ${who(goal.name)}`;
    btn.style.display = best > 0 ? '' : 'none';
    btn.textContent = goal && goal.won && best > goal.score ? 'Send your score back' : 'Challenge a friend';
    place(state);
    box.classList.toggle('on', best > 0 || !!line.textContent);
  }
  window.addEventListener('resize', () => { if (shown) place(seen); });

  return {
    // the small line under the score
    hud: b => goal && !goal.won
      ? (b > 0 ? `BEST ${b}  \u00b7  ` : '') + `BEAT ${goal.name ? iso(goal.name.toUpperCase()) : 'FRIEND'} ${goal.score}`
      : `BEST ${b}`,
    open: () => !!goal && !goal.won,                                // a friend's score is still waiting to be beaten
    tick(state, score, bestNow) {
      best = bestNow;
      if (state !== seen) { seen = state; since = performance.now(); if (shown) { shown = false; box.classList.remove('on'); } }
      if (state === 'play' && goal && !goal.won && score > goal.score) {
        goal.won = true; saveGoal(key, goal);
        toast.textContent = `You beat ${who(goal.name)}!`; toast.classList.add('on');
        clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('on'), 2200);
      }
      // after a crash, wait a moment so a frantic last tap does not land on the button
      if (!shown && (state === 'menu' || state === 'dead') && performance.now() - since > (state === 'dead' ? 700 : 0)) show(state, score);
    }
  };
}

/* ---------- on the launcher ---------- */
function launcher() {
  const params = new URLSearchParams(location.search);
  if (!params.has('c')) return;
  const ch = decode(params.get('c'));
  history.replaceState(null, '', location.pathname);   // a reload should not ask again
  if (ch) openInvite(ch);
  else openPanel('This challenge link is broken', '#ffd166', (panel, close) => {
    panel.append(el('p', '', 'Part of it is missing. Ask your friend to send it again, or paste the whole message under \u201cEnter a challenge\u201d.'), button('OK', close, 'main'));
  });
}

window.Social = {
  game, launcher, openEnter, encode, decode,
  goalText(key) {
    const g = goalFor(key);
    if (!g) return '';
    const name = g.name ? iso(g.name.toUpperCase()) : 'FRIEND';
    return g.won ? `\u2713 BEAT ${name}` : `BEAT ${g.score}  \u00b7  ${name}`;
  },
  // Signing in (account.js) offers a name for challenges. A name the player typed wins. Returns the name used, or ''.
  fillName(name) {
    if (cleanName(store.get('arcade.name', ''))) return '';
    name = cleanName(name); store.set('arcade.name', name);
    return name;
  },
  clearName(name) { if (store.get('arcade.name', '') === name) store.set('arcade.name', ''); },
  // Android Back: true when it closed an open panel
  back() { if (!closePanel) return false; closePanel(); return true; }
};
})();
