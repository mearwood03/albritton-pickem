/* Albritton's Pick Em's — Playoff Fantasy.
   Each entry drafts 12 players (2 QB, 3 RB, 4 WR, 1 TE, 2 FLEX that can be a RB, WR or TE), with at most
   2 players from any one NFL team. A player's points so far stay on the board, but once his team loses he
   scores no more. PPR scoring from ESPN box scores. Highest total after the Super Bowl wins.
   Rosters lock at the first Wild Card kickoff. Uses the same name + phone login as the weekly pick'em,
   and the same commissioner (Blake). Talks to app.js through window.APE. */
(function () {
'use strict';
const CFG = (window.PICKEM_CONFIG || {}).playoffFantasy || {};
const A = () => window.APE || null;
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const STANDINGS = 'https://site.api.espn.com/apis/v2/sports/football/nfl/standings';
const BUY = Number(CFG.buyIn) || 50;
const PAYOUTS = Array.isArray(CFG.payouts) && CFG.payouts.length ? CFG.payouts : [0.8, 0.2];
const LINEUP = CFG.lineup || { QB: 2, RB: 3, WR: 4, TE: 1, FLEX: 2 };
const FLEX_OK = ['RB', 'WR', 'TE'];
const MAX_PER_TEAM = Number(CFG.maxPerTeam) || 2;
const SLOTS = [];
Object.keys(LINEUP).forEach((pos) => { for (let i = 1; i <= LINEUP[pos]; i++) SLOTS.push({ id: pos + i, pos, n: i, ok: pos === 'FLEX' ? FLEX_OK : [pos] }); });
const GROUPS = Object.keys(LINEUP);
const lineupText = () => GROUPS.map((g) => LINEUP[g] + ' ' + g).join(', ').replace(/, ([^,]*)$/, ' and $1');
// PPR scoring. Two-point conversions aren't in ESPN's box score, so they don't count.
const PTS = Object.assign({ passYd: 0.04, passTd: 4, int: -2, rushYd: 0.1, rushTd: 6, rec: 1, recYd: 0.1, recTd: 6, fumLost: -2, retTd: 6 }, CFG.scoring || {});
// ESPN postseason weeks: 1 Wild Card, 2 Divisional, 3 Conference, 4 Pro Bowl (skipped), 5 Super Bowl.
const ROUNDS = [[1, 'WC', 'Wild Card'], [2, 'DIV', 'Divisional'], [3, 'CONF', 'Conference'], [5, 'SB', 'Super Bowl']];
const PREVIEW = /[?&]pff=preview\b/.test(location.search);
// While entries are closed (config playoffFantasy.entriesOpen = false) anyone can fill out a team, with or
// without logging in. It stays on their own phone and the Enter button is inactive.
const OPEN = CFG.entriesOpen === true;
const HS = (id) => 'https://a.espncdn.com/i/headshots/nfl/players/full/' + id + '.png';
// Player photo: ESPN headshot, then the team logo if ESPN has no photo.
const headshot = (p, cls) => '<img class="' + (cls || 'pffhs') + '" src="' + esc(p.h || HS(p.id)) + '" data-fb="' + esc(logo(p.t)) + '" alt="" loading="lazy" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=\'\';this.classList.add(\'fb\')}else{this.removeAttribute(\'src\')}">';

const P = {
  started: false, season: null, view: 'team',
  teams: null, fieldSet: false, fieldErr: false, // teams: [{abbr, name, full, logo, seed, conf}]
  games: [], stats: {}, loaded: 0, // games: postseason games; stats: gameId -> { round, pts: { athleteId: pts }, line: {...} }
  rosters: {}, rosterLoading: false,
  docs: {}, status: {}, meta: null,
  draft: null, chooser: null, saving: false, open: {}, edit: null, // edit: { uid, draft }
};
const esc = (s) => (A() ? A().esc(s) : String(s == null ? '' : s));
const toast = (m) => A() && A().toast(m);
const nameOf = (u) => (A() ? A().nameOf(u) : 'Player');
const tsMs = (t) => (t && t.toMillis ? t.toMillis() : t ? Number(t) : Date.now());
const logo = (abbr) => 'https://a.espncdn.com/i/teamlogos/nfl/500/' + String(abbr || '').toLowerCase() + '.png';
const fmt = (n) => (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
const money = (n) => '$' + Math.round(n).toLocaleString();
const fmtKick = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('ESPN ' + r.status);
  return r.json();
}
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

/* ---------------- the playoff field ---------------- */
// From ESPN standings: seeds 1-7 in each conference. The field counts as set once every Week 18 game
// is final (or a playoff game has started); before that it's only the projected field. config.js
// playoffFantasy.teams overrides all of this if it's ever needed.
async function loadField() {
  const season = P.season;
  let teams = [];
  try {
    const d = await getJSON(STANDINGS + (season ? '?season=' + season : ''));
    (d.children || []).forEach((c) => {
      ((c.standings && c.standings.entries) || []).forEach((e) => {
        const t = e.team || {};
        const st = (n) => ((e.stats || []).find((x) => x.name === n) || {});
        const seed = Number(st('playoffSeed').value) || 99;
        teams.push({ abbr: t.abbreviation, name: t.shortDisplayName || t.name || t.abbreviation, full: t.displayName || t.name || t.abbreviation,
          logo: (t.logos && t.logos[0] && t.logos[0].href) || logo(t.abbreviation), seed, conf: c.abbreviation || c.name || '' });
      });
    });
  } catch (e) { console.warn('standings', e); }
  const fixed = Array.isArray(CFG.teams) && CFG.teams.length ? CFG.teams.map((x) => String(x).toUpperCase()) : null;
  if (fixed) {
    P.teams = fixed.map((ab) => teams.find((t) => t.abbr === ab) || { abbr: ab, name: ab, full: ab, logo: logo(ab), seed: 0, conf: '' });
    P.fieldSet = true;
  } else {
    P.teams = teams.filter((t) => t.seed <= 7).sort((a, b) => a.conf.localeCompare(b.conf) || a.seed - b.seed);
    let done = P.games.some((g) => g.state !== 'pre');
    if (!done && season) {
      try {
        const d = await getJSON(SITE + '/scoreboard?seasontype=2&week=18&dates=' + season);
        const ev = d.events || [];
        done = ev.length > 0 && ev.every((e) => (e.status && e.status.type && (e.status.type.completed || e.status.type.state === 'post')));
      } catch (e) { console.warn('week 18', e); }
    }
    P.fieldSet = done && P.teams.length >= 12;
  }
  P.fieldErr = !P.teams.length;
}

/* ---------------- playoff games + box scores ---------------- */
function normGame(e, week) {
  const c = (e.competitions || [])[0] || {};
  const st = (e.status && e.status.type) || (c.status && c.status.type) || {};
  const side = (h) => {
    const x = (c.competitors || []).find((y) => y.homeAway === h) || {};
    const t = x.team || {};
    return { abbr: t.abbreviation || '?', score: x.score != null && x.score !== '' ? Number(x.score) : null, winner: x.winner === true };
  };
  const home = side('home'), away = side('away');
  const final = st.completed === true || st.state === 'post';
  let loser = null;
  if (final) {
    if (home.winner) loser = away.abbr; else if (away.winner) loser = home.abbr;
    else if (home.score != null && away.score != null && home.score !== away.score) loser = home.score > away.score ? away.abbr : home.abbr;
  }
  return { id: String(e.id), week, kick: Date.parse(e.date), state: st.state || 'pre', final, detail: st.shortDetail || st.detail || '', home, away, loser };
}
async function loadGames() {
  const all = [];
  for (const [wk] of ROUNDS) {
    try {
      const d = await getJSON(SITE + '/scoreboard?seasontype=3&week=' + wk + '&dates=' + P.season);
      (d.events || []).forEach((e) => {
        const g = normGame(e, wk);
        // Skip the Pro Bowl and anything that isn't two real teams.
        if (g.home.abbr !== '?' && g.away.abbr !== '?' && !/pro bowl/i.test(e.name || '')) all.push(g);
      });
    } catch (e) { console.warn('postseason week ' + wk, e); }
  }
  if (all.length || !P.games.length) P.games = all.sort((a, b) => a.kick - b.kick);
}
// One game's fantasy points per player (ESPN athlete id).
function parseBox(d) {
  const line = {};
  ((d.boxscore && d.boxscore.players) || []).forEach((tm) => {
    (tm.statistics || []).forEach((cat) => {
      const keys = cat.keys || [];
      (cat.athletes || []).forEach((a) => {
        const id = String((a.athlete && a.athlete.id) || '');
        if (!id) return;
        const s = a.stats || [];
        const v = (k) => { const i = keys.indexOf(k); const n = i < 0 ? 0 : parseFloat(s[i]); return isNaN(n) ? 0 : n; };
        const o = line[id] || (line[id] = { py: 0, ptd: 0, int: 0, ry: 0, rtd: 0, rec: 0, wy: 0, wtd: 0, fl: 0, ret: 0 });
        if (cat.name === 'passing') { o.py += v('passingYards'); o.ptd += v('passingTouchdowns'); o.int += v('interceptions'); }
        else if (cat.name === 'rushing') { o.ry += v('rushingYards'); o.rtd += v('rushingTouchdowns'); }
        else if (cat.name === 'receiving') { o.rec += v('receptions'); o.wy += v('receivingYards'); o.wtd += v('receivingTouchdowns'); }
        else if (cat.name === 'fumbles') o.fl += v('fumblesLost');
        else if (cat.name === 'kickReturns') o.ret += v('kickReturnTouchdowns');
        else if (cat.name === 'puntReturns') o.ret += v('puntReturnTouchdowns');
      });
    });
  });
  const pts = {};
  Object.keys(line).forEach((id) => {
    const o = line[id];
    pts[id] = o.py * PTS.passYd + o.ptd * PTS.passTd + o.int * PTS.int + o.ry * PTS.rushYd + o.rtd * PTS.rushTd
      + o.rec * PTS.rec + o.wy * PTS.recYd + o.wtd * PTS.recTd + o.fl * PTS.fumLost + o.ret * PTS.retTd;
    pts[id] = Math.round(pts[id] * 100) / 100;
  });
  return { pts, line };
}
async function loadStats() {
  for (const g of P.games) {
    if (g.state === 'pre') continue;
    const key = 'ape:pff:box:' + g.id;
    const cached = ls.get(key);
    if (cached && g.final) { P.stats[g.id] = Object.assign({ round: g.week }, cached); continue; }
    if (P.stats[g.id] && P.stats[g.id].final && g.final) continue;
    try {
      const b = parseBox(await getJSON(SITE + '/summary?event=' + g.id));
      P.stats[g.id] = Object.assign({ round: g.week, final: g.final }, b);
      if (g.final) ls.set(key, b);
    } catch (e) { console.warn('box ' + g.id, e); }
  }
}
const eliminated = () => new Set(P.games.map((g) => g.loser).filter(Boolean));
const liveTeams = () => { const s = new Set(); P.games.forEach((g) => { if (g.state === 'in') { s.add(g.home.abbr); s.add(g.away.abbr); } }); return s; };
const lockAt = () => {
  if (CFG.lockAt) return Date.parse(CFG.lockAt);
  const wc = P.games.filter((g) => g.week === 1);
  return wc.length ? Math.min(...wc.map((g) => g.kick)) : null;
};
const locked = () => { const l = lockAt(); return (l != null && Date.now() >= l) || P.games.some((g) => g.state !== 'pre'); };
const sbGame = () => P.games.find((g) => g.week === 5);
const allDone = () => { const sb = sbGame(); return !!(sb && sb.final); };

/* ---------------- team rosters (ESPN) ---------------- */
const POS = { QB: 'QB', RB: 'RB', FB: 'RB', WR: 'WR', TE: 'TE' };
async function loadRoster(abbr) {
  if (P.rosters[abbr]) return P.rosters[abbr];
  const key = 'ape:pff:roster:' + abbr;
  const c = (() => { try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) { return null; } })();
  if (c) return (P.rosters[abbr] = c);
  const d = await getJSON(SITE + '/teams/' + abbr.toLowerCase() + '/roster');
  const list = [];
  (d.athletes || []).forEach((grp) => (grp.items || []).forEach((a) => {
    const pos = POS[(a.position && a.position.abbreviation) || ''];
    if (!pos) return;
    const inj = (a.injuries || [])[0];
    list.push({ id: String(a.id), n: a.displayName || a.fullName || '', p: pos, t: abbr, j: a.jersey || '',
      h: (a.headshot && a.headshot.href) || '', inj: inj ? (inj.status || (inj.type && inj.type.description) || 'Injured') : '' });
  }));
  P.rosters[abbr] = list;
  try { sessionStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
  return list;
}
async function loadAllRosters() {
  if (P.rosterLoading || !P.teams) return;
  P.rosterLoading = true; render();
  await Promise.all(P.teams.map((t) => loadRoster(t.abbr).catch((e) => { console.warn('roster ' + t.abbr, e); P.rosters[t.abbr] = P.rosters[t.abbr] || null; })));
  P.rosterLoading = false; render();
}

/* ---------------- Firestore ---------------- */
// pff/<season>_<uid>        a player's own team: { uid, season, roster: [{ s, id, n, p, t }], paid, at }
// pffStatus/<season>_<uid>  Blake's marks: { uid, season, confirmed, removed, fix: roster } (fix always counts)
// pffStatus/meta-<season>   { lockAt } — set automatically when Blake opens the page; the rules then refuse late saves.
let subs = false;
function subscribe() {
  const a = A(); if (subs || !a || !a.fbOn || !a.db() || !P.season) return;
  subs = true;
  const db = a.db();
  db.collection('pff').where('season', '==', P.season).onSnapshot((snap) => {
    P.docs = {}; snap.forEach((d) => { P.docs[d.id] = d.data({ serverTimestamps: 'estimate' }); }); render();
  }, (e) => console.warn('pff', e));
  db.collection('pffStatus').where('season', '==', P.season).onSnapshot((snap) => {
    P.status = {}; P.meta = null;
    snap.forEach((d) => { if (d.id === 'meta-' + P.season) P.meta = d.data(); else P.status[d.id] = d.data(); });
    render();
  }, (e) => console.warn('pffStatus', e));
}
const myUid = () => { const a = A(); return a && a.S.user ? a.S.user.uid : null; };
const isAdmin = () => { const a = A(); return !!(a && a.S.admin); };
const docId = (uid) => P.season + '_' + uid;
function entries() {
  const out = {};
  Object.values(P.docs).forEach((d) => { if (d && d.uid) out[d.uid] = { uid: d.uid, roster: d.roster || [], at: tsMs(d.at), paid: d.paid === true }; });
  Object.values(P.status).forEach((st) => {
    if (!st || !st.uid) return;
    const e = out[st.uid] || (out[st.uid] = { uid: st.uid, roster: [], at: 0, paid: false });
    if (Array.isArray(st.fix) && st.fix.length) { e.roster = st.fix; e.fixed = true; }
    e.confirmed = st.confirmed === true; e.removed = st.removed === true;
  });
  return Object.values(out);
}
const counts = (e) => { const l = lockAt(); return !!e.fixed || l == null || e.at < l; };
function playerPts(id) {
  const by = {}; let tot = 0;
  Object.keys(P.stats).forEach((gid) => {
    const s = P.stats[gid]; const v = s.pts[id];
    if (v != null) { by[s.round] = (by[s.round] || 0) + v; tot += v; }
  });
  return { tot: Math.round(tot * 100) / 100, by };
}
function standings() {
  const out = eliminated();
  const rows = entries().filter((e) => !e.removed && e.roster.length).map((e) => {
    const ok = counts(e);
    let tot = 0, alive = 0;
    const players = e.roster.map((p) => {
      const pp = playerPts(p.id);
      const gone = out.has(p.t);
      if (!gone) alive++;
      if (ok) tot += pp.tot;
      return Object.assign({}, p, pp, { gone });
    });
    return Object.assign({}, e, { tot: Math.round(tot * 100) / 100, alive, players, late: !ok });
  }).sort((a, b) => b.tot - a.tot || b.alive - a.alive || nameOf(a.uid).localeCompare(nameOf(b.uid)));
  rows.forEach((r, i) => { r.rank = i && r.tot === rows[i - 1].tot ? rows[i - 1].rank : i + 1; });
  return rows;
}
// Pot = buy-in × entries. 1st and 2nd get config.payouts (80% / 20%); a tie splits the places it covers.
function payouts(rows) {
  const pot = rows.length * BUY;
  const prize = {};
  let place = 0;
  for (let i = 0; i < rows.length && place < PAYOUTS.length;) {
    const tied = rows.filter((r) => r.rank === rows[i].rank);
    const share = PAYOUTS.slice(place, place + tied.length).reduce((a, b) => a + b, 0) * pot / tied.length;
    tied.forEach((r) => { prize[r.uid] = share; });
    place += tied.length; i += tied.length;
  }
  return { pot, prize };
}

/* ---------------- my team / editing ---------------- */
const rosterMap = (list) => { const m = {}; (list || []).forEach((p) => { if (p && p.s) m[p.s] = p; }); return m; };
function myEntry() { const u = myUid(); return u ? entries().find((e) => e.uid === u) || null : null; }
function current() { // the roster being shown in the builder: Blake's edit, or my draft, or what I saved
  if (P.edit) return P.edit.draft;
  if (P.draft) return P.draft.roster;
  const e = myEntry(); return rosterMap(e && e.roster);
}
function ensureDraft() {
  if (P.edit) return P.edit.draft;
  if (!P.draft) { const e = myEntry(); P.draft = { roster: rosterMap(e && e.roster), paid: null }; }
  return P.draft.roster;
}
const draftKey = () => 'ape:pff:draft:' + P.season;
function keepDraft() { if (!P.edit && P.draft) ls.set(draftKey(), P.draft.roster); }
function loadDraft() { const r = ls.get(draftKey()); if (r && typeof r === 'object' && Object.keys(r).length) P.draft = { roster: r, paid: null }; }
function unsaved() {
  if (!P.draft || !OPEN) return 0;
  const e = myEntry();
  const saved = rosterMap(e && e.roster);
  let n = 0;
  SLOTS.forEach((s) => { const a = saved[s.id], b = P.draft.roster[s.id]; if ((a && a.id) !== (b && b.id)) n++; });
  if (P.draft.paid != null && P.draft.paid !== !!(e && e.paid)) n++;
  return n;
}
// Team -> the slots that already use one of its players (except one slot, e.g. the one being changed).
function usedTeams(roster, except) {
  const m = {};
  SLOTS.forEach((s) => { const p = roster[s.id]; if (p && s.id !== except) (m[p.t] = m[p.t] || []).push(s.id); });
  return m;
}
const teamFull = (used, abbr) => (used[abbr] || []).length >= MAX_PER_TEAM;
const canEditMine = () => OPEN && !!myUid() && !locked() && P.fieldSet && !PREVIEW;
// Filling out a team (not entering it): anyone while entries are closed, before kickoff.
const canFill = () => !locked() && (OPEN ? canEditMine() : true);
function openChooser(slot) {
  if (!P.edit && !PREVIEW && !canFill()) {
    if (!myUid()) return toast('Enter your name and phone number first.');
    if (locked()) return toast('Rosters are locked. They closed at the first Wild Card kickoff.');
    return toast('Rosters open once the playoff field is set after Week 18.');
  }
  P.chooser = { slot, q: '' };
  loadAllRosters();
  render();
  setTimeout(() => { const el = document.getElementById('pffSearch'); if (el && window.innerWidth > 700) el.focus(); }, 30);
}
function choose(slot, pid, team) {
  const list = P.rosters[team] || [];
  const p = list.find((x) => x.id === pid);
  if (!p) return;
  const r = ensureDraft();
  const used = usedTeams(r, slot);
  if (teamFull(used, p.t)) return toast('You already have ' + MAX_PER_TEAM + ' ' + p.t + ' players (' + used[p.t].map(slotLabel).join(', ') + '). Max ' + MAX_PER_TEAM + ' per team.');
  if (SLOTS.some((x) => x.id !== slot && r[x.id] && r[x.id].id === p.id)) return toast(p.n + ' is already on your team.');
  r[slot] = { s: slot, id: p.id, n: p.n, p: p.p, t: p.t, h: p.h || '' };
  P.chooser = null;
  keepDraft();
  render();
}
function clearSlot(slot) { const r = ensureDraft(); delete r[slot]; keepDraft(); render(); }
const slotLabel = (id) => { const s = SLOTS.find((x) => x.id === id); return s ? s.pos + ' ' + s.n : id; };
const toList = (m) => SLOTS.map((s) => m[s.id]).filter(Boolean).map((p) => ({ s: p.s, id: p.id, n: p.n, p: p.p, t: p.t }));
function validate(m) {
  const seen = {};
  for (const s of SLOTS) {
    const p = m[s.id]; if (!p) continue;
    if (!s.ok.includes(p.p)) return slotLabel(s.id) + ' has to be a ' + s.ok.join(', ') + '.';
    if (SLOTS.some((x) => x !== s && m[x.id] && m[x.id].id === p.id)) return p.n + ' is on your team twice.';
    seen[p.t] = (seen[p.t] || 0) + 1;
    if (seen[p.t] > MAX_PER_TEAM) return 'More than ' + MAX_PER_TEAM + ' players from ' + p.t + '. Max ' + MAX_PER_TEAM + ' per team.';
    if (P.teams && !P.teams.some((t) => t.abbr === p.t)) return p.n + '’s team isn’t in the playoffs.';
  }
  return '';
}
async function saveMine() {
  const a = A(); if (!a || !myUid() || P.saving) return;
  if (!canEditMine()) return toast(locked() ? 'Rosters are locked.' : 'Rosters aren’t open yet.');
  const e = myEntry();
  if (e && e.removed) return toast('Blake removed you from Playoff Fantasy. Text him if that’s a mistake.');
  const r = ensureDraft();
  const err = validate(r); if (err) return toast(err);
  const paid = P.draft.paid != null ? P.draft.paid : !!(e && e.paid);
  if (!paid) return toast('Check the “I’ve paid” box before saving.');
  P.saving = true; render();
  try {
    await a.db().collection('pff').doc(docId(myUid())).set({ uid: myUid(), season: P.season, roster: toList(r), paid: true, at: a.FV().serverTimestamp() });
    P.draft = null;
    ls.set(draftKey(), null);
    const n = toList(r).length;
    toast('Saved! ' + n + ' of ' + SLOTS.length + ' players' + (n < SLOTS.length ? ' · fill the rest before Wild Card kickoff' : ''));
  } catch (err2) { console.warn(err2); toast('Couldn’t save. Try again.' + a.why(err2)); }
  P.saving = false; render();
}
async function setStatus(uid, patch) {
  const a = A();
  try {
    await a.db().collection('pffStatus').doc(docId(uid)).set(Object.assign({ uid, season: P.season }, patch), { merge: true });
    return true;
  } catch (e) { console.warn(e); toast('Couldn’t save that. Are you still signed in as commissioner?' + a.why(e)); return false; }
}
function openEdit(uid) {
  const e = entries().find((x) => x.uid === uid);
  P.edit = { uid, draft: rosterMap(e && e.roster) };
  P.view = 'team'; render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function saveEdit() {
  const ed = P.edit; if (!ed) return;
  if (!ed.uid) return toast('Choose a player first.');
  const err = validate(ed.draft); if (err) return toast(err);
  if (await setStatus(ed.uid, { fix: toList(ed.draft), fixedAt: A().FV().serverTimestamp() })) {
    toast('Saved ' + nameOf(ed.uid) + '’s team.');
    P.edit = null; P.view = 'board'; render();
  }
}
async function addPerson(raw) {
  const a = A();
  const name = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return toast('Type their name first.');
  const id = 'c_' + Math.random().toString(36).slice(2, 12);
  try {
    await a.db().collection('players').doc(id).set({ name, updatedAt: a.FV().serverTimestamp() });
    await setStatus(id, { confirmed: false });
    P.edit = { uid: id, draft: {} }; toast(name + ' added. Now pick their team.'); render();
  } catch (e) { console.warn(e); toast('Couldn’t add them.' + a.why(e)); }
}
// When Blake has the page open and the Wild Card schedule is out, store the lock time so the
// database itself refuses saves after kickoff (see firestore.rules).
function syncMeta() {
  const l = lockAt();
  if (!isAdmin() || l == null || PREVIEW) return;
  if (P.meta && tsMs(P.meta.lockAt) === l) return;
  const a = A();
  a.db().collection('pffStatus').doc('meta-' + P.season).set({ season: P.season, lockAt: firebase.firestore.Timestamp.fromMillis(l) })
    .then(() => { P.meta = { lockAt: l }; }).catch((e) => console.warn('pff meta', e));
}

/* ---------------- rendering ---------------- */
function potCard(rows) {
  const { pot } = payouts(rows);
  const n = rows.length;
  return '<div class="card pffpot"><div class="pffpot-main"><img class="potsvg" src="pot.png" alt=""><div><b>' + money(pot) + '</b><span>pot · ' + n + ' entr' + (n === 1 ? 'y' : 'ies') + ' × ' + money(BUY) + '</span></div></div>'
    + '<div class="pffpay">' + PAYOUTS.map((p, i) => '<div><span>' + (i === 0 ? '1st' : i === 1 ? '2nd' : (i + 1) + 'th') + '</span><b>' + money(pot * p) + '</b><small>' + Math.round(p * 100) + '%</small></div>').join('') + '</div></div>';
}
function rulesHtml() {
  const l = lockAt();
  const place = (i) => (i === 0 ? '1st' : i === 1 ? '2nd' : (i + 1) + 'th');
  return '<div class="card pffrules"><h3>Playoff Fantasy · How it works</h3><ol>'
    + '<li><b>Pick ' + SLOTS.length + ' players:</b> ' + lineupText() + '. A FLEX can be a RB, WR or TE.</li>'
    + '<li><b>No more than ' + MAX_PER_TEAM + ' players from any one playoff team.</b></li>'
    + '<li><b>When a player’s team is eliminated, he’s done.</b> He stops scoring, but the points he already scored still count.</li>'
    + '<li><b>PPR scoring:</b> 1 point per catch, 1 per 10 rushing or receiving yards, 1 per 25 passing yards, 6 per rushing or receiving TD, 4 per passing TD, 6 per return TD, −2 per interception or lost fumble.</li>'
    + '<li><b>Highest total after the Super Bowl wins.</b></li>'
    + '<li><b>' + money(BUY) + ' buy-in.</b> ' + PAYOUTS.map((p, i) => Math.round(p * 100) + '% of the pot to ' + place(i)).join(', ') + '. A tie splits the prize money for the places it covers.</li>'
    + '<li><b>Teams lock at the first Wild Card kickoff' + (l ? ' (' + esc(fmtKick(l)) + ')' : '') + '.</b> Nobody can see anyone else’s team until then.</li>'
    + '</ol>' + (OPEN ? '' : '<p class="pffsoon"><b>Entries aren’t open yet.</b> You can fill out your team now. It stays on this phone, and you’ll be able to enter it once entries open.</p>') + '</div>';
}
function teamStrip(roster) {
  if (!P.teams || !P.teams.length) return '';
  const used = usedTeams(roster);
  const out = eliminated();
  const n = Object.keys(used).length;
  return '<div class="pffstrip"><div class="muted">' + n + ' of ' + P.teams.length + ' teams used · max ' + MAX_PER_TEAM + ' per team' + (P.fieldSet ? '' : ' · projected field') + '</div><div class="pffteams">'
    + P.teams.map((t) => { const u = used[t.abbr] || []; return '<span class="pfft' + (u.length ? ' used' : '') + (u.length >= MAX_PER_TEAM ? ' full' : '') + (out.has(t.abbr) ? ' gone' : '') + '" title="' + esc(t.full) + (u.length ? ' · ' + u.map(slotLabel).join(', ') : '') + '"><img src="' + esc(t.logo) + '" alt="" loading="lazy"><b>' + esc(t.abbr) + '</b>'
      + (u.length ? '<small>' + u.length + ' of ' + MAX_PER_TEAM + '</small>' : t.seed && t.seed < 99 ? '<small>' + esc(t.conf) + ' #' + t.seed + '</small>' : '') + '</span>'; }).join('') + '</div></div>';
}
function slotRow(s, p, editable, showPts) {
  const out = eliminated(), live = liveTeams();
  let body;
  if (p) {
    const pp = playerPts(p.id);
    const gone = out.has(p.t);
    const ro = P.rosters[p.t] && P.rosters[p.t].find((x) => x.id === p.id);
    const notIn = P.teams && !P.teams.some((t) => t.abbr === p.t);
    body = headshot({ id: p.id, t: p.t, h: (ro && ro.h) || p.h })
      + '<span class="pffn"><b>' + esc(p.n) + '</b><small><img src="' + esc(logo(p.t)) + '" alt="">' + esc(p.t) + (notIn ? ' · <em>not in the playoffs, swap him</em>' : '') + (ro && ro.inj ? ' · <em>' + esc(ro.inj) + '</em>' : '') + (gone ? ' · out' : live.has(p.t) ? ' · <i class="livedot"></i>playing' : '') + '</small></span>'
      + (showPts ? '<span class="pffpts">' + fmt(pp.tot) + '</span>' : '')
      + (editable ? '<button class="linkbtn pffx" data-pff="clear" data-s="' + s.id + '" aria-label="Remove">✕</button>' : '');
    return '<div class="pffslot filled' + (gone ? ' gone' : '') + '"' + (editable ? ' data-pff="slot" data-s="' + s.id + '"' : '') + '><span class="pffpos">' + s.pos + '</span>' + body + '</div>';
  }
  body = '<span class="pffn pffempty">' + (editable ? 'Choose a ' + (s.pos === 'FLEX' ? 'RB, WR or TE' : s.pos) : 'Empty') + '</span>' + (editable ? '<span class="pffadd">+</span>' : '');
  return '<div class="pffslot' + (editable ? ' open' : '') + '"' + (editable ? ' data-pff="slot" data-s="' + s.id + '"' : '') + '><span class="pffpos">' + s.pos + '</span>' + body + '</div>';
}
function builderHtml() {
  const a = A();
  const u = myUid();
  const ed = P.edit;
  let h = '';
  if (ed) {
    const ids = Object.keys(a.S.players).sort((x, y) => nameOf(x).localeCompare(nameOf(y)));
    h += '<div class="card editor"><h3>✎ Edit a Playoff Fantasy team</h3><p class="muted">Commissioner only. Your changes count no matter when you make them, even after rosters lock.</p>'
      + '<select id="pffEdPlayer"><option value="">Choose a player…</option>' + ids.map((x) => '<option value="' + esc(x) + '"' + (x === ed.uid ? ' selected' : '') + '>' + esc(nameOf(x)) + '</option>').join('')
      + '<option value="__new"' + (ed.uid === '__new' ? ' selected' : '') + '>+ Add a new person…</option></select>';
    if (ed.uid === '__new') {
      return h + '<div class="edfoot" style="margin-top:12px"><input id="pffNewName" maxlength="30" placeholder="Their name" autocomplete="off"><button class="btn" data-pff="add">Add</button><button class="btn ghost" data-pff="edclose">Close</button></div></div>';
    }
    h += '</div>';
    if (!ed.uid) return h + '<div class="edfoot"><button class="btn ghost" data-pff="edclose">Close</button></div>';
  } else if (!u && OPEN) {
    const lnEl = document.getElementById('loginName'), lpEl = document.getElementById('loginPhone');
    h += '<div class="card login"><h3>Build your playoff team</h3><p class="muted">Use the same name and phone number as the weekly pick’em. Your number is never shown on the site.</p>'
      + '<div class="fields"><input id="loginName" maxlength="30" autocomplete="name" placeholder="Your name" value="' + esc(lnEl ? lnEl.value : '') + '">'
      + '<input id="loginPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Phone number" value="' + esc(lpEl ? lpEl.value : '') + '">'
      + '<button class="btn" data-act="login"' + (a.S.busy ? ' disabled' : '') + '>' + (a.S.busy ? 'One sec…' : 'Start') + '</button></div></div>';
  }
  const lk = locked();
  const mine = myEntry();
  if (!ed && PREVIEW) h += '<div class="notice">Preview with the <b>projected</b> playoff field. Nothing you pick here is saved.</div>';
  else if (!ed && !OPEN && !P.fieldSet && P.teams) h += '<div class="notice">These are the <b>projected</b> playoff teams. The field is final after Week 18. If one of your teams doesn’t make it, swap that player.</div>';
  else if (!ed && !P.fieldSet && P.teams) h += '<div class="notice">Rosters open once the playoff field is set after Week 18. Until then you can look around with the projected field: <a href="?pff=preview">try the preview</a>.</div>';
  if (!ed && mine && mine.removed) h += '<div class="notice">Blake removed you from Playoff Fantasy. Text him if that’s a mistake.</div>';
  const editable = !!ed || PREVIEW || canFill();
  const r = current();
  const filled = SLOTS.filter((s) => r[s.id]).length;
  h += teamStrip(r);
  h += '<div class="card pffteam"><div class="pffhead"><b>' + (ed ? esc(nameOf(ed.uid)) + '’s team' : 'My team') + '</b><span class="muted">' + filled + ' of ' + SLOTS.length + ' players'
    + (lk && !ed ? ' · locked' : '') + '</span></div><div class="bar"><i style="width:' + Math.round(filled / SLOTS.length * 100) + '%"></i></div>';
  if (mine && !ed && mine.late && lk) h += '<div class="locknote">This team was saved after Wild Card kickoff, so it doesn’t count.</div>';
  GROUPS.forEach((pos) => {
    const ss = SLOTS.filter((s) => s.pos === pos);
    if (!ss.length) return;
    h += '<div class="pffgrp"><div class="pffgl">' + pos + (ss.length > 1 ? ' × ' + ss.length : '') + '</div>' + ss.map((s) => slotRow(s, r[s.id], editable, lk || !!ed)).join('') + '</div>';
  });
  if (lk && !ed) {
    const st = standings().find((x) => x.uid === u);
    if (st) h += '<div class="pfftotal"><span>Total</span><b>' + fmt(st.tot) + '</b><span class="muted">' + st.alive + ' still alive · rank ' + st.rank + '</span></div>';
  }
  h += '</div>';
  if (ed) {
    h += '<div class="card savecard"><button class="btn save" data-pff="edsave">Save ' + esc(nameOf(ed.uid)) + '’s team</button><button class="btn ghost" data-pff="edclose">Close</button></div>';
  } else if (!OPEN && !PREVIEW && !lk) {
    // Entries closed: the Enter button is there but inactive.
    h += '<div class="card savecard"><button class="btn save" disabled>Enter my team</button>'
      + '<div class="savestate">Entries aren’t open yet. ' + (filled ? 'Your team is kept on this phone.' : 'Fill out your team above.') + '</div></div>';
  } else if (u && !PREVIEW && canEditMine()) {
    const paid = P.draft && P.draft.paid != null ? P.draft.paid : !!(mine && mine.paid);
    const venmo = String(CFG.venmo || (window.PICKEM_CONFIG || {}).venmo || '').replace(/^@/, '');
    h += '<label class="card paidcard' + (paid ? ' on' : '') + '"><input type="checkbox" id="pffPaid"' + (paid ? ' checked' : '') + '>'
      + '<span><b>I’ve paid my ' + money(BUY) + ' Playoff Fantasy buy-in</b><span class="muted">' + (venmo ? 'Venmo <a href="https://venmo.com/u/' + esc(encodeURIComponent(venmo)) + '" target="_blank" rel="noopener">@' + esc(venmo) + '</a>. ' : '') + 'Required to save your team.</span></span></label>';
    const n = unsaved();
    h += '<div class="card savecard"><button class="btn save" data-pff="save"' + (P.saving ? ' disabled' : '') + '>' + (P.saving ? 'Saving…' : 'Save my team') + '</button>'
      + '<div class="savestate' + (n ? ' dirty' : '') + '">' + (n ? n + ' unsaved change' + (n > 1 ? 's' : '') : mine ? 'Everything’s saved ✓' : 'Not saved yet') + '</div></div>';
  }
  return h;
}
function chooserHtml() {
  const c = P.chooser; if (!c) return '';
  const s = SLOTS.find((x) => x.id === c.slot);
  const r = current();
  const used = usedTeams(r, c.slot);
  const q = c.q.trim().toLowerCase();
  let h = '<div class="modal pffmodal" data-pff="close-bg"><div class="modal-card pffchoose"><div class="pffch"><h2>Choose a ' + (s.pos === 'FLEX' ? 'FLEX <small>RB, WR or TE</small>' : s.pos) + '</h2><button class="linkbtn" data-pff="close">Close</button></div>'
    + '<input id="pffSearch" placeholder="Search players or teams" autocomplete="off" value="' + esc(c.q) + '"><div class="pfflist">';
  if (P.rosterLoading && !Object.keys(P.rosters).length) h += '<div class="empty">Loading playoff rosters…</div>';
  (P.teams || []).forEach((t) => {
    const list = (P.rosters[t.abbr] || []).filter((p) => s.ok.includes(p.p) && (!q || p.n.toLowerCase().includes(q) || t.abbr.toLowerCase() === q || t.full.toLowerCase().includes(q)));
    if (!list.length && (q || P.rosters[t.abbr] !== null)) return;
    const taken = teamFull(used, t.abbr);
    const u = used[t.abbr] || [];
    h += '<div class="pffct' + (taken ? ' taken' : '') + '"><div class="pffcth"><img src="' + esc(t.logo) + '" alt=""><b>' + esc(t.full) + '</b>' + (taken ? '<small>Max ' + MAX_PER_TEAM + ' used: ' + esc(u.map(slotLabel).join(', ')) + '</small>' : u.length ? '<small class="ok">1 of ' + MAX_PER_TEAM + ' used</small>' : '') + '</div>';
    if (P.rosters[t.abbr] === null) h += '<div class="muted pffpl">Couldn’t load this team’s roster.</div>';
    list.forEach((p) => {
      const cur = r[c.slot] && r[c.slot].id === p.id;
      const dup = SLOTS.find((x) => x.id !== c.slot && r[x.id] && r[x.id].id === p.id);
      h += '<button class="pffpl' + (cur ? ' on' : '') + '" data-pff="pick" data-id="' + esc(p.id) + '" data-t="' + esc(t.abbr) + '"' + (taken || dup ? ' disabled' : '') + '>'
        + headshot(p) + '<span><b>' + esc(p.n) + '</b><small>#' + esc(p.j) + ' · ' + esc(p.p) + (dup ? ' · already your ' + esc(slotLabel(dup.id)) : '') + (p.inj ? ' · <em>' + esc(p.inj) + '</em>' : '') + '</small></span></button>';
    });
    h += '</div>';
  });
  return h + '</div></div></div>';
}
function boardHtml() {
  const rows = standings();
  const lk = locked();
  const u = myUid();
  const { prize } = payouts(rows);
  const done = allDone();
  let h = potCard(rows);
  if (isAdmin()) h += '<div class="edopen"><button class="btn sm" data-pff="edit" data-u="">✎ Edit someone’s team</button></div>';
  h += '<div class="card"><h3>Standings' + (done ? ' · Final' : P.games.some((g) => g.state === 'in') ? ' · Live' : '') + '</h3>';
  if (!rows.length) h += '<div class="empty">No teams in yet.</div>';
  else {
    h += '<div class="tablewrap"><table class="sheet pffsheet"><thead><tr><th class="rank">#</th><th class="name">Player</th><th class="tot">Pts</th><th class="tot">Alive</th><th class="tot">Paid</th>' + (isAdmin() ? '<th>Commissioner</th>' : '') + '</tr></thead><tbody>';
    rows.forEach((r) => {
      const me = r.uid === u;
      const see = lk || me || isAdmin();
      const open = P.open[r.uid] != null ? P.open[r.uid] : me;
      const paid = r.confirmed ? '<td class="tot paid ok" title="Blake confirmed">✓</td>' : '<td class="tot paid' + (r.paid ? '' : ' no') + '">' + (r.paid ? 'said' : r.fixed ? '–' : '✗') + '</td>';
      h += '<tr class="pffrow' + (me ? ' mine' : '') + (done && r.rank === 1 ? ' won' : '') + '" data-pff="toggle" data-u="' + esc(r.uid) + '"><td class="rank">' + (done && r.rank === 1 ? '🏆' : r.rank) + '</td>'
        + '<td class="name">' + (see ? '<span class="caret">' + (open ? '▾' : '▸') + '</span>' : '') + esc(nameOf(r.uid)) + (r.fixed ? ' <i class="fx">✎</i>' : '') + (r.roster.length < SLOTS.length ? ' <small class="muted">(' + r.roster.length + '/' + SLOTS.length + ')</small>' : '') +(prize[r.uid] ? ' <span class="pffprize" title="' + (done ? 'Won' : 'Pays if it ends now') + '">' + money(prize[r.uid]) + '</span>' : '') + '</td>'
        + '<td class="tot w">' + (r.late ? 'late' : fmt(r.tot)) + '</td><td class="tot">' + r.alive + '</td>' + paid
        + (isAdmin() ? '<td class="adm"><button class="btn sm' + (r.confirmed ? '' : ' ghost') + '" data-pff="confirm" data-u="' + esc(r.uid) + '" data-on="' + (r.confirmed ? '0' : '1') + '">' + (r.confirmed ? 'Paid ✓' : 'Mark paid') + '</button> '
          + '<button class="btn sm ghost" data-pff="edit" data-u="' + esc(r.uid) + '">Edit team</button> <button class="btn sm ghost" data-pff="remove" data-u="' + esc(r.uid) + '" data-on="1">Remove</button></td>' : '')
        + '</tr>';
      if (open && see) {
        h += '<tr class="pffdetail"><td colspan="' + (5 + (isAdmin() ? 1 : 0)) + '"><div class="pffchips">';
        SLOTS.forEach((s) => {
          const p = r.players.find((x) => x.s === s.id);
          if (!p) { h += '<span class="pffchip pffnone"><i>' + (s.pos === 'FLEX' ? 'FLX' : s.pos) + '</i>–</span>'; return; }
          const rounds = ROUNDS.filter(([w]) => p.by[w] != null).map(([w, ab]) => ab + ' ' + fmt(p.by[w])).join(' · ');
          h += '<span class="pffchip' + (p.gone ? ' gone' : '') + '" title="' + esc(p.t + (rounds ? ' · ' + rounds : ' · no points yet')) + '"><i>' + (s.pos === 'FLEX' ? 'FLX' : s.pos) + '</i>' + headshot(p, 'pffchs') + '<span class="cn">' + esc(p.n) + '</span><b>' + fmt(p.tot) + '</b></span>';
        });
        h += '</div></td></tr>';
      } else if (open && !see) {
        h += '<tr class="pffdetail"><td colspan="9" class="muted">🔒 Hidden until Wild Card kickoff</td></tr>';
      }
    });
    h += '</tbody></table></div><div class="legend"><span>Tap a name to see the team</span><span><b class="pffprize">$</b> ' + (done ? 'prize won' : 'what they’d win if it ended now') + '</span><span>Alive = players whose team is still in</span><span><i class="gonei"></i>Eliminated (points still count)</span><span>🔒 hidden until Wild Card kickoff</span></div>';
  }
  const removed = entries().filter((e) => e.removed);
  if (isAdmin() && removed.length) h += '<div class="removed"><b>Removed:</b> ' + removed.map((e) => esc(nameOf(e.uid)) + ' <button class="btn sm ghost" data-pff="remove" data-u="' + esc(e.uid) + '" data-on="0">Restore</button>').join(' · ') + '</div>';
  h += '</div>';
  h += gamesHtml();
  return h;
}
function gamesHtml() {
  if (!P.games.length) return '';
  let h = '<div class="card"><h3>Playoff games</h3><div class="scores">';
  P.games.forEach((g) => {
    const rd = (ROUNDS.find(([w]) => w === g.week) || [])[2] || '';
    const ln = (t, other) => '<div class="ln' + (g.final && g.loser === t.abbr ? ' lost' : '') + '"><span><img src="' + esc(logo(t.abbr)) + '" alt="">' + esc(t.abbr) + '</span><b>' + (g.state !== 'pre' && t.score != null ? t.score : '') + '</b></div>';
    h += '<div class="mini">' + ln(g.away) + ln(g.home) + '<div class="st' + (g.state === 'in' ? ' live' : '') + '"><span>' + esc(rd) + '</span><span>' + esc(g.state === 'pre' ? fmtKick(g.kick) : g.detail) + '</span></div></div>';
  });
  return h + '</div></div>';
}
function render() {
  const a = A();
  const el = document.getElementById('tab-pff');
  if (!el || !a || a.S.tab !== 'pff') return;
  if (!P.started) { start(); }
  if (!P.teams) { el.innerHTML = '<div class="empty">Loading the playoff field…</div>'; return; }
  if (P.fieldErr) { el.innerHTML = '<div class="empty">Couldn’t load the playoff field from ESPN. It will try again shortly.</div>'; return; }
  const focus = document.activeElement && document.activeElement.id;
  const caret = focus === 'pffSearch' ? document.activeElement.selectionStart : null;
  const scroll = (() => { const l = el.querySelector('.pfflist'); return l ? l.scrollTop : 0; })();
  let h = (P.edit ? '' : rulesHtml()) + '<div class="subtabs"><button data-pff="view" data-v="team" class="' + (P.view === 'team' ? 'on' : '') + '">' + (P.edit ? 'Edit team' : 'My team') + '</button>'
    + '<button data-pff="view" data-v="board" class="' + (P.view === 'board' ? 'on' : '') + '">Standings</button></div>';
  if (P.view === 'board') h += boardHtml();
  else h += builderHtml();
  h += chooserHtml();
  el.innerHTML = h;
  const l = el.querySelector('.pfflist'); if (l && scroll) l.scrollTop = scroll;
  if (focus && document.getElementById(focus) && /^(pffSearch|pffNewName|loginName|loginPhone)$/.test(focus)) {
    const f = document.getElementById(focus); f.focus();
    if (caret != null) try { f.setSelectionRange(caret, caret); } catch (e) {}
  }
  document.body.classList.toggle('pff-modal', !!P.chooser);
  syncMeta();
}

/* ---------------- events ---------------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pff]'); if (!b) return;
  const act = b.dataset.pff;
  if (act === 'close-bg') { if (e.target === b) { P.chooser = null; render(); } return; }
  if (act === 'view') { P.view = b.dataset.v; if (b.dataset.v !== 'team') P.chooser = null; render(); }
  else if (act === 'slot') { if (!e.target.closest('[data-pff="clear"]')) openChooser(b.dataset.s); }
  else if (act === 'clear') { e.stopPropagation(); clearSlot(b.dataset.s); }
  else if (act === 'pick') choose(P.chooser.slot, b.dataset.id, b.dataset.t);
  else if (act === 'close') { P.chooser = null; render(); }
  else if (act === 'save') saveMine();
  else if (act === 'toggle') { if (e.target.closest('button')) return; const u = b.dataset.u; const me = u === myUid(); P.open[u] = !(P.open[u] != null ? P.open[u] : me); render(); }
  else if (act === 'confirm') setStatus(b.dataset.u, { confirmed: b.dataset.on === '1' });
  else if (act === 'remove') { const on = b.dataset.on === '1'; if (!on || confirm('Remove ' + nameOf(b.dataset.u) + ' from Playoff Fantasy? Their team stops counting until you restore them.')) setStatus(b.dataset.u, { removed: on }); }
  else if (act === 'edit') openEdit(b.dataset.u);
  else if (act === 'edclose') { P.edit = null; P.chooser = null; render(); }
  else if (act === 'edsave') saveEdit();
  else if (act === 'add') addPerson(document.getElementById('pffNewName') && document.getElementById('pffNewName').value);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'pffSearch' && P.chooser) { P.chooser.q = e.target.value; render(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'pffPaid') { ensureDraft(); const m = myEntry(); P.draft.paid = e.target.checked === !!(m && m.paid) ? null : e.target.checked; render(); }
  else if (e.target.id === 'pffEdPlayer') {
    const v = e.target.value;
    if (v === '__new' || !v) { P.edit = { uid: v, draft: {} }; render(); } else openEdit(v);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && P.chooser) { P.chooser = null; render(); }
});
window.addEventListener('beforeunload', (e) => { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------------- loading + refresh ---------------- */
let timer;
async function refresh() {
  clearTimeout(timer);
  const a = A();
  if (!document.hidden && a && a.S.tab === 'pff') {
    await loadGames();
    await loadStats();
    P.loaded = Date.now();
    render();
  }
  const live = P.games.some((g) => g.state === 'in' || (g.state === 'pre' && g.kick - Date.now() < 15 * 6e4 && g.kick > Date.now() - 4 * 36e5));
  timer = setTimeout(refresh, live ? 60 * 1000 : 5 * 60 * 1000);
}
async function start() {
  P.started = true;
  const a = A();
  const wait = async () => { for (let i = 0; i < 100 && !(a.S.season); i++) await new Promise((r) => setTimeout(r, 100)); };
  await wait();
  // The postseason belongs to the season it follows (January 2027 games are the 2026 season).
  P.season = Number(CFG.season) || a.S.season || (new Date().getMonth() < 6 ? new Date().getFullYear() - 1 : new Date().getFullYear());
  subscribe();
  loadDraft();
  await loadGames();
  await loadField();
  if (PREVIEW && P.teams && P.teams.length) P.fieldSet = true;
  P.previewField = !P.fieldSet;
  render();
  await loadStats();
  render();
  if (P.fieldSet || !OPEN) loadAllRosters();
  timer = setTimeout(refresh, 60 * 1000);
  // Check the field again every 10 minutes until it's set.
  if (!P.fieldSet) {
    const again = setInterval(async () => { await loadField(); if (P.fieldSet) { clearInterval(again); loadAllRosters(); } render(); }, 10 * 60 * 1000);
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && P.started) refresh(); });

window.PFF = { render, _P: P, _parseBox: parseBox, _standings: standings };
})();
