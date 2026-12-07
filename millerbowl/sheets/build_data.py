import json, re, sys, datetime as dt
d = json.load(open(sys.argv[1]))
out = sys.argv[2]
ET = dt.timezone(dt.timedelta(hours=-5))
def bowl(h):
    h = re.sub(r'\s+Presented by.*$', '', h).strip()
    m = re.match(r'^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)(?: Game)?(?: at the (.*))?$', h)
    if m:
        if 'National' in m.group(1): return 'College Football Playoff National Championship'
        if m.group(2): return f"{m.group(2)} (Playoff {m.group(1)})"
        return f"College Football Playoff, {m.group(1)}"
    return h
games = []
for e in sorted(d['events'], key=lambda e: (e['date'], e['id'])):
    c = e['competitions'][0]
    def team(x):
        tm = x['team']; tbd = int(tm.get('id', '-1')) < 0
        rk = (x.get('curatedRank') or {}).get('current', 99)
        return dict(tbd=tbd, id=tm.get('id'), name=tm.get('location', 'TBD') if not tbd else 'TBD',
                    rank=rk if rk <= 25 else None, rec=(x.get('records') or [{}])[0].get('summary', ''))
    cs = c['competitors']
    aw = team([x for x in cs if x['homeAway'] == 'away'][0]); hm = team([x for x in cs if x['homeAway'] == 'home'][0])
    k = dt.datetime.fromisoformat(e['date'].replace('Z', '+00:00')).astimezone(ET)
    v = c.get('venue', {}); a = v.get('address', {})
    tv = '/'.join((c.get('broadcasts') or [{}])[0].get('names', []))
    when = k.strftime('%a, %b ') + str(k.day) + ' · ' + k.strftime('%I:%M %p').lstrip('0') + ' ET' + (' · ' + tv if tv else '') + ' · ' + ', '.join(x for x in [a.get('city'), a.get('state')] if x)
    games.append(dict(id=e['id'], bowl=bowl(((c.get('notes') or [{}])[0]).get('headline', e['name'])), when=when, away=aw, home=hm))
# Quarterfinal opponents from the first-round pairings (12-team bracket: 1v8/9, 2v7/10, 3v6/11, 4v5/12)
fr = [g for g in games if 'First Round' in g['bowl']]
def seedpair(top):
    want = {1: (8, 9), 2: (7, 10), 3: (6, 11), 4: (5, 12)}[top]
    for g in fr:
        if {g['away']['rank'], g['home']['rank']} == set(want): return g
for g in games:
    if 'Quarterfinal' in g['bowl']:
        known = g['home'] if not g['home']['tbd'] else g['away']
        p = seedpair(known['rank'])
        tb = g['away'] if g['away']['tbd'] else g['home']
        tb['name'] = f"Winner of {p['away']['name']} / {p['home']['name']}" if p else 'TBD'
for i, g in enumerate(games): g['n'] = i + 1
N = len(games)
logo = lambda t: '' if t['tbd'] else f'=IMAGE("https://a.espncdn.com/i/teamlogos/ncaa/500/{t["id"]}.png",1)'
disp = lambda t: (f"#{t['rank']} " if t['rank'] else '') + t['name']
RB0 = 8  # first game row on Record Book
# Bowl Games tab: 5 rows per game, starting row 3
rows = [["Miller Bowl Pick 'Em: 2026-27 Bowl Games", None, None, None], ["Every game is worth 1 point. Times are Eastern.", None, None, None]]
for g in games:
    r = len(rows) + 1
    rb = RB0 + g['n'] - 1
    rows.append([f"{g['n']}. {g['bowl']}", None, None, None])
    rows.append([g['when'], None, None, None])
    for t in (g['away'], g['home']):
        rr = len(rows) + 1
        rows.append([logo(t), disp(t), t['rec'], '' if t['tbd'] else f"=IF('Record Book'!$D${rb}=\"{t['name']}\",\"WINNER\",\"\")"])
    rows.append([None, None, None, None])
PEOPLE = ["Micah", "Violet", "Gretchen", "Josh", "Harrison", "Brad", "Elizabeth", "Grandma Miller", "Grandpa Miller"]
cols = [chr(ord('E') + i) for i in range(len(PEOPLE))]  # E..M
last = RB0 + N - 1
rb = [["Miller Bowl Record Book"] + [None] * 12,
      [None] * 13,
      [None, None, None, "Points"] + [f"=SUMPRODUCT(($D${RB0}:$D${last}<>\"\")*({c}{RB0}:{c}{last}=$D${RB0}:$D${last}))" for c in cols],
      [None, None, None, "Wrong"] + [f"=SUMPRODUCT(($D${RB0}:$D${last}<>\"\")*({c}{RB0}:{c}{last}<>\"\")*({c}{RB0}:{c}{last}<>$D${RB0}:$D${last}))" for c in cols],
      [None, None, None, "Place"] + [f"=RANK({c}3,$E$3:$M$3)" for c in cols],
      [None, None, None, f"=\"Games decided: \"&COUNTA(D{RB0}:D{last})&\" of {N}\""] + [None] * 9,
      ["#", "Bowl", "Game", "Winner"] + PEOPLE]
for g in games:
    rb.append([g['n'], g['bowl'], f"{g['away']['name']} vs {g['home']['name']}", None] + [None] * 9)
st = [["Standings", None, None, None], [None] * 4, ["Place", "Name", "Points", "Wrong"],
      ["=RANK(C4,$C$4:$C$12)", "=SORT(TRANSPOSE({'Record Book'!E7:M7;'Record Book'!E3:M3;'Record Book'!E4:M4}),2,FALSE,1,TRUE)", None, None]] + \
     [[f"=RANK(C{r},$C$4:$C$12)", None, None, None] for r in range(5, 13)]
# validations: rows where both teams known
val = []
for g in games:
    if not g['away']['tbd'] and not g['home']['tbd'] and 'Winner of' not in g['away']['name'] + g['home']['name']:
        val.append((RB0 + g['n'] - 2, [g['away']['name'], g['home']['name']]))  # 0-based row index
json.dump(dict(games=rows, rb=rb, st=st, val=val, N=N, last=last), open(out, 'w'))
print(N, len(rows), len(rb), len(val))
for g in games:
    if g['away']['tbd'] or g['home']['tbd'] or 'Winner' in g['away']['name']: print(g['n'], g['bowl'], g['away']['name'], '|', g['home']['name'])
