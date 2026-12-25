# Albritton's Pick Em's

Weekly NFL pick'em: pick the winner of every game, and guess the total points of
Monday Night Football as the tiebreaker. In Broncos colors, with a Venmo button
for **@Blakealbritton6** ($21 entry).

- **My Picks** — opens on the current week (Week 1 starts on `week1Start` in
  `config.js` and each week turns over on Tuesday). Type your name and phone number
  (no Google sign-in), check "I've paid my $21", tap a team in every game, then enter
  the tiebreaker right under the Monday Night Football game, and tap **Save my picks**
  — one button saves everything. Everything locks at Thursday kickoff. Come back from any
  phone with the same number to change picks. Phone numbers are never shown on the site.
- **Leaderboard** — a spreadsheet of every player, auto-sorted by rank, with a column
  per game: green cell = right, red = wrong, light green/red = winning/losing live.
  Other people's picks stay hidden until Thursday kickoff, then everyone's show. Shows W/L, paid status
  and the tiebreaker; a Season view shows each player's record week by week.
  Rows shaded light red are mathematically eliminated: even if every remaining game
  goes their way, someone else still finishes ahead.

Scores, logos, records and team names come from ESPN's public NFL feed and refresh
automatically: every 30 seconds while games are on, every 5 minutes otherwise.

## Rules the site uses
- Most correct picks wins the week.
- Tie on picks → closest to the actual total points of the week's last game
  (Monday Night Football; the later one if there are two) wins.
- A tied NFL game, or a postponed one, counts for nobody.
- **Starting Week 7, all picks lock at the week's first kickoff (Thursday night).**
  (Weeks 1–6 used the old rule: each game locked at its own kickoff — `perGameLockThrough`
  in `config.js`.) After that nobody
  can change picks or the tiebreaker, and everyone's full picks show on the Leaderboard
  (before then, other people's picks are hidden). Every pick is stamped with Google's
  server clock, and anything saved after Thursday kickoff shows as "late" and doesn't count.
- Players must check "I've paid" before they can pick.

## Playoff Fantasy (Playoffs tab)
A separate game for the NFL playoffs, in `playoffs.js`, using the same name + phone login and the
same commissioner.

- **Roster:** 2 QB, 3 RB, 4 WR, 1 TE and 2 FLEX (each a RB, WR or TE) — 12 players, with **at most 2
  from any one NFL team** (`maxPerTeam` in `config.js`). Fullbacks count as RBs.
- **Elimination:** when a player's team loses, he stops scoring. Points he already scored still count.
- **Scoring (PPR):** 1 per catch, 0.1 per rushing/receiving yard, 0.04 per passing yard, 6 per
  rushing/receiving TD, 4 per passing TD, −2 per interception or lost fumble, 6 per kick/punt return TD.
  Stats come from ESPN box scores. Two-point conversions aren't in ESPN's box score, so they don't count.
- **Winner:** highest total after the Super Bowl. $50 buy-in, 80% of the pot to 1st, 20% to 2nd;
  a tie splits the places it covers. All of this is in `config.js` → `playoffFantasy`.
- **Timing:** the playoff field (seeds 1–7 per conference from ESPN standings) is set once every Week 18
  game is final. Before that the tab shows the projected field, and `?pff=preview` lets anyone try the
  team builder with it (nothing saves). Rosters lock at the first Wild Card kickoff; other people's teams
  stay hidden until then. A team saved after kickoff shows as "late" and doesn't count.
- **Entries closed for now:** with `entriesOpen: false` in `config.js`, anyone can fill out a team
  (no login) and it stays on their own phone, but the **Enter my team** button is inactive. Set it to
  `true` to open entries; teams people already filled out carry over.
- **Commissioner:** under **Standings**, Blake gets Mark paid, Edit team (counts any time, marked ✎),
  Remove/Restore, and **Edit someone's team → + Add a new person**. When Blake opens the tab after the
  Wild Card schedule is out, the site stores the kickoff time so the database refuses late saves.
- **Firestore:** `pff/<season>_<uid>` (a player's team) and `pffStatus/<season>_<uid>` (Blake's marks).
  **Publish `firestore.rules` again** after this update, or nobody can save a playoff team.

## Commissioner (Blake)
Tap **Commissioner** at the bottom of the site and log in with
blakealbritton6@gmail.com.
- **First time:** type a password and tap **First time? Create the account**. Firebase
  emails a link to that address. Click it, come back and **Sign in**.
- On the **Leaderboard** tab each player gets **Mark paid** (shows a green ✓ in the
  Paid column) and **Remove** (their picks stop counting that week and they can't
  pick). Removed players are listed under the table with a **Restore** button.
- **Edit picks:** tap **✎ Edit someone's picks** (or **Edit picks** on a player's row),
  choose the player, tap the teams to change, set the tiebreaker if needed, and tap
  **Save**. Blake's changes count no matter when he makes them, even after the week
  locks, and show a ✎ on the leaderboard. He can also enter picks for someone who
  never submitted any (e.g. they texted them in).
