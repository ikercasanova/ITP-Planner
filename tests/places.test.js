const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Logic = require('../js/logic.js');
const Share = require('../js/share.js');

const TODAY = '2026-10-21';
const URL_A = 'https://maps.app.goo.gl/aaa';
const URL_B = 'https://maps.app.goo.gl/bbb';

function settingsWithPlaces() {
  const s = Model.defaultSettings();
  const efferen = Model.createPlace('Efferen – Main pitch', URL_A);
  const other = Model.createPlace('Away ground', URL_B);
  s.places = [efferen, other];
  s.homePlaceId = efferen.id;
  return { s, efferen, other };
}

test('defaults have no places and no home field', () => {
  const s = Model.withDefaults(null);
  assert.deepEqual(s.places, []);
  assert.equal(s.homePlaceId, null);
  const old = Model.withDefaults({ departments: [] });
  assert.deepEqual(old.places, []);
});

test('new home game gets the home field, away game stays empty', () => {
  const { s } = settingsWithPlaces();
  const home = Model.createGame({ date: '2026-10-25', venue: 'home' }, s, []);
  assert.equal(home.locationUrl, URL_A);
  assert.equal(home.locationName, 'Efferen – Main pitch');
  const away = Model.createGame({ date: '2026-10-25', venue: 'away' }, s, []);
  assert.equal(away.locationUrl, '');
  assert.equal(away.locationName, '');
});

test('home game without a home field stays empty', () => {
  const s = Model.defaultSettings();
  const g = Model.createGame({ date: '2026-10-25', venue: 'home' }, s, []);
  assert.equal(g.locationUrl, '');
  assert.equal(g.locationName, '');
});

test('findPlace matches a saved link ignoring surrounding spaces', () => {
  const { s, other } = settingsWithPlaces();
  assert.equal(Logic.findPlace(s, '  ' + URL_B + ' '), other);
  assert.equal(Logic.findPlace(s, 'https://maps.app.goo.gl/zzz'), null);
  assert.equal(Logic.findPlace(s, ''), null);
});

test('homePlace returns the home field or null when it was deleted', () => {
  const { s, efferen } = settingsWithPlaces();
  assert.equal(Logic.homePlace(s), efferen);
  s.places = s.places.filter(p => p !== efferen);
  assert.equal(Logic.homePlace(s), null);
});

test('message shows the place name with the link below it', () => {
  const { s } = settingsWithPlaces();
  const g = Model.createGame({ date: '2026-10-25', venue: 'home' }, s, []);
  const m = Share.buildMessage(g, [], s, TODAY);
  assert.ok(m.includes('📍 Efferen – Main pitch\n   ' + URL_A));
});

test('message shows a bare link when the place has no name', () => {
  const s = Model.defaultSettings();
  const g = Model.createGame({ date: '2026-10-25', venue: 'away' }, s, []);
  g.locationUrl = URL_B;
  const m = Share.buildMessage(g, [], s, TODAY);
  assert.ok(m.includes('📍 ' + URL_B));
  assert.ok(!m.includes('📍 \n'));
});
