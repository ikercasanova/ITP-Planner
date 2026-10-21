const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeStorage } = require('./helpers.js');
const Store = require('../js/store.js');

const person = { id: 'p1', name: 'Ana', role: 'player', departmentId: null, defaultTasks: [] };
const LEGACY = JSON.stringify([{ id: 'old', date: '2026-01-01' }]);

function fresh() {
  const s = fakeStorage();
  s._data.itp_transport_plans = LEGACY;
  Store.use(s);
  return s;
}

test('roster round-trips', () => {
  fresh();
  Store.saveRoster([person]);
  assert.deepEqual(Store.getRoster(), [person]);
});

test('empty storage returns defaults', () => {
  fresh();
  assert.deepEqual(Store.getRoster(), []);
  assert.deepEqual(Store.listGames(), []);
  assert.equal(Store.getSettings(), null);
});

test('corrupt JSON returns defaults', () => {
  const s = fresh();
  s._data.gdp_roster_v1 = '{bad';
  s._data.gdp_settings_v1 = '{bad';
  s._data.gdp_games_v1 = '{bad';
  assert.deepEqual(Store.getRoster(), []);
  assert.equal(Store.getSettings(), null);
  assert.deepEqual(Store.listGames(), []);
});

test('throwing backend does not crash', () => {
  const orig = console.error;
  console.error = () => {};
  try {
    Store.use({
      getItem() { throw new Error('denied'); },
      setItem() { throw new Error('denied'); }
    });
    assert.equal(Store.getSettings(), null);
    assert.doesNotThrow(() => Store.saveRoster([]));
  } finally {
    console.error = orig;
  }
});

test('saveGame sets timestamps and listGames sorts by date desc', () => {
  fresh();
  const a = Store.saveGame({ id: 'a', date: '2026-03-01' });
  Store.saveGame({ id: 'b', date: '2026-05-01' });
  Store.saveGame({ id: 'c', date: '2026-04-01' });
  assert.ok(a.createdAt);
  assert.ok(a.updatedAt);
  assert.deepEqual(Store.listGames().map(g => g.id), ['b', 'c', 'a']);
  const created = a.createdAt;
  const again = Store.saveGame({ ...a, opponent: 'X' });
  assert.equal(again.createdAt, created);
  assert.equal(Store.getGame('a').opponent, 'X');
  assert.equal(Store.listGames().length, 3);
  assert.equal(Store.getGame('nope'), null);
  Store.deleteGame('b');
  assert.deepEqual(Store.listGames().map(g => g.id), ['c', 'a']);
});

test('importAll rejects foreign data and keeps current', () => {
  fresh();
  Store.saveRoster([person]);
  const r = Store.importAll({ foo: 1 });
  assert.equal(r.ok, false);
  assert.equal(typeof r.error, 'string');
  assert.deepEqual(Store.getRoster(), [person]);
  const bad = Store.importAll({ app: 'game-day-planner', version: 1, roster: {}, settings: {}, games: [] });
  assert.equal(bad.ok, false);
  assert.deepEqual(Store.getRoster(), [person]);
});

test('export then import round-trips', () => {
  fresh();
  Store.saveRoster([person]);
  Store.saveSettings({ departments: [], contacts: [] });
  Store.saveGame({ id: 'g1', date: '2026-03-01', vehicles: [], tasks: [] });
  const dump = Store.exportAll();
  assert.equal(dump.app, 'game-day-planner');
  assert.equal(dump.version, 1);
  assert.ok(dump.exportedAt);

  fresh();
  assert.deepEqual(Store.importAll(JSON.parse(JSON.stringify(dump))), { ok: true });
  assert.deepEqual(Store.getRoster(), [person]);
  assert.deepEqual(Store.getSettings(), { departments: [], contacts: [] });
  assert.equal(Store.listGames().length, 1);
});

test('readLegacyPlans parses legacy key and tolerates errors', () => {
  const s = fresh();
  assert.deepEqual(Store.readLegacyPlans(), [{ id: 'old', date: '2026-01-01' }]);
  s._data.itp_transport_plans = '{bad';
  assert.deepEqual(Store.readLegacyPlans(), []);
});

test('legacy key is never written', () => {
  const s = fresh();
  Store.saveRoster([person]);
  Store.saveSettings({ departments: [] });
  Store.saveGame({ id: 'g1', date: '2026-03-01' });
  Store.deleteGame('g1');
  Store.readLegacyPlans();
  Store.importAll(Store.exportAll());
  assert.equal(s._data.itp_transport_plans, LEGACY);
});

test('importAll rejects malformed games', () => {
  fresh();
  Store.saveRoster([person]);
  const base = { app: 'game-day-planner', version: 1, roster: [], settings: null };
  const good = { id: 'g', date: '2026-01-01', vehicles: [], tasks: [] };
  [null, 5, { ...good, id: 1 }, { ...good, date: undefined }, { ...good, vehicles: {} }, { ...good, tasks: undefined }]
    .forEach(bad => {
      const r = Store.importAll({ ...base, games: [bad] });
      assert.deepEqual(r, { ok: false, error: 'Backup data is malformed.' });
    });
  assert.deepEqual(Store.getRoster(), [person]);
  assert.deepEqual(Store.importAll({ ...base, games: [good] }), { ok: true });
});

test('Model.loadSettings persists defaults so ids are stable across loads', () => {
  const Model = require('../js/model.js');
  fresh();
  const a = Model.loadSettings(Store);
  const b = Model.loadSettings(Store);
  assert.deepEqual(a.departments.map(d => d.id), b.departments.map(d => d.id));
  assert.deepEqual(a.contacts.map(c => c.id), b.contacts.map(c => c.id));
  assert.ok(Store.getSettings());
});
