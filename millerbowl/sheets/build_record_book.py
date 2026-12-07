import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plainnames.py')).read())
import json, re, sys, datetime as dt
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter as L
d = json.load(open(sys.argv[1])); out = sys.argv[2]
def bowl(h):
    h = re.sub(r'\s+Presented by.*$', '', h).strip()
    m = re.match(r'^College Football Playoff (First Round|Quarterfinal|Semifinal|National Championship)(?: Game)?(?: at the (.*))?$', h)
    if m:
        if 'National' in m.group(1): return 'National Championship'
        if m.group(2): return f"{m.group(2)} (Quarterfinal)" if m.group(1) == 'Quarterfinal' else f"{m.group(2)} (Semifinal)"
        return 'Playoff First Round'
    return h
G = []
for e in sorted(d['events'], key=lambda e: (e['date'], e['id'])):
    c = e['competitions'][0]
    t = {x['homeAway']: (None if int(x['team']['id']) < 0 else x['team']['location']) for x in c['competitors']}
    k = dt.datetime.fromisoformat(e['date'].replace('Z', '+00:00')).astimezone(dt.timezone(dt.timedelta(hours=-5)))
    G.append(dict(bowl=plain(bowl(((c.get('notes') or [{}])[0]).get('headline', ''))), a=t['away'], h=t['home'], day=k.strftime('%a, %b ') + str(k.day)))
N = len(G)
PEOPLE = ["Micah", "Violet", "Gretchen", "Josh", "Harrison", "Brad", "Elizabeth", "Grandma Miller", "Grandpa Miller"]
P = len(PEOPLE)
NAVY, BABY, LIGHT, WHITE, YEL = '1E4D2B', 'D5EBD8', 'EEF7EF', 'FFFFFF', 'FFF8D6'
fill = lambda c: PatternFill('solid', start_color=c, end_color=c)
F = lambda size=12, bold=False, color='1A1A1A': Font(name='Arial', size=size, bold=bold, color=color)
thin = Side(style='thin', color='B7CDB9'); box = Border(left=thin, right=thin, top=thin, bottom=thin)
wb = Workbook()
rb = wb.active; rb.title = 'Record Book'
pk = wb.create_sheet('Picks')
# --- Picks tab (input): A name, B correct, C.. games; helper key/order at the end
pc = lambda g: L(3 + g)          # game g (0-based) column on Picks
rc = lambda g: L(3 + g)          # game g column on Record Book
lastP, lastR = pc(N - 1), rc(N - 1)
KEY, ORD = L(3 + N + 1), L(3 + N + 2)
pk['A1'] = 'Name'; pk['B1'] = 'Correct'
for g, x in enumerate(G):
    pk[f'{pc(g)}1'] = x['bowl']
for i, name in enumerate(PEOPLE):
    r = 2 + i
    pk[f'A{r}'] = name
    pk[f'B{r}'] = f"=SUMPRODUCT(('Record Book'!$C$5:${lastR}$5<>\"\")*(C{r}:{lastP}{r}='Record Book'!$C$5:${lastR}$5))"
    pk[f'{KEY}{r}'] = f"=B{r}*100-ROW()"
    pk[f'{ORD}{r}'] = f"=MATCH(LARGE(${KEY}$2:${KEY}${P+1},{i+1}),${KEY}$2:${KEY}${P+1},0)"
pk[f'{KEY}1'] = 'Sort key'; pk[f'{ORD}1'] = 'Sort order'
for c in pk[1]:
    c.font = F(11, True, WHITE); c.fill = fill(NAVY); c.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center'); c.border = box
pk.row_dimensions[1].height = 48
for r in range(2, P + 2):
    pk.row_dimensions[r].height = 24
    for col in range(1, 3 + N):
        c = pk.cell(r, col); c.border = box; c.font = F(12, col <= 2); c.alignment = Alignment(vertical='center', horizontal='left' if col == 1 else 'center')
    for col in (KEY, ORD): pk[f'{col}{r}'].font = F(9, False, '8A97A8')
