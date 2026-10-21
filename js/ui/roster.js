// Roster: players, coaches and staff. Edits save straight to the store.
(function () {
  const { $, esc, state } = UI;
  let filter = 'player';
  const LABELS = { player: 'Players', coach: 'Coaches', staff: 'Staff' };

  function deptName(id) {
    const d = state.settings.departments.find(x => x.id === id);
    return d ? d.name : '';
  }

  function deptOptions(selected) {
    return '<option value="">No department</option>' + state.settings.departments.map(d =>
      '<option value="' + esc(d.id) + '"' + (d.id === selected ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('');
  }

  function roleSeg(id, role) {
    return '<div class="seg" id="' + id + '">' + ['player', 'coach', 'staff'].map(r =>
      '<button type="button" data-r="' + r + '" class="' + (r === role ? 'active' : '') + '">' + LABELS[r] + '</button>').join('') + '</div>';
  }

  function render(view) {
    const list = state.roster.filter(p => p.role === filter)
      .sort((a, b) => a.name.localeCompare(b.name));
    let html = '<div class="view-head"><h2>Roster</h2><button class="btn btn-primary" id="r-add">Add person</button></div>' +
      '<div class="seg" id="r-filter">' + Object.keys(LABELS).map(r =>
        '<button type="button" data-f="' + r + '" class="' + (r === filter ? 'active' : '') + '">' + LABELS[r] +
        ' <small>' + state.roster.filter(p => p.role === r).length + '</small></button>').join('') + '</div>';
    if (!list.length) {
      html += '<div class="empty"><p>No ' + LABELS[filter].toLowerCase() + ' yet.</p><p class="muted">Tap Add person.</p></div>';
    } else {
      html += '<ul class="person-list">' + list.map(p =>
        '<li><button type="button" class="person-row" data-id="' + esc(p.id) + '"><span class="person-name">' + esc(p.name) + '</span>' +
        (p.role !== 'player' && deptName(p.departmentId) ? '<small class="muted">' + esc(deptName(p.departmentId)) + '</small>' : '') +
        '</button></li>').join('') + '</ul>';
    }
    view.innerHTML = html;
    view.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; render(view); });
    $('#r-add', view).onclick = () => openAdd(view);
    view.querySelectorAll('.person-row').forEach(b => b.onclick = () => openPerson(b.dataset.id, view));
  }

  function openAdd(view) {
    let role = filter;
    const sheet = UI.openSheet('<h3>Add person</h3>' +
      '<label class="field"><span>Name</span><input type="text" id="a-name" autocomplete="off"></label>' +
      '<div class="field"><span>Role</span>' + roleSeg('a-role', role) + '</div>' +
      '<label class="field" id="a-dept-f"><span>Department</span><select id="a-dept">' + deptOptions(null) + '</select></label>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" id="a-cancel">Cancel</button><button class="btn btn-primary" id="a-save">Add</button></div>');
    const sync = () => {
      sheet.querySelectorAll('#a-role button').forEach(b => b.classList.toggle('active', b.dataset.r === role));
      $('#a-dept-f', sheet).hidden = role === 'player';
    };
    sync();
    sheet.querySelectorAll('#a-role button').forEach(b => b.onclick = () => { role = b.dataset.r; sync(); });
    $('#a-cancel', sheet).onclick = UI.closeSheet;
    $('#a-save', sheet).onclick = () => {
      const name = $('#a-name', sheet).value.trim();
      if (!name) { UI.toast('Enter a name'); return; }
      const dept = role === 'player' ? null : ($('#a-dept', sheet).value || null);
      state.roster.push(Model.createPerson(name, role, dept));
      UI.saveRoster();
      filter = role;
      UI.closeSheet();
      render(view);
      UI.toast(name + ' added');
    };
  }

  function openPerson(id, view) {
    const p = state.roster.find(x => x.id === id);
    if (!p) return;
    let role = p.role;
    let tasks = (p.defaultTasks || []).slice();
    const sheet = UI.openSheet('<h3>Edit person</h3>' +
      '<label class="field"><span>Name</span><input type="text" id="e-name" autocomplete="off" value="' + esc(p.name) + '"></label>' +
      '<div class="field"><span>Role</span>' + roleSeg('e-role', role) + '</div>' +
      '<label class="field" id="e-dept-f"><span>Department</span><select id="e-dept">' + deptOptions(p.departmentId) + '</select></label>' +
      '<div class="field" id="e-tasks-f"><span>Default tasks</span><div id="e-tasks"></div>' +
        '<div class="task-add"><input type="text" id="e-newtask" placeholder="Add a default task" aria-label="Add a default task" autocomplete="off">' +
        '<button type="button" class="btn btn-ghost" id="e-addtask">Add</button></div></div>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" id="e-delete">Delete</button><button class="btn btn-primary" id="e-save">Save</button></div>');
    const drawTasks = () => {
      $('#e-tasks', sheet).innerHTML = tasks.map((t, i) =>
        '<div class="task-row"><span class="task-main">' + esc(t) + '</span>' +
        '<button type="button" class="icon-btn" data-rm="' + i + '" aria-label="Remove task">&times;</button></div>').join('');
      sheet.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { tasks.splice(+b.dataset.rm, 1); drawTasks(); });
    };
    const sync = () => {
      sheet.querySelectorAll('#e-role button').forEach(b => b.classList.toggle('active', b.dataset.r === role));
      $('#e-dept-f', sheet).hidden = role === 'player';
      $('#e-tasks-f', sheet).hidden = role === 'player';
    };
    drawTasks(); sync();
    sheet.querySelectorAll('#e-role button').forEach(b => b.onclick = () => { role = b.dataset.r; sync(); });
    const addTask = () => {
      const i = $('#e-newtask', sheet), t = i.value.trim();
      if (!t) return;
      tasks.push(t); i.value = ''; drawTasks();
    };
    $('#e-addtask', sheet).onclick = addTask;
    $('#e-newtask', sheet).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addTask(); } };

    $('#e-save', sheet).onclick = () => {
      const name = $('#e-name', sheet).value.trim();
      if (!name) { UI.toast('Enter a name'); return; }
      const pending = $('#e-newtask', sheet).value.trim();
      if (pending) tasks.push(pending);
      p.name = name;
      p.role = role;
      p.departmentId = role === 'player' ? null : ($('#e-dept', sheet).value || null);
      p.defaultTasks = role === 'player' ? [] : tasks;
      UI.saveRoster();
      filter = role;
      UI.closeSheet();
      render(view);
    };
    $('#e-delete', sheet).onclick = () => {
      const acts = $('.sheet-actions', sheet);
      acts.innerHTML = '<span class="confirm-text">Delete ' + esc(p.name) + '?</span>' +
        '<button class="btn btn-ghost" id="e-no">Cancel</button><button class="btn btn-danger" id="e-yes">Delete</button>';
      $('#e-no', sheet).onclick = () => openPerson(id, view);
      $('#e-yes', sheet).onclick = () => {
        state.roster = state.roster.filter(x => x.id !== id);
        UI.saveRoster();
        UI.closeSheet();
        render(view);
        UI.toast(p.name + ' deleted');
      };
    };
  }

  UI.route('roster', render);
})();
