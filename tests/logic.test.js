const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Logic = require('../js/logic.js');

const TODAY = '2026-10-21';

function fixtures() {
  const settings = Model.defaultSettings();
  const [coachingDept, marketingDept, staffDept] = settings.departments;
  const roster = [];
  for (let i = 1; i <= 20; i++) roster.push(Model.createPerson('Player ' + i, 'player'));
  const coaches = [
    Model.createPerson('Coach A', 'coach', coachingDept.id),
    Model.createPerson('Coach B', 'coach', coachingDept.id)
  ];
  const staff = [
    Model.createPerson('Staff A', 'staff', staffDept.id),
    Model.createPerson('Staff B', 'staff', marketingDept.id),
    Model.createPerson('Staff C', 'staff', staffDept.id)
  ];
  roster.push(...coaches, ...staff);
  return { settings, roster, players: roster.slice(0, 20), coaches, staff, depts: settings.departments };
}

function newGame(f) {
  return Model.createGame({ date: '2026-10-25', opponent: 'FC X', venue: 'home' }, f.settings, f.roster);
}

function coming(g, people) {
  people.forEach(p => { g.attendance[p.id] = 'coming'; });
}

test('withDefaults fills missing fields', () => {
  assert.deepEqual(Model.withDefaults(null).departments.map(d => d.name), ['Coaching Staff', 'Marketing', 'Staff']);
  const s = Model.withDefaults({ howTo: { vans: 'X' } });
  assert.equal(s.howTo.vans, 'X');
  assert.equal(s.howTo.keys, Model.defaultSettings().howTo.keys);
});

test('createGame copies ITP Bus confirmed and default tasks', () => {
  const f = fixtures();
  f.depts[1].defaultTasks = ['Plastic chairs'];
  f.coaches[0].defaultTasks = ['First-aid kit'];
  const g = newGame(f);
  assert.equal(g.vehicles.length, 1);
  assert.equal(g.vehicles[0].name, 'ITP Bus');
  assert.equal(g.vehicles[0].seats, 9);
  assert.equal(g.vehicles[0].confirmed, true);
  assert.equal(g.step, 'details');
  assert.equal(g.tasksOn, true);
  const chairs = g.tasks.find(t => t.text === 'Plastic chairs');
  assert.equal(chairs.departmentId, f.depts[1].id);
  assert.equal(chairs.personId, null);
  const kit = g.tasks.find(t => t.text === 'First-aid kit');
  assert.equal(kit.personId, f.coaches[0].id);
  assert.deepEqual(g.attendance, {});
});

test('stepsFor toggles keys and clampStep keeps a valid step', () => {
  const f = fixtures();
  const g = newGame(f);
  assert.equal(Logic.stepsFor(g).length, 7);
  assert.ok(Logic.stepsFor(g).includes('keys'));
  g.step = 'keys';
  g.venue = 'away';
  assert.equal(Logic.stepsFor(g).length, 6);
  assert.equal(Logic.clampStep(g), 'vans');
  g.step = 'seating';
  assert.equal(Logic.clampStep(g), 'seating');
});

test('seatSummary counts seats and drivers', () => {
  const f = fixtures();
  const g = newGame(f);
  coming(g, [f.coaches[0], f.coaches[1], f.staff[0]]);
  const v2 = Model.createVehicle('van', 'Van 2', 9);
  v2.confirmed = true;
  g.vehicles.push(v2, Model.createVehicle('van', 'Van 3', 8));
  const s = Logic.seatSummary(g, f.roster, TODAY);
  assert.equal(s.people, 23);
  assert.equal(s.seatsConfirmed, 18);
  assert.equal(s.seatsTotal, 26);
  assert.equal(s.seatsShort, 5);
  assert.equal(s.drivers, 3);
  assert.equal(s.vehicles, 3);
  assert.equal(s.driversShort, 0);
  assert.equal(s.suggestion, 'Add 1 car or 1 more van');
});

