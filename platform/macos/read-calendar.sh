#!/bin/zsh
set -u

die() {
  print -ru2 -- "$1"
  exit 1
}

[[ $# -eq 2 ]] || die "用法为 read-calendar.sh 本周首日 下周末日（YYYY-MM-DD）"
for report_date in "$1" "$2"; do
  [[ "$report_date" =~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' ]] ||
    die "日期须为 YYYY-MM-DD"
  formatted=$(/bin/date -j -f '%Y-%m-%d' "$report_date" '+%Y-%m-%d' 2>/dev/null)
  [[ "$formatted" == "$report_date" ]] || die "日期不存在"
done
[[ "$1" > "$2" ]] && die "起始日须早于或等于结束日"

report_start=$1
report_end=$2
calendar_db=${WEEKLY_REPORT_CALENDAR_DB:-"$HOME/Library/Group Containers/group.com.apple.calendar/Calendar.sqlitedb"}
script_dir=${0:A:h}

read_cache() {
  [[ -r "$calendar_db" ]] || return 1
  /usr/bin/sqlite3 -batch -readonly -csv "$calendar_db" "
    WITH events AS (
      SELECT ci.ROWID AS id, trim(c.title) AS calendar, ci.summary AS title,
             oc.occurrence_start_date AS starts, oc.occurrence_end_date AS ends,
             coalesce(ci.all_day, 0) AS all_day
      FROM OccurrenceCache oc
      JOIN CalendarItem ci ON ci.ROWID = oc.event_id
      JOIN Calendar c ON c.ROWID = ci.calendar_id
      WHERE ci.summary IS NOT NULL AND coalesce(ci.hidden, 0) = 0
        AND oc.occurrence_start_date IS NOT NULL AND oc.occurrence_end_date IS NOT NULL
      UNION
      SELECT ci.ROWID, trim(c.title), ci.summary, ci.start_date, ci.end_date,
             coalesce(ci.all_day, 0)
      FROM CalendarItem ci
      JOIN Calendar c ON c.ROWID = ci.calendar_id
      WHERE ci.summary IS NOT NULL AND coalesce(ci.hidden, 0) = 0
        AND coalesce(ci.has_recurrences, 0) = 0
        AND ci.start_date IS NOT NULL AND ci.end_date IS NOT NULL
    ), formatted AS (
      SELECT calendar, title, all_day, starts,
             CASE WHEN all_day != 0 THEN date(starts + 978307200, 'unixepoch')
                  ELSE datetime(starts + 978307200, 'unixepoch', 'localtime') END AS start_text,
             CASE WHEN all_day != 0 THEN date(ends + 978307200, 'unixepoch')
                  ELSE datetime(ends + 978307200, 'unixepoch', 'localtime') END AS end_text
      FROM events
    )
    SELECT calendar, title, start_text, end_text, all_day
    FROM formatted
    WHERE substr(start_text, 1, 10) BETWEEN '$report_start' AND '$report_end'
    ORDER BY start_text, starts, calendar, title;"
}

if ! rows=$(read_cache 2>/dev/null); then
  [[ -z "${WEEKLY_REPORT_CALENDAR_DB:-}" ]] || die "指定的日历缓存无法读取"
  print -ru2 -- "Apple Calendar 缓存不可读，改用日历应用。"
  rows=$(/usr/bin/osascript "$script_dir/read-calendar.applescript" "$report_start" "$report_end") ||
    die "无法读取 Apple Calendar。可粘贴本周及下周日程。"
fi

print -r -- "calendar,title,start,end,all_day"
if [[ -n "$rows" ]]; then
  print -r -- "$rows"
fi
