import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
D = json.load(open(sys.argv[1])); out = sys.argv[2]
NAVY, BABY, LIGHT, WHITE = '0A2342', '89CFF0', 'E6F4FC', 'FFFFFF'
fill = lambda c: PatternFill('solid', start_color=c, end_color=c)
F = lambda size=12, bold=False, color='0A2342': Font(name='Arial', size=size, bold=bold, color=color)
thin = Side(style='thin', color='A9CBE3')
box = Border(left=thin, right=thin, top=thin, bottom=thin)
wb = Workbook()
# ---------- Bowl Games ----------
ws = wb.active; ws.title = 'Bowl Games'
for r, row in enumerate(D['games'], 1):
    for c, v in enumerate(row, 1):
        if v is not None: ws.cell(r, c, v)
ws.column_dimensions['A'].width = 9; ws.column_dimensions['B'].width = 34; ws.column_dimensions['C'].width = 10; ws.column_dimensions['D'].width = 13
ws.merge_cells('A1:D1'); ws.merge_cells('A2:D2')
ws['A1'].font = F(20, True, WHITE); ws['A1'].fill = fill(NAVY); ws.row_dimensions[1].height = 40
ws['A1'].alignment = Alignment(vertical='center', indent=1)
ws['A2'].font = F(12, False); ws['A2'].alignment = Alignment(vertical='center', indent=1); ws.row_dimensions[2].height = 24
r = 3
while r <= len(D['games']):
    # bowl row, info row, two team rows, spacer
    ws.merge_cells(f'A{r}:D{r}'); ws.merge_cells(f'A{r+1}:D{r+1}')
    c = ws[f'A{r}']; c.font = F(15, True, WHITE); c.fill = fill(NAVY); c.alignment = Alignment(vertical='center', indent=1)
    ws.row_dimensions[r].height = 30
    c = ws[f'A{r+1}']; c.font = F(11, False); c.fill = fill(BABY); c.alignment = Alignment(vertical='center', indent=1)
    ws.row_dimensions[r+1].height = 22
    for rr in (r + 2, r + 3):
        ws.row_dimensions[rr].height = 46
        ws[f'B{rr}'].font = F(15, True); ws[f'C{rr}'].font = F(13, True, '4A5A6E'); ws[f'D{rr}'].font = F(11, True, '17703C')
        for col in 'ABCD':
            ws[f'{col}{rr}'].alignment = Alignment(vertical='center', horizontal='center' if col in 'ACD' else 'left', indent=0 if col != 'B' else 1)
            ws[f'{col}{rr}'].border = Border(bottom=thin) if rr == r + 2 else Border()
        ws[f'D{rr}'].fill = PatternFill()
    ws.row_dimensions[r+4].height = 14
    r += 5
ws.conditional_formatting.add(f'D3:D{len(D["games"])}', FormulaRule(formula=['D3="WINNER"'], fill=fill('DDF2E5'), font=Font(name='Arial', bold=True, color='17703C')))
ws.sheet_view.showGridLines = False
ws.freeze_panes = 'A3'
# ---------- Record Book ----------
rb = wb.create_sheet('Record Book')
for r, row in enumerate(D['rb'], 1):
    for c, v in enumerate(row, 1):
        if v is not None: rb.cell(r, c, v)
last = D['last']
rb.merge_cells('A1:M1'); rb['A1'].font = F(20, True, WHITE); rb['A1'].fill = fill(NAVY); rb['A1'].alignment = Alignment(vertical='center', indent=1); rb.row_dimensions[1].height = 40
for rr, label in ((3, 'Points'), (4, 'Wrong'), (5, 'Place')):
    rb[f'D{rr}'].font = F(13, True); rb[f'D{rr}'].alignment = Alignment(horizontal='right', vertical='center')
    rb.row_dimensions[rr].height = 28
    for i in range(9):
        c = rb.cell(rr, 5 + i); c.alignment = Alignment(horizontal='center', vertical='center'); c.border = box
        c.font = F(18 if rr == 3 else 13, True, '17703C' if rr == 3 else ('A6211A' if rr == 4 else NAVY))
        c.fill = fill(LIGHT)
rb['D6'].font = F(11, False, '4A5A6E'); rb['D6'].alignment = Alignment(horizontal='right')
rb.row_dimensions[7].height = 34
for c in rb[7]:
    c.font = F(12, True, WHITE); c.fill = fill(NAVY); c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True); c.border = box
