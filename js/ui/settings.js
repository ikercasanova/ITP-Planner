// Settings: contacts, places, step contacts, how-to text, departments, standing vehicles, backup/restore.
(function () {
  const { $, esc, state } = UI;
  const STEPS = ['details', 'keys', 'vans', 'attendance', 'seating', 'tasks', 'send'];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const save = () => UI.saveSettings();

  function pad(n) { return String(n).padStart(2, '0'); }
  function backupName() {
    const d = new Date();
    return 'game-day-planner-backup-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
  }

  function downloadBackup() {
    UI.flush();
    const blob = new Blob([JSON.stringify(Store.exportAll(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = backupName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function contactCard(c) {
    return '<div class="set-card" data-id="' + esc(c.id) + '">' +
      '<div class="set-grid">' +
      '<label class="field"><span>Name</span><input type="text" data-k="name" value="' + esc(c.name) + '" autocomplete="off"></label>' +
      '<label class="field"><span>Role</span><input type="text" data-k="role" value="' + esc(c.role) + '" autocomplete="off"></label>' +
      '<label class="field"><span>Phone</span><input type="tel" data-k="phone" value="' + esc(c.phone) + '" autocomplete="off"></label>' +
      '<label class="field"><span>Email</span><input type="email" data-k="email" value="' + esc(c.email) + '" autocomplete="off"></label>' +
      '</div><button type="button" class="btn btn-ghost" data-rm-contact>Remove contact</button></div>';
  }

  function render(view) {
    const s = state.settings;
    s.contacts = s.contacts || [];
    s.stepContacts = s.stepContacts || { keys: [], vans: [] };
    s.standingVehicles = s.standingVehicles || [];
    s.places = s.places || [];
    let h = '<div class="view-head"><h2>Settings</h2></div>';

    h += '<h3 class="section-label">Contacts</h3><div id="s-contacts">' + s.contacts.map(contactCard).join('') + '</div>' +
      '<button type="button" class="btn btn-ghost btn-block" id="s-add-contact">Add contact</button>';

    h += '<h3 class="section-label">Places</h3><p class="muted small">Saved Google Maps links. The home field is filled in for every new home game.</p><div id="s-places">' +
      s.places.map(p =>
        '<div class="set-card" data-id="' + esc(p.id) + '">' +
        '<label class="field"><span>Name</span><input type="text" data-pname value="' + esc(p.name) + '" placeholder="e.g. Efferen – Main pitch" autocomplete="off"></label>' +
        '<label class="field"><span>Google Maps link</span><input type="url" data-purl value="' + esc(p.url) + '" autocomplete="off"></label>' +
        '<label class="check-row inline"><input type="radio" name="s-home" data-phome' + (s.homePlaceId === p.id ? ' checked' : '') + '><span>Home field</span></label>' +
        '<button type="button" class="btn btn-ghost" data-rm-place>Remove place</button></div>').join('') + '</div>' +
      '<button type="button" class="btn btn-ghost btn-block" id="s-add-place">Add place</button>';

    h += '<h3 class="section-label">Step contacts</h3><p class="muted small">Contacts shown with Call / WhatsApp buttons on each step. Tap to switch on or off.</p>';
    ['keys', 'vans'].forEach(step => {
      const ids = s.stepContacts[step] || [];
      h += '<div class="set-card"><strong>' + cap(step) + '</strong><div class="chips" data-step="' + step + '">' +
        (s.contacts.length ? s.contacts.map(c =>
          '<button type="button" class="player-chip' + (ids.includes(c.id) ? '' : ' out') + '" data-cid="' + esc(c.id) + '" aria-pressed="' + ids.includes(c.id) + '">' + esc(c.name || 'Unnamed') + '</button>').join('')
          : '<span class="muted">No contacts yet.</span>') + '</div></div>';
    });

    h += '<h3 class="section-label">How-to text</h3>' + STEPS.map(st =>
      '<div class="set-card"><label class="field"><span>' + cap(st) + '</span><textarea data-howto="' + st + '" rows="3">' + esc(s.howTo[st] || '') + '</textarea></label>' +
      '<button type="button" class="btn btn-ghost" data-reset="' + st + '">Reset to default</button></div>').join('');

    h += '<h3 class="section-label">Departments</h3><div id="s-depts">' + s.departments.map(d =>
      '<div class="set-card" data-id="' + esc(d.id) + '"><label class="field"><span>Name</span><input type="text" data-dname value="' + esc(d.name) + '" autocomplete="off"></label>' +
      '<div class="field"><span>Default tasks</span>' + (d.defaultTasks || []).map((t, i) =>
        '<div class="task-row"><span class="task-main">' + esc(t) + '</span><button type="button" class="icon-btn" data-rmtask="' + i + '" aria-label="Remove task">&times;</button></div>').join('') +
      '<div class="task-add"><input type="text" data-newtask placeholder="Add a default task" aria-label="Add a default task" autocomplete="off"><button type="button" class="btn btn-ghost" data-addtask>Add</button></div></div>' +
      '<button type="button" class="btn btn-ghost" data-rm-dept>Delete department</button><p class="set-note" hidden></p></div>').join('') + '</div>' +
      '<button type="button" class="btn btn-ghost btn-block" id="s-add-dept">Add department</button>';

    h += '<h3 class="section-label">Standing vehicles</h3><p class="muted small">Added to every new game and marked confirmed.</p><div id="s-veh">' + s.standingVehicles.map(v =>
      '<div class="set-card" data-id="' + esc(v.id) + '"><div class="set-grid">' +
      '<label class="field"><span>Name</span><input type="text" data-vname value="' + esc(v.name) + '" autocomplete="off"></label>' +
      '<label class="field"><span>Seats (incl. driver)</span><input type="number" inputmode="numeric" min="2" max="20" data-vseats value="' + esc(v.seats) + '"></label></div>' +
      '<button type="button" class="btn btn-ghost" data-rm-veh>Remove vehicle</button></div>').join('') + '</div>' +
      '<button type="button" class="btn btn-ghost btn-block" id="s-add-veh">Add vehicle</button>';

    h += '<h3 class="section-label">Backup</h3><div class="set-card"><p class="muted small">Games, roster and settings live only on this device. Download a backup now and then.</p>' +
      '<div class="send-actions"><button type="button" class="btn btn-primary" id="s-backup">Download backup</button>' +
      '<button type="button" class="btn btn-ghost" id="s-restore">Restore from file</button></div>' +
      '<input type="file" id="s-file" accept="application/json,.json">' +
      '<p class="set-error" id="s-error" role="alert" hidden></p></div>';

    view.innerHTML = h;
    wire(view);
  }

  function wire(view) {
    const s = state.settings;
    const again = () => render(view);

    view.querySelectorAll('#s-contacts .set-card').forEach(card => {
      const c = s.contacts.find(x => x.id === card.dataset.id);
      card.querySelectorAll('input[data-k]').forEach(i => i.oninput = () => {
        c[i.dataset.k] = i.value; save();
        if (i.dataset.k === 'name') {
          view.querySelectorAll('[data-cid]').forEach(chip => {
            if (chip.dataset.cid === c.id) chip.textContent = c.name || 'Unnamed';
          });
        }
      });
      $('[data-rm-contact]', card).onclick = () => {
        s.contacts = s.contacts.filter(x => x.id !== c.id);
        Object.keys(s.stepContacts).forEach(k => { s.stepContacts[k] = (s.stepContacts[k] || []).filter(id => id !== c.id); });
        save(); again();
      };
    });
    $('#s-add-contact', view).onclick = () => {
      s.contacts.push({ id: Model.uid(), name: '', role: '', phone: '', email: '' });
      save(); again();
    };

    view.querySelectorAll('#s-places .set-card').forEach(card => {
      const p = s.places.find(x => x.id === card.dataset.id);
      $('[data-pname]', card).oninput = e => { p.name = e.target.value; save(); };
      $('[data-purl]', card).oninput = e => { p.url = e.target.value.trim(); save(); };
      $('[data-phome]', card).onchange = () => { s.homePlaceId = p.id; save(); };
      $('[data-rm-place]', card).onclick = () => {
        s.places = s.places.filter(x => x.id !== p.id);
        if (s.homePlaceId === p.id) s.homePlaceId = null;
        save(); again();
      };
    });
    $('#s-add-place', view).onclick = () => {
      s.places.push(Model.createPlace('', ''));
      save(); again();
    };

    view.querySelectorAll('[data-step] [data-cid]').forEach(b => b.onclick = () => {
      const step = b.parentElement.dataset.step;
      const list = s.stepContacts[step] = s.stepContacts[step] || [];
      const i = list.indexOf(b.dataset.cid);
      if (i >= 0) list.splice(i, 1); else list.push(b.dataset.cid);
      save(); again();
    });

    view.querySelectorAll('[data-howto]').forEach(t => t.oninput = () => { s.howTo[t.dataset.howto] = t.value; save(); });
    view.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => {
      s.howTo[b.dataset.reset] = Model.defaultSettings().howTo[b.dataset.reset];
      save(); again(); UI.toast('Reset to default');
    });

    view.querySelectorAll('#s-depts .set-card').forEach(card => {
      const d = s.departments.find(x => x.id === card.dataset.id);
      $('[data-dname]', card).oninput = e => { d.name = e.target.value; save(); };
      card.querySelectorAll('[data-rmtask]').forEach(b => b.onclick = () => { d.defaultTasks.splice(+b.dataset.rmtask, 1); save(); again(); });
      const add = () => {
        const i = $('[data-newtask]', card), t = i.value.trim();
        if (!t) return;
        d.defaultTasks = d.defaultTasks || [];
        d.defaultTasks.push(t); save(); again();
      };
      $('[data-addtask]', card).onclick = add;
      $('[data-newtask]', card).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
      $('[data-rm-dept]', card).onclick = () => {
        const members = state.roster.filter(p => p.departmentId === d.id);
        if (members.length) {
          const note = $('.set-note', card);
          note.textContent = 'Cannot delete ' + (d.name || 'this department') + ': ' + members.length + ' ' +
            (members.length === 1 ? 'person is' : 'people are') + ' in it (' + members.map(m => m.name).join(', ') + '). Move them in the Roster first.';
          note.hidden = false;
          return;
        }
        s.departments = s.departments.filter(x => x.id !== d.id);
        save(); again();
      };
    });
    $('#s-add-dept', view).onclick = () => {
      s.departments.push({ id: Model.uid(), name: 'New department', defaultTasks: [] });
      save(); again();
    };

    view.querySelectorAll('#s-veh .set-card').forEach(card => {
      const v = s.standingVehicles.find(x => x.id === card.dataset.id);
      $('[data-vname]', card).oninput = e => { v.name = e.target.value; save(); };
      const seats = $('[data-vseats]', card);
      seats.oninput = () => {
        const n = parseInt(seats.value, 10);
        if (n >= 2 && n <= 20) { v.seats = n; save(); }
      };
      seats.onchange = () => {
        const n = Math.min(20, Math.max(2, parseInt(seats.value, 10) || v.seats || 2));
        v.seats = n; seats.value = n; save();
      };
      $('[data-rm-veh]', card).onclick = () => { s.standingVehicles = s.standingVehicles.filter(x => x.id !== v.id); save(); again(); };
    });
    $('#s-add-veh', view).onclick = () => {
      s.standingVehicles.push({ id: Model.uid(), name: 'New vehicle', type: 'custom', seats: 5 });
      save(); again();
    };

    const err = $('#s-error', view);
    const showErr = msg => { err.textContent = msg; err.hidden = false; };
    $('#s-backup', view).onclick = () => { downloadBackup(); UI.toast('Backup downloaded'); };
    $('#s-restore', view).onclick = () => { err.hidden = true; $('#s-file', view).click(); };
    $('#s-file', view).onchange = e => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      err.hidden = true;
      const reader = new FileReader();
      reader.onerror = () => showErr('Could not read that file.');
      reader.onload = () => {
        let data;
        try { data = JSON.parse(reader.result); } catch (x) { showErr('Not a valid backup file.'); return; }
        confirmRestore(data, view, showErr);
      };
      reader.readAsText(file);
    };
  }

  function confirmRestore(data, view, showErr) {
    const sheet = UI.openSheet('<h3>Restore backup</h3>' +
      '<p>This replaces all games, roster and settings on this device</p>' +
      '<p class="muted small">A backup of your current data downloads first.</p>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" id="rs-no">Cancel</button><button class="btn btn-danger" id="rs-yes">Replace everything</button></div>');
    $('#rs-no', sheet).onclick = UI.closeSheet;
    $('#rs-yes', sheet).onclick = () => {
      downloadBackup();
      const res = Store.importAll(JSON.parse(JSON.stringify(data)));
      UI.closeSheet();
      if (!res.ok) { showErr(res.error || 'Restore failed.'); return; }
      UI.loadState();
      render(view);
      UI.toast('Backup restored');
    };
  }

  UI.route('settings', render);
})();
