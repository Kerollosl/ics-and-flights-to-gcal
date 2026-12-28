# ICS to Google Calendar

A Chrome extension that lists the events in `.ics` files and opens each one as a pre-filled Google Calendar page. You check it there and press Save.

Files are read on your device. There is no sign-in, and the extension asks for no permissions. An event's details reach Google only when you open that event.

## Install

1. Download or clone this repo.
2. Open `chrome://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and pick this folder.

After pulling changes, press reload on the extension's card. Needs Chrome 111 or later.

## Use

1. Click the extension and choose one or more `.ics` files, or drop them on the popup.
2. Check the list. Events from all files appear in date order with their time, location and how often they repeat.
3. Open one event by pressing its row, or use the button at the bottom to open them all, 10 at a time.
4. Press Save on each Google Calendar page.

A single event opens straight away. Several open in background tabs so the popup keeps your list, and each opened row is marked. Press an opened row to go to its tab. Closing the popup clears the list.

The popup follows your light or dark theme, and fills the screen on touch devices.

## What it handles

| In the file | Result |
|---|---|
| UTC and named time zones | Kept at the right moment, listed in your time zone |
| Times with no zone | Kept as written |
| All-day and multi-day events | Kept, with the correct last day |
| No end time | One hour, or one day if all-day |
| Repeating events | Kept, including extra and skipped dates |
| Changed dates of a repeating event | Left out, with a note |
| Time zone the file does not define | File not read, with a note |
| Cancelled and duplicate events | Left out |
| Descriptions over 1,500 characters | Shortened |

When Google Calendar's own import would handle a file better, the note links to it.

It does not read Gmail, detect flight emails, or save events for you.

## Development

No build step. The popup is in `popup/`, and `popup/calendar.js` holds the parsing and link building.

- Test: `node --test tests/*.cjs`
- Package: `scripts/package.sh` zips only the shipping files into `dist/` (git-ignored)

Design notes are in `DESIGN.md` and `PRODUCT.md`, store text in `docs/STORE-LISTING.md`, and the bundled library's licence in `THIRD-PARTY-NOTICES.md`.

Unofficial: not affiliated with Google.
