const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={URLSearchParams};vm.createContext(context);
vm.runInContext(fs.readFileSync('popup/ical.min.js','utf8'),context);
vm.runInContext(fs.readFileSync('popup/calendar.js','utf8'),context);
const parse=lines=>context.CalendarImport.parse(['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:test',...lines,'END:VEVENT','END:VCALENDAR'].join('\r\n'));
test('UTC dates retain Z',()=>assert.equal(new URL(parse(['DTSTART:20261010T120000Z','DTEND:20261010T130000Z'])[0].url).searchParams.get('dates'),'20261010T120000Z/20261010T130000Z'));
test('all-day default end is next exclusive day',()=>assert.equal(new URL(parse(['DTSTART;VALUE=DATE:20261010'])[0].url).searchParams.get('dates'),'20261010/20261011'));
test('floating times remain floating',()=>assert.equal(new URL(parse(['DTSTART:20261010T120000','DTEND:20261010T130000'])[0].url).searchParams.get('dates'),'20261010T120000/20261010T130000'));
test('recurrence exclusions survive',()=>assert.match(new URL(parse(['DTSTART:20261010T120000Z','RRULE:FREQ=DAILY;COUNT=3','EXDATE:20261011T120000Z'])[0].url).searchParams.get('recur'),/EXDATE/));
test('overridden instances are skipped with a warning',()=>{const r=parse(['DTSTART:20261010T120000Z','RECURRENCE-ID:20261009T120000Z']);assert.equal(r.length,0);assert.match(r.warnings[0],/1 changed date .*own import/);});
test('long descriptions are truncated in the template URL',()=>{const d=new URL(parse(['DTSTART:20261010T120000Z','DESCRIPTION:'+'x'.repeat(5000)])[0].url).searchParams.get('details');assert.equal(d.length,1500);assert.ok(d.endsWith('…'));});

test('unknown named zone rejected rather than silently shifted',()=>assert.throws(()=>parse(['DTSTART;TZID=Unknown/Zone:20261010T120000']),/Unknown\/Zone is not defined/));
test('timed missing end defaults to one hour',()=>assert.equal(new URL(parse(['DTSTART:20261010T120000Z'])[0].url).searchParams.get('dates'),'20261010T120000Z/20261010T130000Z'));

test('garbage input gives a readable error',()=>assert.throws(()=>context.CalendarImport.parse('not a calendar'),/Not a valid calendar file/));

const now=new Date(2026,0,1);
const when=lines=>context.CalendarImport.describeWhen(parse(lines)[0].event,now);
test('same-day times share one date',()=>assert.equal(when(['DTSTART:20261010T120000','DTEND:20261010T133000']),'Sat, 12:00 PM – 1:30 PM'));
test('overnight times show both dates',()=>assert.equal(when(['DTSTART:20261010T220000','DTEND:20261011T060000']),'Sat, 10:00 PM – Sun, Oct 11, 6:00 AM'));
test('single all-day event ignores the exclusive end',()=>assert.equal(when(['DTSTART;VALUE=DATE:20261010','DTEND;VALUE=DATE:20261011']),'Sat, all day'));
test('multi-day all-day event ends on its last day',()=>assert.equal(when(['DTSTART;VALUE=DATE:20261010','DTEND;VALUE=DATE:20261013']),'Sat – Mon, Oct 12'));
test('next January needs no year in December',()=>assert.equal(context.CalendarImport.describeWhen(parse(['DTSTART;VALUE=DATE:20270105'])[0].event,new Date(2026,11,28)),'Tue, all day'));
test('another year is spelled out',()=>assert.equal(when(['DTSTART;VALUE=DATE:20271010']),'Sun, Oct 10, 2027, all day'));
test('repeats are described',()=>{const repeat=(...l)=>context.CalendarImport.describeRepeat(parse(['DTSTART:20261010T120000Z',...l])[0].event);assert.equal(repeat(),'');assert.equal(repeat('RRULE:FREQ=WEEKLY'),'Repeats every week');assert.equal(repeat('RRULE:FREQ=DAILY;INTERVAL=2'),'Repeats every 2 days');});

const chicago=['BEGIN:VTIMEZONE','TZID:America/Chicago','BEGIN:DAYLIGHT','DTSTART:20070311T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','TZOFFSETFROM:-0600','TZOFFSETTO:-0500','END:DAYLIGHT','BEGIN:STANDARD','DTSTART:20071104T020000','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','TZOFFSETFROM:-0500','TZOFFSETTO:-0600','END:STANDARD','END:VTIMEZONE'];
const zoned=(start,end)=>context.CalendarImport.parse(['BEGIN:VCALENDAR','VERSION:2.0',...chicago,'BEGIN:VEVENT','UID:zoned',`DTSTART;TZID=America/Chicago:${start}`,`DTEND;TZID=America/Chicago:${end}`,'END:VEVENT','END:VCALENDAR'].join('\r\n'))[0];
const dates=item=>new URL(item.url).searchParams.get('dates');
test('named zone converts to UTC in winter',()=>assert.equal(dates(zoned('20270110T090000','20270110T103000')),'20270110T150000Z/20270110T163000Z'));
test('named zone converts to UTC in summer',()=>assert.equal(dates(zoned('20270710T090000','20270710T103000')),'20270710T140000Z/20270710T153000Z'));
test('named zone gives the right moment for the list',()=>assert.equal(zoned('20270710T090000','20270710T103000').event.startDate.toJSDate().toISOString(),'2027-07-10T14:00:00.000Z'));
