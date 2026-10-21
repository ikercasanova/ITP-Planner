// Seating step: tap a person to select, tap a seat to place them.
(function () {
  const { $, esc, state } = UI;
  let selected = null;

  function seatedSet(game) {
    const s = new Set();
    game.vehicles.forEach(v => {
      if (v.driverId) s.add(v.driverId);
      v.passengerIds.forEach(id => s.add(id));
    });
    return s;
  }

  function roleOf(id) {
    const p = state.roster.find(x => x.id === id);
    return p ? p.role : 'staff';
  }

  function chip(id, game, extra) {
    const name = Logic.nameOf(id, game, state.roster, state.today);
    return '<button type="button" class="seat-chip role-' + esc(roleOf(id)) + (selected === id ? ' selected' : '') +
      '" data-person="' + esc(id) + '">' + esc(name) + (extra || '') + '</button>';
  }

  function slot(game, v, kind, personId) {
    const attrs = ' data-veh="' + esc(v.id) + '" data-kind="' + kind + '"';
    if (personId) {
      return '<button type="button" class="seat-slot filled role-' + esc(roleOf(personId)) + (selected === personId ? ' selected' : '') +
        '"' + attrs + ' data-person="' + esc(personId) + '"><span class="slot-label">' + (kind === 'driver' ? 'Driver' : 'Seat') +
        '</span><span class="slot-name">' + esc(Logic.nameOf(personId, game, state.roster, state.today)) + '</span></button>';
    }
    return '<button type="button" class="seat-slot empty"' + attrs + '><span class="slot-label">' +
      (kind === 'driver' ? 'Driver' : 'Seat') + '</span><span class="slot-name">Empty</span></button>';
  }

  function vehicleCard(game, v) {
    const used = (v.driverId ? 1 : 0) + v.passengerIds.length;
    const slots = [slot(game, v, 'driver', v.driverId)];
    for (let i = 0; i < Math.max(0, v.seats - 1); i++) slots.push(slot(game, v, 'pass', v.passengerIds[i] || null));
    const meet = (v.meetingPoint || v.meetingTime)
      ? '<div class="veh-meet">Meets: ' + esc([v.meetingPoint, v.meetingTime].filter(Boolean).join(' at ')) + '</div>' : '';
    return '<section class="seat-card" data-id="' + esc(v.id) + '"><header class="seat-card-head">' +
      '<div class="seat-card-title"><strong>' + esc(v.name) + ' &middot; ' + used + '/' + esc(v.seats) + '</strong>' +
      (v.confirmed ? '' : '<span class="tag tag-tbc">to be confirmed</span>') +
      (v.driverId ? '' : '<span class="tag tag-warn">No driver</span>') + '</div>' +
      '<button type="button" class="icon-btn" data-more aria-label="Meeting point for ' + esc(v.name) + '">&hellip;</button></header>' +
      meet + '<div class="seat-grid">' + slots.join('') + '</div></section>';
  }

  function render(c, game) {
    const seated = seatedSet(game);
    if (selected && !seated.has(selected) && !Logic.unseated(game, state.roster, state.today).includes(selected)) selected = null;
    const un = Logic.unseated(game, state.roster, state.today);
    const hint = selected
      ? 'Placing <strong>' + esc(Logic.nameOf(selected, game, state.roster, state.today)) + '</strong> &middot; tap a seat <button type="button" class="link-btn" id="s-cancel">Cancel</button>'
      : (un.length ? 'Tap a person, then a seat' : 'Everyone is seated');
    c.innerHTML =
      '<div class="unseated-strip"><div class="strip-head"><span>Unseated (' + un.length + ')</span><span class="strip-hint">' + hint + '</span></div>' +
      '<div class="chips">' + (un.length ? un.map(id => chip(id, game)).join('') : '') + '</div></div>' +
      (game.vehicles.length ? game.vehicles.map(v => vehicleCard(game, v)).join('')
        : '<div class="card empty"><p class="muted">No vehicles yet. Add them in the Vans step.</p></div>');

    const redo = () => { UI.saveGame(game); render(c, game); };
    const cancel = $('#s-cancel', c);
    if (cancel) cancel.onclick = () => { selected = null; render(c, game); };

    c.querySelectorAll('.unseated-strip .seat-chip').forEach(b => b.onclick = () => {
      selected = selected === b.dataset.person ? null : b.dataset.person;
      render(c, game);
    });

    c.querySelectorAll('.seat-card').forEach(card => {
      const v = game.vehicles.find(x => x.id === card.dataset.id);
      if (!v) return;
      $('[data-more]', card).onclick = () => meetingSheet(v, redo);
      card.querySelectorAll('.seat-slot').forEach(s => s.onclick = () => {
        const kind = s.dataset.kind;
        if (s.classList.contains('empty')) {
          if (!selected) { UI.toast('Tap a person first'); return; }
          const r = Logic.seat(game, selected, v.id, kind === 'driver', state.roster);
          if (!r.ok) { UI.toast(r.error); return; }
          selected = null;
          redo();
        } else {
          personSheet(game, s.dataset.person, redo, c);
        }
      });
    });
  }

  function personSheet(game, id, redo, c) {
    const sheet = UI.openSheet('<h3>' + esc(Logic.nameOf(id, game, state.roster, state.today)) + '</h3>' +
      '<div class="sheet-list"><button class="btn btn-ghost" id="p-move">Move</button>' +
      '<button class="btn btn-ghost" id="p-unseat">Unseat</button>' +
      '<button class="btn btn-ghost" id="p-close">Close</button></div>');
    $('#p-move', sheet).onclick = () => { selected = id; UI.closeSheet(); render(c, game); };
    $('#p-unseat', sheet).onclick = () => { Logic.unseat(game, id); if (selected === id) selected = null; UI.closeSheet(); redo(); };
    $('#p-close', sheet).onclick = UI.closeSheet;
  }

  function meetingSheet(v, redo) {
    const sheet = UI.openSheet('<h3>' + esc(v.name) + '</h3>' +
      '<p class="muted small">Only fill these in if this vehicle meets somewhere different from the game default.</p>' +
      '<label class="field"><span>Meeting point</span><input type="text" id="m-point" value="' + esc(v.meetingPoint) + '" autocomplete="off"></label>' +
      '<label class="field"><span>Meeting time</span><input type="time" id="m-time" value="' + esc(v.meetingTime) + '"></label>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" id="m-clear">Clear</button>' +
      '<button class="btn btn-primary" id="m-save">Save</button></div>');
    $('#m-clear', sheet).onclick = () => { v.meetingPoint = ''; v.meetingTime = ''; UI.closeSheet(); redo(); };
    $('#m-save', sheet).onclick = () => {
      v.meetingPoint = $('#m-point', sheet).value.trim();
      v.meetingTime = $('#m-time', sheet).value;
      UI.closeSheet(); redo();
    };
  }

  Wizard.registerStep('seating', {
    title: 'Seating',
    render(c, game) {
      selected = null;
      Logic.refreshSnapshot(game, state.roster, state.today); // drop people removed from the roster
      render(c, game);
    }
  });
})();
