import os, json, re, sys, datetime as dt
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plainnames.py')).read())
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'bowls.json'))
ET = dt.timezone(dt.timedelta(hours=-5))
def full(h):
    h = re.sub(r'\s+Presented by.*$', '', h).strip()
    m = re.match(r'^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)', h)
    return ('skip' if m and m.group(1) != 'First Round' else ('Playoff First Round' if m else h))
games, allg = [], []
for e in sorted(d['events'], key=lambda e: (e['date'], e['id'])):
    c = e['competitions'][0]; b = full(((c.get('notes') or [{}])[0]).get('headline', ''))
    allg.append(b)
    if b == 'skip': continue
    t = {x['homeAway']: x for x in c['competitors']}
    k = dt.datetime.fromisoformat(e['date'].replace('Z', '+00:00')).astimezone(ET)
    rec = lambda x: x['team']['location'] + (' (' + x['records'][0]['summary'] + ')' if x.get('records') else '')
    games.append(dict(bowl=plain(b), day=k.strftime('%A, %B ') + str(k.day), a=t['away']['team']['location'], h=t['home']['team']['location'],
                      help=rec(t['away']) + ' vs ' + rec(t['home']), pickcol=len(allg) - 1))
first = min(e['date'] for e in d['events'])
PEOPLE = ["Micah", "Violet", "Gretchen", "Josh", "Harrison", "Brad", "Elizabeth", "Grandma Miller", "Grandpa Miller"]
SHEET = '1P1f7gjhfXxIczQMnd0uEVlii0-KhBi3OXyB2-yGOu-0'
js = f"""// Miller Bowl Pick 'Em: builds the Google Form and connects it to the Record Book.
// Run makeForm once (pick it in the menu above and press Run). Sign in as the account that owns the Record Book.
var RECORD_BOOK_ID = '{SHEET}';
var PEOPLE = {json.dumps(PEOPLE)};
var GAMES = [\n{',\n'.join('  ' + json.dumps([g['bowl'], g['day'], g['help'], g['a'], g['h'], g['pickcol']]) for g in games)}\n];
var CLOSE_AT = new Date('{first.replace('Z', ':00Z') if first.count(':') == 1 else first}');  // first kickoff

function makeForm() {{
  var form = FormApp.create("Miller Bowl Pick 'Em 2026-27");
  form.setDescription('Pick the winner of every bowl game. Every game is worth 1 point. ' +
    'Picks close when the first game kicks off. If you change your mind, fill out the form again; your newest answers count.');
  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Thanks! Your picks are in. Good luck!');
  form.addListItem().setTitle('Your name').setChoiceValues(PEOPLE).setRequired(true);
  GAMES.forEach(function (g) {{
    form.addMultipleChoiceItem()
      .setTitle(g[0])
      .setHelpText(g[1] + '  ·  ' + g[2])
      .setChoiceValues([g[3], g[4]])
      .setRequired(true);
  }});
  // Answers go into a new tab of the Record Book.
  var ss = SpreadsheetApp.openById(RECORD_BOOK_ID);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, RECORD_BOOK_ID);
  SpreadsheetApp.flush();
  Utilities.sleep(3000);
  var resp = null;
  ss.getSheets().forEach(function (s) {{
    var u = s.getFormUrl && s.getFormUrl();
    if (u && u.indexOf(form.getId()) >= 0) resp = s;
  }});
  if (!resp) throw new Error('Could not find the responses tab. Open the Record Book and run linkPicks.');
  resp.setName('Form Answers');
  linkPicks();
  // Stop taking answers at the first kickoff.
  ScriptApp.newTrigger('closeForm').timeBased().at(CLOSE_AT).create();
  PropertiesService.getScriptProperties().setProperty('FORM_ID', form.getId());
  Logger.log('Send this link to everyone: ' + form.shortenFormUrl(form.getPublishedUrl()));
  Logger.log('Edit the form here: ' + form.getEditUrl());
}}

// Fills the Picks tab with each person's newest form answers. Typing in a Picks cell replaces its formula,
// so paper pick sheets can still be entered by hand.
function linkPicks() {{
  var ss = SpreadsheetApp.openById(RECORD_BOOK_ID);
  var picks = ss.getSheetByName('Picks');
  var ans = "'Form Answers'!";
  GAMES.forEach(function (g, k) {{
    var src = columnLetter(3 + k);           // form answers: A time, B name, then games
    var col = 3 + g[5];                      // Picks: A name, B correct, then games
    var f = [];
    for (var r = 2; r <= PEOPLE.length + 1; r++) {{
      f.push(['=IFERROR(INDEX(FILTER(' + ans + src + ':' + src + ',' + ans + '$B:$B=$A' + r + '),COUNTIF(' + ans + '$B:$B,$A' + r + ')),"")']);
    }}
    picks.getRange(2, col, PEOPLE.length, 1).setFormulas(f);
  }});
}}

function closeForm() {{
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (id) FormApp.openById(id).setAcceptingResponses(false)
    .setCustomClosedFormMessage('Picks are closed. The first bowl game has started.');
}}

function columnLetter(n) {{
  var s = '';
  while (n > 0) {{ var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }}
  return s;
}}
"""
open(sys.argv[2] if len(sys.argv) > 2 else 'make_form.gs', 'w').write(js)
print(len(games), first)
