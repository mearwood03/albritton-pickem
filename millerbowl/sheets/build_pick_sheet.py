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
    t = {x['homeAway']: x['team']['location'] for x in c['competitors']}
    games.append((plain(b), t['away'], t['home']))
doc = Document()
st = doc.styles['Normal']; st.font.name = 'Arial'; st.font.size = Pt(12)
st.element.rPr.rFonts.set(qn('w:eastAsia'), 'Arial')
pf = st.paragraph_format; pf.space_before = Pt(0); pf.space_after = Pt(0); pf.line_spacing = 1.15
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
for side in ('left_margin', 'right_margin'): setattr(sec, side, Inches(0.75))
sec.top_margin = sec.bottom_margin = Inches(0.6)
t = doc.add_paragraph(); r = t.add_run("Miller Bowl Pick 'Em 2026-27"); r.bold = True; r.font.size = Pt(14)
t.alignment = WD_ALIGN_PARAGRAPH.CENTER; t.paragraph_format.space_after = Pt(10)
# two-column section, continuous
s2 = doc.add_section(WD_SECTION.CONTINUOUS)
cols = s2._sectPr.xpath('./w:cols')
c = cols[0] if cols else OxmlElement('w:cols')
c.set(qn('w:num'), '2'); c.set(qn('w:space'), str(int(0.4 * 1440)))
if not cols: s2._sectPr.append(c)
per = (len(games) + 3) // 4   # games per column (10)
for i, (b, a, h) in enumerate(games):
    p = doc.add_paragraph(); p.add_run(b).bold = True
    p.paragraph_format.keep_with_next = True
    for team, last in ((a, False), (h, True)):
        q = doc.add_paragraph('☐  ' + team); q.paragraph_format.left_indent = Inches(0.15)
        if not last: q.paragraph_format.keep_with_next = True
        else: q.paragraph_format.space_after = Pt(13)
    n = i + 1
    if n < len(games) and n % per == 0:
        brk = doc.add_paragraph().add_run()
        brk.add_break(WD_BREAK.COLUMN)
        brk._parent.paragraph_format.space_after = Pt(0)
doc.save(out)
print(len(games), per)