rb['B7'].alignment = rb['C7'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
for r in range(8, last + 1):
    rb.row_dimensions[r].height = 26
    band = fill(LIGHT) if r % 2 == 0 else PatternFill()
    for col in range(1, 14):
        c = rb.cell(r, col); c.border = box; c.font = F(12, col in (3, 4)); c.alignment = Alignment(vertical='center', horizontal='left' if col in (2, 3) else 'center', indent=1 if col in (2, 3) else 0)
        if col <= 3: c.fill = band
    rb.cell(r, 4).fill = fill('FFF8D6')
widths = {'A': 5, 'B': 40, 'C': 34, 'D': 18}
for k, v in widths.items(): rb.column_dimensions[k].width = v
for i in range(9): rb.column_dimensions[chr(ord('E') + i)].width = 15
rb.freeze_panes = 'C8'
rb.sheet_view.showGridLines = False
for row0, teams in D['val']:
    r = row0 + 1
    dv = DataValidation(type='list', formula1='"' + ','.join(teams) + '"', allow_blank=True, showDropDown=False)
    rb.add_data_validation(dv); dv.add(f'D{r}:M{r}')
pend = f'E8:M{last}'
rb.conditional_formatting.add(pend, FormulaRule(formula=['AND($D8<>"",E8=$D8)'], fill=fill('17703C'), font=Font(name='Arial', bold=True, color=WHITE)))
rb.conditional_formatting.add(pend, FormulaRule(formula=['AND($D8<>"",E8<>"",E8<>$D8)'], fill=fill('A6211A'), font=Font(name='Arial', bold=True, color=WHITE)))
rb['A2'] = 'Pick the winner in the yellow Winner column. Right picks turn green, wrong picks turn red. Every game is 1 point.'
rb.merge_cells('A2:M2'); rb['A2'].font = F(11, False, '4A5A6E'); rb['A2'].alignment = Alignment(indent=1, vertical='center')
# ---------- Standings ----------
st = wb.create_sheet('Standings')
st.merge_cells('A1:D1'); st['A1'] = 'Standings'; st['A1'].font = F(22, True, WHITE); st['A1'].fill = fill(NAVY); st['A1'].alignment = Alignment(vertical='center', indent=1); st.row_dimensions[1].height = 42
st['A2'] = "=\"Games decided: \"&COUNTA('Record Book'!D8:D" + str(last) + ")&\" of " + str(D['N']) + "\""
st.merge_cells('A2:D2'); st['A2'].font = F(12, False, '4A5A6E'); st['A2'].alignment = Alignment(indent=1, vertical='center')
for c, h in zip('ABCD', ['Place', 'Name', 'Points', 'Wrong']):
    x = st[f'{c}3']; x.value = h; x.font = F(14, True, WHITE); x.fill = fill(NAVY); x.alignment = Alignment(horizontal='left' if c == 'B' else 'center', vertical='center', indent=1 if c == 'B' else 0); x.border = box
st.row_dimensions[3].height = 32
# helper list (H:K): one row per person in Record Book order
st['H3'] = 'Helper: unsorted (do not edit)'; st['H3'].font = F(9, False, '8A97A8')
for i in range(9):
    r = 4 + i; col = chr(ord('E') + i)
    st[f'H{r}'] = f"='Record Book'!{col}7"; st[f'I{r}'] = f"='Record Book'!{col}3"; st[f'J{r}'] = f"='Record Book'!{col}4"; st[f'K{r}'] = f"=I{r}*100-ROW()"
    for c in 'HIJK': st[f'{c}{r}'].font = F(9, False, '8A97A8')
    m = f"MATCH(LARGE($K$4:$K$12,{i+1}),$K$4:$K$12,0)"
    st[f'B{r}'] = f"=INDEX($H$4:$H$12,{m})"; st[f'C{r}'] = f"=INDEX($I$4:$I$12,{m})"; st[f'D{r}'] = f"=INDEX($J$4:$J$12,{m})"
    st[f'A{r}'] = f"=RANK(C{r},$C$4:$C$12)"
    st.row_dimensions[r].height = 34
    for c in 'ABCD':
        x = st[f'{c}{r}']; x.border = box; x.alignment = Alignment(horizontal='left' if c == 'B' else 'center', vertical='center', indent=1 if c == 'B' else 0)
        x.font = F(16, c in 'ABC', '17703C' if c == 'C' else ('A6211A' if c == 'D' else NAVY))
        if r % 2 == 1: x.fill = fill(LIGHT)
for k, v in {'A': 10, 'B': 26, 'C': 12, 'D': 12, 'H': 14}.items(): st.column_dimensions[k].width = v
st.sheet_view.showGridLines = False
wb.save(out)
