// Tasks step (department + individual tasks with saved defaults) and Send step (WhatsApp message).
(function () {
  const { $, esc, state } = UI;
  const isStaff = p => p.role === 'coach' || p.role === 'staff';

  // ---------- tasks ----------
  function isDefault(task) {
    const list = task.personId
      ? ((state.roster.find(p => p.id === task.personId) || {}).defaultTasks || [])
      : ((state.settings.departments.find(d => d.id === task.departmentId) || {}).defaultTasks || []);
    return list.includes(task.text);
  }

  function taskRow(task, game) {
    const flagged = Logic.flaggedTasks(game).includes(task);
    return '<div class="task-row' + (flagged ? ' flagged' : '') + '" data-id="' + esc(task.id) + '">' +
      '<div class="task-main"><button type="button" class="task-text" data-edit>' + esc(task.text || '(empty)') + '</button>' +
      (flagged ? '<div class="task-flag"><span class="tag tag-amber">Not coming</span>' +
        '<button type="button" class="link-btn link-dark" data-reassign>Reassign</button></div>' : '') + '</div>' +
      '<button type="button" class="icon-btn" data-more aria-label="Task options">&#8943;</button></div>';
  }

  function addRow(key) {
    return '<div class="task-add" data-key="' + esc(key) + '"><input type="text" placeholder="Add a task" aria-label="Add a task" autocomplete="off">' +
      '<button type="button" class="btn btn-ghost">Add</button></div>';
  }

  function groups(game) {
    const out = state.settings.departments.map(d => ({
      title: d.name, deptId: d.id, members: state.roster.filter(p => p.departmentId === d.id)
    }));
    const orphans = state.roster.filter(p => !state.settings.departments.some(d => d.id === p.departmentId) &&
      (isStaff(p) || game.tasks.some(t => t.personId === p.id)));
    if (orphans.length) out.push({ title: 'No department', deptId: null, members: orphans });
    return out;
  }

  function renderTasks(c, game) {
    game.tasks = game.tasks || [];
    game.attendance = game.attendance || {};
    let html = '<label class="check-row"><input type="checkbox" id="t-on"' + (game.tasksOn ? ' checked' : '') +
      '><span>Include tasks in the plan</span></label>';
    if (game.tasksOn) {
      const gs = groups(game);
      gs.forEach(g => {
        html += '<section class="task-group"><h3 class="task-group-title">' + esc(g.title) + '</h3>';
        if (g.deptId) {
          html += game.tasks.filter(t => !t.personId && t.departmentId === g.deptId).map(t => taskRow(t, game)).join('') +
            addRow('d:' + g.deptId);
        }
        g.members.forEach(p => {
          html += '<div class="task-person"><span class="task-person-name">' + esc(p.name) + '</span>' +
            '<small class="muted"> ' + esc(p.role) + '</small></div>' +
            game.tasks.filter(t => t.personId === p.id).map(t => taskRow(t, game)).join('') + addRow('p:' + p.id);
        });
        html += '</section>';
      });
      // Tasks held by people outside every group (e.g. removed from the roster) stay reachable.
      const shown = new Set(gs.flatMap(g => g.members.map(p => p.id)));
      const deptIds = new Set(state.settings.departments.map(d => d.id));
      const lost = game.tasks.filter(t => t.personId ? !shown.has(t.personId) : !deptIds.has(t.departmentId));
      if (lost.length) {
        html += '<section class="task-group"><h3 class="task-group-title">Other</h3>' +
          lost.map(t => (t.personId ? '<div class="task-person"><span class="task-person-name">' +
            esc(Logic.nameOf(t.personId, game, state.roster, state.today)) + '</span></div>' : '') + taskRow(t, game)).join('') + '</section>';
      }
    }
    c.innerHTML = html;

    const redo = () => { UI.saveGame(game); renderTasks(c, game); };
    $('#t-on', c).onchange = e => { game.tasksOn = e.target.checked; redo(); };

    c.querySelectorAll('.task-add').forEach(row => {
      const input = $('input', row);
      const add = () => {
        const text = input.value.trim();
        if (!text) return;
        const kind = row.dataset.key.slice(0, 1), id = row.dataset.key.slice(2);
        game.tasks.push({ id: Model.uid(), text, departmentId: kind === 'd' ? id : null, personId: kind === 'p' ? id : null, done: false });
        redo();
      };
      $('button', row).onclick = add;
      input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
    });

    c.querySelectorAll('.task-row').forEach(row => {
      const task = game.tasks.find(t => t.id === row.dataset.id);
      if (!task) return;
      $('[data-edit]', row).onclick = () => editSheet(task, redo);
      $('[data-more]', row).onclick = () => menuSheet(game, task, redo);
      const re = $('[data-reassign]', row);
      if (re) re.onclick = () => reassignSheet(game, task, redo);
    });
  }

  function editSheet(task, redo) {
    const sheet = UI.openSheet('<h3>Edit task</h3><p class="muted small">Changes this game only.</p>' +
      '<label class="field"><span>Task</span><input type="text" id="e-text" value="' + esc(task.text) + '" autocomplete="off"></label>' +
      '<div class="sheet-actions"><button class="btn btn-ghost" id="e-cancel">Cancel</button>' +
      '<button class="btn btn-primary" id="e-save">Save</button></div>');
    $('#e-cancel', sheet).onclick = UI.closeSheet;
    $('#e-save', sheet).onclick = () => {
      const t = $('#e-text', sheet).value.trim();
      if (t) task.text = t;
      UI.closeSheet(); redo();
    };
  }

  function persistDefaults(r) {
    state.settings = r.settings; state.roster = r.roster;
    UI.saveSettings(); UI.saveRoster();
  }

  function menuSheet(game, task, redo) {
    const def = isDefault(task);
    const sheet = UI.openSheet('<h3>' + esc(task.text) + '</h3><div class="sheet-list">' +
      (def ? '' : '<button class="btn btn-ghost" id="m-default">Save as default</button>') +
      '<button class="btn btn-ghost" id="m-remove">Remove</button>' +
      (def ? '<button class="btn btn-ghost" id="m-remove-def">Also remove from defaults</button>' : '') +
      '<button class="btn btn-ghost" id="m-close">Close</button></div>');
    $('#m-close', sheet).onclick = UI.closeSheet;
    const md = $('#m-default', sheet);
    if (md) md.onclick = () => {
      persistDefaults(Logic.saveTaskAsDefault(task, state.settings, state.roster));
      UI.closeSheet(); UI.toast('Saved as default');
    };
    const drop = () => { game.tasks = game.tasks.filter(t => t.id !== task.id); };
    $('#m-remove', sheet).onclick = () => { drop(); UI.closeSheet(); redo(); };
    const mr = $('#m-remove-def', sheet);
    if (mr) mr.onclick = () => {
      persistDefaults(Logic.removeTaskDefault(task, state.settings, state.roster));
      drop(); UI.closeSheet(); redo();
    };
  }

  function reassignSheet(game, task, redo) {
    const cands = state.roster.filter(p => isStaff(p) && game.attendance[p.id] === 'coming');
    const sheet = UI.openSheet('<h3>Reassign</h3><p class="muted small">' + esc(task.text) + '</p><div class="sheet-list">' +
      (cands.length ? cands.map(p => '<button class="btn btn-ghost" data-p="' + esc(p.id) + '">' + esc(p.name) +
        ' <span class="muted">&middot; ' + esc(p.role) + '</span></button>').join('')
        : '<p class="muted">Nobody is marked as coming yet.</p>') +
      '<button class="btn btn-ghost" id="r-close">Cancel</button></div>');
    $('#r-close', sheet).onclick = UI.closeSheet;
    sheet.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
      task.personId = b.dataset.p;
      task.departmentId = null; // person tasks are grouped by name in the message
      UI.closeSheet(); redo();
    });
  }

  Wizard.registerStep('tasks', {
    title: 'Tasks',
    render(c, game) {
      Logic.refreshSnapshot(game, state.roster, state.today);
      renderTasks(c, game);
    }
  });

  // ---------- send ----------
  function renderSend(c, game) {
    Logic.refreshSnapshot(game, state.roster, state.today);
    const warns = Share.warnings(game, state.roster, state.today);
    const msg = Share.buildMessage(game, state.roster, state.settings, state.today);
    const canShare = typeof navigator.share === 'function';
    c.innerHTML =
      (warns.length ? '<div class="warn-box"><strong>Check before sending</strong><ul>' +
        warns.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></div>' : '') +
      '<pre class="msg-preview" id="s-msg" tabindex="0">' + esc(msg) + '</pre>' +
      '<div class="send-actions">' +
      (canShare ? '<button type="button" class="btn btn-primary" id="s-share">Share</button>' : '') +
      '<button type="button" class="btn ' + (canShare ? 'btn-ghost' : 'btn-primary') + '" id="s-copy">Copy</button></div>';

    const sh = $('#s-share', c);
    if (sh) sh.onclick = async () => {
      try { await navigator.share({ text: msg }); }
      catch (e) { if (!e || e.name !== 'AbortError') UI.toast('Could not share'); }
    };
    $('#s-copy', c).onclick = async () => {
      try {
        await navigator.clipboard.writeText(msg);
        UI.toast('Copied');
      } catch (e) {
        const range = document.createRange();
        range.selectNodeContents($('#s-msg', c));
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(range);
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (_) { /* ignore */ }
        UI.toast(ok ? 'Copied' : 'Text selected, press copy on your keyboard');
      }
    };
  }

  Wizard.registerStep('send', { title: 'Send', render: renderSend });
})();
