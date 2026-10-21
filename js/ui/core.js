// UI foundation: helpers, hash router, shared state, debounced saves.
const UI = (function () {
  const $ = (sel, root) => (root || document).querySelector(sel);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  function openSheet(html) {
    const host = $('#sheet');
    host.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    host.hidden = false;
    host.onclick = e => { if (e.target === host) closeSheet(); };
    return host.firstElementChild;
  }
  function closeSheet() {
    const host = $('#sheet');
    host.hidden = true;
    host.innerHTML = '';
  }

  function localToday() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  const state = { roster: [], settings: null, today: localToday() };

  function loadState() {
    state.roster = Store.getRoster();
    state.settings = Model.withDefaults(Store.getSettings());
    state.today = localToday();
  }
  function saveRoster() { Store.saveRoster(state.roster); }
  function saveSettings() { Store.saveSettings(state.settings); }

  const pending = new Map();
  function saveGame(game) {
    Logic.refreshSnapshot(game, state.roster, state.today);
    const old = pending.get(game.id);
    if (old) clearTimeout(old.t);
    pending.set(game.id, { game, t: setTimeout(() => flushOne(game.id), 300) });
  }
  function flushOne(id) {
    const p = pending.get(id);
    if (!p) return;
    clearTimeout(p.t);
    pending.delete(id);
    Store.saveGame(p.game);
  }
  function flush() { Array.from(pending.keys()).forEach(flushOne); }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  const routes = {};
  function route(name, fn) { routes[name] = fn; }
  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function render() {
    flush();
    closeSheet();
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const name = routes[parts[0]] ? parts[0] : 'games';
    const active = name === 'game' ? 'games' : name;
    document.querySelectorAll('[data-nav]').forEach(a =>
      a.classList.toggle('active', a.dataset.nav === active));
    const view = $('#view');
    view.innerHTML = '';
    window.scrollTo(0, 0);
    routes[name](view, ...(name === parts[0] ? parts.slice(1) : []));
  }

  function start() {
    window.addEventListener('hashchange', render);
    render();
  }

  return { $, esc, toast, openSheet, closeSheet, state, loadState, saveRoster, saveSettings,
           saveGame, flush, route, go, render, start };
})();