test('seatSummary flags missing drivers', () => {
  const f = fixtures();
  const g = newGame(f);
  coming(g, [f.coaches[0], f.coaches[1], f.staff[0]]);
  for (let i = 0; i < 3; i++) g.vehicles.push(Model.createVehicle('van', 'V' + i, 9));
  const s = Logic.seatSummary(g, f.roster, TODAY);
  assert.equal(s.vehicles, 4);
  assert.equal(s.drivers, 3);
  assert.equal(s.driversShort, 1);
  assert.ok(s.suggestion.includes('need 1 more driver(s)'));
});

test('own and not coming are not travellers or drivers', () => {
  const f = fixtures();
  const g = newGame(f);
  g.attendance[f.coaches[0].id] = 'coming';
  g.attendance[f.coaches[1].id] = 'own';
  g.attendance[f.staff[0].id] = 'not';
  const t = Logic.travellers(g, f.roster, TODAY);
  assert.ok(t.includes(f.coaches[0].id));
  assert.ok(!t.includes(f.coaches[1].id));
  assert.ok(!t.includes(f.staff[0].id));
  assert.ok(!t.includes(f.staff[1].id));
  assert.equal(Logic.seatSummary(g, f.roster, TODAY).drivers, 1);
});

test('players in playersOut are not travellers', () => {
  const f = fixtures();
  const g = newGame(f);
  g.playersOut = [f.players[0].id];
  const t = Logic.travellers(g, f.roster, TODAY);
  assert.equal(t.length, 19);
  assert.ok(!t.includes(f.players[0].id));
});

test('seat refuses player as driver and full vehicle', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  assert.deepEqual(Logic.seat(g, f.players[0].id, v.id, true, f.roster), { ok: false, error: 'Players cannot drive' });
  assert.equal(Logic.seat(g, f.coaches[0].id, v.id, true, f.roster).ok, true);
  for (let i = 0; i < 8; i++) assert.equal(Logic.seat(g, f.players[i].id, v.id, false, f.roster).ok, true);
  assert.deepEqual(Logic.seat(g, f.players[8].id, v.id, false, f.roster), { ok: false, error: 'Van is full' });
  const v2 = Model.createVehicle('van', 'V2', 9);
  g.vehicles.push(v2);
  Logic.seat(g, f.players[0].id, v2.id, false, f.roster);
  assert.ok(!v.passengerIds.includes(f.players[0].id));
  assert.ok(v2.passengerIds.includes(f.players[0].id));
});

test('setSeats trims overflow passengers', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  for (let i = 0; i < 8; i++) Logic.seat(g, f.players[i].id, v.id, false, f.roster);
  Logic.setSeats(g, v.id, 8);
  assert.equal(v.seats, 8);
  assert.equal(v.passengerIds.length, 7);
  assert.ok(!v.passengerIds.includes(f.players[7].id));
  assert.equal(v.driverId, f.coaches[0].id);
});

test('removed person is dropped from travellers and seats', () => {
  const f = fixtures();
  f.coaches[0].defaultTasks = ['First-aid kit'];
  const g = newGame(f);
  coming(g, [...f.coaches, ...f.staff]);
  g.playersOut = [f.players[1].id];
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  Logic.seat(g, f.players[0].id, v.id, false, f.roster);
  Logic.refreshSnapshot(g, f.roster, TODAY);
  const goneDriver = f.coaches[0];
  const gonePassenger = f.players[0];
  const gonePlayerOut = f.players[1];
  const roster = f.roster.filter(p => ![goneDriver.id, gonePassenger.id, gonePlayerOut.id].includes(p.id));
  Logic.refreshSnapshot(g, roster, TODAY);
  assert.equal(v.driverId, null);
  assert.ok(!v.passengerIds.includes(gonePassenger.id));
  assert.ok(!g.playersOut.includes(gonePlayerOut.id));
  assert.ok(!g.tasks.some(t => t.personId === goneDriver.id));
  assert.ok(!Logic.travellers(g, roster, TODAY).includes(goneDriver.id));
  assert.ok(!(goneDriver.id in g.attendance));
  assert.equal(g.snapshot.names[goneDriver.id], 'Coach A');
  assert.equal(Logic.nameOf(goneDriver.id, g, roster), 'Coach A');
});