pk.column_dimensions['A'].width = 18; pk.column_dimensions['B'].width = 9
for g in range(N): pk.column_dimensions[pc(g)].width = 17
pk.freeze_panes = 'C2'
pk[f'A{P+3}'] = 'Type each person\'s picks here (or paste them from the Google Form). The Record Book tab sorts itself.'
pk[f'A{P+3}'].font = F(11, False, '4A5A6E')
# --- Record Book (sorted view)
rb['A1'] = 'Miller Bowl Record Book'
rb.merge_cells('A1:F1'); rb['A1'].font = F(18, True, WHITE); rb['A1'].fill = fill(NAVY); rb['A1'].alignment = Alignment(vertical='center', indent=1); rb.row_dimensions[1].height = 38
for col in range(3, 3 + N): rb.cell(1, col).fill = fill(NAVY)
rb['A2'] = 'Date'
for col in range(1, 3 + N):
    c = rb.cell(2, col); c.font = F(11, True, '1E4D2B'); c.alignment = Alignment(horizontal='center' if col > 2 else 'right', vertical='center', indent=0 if col > 2 else 1); c.border = box
rb.row_dimensions[2].height = 24
rb['A3'], rb['B3'] = 'Name', 'Correct'
rb['A4'] = 'Game'; rb['A5'] = 'Winner'
for g, x in enumerate(G):
    col = rc(g)
    rb[f'{col}3'] = x['bowl']
    rb[f'{col}4'] = f"{x['a'] or 'TBD'} vs {x['h'] or 'TBD'}"
    rb[f'{col}2'] = x['day']
for col in range(1, 3 + N):
    h = rb.cell(3, col); h.font = F(11, True, WHITE); h.fill = fill(NAVY); h.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center'); h.border = box
    m = rb.cell(4, col); m.font = F(11, True); m.fill = fill(BABY); m.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center'); m.border = box
    w = rb.cell(5, col); w.font = F(12, True); w.fill = fill(YEL); w.alignment = Alignment(vertical='center', horizontal='center'); w.border = box
rb['A4'].alignment = rb['A5'].alignment = Alignment(vertical='center', horizontal='right', indent=1)
rb.row_dimensions[3].height = 48; rb.row_dimensions[4].height = 44; rb.row_dimensions[5].height = 28
for i in range(P):
    r = 6 + i; src = f"Picks!${ORD}${2+i}"
    rb[f'A{r}'] = f"=INDEX(Picks!$A$2:$A${P+1},{src})"
    rb[f'B{r}'] = f"=INDEX(Picks!$B$2:$B${P+1},{src})"
    for g in range(N):
        rb[f'{rc(g)}{r}'] = f"=IF(INDEX(Picks!{pc(g)}$2:{pc(g)}${P+1},{src})=\"\",\"\",INDEX(Picks!{pc(g)}$2:{pc(g)}${P+1},{src}))"
    rb.row_dimensions[r].height = 30
    for col in range(1, 3 + N):
        c = rb.cell(r, col); c.border = box; c.alignment = Alignment(vertical='center', horizontal='left' if col == 1 else 'center', indent=1 if col == 1 else 0)
        c.font = F(14 if col <= 2 else 11, col <= 2, '1E4D2B' if col == 2 else '1A1A1A')
        if col <= 2 and i % 2 == 1: c.fill = fill(LIGHT)
rb.column_dimensions['A'].width = 20; rb.column_dimensions['B'].width = 10
for g in range(N): rb.column_dimensions[rc(g)].width = 18
rb.freeze_panes = 'C6'
rb.sheet_view.showGridLines = False
rng = f'C6:{lastR}{5+P}'
rb.conditional_formatting.add(rng, FormulaRule(formula=['AND(C$5<>"",C6=C$5)'], fill=fill('2E7D32'), font=Font(name='Arial', bold=True, color=WHITE)))
rb.conditional_formatting.add(rng, FormulaRule(formula=['AND(C$5<>"",C6<>"",C6<>C$5)'], fill=fill('A6211A'), font=Font(name='Arial', bold=True, color=WHITE)))
# dropdowns for games whose teams are set
for g, x in enumerate(G):
    if x['a'] and x['h']:
        lst = f'"{x["a"]},{x["h"]}"'
        dv = DataValidation(type='list', formula1=lst, allow_blank=True); rb.add_data_validation(dv); dv.add(f'{rc(g)}5')
        dv2 = DataValidation(type='list', formula1=lst, allow_blank=True); pk.add_data_validation(dv2); dv2.add(f'{pc(g)}2:{pc(g)}{P+1}')
wb.save(out)
print(N, lastR, lastP, KEY, ORD)
