// Earwood Bowl Pick 'Em settings. Change anything here any time.
window.PICKEM_CONFIG = {
  // Firebase web app settings (safe to publish; firestore.rules protects the data).
  // Until these are filled in, the site shows the games but picks are switched off.
  firebase: {
    apiKey: "PASTE_API_KEY",
    authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
    projectId: "PASTE_PROJECT_ID",
    storageBucket: "PASTE_PROJECT_ID.firebasestorage.app",
    messagingSenderId: "PASTE_SENDER_ID",
    appId: "PASTE_APP_ID"
  },
  // The college season (2026 = bowls played Dec 2026 – Jan 2027).
  season: 2026,
  // Only bowls on or after this day are in the pool (Eastern time).
  firstDay: "2026-12-15",
  // Points for a correct pick in each kind of game.
  points: { bowl: 1, firstRound: 1, quarterfinal: 1, semifinal: 1, championship: 1 },
  // The 2026-27 playoff bracket, by ESPN game id. Order here is the order shown on the bracket.
  bracket: {
    // [quarterfinal, first-round game whose winner plays that quarterfinal's top seed], top to bottom
    quarterfinals: [
      ["401874342", "401874295"], // Peach Bowl: #1 Georgia vs Indiana/BYU winner
      ["401874321", "401874297"], // Rose Bowl: #4 Wake Forest vs Boise State/Texas winner
      ["401874299", "401874298"], // Fiesta Bowl: #2 Utah vs Texas Tech/Miami winner
      ["401874320", "401874296"]  // Cotton Bowl: #3 Notre Dame vs Iowa/Tennessee winner
    ],
    // [semifinal, [quarterfinal, quarterfinal]]
    semifinals: [
      ["401874300", ["401874342", "401874321"]], // Orange Bowl: Peach winner vs Rose winner
      ["401874301", ["401874299", "401874320"]]  // Sugar Bowl: Fiesta winner vs Cotton winner
    ],
    championship: ["401874322", ["401874300", "401874301"]]
  },
  // Venmo tag for a Pay button (no @). Leave "" to hide.
  venmo: "",
  // Shown next to the Venmo button. Leave "" to hide.
  entryFee: "",
  // Pot at the top: dollars per entry. 0 hides it.
  potPerEntry: 0,
  // Bowls to leave out (any part of the name).
  hideBowls: [],
  // Commissioner login (edits picks, removes people). Must match firestore.rules.
  commissioner: "PASTE_COMMISSIONER_EMAIL"
};
