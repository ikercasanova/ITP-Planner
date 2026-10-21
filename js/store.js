// Persistence layer. The only module that touches localStorage.
const Store = (function () {
  const KEYS = { roster: 'gdp_roster_v1', settings: 'gdp_settings_v1', games: 'gdp_games_v1' };
  const LEGACY_KEY = 'itp_transport_plans';
  let backend = null;

  function use(b) { backend = b; }

  function storage() {
    if (backend) return backend;
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }

  function read(key, fallback) {
    try {
      const raw = storage().getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      storage().setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('Store: could not save ' + key, e);
    }
  }

  function readArray(key) {
    const v = read(key, []);
    return Array.isArray(v) ? v : [];
  }

  function getRoster() { return readArray(KEYS.roster); }
  function saveRoster(list) { write(KEYS.roster, list); }

  function getSettings() {
    const v = read(KEYS.settings, null);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  }
  function saveSettings(s) { write(KEYS.settings, s); }

  function listGames() {
    return readArray(KEYS.games).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }
  function getGame(id) { return readArray(KEYS.games).find(g => g.id === id) || null; }

  function saveGame(game) {
    const now = new Date().toISOString();
    const saved = { ...game, createdAt: game.createdAt || now, updatedAt: now };
    const games = readArray(KEYS.games);
    const i = games.findIndex(g => g.id === saved.id);
    if (i >= 0) games[i] = saved; else games.push(saved);
    write(KEYS.games, games);
    return saved;
  }

  function deleteGame(id) {
    write(KEYS.games, readArray(KEYS.games).filter(g => g.id !== id));
  }

  function exportAll() {
    return {
      app: 'game-day-planner',
      version: 1,
      exportedAt: new Date().toISOString(),
      roster: getRoster(),
      settings: getSettings(),
      games: readArray(KEYS.games)
    };
  }

  function importAll(obj) {
    if (!obj || typeof obj !== 'object' || obj.app !== 'game-day-planner') {
      return { ok: false, error: 'Not a Game Day Planner backup.' };
    }
    if (obj.version !== 1) return { ok: false, error: 'Unsupported backup version.' };
    const s = obj.settings;
    const settingsOk = s === null || (typeof s === 'object' && !Array.isArray(s));
    if (!Array.isArray(obj.roster) || !Array.isArray(obj.games) || !settingsOk) {
      return { ok: false, error: 'Backup data is malformed.' };
    }
    const gamesOk = obj.games.every(g => g && typeof g === 'object' && typeof g.id === 'string' &&
      typeof g.date === 'string' && Array.isArray(g.vehicles) && Array.isArray(g.tasks));
    if (!gamesOk) return { ok: false, error: 'Backup data is malformed.' };
    saveRoster(obj.roster);
    saveSettings(obj.settings);
    write(KEYS.games, obj.games);
    return { ok: true };
  }

  function readLegacyPlans() {
    const v = read(LEGACY_KEY, []);
    return Array.isArray(v) ? v : [];
  }

  return {
    use, getRoster, saveRoster, getSettings, saveSettings,
    listGames, getGame, saveGame, deleteGame,
    exportAll, importAll, readLegacyPlans
  };
})();

if (typeof module !== 'undefined') module.exports = Store;
