/* Endless Arcade: optional Facebook sign-in, on the launcher of the Android app.
 *
 * There is no server. Signing in only shows the player's first name and photo here and puts the name on
 * their challenges; scores stay on the device. The sign-in itself is kept by Facebook's SDK, never by this page.
 *
 * The box stays hidden in a browser, and in an app built without a Facebook App ID (the plugin does not load then).
 */
(() => {
'use strict';
const Cap = window.Capacitor;
const FB = Cap && Cap.Plugins && Cap.Plugins.FacebookLogin;
const KEY = 'arcade.facebook';                         // { name, photo, filled }: what the launcher shows
const box = document.getElementById('account');
if (!FB || !box) return;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

let me = store.get(KEY, null), busy = false;
let turn = 0;                                          // goes up on every tap, so an older answer from Facebook is ignored
const note = el('p', 'acc-note');
note.setAttribute('role', 'status');

/* ---------- Facebook ---------- */
async function signedIn() {
  const { accessToken } = await FB.getCurrentAccessToken();
  return !!accessToken && !accessToken.isExpired;
}
async function loadProfile() {
  const t = turn;
  const p = await FB.getProfile({ fields: ['first_name', 'name', 'picture.width(128).height(128)'] });
  if (t !== turn) return;
  const name = String(p.first_name || p.name || '').trim();
  if (!name) throw new Error('no name');
  const url = p.picture && p.picture.data && p.picture.data.url;
  me = { name, photo: /^https:\/\//.test(url) ? url : '', filled: me ? me.filled : Social.fillName(name) };
  store.set(KEY, me);
}
function forget() {
  if (me && me.filled) Social.clearName(me.filled);    // take back only a name that came from Facebook
  me = null; store.del(KEY);
}
async function signIn() {
  if (busy) return;
  busy = true; turn++; note.textContent = ''; paint();
  try {
    const { accessToken } = await FB.login({ permissions: ['public_profile'] });
    if (accessToken) await loadProfile();              // without a token the player closed Facebook: nothing to say
  } catch (e) {
    note.textContent = 'Could not sign in. Check your connection and try again.';
    FB.logout().catch(() => {});
  }
  busy = false; paint();
}
async function signOut() {
  if (busy) return;
  busy = true; turn++;
  try { await FB.logout(); forget(); note.textContent = 'Signed out.'; }
  catch (e) { note.textContent = 'Could not sign out. Try again.'; }
  busy = false; paint();
  box.querySelector('button').focus({ preventScroll: true });
}
// On opening: show what was saved, then check that Facebook still agrees. Offline, the saved name stays.
async function refresh() {
  const t = turn;
  try {
    let ok = await signedIn();
    if (ok) {
      try { await loadProfile(); }
      catch (e) { ok = await signedIn(); }             // the SDK drops the sign-in when the player removed the app on Facebook
    }
    if (!ok && t === turn) forget();
  } catch (e) {}
  if (t === turn) paint();
}

/* ---------- what it looks like ---------- */
function avatar() {
  const a = el('span', 'acc-photo', Array.from(me.name)[0].toUpperCase());
  a.setAttribute('aria-hidden', 'true');
  if (me.photo) {
    const img = new Image();
    img.alt = ''; img.referrerPolicy = 'no-referrer';
    img.onload = () => a.replaceChildren(img);         // until then, and offline, the first letter shows
    img.src = me.photo;
  }
  return a;
}
function paint() {
  if (me) {
    const row = el('div', 'acc-me'), name = el('span', 'acc-name', me.name), out = el('button', 'acc-out', 'Sign out');
    name.dir = 'auto'; out.type = 'button';
    out.addEventListener('click', signOut);
    row.append(avatar(), name, out);
    box.replaceChildren(row, note);
  } else {
    const b = el('button', 'acc-fb');
    b.type = 'button'; b.disabled = busy;
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14C17.174 2.097 15.943 2 14.643 2 11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>';
    b.append(busy ? 'Opening Facebook\u2026' : 'Continue with Facebook');
    b.addEventListener('click', signIn);
    box.replaceChildren(b, el('p', 'acc-why', 'Puts your name on challenges. Scores stay on this phone.'), note);
  }
  box.hidden = false;
}
paint();
refresh();
})();
