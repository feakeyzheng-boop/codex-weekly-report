on run arguments
	set startBoundary to my parseDate(item 1 of arguments)
	set finishBoundary to (my parseDate(item 2 of arguments)) + (36 * hours)
	set time of finishBoundary to 0
	set output to ""
	with timeout of 45 seconds
		tell application "Calendar"
			repeat with sourceCalendar in calendars
				set calendarName to name of sourceCalendar
				set selectedEvents to every event of sourceCalendar whose start date ≥ startBoundary and start date < finishBoundary
				repeat with calendarEvent in selectedEvents
					set isAllDay to allday event of calendarEvent
					set flag to "0"
					if isAllDay then set flag to "1"
					set eventStart to my formatDate(start date of calendarEvent, isAllDay)
					set eventEnd to my formatDate(end date of calendarEvent, isAllDay)
					set output to output & my quoteCsv(calendarName) & "," & my quoteCsv(summary of calendarEvent) & "," & eventStart & "," & eventEnd & "," & flag & linefeed
				end repeat
			end repeat
		end tell
	end timeout
	return output
end run

on parseDate(iso)
	set resultDate to current date
	set day of resultDate to 1
	set year of resultDate to (text 1 thru 4 of iso) as integer
	set month of resultDate to (text 6 thru 7 of iso) as integer
	set day of resultDate to (text 9 thru 10 of iso) as integer
	set time of resultDate to 0
	return resultDate
end parseDate

on pad(numberValue)
	if numberValue < 10 then return "0" & numberValue
	return numberValue as text
end pad

on formatDate(dateValue, isAllDay)
	set ymd to ((year of dateValue) as text) & "-" & my pad((month of dateValue) as integer) & "-" & my pad(day of dateValue)
	if isAllDay then return ymd
	return ymd & " " & my pad(hours of dateValue) & ":" & my pad(minutes of dateValue) & ":" & my pad(seconds of dateValue)
end formatDate

on quoteCsv(fieldValue)
	if fieldValue is missing value then return quote & quote
	set delimitersBefore to AppleScript's text item delimiters
	set AppleScript's text item delimiters to quote
	set parts to text items of (fieldValue as text)
	set AppleScript's text item delimiters to quote & quote
	set quotedField to parts as text
	set AppleScript's text item delimiters to delimitersBefore
	return quote & quotedField & quote
end quoteCsv
