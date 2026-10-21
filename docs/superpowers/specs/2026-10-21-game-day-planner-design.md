# Game Day Planner — Design

**Date:** 2026-10-21
**Repo:** `ikercasanova/ITP-Planner` (local: `C:\Users\ikcas\Desktop\ITP-Planner\`), live on GitHub Pages
**Owner:** Iker (ITP staff, 1. FC Köln International Talent Pathway)

## Intent

ITP Planner currently has two tabs: Training and Transport. The Training tab is being dropped. The Transport tab becomes the whole app, renamed **Game Day Planner**.

Planning a game day today lives in Iker's head: get keys, find vans, ask staff who is coming, seat everyone, send the plan to the staff WhatsApp group. Iker knows the steps by heart. The ambition is that **one day anyone on staff can plan a game day** by following the app step by step, with each step saying what to do and how. Iker himself must still be able to move fast, so the guidance can be skipped.

It must work well on a phone, since planning happens at any time.

## Who uses it, and for how long

- **Now:** Iker alone, on his own phone and laptop. No shared or online data. Each device keeps its own data.
- **Later:** Iker will hand the GitHub repo to Max, who will merge it into the separate app that holds the ITP player database. There it will become multi-user with a shared backend and a real player roster. This design does not build any of that. It only keeps the code easy to merge (see Constraints).

## Goals

1. Remove the Training planner completely: tab, sidebar, JS, CSS, storage.
2. Rename the app to Game Day Planner.
3. A **step-by-step guided flow** per game (one step per screen, progress bar, Next/Back), chosen over a single scrolling page.
4. Home and away games share one flow. **The only difference:** home games (at Efferen) include a "get the keys from Beddy" step.
5. Van numbers are **calculated, not fixed**: each vehicle has its own seat count, and the app compares headcount with confirmed seats.
6. A **persistent roster** of players, coaches and staff that carries across games. Today people are stored per plan and must be re-entered every time; fixing this is a main request.
7. **Departments and tasks** with saved defaults, adjustable per game.
8. One **WhatsApp message** that contains game details, transport, and tasks.
9. Phone-first layout that also works on desktop.

## Non-goals

- No shared or online database, accounts, or real-time collaboration (Max's merge will cover this later).
- No sync with the ITP Player Database.
- No sending messages automatically. The app produces text; Iker pastes or shares it.
- No training planning of any kind.

## Anti-goals (would make this a failure even if it works)

- Iker has to re-type the same people or the same tasks every game.
- Guidance gets in the way of someone who already knows the steps (skipping must be one tap).
- Drag-and-drop that does not work with a finger on a phone.
- Personal contact details (phone numbers, emails) committed into the public GitHub repo.
- Data loss with no way to recover.

## The flow

Starting point is a **games list** (upcoming first, past games below). "New game" asks for date, opponent and **Home / Away**, then opens the guided flow. A game keeps its progress, so Iker can start on Monday and finish on Thursday.

Steps, one per screen. Each screen has a short **"how to"** explanation, relevant **contact buttons** (call, WhatsApp, email), and a checklist where useful.

| # | Step | What happens |
|---|------|--------------|
| 1 | Game details | Opponent, date, kick-off, location (Google Maps link), meeting point, meeting time. Home/Away can still be changed here. |
| 2 | Keys *(home only)* | Contact Beddy for the Efferen keys. Checkbox: keys arranged. |
| 3 | Vans | The ITP bus is always available. The rest come from the Fußballschule (Jorge asks) or from Beddy. Iker adds vehicles here with their seat counts and ticks each one off as confirmed. Shows the headcount vs confirmed seats calculation. |
| 4 | Who's coming | For each staff member and coach: **coming / not coming / arriving on their own**. These answers come from asking in the staff WhatsApp group. Players: everyone on the roster is travelling by default; Iker can mark individual players as not travelling. The seat calculation updates live and says how many more vans or cars are needed. |
| 5 | Seating | Assign people to vehicles and drivers. This is the existing transport planner's job, reworked for touch. Only people who are travelling with the team appear. Vehicles come from step 3. |
| 6 | Departments & tasks | On/off switch (default on). Tasks are pre-filled from saved defaults and can be adjusted for this game. |
| 7 | Send | Preview of the full WhatsApp message, with buttons to copy and to share. |

**Skip checklist:** a button on every guidance step that jumps straight to Seating. Iker can also tap the progress bar to jump to any step.

### Seat calculation

- Each vehicle has a **total seat count** (including the driver). Defaults: van 9, car 5. Some FC vans have 8 or 9 seats, so this must be editable per vehicle. Custom vehicles keep their user-defined count, as today.
- Headcount = players travelling + staff/coaches marked "coming" (excluding "arriving on their own").
- The step shows e.g. "28 people · 26 seats confirmed · need 2 more seats", along with a plain suggestion (1 car, or 1 more van). Today 3 vans are typical; growth to 4 must just work.
- The ITP bus is a remembered vehicle (name and seat count) that is pre-added to every new game.
- **Drivers (Iker's answer):** every vehicle, the ITP bus included, is driven by a travelling staff member. Any staff member can drive. *(Claude's reading: "staff" means any non-player — coaches and staff alike.)* Players never drive.
- So steps 3–4 check **two things**: enough seats, and **enough drivers** (staff "coming" ≥ number of vehicles). E.g. "28 people · 27 seats · 4 vans but only 3 staff coming: need 1 more driver". People arriving on their own do not count as drivers.
- Seating flags any vehicle without a driver; Send warns about it.

### Departments and tasks

- Default departments: **Coaching Staff, Marketing, Staff**. They can be added, renamed and removed.
- Each roster person (non-player) belongs to one department.
- Two kinds of task:
  - **Department task**: belongs to the whole department ("MARKETING: bring plastic chairs").
  - **Individual task**: belongs to one person ("Max: first-aid kit").
- Each department and each person has a saved **default task list**. A new game copies these in.
- Changes in a game apply **to that game only**. Each task has a **"Save as default"** option that writes it into the saved defaults (and removing a task offers the same for removal).
- If a person marked "not coming" has individual tasks, flag them so Iker can reassign them for that game.

### WhatsApp message

Builds on the existing `generateShareText()` output (game info, meeting point/time, per-vehicle list with drivers, per-vehicle meeting overrides) and adds a tasks section grouped by department and then by individual. People arriving on their own are listed. The tasks section is left out when departments are switched off. Formatting uses WhatsApp-friendly plain text with emoji section headers, in the same style as today.

## Persistent data

- **Roster** (global): name, role (player / coach / staff), department (non-players), trial flag not needed. Players, coaches and staff added once stay forever until deleted.
- **Settings** (global): contacts (Beddy, Jorge, plus any others), the "how to" text for each step, standing vehicles (ITP bus), departments, and default task lists.
- **Games**: each holds its own details, home/away, step progress and checkbox states, attendance, vehicles, seating, and per-game tasks.

**Contacts and "how to" text are editable in a Settings screen, not hard-coded.** This lets anyone keep the guidance current without editing code. It also keeps Beddy's and Jorge's personal phone numbers and emails out of the public repo. The app ships with the step instructions as sensible starting text and **empty contacts**, which Iker fills in on each device.

**Backup / restore:** export all data to a JSON file and import it again. This is the safety net against cleared browser storage, and the way to move data between Iker's phone and laptop.

**Existing data:** Iker's existing transport plans in `itp_transport_plans` should not be lost. On first run, people found in old plans are offered as a roster import (or imported directly, with duplicates removed by name). Old plans may be kept as past games if that is cheap; otherwise migrating the people is enough.

## Constraints

- Same stack as all ITP apps: vanilla JS, HTML, CSS, no build tools, no framework. Must run from GitHub Pages and from `file://` or a simple local server.
- **All storage goes through one data module** with a small, documented interface (e.g. get/save roster, settings, games). It is the only code that touches `localStorage`. Max will replace this module with calls to his database. A short `README`/`MERGE-NOTES.md` explains this.
- Touch-friendly: tap targets around 44px. Seating must work by tapping (e.g. tap a person, then tap a vehicle seat, or a picker), not only HTML5 drag-and-drop, which does not work on touch screens. Drag-and-drop can remain as a desktop extra.
- Look and feel follows the ITP apps: FC Köln red `#E3000F`, dark `#111`, the dark-to-red header gradient, Barlow / Barlow Condensed fonts.
- Sharing: use the Web Share API when available (phone share sheet → WhatsApp), with copy to clipboard always available.

## Left to the builder

- Exact screen layouts, components and wording of the starting "how to" text (based on the flow above).
- The seating interaction on touch, as long as it is fast with a finger.
- Data model details and storage keys, inside the one-module rule.
- How the games list shows status (e.g. "4 of 7 steps").
- File structure after removing Training (e.g. collapse to `app.js`/`data.js` plus modules for steps).

## Decisions made by Claude (Iker to confirm)

- Players default to "travelling" in step 4; only staff and coaches get the three-way answer.
- Seat counts include the driver; defaults are van 9, car 5.
- Contacts ship empty and live in on-device Settings, to keep personal data out of the public repo.
- Departments are on by default for each new game.
- Backup/restore via JSON file.
- **Games reference the live roster by id, plus a name snapshot.** Upcoming games pick up roster changes (a new player shows up automatically). Past games keep the names they had. Deleting someone from the roster never breaks a past game.
- **Restore replaces everything**, after a confirmation that says so. Before replacing, the app automatically downloads a backup of the current data, so nothing is silently lost. Merging two devices is out of scope; for now the phone is the main device.
- **Old Training data is left alone** in browser storage (not wiped). Only the code and UI are removed. It is harmless and avoids irreversible data loss.
- **Unconfirmed vehicles:** people can be seated in a vehicle before it is confirmed. Send shows a warning and the message marks it "(to be confirmed)". Removing a vehicle returns its people to "unseated".
- **Unseated people:** sending is allowed with a warning listing anyone travelling who has no seat.
- **Players get no tasks.** Tasks are for departments and their (non-player) members only.
