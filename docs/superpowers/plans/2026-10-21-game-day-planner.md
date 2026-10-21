# Game Day Planner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the two-tab ITP Planner with a phone-first, step-by-step Game Day Planner (persistent roster, seat/driver maths, departments & tasks, one WhatsApp message), with the Training planner removed.

**Architecture:** A rewrite of the UI on top of four pure, Node-testable modules: `store.js` (the only code touching `localStorage`; the swap point for Max's database), `model.js` (factories and defaults), `logic.js` (steps, travellers, seat/driver maths, tasks, migration), `share.js` (message text). UI modules render into one `<main>` with a hash router: games list → 7-step wizard, plus Roster and Settings screens. No build step; files load via `<script>` tags in order.

**Tech Stack:** Vanilla JS (ES2020), HTML, CSS. Tests: Node 24 built-in runner (`node --test tests/`), no dependencies. Visual checks: Playwright MCP at 390×844 and 1280×800.

**Spec:** `docs/superpowers/specs/2026-10-21-game-day-planner-design.md`

## Global Constraints

- Vanilla JS/HTML/CSS, no framework, no build tools, no npm dependencies. Must run from GitHub Pages, `file://`, and `npx serve`.
- Only `js/store.js` touches `localStorage`.
- Every pure module (`store`, `model`, `logic`, `share`) ends with `if (typeof module !== 'undefined') module.exports = X;` and gets its dependencies with `typeof module !== 'undefined' ? require('./x.js') : X` *inside* its IIFE, so it loads both in the browser and in Node.
- Storage keys: `gdp_roster_v1`, `gdp_settings_v1`, `gdp_games_v1`. Legacy key `itp_transport_plans` is read only, never written or deleted. Training keys are never touched.
- Colours: red `#E3000F`, dark `#111`, header gradient `linear-gradient(110deg, #111 0%, #2a0005 42%, #E3000F 100%)`. Fonts: Barlow Condensed (headings) + Barlow (body), already linked in `index.html`.
- Tap targets ≥ 44px. Layout works at 390px width; desktop is the same layout centred, `max-width: 560px`.
- No personal phone numbers or emails in the repo. Contacts ship as names only.
- All user text rendered into HTML goes through `esc()`. The WhatsApp message is plain text.
- App title everywhere: **Game Day Planner**; subtitle `1. FC Köln ITP`. "ITP" means International Talent Pathway.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Corrupt or missing storage** (bad JSON, `localStorage` throwing in private mode) → app loads with defaults instead of a blank page. Test: Task 1 `corrupt JSON returns defaults`, `throwing backend does not crash`.
2. **A roster person deleted while seated/assigned in an upcoming game** → they disappear from seating, attendance and the message; no `undefined` or blank names. Test: Task 2 `removed person is dropped from travellers and seats`, Task 3 `message skips removed people`.
3. **Seat count lowered below current occupants** (9 → 8 with 8 passengers) → overflow passengers return to unseated, the driver is kept. Test: Task 2 `setSeats trims overflow passengers`.
4. **Restoring a wrong file** (random JSON, another app's backup) → rejected with a message, current data unchanged. Test: Task 1 `importAll rejects foreign data and keeps current`.
5. **Switching a game from Away to Home (or back) mid-wizard** → the Keys step appears/disappears and the current step stays valid. Test: Task 2 `stepsFor toggles keys and clampStep keeps a valid step`.

---

## File Structure

```
index.html            # Shell: header, <main id="app">, bottom nav, sheet + toast containers, script tags
css/app.css           # Rewritten phone-first styles (old file replaced)
js/store.js           # Store — persistence only (swap point for Max)
js/model.js           # Model — factories, defaults, uid
js/logic.js           # Logic — pure rules
js/share.js           # Share — WhatsApp text
js/ui/core.js         # UI helpers: $, esc, toast, sheet, router, save scheduler
js/ui/games.js        # Games list + "New game" sheet
js/ui/wizard.js       # Wizard shell (progress bar, Next/Back, Skip) + steps details/keys/vans/attendance
js/ui/seating.js      # Seating step (tap-to-seat)
js/ui/tasks-send.js   # Departments & tasks step + Send step
js/ui/roster.js       # Roster screen
js/ui/settings.js     # Settings screen (contacts, how-to text, departments, ITP bus, backup/restore)
js/app.js             # Boot: load data, legacy migration, register routes
tests/helpers.js      # fakeStorage()
tests/*.test.js       # One per pure module
MERGE-NOTES.md        # For Max: the Store interface and what to replace
```

Deleted: `js/app-training.js`, `js/data-training.js`, `js/app-transport.js`, `js/data-transport.js`.

## Data shapes (shared by all tasks)

```js
// Person (roster)
{ id, name, role: 'player'|'coach'|'staff', departmentId: string|null, defaultTasks: string[] }
// Settings
{ departments: [{ id, name, defaultTasks: string[] }],
  contacts:    [{ id, name, role, phone: '', email: '' }],
  stepContacts: { keys: [contactId], vans: [contactId, ...] },
  howTo: { details, keys, vans, attendance, seating, tasks, send },   // strings
  standingVehicles: [{ id, name, type: 'van'|'car'|'custom', seats }] }
// Vehicle (in a game)
{ id, name, type, seats, confirmed: bool, driverId: string|null, passengerIds: string[],
  meetingPoint: '', meetingTime: '' }
// Task (in a game)
{ id, text, departmentId: string|null, personId: string|null, done: false }
// Game
{ id, date: 'YYYY-MM-DD', opponent, venue: 'home'|'away', kickoff, locationUrl,
  meetingPoint, meetingTime, step: StepId, checks: { keys: bool },
  attendance: { [personId]: 'coming'|'not'|'own' },   // coaches/staff only
  playersOut: string[],                               // players not travelling
  vehicles: Vehicle[], tasksOn: true, tasks: Task[],
  snapshot: { names: { [id]: name }, travellerIds: string[] },
  createdAt, updatedAt }
// StepId: 'details'|'keys'|'vans'|'attendance'|'seating'|'tasks'|'send'
```

Seat counts include the driver: passenger capacity is `seats - 1`. Every vehicle needs a driver who is a coach or staff member marked `coming`.

---

### Task 1: Store (persistence module) + test harness

**Files:**
- Create: `js/store.js`, `tests/helpers.js`, `tests/store.test.js`

**Interfaces:**
- Consumes: nothing. Store knows no defaults; `Model.withDefaults` (Task 2) fills them in.
- Produces (`Store`):
  - `use(backend)` — set the Storage-like backend (`getItem/setItem`); default `globalThis.localStorage` if present.
  - `getRoster() → Person[]`, `saveRoster(Person[])`
  - `getSettings() → Settings|null` (`null` when missing or corrupt), `saveSettings(Settings)`
  - `listGames() → Game[]` sorted by `date` descending, `getGame(id) → Game|null`, `saveGame(Game) → Game` (sets `updatedAt`, `createdAt` if missing), `deleteGame(id)`
  - `exportAll() → { app: 'game-day-planner', version: 1, exportedAt, roster, settings, games }`
  - `importAll(obj) → { ok: true } | { ok: false, error: string }` — replaces everything only if `obj.app === 'game-day-planner'` and `obj.version === 1` and `roster/settings/games` have the right types.
  - `readLegacyPlans() → object[]` — parsed `itp_transport_plans`, `[]` on error.

- [ ] **Step 1:** `tests/helpers.js` exports `fakeStorage()` — an in-memory `{ getItem, setItem, removeItem, _data }`.
- [ ] **Step 2: Write failing tests** in `tests/store.test.js`:
  - `roster round-trips`: `saveRoster([p])` then `getRoster()` deep-equals `[p]`.
  - `empty storage returns defaults`: `getRoster()` → `[]`, `listGames()` → `[]`, `getSettings()` → `null`.
  - `corrupt JSON returns defaults`: `_data.gdp_roster_v1 = '{bad'` → `getRoster()` → `[]`; same for settings → `null`.
  - `throwing backend does not crash`: backend whose `getItem`/`setItem` throw → `getSettings()` → `null`; `saveRoster([])` does not throw.
  - `saveGame sets timestamps and listGames sorts by date desc`.
  - `importAll rejects foreign data and keeps current`: after `saveRoster([p])`, `importAll({foo:1})` → `{ok:false}`, `getRoster()` still `[p]`.
  - `export then import round-trips`.
  - `legacy key is never written`: after all operations, `_data.itp_transport_plans` unchanged.
- [ ] **Step 3:** Run `node --test tests/` → FAIL (`Cannot find module '../js/store.js'`).
- [ ] **Step 4:** Implement `js/store.js` (IIFE `Store`; all reads in try/catch; writes in try/catch that `console.error` and return).
- [ ] **Step 5:** Run `node --test tests/` → all PASS.
- [ ] **Step 6:** Commit `feat: add Store persistence module with tests`.

### Task 2: Model + Logic (pure rules)

**Files:**
- Create: `js/model.js`, `js/logic.js`, `tests/logic.test.js`

**Interfaces:**
- Produces (`Model`):
  - `uid() → string`
  - `defaultSettings() → Settings` — departments `Coaching Staff`, `Marketing`, `Staff` (empty `defaultTasks`); contacts `{ name:'Beddy', role:'Facilities' }`, `{ name:'Jorge', role:'Fußballschule' }` with empty phone/email; `stepContacts.keys = [beddy]`, `stepContacts.vans = [jorge, beddy]`; `standingVehicles = [{ name:'ITP Bus', type:'van', seats:9 }]`; `howTo` starting text per step (copy below).
  - `withDefaults(settings|null) → Settings` — `defaultSettings()` with any saved top-level fields laid over it, and saved `howTo` keys laid over the default `howTo` (so new steps get text).
  - `createPerson(name, role, departmentId=null) → Person`
  - `createVehicle(type, name, seats) → Vehicle` — defaults van 9, car 5; `confirmed:false`.
  - `createGame({ date, opponent, venue }, settings, roster) → Game` — copies `standingVehicles` (ITP Bus `confirmed:true`), builds `tasks` from every department's `defaultTasks` and every coach/staff person's `defaultTasks`, `step:'details'`, `tasksOn:true`, all coaches/staff with no attendance entry.
- Produces (`Logic`):
  - `stepsFor(game) → StepId[]` — all seven, minus `keys` when `venue==='away'`.
  - `clampStep(game) → StepId` — `game.step` if in `stepsFor(game)`, else the next step after it in the full order that is present.
  - `isPast(game, today: 'YYYY-MM-DD') → bool`
  - `travellers(game, roster, today) → string[]` — if past and `snapshot.travellerIds` exists, the snapshot; else roster players not in `playersOut` + coaches/staff with attendance `coming`.
  - `refreshSnapshot(game, roster, today) → Game` — no-op when past; else sets `snapshot.names` for every id referenced in the game and `snapshot.travellerIds`, and drops ids not in the roster from vehicles, attendance, `playersOut` and person tasks (task becomes department-less → removed).
  - `nameOf(id, game, roster) → string` — roster name, else snapshot name, else `'(removed)'`.
  - `seatSummary(game, roster, today) → { people, seatsConfirmed, seatsTotal, seatsShort, drivers, vehicles, driversShort, suggestion }` — `people = travellers.length`; `drivers` = coaches/staff `coming`; `seatsShort = max(0, people - seatsConfirmed)`; `driversShort = max(0, vehicles - drivers)`; `suggestion`: `''` if nothing short, `'Add 1 car or 1 more van'` if `0 < seatsShort ≤ 4`, else `` `Add ${Math.ceil(seatsShort/9)} more van(s)` ``, then append `` ` · need ${driversShort} more driver(s)` `` when drivers are short.
  - `unseated(game, roster, today) → string[]` — travellers not driver/passenger of any vehicle.
  - `seat(game, personId, vehicleId, asDriver) → { ok, error? }` — removes the person from any other seat first; refuses when full (`'Van is full'`) or when `asDriver` and the person is a player (`'Players cannot drive'`).
  - `unseat(game, personId)`
  - `setSeats(game, vehicleId, seats)` — passengers beyond `seats-1` (from the end) are unseated; driver kept.
  - `removeVehicle(game, vehicleId)`
  - `flaggedTasks(game) → Task[]` — person tasks whose person has attendance `not`.
  - `saveTaskAsDefault(task, settings, roster) → { settings, roster }` / `removeTaskDefault(task, settings, roster) → { settings, roster }` — add/remove `task.text` in the owning department's or person's `defaultTasks` (no duplicates). Pure: returns new objects.
  - `peopleFromLegacy(plans, roster) → Person[]` — every `{name, role}` in `plans[].people`, trimmed, deduped case-insensitively against each other and the existing roster; `departmentId` `null`.

How-to starting text (exact copy):
- details: `Fill in the opponent, kick-off and location. The meeting point and time go to everyone in the message.`
- keys: `Home game at Efferen: ask Beddy for the keys a few days before.`
- vans: `The ITP Bus is always available. Ask Jorge if Fußballschule vans are free; if not, ask Beddy. Add each vehicle with its seats and tick it when confirmed.`
- attendance: `Ask in the staff WhatsApp group who is coming, who is not, and who is getting there on their own. Every vehicle needs a staff driver.`
- seating: `Tap a person, then tap a seat. Start with the drivers.`
- tasks: `These tasks come from the saved defaults. Change them for this game only, or save a change as the new default.`
- send: `Check the warnings, then share the message in the staff WhatsApp group.`

- [ ] **Step 1: Write failing tests** in `tests/logic.test.js` (fixtures: 20 players, 2 coaches, 3 staff in departments; `today='2026-10-21'`; game date `'2026-10-25'`):
  - `withDefaults fills missing fields`: `withDefaults(null).departments.map(d=>d.name)` → `['Coaching Staff','Marketing','Staff']`; `withDefaults({ howTo:{ vans:'X' } })` → `howTo.vans==='X'` and `howTo.keys` is the default text.
  - `createGame copies ITP Bus confirmed and default tasks`: one vehicle `ITP Bus`, 9 seats, `confirmed:true`; a department default `'Plastic chairs'` and a person default `'First-aid kit'` both appear in `tasks` with the right owner.
  - `stepsFor toggles keys and clampStep keeps a valid step`: home → 7 steps incl. `keys`; away → 6; game at `step:'keys'` switched to away → `clampStep` → `'vans'`.
  - `seatSummary counts seats and drivers`: 20 players + 3 coming staff/coaches, vehicles 9 (confirmed) + 9 (confirmed) + 8 (unconfirmed) → `people:23, seatsConfirmed:18, seatsTotal:26, seatsShort:5, drivers:3, vehicles:3, driversShort:0`, `suggestion:'Add 1 more van(s)'`.
  - `seatSummary flags missing drivers`: 4 vehicles, 3 drivers → `driversShort:1`, suggestion contains `'need 1 more driver(s)'`.
  - `own and not coming are not travellers or drivers`.
  - `players in playersOut are not travellers`.
  - `seat refuses player as driver and full vehicle`.
  - `setSeats trims overflow passengers`: 8 passengers in a 9-seater, `setSeats(…, 8)` → 7 passengers, last one unseated, driver kept.
  - `removed person is dropped from travellers and seats`: seat a coach as driver, delete them from roster, `refreshSnapshot` → `driverId:null`, not in `travellers`.
  - `past game keeps snapshot names and travellers`: snapshot taken, person renamed in roster, game date `'2026-10-01'` → `travellers` unchanged and `nameOf` returns old name for removed person.
  - `flaggedTasks lists tasks of people not coming`.
  - `saveTaskAsDefault adds once, removeTaskDefault removes`.
  - `peopleFromLegacy dedupes by name, ignores existing roster`: legacy `[' Ana ', 'ana', 'Ben']` with roster `['Ben']` → one new person `'Ana'`.
- [ ] **Step 2:** `node --test tests/` → FAIL.
- [ ] **Step 3:** Implement `js/model.js` then `js/logic.js`.
- [ ] **Step 4:** `node --test tests/` → all PASS.
- [ ] **Step 5:** Commit `feat: add game day model and logic with tests`.

### Task 3: Share (WhatsApp message)

**Files:**
- Create: `js/share.js`, `tests/share.test.js`

**Interfaces:**
- Consumes: `Logic.travellers`, `Logic.nameOf`, `Logic.unseated`.
- Produces (`Share`):
  - `buildMessage(game, roster, settings, today) → string`
  - `warnings(game, roster, today) → string[]` — in order: unseated travellers (`'Not seated: A, B'`), vehicles without driver (`'No driver: Van 2'`), unconfirmed vehicles (`'Not confirmed: Van 3'`), seat/driver shortage (`seatSummary.suggestion`), flagged tasks (`'Tasks of people not coming: …'`).

Message layout (keeps today's style from the old `generateShareText()` in `js/app-transport.js` at commit `1a0d767`):
```
⚽ *ITP Game Day — <date>* (Home|Away)
🆚 vs. <opponent>
⏰ Kick-off: <kickoff>
📍 <locationUrl>
📍 Meeting: <time> at <point>

🚐 *<vehicle name>*[ (to be confirmed)]
   📍 <override time> at <override point>      (only if set)
   🚗 Driver: <name|(empty)>
   👥 <passengers comma-separated>

🚶 *On their own:* <names>                     (only if any)
⚠️ *Not seated:* <names>                       (only if any)

📋 *TASKS*                                     (only if tasksOn and tasks exist)
*<DEPARTMENT NAME UPPERCASE>:* <task>, <task>
*<Person name>:* <task>, <task>
```
Lines with empty values are omitted. Vehicle icon: van 🚐, car 🚗, custom 🚌.

- [ ] **Step 1: Write failing tests** in `tests/share.test.js`:
  - `message has header, vehicles and tasks` — contains `'(Away)'`, `'*ITP Bus*'`, `'Driver: '`, `'*MARKETING:* Plastic chairs'`.
  - `tasks section omitted when tasksOn is false`.
  - `unconfirmed vehicle marked` — `'(to be confirmed)'`.
  - `message skips removed people` — no `'undefined'` and no `'(removed)'` in passengers after a seated person is deleted and `refreshSnapshot` ran.
  - `names kept verbatim` — a person named `'Müller <b>'` appears exactly as typed.
  - `warnings lists unseated, no driver, unconfirmed`.
- [ ] **Step 2:** `node --test tests/` → FAIL.
- [ ] **Step 3:** Implement `js/share.js`.
- [ ] **Step 4:** `node --test tests/` → all PASS.
- [ ] **Step 5:** Commit `feat: add WhatsApp message builder with tests`.

### Task 4: App shell, games list, Training removal

**Files:**
- Delete: `js/app-training.js`, `js/data-training.js`, `js/app-transport.js`, `js/data-transport.js`
- Rewrite: `index.html`, `css/app.css`
- Create: `js/ui/core.js`, `js/ui/games.js`, `js/app.js`

**Interfaces:**
- Produces (`UI`, in `core.js`):
  - `$(sel, root?)`, `esc(str)`, `toast(msg)`, `openSheet(html) → HTMLElement`, `closeSheet()`
  - `route(name, renderFn)`; `go(hash)`; hashes: `#/` (games), `#/game/<id>/<step>`, `#/roster`, `#/settings`
  - `state` = `{ roster, settings: Model.withDefaults(Store.getSettings()), today }` loaded at boot; `saveRoster()`, `saveSettings()`, `saveGame(game)` — `saveGame` runs `Logic.refreshSnapshot` then `Store.saveGame` (debounced 300ms per game id).
- Produces (`app.js`): boot on `DOMContentLoaded`: load state; if roster empty and `Store.readLegacyPlans()` has people, add `Logic.peopleFromLegacy(...)` to roster, save, toast `'Imported N people from your old plans'`; start router.

Shell: sticky header with gradient, title `Game Day Planner`, subtitle `1. FC Köln ITP`; bottom nav (padding for `env(safe-area-inset-bottom)`) with **Games · Roster · Settings**. Games list: "New game" button opening a sheet (date, opponent, Home/Away segmented control) → `Model.createGame` → go to its `details` step. List shows upcoming (date ≥ today, ascending) then "Past" (descending); each row: date, `vs opponent`, Home/Away pill, `step N of M` progress; long-press not used — a `⋯` button offers Delete with an in-page confirm row (no `confirm()`).

- [ ] **Step 1:** Delete the four old JS files; replace `index.html` and `css/app.css`; create `core.js`, `games.js`, `app.js` (wizard route can render a placeholder until Task 5).
- [ ] **Step 2:** `node --test tests/` → still PASS.
- [ ] **Step 3:** Serve with `npx serve -l 8083 .` and check with Playwright at 390×844: no console errors; no element containing `Training`; header reads `Game Day Planner`; create a home game vs `Test FC` → it appears in the list; reload → still there.
- [ ] **Step 4:** With localStorage pre-seeded `itp_transport_plans = [{"people":[{"name":"Ana","role":"coach"}]}]` and empty `gdp_*`, reload → Roster has `Ana`, toast shown, `itp_transport_plans` unchanged.
- [ ] **Step 5:** Commit `feat: Game Day Planner shell and games list; remove Training planner`.

### Task 5: Wizard shell + Details, Keys, Vans, Who's coming

**Files:**
- Create: `js/ui/wizard.js`
- Modify: `css/app.css`

**Interfaces:**
- Consumes: `Logic.stepsFor`, `Logic.clampStep`, `Logic.seatSummary`, `Model.createVehicle`, `Logic.setSeats`, `Logic.removeVehicle`, `UI.*`.
- Produces: `Wizard.render(game, stepId)`; `Wizard.registerStep(id, { title, render(container, game), ready?(game) })` — Seating, Tasks and Send register through this in Tasks 6–7.

Shell per screen: game line (`Sat 25 Oct · Away · vs X`), progress bar of `stepsFor(game)` (tappable segments jump to that step), `Step N of M`, title, how-to box (`settings.howTo[step]`), contact cards for `settings.stepContacts[step]` (Call `tel:`, WhatsApp `https://wa.me/<digits>`, Email `mailto:`; a card whose contact has no phone/email shows `Add number in Settings` linking to `#/settings`), step body, bottom bar: **Back**, **Skip checklist** (on details/keys/vans/attendance; jumps to `seating`), **Next** (on `send`: none). Current step saved in `game.step`.

Step bodies:
- **details:** opponent, date, kick-off, location URL, meeting point, meeting time, Home/Away segmented control (changing it re-runs `clampStep`).
- **keys:** checkbox "Keys arranged" → `checks.keys`.
- **vans:** seat summary banner (`people · seatsConfirmed confirmed seats` + suggestion, red when short, green when OK); vehicle rows: name (editable), seats stepper (−/+, min 2), Confirmed checkbox, delete. Buttons: `+ Van (9)`, `+ Car (5)`, `+ Other` (name + seats).
- **attendance:** same banner; coaches/staff list with a three-way segmented control `Coming · Not · Own way` per person (unset shown as all-off); players list collapsed under `Players travelling (N)` with tap-to-toggle out.

- [ ] **Step 1:** Implement `wizard.js` and styles.
- [ ] **Step 2:** Playwright at 390×844 on a home game: progress shows 7 segments; switch to Away on details → 6 segments, Keys gone. On vans add a car and set ITP Bus to 8 seats → banner numbers update. On attendance mark 2 staff `Coming` with 3 vehicles → banner says `need 1 more driver(s)`. Skip checklist → lands on step `seating`. All buttons ≥ 44px tall (check `getBoundingClientRect`).
- [ ] **Step 3:** Commit `feat: wizard with details, keys, vans and attendance steps`.

### Task 6: Seating step (tap-to-seat)

**Files:**
- Create: `js/ui/seating.js`
- Modify: `css/app.css`, `index.html` (script tag)

**Interfaces:**
- Consumes: `Logic.unseated`, `Logic.seat`, `Logic.unseat`, `Logic.nameOf`, `Wizard.registerStep`.

Layout: "Unseated" chip strip at top (sticky), colour by role (player / coach / staff). Below, one card per vehicle: header `name · used/seats` (+ `to be confirmed` tag), a driver slot then `seats-1` passenger slots. Interaction: tap a chip to select it (highlighted) → tap an empty slot to seat (driver slot refuses players with toast `'Players cannot drive'`); tap an occupied slot → sheet with `Move` (selects them) and `Unseat`. Vehicle header `⋯` → sheet to set meeting point/time override. Cards without a driver show a red `No driver` tag.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Playwright at 390×844: seat a coach as driver and 3 players in ITP Bus → counts `4/9`; try a player in a driver slot → toast; unseat one → back in strip; remove that coach from `gdp_roster_v1` with `browser_evaluate` and reload the game → slot empty, no `undefined` text.
- [ ] **Step 3:** Commit `feat: touch-friendly seating step`.

### Task 7: Departments & tasks step + Send step

**Files:**
- Create: `js/ui/tasks-send.js`
- Modify: `css/app.css`, `index.html`

**Interfaces:**
- Consumes: `Logic.flaggedTasks`, `Logic.saveTaskAsDefault`, `Logic.removeTaskDefault`, `Share.buildMessage`, `Share.warnings`, `UI.saveSettings/saveRoster`.

- **tasks:** toggle `Include tasks in the plan` (`game.tasksOn`). When on: a group per department (header = department name), its department tasks, then its members with their individual tasks. Each task row: text (tap to edit), `⋯` menu → `Save as default` / `Remove` (on remove, a second option `Also remove from defaults` when it is a default). Add row per group and per person. Flagged tasks (person not coming) show an amber `Not coming` tag and a `Reassign` picker (any coming staff/coach in any department).
- **send:** warnings list (amber box, from `Share.warnings`; hidden when empty), message preview in a monospace pre, buttons **Share** (`navigator.share({ text })` when available) and **Copy** (`navigator.clipboard.writeText`, fallback: select the preview text). Toast `Copied`.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Playwright at 390×844: add `Plastic chairs` to Marketing, Save as default → create a new game → task is pre-filled. Mark that staff `Not` → task flagged on tasks step and listed in Send warnings. Turn tasks off → preview has no `TASKS`. Copy → clipboard (grant permission in Playwright) equals preview text.
- [ ] **Step 3:** Commit `feat: departments, tasks and send steps`.

### Task 8: Roster + Settings (with backup/restore) + merge notes

**Files:**
- Create: `js/ui/roster.js`, `js/ui/settings.js`, `MERGE-NOTES.md`
- Modify: `css/app.css`, `index.html`

**Interfaces:**
- Consumes: `Store.exportAll`, `Store.importAll`, `UI.state`, `Model.createPerson`.

- **Roster:** segmented filter `Players · Coaches · Staff`; add row (name, role, department for non-players); each person row → sheet to rename, change role/department, edit default tasks, delete (in-page confirm).
- **Settings:** sections — Contacts (name, role, phone, email; add/remove); Step contacts (which contacts show on Keys and Vans); How-to text per step (textareas, `Reset to default`); Departments (add/rename/delete — delete only when no person is in it, else explain); Standing vehicles (ITP Bus name/seats; add/remove); Backup: `Download backup` (Blob + `<a download>` named `game-day-planner-backup-YYYY-MM-DD.json`) and `Restore from file` (file input → parse → in-page confirm "This replaces all games, roster and settings on this device" → first downloads a backup of current data, then `Store.importAll`; on `ok:false` show the error and change nothing).
- **MERGE-NOTES.md:** one page for Max: the `Store` interface list from Task 1 with data shapes, "replace `js/store.js` with your database calls; nothing else touches storage", where the roster comes from today and that it should come from the player database after the merge, and that contacts live in settings, not code.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Playwright: add a coach with default task → new game pre-fills it; edit vans how-to text → shown on vans step; add Beddy phone `+49 151 0000000` → Call/WhatsApp buttons appear on Keys step; Download backup → file saved; Restore an invalid JSON file → error shown, games still listed; Restore the saved backup → data identical.
- [ ] **Step 3:** `node --test tests/` → PASS; `git grep -nE "\+49|@fc\.de"` → no matches.
- [ ] **Step 4:** Commit `feat: roster, settings, backup/restore and merge notes`.

### Task 9: Final pass

- [ ] **Step 1:** Playwright full run at 390×844 and 1280×800: new away game → all steps → message preview correct; no console errors; no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`).
- [ ] **Step 2:** Open `index.html` via `file://` → app boots and a game can be created.
- [ ] **Step 3:** Update `README`-style section at top of `MERGE-NOTES.md` with how to run tests (`node --test tests/`) and serve locally.
- [ ] **Step 4:** Commit `chore: final checks`. Do not push; ask Iker first.
