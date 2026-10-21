// Pure game-day rules. No storage access.
const Logic = (function () {
  const M = typeof module !== 'undefined' ? require('./model.js') : Model;
  const STEPS = ['details', 'keys', 'vans', 'attendance', 'seating', 'tasks', 'send'];

  const isStaff = p => p.role === 'coach' || p.role === 'staff';

  function stepsFor(game) {
    return game.venue === 'away' ? STEPS.filter(s => s !== 'keys') : STEPS.slice();
  }

  function clampStep(game) {
    const steps = stepsFor(game);
    if (steps.includes(game.step)) return game.step;
    const i = STEPS.indexOf(game.step);
    for (let j = i + 1; j < STEPS.length; j++) if (steps.includes(STEPS[j])) return STEPS[j];
    return steps[steps.length - 1];
  }

  function isPast(game, today) { return !!game.date && game.date < today; }

  function liveTravellers(game, roster) {
    const out = game.playersOut || [];
    const att = game.attendance || {};
    return roster
      .filter(p => p.role === 'player' ? !out.includes(p.id) : att[p.id] === 'coming')
      .map(p => p.id);
  }

  function travellers(game, roster, today) {
    const snap = game.snapshot;
    if (isPast(game, today) && snap && Array.isArray(snap.travellerIds)) return snap.travellerIds.slice();
    return liveTravellers(game, roster);
  }

  function refreshSnapshot(game, roster, today) {
    if (isPast(game, today)) return game;
    const known = new Set(roster.map(p => p.id));
    const keep = id => known.has(id);
    game.playersOut = (game.playersOut || []).filter(keep);
    Object.keys(game.attendance || {}).forEach(id => { if (!keep(id)) delete game.attendance[id]; });
    (game.vehicles || []).forEach(v => {
      if (v.driverId && !keep(v.driverId)) v.driverId = null;
      v.passengerIds = v.passengerIds.filter(keep);
    });
    game.tasks = (game.tasks || []).filter(t => !t.personId || keep(t.personId));

    const ids = new Set(liveTravellers(game, roster));
    game.playersOut.forEach(id => ids.add(id));
    Object.keys(game.attendance).forEach(id => ids.add(id));
    game.vehicles.forEach(v => {
      if (v.driverId) ids.add(v.driverId);
      v.passengerIds.forEach(id => ids.add(id));
    });
    game.tasks.forEach(t => { if (t.personId) ids.add(t.personId); });
    const byId = new Map(roster.map(p => [p.id, p.name]));
    const names = { ...((game.snapshot && game.snapshot.names) || {}) };
    ids.forEach(id => { if (byId.has(id)) names[id] = byId.get(id); });
    game.snapshot = { names, travellerIds: liveTravellers(game, roster) };
    return game;
  }

  function nameOf(id, game, roster) {
    const p = roster.find(x => x.id === id);
    if (p) return p.name;
    const n = game.snapshot && game.snapshot.names && game.snapshot.names[id];
    return n || '(removed)';
  }

  function seatSummary(game, roster, today) {
    const people = travellers(game, roster, today).length;
    const vehicles = game.vehicles || [];
    const seatsTotal = vehicles.reduce((n, v) => n + v.seats, 0);
    const seatsConfirmed = vehicles.filter(v => v.confirmed).reduce((n, v) => n + v.seats, 0);
    const drivers = roster.filter(p => isStaff(p) && (game.attendance || {})[p.id] === 'coming').length;
    const seatsShort = Math.max(0, people - seatsConfirmed);
    const driversShort = Math.max(0, vehicles.length - drivers);
    const parts = [];
    if (seatsShort > 0) {
      parts.push(seatsShort <= 4 ? 'Add 1 car or 1 more van' : `Add ${Math.ceil(seatsShort / 9)} more van(s)`);
    }
    if (driversShort > 0) parts.push(`need ${driversShort} more driver(s)`);
    return {
      people, seatsConfirmed, seatsTotal, seatsShort,
      drivers, vehicles: vehicles.length, driversShort,
      suggestion: parts.join(' · ')
    };
  }

  function unseated(game, roster, today) {
    const seated = new Set();
    game.vehicles.forEach(v => {
      if (v.driverId) seated.add(v.driverId);
      v.passengerIds.forEach(id => seated.add(id));
    });
    return travellers(game, roster, today).filter(id => !seated.has(id));
  }

  function unseat(game, personId) {
    game.vehicles.forEach(v => {
      if (v.driverId === personId) v.driverId = null;
      v.passengerIds = v.passengerIds.filter(id => id !== personId);
    });
    return game;
  }

  // roster (5th arg) is needed to know a person's role for the players-cannot-drive rule
  function seat(game, personId, vehicleId, asDriver, roster) {
    const v = game.vehicles.find(x => x.id === vehicleId);
    if (!v) return { ok: false, error: 'Vehicle not found' };
    if (asDriver && roster) {
      const p = roster.find(x => x.id === personId);
      if (p && p.role === 'player') return { ok: false, error: 'Players cannot drive' };
    }
    const others = (v.driverId && v.driverId !== personId ? 1 : 0)
      + v.passengerIds.filter(id => id !== personId).length;
    // a displaced driver does not count when a new driver takes the wheel
    const occupied = asDriver && v.driverId && v.driverId !== personId ? others - 1 : others;
    if (occupied >= v.seats) return { ok: false, error: 'Van is full' };
    unseat(game, personId);
    if (asDriver) {
      v.driverId = personId;
    } else {
      v.passengerIds.push(personId);
    }
    return { ok: true };
  }

  function setSeats(game, vehicleId, seats) {
    const v = game.vehicles.find(x => x.id === vehicleId);
    if (!v) return game;
    v.seats = seats;
    const cap = Math.max(0, seats - 1);
    if (v.passengerIds.length > cap) v.passengerIds = v.passengerIds.slice(0, cap);
    return game;
  }

  function removeVehicle(game, vehicleId) {
    game.vehicles = game.vehicles.filter(v => v.id !== vehicleId);
    return game;
  }

  function flaggedTasks(game) {
    return (game.tasks || []).filter(t => t.personId && (game.attendance || {})[t.personId] === 'not');
  }

  function withTask(task, settings, roster, edit) {
    if (task.personId) {
      return {
        settings,
        roster: roster.map(p => p.id === task.personId ? { ...p, defaultTasks: edit(p.defaultTasks || []) } : p)
      };
    }
    return {
      settings: {
        ...settings,
        departments: settings.departments.map(d =>
          d.id === task.departmentId ? { ...d, defaultTasks: edit(d.defaultTasks || []) } : d)
      },
      roster
    };
  }

  function saveTaskAsDefault(task, settings, roster) {
    return withTask(task, settings, roster, list => list.includes(task.text) ? list.slice() : [...list, task.text]);
  }

  function removeTaskDefault(task, settings, roster) {
    return withTask(task, settings, roster, list => list.filter(t => t !== task.text));
  }

  function peopleFromLegacy(plans, roster) {
    const seen = new Set(roster.map(p => p.name.trim().toLowerCase()));
    const out = [];
    (plans || []).forEach(plan => {
      (plan.people || []).forEach(x => {
        const name = String((x && x.name) || '').trim();
        const key = name.toLowerCase();
        if (!name || seen.has(key)) return;
        seen.add(key);
        out.push(M.createPerson(name, x.role || 'player', null));
      });
    });
    return out;
  }

  return {
    stepsFor, clampStep, isPast, travellers, refreshSnapshot, nameOf, seatSummary, unseated,
    seat, unseat, setSeats, removeVehicle, flaggedTasks, saveTaskAsDefault, removeTaskDefault, peopleFromLegacy
  };
})();

if (typeof module !== 'undefined') module.exports = Logic;
