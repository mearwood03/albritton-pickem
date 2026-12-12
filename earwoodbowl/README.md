# Earwood Bowl Pick 'Em (2026–27)

Bowl pick'em in red, white and blue, in the same digital style as Albritton's Pick Em's:
pick every bowl from Tuesday, December 15 through the National Championship, and fill in a
whole College Football Playoff bracket **before the first kickoff**.

This folder is its own website (its own Vercel project with Root Directory `earwoodbowl`).

## How it plays
- **My Picks**
  - **Your Playoff Bracket:** four columns (First Round, Quarterfinals, Semifinals,
    National Championship). Pick the first-round games; each quarterfinal then shows the
    top seed against *your* first-round winner, the semifinals show *your* quarterfinal
    winners, and the title game shows *your* semifinal winners. Change an early pick and any
    later pick that no longer fits is cleared so you pick it again.
  - Tiebreaker: total points in the National Championship.
  - **Bowl Games:** every other bowl, by day.
  - One **Save my picks** button. Come back with the same phone number to change picks.
- **Everything locks at the first kickoff** (the Salute to Veterans Bowl, Tue Dec 15). No
  picks or changes after that; you don't fill the bracket in as you go.
- **Standings:** points, right/wrong, **Max** (most points still possible: picks on teams
  already knocked out of the playoff don't count), each player's champion pick and
  tiebreaker. **Everyone's picks** grid below, hidden until the lock.
- **Scoring:** 1 point per correct pick, bowls and playoff games alike. A bracket pick counts
  if that team wins that game. To weight later rounds, change `points` in `config.js`
  (for example `quarterfinal: 2, semifinal: 4, championship: 8`).
- Scores, logos, records and rankings come from ESPN automatically.

## The bracket (config.js)
`bracket` lists ESPN game ids, top to bottom as shown:
- Peach Bowl: #1 Georgia vs Indiana/BYU winner
- Rose Bowl: #4 Wake Forest vs Boise State/Texas winner
- Fiesta Bowl: #2 Utah vs Texas Tech/Miami winner
- Cotton Bowl: #3 Notre Dame vs Iowa/Tennessee winner
- Orange Bowl semifinal: Peach winner vs Rose winner
- Sugar Bowl semifinal: Fiesta winner vs Cotton winner
- National Championship: Orange winner vs Sugar winner

Next season, update `season`, `firstDay` and the game ids in `bracket`.

## Setup
### Firebase (stores players and picks)
Use a new Firebase project so this pool's data stays separate.
1. console.firebase.google.com → **Create a project**.
2. **Add app → Web**, copy the `firebaseConfig` values into `config.js`.
3. **Authentication → Sign-in method → Email/Password → Enable**.
4. **Firestore Database → Create database** (production mode).
5. **Firestore → Rules**: paste `firestore.rules`, put the commissioner's email where it says
   `PASTE_COMMISSIONER_EMAIL`, **Publish**.

### config.js
- `commissioner`: same email as in `firestore.rules`.
- `venmo`, `entryFee`, `potPerEntry`: optional Pay button, fee text and pot total.

### Vercel
1. vercel.com → **Add New… → Project** → import this repository again.
2. **Root Directory: `earwoodbowl`**, Framework Preset **Other** → **Deploy**.
3. **Settings → Domains** to add your domain.

## Commissioner
Tap **Commissioner** at the bottom and log in with the commissioner email (first time:
**Create the account**, click the emailed link, then sign in). On Standings: **Edit picks**
(counts even after the lock, shown with ✎), **Remove**, and **+ Add a new person…** for
someone without a phone login.

## Files
`index.html`, `style.css`, `app.js` (the site), `config.js` (settings), `firestore.rules`,
`logo.svg` / `logo.png`.
