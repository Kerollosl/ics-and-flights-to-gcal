/**
 * ICS to Google Calendar: popup script.
 * Reads .ics files on the device, lists their events, and opens each one as a
 * pre-filled Google Calendar page.
 */

const $ = (id) => document.getElementById(id);
const titleEl = $('title');
const subtitleEl = $('subtitle');
const changeFiles = $('change-files');
const issuesEl = $('issues');
const dropZone = $('drop-zone');
const fileInput = $('file-input');
const eventList = $('event-list');
const openAll = $('open-all');
const hint = $('hint');

const APP_NAME = 'ICS to Google Calendar';
const IMPORT_URL = 'https://calendar.google.com/calendar/r/settings/export';
const MAX_BATCH = 10;
const { describeWhen, describeRepeat, isAllDay } = CalendarImport;

// One entry per listed event: { event, url, row, tabId }. tabId is set once opened.
let items = [];
// Changes whenever new files are loaded, so older reads and tab batches stop.
let session = 0;

// ─── Choosing files ───────────────────────────────────────────────────────────

dropZone.addEventListener('click', () => fileInput.click());
changeFiles.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', () => {
  const files = Array.from(fileInput.files);
  fileInput.value = ''; // Lets the same file be chosen again.
  if (files.length) loadFiles(files);
});

// The whole popup accepts drops, in both views.
let dragDepth = 0;
function setDragging(on) {
  if (!on) dragDepth = 0;
  document.body.classList.toggle('dragging', on);
}
document.addEventListener('dragenter', () => { dragDepth++; setDragging(true); });
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) setDragging(false); });
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  setDragging(false);
  const files = Array.from(e.dataTransfer.files);
  if (files.length) loadFiles(files);
});

// ─── Reading files ────────────────────────────────────────────────────────────

function isCalendarFile(file) {
  return /\.ics$/i.test(file.name) || file.type === 'text/calendar';
}

async function loadFiles(files) {
  const current = ++session;
  const results = await Promise.all(files.map(readFile));
  if (current !== session) return;

  const seen = new Set();
  const issues = [];
  items = [];
  results.forEach(({ name, events, error }) => {
    if (error) {
      issues.push({ name, text: error });
      return;
    }
    events.warnings.forEach((text) => issues.push({ name, text }));
    if (!events.length && !events.warnings.length) issues.push({ name, text: 'No events in this file.' });
    events.forEach(({ event, url }) => {
      const key = `${event.uid}|${event.startDate}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ event, url });
    });
  });
  items.sort((a, b) => a.event.startDate.toJSDate() - b.event.startDate.toJSDate());

  render(issues);
}

async function readFile(file) {
  const { name } = file;
  if (!isCalendarFile(file)) return { name, error: 'Not an .ics file.' };
  let text;
  try {
    text = await file.text();
  } catch {
    return { name, error: 'This file could not be read.' };
  }
  try {
    return { name, events: CalendarImport.parse(text) };
  } catch (err) {
    return { name, error: err?.message || 'This file could not be read.' };
  }
}

// ─── Rendering ────────────────────────────────────────────────────────────────

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function render(issues = []) {
  const hasEvents = items.length > 0;
  titleEl.textContent = hasEvents ? plural(items.length, 'event') : APP_NAME;
  const hasTimes = items.some(({ event }) => !isAllDay(event.startDate));
  subtitleEl.textContent = hasTimes ? `Times in ${timeZoneName()}` : '';
  subtitleEl.hidden = !hasTimes;
  changeFiles.hidden = !hasEvents;
  dropZone.hidden = hasEvents;
  eventList.hidden = !hasEvents;

  renderIssues(issues);
  eventList.replaceChildren(...items.map(renderEvent));
  eventList.scrollTop = 0;
  updateActions();
  // Focus the count, not a button, so a stray Enter cannot open tabs.
  if (hasEvents) titleEl.focus();
}

function renderIssues(issues) {
  issuesEl.hidden = !issues.length;
  issuesEl.replaceChildren(...issues.map(({ name, text }) => {
    const row = el('p');
    row.append(el('strong', '', name), ` ${text}`);
    return row;
  }));
  if (issues.some(({ text }) => text.includes(CalendarImport.USE_IMPORT))) {
    const link = el('button', 'btn-link', 'Open Google Calendar import');
    link.type = 'button';
    link.addEventListener('click', () => chrome.tabs.create({ url: IMPORT_URL }));
    issuesEl.append(link);
  }
}

function renderEvent(item) {
  const { event } = item;
  const start = event.startDate.toJSDate();

  const date = el('span', 'event-date');
  date.append(
    el('span', 'event-month', start.toLocaleDateString('en-US', { month: 'short' })),
    el('span', 'event-day', String(start.getDate()))
  );

  const body = el('span', 'event-body');
  body.append(el('span', 'event-title', event.summary || 'Untitled event'));
  [describeWhen(event), event.location, describeRepeat(event)]
    .filter(Boolean)
    .forEach((text) => body.append(el('span', 'event-meta', text)));

  item.row = el('button', 'event');
  item.row.type = 'button';
  item.row.append(date, body, el('span', 'event-action', 'Open'));
  item.row.addEventListener('click', () => openFromRow(item));

  const li = el('li');
  li.append(item.row);
  return li;
}

function updateActions() {
  const left = items.filter((item) => item.tabId === undefined).length;
  const opened = items.length - left;

  openAll.hidden = !items.length;
  openAll.textContent = openAllLabel(left, opened);

  if (!items.length) hint.textContent = 'Files are read on your device. No sign-in needed.';
  else if (opened) hint.textContent = `${opened} of ${items.length} opened. Press Save on each page to keep it.`;
  else hint.textContent = 'You check and save each event in Google Calendar.';
}

function openAllLabel(left, opened) {
  if (!left) return opened > 1 ? 'Go to the opened tabs' : 'Go to the opened tab';
  if (items.length === 1) return 'Open in Google Calendar';
  if (left > MAX_BATCH) return `Open ${opened ? 'next' : 'first'} ${MAX_BATCH} of ${left}`;
  return opened ? `Open the other ${left}` : `Open all ${left} in Google Calendar`;
}

// ─── Opening events ───────────────────────────────────────────────────────────

// Focusing a new tab closes the popup and loses the list, so when there are
// several events their tabs open in the background.
async function openItem(item, active) {
  const tab = await chrome.tabs.create({ url: item.url, active });
  item.tabId = tab.id;
  item.row.classList.add('opened');
  item.row.querySelector('.event-action').textContent = 'Opened';
  updateActions();
}

async function goToTab(item) {
  try {
    await chrome.tabs.update(item.tabId, { active: true });
  } catch {
    await openItem(item, true); // The tab was closed.
  }
}

async function openFromRow(item) {
  if (item.opening) return;
  item.opening = true;
  try {
    if (item.tabId === undefined) await openItem(item, items.length === 1);
    else await goToTab(item);
  } catch {
    hint.textContent = 'That tab could not be opened. Try again.';
  } finally {
    item.opening = false;
  }
}

openAll.addEventListener('click', async () => {
  const batch = items.filter((item) => item.tabId === undefined).slice(0, MAX_BATCH);
  if (!batch.length || items.length === 1) {
    openFromRow(items[0]);
    return;
  }
  const current = session;
  openAll.disabled = true;
  for (const item of batch) {
    if (current !== session) break;
    await openFromRow(item);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  openAll.disabled = false;
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function timeZoneName() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'longGeneric' }).formatToParts(new Date());
  return parts.find(({ type }) => type === 'timeZoneName')?.value || 'your time zone';
}

render();
