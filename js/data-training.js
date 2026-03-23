const TrainingDB = (() => {
  const SESSIONS_KEY = 'itp_training_sessions';
  const STAFF_KEY = 'itp_training_staff';
  const PLAYERS_KEY = 'itp_training_players';
  const SETTINGS_KEY = 'itp_training_settings';

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ── generic read/write ── */
  function _read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || null; }
    catch { return null; }
  }

  function _write(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  /* ── settings / statuses ── */
  const DEFAULT_STATUSES = [
    { key: 'available',             label: 'Available',             color: '#2ecc71', isDefault: true },
    { key: 'injured',               label: 'Injured',               color: '#e74c3c', isDefault: true },
    { key: 'returning_from_injury', label: 'Returning from Injury', color: '#e67e22', isDefault: true },
    { key: 'sick',                  label: 'Sick',                  color: '#f39c12', isDefault: true },
    { key: 'on_trials',            label: 'On Trials',             color: '#3498db', isDefault: true }
  ];

  function getSettings() {
    const s = _read(SETTINGS_KEY);
    if (s && s.statuses) return s;
    return { statuses: [...DEFAULT_STATUSES] };
  }

  function saveSettings(settings) {
    _write(SETTINGS_KEY, settings);
  }

  function getStatuses() {
    return getSettings().statuses;
  }

  function addStatus(label, color) {
    const settings = getSettings();
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    if (settings.statuses.find(s => s.key === key)) return false;
    settings.statuses.push({ key, label, color, isDefault: false });
    saveSettings(settings);
    return true;
  }

  function deleteStatus(key) {
    const settings = getSettings();
    settings.statuses = settings.statuses.filter(s => s.key !== key || s.isDefault);
    saveSettings(settings);
    // Reset any player status using this key back to available
    const sessions = getSessions();
    let changed = false;
    for (const session of sessions) {
      for (const ps of session.playerStatuses) {
        if (ps.status === key) { ps.status = 'available'; changed = true; }
      }
    }
    if (changed) _write(SESSIONS_KEY, sessions);
  }

  function getStatusColor(key) {
    const s = getStatuses().find(st => st.key === key);
    return s ? s.color : '#999';
  }

  function getStatusLabel(key) {
    const s = getStatuses().find(st => st.key === key);
    return s ? s.label : key;
  }

  /* ── sessions ── */
  function getSessions() {
    return _read(SESSIONS_KEY) || [];
  }

  function getSession(id) {
    return getSessions().find(s => s.id === id) || null;
  }

  function getSessionByDate(date) {
    return getSessions().find(s => s.date === date) || null;
  }

  function saveSession(session) {
    const sessions = getSessions();
    const idx = sessions.findIndex(s => s.id === session.id);
    session.updatedAt = new Date().toISOString();
    if (idx >= 0) sessions[idx] = session;
    else {
      session.createdAt = session.createdAt || new Date().toISOString();
      sessions.push(session);
    }
    _write(SESSIONS_KEY, sessions);
    return session;
  }

  function deleteSession(id) {
    _write(SESSIONS_KEY, getSessions().filter(s => s.id !== id));
  }

  function getAllRosterPlayers() {
    // Merge DB players + manual players
    const dbPlayers = syncPlayersFromDB();
    const manualPlayers = getPlayers();
    const all = dbPlayers.map(p => ({
      playerId: p.playerId,
      firstName: p.firstName,
      lastName: p.lastName,
      isTrial: false
    }));
    manualPlayers.forEach(p => {
      all.push({
        playerId: p.id,
        firstName: p.firstName,
        lastName: p.lastName,
        isTrial: p.isTrial || false
      });
    });
    return all;
  }

  function createSession(date, type) {
    const players = getAllRosterPlayers();
    return {
      id: uid(),
      date: date,
      type: type || 'training',
      playerStatuses: players.map(p => ({
        playerId: p.playerId,
        firstName: p.firstName,
        lastName: p.lastName,
        isTrial: p.isTrial || false,
        status: 'available'
      })),
      staffPresent: getStaff().map(s => s.id),
      notes: '',
      opponent: '',
      kickoff: '',
      location: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  /* ── staff ── */
  function getStaff() {
    return _read(STAFF_KEY) || [];
  }

  function saveAllStaff(staff) {
    _write(STAFF_KEY, staff);
  }

  function addStaff(name, role) {
    const staff = getStaff();
    const person = { id: uid(), name, role: role || 'coach' };
    staff.push(person);
    saveAllStaff(staff);
    return person;
  }

  function deleteStaff(id) {
    saveAllStaff(getStaff().filter(s => s.id !== id));
  }

  function updateStaff(id, name) {
    const staff = getStaff();
    const person = staff.find(s => s.id === id);
    if (person) { person.name = name; saveAllStaff(staff); }
  }

  /* ── manual players ── */
  function getPlayers() {
    return _read(PLAYERS_KEY) || [];
  }

  function saveAllPlayers(players) {
    _write(PLAYERS_KEY, players);
  }

  function addPlayer(firstName, lastName, isTrial) {
    const players = getPlayers();
    const player = { id: uid(), firstName, lastName, isTrial: !!isTrial };
    players.push(player);
    saveAllPlayers(players);
    return player;
  }

  function deletePlayer(id) {
    saveAllPlayers(getPlayers().filter(p => p.id !== id));
  }

  function updatePlayer(id, updates) {
    const players = getPlayers();
    const player = players.find(p => p.id === id);
    if (player) { Object.assign(player, updates); saveAllPlayers(players); }
  }

  /* ── player sync from ITP Player Database ── */
  function syncPlayersFromDB() {
    try {
      const metaRaw = localStorage.getItem('itp_db_meta');
      const meta = metaRaw ? JSON.parse(metaRaw) : { activeSeason: '25-26' };
      const season = meta.activeSeason || '25-26';
      const playersRaw = localStorage.getItem(`itp_players_${season}`);
      const players = playersRaw ? JSON.parse(playersRaw) : [];
      return players.map(p => ({
        playerId: p.id,
        firstName: p.firstName || '',
        lastName: p.lastName || '',
        ageGroup: p.ageGroup || '',
        positions: p.positions || []
      }));
    } catch {
      return [];
    }
  }

  /* ── week helpers ── */
  function getWeekDates(weekStart) {
    // weekStart is a Date (Monday)
    const dates = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      dates.push(d.toISOString().slice(0, 10));
    }
    return dates;
  }

  function getMonday(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return d;
  }

  return {
    uid,
    getSettings, saveSettings, getStatuses, addStatus, deleteStatus,
    getStatusColor, getStatusLabel,
    getSessions, getSession, getSessionByDate, saveSession, deleteSession, createSession,
    getStaff, saveAllStaff, addStaff, deleteStaff, updateStaff,
    getPlayers, saveAllPlayers, addPlayer, deletePlayer, updatePlayer,
    getAllRosterPlayers, syncPlayersFromDB, getWeekDates, getMonday
  };
})();
