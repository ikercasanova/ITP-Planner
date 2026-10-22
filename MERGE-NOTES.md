# Merge notes for Max


## Run and test

- Serve locally: `npx serve .` (then open the printed URL), or just open `index.html` directly (file:// works).
- Unit tests (Node, no dependencies): `node --test tests/*.test.js`

Game Day Planner is vanilla JS with no build step. All persistence goes through one file, `js/store.js`.
**Replace `js/store.js` with your database calls; nothing else touches storage.** Keep the function names and return shapes below and the rest of the app works unchanged.

## Store interface

| Function | Returns / does |
|---|---|
| `getRoster()` | `Person[]` |
| `saveRoster(list)` | replaces the whole roster |
| `getSettings()` | `Settings` object, or `null` if never saved (the UI fills in defaults via `Model.withDefaults`) |
| `saveSettings(settings)` | replaces settings |
| `listGames()` | `Game[]`, newest date first |
| `getGame(id)` | `Game` or `null` |
| `saveGame(game)` | upsert by `id`; sets `createdAt` / `updatedAt`; returns the saved game |
| `deleteGame(id)` | removes the game |
| `exportAll()` | `{ app: 'game-day-planner', version: 1, exportedAt, roster, settings, games }` |
| `importAll(obj)` | validates and replaces everything; returns `{ ok: true }` or `{ ok: false, error }` |
| `readLegacyPlans()` | old Transport Planner plans (read only; can return `[]` after the merge) |
| `use(backend)` | test hook for an in-memory backend |

Current implementation uses `localStorage` keys `gdp_roster_v1`, `gdp_settings_v1`, `gdp_games_v1`. If your database is async, make the UI await these calls (they are synchronous today).

## Data shapes

```js
Person   { id, name, role: 'player'|'coach'|'staff', departmentId: string|null, defaultTasks: string[] }
Settings { departments: [{ id, name, defaultTasks: string[] }],
           contacts:    [{ id, name, role, phone, email }],
           stepContacts: { keys: [contactId], vans: [contactId, ...] },
           howTo: { details, keys, vans, attendance, seating, tasks, send },
           standingVehicles: [{ id, name, type: 'van'|'car'|'custom', seats }],
           places: [{ id, name, url }], homePlaceId: string|null, legacyImported }
Vehicle  { id, name, type, seats, confirmed, driverId, passengerIds: string[], meetingPoint, meetingTime }
Task     { id, text, departmentId: string|null, personId: string|null, done }
Game     { id, date: 'YYYY-MM-DD', opponent, venue: 'home'|'away', kickoff, locationUrl, locationName,
           meetingPoint, meetingTime, step, checks: { keys }, attendance: { [personId]: 'coming'|'not'|'own' },
           playersOut: string[], vehicles: Vehicle[], tasksOn, tasks: Task[],
           snapshot: { names: { [id]: name }, travellerIds: string[] }, createdAt, updatedAt }
```

Seat counts include the driver (passenger capacity = seats - 1). Every vehicle needs a coach or staff driver marked `coming`.

## Roster

Today the roster is entered by hand on the Roster tab (and stored with `saveRoster`). After the merge it should come from the player database: have `getRoster()` map your player/staff records to `Person` (`id`, `name`, `role`, plus `departmentId` and `defaultTasks` for coaches and staff). Keep `id` stable, because games reference people by id. Games keep a `snapshot.names` copy so past games still show names if someone leaves.

## Contacts

Contacts (phone, email, which ones show on the Keys and Vans steps) live in `Settings.contacts` / `Settings.stepContacts`, editable in the Settings tab. They are not in code, and no real phone number or email is in the repo.

## Other

- The one-time import of people from the old Transport Planner is guarded by `settings.legacyImported` (saved with settings). Once set it never re-runs, even if the roster is later emptied. After the merge you can drop the legacy import in `js/app.js` and `readLegacyPlans`.
- `Model.loadSettings(Store)` persists the generated default settings on first run so department/contact ids stay stable.

- Backup and restore (Settings tab) use `exportAll` / `importAll`.
- Pure modules (`store`, `model`, `logic`, `share`) also load in Node; tests: `node --test tests/*.test.js`.
