import os, json, re, sys
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plainnames.py')).read())
from docx import Document
from docx.shared import Pt, Inches
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_BREAK, WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'bowls.json'))
out = sys.argv[2] if len(sys.argv) > 2 else 'pick_sheet.docx'
def bowl(h):
    h = re.sub(r'\s+Presented by.*$', '', h).strip()
    m = re.match(r'^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)', h)
    return None if m and m.group(1) != 'First Round' else ('Playoff First Round' if m else h)
games = []
for e in sorted(d['events'], key=lambda e: (e['date'], e['id'])):
    c = e['competitions'][0]; b = bowl(((c.get('notes') or [{}])[0]).get('headline', ''))
    if b is None: continue
    t = {x['homeAway']: x['team']['location'] + (' (' + x['records'][0]['summary'] + ')' if x.get('records') else '') for x in c['competitors']}
    games.append((plain(b), t['away'], t['home']))
doc = Document()
st = doc.styles['Normal']; st.font.name = 'Arial'; st.font.size = Pt(12)
st.element.rPr.rFonts.set(qn('w:eastAsia'), 'Arial')
pf = st.paragraph_format; pf.space_before = Pt(0); pf.space_after = Pt(0); pf.line_spacing = 1.15
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
for side in ('left_margin', 'right_margin'): setattr(sec, side, Inches(0.75))
sec.top_margin = sec.bottom_margin = Inches(0.6)
# two columns on every page
s2 = sec
cols = s2._sectPr.xpath('./w:cols')
c = cols[0] if cols else OxmlElement('w:cols')
c.set(qn('w:num'), '2'); c.set(qn('w:space'), str(int(0.4 * 1440)))
if not cols: s2._sectPr.append(c)
per = (len(games) + 3) // 4   # games per column (10)
# Center each column's games: one shared left edge per column, set so the widest line is centered.
from PIL import ImageFont
_R = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', 120)
_B = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 120)
wpt = lambda txt, f: f.getlength(txt) / 10  # width in points at 12pt
COLW = (8.5 - 1.5 - 0.4) / 2 * 72
indent = {}
for col in range((len(games) + per - 1) // per):
    blk = games[col * per:(col + 1) * per]
    # one straight left edge per column, placed so the bowl names sit centered in the column,
    # pulled left only as far as needed for the longest team line to fit
    bowls = max(wpt(b, _B) for b, a, h in blk)
    longest = max(max(wpt(b, _B), wpt(a, _R), wpt(h, _R)) for b, a, h in blk)
    indent[col] = max(0, min((COLW - bowls) / 2, COLW - longest - 4))
for i, (b, a, h) in enumerate(games):
    ind = Pt(indent[i // per])
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = ind
    if i and i % per == 0:
        p.add_run().add_break(WD_BREAK.COLUMN)
    p.add_run(b).bold = True
    p.paragraph_format.keep_with_next = True; p.paragraph_format.space_after = Pt(5)
    for team, last in ((a, False), (h, True)):
        q = doc.add_paragraph(team); q.paragraph_format.left_indent = ind
        if not last: q.paragraph_format.keep_with_next = True; q.paragraph_format.space_after = Pt(5)
        else: q.paragraph_format.space_after = Pt(14)

doc.save(out)
print(len(games), per)
