// Wizard shell (progress, how-to, contacts, nav) plus the details, keys, vans and attendance steps.
window.Wizard = (function () {
  const { $, esc, state } = UI;
  const steps = {};
  const SKIP_FROM = ['details', 'keys', 'vans', 'attendance'];
  let playersOpen = false;

  function registerStep(id, def) { steps[id] = def; }

  const label = s => s.charAt(0).toUpperCase() + s.slice(1);
  const hashFor = (game, step) => '#/game/' + encodeURIComponent(game.id) + '/' + step;
  const isStaff = p => p.role === 'coach' || p.role === 'staff';

  function gameLine(g) {
    const d = new Date(g.date + 'T12:00:00');
    const date = g.date && !isNaN(d)
      ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : 'No date';
    return date + ' · ' + (g.venue === 'away' ? 'Away' : 'Home') + ' · vs ' + (g.opponent || 'TBC');
  }

  function persist(game) { UI.saveGame(game); }

  function contactCard(c) {
    const digits = String(c.phone || '').replace(/\D/g, '');
    const email = String(c.email || '').trim();
    let actions = '';
    if (digits) {
      actions += '<a class="btn btn-ghost" href="tel:' + esc(digits) + '">Call</a>' +
        '<a class="btn btn-ghost" href="https://wa.me/' + esc(digits) + '" target="_blank" rel="noopener">WhatsApp</a>';
    }
    if (email) actions += '<a class="btn btn-ghost" href="mailto:' + esc(email) + '">Email</a>';
    if (!actions) actions = '<a class="btn btn-ghost" href="#/settings">Add number in Settings</a>';
    return '<div class="contact-card"><div class="contact-name"><strong>' + esc(c.name) + '</strong>' +
      (c.role ? '<span class="muted"> · ' + esc(c.role) + '</span>' : '') + '</div>' +
      '<div class="contact-actions">' + actions + '</div></div>';
  }

  function shell(game, stepId, viewEl) {
    const list = Logic.stepsFor(game);
    const idx = list.indexOf(stepId);
    const def = steps[stepId];
    const title = def ? def.title : label(stepId);
    const howTo = (state.settings.howTo || {})[stepId];
    const ids = (state.settings.stepContacts || {})[stepId] || [];
    const contacts = ids.map(id => (state.settings.contacts || []).find(c => c.id === id)).filter(Boolean);

    const bar = list.map((s, i) =>
      '<a class="seg-step' + (i < idx ? ' done' : '') + (i === idx ? ' current' : '') + '" href="' + hashFor(game, s) +
      '" aria-label="' + esc(label(s)) + '"></a>').join('');

    const backHref = idx > 0 ? hashFor(game, list[idx - 1]) : '#/';
    const nextHtml = stepId === 'send' ? '' :
      '<a class="btn btn-primary" id="wz-next" href="' + hashFor(game, list[Math.min(idx + 1, list.length - 1)]) + '">Next</a>';
    const skipHtml = SKIP_FROM.includes(stepId)
      ? '<a class="btn btn-ghost" id="wz-skip" href="' + hashFor(game, 'seating') + '">Skip checklist</a>' : '';

    viewEl.innerHTML =
      '<div class="wz-game">' + esc(gameLine(game)) + '</div>' +
      '<div class="wz-progress">' + bar + '</div>' +
      '<div class="wz-count">Step ' + (idx + 1) + ' of ' + list.length + '</div>' +
      '<h2 class="wz-title">' + esc(title) + '</h2>' +
      (howTo ? '<div class="howto">' + esc(howTo) + '</div>' : '') +
      (contacts.length ? '<div class="contacts">' + contacts.map(contactCard).join('') + '</div>' : '') +
      '<div id="wz-body"></div>' +
      '<div class="wz-nav"><a class="btn btn-ghost" id="wz-back" href="' + backHref + '">Back</a>' +
      skipHtml + nextHtml + '</div>';

    // Persist the current step when moving; the router flushes pending saves on navigation.
    viewEl.querySelectorAll('.wz-progress a, .wz-nav a').forEach(a => {
      a.addEventListener('click', () => {
        const m = /\/([a-z]+)$/.exec(a.getAttribute('href'));
        if (m && list.includes(m[1])) { game.step = m[1]; persist(game); }
      });
    });
    return $('#wz-body', viewEl);
  }

  function render(game, stepId, viewEl) {
    viewEl = viewEl || $('#view');
    const list = Logic.stepsFor(game);
    if (!list.includes(stepId)) {
      const fixed = Logic.clampStep(game);
      history.replaceState(null, '', hashFor(game, fixed));
      stepId = fixed;
    }
    if (game.step !== stepId) { game.step = stepId; persist(game); }
    const body = shell(game, stepId, viewEl);
    const def = steps[stepId];
    if (def) def.render(body, game);
    else body.innerHTML = '<div class="card empty"><p><strong>Coming next</strong></p><p class="muted">The ' +
      esc(label(stepId)) + ' step is not built yet.</p></div>';
  }

  // Re-render the whole current step (shell and body) after a change that affects the shell.
  function rerender(game) {
    const view = $('#view');
    render(game, game.step, view);
  }

  function banner(game) {
    const s = Logic.seatSummary(game, state.roster, state.today);
    const bad = s.seatsShort > 0 || s.driversShort > 0;
    return '<div class="seat-banner ' + (bad ? 'short' : 'ok') + '"><strong>' + s.people + ' people · ' +
      s.seatsConfirmed + ' confirmed seats</strong>' +
      '<span>' + (s.suggestion ? esc(s.suggestion) : 'Enough seats and drivers') + '</span></div>';
  }

  // ---------- details ----------
  registerStep('details', {
    title: 'Game details',
    render(c, game) {
      const f = (id, lab, type, val, ph) =>
        '<label class="field"><span>' + lab + '</span><input type="' + type + '" id="' + id + '" value="' + esc(val) +
        '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' autocomplete="off"></label>';
      const places = state.settings.places || [];
      const current = Logic.findPlace(state.settings, game.locationUrl);
      c.innerHTML =
        f('d-opp', 'Opponent', 'text', game.opponent, 'e.g. Bayer Leverkusen') +
        f('d-date', 'Date', 'date', game.date) +
        f('d-ko', 'Kick-off', 'time', game.kickoff) +
        '<div class="field"><span>Location</span>' +
        (places.length ? '<div class="chips place-chips">' + places.map(p =>
          '<button type="button" class="place-chip' + (current && current.id === p.id ? ' active' : '') + '" data-place="' + esc(p.id) +
          '" aria-pressed="' + !!(current && current.id === p.id) + '">' + esc(p.name || 'Unnamed place') + '</button>').join('') + '</div>' : '') +
        '<input type="url" id="d-loc" value="' + esc(game.locationUrl) + '" placeholder="Paste a Google Maps link" autocomplete="off" aria-label="Google Maps link">' +
        '<button type="button" class="btn btn-ghost" id="d-save-place"' + (game.locationUrl && !current ? '' : ' hidden') + '>Save this place</button></div>' +
        f('d-mp', 'Meeting point', 'text', game.meetingPoint, 'e.g. Efferen car park') +
        f('d-mt', 'Meeting time', 'time', game.meetingTime) +
        '<div class="field"><span>Venue</span><div class="seg" id="d-venue">' +
        '<button type="button" data-v="home" class="' + (game.venue === 'home' ? 'active' : '') + '">Home</button>' +
        '<button type="button" data-v="away" class="' + (game.venue === 'away' ? 'active' : '') + '">Away</button></div></div>';
      const bind = (id, key) => {
        $('#' + id, c).oninput = e => { game[key] = e.target.value; persist(game); };
      };
      bind('d-opp', 'opponent'); bind('d-date', 'date'); bind('d-ko', 'kickoff');
      bind('d-mp', 'meetingPoint'); bind('d-mt', 'meetingTime');
      const setPlace = p => {
        game.locationUrl = p ? p.url : game.locationUrl;
        game.locationName = p ? p.name : '';
      };
      $('#d-loc', c).oninput = e => {
        game.locationUrl = e.target.value.trim();
        const p = Logic.findPlace(state.settings, game.locationUrl);
        game.locationName = p ? p.name : '';
        persist(game);
        $('#d-save-place', c).hidden = !game.locationUrl || !!p;
        c.querySelectorAll('[data-place]').forEach(b => {
          const on = !!p && b.dataset.place === p.id;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', on);
        });
      };
      c.querySelectorAll('[data-place]').forEach(b => b.onclick = () => {
        setPlace(places.find(p => p.id === b.dataset.place));
        persist(game);
        rerender(game);
      });
      $('#d-save-place', c).onclick = () => {
        const sheet = UI.openSheet(
          '<h3>Save this place</h3>' +
          '<label class="field"><span>Name</span><input type="text" id="p-name" placeholder="e.g. Efferen – Main pitch" autocomplete="off"></label>' +
          '<label class="check-row inline"><input type="checkbox" id="p-home"><span>This is our home field</span></label>' +
          '<div class="sheet-actions"><button class="btn btn-ghost" id="p-cancel">Cancel</button>' +
          '<button class="btn btn-primary" id="p-save">Save</button></div>');
        $('#p-name', sheet).focus();
        $('#p-cancel', sheet).onclick = UI.closeSheet;
        $('#p-save', sheet).onclick = () => {
          const name = $('#p-name', sheet).value.trim();
          if (!name) { $('#p-name', sheet).focus(); return; }
          const place = Model.createPlace(name, game.locationUrl);
          state.settings.places = [...places, place];
          if ($('#p-home', sheet).checked) state.settings.homePlaceId = place.id;
          UI.saveSettings();
          setPlace(place);
          persist(game);
          UI.closeSheet();
          UI.toast('Place saved');
          rerender(game);
        };
      };
      c.querySelectorAll('#d-venue button').forEach(b => b.onclick = () => {
        if (game.venue === b.dataset.v) return;
        game.venue = b.dataset.v;
        if (game.venue === 'home' && !game.locationUrl) setPlace(Logic.homePlace(state.settings));
        game.step = 'details';
        game.step = Logic.clampStep(game);
        persist(game);
        rerender(game);
      });
    }
  });

  // ---------- keys ----------
  registerStep('keys', {
    title: 'Keys',
    render(c, game) {
      game.checks = game.checks || { keys: false };
      c.innerHTML = '<label class="check-row"><input type="checkbox" id="k-ok"' + (game.checks.keys ? ' checked' : '') +
        '><span>Keys arranged</span></label>';
      $('#k-ok', c).onchange = e => { game.checks.keys = e.target.checked; persist(game); };
    }
  });

  // ---------- vans ----------
  function vehicleRow(v) {
    return '<div class="veh-row" data-id="' + esc(v.id) + '">' +
      '<div class="veh-top"><input type="text" class="veh-name" value="' + esc(v.name) + '" aria-label="Vehicle name">' +
      '<button class="icon-btn" data-del aria-label="Delete vehicle">&times;</button></div>' +
      '<div class="veh-bottom"><div class="stepper"><button type="button" data-dec aria-label="Fewer seats">&minus;</button>' +
      '<span class="stepper-val">' + esc(v.seats) + ' seats</span>' +
      '<button type="button" data-inc aria-label="More seats">+</button></div>' +
      '<label class="check-row inline"><input type="checkbox" data-conf' + (v.confirmed ? ' checked' : '') +
      '><span>Confirmed</span></label></div></div>';
  }

  registerStep('vans', {
    title: 'Vans and cars',
    render(c, game) {
      c.innerHTML = '<div id="v-banner">' + banner(game) + '</div>' +
        '<div class="veh-list">' + (game.vehicles.length ? game.vehicles.map(vehicleRow).join('') :
          '<p class="muted">No vehicles yet.</p>') + '</div>' +
        '<div class="add-row"><button class="btn btn-ghost" id="v-van">+ Van (9)</button>' +
        '<button class="btn btn-ghost" id="v-car">+ Car (5)</button>' +
        '<button class="btn btn-ghost" id="v-other">+ Other</button></div>';
      const redo = () => { persist(game); steps.vans.render(c, game); };
      const refreshBanner = () => { persist(game); $('#v-banner', c).innerHTML = banner(game); };
      c.querySelectorAll('.veh-row').forEach(row => {
        const v = game.vehicles.find(x => x.id === row.dataset.id);
        if (!v) return;
        $('.veh-name', row).oninput = e => { v.name = e.target.value; persist(game); };
        $('[data-dec]', row).onclick = () => { Logic.setSeats(game, v.id, Math.max(2, v.seats - 1)); redo(); };
        $('[data-inc]', row).onclick = () => { Logic.setSeats(game, v.id, v.seats + 1); redo(); };
        $('[data-conf]', row).onchange = e => { v.confirmed = e.target.checked; refreshBanner(); };
        $('[data-del]', row).onclick = () => { Logic.removeVehicle(game, v.id); redo(); };
      });
      $('#v-van', c).onclick = () => {
        game.vehicles.push(Model.createVehicle('van', 'Van ' + (game.vehicles.filter(x => x.type === 'van').length + 1), 9)); redo();
      };
      $('#v-car', c).onclick = () => {
        game.vehicles.push(Model.createVehicle('car', 'Car ' + (game.vehicles.filter(x => x.type === 'car').length + 1), 5)); redo();
      };
      $('#v-other', c).onclick = () => {
        const sheet = UI.openSheet(
          '<h3>Other vehicle</h3>' +
          '<label class="field"><span>Name</span><input type="text" id="o-name" placeholder="e.g. Minibus" autocomplete="off"></label>' +
          '<label class="field"><span>Seats (including driver)</span><input type="number" id="o-seats" inputmode="numeric" min="2" value="7"></label>' +
          '<div class="sheet-actions"><button class="btn btn-ghost" id="o-cancel">Cancel</button>' +
          '<button class="btn btn-primary" id="o-add">Add</button></div>');
        $('#o-cancel', sheet).onclick = UI.closeSheet;
        $('#o-add', sheet).onclick = () => {
          const name = $('#o-name', sheet).value.trim() || 'Vehicle';
          const seats = Math.max(2, parseInt($('#o-seats', sheet).value, 10) || 2);
          game.vehicles.push(Model.createVehicle('custom', name, seats));
          UI.closeSheet();
          redo();
        };
      };
    }
  });

  // ---------- attendance ----------
  const OPTS = [['coming', 'Coming'], ['not', 'Not'], ['own', 'Own way']];

  registerStep('attendance', {
    title: "Who's coming",
    render(c, game) {
      game.attendance = game.attendance || {};
      game.playersOut = game.playersOut || [];
      const staff = state.roster.filter(isStaff);
      const players = state.roster.filter(p => p.role === 'player');
      const inCount = players.filter(p => !game.playersOut.includes(p.id)).length;

      const staffHtml = staff.length ? staff.map(p =>
        '<div class="att-row" data-id="' + esc(p.id) + '"><span class="att-name">' + esc(p.name) +
        '<small class="muted"> ' + esc(p.role) + '</small></span><div class="seg att-seg">' +
        OPTS.map(o => '<button type="button" data-a="' + o[0] + '" class="' +
          (game.attendance[p.id] === o[0] ? 'active' : '') + '">' + o[1] + '</button>').join('') +
        '</div></div>').join('') : '<p class="muted">No coaches or staff in the roster yet.</p>';

      const playersHtml = players.map(p => {
        const out = game.playersOut.includes(p.id);
        return '<button type="button" class="player-chip' + (out ? ' out' : '') + '" data-p="' + esc(p.id) +
          '" aria-pressed="' + (!out) + '">' + esc(p.name) + '</button>';
      }).join('');

      c.innerHTML = '<div id="a-banner">' + banner(game) + '</div>' +
        '<h3 class="section-label">Coaches and staff</h3>' + staffHtml +
        '<details class="players-box" id="a-players"' + (playersOpen ? ' open' : '') + '><summary>Players travelling (' +
        inCount + ')</summary><p class="muted small">Tap a player to take them out of the trip.</p>' +
        '<div class="chips">' + (playersHtml || '<span class="muted">No players in the roster yet.</span>') + '</div></details>';

      const redo = () => { persist(game); steps.attendance.render(c, game); };
      const det = $('#a-players', c);
      det.ontoggle = () => { playersOpen = det.open; };
      c.querySelectorAll('.att-row').forEach(row => {
        row.querySelectorAll('button').forEach(b => b.onclick = () => {
          const id = row.dataset.id;
          if (game.attendance[id] === b.dataset.a) delete game.attendance[id];
          else game.attendance[id] = b.dataset.a;
          redo();
        });
      });
      c.querySelectorAll('.player-chip').forEach(b => b.onclick = () => {
        const id = b.dataset.p;
        game.playersOut = game.playersOut.includes(id) ? game.playersOut.filter(x => x !== id) : game.playersOut.concat(id);
        redo();
      });
    }
  });

  return { render, registerStep };
})();
