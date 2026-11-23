/* Miller Bowl Pick 'Em — ESPN college bowl scores + Firebase (name + phone number login) */
(function () {
'use strict';
const CFG = window.PICKEM_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard';
const now = new Date();
const SEASON = Number(CFG.season) || (now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1);
const LIVE_MS = 30 * 1000; // refresh while games are on
const IDLE_MS = 5 * 60 * 1000; // refresh otherwise
// Keep the same in firestore.rules.
const ADMIN_EMAIL = String(CFG.commissioner || '').toLowerCase();
// Players log in with name + phone number. Behind the scenes that's a Firebase
// email/password account on this made-up domain (no email is ever sent).
const PLAYER_DOMAIN = 'players.millerbowlpickem.app';
const HIDE = (CFG.hideBowls || []).map((s) => String(s).toLowerCase()).filter(Boolean);

const S = {
  user: null, admin: false, players: {}, status: {}, rawDocs: [], docs: [],
  games: null, // null = still loading; [] = nothing from ESPN yet
  loadFailed: false, tab: 'picks', updated: 0, busy: false,
  draft: { picks: {}, tb: null, paid: null }, draftName: null, saving: false,
  adminEdit: null, // commissioner's pick editor: { uid, picks: {}, tb }
};
try { const t = localStorage.getItem('mbp:tab'); if (t === 'board' || t === 'rules') S.tab = t; } catch (e) {}

/* ---------------- header bits ---------------- */
const venmo = String(CFG.venmo || '').replace(/^@/, '');
const fee = CFG.entryFee || '';
if (venmo) {
  $('venmoTag').textContent = '@' + venmo;
  $('venmoLink').href = 'https://venmo.com/u/' + encodeURIComponent(venmo);
  $('venmoLink').hidden = false;
}
$('fee').textContent = fee;
$('paybar').hidden = !venmo && !fee && !(Number(CFG.potPerEntry) > 0);
const feeAmt = (fee.match(/\$\s?\d+(\.\d\d)?/) || [''])[0];

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
function setTab(t) {
  S.tab = t;
  try { localStorage.setItem('mbp:tab', t); } catch (e) {}
  render();
  window.scrollTo({ top: 0 });
}

let toastT;
const why = (e) => (e && e.code ? ' (' + String(e.code).replace(/^(auth|firestore)\//, '') + ')' : '');
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4000);
}

/* ---------------- Firebase ---------------- */
const fbOn = !!(CFG.firebase && CFG.firebase.apiKey && !/PASTE/.test(CFG.firebase.apiKey) && window.firebase);
let auth = null, db = null, FV = null;
if (fbOn) {
  firebase.initializeApp(CFG.firebase);
  auth = firebase.auth();
  db = firebase.firestore();
  FV = firebase.firestore.FieldValue;
  auth.onAuthStateChanged((u) => {
    const email = u && u.email ? u.email.toLowerCase() : '';
    S.admin = !!(u && ADMIN_EMAIL && email === ADMIN_EMAIL && u.emailVerified);
    S.user = u && email.endsWith('@' + PLAYER_DOMAIN) ? u : null;
    render();
  });
  db.collection('players').onSnapshot((snap) => {
    S.players = {};
    snap.forEach((d) => { S.players[d.id] = d.data(); });
    render();
  }, (e) => console.warn('players', e));
  // One pick sheet per player for the whole bowl season: "<season>_<uid>".
  db.collection('picks').where('season', '==', SEASON).onSnapshot((snap) => {
    S.rawDocs = snap.docs.map((d) => parseSheet(d.data({ serverTimestamps: 'estimate' })));
    mergeDocs(); render();
  }, (e) => console.warn('picks', e));
  // Commissioner's marks per player: confirmed (paid), removed, fixPicks / fixTb (his edits).
  db.collection('status').where('season', '==', SEASON).onSnapshot((snap) => {
    S.status = {};
    snap.forEach((d) => { S.status[d.id] = d.data(); });
    mergeDocs(); render();
  }, (e) => console.warn('status', e));
}
// The commissioner's changes (fixPicks = { gameId: team }, fixTb) always count, whenever he makes them.
function mergeDocs() {
  const out = S.rawDocs.map((d) => Object.assign({}, d, { picks: Object.assign({}, d.picks) }));
  const byUid = {};
  out.forEach((d) => { byUid[d.uid] = d; });
  Object.keys(S.status).forEach((id) => {
    const st = S.status[id];
    const fixes = st.fixPicks || {};
    if (!Object.keys(fixes).length && typeof st.fixTb !== 'number') return;
    const uid = id.slice(id.indexOf('_') + 1);
    let d = byUid[uid];
    if (!d) { d = { uid, season: SEASON, picks: {}, tb: null, tbAt: 0, paid: false }; out.push(d); byUid[uid] = d; }
    Object.keys(fixes).forEach((gid) => { if (fixes[gid]) d.picks[gid] = { team: fixes[gid], at: -Infinity, fixed: true }; });
    if (typeof st.fixTb === 'number') { d.tb = st.fixTb; d.tbAt = -Infinity; d.tbFixed = true; }
  });
  S.docs = out;
}
// g_<gameId> = team picked, at_<gameId> = server time of that pick.
function parseSheet(d) {
  const picks = {};
  Object.keys(d).forEach((k) => {
    if (k.startsWith('g_')) { const id = k.slice(2); picks[id] = { team: d[k], at: tsMs(d['at_' + id]) }; }
  });
  return { uid: d.uid, season: d.season, picks, tb: typeof d.tb === 'number' ? d.tb : null, tbAt: tsMs(d.at_tb), paid: d.paid === true, out: d.paid === false };
}
const tsMs = (t) => (t && t.toMillis ? t.toMillis() : t ? Number(t) : Date.now());
const docId = (uid) => SEASON + '_' + uid;
const sheetRef = () => db.collection('picks').doc(docId(S.user.uid));
const mySheet = () => S.user && S.docs.find((d) => d.uid === S.user.uid);
const statusOf = (uid) => S.status[docId(uid)] || {};
const isRemoved = (uid) => statusOf(uid).removed === true;
const nameOf = (uid) => (S.players[uid] && S.players[uid].name) || 'Player';
const boss = () => 'the commissioner';

/* ---------------- player login: name + phone ---------------- */
const digitsOf = (p) => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d; };
async function playerLogin(name, phone) {
  name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  const d = digitsOf(phone);
  if (!name) return toast('Please type your name.');
  if (d.length !== 10) return toast('Please type your 10-digit phone number.');
  const email = 'p' + d + '@' + PLAYER_DOMAIN;
  const pass = 'mbp-' + d + '-pickem';
  S.busy = true; render();
  try {
    try { await auth.signInWithEmailAndPassword(email, pass); }
    catch (e) {
      if (e && (e.code === 'auth/user-not-found' || e.code === 'auth/invalid-credential' || e.code === 'auth/invalid-login-credentials')) {
        await auth.createUserWithEmailAndPassword(email, pass);
      } else throw e;
    }
    S.user = auth.currentUser;
    if (!S.players[S.user.uid] || S.players[S.user.uid].name !== name) {
      await db.collection('players').doc(S.user.uid).set({ name, updatedAt: FV.serverTimestamp() }, { merge: true });
    }
    toast('Welcome, ' + name + '!');
  } catch (e) {
    console.warn(e);
    if (e && e.code === 'auth/operation-not-allowed') toast('Logins aren’t switched on yet — ask ' + boss() + '.');
    else if (e && e.code === 'auth/too-many-requests') toast('Too many tries. Wait a minute and try again.');
    else toast('That didn’t work. Check your connection and try again.' + why(e));
  }
  S.busy = false; render();
}
async function logout() {
  if (changeCount() && !confirm('You have picks that aren’t saved. Leave without saving?')) return;
  await auth.signOut(); S.user = null; S.admin = false;
  S.draft = { picks: {}, tb: null, paid: null }; S.draftName = null; render();
}

/* ---------------- ESPN ---------------- */
// "College Football Playoff Quarterfinal at the Rose Bowl Presented by Prudential" -> Rose Bowl / Playoff Quarterfinal
function bowlName(h) {
  h = String(h || '').replace(/\s+Presented by.*$/i, '').trim();
  const m = h.match(/^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)(?: Game)?(?: at the (.*))?$/i);
  if (m) {
    const nc = /national/i.test(m[1]);
    if (m[2]) return { name: m[2], round: 'Playoff ' + m[1], cfp: true, nc };
    return { name: nc ? 'National Championship' : 'Playoff ' + m[1], round: 'College Football Playoff', cfp: true, nc };
  }
  return { name: h || 'Bowl Game', round: '', cfp: false, nc: false };
}
function norm(e) {
  const c = (e.competitions || [])[0] || {};
  const st = (e.status && e.status.type) || (c.status && c.status.type) || {};
  const team = (t) => {
    t = t || {}; const tm = t.team || {};
    const tbd = !tm.id || Number(tm.id) < 0 || tm.abbreviation === 'TBD';
    const rank = t.curatedRank && t.curatedRank.current;
    return {
      id: String(tm.id || ''), tbd,
      abbr: tbd ? 'TBD' : tm.abbreviation || '?',
      school: tbd ? 'To be decided' : tm.location || tm.shortDisplayName || tm.displayName || '',
      mascot: tbd ? '' : tm.name || '',
      short: tbd ? 'TBD' : tm.shortDisplayName || tm.location || tm.abbreviation || '',
      logo: tbd ? '' : tm.logo || (tm.id ? 'https://a.espncdn.com/i/teamlogos/ncaa/500/' + tm.id + '.png' : ''),
      rank: rank && rank <= 25 ? rank : null,
      score: !tbd && t.score != null && t.score !== '' ? Number(t.score) : null,
      winner: t.winner === true,
      record: (t.records && t.records[0] && t.records[0].summary) || '',
    };
  };
  const comps = c.competitors || [];
  const home = team(comps.find((x) => x.homeAway === 'home') || comps[0]);
  const away = team(comps.find((x) => x.homeAway === 'away') || comps[1]);
  const b = bowlName(((c.notes || [])[0] || {}).headline || e.name);
  const v = c.venue || {};
  const addr = v.address || {};
  return {
    id: String(e.id), kick: Date.parse(e.date), timeSet: c.timeValid !== false,
    state: st.state || 'pre', detail: st.shortDetail || st.detail || '',
    final: st.completed === true || st.state === 'post',
    void: /POSTPONED|CANCELED|CANCELLED|SUSPENDED/.test(String(st.name || '')),
    bowl: b.name, round: b.round, cfp: b.cfp, nc: b.nc,
    home, away, tbd: home.tbd || away.tbd,
    venue: v.fullName || '', city: [addr.city, addr.state].filter(Boolean).join(', '),
    tv: ((c.broadcasts || [])[0] && c.broadcasts[0].names || []).join(' / '),
  };
}
const byKick = (a, b) => a.kick - b.kick || a.id.localeCompare(b.id);
const cacheKey = 'mbp:games:' + SEASON;
async function loadGames() {
  try {
    const r = await fetch(ESPN + '?dates=' + SEASON + '&seasontype=3&groups=80&limit=300', { cache: 'no-store' });
    if (!r.ok) throw new Error('ESPN ' + r.status);
    const d = await r.json();
    const games = (d.events || []).map(norm).filter((g) => !HIDE.some((h) => g.bowl.toLowerCase().includes(h))).sort(byKick);
    S.games = games; S.updated = Date.now(); S.loadFailed = false;
    try { localStorage.setItem(cacheKey, JSON.stringify(games)); } catch (e) {}
  } catch (e) {
    console.warn('ESPN', e);
    S.loadFailed = true;
    if (!S.games) { try { S.games = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch (x) {} }
  }
}

/* ---------------- game rules ---------------- */
// Each bowl locks at its own kickoff. A pick saved after that doesn't count.
const locked = (g) => Date.now() >= g.kick || g.state !== 'pre';
const counts = (g, p) => !!p && (p.fixed || p.at < g.kick);
const isLive = (g) => g.state === 'in';
const pickable = (g) => !g.tbd && !g.void;
function winnerOf(g) {
  if (!g.final || g.void) return null;
  if (g.home.winner) return g.home.abbr;
  if (g.away.winner) return g.away.abbr;
  if (g.home.score != null && g.away.score != null && g.home.score !== g.away.score) return g.home.score > g.away.score ? g.home.abbr : g.away.abbr;
  return 'TIE';
}
// Tiebreaker = total points in the National Championship (the last game of bowl season).
function tbGame(games) {
  if (!games || !games.length) return null;
  return games.find((g) => g.nc) || games.reduce((a, b) => (b.kick >= a.kick ? b : a));
}
const total = (g) => (g && g.home.score != null && g.away.score != null ? g.home.score + g.away.score : null);
const firstKick = (games) => (games && games.length ? Math.min(...games.map((g) => g.kick)) : Infinity);
const seasonStarted = () => !!(S.games && S.games.some(locked));

/* ---------------- picks: edit freely, then one Save ---------------- */
const savedName = () => (S.user && S.players[S.user.uid] && S.players[S.user.uid].name) || '';
function changeCount() {
  const d = S.draft;
  let n = S.draftName != null && S.draftName.trim() !== savedName() ? 1 : 0;
  return n + Object.keys(d.picks).length + (d.tb != null ? 1 : 0) + (d.paid != null ? 1 : 0);
}
function tapPick(g, team) {
  if (!S.user) return toast('Type your name and phone number first (at the top).');
  if (isRemoved(S.user.uid)) return toast('You were removed from the pool. Contact ' + boss() + ' if that’s a mistake.');
  if (!pickable(g)) return toast('The teams for this game aren’t set yet.');
  if (locked(g)) return toast('This game already started, so its pick is locked.');
  const sh = mySheet();
  const saved = sh && sh.picks[g.id] && sh.picks[g.id].team;
  if (team === saved) delete S.draft.picks[g.id]; else S.draft.picks[g.id] = team;
  render();
}
// "Not playing": turns the paid box back off, which takes the player out of the pool.
async function withdraw() {
  if (!S.user || seasonStarted()) return;
  if (!confirm('Take yourself out of the pool? You won’t be on the standings or in the pot. You can rejoin before the first bowl by checking “I’ve paid” and saving.')) return;
  try {
    await sheetRef().set({ uid: S.user.uid, season: SEASON, last: 'paid', paid: false, at_paid: FV.serverTimestamp() }, { merge: true });
    S.draft = { picks: {}, tb: null, paid: null };
    toast('You’re out of the pool.');
  } catch (e) { console.warn(e); toast('Couldn’t do that. Try again.' + why(e)); }
}
async function saveAll() {
  if (!S.user || S.saving) return;
  const d = S.draft, sh = mySheet() || {};
  const games = S.games || [];
  const tbg = tbGame(games);
  const name = (S.draftName != null ? S.draftName : savedName()).trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return toast('Please type your name first.');
  if (isRemoved(S.user.uid)) return toast('You were removed from the pool. Contact ' + boss() + ' if that’s a mistake.');
  const paid = d.paid != null ? d.paid : !!sh.paid;
  if (!paid) { toast('Check the “I’ve paid” box near the top, then tap Save.'); const el = $('paidBox'); if (el) el.closest('.paidcard').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  let tb = null;
  if (d.tb != null && String(d.tb).trim() !== '') {
    tb = parseInt(d.tb, 10);
    if (!(tb >= 0 && tb <= 200)) return toast('Tiebreaker: type total points between 0 and 200.');
  }
  const ref = sheetRef();
  const one = (fields) => ref.set(Object.assign({ uid: S.user.uid, season: SEASON }, fields), { merge: true });
  const writes = [];
  let picks = 0, skipped = 0;
  if (name !== savedName()) writes.push(db.collection('players').doc(S.user.uid).set({ name, updatedAt: FV.serverTimestamp() }, { merge: true }));
  if (d.paid != null && d.paid !== !!sh.paid) writes.push(one({ last: 'paid', paid: d.paid, at_paid: FV.serverTimestamp() }));
  Object.keys(d.picks).forEach((gid) => {
    const g = games.find((x) => x.id === gid);
    if (!g || locked(g)) { skipped++; return; }
    writes.push(one({ last: gid, ['g_' + gid]: d.picks[gid], ['at_' + gid]: FV.serverTimestamp() }));
    picks++;
  });
  let tbSaved = false;
  if (tb != null && tb !== sh.tb && tbg && !locked(tbg)) { writes.push(one({ last: 'tb', tb, at_tb: FV.serverTimestamp() })); tbSaved = true; }
  // One change per write (the rules check each one's server time). They're sent together.
  S.saving = true; render();
  try {
    await Promise.all(writes);
    S.draft = { picks: {}, tb: null, paid: null };
    S.draftName = null;
    toast(writes.length ? 'Saved! ' + (picks ? picks + ' pick' + (picks > 1 ? 's' : '') : '') + (tbSaved ? (picks ? ' + ' : '') + 'tiebreaker' : '') + (!picks && !tbSaved ? 'Your info is up to date.' : '') + (skipped ? ' · ' + skipped + ' skipped (game already started)' : '') : 'Nothing new to save.');
  } catch (e) { console.warn(e); toast('Couldn’t save. Please try again.' + why(e)); }
  S.saving = false; render();
}
window.addEventListener('beforeunload', (e) => { if (S.user && changeCount()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------------- commissioner ---------------- */
function openAdmin() {
  if (!fbOn) return toast('Set up Firebase in config.js first (see README).');
  if (!ADMIN_EMAIL || /paste/.test(ADMIN_EMAIL)) return toast('Put the commissioner’s email in config.js first (see README).');
  $('adminEmail').value = ADMIN_EMAIL; $('adminPass').value = ''; $('adminMsg').textContent = '';
  $('adminModal').hidden = false; setTimeout(() => $('adminPass').focus(), 50);
}
$('adminCancel').addEventListener('click', () => { $('adminModal').hidden = true; });
async function adminAuth(create) {
  const email = $('adminEmail').value.trim().toLowerCase(), pass = $('adminPass').value;
  const msg = $('adminMsg');
  if (email !== ADMIN_EMAIL) { msg.textContent = 'Only ' + ADMIN_EMAIL + ' can be the commissioner.'; return; }
  if (pass.length < 6) { msg.textContent = 'Password must be at least 6 characters.'; return; }
  msg.textContent = 'One sec…';
  try {
    const cred = create ? await auth.createUserWithEmailAndPassword(email, pass) : await auth.signInWithEmailAndPassword(email, pass);
    await cred.user.reload();
    if (!auth.currentUser.emailVerified) {
      await auth.currentUser.sendEmailVerification();
      msg.textContent = 'We emailed a link to ' + email + '. Click it, then come back and sign in.';
      await auth.signOut();
      return;
    }
    S.admin = true; $('adminModal').hidden = true; toast('Commissioner tools are on (Standings tab).'); render();
  } catch (e) {
    console.warn(e);
    msg.textContent = e && e.code === 'auth/email-already-in-use' ? 'That account already exists — just sign in.'
      : e && (e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password' || e.code === 'auth/user-not-found' || e.code === 'auth/invalid-login-credentials') ? 'Wrong password, or the account isn’t created yet (tap “First time?”).'
      : e && e.code === 'auth/operation-not-allowed' ? 'Turn on Email/Password sign-in in Firebase first.'
      : 'That didn’t work. Try again.';
  }
}
$('adminForm').addEventListener('submit', (e) => { e.preventDefault(); adminAuth(false); });
$('adminCreate').addEventListener('click', () => adminAuth(true));
$('adminReset').addEventListener('click', async () => {
  try { await auth.sendPasswordResetEmail(ADMIN_EMAIL); $('adminMsg').textContent = 'Password reset email sent to ' + ADMIN_EMAIL + '.'; }
  catch (e) { console.warn(e); $('adminMsg').textContent = 'Couldn’t send the reset email.'; }
});
async function setStatus(uid, patch) {
  try {
    await db.collection('status').doc(docId(uid)).set(Object.assign({ season: SEASON }, patch), { merge: true });
    return true;
  } catch (e) { console.warn(e); toast('Couldn’t save that. Are you still signed in as commissioner?' + why(e)); return false; }
}
function openEditor(uid) {
  S.adminEdit = { uid: uid || '', picks: {}, tb: null };
  render();
  setTimeout(() => { const el = $('pickEditor'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
}
// Add someone with no login (e.g. they called their picks in).
async function addPerson(raw) {
  const name = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return toast('Type their name first.');
  const id = 'c_' + Math.random().toString(36).slice(2, 12);
  try {
    await db.collection('players').doc(id).set({ name, updatedAt: FV.serverTimestamp() });
    S.adminEdit = { uid: id, picks: {}, tb: null };
    toast(name + ' added. Now enter their picks.');
    render();
  } catch (e) { console.warn(e); toast('Couldn’t add them. Are you still signed in as commissioner?' + why(e)); }
}
async function saveEditor() {
  const ed = S.adminEdit;
  if (!ed || !ed.uid || ed.uid === '__new') return toast('Choose a player first.');
  const patch = { fixedAt: FV.serverTimestamp() };
  const n = Object.keys(ed.picks).length;
  if (n) patch.fixPicks = Object.assign({}, ed.picks);
  if (ed.tb != null && String(ed.tb).trim() !== '') {
    const tb = parseInt(ed.tb, 10);
    if (!(tb >= 0 && tb <= 200)) return toast('Tiebreaker: type total points between 0 and 200.');
    patch.fixTb = tb;
  }
  if (!n && patch.fixTb == null) return toast('No changes to save.');
  if (await setStatus(ed.uid, patch)) {
    toast('Saved ' + nameOf(ed.uid) + '’s changes.');
    S.adminEdit = { uid: ed.uid, picks: {}, tb: null };
    render();
  }
}

/* ---------------- scoring ---------------- */
function score() {
  const games = S.games || [];
  const byId = {}; games.forEach((g) => { byId[g.id] = g; });
  const tbg = tbGame(games);
  const tbTotal = tbg && (tbg.final || isLive(tbg)) ? total(tbg) : null;
  const done = games.length > 0 && games.every((g) => g.final || g.void);
  const withdrawn = (d) => d.out && !Object.values(d.picks).some((p) => p.fixed);
  const rows = S.docs.filter((d) => !isRemoved(d.uid) && !withdrawn(d) && (Object.keys(d.picks).length || d.tb != null || d.paid)).map((d) => {
    const r = { uid: d.uid, w: 0, l: 0, live: 0, pend: 0, tb: null, diff: null, paid: d.paid, rem: {} };
    Object.keys(d.picks).forEach((gid) => {
      const g = byId[gid]; const p = d.picks[gid];
      if (!g || !counts(g, p)) return;
      const win = winnerOf(g);
      if (win == null) { if (!g.void && locked(g)) { r.rem[gid] = p.team; if (isLive(g)) r.live++; else r.pend++; } }
      else if (win === p.team) r.w++;
      else if (win !== 'TIE') r.l++;
    });
    if (d.tb != null && tbg && d.tbAt < tbg.kick) {
      r.tb = d.tb;
      if (tbTotal != null) r.diff = Math.abs(tbTotal - d.tb);
    }
    return r;
  });
  rows.sort((a, b) => b.w - a.w || (a.diff == null) - (b.diff == null) || (a.diff || 0) - (b.diff || 0) || a.l - b.l || nameOf(a.uid).localeCompare(nameOf(b.uid)));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].w === r.w && rows[i - 1].diff === r.diff ? rows[i - 1].rank : i + 1; });
  let winners = [];
  if (done && rows.length && tbg && tbg.final) winners = rows.filter((r) => r.w === rows[0].w && r.diff === rows[0].diff).map((r) => r.uid);
  // Can't win: even if every game still to be decided goes this player's way (including games that
  // haven't started, which they can still pick), someone else still finishes ahead.
  const open = games.filter((g) => pickable(g) && !locked(g)).length + games.filter((g) => g.tbd && !g.void).length;
  const tbKnown = !!(tbg && tbg.final);
  rows.forEach((x) => {
    const best = x.w + Object.keys(x.rem).length + open;
    x.out = rows.some((y) => {
      if (y === x) return false;
      let yb = y.w;
      Object.keys(x.rem).forEach((gid) => { if (y.rem[gid] === x.rem[gid]) yb++; });
      if (yb !== best) return yb > best;
      return tbKnown && (y.diff == null ? Infinity : y.diff) < (x.diff == null ? Infinity : x.diff);
    });
  });
  return { rows, winners, done, tbg, tbTotal, games };
}

/* ---------------- render ---------------- */
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmtDay = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtShort = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
const dayKey = (ms) => new Date(ms).toDateString();

function renderPot() {
  const per = Number(CFG.potPerEntry) || 0;
  if (!per || !fbOn) { $('pot').hidden = true; return; }
  const n = score().rows.filter((r) => r.paid || statusOf(r.uid).confirmed).length;
  $('pot').hidden = false;
  $('potAmt').textContent = '$' + (n * per).toLocaleString();
  $('potSub').textContent = 'in the pot · ' + n + ' player' + (n === 1 ? '' : 's');
}
function render() {
  document.querySelectorAll('.tabs button').forEach((b) => { const on = b.dataset.tab === S.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  ['picks', 'board', 'rules'].forEach((t) => { $('tab-' + t).hidden = t !== S.tab; });
  renderWho();
  renderPot();
  const notes = [];
  if (!fbOn) notes.push('Picks aren’t switched on yet — the Firebase settings still need to go into <b>config.js</b> (see README). The bowl schedule below is live from ESPN.');
  if (S.admin) notes.push('You’re signed in as <b>commissioner</b>. Mark who paid, edit anyone’s picks, or remove people on the Standings tab. <button class="btn sm ghost" data-act="logout">Sign out</button>');
  if (S.loadFailed && S.games) notes.push('Couldn’t reach ESPN just now — showing the last scores we had. It will keep trying.');
  $('notice').innerHTML = notes.join('<br>');
  $('notice').hidden = !notes.length;
  $('updated').textContent = S.updated ? '· last update ' + new Date(S.updated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  if (S.tab === 'rules') return renderRules();
  if (S.games === null) { $('tab-' + S.tab).innerHTML = '<div class="empty">' + (S.loadFailed ? 'Couldn’t load the bowl games. It will try again shortly.' : 'Loading the bowl games…') + '</div>'; return; }
  if (S.tab === 'picks') renderPicks(S.games);
  else renderBoard(S.games);
}
function renderWho() {
  const el = $('who');
  if (!fbOn || !S.user) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="me"><span>' + esc(nameOf(S.user.uid)) + '</span><button data-act="logout">Not you? Switch</button></div>';
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'login') playerLogin($('loginName').value, $('loginPhone').value);
  else if (act === 'logout') logout();
  else if (act === 'admin') openAdmin();
  else if (act === 'tab') setTab(a.dataset.t);
  else if (act === 'pick') { const g = (S.games || []).find((x) => x.id === a.dataset.g); if (g) tapPick(g, a.dataset.t); }
  else if (act === 'save') saveAll();
  else if (act === 'withdraw') withdraw();
  else if (act === 'confirm') setStatus(a.dataset.u, { confirmed: a.dataset.on === '1' });
  else if (act === 'edit') openEditor(a.dataset.u);
  else if (act === 'edclose') { S.adminEdit = null; render(); }
  else if (act === 'edadd') addPerson($('edNewName') && $('edNewName').value);
  else if (act === 'edsave') saveEditor();
  else if (act === 'edpick' && S.adminEdit) {
    const gid = a.dataset.g, team = a.dataset.t;
    const d = S.docs.find((x) => x.uid === S.adminEdit.uid);
    const g = (S.games || []).find((x) => x.id === gid);
    const p = d && d.picks[gid];
    const cur = p && g && counts(g, p) ? p.team : null;
    if (team === cur) delete S.adminEdit.picks[gid]; else S.adminEdit.picks[gid] = team;
    render();
  } else if (act === 'remove') {
    const on = a.dataset.on === '1';
    if (!on || confirm('Remove ' + nameOf(a.dataset.u) + ' from the pool? Their picks stop counting and they can’t pick until you restore them.')) setStatus(a.dataset.u, { removed: on });
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'edPlayer') { S.adminEdit = { uid: e.target.value, picks: {}, tb: null }; render(); return; }
  if (e.target.id !== 'paidBox' || !S.user) return;
  const sh = mySheet();
  S.draft.paid = e.target.checked === !!(sh && sh.paid) ? null : e.target.checked;
  render();
});
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (id === 'loginName' || id === 'loginPhone') e.target.dataset.dirty = '1';
  else if (id === 'nameBox') { S.draftName = e.target.value; updateSaveBar(); }
  else if (id === 'edTb' && S.adminEdit) S.adminEdit.tb = e.target.value;
  else if (id === 'tbInput') {
    const sh = mySheet();
    S.draft.tb = e.target.value === String(sh && sh.tb != null ? sh.tb : '') ? null : e.target.value;
    updateSaveBar();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'loginName' || e.target.id === 'loginPhone') playerLogin($('loginName').value, $('loginPhone').value);
  else if (e.target.id === 'tbInput' || e.target.id === 'nameBox') e.target.blur();
});

const rankTag = (t) => (t.rank ? '<span class="rk">#' + t.rank + '</span> ' : '');
function teamBtn(g, side, mine, canPick) {
  const t = g[side];
  const win = winnerOf(g);
  const picked = mine && mine.team === t.abbr && !t.tbd;
  const cls = ['team'];
  if (t.tbd) cls.push('tbd');
  if (picked) { cls.push('picked'); if (win && win !== 'TIE') cls.push(win === t.abbr ? 'right' : 'wrong'); }
  if (win && win !== 'TIE' && win !== t.abbr) cls.push('lost');
  const showScore = g.state !== 'pre' && t.score != null;
  const badge = picked ? (cls.includes('right') ? '✓ Right' : cls.includes('wrong') ? '✗ Wrong' : mine.draft ? 'Not saved yet' : '✓ Your pick') : '';
  return '<button class="' + cls.join(' ') + '" data-act="pick" data-g="' + esc(g.id) + '" data-t="' + esc(t.abbr) + '"' + (canPick && !t.tbd ? '' : ' disabled') + ' aria-pressed="' + !!picked + '">'
    + (t.logo ? '<img src="' + esc(t.logo) + '" alt="" loading="lazy">' : '<span class="nologo" aria-hidden="true">?</span>')
    + '<span class="tx"><span class="school">' + rankTag(t) + esc(t.school) + '</span>'
    + '<span class="nm">' + esc([t.mascot, t.record].filter(Boolean).join(' · ')) + '</span>'
    + (badge ? '<span class="chk">' + badge + '</span>' : '') + '</span>'
    + (showScore ? '<span class="score">' + t.score + '</span>' : '') + '</button>';
}
function whenText(g) {
  if (g.void) return '<span class="status">' + esc(g.detail || 'Postponed') + '</span>';
  if (isLive(g)) return '<span class="status live">LIVE · ' + esc(g.detail) + '</span>';
  if (g.final) return '<span class="status fin">' + esc(g.detail || 'Final') + '</span>';
  return '<span class="status">' + (g.timeSet ? esc(fmtTime(g.kick)) : 'Time to be announced') + (g.tv ? ' · ' + esc(g.tv) : '') + '</span>';
}
// Keep half-typed text (and focus) across the automatic refreshes.
function keep(id, fallback) {
  const el = $(id);
  const typing = el && el.dataset.dirty === '1' && !el.disabled;
  return { val: typing ? el.value : fallback, attr: typing ? ' data-dirty="1"' : '', focus: el && document.activeElement === el };
}
function saveBarHtml() {
  const n = changeCount();
  return '<button class="btn save" id="saveBtn" data-act="save"' + (S.saving ? ' disabled' : '') + '>' + (S.saving ? 'Saving…' : 'Save my picks') + '</button>'
    + '<div class="savestate' + (n ? ' dirty' : '') + '" id="saveState">' + saveText(n) + '</div>';
}
const saveText = (n) => (n ? n + ' change' + (n > 1 ? 's' : '') + ' not saved yet' : 'Everything is saved ✓');
function updateSaveBar() {
  const n = changeCount();
  const st = $('saveState'); if (st) { st.className = 'savestate' + (n ? ' dirty' : ''); st.textContent = saveText(n); }
  const card = $('saveCard'); if (card) card.classList.toggle('dirty', !!n);
}

function renderPicks(games) {
  const tbg = tbGame(games);
  const sheet = mySheet();
  const d = S.draft;
  const myPicks = Object.assign({}, (sheet && sheet.picks) || {});
  Object.keys(d.picks).forEach((gid) => { myPicks[gid] = { team: d.picks[gid], at: 0, draft: true }; });
  const paid = d.paid != null ? d.paid : !!(sheet && sheet.paid);
  const removed = S.user && isRemoved(S.user.uid);
  const canPick = fbOn && !!S.user && !removed;
  const ready = games.filter(pickable);
  const made = ready.filter((g) => myPicks[g.id]).length;
  const openLeft = ready.filter((g) => !locked(g) && !myPicks[g.id]).length;
  const ln = keep('loginName', ''), lp = keep('loginPhone', '');
  const focus = document.activeElement && document.activeElement.id;
  const nameVal = S.draftName != null ? S.draftName : savedName();
  const tbVal = d.tb != null ? d.tb : sheet && sheet.tb != null ? sheet.tb : '';
  let h = '';
  if (!games.length) {
    h += '<div class="card hero"><h2>The bowl games aren’t out yet</h2><p>As soon as ESPN posts the ' + SEASON + '–' + String(SEASON + 1).slice(2) + ' bowl schedule, every game will show up here.</p></div>';
  } else if (!ready.length) {
    h += '<div class="card hero"><h2>Bowl matchups aren’t set yet</h2><p>All ' + games.length + ' bowl games are listed below. The teams get filled in when the matchups are announced in early December — then you can start picking.'
      + (fbOn && !S.user ? ' <b>Sign up now</b> so you’re ready.' : '') + '</p></div>';
  }
  if (fbOn && !S.user) {
    h += '<div class="card login"><h2>Join the pool</h2>'
      + '<p>Type your name and phone number. Use the same phone number any time to come back and change your picks. Your number is never shown to anyone.</p>'
      + '<label class="fl" for="loginName">Your name</label><input id="loginName" maxlength="30" autocomplete="name" placeholder="First and last name" value="' + esc(ln.val) + '"' + ln.attr + '>'
      + '<label class="fl" for="loginPhone">Your phone number</label><input id="loginPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(555) 555-5555" value="' + esc(lp.val) + '"' + lp.attr + '>'
      + '<button class="btn big" data-act="login"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'One moment…' : 'Start picking') + '</button></div>';
  } else if (fbOn) {
    h += '<div class="card namecard"><label for="nameBox"><b>Your name</b><span class="muted">This is how you show up in the standings</span></label>'
      + '<input id="nameBox" maxlength="30" autocomplete="name" value="' + esc(nameVal) + '"></div>';
    if (removed) h += '<div class="notice">You were removed from the pool. If that’s a mistake, contact ' + boss() + '.</div>';
    else if (sheet && sheet.out) h += '<div class="notice">You’re not in the pool right now. To play, check “I’ve paid” and tap Save.</div>';
    h += '<label class="card paidcard' + (paid ? ' on' : '') + '"><input type="checkbox" id="paidBox"' + (paid ? ' checked' : '') + (removed ? ' disabled' : '') + '>'
      + '<span><b>I’ve paid my ' + esc(feeAmt || 'entry') + '</b><span class="muted">'
      + (venmo ? 'Venmo <a href="https://venmo.com/u/' + esc(encodeURIComponent(venmo)) + '" target="_blank" rel="noopener">@' + esc(venmo) + '</a>. ' : '')
      + 'You need to check this box to save your picks.</span></span></label>';
    if (ready.length) {
      h += '<div class="card summary"><div class="progress"><b>You’ve picked ' + made + ' of ' + ready.length + ' games</b>'
        + '<div class="bar"><i style="width:' + Math.round((made / ready.length) * 100) + '%"></i></div>'
        + '<p class="muted">' + (openLeft ? 'Tap the team you think will win each game, then tap <b>Save my picks</b> at the bottom. Each game locks when it kicks off.' : 'All open games are picked. Don’t forget to save!') + '</p></div></div>';
    }
  }
  h += '<div class="games">';
  let lastDay = '';
  games.forEach((g) => {
    const dk = dayKey(g.kick);
    if (dk !== lastDay) { h += '<h3 class="day">' + esc(fmtDay(g.kick)) + '</h3>'; lastDay = dk; }
    const mine = myPicks[g.id];
    const late = mine && !mine.draft && !counts(g, mine);
    const isTb = g === tbg;
    h += '<article class="game' + (g.cfp ? ' cfp' : '') + (isTb ? ' nc' : '') + '">'
      + '<div class="game-head"><div class="bowl">' + esc(g.bowl) + '</div>'
      + (g.round ? '<div class="round">' + esc(g.round) + '</div>' : '')
      + '<div class="when">' + whenText(g) + (g.city ? ' <span class="where">· ' + esc(g.city) + '</span>' : '') + '</div></div>'
      + '<div class="teams">' + teamBtn(g, 'away', mine, canPick && !locked(g)) + '<div class="vs">vs</div>' + teamBtn(g, 'home', mine, canPick && !locked(g)) + '</div>'
      + (g.tbd && !g.final ? '<div class="note">' + (g.cfp && !/first round/i.test(g.round + g.bowl) ? 'Teams are set after the earlier playoff games.' : 'Teams not announced yet.') + '</div>' : '')
      + (pickable(g) && locked(g) && S.user && !mine ? '<div class="note">Locked — no pick made.</div>' : '')
      + (pickable(g) && !locked(g) && S.user && !mine ? '<div class="note need">Tap a team to pick it.</div>' : '')
      + (late ? '<div class="note">This pick was saved after kickoff, so it doesn’t count.</div>' : '')
      + '</article>';
    // The tiebreaker comes right after the National Championship.
    if (isTb && fbOn && S.user) {
      const tbLocked = locked(g);
      h += '<div class="card tbcard"><label for="tbInput"><b>Tiebreaker</b><span>Guess the total points scored in the ' + esc(g.bowl) + ' (both teams added together).</span>'
        + '<span class="muted">' + (tbLocked ? 'Locked at kickoff.' : 'If players tie on correct picks, the closest guess wins.') + '</span></label>'
        + '<input id="tbInput" type="number" inputmode="numeric" min="0" max="200" placeholder="Points" value="' + esc(tbVal) + '"' + (tbLocked || !canPick ? ' disabled' : '') + '></div>';
    }
  });
  h += '</div>';
  if (fbOn && S.user && !removed) {
    const entered = sheet && !sheet.out && (Object.keys(sheet.picks).length || sheet.tb != null || sheet.paid);
    h += '<div class="card savecard' + (changeCount() ? ' dirty' : '') + '" id="saveCard">' + saveBarHtml()
      + (entered && !seasonStarted() ? '<button class="linkbtn withdraw" data-act="withdraw">Not playing? Take me out of the pool</button>' : '') + '</div>';
  }
  $('tab-picks').innerHTML = h;
  [['loginName', ln], ['loginPhone', lp]].forEach(([id, k]) => { if (k.focus && $(id)) $(id).focus(); });
  if ((focus === 'nameBox' || focus === 'tbInput') && $(focus) && !$(focus).disabled) {
    const el = $(focus); el.focus();
    try { const v = el.value.length; el.setSelectionRange(v, v); } catch (e) { /* number inputs don't support it */ }
  }
}

const logoImg = (t, cls) => (t.logo ? '<img class="' + (cls || 'lg') + '" src="' + esc(t.logo) + '" alt="" loading="lazy">' : '');
const teamBy = (g, abbr) => (g.home.abbr === abbr ? g.home : g.away.abbr === abbr ? g.away : null);
const isMe = (uid) => !!(S.user && uid === S.user.uid);
function paidMark(r) {
  if (statusOf(r.uid).confirmed) return '<span class="pd ok" title="Payment confirmed">✓ Paid</span>';
  return r.paid ? '<span class="pd said" title="Checked the box — not confirmed yet">Said paid</span>' : '<span class="pd no">Not paid</span>';
}
function adminBtns(uid) {
  const st = statusOf(uid);
  return '<div class="adm"><button class="btn sm' + (st.confirmed ? '' : ' ghost') + '" data-act="confirm" data-u="' + esc(uid) + '" data-on="' + (st.confirmed ? '0' : '1') + '">' + (st.confirmed ? 'Paid ✓' : 'Mark paid') + '</button>'
    + '<button class="btn sm ghost" data-act="edit" data-u="' + esc(uid) + '">Edit picks</button>'
    + '<button class="btn sm ghost" data-act="remove" data-u="' + esc(uid) + '" data-on="1">Remove</button></div>';
}
// Big, simple standings: one row per player.
function standingsHtml(sc) {
  const tbOpen = !(sc.tbg && locked(sc.tbg));
  let h = '<ol class="standings">';
  sc.rows.forEach((r) => {
    const won = sc.winners.includes(r.uid);
    const left = r.live + r.pend;
    const tbShow = r.tb != null && (!tbOpen || isMe(r.uid) || S.admin);
    h += '<li class="srow' + (isMe(r.uid) ? ' mine' : '') + (won ? ' won' : '') + (r.out ? ' out' : '') + '">'
      + '<span class="pos">' + (won ? '🏆' : r.rank) + '</span>'
      + '<span class="who2"><b>' + esc(nameOf(r.uid)) + (isMe(r.uid) ? ' <small>(you)</small>' : '') + '</b>'
      + '<small>' + paidMark(r) + (r.tb != null ? ' · Tiebreaker: ' + (tbShow ? r.tb : 'hidden') : '') + (left ? ' · ' + left + ' pick' + (left > 1 ? 's' : '') + ' still to be decided' : '') + (r.out ? ' · can’t win' : '') + '</small></span>'
      + '<span class="rec"><b class="w">' + r.w + '</b><small>right</small></span>'
      + '<span class="rec"><b class="l">' + r.l + '</b><small>wrong</small></span>'
      + (S.admin ? adminBtns(r.uid) : '') + '</li>';
  });
  return h + '</ol>';
}
// Everyone's picks: one row per player, one column per bowl that has teams.
// A pick stays hidden (🔒) until that game kicks off, except your own.
function gridHtml(sc) {
  const games = sc.games.filter(pickable);
  if (!games.length) return '';
  let h = '<div class="tablewrap"><table class="sheet"><thead><tr><th class="name">Player</th>';
  games.forEach((g) => {
    const win = winnerOf(g);
    const started = g.state !== 'pre' && g.away.score != null;
    const line = (t) => '<span class="sl' + (win && win !== 'TIE' ? (win === t.abbr ? ' won' : ' lost') : '') + '">' + logoImg(t) + '<span class="ab">' + esc(t.abbr) + '</span>'
      + '<span class="pts">' + (started ? t.score : '') + '</span></span>';
    const st = g.void ? (g.detail || 'Postponed') : g.final ? 'Final' : isLive(g) ? g.detail : fmtShort(g.kick);
    h += '<th class="gh"><span class="bn">' + esc(g.bowl) + '</span>' + line(g.away) + line(g.home)
      + '<small class="st' + (isLive(g) ? ' live' : g.final ? ' fin' : '') + '">' + esc(st) + '</small></th>';
  });
  h += '</tr></thead><tbody>';
  sc.rows.forEach((r) => {
    const d = S.docs.find((x) => x.uid === r.uid);
    const me = isMe(r.uid);
    h += '<tr class="' + (me ? 'mine' : '') + '"><td class="name">' + esc(nameOf(r.uid)) + '</td>';
    games.forEach((g) => {
      const p = d && d.picks[g.id];
      if (!p) { h += '<td class="c none">–</td>'; return; }
      if (!me && !locked(g)) { h += '<td class="c hide" title="Hidden until kickoff">🔒</td>'; return; }
      if (!counts(g, p)) { h += '<td class="c late" title="Saved after kickoff — doesn’t count">late</td>'; return; }
      const pt = teamBy(g, p.team);
      const win = winnerOf(g);
      let cls = 'open';
      if (win && win !== 'TIE') cls = win === p.team ? 'right' : 'wrong';
      else if (win === 'TIE') cls = 'tie';
      else if (isLive(g) && g.home.score != null && g.home.score !== g.away.score) cls = (g.home.score > g.away.score ? g.home.abbr : g.away.abbr) === p.team ? 'up' : 'down';
      h += '<td class="c ' + cls + '" title="' + esc(pt ? pt.school : p.team) + (p.fixed ? ' · changed by the commissioner' : '') + '">' + (pt ? logoImg(pt) : '') + '<span>' + esc(p.team) + '</span>' + (p.fixed ? '<i class="fx">✎</i>' : '') + '</td>';
    });
    h += '</tr>';
  });
  return h + '</tbody></table></div>'
    + '<div class="legend"><span><i class="right"></i>Right</span><span><i class="wrong"></i>Wrong</span><span><i class="up"></i>Winning now</span><span><i class="down"></i>Losing now</span><span>🔒 Hidden until that game kicks off</span></div>';
}
function editorHtml(games) {
  const ed = S.adminEdit;
  const ids = Object.keys(S.players).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  let h = '<div class="card editor" id="pickEditor"><h2>✎ Edit picks</h2>'
    + '<p class="muted">Commissioner only. Changes here count no matter when you make them, even after kickoff.</p>'
    + '<select id="edPlayer"><option value="">Choose a player…</option>'
    + ids.map((u) => '<option value="' + esc(u) + '"' + (u === ed.uid ? ' selected' : '') + '>' + esc(nameOf(u)) + '</option>').join('')
    + '<option value="__new"' + (ed.uid === '__new' ? ' selected' : '') + '>+ Add a new person…</option></select>';
  if (ed.uid === '__new') {
    h += '<div class="edfoot"><input id="edNewName" maxlength="30" placeholder="Their name" autocomplete="off">'
      + '<button class="btn" data-act="edadd">Add to the pool</button><button class="btn ghost" data-act="edclose">Close</button></div>';
  } else if (ed.uid) {
    const d = S.docs.find((x) => x.uid === ed.uid) || { picks: {}, tb: null };
    h += '<div class="edgames">';
    games.filter(pickable).forEach((g) => {
      const cur = d.picks[g.id];
      const team = ed.picks[g.id] || (cur && cur.team);
      const b = (t) => '<button class="edt' + (team === t.abbr ? ' on' : '') + (ed.picks[g.id] === t.abbr ? ' changed' : '') + '" data-act="edpick" data-g="' + esc(g.id) + '" data-t="' + esc(t.abbr) + '">' + logoImg(t) + esc(t.short) + '</button>';
      h += '<div class="edrow"><span class="edwhen">' + esc(g.bowl) + '</span><div class="edbtns">' + b(g.away) + b(g.home) + '</div></div>';
    });
    const tbVal = ed.tb != null ? ed.tb : d.tb != null ? d.tb : '';
    const n = Object.keys(ed.picks).length;
    h += '</div><div class="edfoot"><label>Tiebreaker <input id="edTb" type="number" inputmode="numeric" min="0" max="200" value="' + esc(tbVal) + '"></label>'
      + '<button class="btn" data-act="edsave">Save ' + esc(nameOf(ed.uid)) + '’s changes</button>'
      + '<button class="btn ghost" data-act="edclose">Close</button></div>'
      + (n ? '<div class="savestate dirty">' + n + ' change' + (n > 1 ? 's' : '') + ' not saved yet</div>' : '');
  } else h += ' <button class="btn ghost sm" data-act="edclose">Close</button>';
  return h + '</div>';
}
function renderBoard(games) {
  let h = '';
  if (!fbOn) { $('tab-board').innerHTML = '<div class="empty">Standings show up here once Firebase is set up.</div>'; return; }
  const sc = score();
  if (S.admin) h += S.adminEdit ? editorHtml(games) : '<div class="edopen"><button class="btn" data-act="edit" data-u="">✎ Edit someone’s picks</button></div>';
  if (sc.winners.length) h += '<div class="champ">🏆 ' + (sc.winners.length > 1 ? 'Winners' : 'Winner') + ': <b>' + sc.winners.map((u) => esc(nameOf(u))).join(', ') + '</b></div>';
  h += '<div class="card"><h2>Standings</h2>';
  if (sc.tbg) h += '<p class="muted">Tiebreaker: total points in the ' + esc(sc.tbg.bowl) + (sc.tbTotal != null ? ' — <b>' + sc.tbTotal + (sc.tbg.final ? ' final' : ' so far') + '</b>' : '') + '</p>';
  h += sc.rows.length ? standingsHtml(sc) : '<div class="empty">Nobody has joined yet. Be the first — go to <button class="linkbtn big" data-act="tab" data-t="picks">My Picks</button>.</div>';
  const out = S.docs.filter((d) => isRemoved(d.uid));
  if (S.admin && out.length) h += '<div class="removed"><b>Removed:</b> ' + out.map((d) => esc(nameOf(d.uid)) + ' <button class="btn sm ghost" data-act="remove" data-u="' + esc(d.uid) + '" data-on="0">Restore</button>').join(' · ') + '</div>';
  h += '</div>';
  const grid = sc.rows.length ? gridHtml(sc) : '';
  if (grid) h += '<div class="card"><h2>Everyone’s picks</h2><p class="muted">Slide sideways to see every game. Other people’s picks show once that game kicks off.</p>' + grid + '</div>';
  const focusTb = document.activeElement && document.activeElement.id === 'edTb';
  $('tab-board').innerHTML = h;
  if (focusTb && $('edTb')) $('edTb').focus();
}
function renderRules() {
  const games = S.games || [];
  const tbg = tbGame(games);
  const fk = firstKick(games);
  $('tab-rules').innerHTML = '<div class="card rules"><h2>How to play</h2><ol>'
    + '<li><b>Join.</b> On <b>My Picks</b>, type your name and phone number and tap <b>Start picking</b>. Use the same phone number to come back later.</li>'
    + (fee || venmo ? '<li><b>Pay' + (feeAmt ? ' ' + esc(feeAmt) : '') + '.</b> ' + (venmo ? 'Use the Venmo button at the top (@' + esc(venmo) + '). ' : '') + 'Then check the <b>“I’ve paid”</b> box.</li>' : '<li><b>Check the “I’ve paid” box</b> once you’ve paid.</li>')
    + '<li><b>Pick a winner for every bowl game.</b> Tap the team you think will win. Your pick turns navy blue.</li>'
    + '<li><b>Tiebreaker.</b> Guess the total points in the ' + esc(tbg ? tbg.bowl : 'National Championship') + '.</li>'
    + '<li><b>Tap “Save my picks”</b> at the bottom. You can change picks and save again any time before each game starts.</li></ol>'
    + '<h2>Rules</h2><ul>'
    + '<li>Each correct pick is worth <b>1 point</b>. Most points wins.</li>'
    + '<li>Each game <b>locks when it kicks off</b>' + (isFinite(fk) ? ' (the first bowl is ' + esc(fmtDay(fk)) + ')' : '') + '.</li>'
    + '<li>Playoff games whose teams aren’t known yet open for picks as soon as the teams are set — come back and pick them.</li>'
    + '<li>Tie on points → closest guess to the championship game’s total points wins.</li>'
    + '<li>Other players’ picks stay hidden until each game kicks off.</li>'
    + '<li>A canceled game counts for nobody.</li></ul>'
    + '<p class="muted">Times are shown in your own time zone (' + esc(TZ || 'local') + ').</p></div>';
}

/* ---------------- refresh loop ---------------- */
let timer;
function schedule() {
  clearTimeout(timer);
  const t = Date.now();
  const soon = (S.games || []).some((g) => isLive(g) || (g.state === 'pre' && g.kick - t < 15 * 60 * 1000 && g.kick - t > -4 * 3600 * 1000));
  timer = setTimeout(tick, soon ? LIVE_MS : IDLE_MS);
}
async function tick() {
  if (document.hidden) { schedule(); return; }
  await loadGames();
  render();
  schedule();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.games) tick(); });
// Re-render each minute so games lock on time between ESPN refreshes (not while someone is typing).
setInterval(() => { const a = document.activeElement; if (S.games && !(a && /INPUT|SELECT/.test(a.tagName))) render(); }, 60 * 1000);

(async function start() {
  try { const c = JSON.parse(localStorage.getItem(cacheKey) || 'null'); if (c) S.games = c; } catch (e) {}
  render();
  await loadGames();
  if (!S.games) S.games = S.loadFailed ? null : [];
  render();
  schedule();
})();
})();
