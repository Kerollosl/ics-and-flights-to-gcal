/* global ICAL */
(function(root){
 const compact=t=>t.toString().replace(/[-:]/g,'');
 function isAllDay(t){return Boolean(t?.isDate);}
 function timed(t){
  const zone=t.zone?.tzid || t.timezone || 'floating';
  if(zone==='floating')return compact(t);
  if(zone==='UTC'||zone==='Z')return compact(t).replace(/Z?$/,'Z');
  return compact(t.convertToZone(ICAL.Timezone.utcTimezone)).replace(/Z?$/,'Z');
 }
 // Long descriptions make template URLs too long for Calendar to open; keep the start.
 const MAX_DETAILS=1500;
 const clip=s=>s.length>MAX_DETAILS?s.slice(0,MAX_DETAILS-1).trimEnd()+'…':s;
 function buildGCalUrl(event){
  if(!event.startDate)throw Error('An event in this file has no start date.');
  let end=event.endDate;
  if(!event.component.hasProperty('dtend')&&!event.component.hasProperty('duration')){
   end=event.startDate.clone();end.adjust(isAllDay(end)?1:0,isAllDay(end)?0:1,0,0);
  }
  const fmt=isAllDay(event.startDate)?compact:timed;
  const params=new URLSearchParams({action:'TEMPLATE',text:event.summary||'Untitled Event',dates:`${fmt(event.startDate)}/${fmt(end)}`,details:clip(event.description||''),location:event.location||''});
  const recurrence=['rrule','rdate','exdate'].flatMap(name=>event.component.getAllProperties(name).map(p=>p.toICALString()));
  if(recurrence.length)params.set('recur',recurrence.join('\n'));
  return `https://calendar.google.com/calendar/render?${params}`;
 }
 // Ends every message whose fix is Google Calendar's own file import.
 const USE_IMPORT="Use Google Calendar's own import instead.";
 const sameDay=(a,b)=>a.toDateString()===b.toDateString();
 // The year only matters outside this year and the next six months.
 const needsYear=(d,now)=>d.getFullYear()!==now.getFullYear()&&!(d>now&&d-now<183*864e5);
 const day=(d,now)=>d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(needsYear(d,now)?{year:'numeric'}:{})});
 // Shown beside the start's month and day, so the start is just a weekday when that is clear.
 const startDay=(d,now)=>needsYear(d,now)?day(d,now):d.toLocaleDateString('en-US',{weekday:'short'});
 const time=d=>d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ');
 function describeWhen(event,now=new Date()){
  const start=event.startDate.toJSDate();
  const end=event.endDate?.toJSDate()||start;
  if(isAllDay(event.startDate)){
   // ICS all-day ends are exclusive. setDate stays correct across DST changes.
   const last=new Date(end);last.setDate(last.getDate()-1);
   return last>start?`${startDay(start,now)} – ${day(last,now)}`:`${startDay(start,now)}, all day`;
  }
  const from=`${startDay(start,now)}, ${time(start)}`;
  if(end<=start)return from;
  return sameDay(start,end)?`${from} – ${time(end)}`:`${from} – ${day(end,now)}, ${time(end)}`;
 }
 function describeRepeat(event){
  const rule=event.component.getFirstPropertyValue('rrule');
  if(!rule)return event.component.hasProperty('rdate')?'Repeats':'';
  const unit={DAILY:'day',WEEKLY:'week',MONTHLY:'month',YEARLY:'year'}[rule.freq];
  if(!unit)return 'Repeats';
  return rule.interval>1?`Repeats every ${rule.interval} ${unit}s`:`Repeats every ${unit}`;
 }
 function parse(text){
  let comp;
  try{comp=new ICAL.Component(ICAL.parse(text));}catch(e){throw Error('Not a valid calendar file.');}
  comp.getAllSubcomponents('vtimezone').forEach(c=>ICAL.TimezoneService.register(new ICAL.Timezone(c)));
  const seen=new Set();const warnings=[];let overrides=0;
  const events=comp.getAllSubcomponents('vevent').flatMap(c=>{
   if(c.getFirstPropertyValue('status')==='CANCELLED')return [];
   // A template URL cannot represent an overridden recurrence occurrence safely.
   // Skip just that occurrence and report it, instead of rejecting the whole file.
   if(c.hasProperty('recurrence-id')){overrides++;return [];}
   for(const name of ['dtstart','dtend']){
    const tzid=c.getFirstProperty(name)?.getParameter('tzid');
    if(tzid && tzid!=='UTC' && !ICAL.TimezoneService.has(tzid))throw Error(`The time zone ${tzid} is not defined in this file. ${USE_IMPORT}`);
   }
   const event=new ICAL.Event(c);const key=`${event.uid}|${event.startDate?.toString()}`;
   if(seen.has(key))return [];seen.add(key);return [{event,url:buildGCalUrl(event)}];
  });
  if(overrides)warnings.push(`${overrides} changed date${overrides===1?'':'s'} of a repeating event left out. ${USE_IMPORT}`);
  events.warnings=warnings;
  return events;
 }
 root.CalendarImport={USE_IMPORT,isAllDay,buildGCalUrl,describeWhen,describeRepeat,parse};
})(globalThis);