test('seating a second driver unseats the first', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  assert.equal(Logic.seat(g, f.coaches[1].id, v.id, true, f.roster).ok, true);
  assert.equal(v.driverId, f.coaches[1].id);
  assert.ok(!v.passengerIds.includes(f.coaches[0].id));
  coming(g, f.coaches);
  assert.ok(Logic.unseated(g, f.roster, TODAY).includes(f.coaches[0].id));
});

test('driver swap works in a full van', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  for (let i = 0; i < 8; i++) Logic.seat(g, f.players[i].id, v.id, false, f.roster);
  assert.equal(Logic.seat(g, f.coaches[1].id, v.id, true, f.roster).ok, true);
  assert.equal(v.driverId, f.coaches[1].id);
  assert.equal(v.passengerIds.length, 8);
});

test('passenger promoted to driver is not double-counted', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  Logic.seat(g, f.staff[0].id, v.id, false, f.roster);
  assert.equal(Logic.seat(g, f.staff[0].id, v.id, true, f.roster).ok, true);
  assert.equal(v.driverId, f.staff[0].id);
  assert.ok(!v.passengerIds.includes(f.staff[0].id));
  assert.ok(!v.passengerIds.includes(f.coaches[0].id));
});

test('passengers are capped at seats-1 even with no driver', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  for (let i = 0; i < 8; i++) assert.equal(Logic.seat(g, f.players[i].id, v.id, false, f.roster).ok, true);
  assert.deepEqual(Logic.seat(g, f.players[8].id, v.id, false, f.roster), { ok: false, error: 'Van is full' });
  assert.equal(v.passengerIds.length, 8);
});

test('driver seating requires a roster', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  assert.deepEqual(Logic.seat(g, f.players[0].id, v.id, true), { ok: false, error: 'Roster required' });
  assert.equal(v.driverId, null);
});

test('past game keeps snapshot names and travellers', () => {
  const f = fixtures();
  const g = newGame(f);
  coming(g, [...f.coaches, ...f.staff]);
  Logic.seat(g, f.coaches[0].id, g.vehicles[0].id, true, f.roster);
  Logic.refreshSnapshot(g, f.roster, TODAY);
  const before = Logic.travellers(g, f.roster, TODAY).slice();
  g.date = '2026-10-01';
  const roster2 = f.roster
    .filter(p => p.id !== f.coaches[0].id)
    .map(p => (p.id === f.staff[0].id ? { ...p, name: 'Renamed' } : p));
  Logic.refreshSnapshot(g, roster2, TODAY); // no-op when past
  assert.deepEqual(Logic.travellers(g, roster2, TODAY), before);
  assert.equal(Logic.nameOf(f.coaches[0].id, g, roster2), 'Coach A');
  assert.equal(Logic.nameOf('nope', g, roster2), '(removed)');
});

test('flaggedTasks lists tasks of people not coming', () => {
  const f = fixtures();
  f.coaches[0].defaultTasks = ['First-aid kit'];
  f.coaches[1].defaultTasks = ['Balls'];
  const g = newGame(f);
  g.attendance[f.coaches[0].id] = 'not';
  g.attendance[f.coaches[1].id] = 'coming';
  assert.deepEqual(Logic.flaggedTasks(g).map(t => t.text), ['First-aid kit']);
});

test('saveTaskAsDefault adds once, removeTaskDefault removes', () => {
  const f = fixtures();
  const deptTask = { id: 't1', text: 'Cones', departmentId: f.depts[0].id, personId: null, done: false };
  const personTask = { id: 't2', text: 'Kit', departmentId: null, personId: f.staff[0].id, done: false };
  let r = Logic.saveTaskAsDefault(deptTask, f.settings, f.roster);
  r = Logic.saveTaskAsDefault(deptTask, r.settings, r.roster);
  assert.deepEqual(r.settings.departments[0].defaultTasks, ['Cones']);
  assert.deepEqual(f.settings.departments[0].defaultTasks, []);
  r = Logic.saveTaskAsDefault(personTask, r.settings, r.roster);
  assert.deepEqual(r.roster.find(p => p.id === f.staff[0].id).defaultTasks, ['Kit']);
  r = Logic.removeTaskDefault(deptTask, r.settings, r.roster);
  r = Logic.removeTaskDefault(personTask, r.settings, r.roster);
  assert.deepEqual(r.settings.departments[0].defaultTasks, []);
  assert.deepEqual(r.roster.find(p => p.id === f.staff[0].id).defaultTasks, []);
});

