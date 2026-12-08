// Miller Bowl Pick 'Em: builds the Google Form and connects it to the Record Book.
// Run makeForm once (pick it in the menu above and press Run). Sign in as the account that owns the Record Book.
var RECORD_BOOK_ID = '1P1f7gjhfXxIczQMnd0uEVlii0-KhBi3OXyB2-yGOu-0';
var PEOPLE = ["Micah", "Violet", "Gretchen", "Josh", "Harrison", "Brad", "Elizabeth", "Grandma Miller", "Grandpa Miller"];
var GAMES = [
  ["Salute to Veterans Bowl", "Tuesday, December 15", "Kennesaw State (6-6) vs Tulsa (7-5)", "Kennesaw State", "Tulsa", 0],
  ["Frisco Football Classic", "Tuesday, December 15", "Buffalo (9-4) vs North Texas (8-5)", "Buffalo", "North Texas", 1],
  ["San Juan Bowl", "Wednesday, December 16", "South Alabama (7-5) vs Fresno State (6-6)", "South Alabama", "Fresno State", 2],
  ["Boca Raton Bowl", "Friday, December 18", "UConn (7-5) vs Florida Atlantic (8-4)", "UConn", "Florida Atlantic", 3],
  ["Gasparilla Bowl", "Friday, December 18", "Cincinnati (6-6) vs Alabama (9-3)", "Cincinnati", "Alabama", 4],
  ["Playoff First Round", "Friday, December 18", "Indiana (11-2) vs BYU (10-2)", "Indiana", "BYU", 5],
  ["Playoff First Round", "Saturday, December 19", "Iowa (10-2) vs Tennessee (10-2)", "Iowa", "Tennessee", 6],
  ["Playoff First Round", "Saturday, December 19", "Boise State (11-2) vs Texas (10-3)", "Boise State", "Texas", 7],
  ["Playoff First Round", "Saturday, December 19", "Texas Tech (11-2) vs Miami (11-2)", "Texas Tech", "Miami", 8],
  ["Myrtle Beach Bowl", "Monday, December 21", "App State (7-5) vs Middle Tennessee (7-5)", "App State", "Middle Tennessee", 9],
  ["Idaho Potato Bowl", "Monday, December 21", "Western Michigan (8-4) vs Texas State (7-5)", "Western Michigan", "Texas State", 10],
  ["Puerto Rico Bowl", "Tuesday, December 22", "Delaware (6-6) vs Miami (OH) (8-4)", "Delaware", "Miami (OH)", 11],
  ["Cure Bowl", "Tuesday, December 22", "Toledo (11-2) vs Georgia Southern (9-4)", "Toledo", "Georgia Southern", 12],
  ["Independence Bowl", "Tuesday, December 22", "Arizona State (6-6) vs Washington (8-4)", "Arizona State", "Washington", 13],
  ["New Orleans Bowl", "Wednesday, December 23", "Louisiana (9-3) vs Jacksonville State (10-3)", "Louisiana", "Jacksonville State", 14],
  ["Armed Forces Bowl", "Wednesday, December 23", "UTSA (11-2) vs Air Force (9-3)", "UTSA", "Air Force", 15],
  ["Poinsettia Bowl", "Wednesday, December 23", "Stanford (7-5) vs Oregon State (7-5)", "Stanford", "Oregon State", 16],
  ["Frisco Bowl", "Wednesday, December 23", "Liberty (11-2) vs New Mexico (11-2)", "Liberty", "New Mexico", 17],
  ["New Mexico Bowl", "Thursday, December 24", "Wyoming (7-5) vs Tulane (6-6)", "Wyoming", "Tulane", 18],
  ["Hawaii Bowl", "Thursday, December 24", "San Diego State (6-7) vs UNLV (8-4)", "San Diego State", "UNLV", 19],
  ["Pinstripe Bowl", "Saturday, December 26", "Virginia (7-5) vs Northwestern (7-5)", "Virginia", "Northwestern", 20],
  ["Fenway Bowl", "Saturday, December 26", "James Madison (9-3) vs Pittsburgh (6-6)", "James Madison", "Pittsburgh", 21],
  ["Charlotte Bowl", "Saturday, December 26", "Illinois (6-6) vs North Carolina (6-6)", "Illinois", "North Carolina", 22],
  ["Mobile Bowl", "Saturday, December 26", "Marshall (7-5) vs Central Michigan (6-6)", "Marshall", "Central Michigan", 23],
  ["Cactus Bowl", "Saturday, December 26", "Minnesota (6-6) vs UCF (6-6)", "Minnesota", "UCF", 24],
  ["Military Bowl", "Monday, December 28", "Army (6-5) vs Virginia Tech (6-6)", "Army", "Virginia Tech", 25],
  ["Holiday Bowl", "Monday, December 28", "Duke (7-5) vs Arizona (9-3)", "Duke", "Arizona", 26],
  ["Birmingham Bowl", "Tuesday, December 29", "East Carolina (7-5) vs South Carolina (6-6)", "East Carolina", "South Carolina", 27],
  ["Orlando Bowl", "Tuesday, December 29", "Oklahoma State (8-4) vs Clemson (8-4)", "Oklahoma State", "Clemson", 28],
  ["Alamo Bowl", "Tuesday, December 29", "Houston (9-3) vs Oregon (8-4)", "Houston", "Oregon", 29],
  ["Gator Bowl", "Wednesday, December 30", "Louisville (8-4) vs Auburn (8-4)", "Louisville", "Auburn", 30],
  ["Music City Bowl", "Wednesday, December 30", "Penn State (7-5) vs Kentucky (8-4)", "Penn State", "Kentucky", 31],
  ["Tampa Bowl", "Thursday, December 31", "Florida (8-4) vs Nebraska (7-5)", "Florida", "Nebraska", 33],
  ["Sun Bowl", "Thursday, December 31", "SMU (7-5) vs UCLA (10-3)", "SMU", "UCLA", 34],
  ["Las Vegas Bowl", "Thursday, December 31", "USC (9-3) vs Ole Miss (8-4)", "USC", "Ole Miss", 35],
  ["Texas Bowl", "Thursday, December 31", "Baylor (6-6) vs Missouri (7-5)", "Baylor", "Missouri", 36],
  ["Citrus Bowl", "Saturday, January 2", "Oklahoma (8-4) vs Wisconsin (8-4)", "Oklahoma", "Wisconsin", 40],
  ["First Responder Bowl", "Saturday, January 2", "Memphis (8-4) vs Louisiana Tech (9-4)", "Memphis", "Louisiana Tech", 41],
  ["Arizona Bowl", "Saturday, January 2", "Ohio (8-4) vs North Dakota State (10-3)", "Ohio", "North Dakota State", 42],
  ["Liberty Bowl", "Saturday, January 2", "Iowa State (6-6) vs LSU (7-5)", "Iowa State", "LSU", 43]
];
var CLOSE_AT = new Date('2026-12-15T22:30:00Z');  // first kickoff

