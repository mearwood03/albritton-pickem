// Miller Bowl Pick 'Em settings. Change anything here any time.
window.PICKEM_CONFIG = {
  // Firebase web app settings (safe to publish; firestore.rules protects the data).
  // Until these are filled in, the site shows the bowl schedule but picks are switched off.
  firebase: {
    apiKey: "PASTE_API_KEY",
    authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
    projectId: "PASTE_PROJECT_ID",
    storageBucket: "PASTE_PROJECT_ID.firebasestorage.app",
    messagingSenderId: "PASTE_SENDER_ID",
    appId: "PASTE_APP_ID"
  },
  // The college season the bowls belong to (2026 = bowls played Dec 2026 – Jan 2027).
  season: 2026,
  // Venmo tag for the Pay button (no @). Leave "" to hide the button.
  venmo: "",
  // Shown next to the Venmo button. Leave "" to hide.
  entryFee: "",
  // Pot at the top: this many dollars per entry. 0 hides it.
  potPerEntry: 0,
  // Bowls to leave out of the pool (any part of the name). The Celebration Bowl is an FCS game.
  hideBowls: ["Celebration Bowl"],
  // Commissioner login (marks who paid, edits picks, removes people). Must match firestore.rules.
  commissioner: "PASTE_COMMISSIONER_EMAIL"
};
