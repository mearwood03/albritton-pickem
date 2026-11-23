# Miller Bowl Pick 'Em (millerbowlpickem.com)

College football bowl pick'em: pick the winner of every bowl game and College Football
Playoff game, and guess the total points of the National Championship as the tiebreaker.
Baby blue, navy and white, with big letters, big team logos and big buttons so it's easy to
read and tap.

This folder is its own website, separate from Albritton's Pick Em's. It works the same way
(name + phone number login, one Save button, commissioner tools), but for one bowl season
instead of NFL weeks.

- **My Picks** — every bowl, grouped by day, with each school's logo, ranking and record.
  Type your name and phone number, check "I've paid", tap a team in each game, enter the
  tiebreaker under the National Championship, and tap **Save my picks**. The Save button
  floats at the bottom of the screen whenever there are unsaved changes.
- **Standings** — a large, simple list: rank, name, number right, number wrong. Below it,
  **Everyone's picks** is a grid with one column per bowl (green = right, red = wrong).
  Other people's picks for a game stay hidden until that game kicks off.
- **How to Play** — the steps and rules in plain words.

Games, teams, logos, records, rankings, TV channels and scores come from ESPN's public
college football feed (postseason, FBS) and update automatically: every 30 seconds while
games are on, every 5 minutes otherwise. Right now ESPN lists all the bowls with teams
"TBD". The site shows the full schedule, and each game opens for picks as soon as ESPN
fills in its teams.

## Rules the site uses
- Each correct pick = 1 point. Most points wins.
- **Each game locks at its own kickoff.** Bowl season runs mid-December to late January, so
  later playoff games (quarterfinals, semifinals, championship) open for picks once their
  teams are known, and players come back to pick them.
- Tie on points → closest guess to the National Championship's total points wins.
- A canceled game counts for nobody.
- Players must check "I've paid" before they can save picks.
- The Celebration Bowl (an FCS game) is left out. Change `hideBowls` in `config.js` to
  include it or to leave out other bowls.

## Setup

### 1. Firebase (stores players and picks) — about 10 minutes
Use a **new** Firebase project so this pool's data stays separate from Albritton's.
1. https://console.firebase.google.com → **Create a project** (for example
   `millerbowl-pickem`). Google Analytics isn't needed.
2. **Add app → Web** (`</>`), give it a nickname, skip hosting. Copy the `firebaseConfig`
   values into the `firebase` section of `config.js`.
3. **Security → Authentication → Get started → Sign-in method → Email/Password →
   Enable → Save.** (Players never see an email or password; the site uses their phone
   number behind the scenes.)
4. **Databases & Storage → Firestore Database → Create database** (production mode, US).
5. **Firestore → Rules** → paste all of `firestore.rules` → **Publish**.

### 2. Settings in `config.js`
- `commissioner`: the commissioner's email (lowercase). **Put the same email in
  `firestore.rules`** where it says `PASTE_COMMISSIONER_EMAIL`, then publish the rules again.
- `venmo`: Venmo tag for the Pay button (no @). `""` hides the button.
- `entryFee`: e.g. `"$20 entry"`. `potPerEntry`: e.g. `20` to show the pot total; `0` hides it.
- `season`: `2026` for the 2026–27 bowls. Change it to `2027` next year.

### 3. Vercel (hosting)
1. https://vercel.com → **Add New… → Project** → **Import** the `albritton-pickem` repo
   again (a second project).
2. **Project name:** `millerbowl-pickem`. **Framework Preset:** `Other`.
   **Root Directory:** `millerbowl` ← important. Leave build settings empty → **Deploy**.
3. **Settings → Domains → Add** `millerbowlpickem.com` (and `www.millerbowlpickem.com`), then
   follow Vercel's DNS instructions at the place you bought the domain.
4. Every push to `main` redeploys both sites.

## Commissioner
Tap **Commissioner** at the bottom of the site and log in with the `commissioner` email.
- **First time:** type a password and tap **First time? Create the account**. Firebase emails
  a link to that address. Click it, come back and **Sign in**.
- On **Standings** each player gets **Mark paid**, **Edit picks** and **Remove**.
- **✎ Edit someone's picks** → choose a player → tap teams → **Save**. Commissioner changes
  count no matter when they're made, even after kickoff, and show a ✎ in the grid.
- **+ Add a new person…** in that list adds someone with no phone login (e.g. they called
  their picks in).
- Logging in as commissioner logs that phone out of its player picks.

## If something goes wrong
- **"Picks aren't switched on yet":** the Firebase values in `config.js` are still `PASTE_…`.
- **"Logins aren't switched on yet":** Email/Password isn't enabled (Firebase step 3).
- **Picks won't save:** the rules aren't published (Firebase step 5), or the player was removed.
- **Commissioner buttons don't show:** the verification email link hasn't been clicked, or the
  email in `firestore.rules` doesn't match `config.js`.

## Files
- `index.html`, `style.css`, `app.js` — the site
- `config.js` — Firebase keys, season, Venmo, entry fee, commissioner email
- `firestore.rules` — who can change what
- `logo.svg` / `logo.png` — the logo (PNG is the phone home-screen icon)