function makeForm() {
  var form = FormApp.create("Miller Bowl Pick 'Em 2026-27");
  form.setDescription('Pick the winner of every bowl game. Every game is worth 1 point. ' +
    'Picks close when the first game kicks off. If you change your mind, fill out the form again; your newest answers count.');
  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Thanks! Your picks are in. Good luck!');
  form.addListItem().setTitle('Your name').setChoiceValues(PEOPLE).setRequired(true);
  GAMES.forEach(function (g) {
    form.addMultipleChoiceItem()
      .setTitle(g[0])
      .setHelpText(g[1] + '  ·  ' + g[2])
      .setChoiceValues([g[3], g[4]])
      .setRequired(true);
  });
  // Answers go into a new tab of the Record Book.
  var ss = SpreadsheetApp.openById(RECORD_BOOK_ID);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, RECORD_BOOK_ID);
  SpreadsheetApp.flush();
  Utilities.sleep(3000);
  var resp = null;
  ss.getSheets().forEach(function (s) {
    var u = s.getFormUrl && s.getFormUrl();
    if (u && u.indexOf(form.getId()) >= 0) resp = s;
  });
  if (!resp) throw new Error('Could not find the responses tab. Open the Record Book and run linkPicks.');
  resp.setName('Form Answers');
  linkPicks();
  // Stop taking answers at the first kickoff.
  ScriptApp.newTrigger('closeForm').timeBased().at(CLOSE_AT).create();
  PropertiesService.getScriptProperties().setProperty('FORM_ID', form.getId());
  Logger.log('Send this link to everyone: ' + form.shortenFormUrl(form.getPublishedUrl()));
  Logger.log('Edit the form here: ' + form.getEditUrl());
}

// Fills the Picks tab with each person's newest form answers. Typing in a Picks cell replaces its formula,
// so paper pick sheets can still be entered by hand.
function linkPicks() {
  var ss = SpreadsheetApp.openById(RECORD_BOOK_ID);
  var picks = ss.getSheetByName('Picks');
  var ans = "'Form Answers'!";
  GAMES.forEach(function (g, k) {
    var src = columnLetter(3 + k);           // form answers: A time, B name, then games
    var col = 3 + g[5];                      // Picks: A name, B correct, then games
    var f = [];
    for (var r = 2; r <= PEOPLE.length + 1; r++) {
      f.push(['=IFERROR(INDEX(FILTER(' + ans + src + ':' + src + ',' + ans + '$B:$B=$A' + r + '),COUNTIF(' + ans + '$B:$B,$A' + r + ')),"")']);
    }
    picks.getRange(2, col, PEOPLE.length, 1).setFormulas(f);
  });
}

function closeForm() {
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (id) FormApp.openById(id).setAcceptingResponses(false)
    .setCustomClosedFormMessage('Picks are closed. The first bowl game has started.');
}

function columnLetter(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
