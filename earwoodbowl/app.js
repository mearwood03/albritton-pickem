/* Earwood Bowl Pick 'Em — every bowl + a full playoff bracket picked before the first kickoff.
   ESPN college scores + Firebase (name + phone number login). */
(function () {
'use strict';
const CFG = window.PICKEM_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard';
const now0 = new Date();
const SEASON = Number(CFG.season) || (now0.getMonth() >= 6 ? now0.getFullYear() : now0.getFullYear() - 1);
const LIVE_MS = 30 * 1000;
const IDLE_MS = 5 * 60 * 1000;
const ADMIN_EMAIL = String(CFG.commissioner || '').toLowerCase(); // keep the same in firestore.rules
// Players log in with name + phone number: behind the scenes a Firebase email/password account
// on this made-up domain (no email is ever sent).
const PLAYER_DOMAIN = 'players.earwoodbowlpickem.app';
// Only bowls on or after this day (Eastern) are in the pool.
const FIRST_DAY = Date.parse((CFG.firstDay || (SEASON + '-12-15')) + 'T00:00:00-05:00');
const HIDE = (CFG.hideBowls || []).map((s) => String(s).toLowerCase()).filter(Boolean);
const POINTS = Object.assign({ bowl: 1, firstRound: 1, quarterfinal: 1, semifinal: 1, championship: 1 }, CFG.points || {});

// The bracket, by ESPN game id (config.js). Who plays whom later depends on each player's own picks.
const BR = CFG.bracket || {};
// Kept as ordered lists (object keys that look like numbers would be re-sorted by the browser).
const QF_LIST = (BR.quarterfinals || []).map((x) => x.map(String));          // [[qf, firstRoundGame]]
const SF_LIST = (BR.semifinals || []).map((x) => [String(x[0]), x[1].map(String)]); // [[sf, [qf, qf]]]
const NC_LIST = BR.championship ? [[String(BR.championship[0]), BR.championship[1].map(String)]] : [];
const QF = new Map(QF_LIST);   // quarterfinal -> first-round game
const SF = new Map(SF_LIST);   // semifinal -> [qf, qf]
const NC = new Map(NC_LIST);   // championship -> [sf, sf]
const FR_IDS = QF_LIST.map((x) => x[1]);
const ROUND = {};
FR_IDS.forEach((id) => { ROUND[id] = 'firstRound'; });
QF.forEach((v, id) => { ROUND[id] = 'quarterfinal'; });
SF.forEach((v, id) => { ROUND[id] = 'semifinal'; });
NC.forEach((v, id) => { ROUND[id] = 'championship'; });
const ROUND_NAME = { firstRound: 'First Round', quarterfinal: 'Quarterfinals', semifinal: 'Semifinals', championship: 'National Championship' };
const LATER = QF_LIST.map((x) => x[0]).concat(SF_LIST.map((x) => x[0]), NC_LIST.map((x) => x[0])); // in bracket order
const isBracket = (gid) => !!ROUND[gid];

// Bowl names without sponsors.
const PLAIN = {
  'IS4S Salute to Veterans Bowl': 'Salute to Veterans Bowl', 'TransPerfect San Juan Bowl': 'San Juan Bowl',
  'CURE Auto Insurance Boca Raton Bowl': 'Boca Raton Bowl', 'Union Home Mortgage Gasparilla Bowl': 'Gasparilla Bowl',
  'Famous Idaho Potato Bowl': 'Idaho Potato Bowl', 'Sanders Grossman Law Puerto Rico Bowl': 'Puerto Rico Bowl',
  'StaffDNA Cure Bowl': 'Cure Bowl', 'Radiance Technologies Independence Bowl': 'Independence Bowl',
  'AWM New Orleans Bowl': 'New Orleans Bowl', 'Lockheed Martin Armed Forces Bowl': 'Armed Forces Bowl',
  'San Diego County Credit Union Poinsettia Bowl': 'Poinsettia Bowl', 'Isleta New Mexico Bowl': 'New Mexico Bowl',
  'Sheraton Hawaiʻi Bowl': 'Hawaii Bowl', 'Bad Boy Mowers Pinstripe Bowl': 'Pinstripe Bowl', 'Wasabi Fenway Bowl': 'Fenway Bowl',
  "Duke's Mayo Bowl": 'Charlotte Bowl', '68 Ventures Bowl': 'Mobile Bowl', 'Freedom Mortgage Military Bowl': 'Military Bowl',
  'The Onion Holiday Bowl': 'Holiday Bowl', 'JLab Birmingham Bowl': 'Birmingham Bowl', 'Pop-Tarts Bowl': 'Orlando Bowl',
  'Valero Alamo Bowl': 'Alamo Bowl', 'TaxSlayer Gator Bowl': 'Gator Bowl', 'Liberty Mutual Music City Bowl': 'Music City Bowl',
  'Vrbo Fiesta Bowl': 'Fiesta Bowl', 'ReliaQuest Bowl': 'Tampa Bowl', 'Old El Paso Sun Bowl': 'Sun Bowl',
  "Kinder's Texas Bowl": 'Texas Bowl', 'Goodyear Cotton Bowl Classic': 'Cotton Bowl', 'Chick-fil-A Peach Bowl': 'Peach Bowl',
  'Ethos Citrus Bowl': 'Citrus Bowl', 'SERVPRO First Responder Bowl': 'First Responder Bowl', 'Snoop Dogg Arizona Bowl': 'Arizona Bowl',
  'AutoZone Liberty Bowl': 'Liberty Bowl', 'Capital One Orange Bowl': 'Orange Bowl', 'Allstate Sugar Bowl': 'Sugar Bowl',
};
const plain = (n) => PLAIN[n] || n;

const S = {
  user: null, admin: false, players: {}, status: {}, rawDocs: [], docs: [],
  games: null, loadFailed: false, tab: 'picks', updated: 0, busy: false,
  draft: { picks: {}, tb: null }, draftName: null, saving: false, adminEdit: null,
};
try { const t = localStorage.getItem('ebp:tab'); if (t === 'board' || t === 'rules') S.tab = t; } catch (e) {}

/* ---------------- header ---------------- */
const venmo = String(CFG.venmo || '').replace(/^@/, '');
const fee = CFG.entryFee || '';
if (venmo) { $('venmoTag').textContent = '@' + venmo; $('venmoLink').href = 'https://venmo.com/u/' + encodeURIComponent(venmo); $('venmoLink').hidden = false; }
$('fee').textContent = fee;
$('paybar').hidden = !venmo && !fee && !(Number(CFG.potPerEntry) > 0);
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
function setTab(t) { S.tab = t; try { localStorage.setItem('ebp:tab', t); } catch (e) {} render(); window.scrollTo({ top: 0 }); }

let toastT;
const why = (e) => (e && e.code ? ' (' + String(e.code).replace(/^(auth|firestore)\//, '') + ')' : '');
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3600); }

/* ---------------- Firebase ---------------- */
const fbOn = !!(CFG.firebase && CFG.firebase.apiKey && !/PASTE/.test(CFG.firebase.apiKey) && window.firebase);
let auth = null, db = null, FV = null;
if (fbOn) {
  firebase.initializeApp(CFG.firebase);
  auth = firebase.auth(); db = firebase.firestore(); FV = firebase.firestore.FieldValue;
  auth.onAuthStateChanged((u) => {
    const email = u && u.email ? u.email.toLowerCase() : '';
    S.admin = !!(u && ADMIN_EMAIL && email === ADMIN_EMAIL && u.emailVerified);
    S.user = u && email.endsWith('@' + PLAYER_DOMAIN) ? u : null;
    render();
  });
  db.collection('players').onSnapshot((snap) => { S.players = {}; snap.forEach((d) => { S.players[d.id] = d.data(); }); render(); }, (e) => console.warn('players', e));
  db.collection('picks').where('season', '==', SEASON).onSnapshot((snap) => {
    S.rawDocs = snap.docs.map((d) => parseSheet(d.data({ serverTimestamps: 'estimate' }))); mergeDocs(); render();
  }, (e) => console.warn('picks', e));
  db.collection('status').where('season', '==', SEASON).onSnapshot((snap) => {
    S.status = {}; snap.forEach((d) => { S.status[d.id] = d.data(); }); mergeDocs(); render();
  }, (e) => console.warn('status', e));
}
// Commissioner's changes (fixPicks, fixTb) always count, whenever they're made.
function mergeDocs() {
  const out = S.rawDocs.map((d) => Object.assign({}, d, { picks: Object.assign({}, d.picks) }));
  const byUid = {}; out.forEach((d) => { byUid[d.uid] = d; });
  Object.keys(S.status).forEach((id) => {
    const st = S.status[id]; const fixes = st.fixPicks || {};
    if (!Object.keys(fixes).length && typeof st.fixTb !== 'number') return;
    const uid = id.slice(id.indexOf('_') + 1);
    let d = byUid[uid];
    if (!d) { d = { uid, season: SEASON, picks: {}, tb: null, tbAt: 0 }; out.push(d); byUid[uid] = d; }
    Object.keys(fixes).forEach((gid) => { if (fixes[gid]) d.picks[gid] = { team: fixes[gid], at: -Infinity, fixed: true }; });
    if (typeof st.fixTb === 'number') { d.tb = st.fixTb; d.tbAt = -Infinity; }
  });
  S.docs = out;
}
function parseSheet(d) {
  const picks = {};
  Object.keys(d).forEach((k) => { if (k.startsWith('g_')) { const id = k.slice(2); picks[id] = { team: d[k], at: tsMs(d['at_' + id]) }; } });
  return { uid: d.uid, season: d.season, picks, tb: typeof d.tb === 'number' ? d.tb : null, tbAt: tsMs(d.at_tb) };
}
const tsMs = (t) => (t && t.toMillis ? t.toMillis() : t ? Number(t) : Date.now());
const docId = (uid) => SEASON + '_' + uid;
const sheetRef = () => db.collection('picks').doc(docId(S.user.uid));
const mySheet = () => S.user && S.docs.find((d) => d.uid === S.user.uid);
const statusOf = (uid) => S.status[docId(uid)] || {};
const isRemoved = (uid) => statusOf(uid).removed === true;
const nameOf = (uid) => (S.players[uid] && S.players[uid].name) || 'Player';

/* ---------------- login ---------------- */
const digitsOf = (p) => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d; };
async function playerLogin(name, phone) {
  name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  const d = digitsOf(phone);
  if (!name) return toast('Type your name.');
  if (d.length !== 10) return toast('Type your 10-digit phone number.');
  const email = 'p' + d + '@' + PLAYER_DOMAIN, pass = 'ebp-' + d + '-pickem';
  S.busy = true; render();
  try {
    try { await auth.signInWithEmailAndPassword(email, pass); }
    catch (e) {
      if (e && /user-not-found|invalid-credential|invalid-login-credentials/.test(e.code || '')) await auth.createUserWithEmailAndPassword(email, pass);
      else throw e;
    }
    S.user = auth.currentUser;
    if (!S.players[S.user.uid] || S.players[S.user.uid].name !== name) await db.collection('players').doc(S.user.uid).set({ name, updatedAt: FV.serverTimestamp() }, { merge: true });
    toast('You’re in, ' + name + '!');
  } catch (e) {
    console.warn(e);
    toast(e && e.code === 'auth/operation-not-allowed' ? 'Logins aren’t switched on yet — ask the commissioner.'
      : e && e.code === 'auth/too-many-requests' ? 'Too many tries. Wait a minute and try again.' : 'That didn’t work. Try again.' + why(e));
  }
  S.busy = false; render();
}
async function logout() {
  if (changeCount() && !confirm('You have unsaved picks. Leave without saving?')) return;
  await auth.signOut(); S.user = null; S.admin = false; S.draft = { picks: {}, tb: null }; S.draftName = null; render();
}

/* ---------------- ESPN ---------------- */
function bowlName(h) {
  h = String(h || '').replace(/\s+Presented by.*$/i, '').trim();
  const m = h.match(/^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)(?: Game)?(?: at the (.*))?$/i);
  if (m) {
    const nc = /national/i.test(m[1]);
    if (m[2]) return { name: plain(m[2]), round: 'Playoff ' + m[1], cfp: true, nc };
    return { name: nc ? 'National Championship' : 'Playoff First Round', round: 'College Football Playoff', cfp: true, nc };
  }
  return { name: plain(h) || 'Bowl Game', round: '', cfp: false, nc: false };
}
function norm(e) {
  const c = (e.competitions || [])[0] || {};
  const st = (e.status && e.status.type) || (c.status && c.status.type) || {};
  const team = (t) => {
    t = t || {}; const tm = t.team || {};
    const tbd = !tm.id || Number(tm.id) < 0 || tm.abbreviation === 'TBD';
    const rank = t.curatedRank && t.curatedRank.current;
    return {
      id: String(tm.id || ''), tbd, abbr: tbd ? 'TBD' : tm.abbreviation || '?',
      school: tbd ? 'TBD' : tm.location || tm.shortDisplayName || '', mascot: tbd ? '' : tm.name || '',
      logo: tbd ? '' : tm.logo || (tm.id ? 'https://a.espncdn.com/i/teamlogos/ncaa/500/' + tm.id + '.png' : ''),
      rank: rank && rank <= 25 ? rank : null,
      score: !tbd && t.score != null && t.score !== '' ? Number(t.score) : null,
      winner: t.winner === true, record: (t.records && t.records[0] && t.records[0].summary) || '',
    };
  };
  const comps = c.competitors || [];
  const home = team(comps.find((x) => x.homeAway === 'home') || comps[0]);
  const away = team(comps.find((x) => x.homeAway === 'away') || comps[1]);
  const b = bowlName(((c.notes || [])[0] || {}).headline || e.name);
  const addr = (c.venue || {}).address || {};
  return {
    id: String(e.id), kick: Date.parse(e.date), timeSet: c.timeValid !== false,
    state: st.state || 'pre', detail: st.shortDetail || st.detail || '',
    final: st.completed === true || st.state === 'post',
    void: /POSTPONED|CANCELED|CANCELLED|SUSPENDED/.test(String(st.name || '')),
    bowl: b.name, round: b.round, cfp: b.cfp, nc: b.nc, home, away,
    city: [addr.city, addr.state].filter(Boolean).join(', '),
    tv: ((c.broadcasts || [])[0] && c.broadcasts[0].names || []).join('/'),
  };
}
const byKick = (a, b) => a.kick - b.kick || a.id.localeCompare(b.id);
const cacheKey = 'ebp:games:' + SEASON;
let TEAMS = {}, BYID = {};
function index() {
  TEAMS = {}; BYID = {};
  (S.games || []).forEach((g) => { BYID[g.id] = g; [g.away, g.home].forEach((t) => { if (!t.tbd) TEAMS[t.abbr] = t; }); });
}
async function loadGames() {
  try {
    const r = await fetch(ESPN + '?dates=' + SEASON + '&seasontype=3&groups=80&limit=300', { cache: 'no-store' });
    if (!r.ok) throw new Error('ESPN ' + r.status);
    const d = await r.json();
    S.games = (d.events || []).map(norm).filter((g) => (g.kick >= FIRST_DAY || isBracket(g.id)) && !HIDE.some((h) => g.bowl.toLowerCase().includes(h))).sort(byKick);
    S.updated = Date.now(); S.loadFailed = false;
    try { localStorage.setItem(cacheKey, JSON.stringify(S.games)); } catch (e) {}
  } catch (e) {
    console.warn('ESPN', e); S.loadFailed = true;
    if (!S.games) { try { S.games = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch (x) {} }
  }
  index();
}

/* ---------------- rules of the game ---------------- */
// Everything — every bowl, the whole bracket and the tiebreaker — locks at the first kickoff.
const lockAt = () => (S.games && S.games.length ? Math.min(...S.games.map((g) => g.kick)) : Infinity);
const isLocked = () => Date.now() >= lockAt() || (S.games || []).some((g) => g.state !== 'pre');
const counts = (p) => !!p && (p.fixed || p.at < lockAt());
const isLive = (g) => g.state === 'in';
const roundOf = (g) => ROUND[g.id] || (g.cfp && /first round/i.test(g.bowl) ? 'firstRound' : 'bowl');
const ptsOf = (g) => Number(POINTS[roundOf(g)]) || 0;
function winnerOf(g) {
  if (!g.final || g.void) return null;
  if (g.home.winner) return g.home.abbr;
  if (g.away.winner) return g.away.abbr;
  if (g.home.score != null && g.away.score != null && g.home.score !== g.away.score) return g.home.score > g.away.score ? g.home.abbr : g.away.abbr;
  return 'TIE';
}
const tbGame = () => (S.games || []).find((g) => NC.has(g.id) || g.nc) || null;
const total = (g) => (g && g.home.score != null && g.away.score != null ? g.home.score + g.away.score : null);
// The top seed waiting in a quarterfinal: the team ESPN lists there that didn't play in the first round.
function topSeed(qfId) {
  const g = BYID[qfId], fr = BYID[QF.get(qfId)];
  if (!g) return null;
  const frTeams = fr ? [fr.away.abbr, fr.home.abbr] : [];
  return [g.home, g.away].find((t) => !t.tbd && !frTeams.includes(t.abbr)) || null;
}
const slot = (msg) => ({ tbd: true, abbr: '', school: msg, mascot: '', logo: '', record: '' });
// The two teams a player chooses between in a game. For later playoff rounds that depends on
// the player's own earlier picks (pick(gameId) -> team abbr).
function choices(g, pick) {
  const id = g.id;
  const tm = (gid, label) => { const a = pick(gid); return a && TEAMS[a] ? TEAMS[a] : slot('Pick the ' + label + ' first'); };
  if (QF.has(id)) { const f = QF.get(id), fr = BYID[f]; return [tm(f, fr ? fr.away.school + '/' + fr.home.school + ' game' : 'first-round game'), topSeed(id) || slot('Top seed')]; }
  if (SF.has(id)) return SF.get(id).map((q) => tm(q, (BYID[q] ? BYID[q].bowl : 'quarterfinal')));
  if (NC.has(id)) return NC.get(id).map((x) => tm(x, (BYID[x] ? BYID[x].bowl : 'semifinal')));
  return [g.away, g.home];
}
// A later-round pick only counts if it is one of the teams the player's own bracket sends there.
function validPick(g, team, pick) { return !!team && choices(g, pick).some((t) => !t.tbd && t.abbr === team); }

/* ---------------- picks: edit, then one Save ---------------- */
const savedName = () => (S.user && S.players[S.user.uid] && S.players[S.user.uid].name) || '';
function changeCount() {
  let n = S.draftName != null && S.draftName.trim() !== savedName() ? 1 : 0;
  return n + Object.keys(S.draft.picks).filter((k) => S.draft.picks[k]).length + (S.draft.tb != null ? 1 : 0);
}
function myPick(gid) {
  if (gid in S.draft.picks) return S.draft.picks[gid] || null;
  const sh = mySheet(); const p = sh && sh.picks[gid];
  return p ? p.team : null;
}
// After a bracket pick changes, clear later picks that no longer fit.
function cascade(pickFn, setFn) {
  LATER.forEach((gid) => { const g = BYID[gid]; const t = pickFn(gid); if (g && t && !validPick(g, t, pickFn)) setFn(gid, ''); });
}
function tapPick(g, team) {
  if (!S.user) return toast('Enter your name and phone number first.');
  if (isRemoved(S.user.uid)) return toast('The commissioner took you out of the pool.');
  if (isLocked()) return toast('Picks are locked — they closed at the first kickoff.');
  if (!team) return;
  const sh = mySheet(); const saved = sh && sh.picks[g.id] && sh.picks[g.id].team;
  if (team === saved) delete S.draft.picks[g.id]; else S.draft.picks[g.id] = team;
  cascade(myPick, (gid, v) => { S.draft.picks[gid] = v; });
  render();
}
async function saveAll() {
  if (!S.user || S.saving) return;
  const d = S.draft, sh = mySheet() || {};
  const name = (S.draftName != null ? S.draftName : savedName()).trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return toast('Type your name first.');
  if (isLocked()) return toast('Picks are locked — they closed at the first kickoff.');
  if (isRemoved(S.user.uid)) return toast('The commissioner took you out of the pool.');
  let tb = null;
  if (d.tb != null && String(d.tb).trim() !== '') { tb = parseInt(d.tb, 10); if (!(tb >= 0 && tb <= 200)) return toast('Tiebreaker: total points between 0 and 200.'); }
  const ref = sheetRef();
  const one = (fields) => ref.set(Object.assign({ uid: S.user.uid, season: SEASON }, fields), { merge: true });
  const writes = []; let picks = 0;
  if (name !== savedName()) writes.push(db.collection('players').doc(S.user.uid).set({ name, updatedAt: FV.serverTimestamp() }, { merge: true }));
  Object.keys(d.picks).forEach((gid) => {
    if (!d.picks[gid] || !BYID[gid]) return; // a cleared later-round pick just waits for a new one
    writes.push(one({ last: gid, ['g_' + gid]: d.picks[gid], ['at_' + gid]: FV.serverTimestamp() })); picks++;
  });
  if (tb != null && tb !== sh.tb) writes.push(one({ last: 'tb', tb, at_tb: FV.serverTimestamp() }));
  S.saving = true; render();
  try {
    await Promise.all(writes);
    S.draft = { picks: Object.fromEntries(Object.entries(d.picks).filter(([, v]) => !v)), tb: null }; S.draftName = null;
    toast(writes.length ? 'Saved! ' + (picks ? picks + ' pick' + (picks > 1 ? 's' : '') : 'Your info is up to date') : 'Nothing new to save.');
  } catch (e) { console.warn(e); toast('Couldn’t save. Try again.' + why(e)); }
  S.saving = false; render();
}
window.addEventListener('beforeunload', (e) => { if (S.user && changeCount()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------------- commissioner ---------------- */
function openAdmin() {
  if (!fbOn) return toast('Set up Firebase in config.js first (see README).');
  if (!ADMIN_EMAIL || /paste/.test(ADMIN_EMAIL)) return toast('Put the commissioner’s email in config.js first.');
  $('adminEmail').value = ADMIN_EMAIL; $('adminPass').value = ''; $('adminMsg').textContent = '';
  $('adminModal').hidden = false; setTimeout(() => $('adminPass').focus(), 50);
}
$('adminCancel').addEventListener('click', () => { $('adminModal').hidden = true; });
async function adminAuth(create) {
  const email = $('adminEmail').value.trim().toLowerCase(), pass = $('adminPass').value, msg = $('adminMsg');
  if (email !== ADMIN_EMAIL) { msg.textContent = 'Only ' + ADMIN_EMAIL + ' can be the commissioner.'; return; }
  if (pass.length < 6) { msg.textContent = 'Password must be at least 6 characters.'; return; }
  msg.textContent = 'One sec…';
  try {
    const cred = create ? await auth.createUserWithEmailAndPassword(email, pass) : await auth.signInWithEmailAndPassword(email, pass);
    await cred.user.reload();
    if (!auth.currentUser.emailVerified) {
      await auth.currentUser.sendEmailVerification();
      msg.textContent = 'We emailed a link to ' + email + '. Click it, then come back and sign in.';
      await auth.signOut(); return;
    }
    S.admin = true; $('adminModal').hidden = true; toast('Commissioner tools are on (Standings tab).'); render();
  } catch (e) {
    console.warn(e);
    msg.textContent = e && e.code === 'auth/email-already-in-use' ? 'That account already exists — just sign in.'
      : e && /invalid-credential|wrong-password|user-not-found|invalid-login-credentials/.test(e.code || '') ? 'Wrong password, or the account isn’t created yet (tap “First time?”).'
      : e && e.code === 'auth/operation-not-allowed' ? 'Turn on Email/Password sign-in in Firebase first.' : 'That didn’t work. Try again.';
  }
}
$('adminForm').addEventListener('submit', (e) => { e.preventDefault(); adminAuth(false); });
$('adminCreate').addEventListener('click', () => adminAuth(true));
$('adminReset').addEventListener('click', async () => {
  try { await auth.sendPasswordResetEmail(ADMIN_EMAIL); $('adminMsg').textContent = 'Password reset email sent to ' + ADMIN_EMAIL + '.'; }
  catch (e) { console.warn(e); $('adminMsg').textContent = 'Couldn’t send the reset email.'; }
});
async function setStatus(uid, patch) {
  try { await db.collection('status').doc(docId(uid)).set(Object.assign({ season: SEASON }, patch), { merge: true }); return true; }
  catch (e) { console.warn(e); toast('Couldn’t save that. Still signed in as commissioner?' + why(e)); return false; }
}
function openEditor(uid) {
  S.adminEdit = { uid: uid || '', picks: {}, tb: null }; render();
  setTimeout(() => { const el = $('pickEditor'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
}
const edPick = (gid) => {
  const ed = S.adminEdit; if (!ed) return null;
  if (gid in ed.picks) return ed.picks[gid] || null;
  const d = S.docs.find((x) => x.uid === ed.uid); const p = d && d.picks[gid];
  return p ? p.team : null;
};
async function addPerson(raw) {
  const name = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return toast('Type their name first.');
  const id = 'c_' + Math.random().toString(36).slice(2, 12);
  try { await db.collection('players').doc(id).set({ name, updatedAt: FV.serverTimestamp() }); S.adminEdit = { uid: id, picks: {}, tb: null }; toast(name + ' added. Now enter their picks.'); render(); }
  catch (e) { console.warn(e); toast('Couldn’t add them. Still signed in as commissioner?' + why(e)); }
}
async function saveEditor() {
  const ed = S.adminEdit;
  if (!ed || !ed.uid || ed.uid === '__new') return toast('Choose a player first.');
  const fix = {}; Object.keys(ed.picks).forEach((k) => { if (ed.picks[k]) fix[k] = ed.picks[k]; });
  const patch = { fixedAt: FV.serverTimestamp() };
  if (Object.keys(fix).length) patch.fixPicks = fix;
  if (ed.tb != null && String(ed.tb).trim() !== '') { const tb = parseInt(ed.tb, 10); if (!(tb >= 0 && tb <= 200)) return toast('Tiebreaker: 0 to 200.'); patch.fixTb = tb; }
  if (!patch.fixPicks && patch.fixTb == null) return toast('No changes to save.');
  if (await setStatus(ed.uid, patch)) { toast('Saved ' + nameOf(ed.uid) + '’s changes.'); S.adminEdit = { uid: ed.uid, picks: {}, tb: null }; render(); }
}

/* ---------------- scoring ---------------- */
function score() {
  const games = S.games || [];
  const tbg = tbGame();
  const tbTotal = tbg && (tbg.final || isLive(tbg)) ? total(tbg) : null;
  const done = games.length > 0 && games.every((g) => g.final || g.void);
  const lost = new Set(); // teams knocked out of the playoff
  games.forEach((g) => { if (isBracket(g.id)) { const w = winnerOf(g); if (w && w !== 'TIE') [g.away.abbr, g.home.abbr].forEach((a) => { if (a !== w) lost.add(a); }); } });
  const rows = S.docs.filter((d) => !isRemoved(d.uid) && (Object.keys(d.picks).length || d.tb != null)).map((d) => {
    const pick = (gid) => (d.picks[gid] && counts(d.picks[gid]) ? d.picks[gid].team : null);
    const r = { uid: d.uid, pts: 0, w: 0, l: 0, left: 0, maxLeft: 0, tb: null, diff: null, champ: NC_LIST.length ? pick(NC_LIST[0][0]) : null };
    games.forEach((g) => {
      const t = pick(g.id);
      if (!t || (isBracket(g.id) && !validPick(g, t, pick))) return;
      const win = winnerOf(g);
      if (win == null) { if (!g.void) { r.left++; if (!lost.has(t)) r.maxLeft += ptsOf(g); } }
      else if (win === t) { r.w++; r.pts += ptsOf(g); }
      else if (win !== 'TIE') r.l++;
    });
    if (d.tb != null && d.tbAt < lockAt()) { r.tb = d.tb; if (tbTotal != null) r.diff = Math.abs(tbTotal - d.tb); }
    r.best = r.pts + r.maxLeft;
    return r;
  });
  rows.sort((a, b) => b.pts - a.pts || (a.diff == null) - (b.diff == null) || (a.diff || 0) - (b.diff || 0) || b.best - a.best || nameOf(a.uid).localeCompare(nameOf(b.uid)));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].pts === r.pts && rows[i - 1].diff === r.diff ? rows[i - 1].rank : i + 1; });
  let winners = [];
  if (done && rows.length && tbg && tbg.final) winners = rows.filter((r) => r.pts === rows[0].pts && r.diff === rows[0].diff).map((r) => r.uid);
  if (isLocked()) rows.forEach((x) => { x.out = rows.some((y) => y !== x && y.pts > x.best); });
  return { rows, winners, done, tbg, tbTotal, games, lost };
}

/* ---------------- render ---------------- */
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmtDay = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
const fmtWhen = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtShort = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayKey = (ms) => new Date(ms).toDateString();
const isMe = (uid) => !!(S.user && uid === S.user.uid);
const logoImg = (t, cls) => (t && t.logo ? '<img class="' + (cls || 'lg') + '" src="' + esc(t.logo) + '" alt="" loading="lazy">' : '');

function renderPot() {
  const per = Number(CFG.potPerEntry) || 0;
  if (!per || !fbOn) { $('pot').hidden = true; return; }
  const n = score().rows.length;
  $('pot').hidden = false; $('potAmt').textContent = '$' + (n * per).toLocaleString(); $('potSub').textContent = 'pot · ' + n + ' entr' + (n === 1 ? 'y' : 'ies');
}
function render() {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  ['picks', 'board', 'rules'].forEach((t) => { $('tab-' + t).hidden = t !== S.tab; });
  const el = $('who');
  el.innerHTML = fbOn && S.user ? '<div class="me">' + esc(nameOf(S.user.uid)) + '<br><button data-act="logout">Not you? Switch</button></div>' : '';
  renderPot();
  const notes = [];
  if (!fbOn) notes.push('Picks aren’t switched on yet — paste the Firebase settings into <b>config.js</b> (see README). The games below are live from ESPN.');
  if (S.admin) notes.push('You’re signed in as <b>commissioner</b>. Edit picks or remove people on the Standings tab. <button class="btn sm ghost" data-act="logout">Sign out</button>');
  if (S.loadFailed && S.games) notes.push('Couldn’t reach ESPN just now — showing the last scores we had.');
  $('notice').innerHTML = notes.join('<br>'); $('notice').hidden = !notes.length;
  $('updated').textContent = S.updated ? '· last update ' + new Date(S.updated).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  if (S.tab === 'rules') return renderRules();
  if (S.games === null) { $('tab-' + S.tab).innerHTML = '<div class="empty">' + (S.loadFailed ? 'Couldn’t load the games. Trying again shortly.' : 'Loading the bowl games…') + '</div>'; return; }
  if (S.tab === 'picks') renderPicks(); else renderBoard();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'login') playerLogin($('loginName').value, $('loginPhone').value);
  else if (act === 'logout') logout();
  else if (act === 'admin') openAdmin();
  else if (act === 'tab') setTab(a.dataset.t);
  else if (act === 'pick') { const g = BYID[a.dataset.g]; if (g) tapPick(g, a.dataset.t); }
  else if (act === 'save') saveAll();
  else if (act === 'jump') { const t = $(a.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else if (act === 'edit') openEditor(a.dataset.u);
  else if (act === 'edclose') { S.adminEdit = null; render(); }
  else if (act === 'edadd') addPerson($('edNewName') && $('edNewName').value);
  else if (act === 'edsave') saveEditor();
  else if (act === 'edpick' && S.adminEdit) {
    const gid = a.dataset.g, team = a.dataset.t;
    if (team === edPick(gid)) delete S.adminEdit.picks[gid]; else S.adminEdit.picks[gid] = team;
    cascade(edPick, (gid2, v) => { S.adminEdit.picks[gid2] = v; });
    render();
  } else if (act === 'remove') {
    const on = a.dataset.on === '1';
    if (!on || confirm('Remove ' + nameOf(a.dataset.u) + ' from the pool?')) setStatus(a.dataset.u, { removed: on });
  }
});
document.addEventListener('change', (e) => { if (e.target.id === 'edPlayer') { S.adminEdit = { uid: e.target.value, picks: {}, tb: null }; render(); } });
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (id === 'loginName' || id === 'loginPhone') e.target.dataset.dirty = '1';
  else if (id === 'nameBox') { S.draftName = e.target.value; updateSaveBar(); }
  else if (id === 'edTb' && S.adminEdit) S.adminEdit.tb = e.target.value;
  else if (id === 'tbInput') { const sh = mySheet(); S.draft.tb = e.target.value === String(sh && sh.tb != null ? sh.tb : '') ? null : e.target.value; updateSaveBar(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'loginName' || e.target.id === 'loginPhone') playerLogin($('loginName').value, $('loginPhone').value);
  else if (e.target.id === 'tbInput' || e.target.id === 'nameBox') e.target.blur();
});
function keep(id, fallback) {
  const el = $(id); const typing = el && el.dataset.dirty === '1' && !el.disabled;
  return { val: typing ? el.value : fallback, attr: typing ? ' data-dirty="1"' : '', focus: el && document.activeElement === el };
}
const saveText = (n) => (n ? n + ' unsaved change' + (n > 1 ? 's' : '') : 'Everything’s saved ✓');
function updateSaveBar() {
  const n = changeCount();
  const st = $('saveState'); if (st) { st.className = 'savestate' + (n ? ' dirty' : ''); st.textContent = saveText(n); }
  const card = $('saveCard'); if (card) card.classList.toggle('dirty', !!n);
}

// One team button. `g` is the real game (for scores/results), `t` the team shown.
function teamBtn(g, t, mine, open, act) {
  const win = winnerOf(g);
  const picked = !!mine && !t.tbd && mine.team === t.abbr;
  const cls = ['team'];
  if (t.tbd) cls.push('tbd');
  if (picked) { cls.push('picked'); if (win && win !== 'TIE') cls.push(win === t.abbr ? 'right' : 'wrong'); else if (S.lost && S.lost.has(t.abbr)) cls.push('wrong'); }
  if (win && win !== 'TIE' && win !== t.abbr && !t.tbd) cls.push('lost');
  const real = !t.tbd && (g.home.abbr === t.abbr || g.away.abbr === t.abbr) ? (g.home.abbr === t.abbr ? g.home : g.away) : null;
  const showScore = real && g.state !== 'pre' && real.score != null;
  const badge = picked ? (cls.includes('right') ? '✓ Right' : cls.includes('wrong') ? '✗ Wrong' : mine.draft ? 'Not saved' : 'Your pick') : '';
  return '<button class="' + cls.join(' ') + '" data-act="' + (act || 'pick') + '" data-g="' + esc(g.id) + '" data-t="' + esc(t.abbr) + '"' + (open && !t.tbd ? '' : ' disabled') + '>'
    + (t.logo ? '<img src="' + esc(t.logo) + '" alt="" loading="lazy">' : '<span class="nologo">?</span>')
    + '<span class="tx"><span class="abbr">' + (t.rank ? '<span class="rk">#' + t.rank + '</span> ' : '') + esc(t.school) + '</span>'
    + '<span class="nm">' + esc([t.mascot, t.record].filter(Boolean).join(' · ')) + '</span></span>'
    + (badge ? '<span class="chk">' + badge + '</span>' : '') + (showScore ? '<span class="score">' + real.score + '</span>' : '') + '</button>';
}
function statusText(g) {
  if (g.void) return '<span class="status">' + esc(g.detail || 'Postponed') + '</span>';
  if (isLive(g)) return '<span class="status live">' + esc(g.detail) + '</span>';
  if (g.final) return '<span class="status fin">' + esc(g.detail || 'Final') + '</span>';
  return '<span class="status">' + esc(g.timeSet ? fmtWhen(g.kick) : fmtDay(g.kick) + ' · time TBA') + (g.tv ? ' · ' + esc(g.tv) : '') + '</span>';
}
function gameCard(g, pickFn, open, extraCls) {
  const t = pickFn(g.id);
  const mine = t ? { team: t, draft: S.draft.picks[g.id] === t } : null;
  const [a, b] = choices(g, pickFn);
  const stale = isBracket(g.id) && t && !validPick(g, t, pickFn);
  return '<div class="game' + (extraCls || '') + '"><div class="game-head"><span class="bowl">' + esc(g.bowl) + '</span>' + statusText(g) + '</div>'
    + '<div class="teams">' + teamBtn(g, a, mine, open) + teamBtn(g, b, mine, open) + '</div>'
    + (stale ? '<div class="locknote warn">Pick again — your earlier picks changed this matchup.</div>' : '')
    + (open && !t && !a.tbd && !b.tbd ? '<div class="locknote need">Pick one</div>' : '') + '</div>';
}
function renderPicks() {
  const games = S.games || [];
  const sheet = mySheet();
  const removed = S.user && isRemoved(S.user.uid);
  const locked = isLocked();
  const open = fbOn && !!S.user && !removed && !locked;
  const pickFn = S.user ? myPick : () => null;
  const sc = score(); S.lost = sc.lost;
  const bowls = games.filter((g) => !isBracket(g.id));
  const all = games.length;
  const made = games.filter((g) => { const t = pickFn(g.id); return t && (!isBracket(g.id) || validPick(g, t, pickFn)); }).length;
  const ln = keep('loginName', ''), lp = keep('loginPhone', '');
  const focus = document.activeElement && document.activeElement.id;
  const tbg = tbGame();
  const tbVal = S.draft.tb != null ? S.draft.tb : sheet && sheet.tb != null ? sheet.tb : '';
  let h = '';
  if (fbOn && !S.user) {
    h += '<div class="card login"><h3>Make your picks</h3><p class="muted">Enter your name and phone number. Use the same number to come back and change picks before the first kickoff. Your number is never shown.</p>'
      + '<div class="fields"><input id="loginName" maxlength="30" autocomplete="name" placeholder="Your name" value="' + esc(ln.val) + '"' + ln.attr + '>'
      + '<input id="loginPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Phone number" value="' + esc(lp.val) + '"' + lp.attr + '>'
      + '<button class="btn" data-act="login"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'One sec…' : 'Start picking') + '</button></div></div>';
  } else if (fbOn) {
    h += '<div class="card namecard"><label for="nameBox"><b>Your name</b><span class="muted">Shown on the standings</span></label><div class="nameRow"><input id="nameBox" maxlength="30" value="' + esc(S.draftName != null ? S.draftName : savedName()) + '"></div></div>';
    if (removed) h += '<div class="notice">The commissioner took you out of the pool. Reach out if that’s a mistake.</div>';
    h += '<div class="card summary"><div class="progress"><b>' + made + ' of ' + all + ' picked</b>'
      + '<div class="muted small">' + (locked ? 'Picks are locked. Everyone’s picks are on the Standings tab.' : 'Fill in every bowl and your whole bracket, then tap Save · <b>everything locks ' + esc(fmtWhen(lockAt())) + '</b>') + '</div>'
      + '<div class="bar"><i style="width:' + (all ? Math.round((made / all) * 100) : 0) + '%"></i></div></div>'
      + '<div class="jumps"><button class="btn sm ghost" data-act="jump" data-to="bracket">Bracket</button><button class="btn sm ghost" data-act="jump" data-to="bowls">Bowls</button></div></div>';
  }
  // Bracket
  h += '<section class="bracketwrap" id="bracket"><h2 class="sect"><span>★</span> Your Playoff Bracket</h2>'
    + '<p class="muted center">Pick every round now. Your quarterfinal, semifinal and title matchups come from your own picks.</p><div class="bracket">';
  const col = (key, ids) => '<div class="round r-' + key + '"><h4>' + ROUND_NAME[key] + (POINTS[key] !== 1 ? ' <small>' + POINTS[key] + ' pts each</small>' : '') + '</h4>'
    + ids.map((id) => (BYID[id] ? gameCard(BYID[id], pickFn, open, ' bgame') : '')).join('') + '</div>';
  h += col('firstRound', FR_IDS) + col('quarterfinal', QF_LIST.map((x) => x[0])) + col('semifinal', SF_LIST.map((x) => x[0])) + col('championship', NC_LIST.map((x) => x[0]));
  h += '</div>';
  if (tbg && fbOn && S.user) {
    h += '<div class="card tbcard"><label for="tbInput"><b>Tiebreaker: total points in the National Championship</b><span class="muted">Both teams’ points added together. Closest guess wins a tie.</span></label>'
      + '<input id="tbInput" type="number" inputmode="numeric" min="0" max="200" placeholder="pts" value="' + esc(tbVal) + '"' + (open ? '' : ' disabled') + '></div>';
  }
  h += '</section>';
  // Bowls by day
  h += '<section id="bowls"><h2 class="sect"><span>★</span> Bowl Games</h2><div class="games">';
  let last = '';
  bowls.forEach((g) => {
    const dk = dayKey(g.kick);
    if (dk !== last) { h += '<h3 class="day">' + esc(fmtDay(g.kick)) + '</h3>'; last = dk; }
    h += gameCard(g, pickFn, open, '');
  });
  h += '</div></section>';
  if (fbOn && S.user && !removed && !locked) {
    const n = changeCount();
    h += '<div class="card savecard' + (n ? ' dirty' : '') + '" id="saveCard"><button class="btn save" data-act="save"' + (S.saving ? ' disabled' : '') + '>' + (S.saving ? 'Saving…' : 'Save my picks') + '</button>'
      + '<div class="savestate' + (n ? ' dirty' : '') + '" id="saveState">' + saveText(n) + '</div></div>';
  }
  $('tab-picks').innerHTML = h;
  [['loginName', ln], ['loginPhone', lp]].forEach(([id, k]) => { if (k.focus && $(id)) $(id).focus(); });
  if ((focus === 'nameBox' || focus === 'tbInput') && $(focus) && !$(focus).disabled) $(focus).focus();
}

function standingsHtml(sc) {
  let h = '<div class="tablewrap"><table class="sheet stand"><thead><tr><th class="rank">#</th><th class="name">Player</th><th>Pts</th><th>W</th><th>L</th><th>Max</th><th>Champion pick</th><th>TB</th>' + (S.admin ? '<th>Commissioner</th>' : '') + '</tr></thead><tbody>';
  const show = isLocked();
  sc.rows.forEach((r) => {
    const won = sc.winners.includes(r.uid), me = isMe(r.uid);
    const ch = r.champ && TEAMS[r.champ];
    const champ = !r.champ ? '–' : !(show || me || S.admin) ? '🔒' : (ch ? logoImg(ch) + esc(ch.school) : esc(r.champ)) + (sc.lost.has(r.champ) ? ' <span class="dead">out</span>' : '');
    h += '<tr class="' + (me ? 'mine' : '') + (won ? ' won' : '') + (r.out ? ' out' : '') + '"><td class="rank">' + (won ? '🏆' : r.rank) + '</td><td class="name">' + esc(nameOf(r.uid)) + '</td>'
      + '<td class="tot pts">' + r.pts + '</td><td class="tot w">' + r.w + '</td><td class="tot l">' + r.l + '</td><td class="tot">' + r.best + '</td><td class="champ">' + champ + '</td>'
      + '<td class="tot">' + (r.tb == null ? '–' : show || me || S.admin ? r.tb : '🔒') + '</td>'
      + (S.admin ? '<td class="adm"><button class="btn sm ghost" data-act="edit" data-u="' + esc(r.uid) + '">Edit picks</button> <button class="btn sm ghost" data-act="remove" data-u="' + esc(r.uid) + '" data-on="1">Remove</button></td>' : '') + '</tr>';
  });
  return h + '</tbody></table></div>';
}
// Everyone's picks: one row per player, one column per game. Hidden until the lock, except your own.
function gridHtml(sc) {
  const show = isLocked();
  let h = '<div class="tablewrap"><table class="sheet"><thead><tr><th class="name">Player</th>';
  sc.games.forEach((g) => {
    const win = winnerOf(g); const started = g.state !== 'pre' && g.away.score != null;
    const line = (t) => '<span class="sl' + (win && win !== 'TIE' ? (win === t.abbr ? ' won' : ' lost') : '') + '">' + logoImg(t) + '<span class="ab">' + esc(t.tbd ? 'TBD' : t.abbr) + '</span><span class="pts">' + (started ? t.score : '') + '</span></span>';
    const st = g.void ? 'Postponed' : g.final ? 'Final' : isLive(g) ? g.detail : fmtShort(g.kick);
    h += '<th class="gh' + (isBracket(g.id) ? ' cfp' : '') + '"><span class="bn">' + esc(g.bowl) + '</span>' + line(g.away) + line(g.home) + '<small class="st' + (isLive(g) ? ' live' : g.final ? ' fin' : '') + '">' + esc(st) + '</small></th>';
  });
  h += '</tr></thead><tbody>';
  sc.rows.forEach((r) => {
    const d = S.docs.find((x) => x.uid === r.uid); const me = isMe(r.uid);
    const pick = (gid) => (d && d.picks[gid] && counts(d.picks[gid]) ? d.picks[gid].team : null);
    h += '<tr class="' + (me ? 'mine' : '') + '"><td class="name">' + esc(nameOf(r.uid)) + '</td>';
    sc.games.forEach((g) => {
      const p = d && d.picks[g.id];
      if (!p) { h += '<td class="c none">–</td>'; return; }
      if (!me && !show && !S.admin) { h += '<td class="c hide">🔒</td>'; return; }
      if (!counts(p)) { h += '<td class="c late">late</td>'; return; }
      if (isBracket(g.id) && !validPick(g, p.team, pick)) { h += '<td class="c late" title="Doesn’t fit this player’s bracket">–</td>'; return; }
      const t = TEAMS[p.team]; const win = winnerOf(g);
      let cls = 'open';
      if (win && win !== 'TIE') cls = win === p.team ? 'right' : 'wrong';
      else if (sc.lost.has(p.team)) cls = 'wrong';
      else if (isLive(g) && g.home.score != null && g.home.score !== g.away.score) cls = (g.home.score > g.away.score ? g.home.abbr : g.away.abbr) === p.team ? 'up' : 'down';
      h += '<td class="c ' + cls + '" title="' + esc(t ? t.school : p.team) + '">' + logoImg(t) + '<span>' + esc(p.team) + '</span>' + (p.fixed ? '<i class="fx">✎</i>' : '') + '</td>';
    });
    h += '</tr>';
  });
  return h + '</tbody></table></div><div class="legend"><span><i class="right"></i>Right</span><span><i class="wrong"></i>Wrong or knocked out</span><span><i class="up"></i>Winning now</span><span><i class="down"></i>Losing now</span><span>🔒 hidden until picks lock</span></div>';
}
function editorHtml() {
  const ed = S.adminEdit;
  const ids = Object.keys(S.players).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  let h = '<div class="card editor" id="pickEditor"><h3>✎ Edit picks</h3><p class="muted small">Commissioner only. Changes count whenever you make them, even after the lock.</p>'
    + '<select id="edPlayer"><option value="">Choose a player…</option>' + ids.map((u) => '<option value="' + esc(u) + '"' + (u === ed.uid ? ' selected' : '') + '>' + esc(nameOf(u)) + '</option>').join('')
    + '<option value="__new"' + (ed.uid === '__new' ? ' selected' : '') + '>+ Add a new person…</option></select>';
  if (ed.uid === '__new') {
    h += '<div class="edfoot"><input id="edNewName" maxlength="30" placeholder="Their name"><button class="btn" data-act="edadd">Add to the pool</button><button class="btn ghost" data-act="edclose">Close</button></div>';
  } else if (ed.uid) {
    const d = S.docs.find((x) => x.uid === ed.uid) || { tb: null };
    h += '<div class="edgames">';
    (S.games || []).forEach((g) => {
      const cur = edPick(g.id);
      const b = (t) => (t.tbd ? '<button class="edt" disabled>' + esc(t.school) + '</button>'
        : '<button class="edt' + (cur === t.abbr ? ' on' : '') + (ed.picks[g.id] === t.abbr ? ' changed' : '') + '" data-act="edpick" data-g="' + esc(g.id) + '" data-t="' + esc(t.abbr) + '">' + logoImg(t) + esc(t.school) + '</button>');
      const [x, y] = choices(g, edPick);
      h += '<div class="edrow"><span class="edwhen">' + esc(g.bowl) + '</span>' + b(x) + b(y) + '</div>';
    });
    const tbVal = ed.tb != null ? ed.tb : d.tb != null ? d.tb : '';
    h += '</div><div class="edfoot"><label>Tiebreaker <input id="edTb" type="number" inputmode="numeric" min="0" max="200" value="' + esc(tbVal) + '"></label>'
      + '<button class="btn" data-act="edsave">Save ' + esc(nameOf(ed.uid)) + '’s changes</button><button class="btn ghost" data-act="edclose">Close</button></div>';
  } else h += ' <button class="btn ghost sm" data-act="edclose">Close</button>';
  return h + '</div>';
}
function renderBoard() {
  if (!fbOn) { $('tab-board').innerHTML = '<div class="empty">Standings show up here once Firebase is set up.</div>'; return; }
  const sc = score(); S.lost = sc.lost;
  let h = '';
  if (S.admin) h += S.adminEdit ? editorHtml() : '<div class="edopen"><button class="btn sm" data-act="edit" data-u="">✎ Edit someone’s picks</button></div>';
  if (sc.winners.length) h += '<div class="notice champ">🏆 ' + (sc.winners.length > 1 ? 'Winners' : 'Winner') + ': <b>' + sc.winners.map((u) => esc(nameOf(u))).join(', ') + '</b></div>';
  h += '<div class="card"><h3>Standings</h3>';
  if (sc.tbg) h += '<div class="muted small" style="margin-bottom:8px">Tiebreaker: National Championship total points' + (sc.tbTotal != null ? ' — <b>' + sc.tbTotal + (sc.tbg.final ? ' final' : ' so far') + '</b>' : '') + ' · Max = most points still possible</div>';
  h += sc.rows.length ? standingsHtml(sc) : '<div class="empty">No picks yet. Be the first on <button class="linkbtn" data-act="tab" data-t="picks">My Picks</button>.</div>';
  const out = S.docs.filter((d) => isRemoved(d.uid));
  if (S.admin && out.length) h += '<div class="removed"><b>Removed:</b> ' + out.map((d) => esc(nameOf(d.uid)) + ' <button class="btn sm ghost" data-act="remove" data-u="' + esc(d.uid) + '" data-on="0">Restore</button>').join(' · ') + '</div>';
  h += '</div>';
  if (sc.rows.length) h += '<div class="card"><h3>Everyone’s picks</h3><p class="muted small">' + (isLocked() ? 'Slide sideways to see every game.' : 'Other players’ picks stay hidden until everything locks at ' + esc(fmtWhen(lockAt())) + '.') + '</p>' + gridHtml(sc) + '</div>';
  const focusTb = document.activeElement && document.activeElement.id === 'edTb';
  $('tab-board').innerHTML = h;
  if (focusTb && $('edTb')) $('edTb').focus();
}
function renderRules() {
  const p = POINTS; const same = Object.values(p).every((v) => v === p.bowl);
  $('tab-rules').innerHTML = '<div class="card rules"><h3>How it works</h3><ul>'
    + '<li><b>Pick every bowl</b> from Tuesday, December 15 through the National Championship.</li>'
    + '<li><b>Fill in your whole playoff bracket up front.</b> Pick the four first-round games, then your quarterfinal, semifinal and title winners. Your later matchups come from your own picks, so a team you knocked out can’t come back.</li>'
    + '<li><b>Everything locks at the first kickoff</b>' + (isFinite(lockAt()) ? ' (' + esc(fmtWhen(lockAt())) + ')' : '') + '. No changes after that, so you don’t fill in the bracket as you go.</li>'
    + '<li><b>Scoring:</b> ' + (same ? p.bowl + ' point for every correct pick, bowls and playoff games alike.' : 'bowls ' + p.bowl + ', first round ' + p.firstRound + ', quarterfinals ' + p.quarterfinal + ', semifinals ' + p.semifinal + ', championship ' + p.championship + ' points.') + ' A bracket pick counts if that team wins that game.</li>'
    + '<li><b>Tiebreaker:</b> closest guess to the National Championship’s total points.</li>'
    + '<li>Other players’ picks stay hidden until the lock. Then everyone’s picks show on the Standings tab.</li>'
    + '<li>A canceled game counts for nobody.</li></ul>'
    + '<p class="muted small">Times are shown in your time zone (' + esc(TZ || 'local') + '). Scores come from ESPN automatically.</p></div>';
}

/* ---------------- refresh loop ---------------- */
let timer;
function schedule() {
  clearTimeout(timer);
  const t = Date.now();
  const soon = (S.games || []).some((g) => isLive(g) || (g.state === 'pre' && g.kick - t < 15 * 60 * 1000 && g.kick - t > -4 * 3600 * 1000));
  timer = setTimeout(tick, soon ? LIVE_MS : IDLE_MS);
}
async function tick() { if (document.hidden) { schedule(); return; } await loadGames(); render(); schedule(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.games) tick(); });
setInterval(() => { const a = document.activeElement; if (S.games && !(a && /INPUT|SELECT/.test(a.tagName))) render(); }, 60 * 1000);
(async function start() {
  try { const c = JSON.parse(localStorage.getItem(cacheKey) || 'null'); if (c) { S.games = c; index(); } } catch (e) {}
  render();
  await loadGames();
  if (!S.games) S.games = S.loadFailed ? null : [];
  render(); schedule();
})();
})();