- **Enter a week's results:** if a week has no scores on the site (e.g. Weeks 6–7, played
  before the site saved results), the Leaderboard shows Blake **Enter Week N results**: tap
  each game's winner, mark the MNF game and type its score, then **Save**. Since Week 8 the
  site saves final scores automatically as games finish.
- **Add a new person:** in the Edit picks player list choose **+ Add a new person…**,
  type their name, tap **Add to the pool**, then enter their picks. They have no login;
  if they later sign in with their phone they'll show up as a separate entry, so Blake
  can remove one.
- "said" in the Paid column means the player checked the box but Blake hasn't
  confirmed it yet.
- Logging in as commissioner logs that phone out of its player picks. Tap **Sign out**
  and enter your name + phone again to pick.

## Setup (Firebase + Vercel)

### Firebase
1. **Turn on logins:** Firebase console → **Security → Authentication → Sign-in method**
   → **Email/Password** → switch **Enable** on (leave "Email link" off) → **Save**.
   (Players never see email or passwords — the site uses their phone number behind the
   scenes. Google sign-in isn't used and can stay off.)
2. **Database:** **Databases & Storage → Firestore Database → Create database** (production
   mode, US location).
3. **Rules:** Firestore → **Rules** tab → replace everything with `firestore.rules` →
   **Publish**. Publish again any time this file changes.
4. The Firebase keys are already in `config.js`.

### Vercel
1. https://vercel.com → **Add New… → Project** → **Import** `albritton-pickem`.
2. **Framework Preset:** `Other`. **Root Directory:** `./`. Leave build settings empty →
   **Deploy**.
3. Every push to `main` redeploys within about a minute.
4. Optional: add your `.vercel.app` address in Firebase under **Authentication →
   Settings → Authorized domains** (needed only if you ever turn Google sign-in on).

### If something goes wrong
- **"Logins aren't switched on yet":** Email/Password isn't enabled (Firebase step 1).
- **Picks won't save:** the rules aren't published (Firebase step 3), or Blake removed
  that player for the week.
- **Commissioner buttons don't show:** Blake hasn't clicked the verification email yet.
- **Someone changed phones/numbers:** they just enter the new number — it starts a fresh
  entry. Blake can remove the old one.

## Changing things
- Venmo tag or entry fee text: `config.js`.
- Fixing a player's name or deleting a test player: Firebase console → Firestore →
  `players` (names), `picks` (one doc per player per week), `status` (Blake's paid /
  removed marks).

## Files
- `index.html`, `style.css`, `app.js` — the site
- `config.js` — Firebase keys, Venmo tag, entry fee, commissioner email
- `history.js` — Weeks 1–5 from the spreadsheet (wins per entry, weekly winners, and which
  spreadsheet name is which site player); shown on the Season tab
- `playoffs.js` — the Playoff Fantasy tab
- `firestore.rules` — who can change what (each player only their own picks; only Blake marks paid / removes)
