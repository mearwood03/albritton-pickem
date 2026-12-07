import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plainnames.py')).read())
import json, re, html, sys
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'bowls.json'))
def bowl(h):
    h = re.sub(r'\s+Presented by.*$', '', h).strip()
    m = re.match(r'^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)', h)
    return (None if m and m.group(1) != 'First Round' else ('Playoff First Round' if m else h))
rows = []
for e in sorted(d['events'], key=lambda e: (e['date'], e['id'])):
    c = e['competitions'][0]; b = bowl(((c.get('notes') or [{}])[0]).get('headline', ''))
    if b is None: continue
    t = {x['homeAway']: x['team']['location'] for x in c['competitors']}
    rows.append((plain(b), t['away'], t['home']))
E = html.escape
td = lambda s, w, extra='': f'<td width="{w}" style="width:{w}px;border:1px solid #000;padding:3px 5px;font-family:Arial;font-size:12pt;color:#000{extra}">{s}</td>'
H = ['<html><head><meta charset="utf-8"></head><body style="font-family:Arial;font-size:12pt;color:#000">',
     '<p style="font-family:Arial;font-size:12pt;font-weight:bold;margin:0">Miller Bowl Pick \'Em 2026-27</p>',
     '<p style="font-family:Arial;font-size:12pt;margin:0">Name: ______________________________</p>',
     '<p style="font-family:Arial;font-size:12pt;margin:0 0 6pt 0">Check the team you think will win. Every game is worth 1 point.</p>',
     '<table width="624" style="border-collapse:collapse;width:624px">',
     '<tr>' + td('<b>#</b>', 28) + td('<b>Bowl</b>', 264) + td('<b>Team</b>', 166) + td('<b>Team</b>', 166) + '</tr>']
for i, (b, a, h) in enumerate(rows, 1):
    H.append('<tr>' + td(str(i), 28) + td(E(b), 264) + td('&#9744; ' + E(a), 166) + td('&#9744; ' + E(h), 166) + '</tr>')
H.append('</table></body></html>')
open(sys.argv[2] if len(sys.argv) > 2 else 'pick_sheet.html', 'w').write('\n'.join(H))
print(len(rows))
