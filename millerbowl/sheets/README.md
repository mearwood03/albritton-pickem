# Miller Bowl Google Sheet and printable pick sheet

Scripts that build the Google Sheet (Record Book: people sorted best to worst down the left,
games across the top; Picks: where picks are entered) and the
plain two-sided printable pick sheet from ESPN's bowl schedule.

```
curl -s 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?dates=2026&seasontype=3&groups=80&limit=300' -o bowls.json
python3 build_record_book.py bowls.json record.xlsx      # upload to Google Drive, converted to a Google Sheet
python3 build_pick_sheet.py bowls.json pick_sheet.html   # upload to Google Drive, converted to a Google Doc
```

- Every game is 1 point. Players: Micah, Violet, Gretchen, Josh, Harrison, Brad, Elizabeth,
  Grandma Miller, Grandpa Miller (`PEOPLE` in build_record_book.py).
- The printable sheet leaves out the playoff quarterfinals and later rounds.
