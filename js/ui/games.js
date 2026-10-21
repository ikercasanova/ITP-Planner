// Games list, new-game sheet, and the game route (Wizard plugs in via window.Wizard).
(function () {
  const { $, esc, state, go } = UI;
  const stepLabel = s => s.charAt(0).toUpperCase() + s.slice(1);

  function fmtDate(iso) {
    const d = new Date(iso + 'T12:00:00');
    if (!iso || isNaN(d)) return 'No date';
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function rowHtml(g) {
    const steps = Logic.stepsFor(g);
    const cur = Logic.clampStep(g);
    const n = Math.max(1, steps.indexOf(cur) + 1);
    const venue = g.venue === 'away' ? 'Away' : 'Home';
    return '<li class="game-row" data-id="' + esc(g.id) + '">' +
      '<a class="game-main" href="#/game/' + encodeURIComponent(g.id) + '/' + esc(cur) + '">' +
        '<span class="game-date">' + esc(fmtDate(g.date)) + '</span>' +
        '<span class="game-title">vs ' + esc(g.opponent || 'TBC') + '</span>' +
        '<span class="game-meta"><span class="pill pill-' + venue.toLowerCase() + '">' + venue + '</span>' +
        '<span class="progress">step ' + n + ' of ' + steps.length + '</span></span>' +
      '</a>' +
      '<button class="icon-btn more" aria-label="More options" data-more="' + esc(g.id) + '">&#8943;</button>' +
    '</li>';
  }

  function renderGames(view) {
    const all = Store.listGames();
    const upcoming = all.filter(g => !Logic.isPast(g, state.today)).sort((a, b) => a.date.localeCompare(b.date));
    const past = all.filter(g => Logic.isPast(g, state.today));
    let html = '<div class="view-head"><h2>Games</h2><button class="btn btn-primary" id="new-game">New game</button></div>';
    if (!all.length) {
      html += '<div class="empty"><p>No games yet.</p><p class="muted">Tap New game to plan your first trip.</p></div>';
    }
    if (upcoming.length) html += '<ul class="game-list">' + upcoming.map(rowHtml).join('') + '</ul>';
    if (past.length) html += '<h3 class="section-label">Past</h3><ul class="game-list past">' + past.map(rowHtml).join('') + '</ul>';
    view.innerHTML = html;

    $('#new-game', view).onclick = openNewGame;
    view.querySelectorAll('[data-more]').forEach(b => b.onclick = () => showDeleteConfirm(b.dataset.more, view));
  }

  function showDeleteConfirm(id, view) {
    view.querySelectorAll('.confirm-row').forEach(r => r.remove());
    const row = view.querySelector('.game-row[data-id="' + CSS.escape(id) + '"]');
    if (!row) return;
    const c = document.createElement('div');
    c.className = 'confirm-row';
    c.innerHTML = '<span>Delete this game?</span><button class="btn btn-danger" data-yes>Delete</button><button class="btn btn-ghost" data-no>Cancel</button>';
    row.appendChild(c);
    c.querySelector('[data-no]').onclick = () => c.remove();
    c.querySelector('[data-yes]').onclick = () => { Store.deleteGame(id); UI.toast('Game deleted'); renderGames(view); };
  }

  function openNewGame() {
    const sheet = UI.openSheet(
      '<h3>New game</h3>' +
      '<label class="field"><span>Date</span><input type="date" id="ng-date" value="' + esc(state.today) + '"></label>' +
      '<label class="field"><span>Opponent</span><input type="text" id="ng-opp" placeholder="e.g. Bayer Leverkusen" autocomplete="off"></label>' +
      '<div class="field"><span>Venue</span><div class="seg" id="ng-venue">' +
        '<button type="button" class="active" data-v="home">Home</button><button type="button" data-v="away">Away</button></div></div>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" id="ng-cancel">Cancel</button><button class="btn btn-primary" id="ng-create">Create</button></div>');
    let venue = 'home';
    sheet.querySelectorAll('#ng-venue button').forEach(b => b.onclick = () => {
      venue = b.dataset.v;
      sheet.querySelectorAll('#ng-venue button').forEach(x => x.classList.toggle('active', x === b));
    });
    $('#ng-cancel', sheet).onclick = UI.closeSheet;
    $('#ng-create', sheet).onclick = () => {
      const date = $('#ng-date', sheet).value || state.today;
      const opponent = $('#ng-opp', sheet).value.trim();
      const game = Model.createGame({ date, opponent, venue }, state.settings, state.roster);
      Logic.refreshSnapshot(game, state.roster, state.today);
      Store.saveGame(game);
      go('#/game/' + encodeURIComponent(game.id) + '/details');
    };
  }

  function renderGame(view, id, step) {
    const game = Store.getGame(id);
    if (!game) {
      view.innerHTML = '<div class="empty"><p>Game not found.</p><a class="btn btn-primary" href="#/">Back to games</a></div>';
      return;
    }
    if (window.Wizard) { window.Wizard.render(game, step || Logic.clampStep(game), view); return; }
    view.innerHTML = '<a class="back" href="#/">&lsaquo; Games</a>' +
      '<div class="card"><h2>vs ' + esc(game.opponent || 'TBC') + '</h2>' +
      '<p class="muted">' + esc(fmtDate(game.date)) + ' &middot; ' + (game.venue === 'away' ? 'Away' : 'Home') + '</p>' +
      '<p>Step: <strong>' + esc(stepLabel(step || game.step)) + '</strong></p></div>';
  }

  const soon = title => v => {
    v.innerHTML = '<div class="view-head"><h2>' + title + '</h2></div><div class="empty"><p class="muted">Coming soon</p></div>';
  };
  UI.route('games', renderGames);
  UI.route('game', renderGame);
  UI.route('roster', soon('Roster'));
  UI.route('settings', soon('Settings'));
})();
