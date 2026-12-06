import csv
import os
import sqlite3
import subprocess
import sys
import tempfile
from datetime import date, datetime, time
from pathlib import Path


scripts = Path(sys.argv[1])
calendar_script = scripts / "read-calendar.sh"


def apple_seconds(day: date) -> int:
    return int(datetime.combine(day, time(12)).timestamp()) - 978307200


with tempfile.TemporaryDirectory() as directory:
    database = Path(directory) / "fixtures.sqlite"
    with sqlite3.connect(database) as connection:
        connection.executescript("""
          CREATE TABLE Calendar (title TEXT);
          CREATE TABLE CalendarItem (
            calendar_id INTEGER, summary TEXT, start_date REAL, end_date REAL,
            all_day INTEGER, hidden INTEGER, has_recurrences INTEGER
          );
          CREATE TABLE OccurrenceCache (
            event_id INTEGER, occurrence_start_date REAL, occurrence_end_date REAL
          );
          INSERT INTO Calendar VALUES ('演示日历 ');
        """)
        events = [
            ("往期事项", date(2026, 12, 26), 0, 0, 0),
            ('记录,带"引用"', date(2026, 12, 27), 0, 0, 0),
            ("重复排期", date(2026, 12, 1), 0, 0, 1),
            ("隐藏事项", date(2027, 1, 2), 0, 1, 0),
        ]
        for title, day, all_day, hidden, repeats in events:
            start = apple_seconds(day)
            connection.execute("INSERT INTO CalendarItem VALUES (1, ?, ?, ?, ?, ?, ?)",
                               (title, start, start + 1800, all_day, hidden, repeats))
        second_start = apple_seconds(date(2027, 1, 9))
        connection.execute("INSERT INTO OccurrenceCache VALUES (3, ?, ?)", (second_start, second_start + 3600))
        start = apple_seconds(date(2026, 12, 27))
        connection.execute("INSERT INTO OccurrenceCache VALUES (2, ?, ?)", (start, start + 1800))

    command = ["/bin/zsh", str(calendar_script)]
    env = {**os.environ, "WEEKLY_REPORT_CALENDAR_DB": str(database)}
    run = subprocess.run(command + ["2026-12-27", "2027-01-09"], env=env, check=True,
                         text=True, capture_output=True)
    rows = list(csv.DictReader(run.stdout.splitlines()))
    assert [(r["calendar"], r["title"], r["start"][:10]) for r in rows] == [
        ("演示日历", '记录,带"引用"', "2026-12-27"),
        ("演示日历", "重复排期", "2027-01-09"),
    ]
    invalid = subprocess.run(command + ["2026-02-30", "2026-03-01"], env=env, capture_output=True)
    assert invalid.returncode and not invalid.stdout
    subprocess.run(["/usr/bin/osacompile", "-o", str(Path(directory) / "calendar.scpt"),
                    str(scripts / "read-calendar.applescript")], check=True)
print("通过 Apple Calendar 缓存的日期区间、重复排期去重、CSV 和 AppleScript 编译检查。")