test('peopleFromLegacy dedupes by name, ignores existing roster', () => {
  const roster = [Model.createPerson('Ben', 'player')];
  const plans = [{ people: [
    { name: ' Ana ', role: 'player' }, { name: 'ana', role: 'player' }, { name: 'Ben', role: 'player' }
  ] }];
  const out = Logic.peopleFromLegacy(plans, roster);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'Ana');
  assert.equal(out[0].departmentId, null);
});

// ---- final review fixes ----
function seatedSetOf(g) {
  const s = new Set();
  g.vehicles.forEach(v => { if (v.driverId) s.add(v.driverId); v.passengerIds.forEach(id => s.add(id)); });
  return s;
}

test('coach switched to not coming is unseated everywhere and the message agrees', () => {
  const Share = require('../js/share.js');
  const f = fixtures();
  const g = newGame(f);
  coming(g, [f.coaches[0], f.coaches[1]]);
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  Logic.seat(g, f.coaches[1].id, v.id, false, f.roster);
  g.attendance[f.coaches[0].id] = 'not';
  g.attendance[f.coaches[1].id] = 'own';
  Logic.refreshSnapshot(g, f.roster, TODAY);
  assert.equal(v.driverId, null);
  assert.ok(!v.passengerIds.includes(f.coaches[1].id));
  assert.ok(!seatedSetOf(g).has(f.coaches[0].id));
  const msg = Share.buildMessage(g, f.roster, f.settings, TODAY);
  assert.ok(!msg.includes('Driver: Coach A'));
  assert.ok(msg.includes('Driver: (empty)'));
  assert.ok(Share.warnings(g, f.roster, TODAY).some(w => w.startsWith('No driver')));
  assert.equal(Logic.seatSummary(g, f.roster, TODAY).people, Logic.travellers(g, f.roster, TODAY).length);
  assert.ok(!Logic.unseated(g, f.roster, TODAY).includes(f.coaches[0].id));
});

test('player taken off the trip is unseated', () => {
  const f = fixtures();
  const g = newGame(f);
  const v = g.vehicles[0];
  Logic.seat(g, f.players[0].id, v.id, false, f.roster);
  g.playersOut.push(f.players[0].id);
  Logic.refreshSnapshot(g, f.roster, TODAY);
  assert.ok(!v.passengerIds.includes(f.players[0].id));
});

test('staff who becomes a player stops driving', () => {
  const f = fixtures();
  const g = newGame(f);
  coming(g, [f.coaches[0]]);
  const v = g.vehicles[0];
  Logic.seat(g, f.coaches[0].id, v.id, true, f.roster);
  const roster2 = f.roster.map(p => (p.id === f.coaches[0].id ? { ...p, role: 'player' } : p));
  Logic.refreshSnapshot(g, roster2, TODAY);
  assert.equal(v.driverId, null);
});

test('past game nameOf prefers snapshot names', () => {
  const f = fixtures();
  const g = newGame(f);
  coming(g, [f.coaches[0]]);
  Logic.refreshSnapshot(g, f.roster, TODAY);
  g.date = '2026-10-01';
  const roster2 = f.roster.map(p => (p.id === f.coaches[0].id ? { ...p, name: 'Renamed' } : p));
  assert.equal(Logic.nameOf(f.coaches[0].id, g, roster2, TODAY), 'Coach A');
  g.date = '2026-10-30';
  assert.equal(Logic.nameOf(f.coaches[0].id, g, roster2, TODAY), 'Renamed');
});

test('shortfall of 5 suggests a car or a van', () => {
  const f = fixtures();
  const g = newGame(f);
  coming(g, [f.coaches[0], f.coaches[1], f.staff[0]]);
  const v2 = Model.createVehicle('van', 'Van 2', 9);
  v2.confirmed = true;
  g.vehicles.push(v2);
  const s = Logic.seatSummary(g, f.roster, TODAY);
  assert.equal(s.seatsShort, 5);
  assert.equal(s.suggestion, 'Add 1 car or 1 more van');
});
