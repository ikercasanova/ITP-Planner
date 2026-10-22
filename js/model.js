// Data shapes and factories. Pure; no storage access.
const Model = (function () {
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  const HOW_TO = {
    details: 'Fill in the opponent, kick-off and location. The meeting point and time go to everyone in the message.',
    keys: 'Home game at Efferen: ask Beddy for the keys a few days before.',
    vans: 'The ITP Bus is always available. Ask Jorge if Fußballschule vans are free; if not, ask Beddy. Add each vehicle with its seats and tick it when confirmed.',
    attendance: 'Ask in the staff WhatsApp group who is coming, who is not, and who is getting there on their own. Every vehicle needs a staff driver.',
    seating: 'Tap a person, then tap a seat. Start with the drivers.',
    tasks: 'These tasks come from the saved defaults. Change them for this game only, or save a change as the new default.',
    send: 'Check the warnings, then share the message in the staff WhatsApp group.'
  };

  function defaultSettings() {
    const beddy = { id: uid(), name: 'Beddy', role: 'Facilities', phone: '', email: '' };
    const jorge = { id: uid(), name: 'Jorge', role: 'Fußballschule', phone: '', email: '' };
    return {
      departments: ['Coaching Staff', 'Marketing', 'Staff'].map(name => ({ id: uid(), name, defaultTasks: [] })),
      contacts: [beddy, jorge],
      stepContacts: { keys: [beddy.id], vans: [jorge.id, beddy.id] },
      howTo: { ...HOW_TO },
      standingVehicles: [{ id: uid(), name: 'ITP Bus', type: 'van', seats: 9 }],
      places: [],
      homePlaceId: null
    };
  }

  function withDefaults(saved) {
    const base = defaultSettings();
    if (!saved || typeof saved !== 'object') return base;
    return { ...base, ...saved, howTo: { ...base.howTo, ...(saved.howTo || {}) } };
  }

  // Loads settings from a store; on first run the generated defaults are persisted so ids stay stable.
  function loadSettings(store) {
    const saved = store.getSettings();
    const settings = withDefaults(saved);
    if (!saved) store.saveSettings(settings);
    return settings;
  }

  function createPerson(name, role, departmentId = null) {
    return { id: uid(), name, role, departmentId, defaultTasks: [] };
  }

  function createVehicle(type, name, seats) {
    const defaultSeats = type === 'car' ? 5 : 9;
    return {
      id: uid(), name, type,
      seats: seats == null ? defaultSeats : seats,
      confirmed: false, driverId: null, passengerIds: [],
      meetingPoint: '', meetingTime: ''
    };
  }

  function createPlace(name, url) {
    return { id: uid(), name, url };
  }

  function createGame(info, settings, roster) {
    const venue = info.venue || 'home';
    const home = venue === 'home' && (settings.places || []).find(p => p.id === settings.homePlaceId);
    const tasks = [];
    (settings.departments || []).forEach(d => {
      (d.defaultTasks || []).forEach(text =>
        tasks.push({ id: uid(), text, departmentId: d.id, personId: null, done: false }));
    });
    (roster || []).filter(p => p.role === 'coach' || p.role === 'staff').forEach(p => {
      (p.defaultTasks || []).forEach(text =>
        tasks.push({ id: uid(), text, departmentId: null, personId: p.id, done: false }));
    });
    const vehicles = (settings.standingVehicles || []).map(v => {
      const veh = createVehicle(v.type, v.name, v.seats);
      veh.confirmed = true;
      return veh;
    });
    return {
      id: uid(),
      date: info.date || '',
      opponent: info.opponent || '',
      venue,
      kickoff: '', meetingPoint: '', meetingTime: '',
      locationUrl: home ? home.url : '',
      locationName: home ? home.name : '',
      step: 'details',
      checks: { keys: false },
      attendance: {},
      playersOut: [],
      vehicles,
      tasksOn: true,
      tasks,
      snapshot: { names: {}, travellerIds: [] }
    };
  }

  return { uid, defaultSettings, withDefaults, loadSettings, createPerson, createVehicle, createPlace, createGame };
})();

if (typeof module !== 'undefined') module.exports = Model;
