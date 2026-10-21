const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Logic = require('../js/logic.js');
const Share = require('../js/share.js');

const TODAY = '2026-10-21';

function setup() {
  const settings = Model.defaultSettings();
  const mkt = settings.departments.find(d => d.name === 'Marketing');
  mkt.defaultTasks = ['Plastic chairs'];
  const players = [Model.createPerson('Ann', 'player'), Model.createPerson('Bob', 'player')];
  const coach = Model.createPerson('Coach A', 'coach', null);
  const roster = [...players, coach];
  const game = Model.createGame({ date: '2026-10-25', opponent: 'FC X', venue: 'away' }, settings, roster);
  game.attendance[coach.id] = 'coming';
  game.kickoff = '15:00';
  return { settings, roster, players, coach, game };
}

test('message has header, vehicles and tasks', () => {
  const { settings, roster, players, coach, game } = setup();
  Logic.seat(game, coach.id, game.vehicles[0].id, true, roster);
  Logic.seat(game, players[0].id, game.vehicles[0].id, false, roster);
  const m = Share.buildMessage(game, roster, settings, TODAY);
  assert.ok(m.includes('(Away)'));
  assert.ok(m.includes('*ITP Bus*'));
  assert.ok(m.includes('Driver: Coach A'));
  assert.ok(m.includes('*MARKETING:* Plastic chairs'));
  assert.ok(m.includes('vs. FC X'));
});

test('tasks section omitted when tasksOn is false', () => {
  const { settings, roster, game } = setup();
  game.tasksOn = false;
  const m = Share.buildMessage(game, roster, settings, TODAY);
  assert.ok(!m.includes('TASKS'));
  assert.ok(!m.includes('Plastic chairs'));
});

test('unconfirmed vehicle marked', () => {
  const { settings, roster, game } = setup();
  game.vehicles[0].confirmed = false;
  assert.ok(Share.buildMessage(game, roster, settings, TODAY).includes('(to be confirmed)'));
});

test('message skips removed people', () => {
  const { settings, roster, players, coach, game } = setup();
  Logic.seat(game, players[0].id, game.vehicles[0].id, false, roster);
  Logic.seat(game, players[1].id, game.vehicles[0].id, false, roster);
  Logic.refreshSnapshot(game, roster, TODAY);
  const left = roster.filter(p => p.id !== players[0].id);
  Logic.refreshSnapshot(game, left, TODAY);
  const m = Share.buildMessage(game, left, settings, TODAY);
  assert.ok(!m.includes('undefined'));
  assert.ok(!m.includes('(removed)'));
  assert.ok(m.includes('Bob'));
});

test('names kept verbatim', () => {
  const { settings, roster, players, game } = setup();
  players[0].name = 'Müller <b>';
  Logic.seat(game, players[0].id, game.vehicles[0].id, false, roster);
  assert.ok(Share.buildMessage(game, roster, settings, TODAY).includes('Müller <b>'));
});

test('warnings lists unseated, no driver, unconfirmed', () => {
  const { roster, game } = setup();
  game.vehicles[0].confirmed = false;
  const w = Share.warnings(game, roster, TODAY);
  assert.ok(w.includes('Not seated: Ann, Bob, Coach A'));
  assert.ok(w.includes('No driver: ITP Bus'));
  assert.ok(w.includes('Not confirmed: ITP Bus'));
});

test('tasks of a deleted department appear under OTHER', () => {
  const { settings, roster, game } = setup();
  game.tasks.push({ id: 'tx', text: 'Orphan task', departmentId: 'gone-dept', personId: null, done: false });
  const m = Share.buildMessage(game, roster, settings, TODAY);
  assert.ok(m.includes('*OTHER:* Orphan task'));
});
