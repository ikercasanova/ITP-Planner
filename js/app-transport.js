const TransportApp = (() => {
  let plan = null;
  let saveTimer = null;

  /* ── helpers ── */
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);

  function getAssignedIds() {
    const ids = new Set();
    if (!plan) return ids;
    for (const v of plan.vehicles) {
      if (v.driverId) ids.add(v.driverId);
      v.passengerIds.forEach(id => ids.add(id));
    }
    return ids;
  }

  function getUnassigned() {
    const assigned = getAssignedIds();
    return plan ? plan.people.filter(p => !assigned.has(p.id)) : [];
  }

  function maxPassengers(v) {
    return v.hasDriver ? v.capacity - 1 : v.capacity;
  }

  function vehicleIcon(type) {
    return type === 'van' ? '\uD83D\uDE90' : type === 'car' ? '\uD83D\uDE97' : '\u2709';
  }

  function roleColor(role) {
    return role === 'player' ? '#0f3460' : role === 'staff' ? '#e94560' : '#533483';
  }

  function roleBg(role) {
    return role === 'player' ? '#0f346018' : role === 'staff' ? '#e9456018' : '#53348318';
  }

  /* ── auto-save ── */
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (plan) TransportDB.savePlan(plan); }, 500);
  }

  /* ── render roster ── */
  function renderRoster() {
    const container = $('#roster-list');
    const unassigned = getUnassigned();

    if (!plan || plan.people.length === 0) {
      container.innerHTML = '<p class="empty-msg">Add players and staff to get started</p>';
      return;
    }

    const groups = { player: [], coach: [], staff: [] };
    unassigned.forEach(p => groups[p.role]?.push(p));

    let html = '';
    for (const [role, people] of Object.entries(groups)) {
      if (people.length === 0) continue;
      html += `<div class="role-group"><div class="role-label" style="color:${roleColor(role)}">${role}s</div>`;
      people.forEach(p => {
        html += `<div class="person-chip" draggable="true" data-id="${p.id}" style="background:${roleColor(p.role)}">
          <span class="chip-name">${esc(p.name)}</span>
          <button class="chip-del" data-person-del="${p.id}" title="Remove">&times;</button>
        </div>`;
      });
      html += '</div>';
    }

    if (unassigned.length === 0 && plan.people.length > 0) {
      html = '<p class="empty-msg">All people assigned!</p>';
    }

    container.innerHTML = html;
    bindDragSources();
  }

  /* ── render vehicles ── */
  function renderVehicles() {
    const container = $('#vehicle-grid');

    if (!plan || plan.vehicles.length === 0) {
      container.innerHTML = '<div class="empty-vehicle"><p>Add a vehicle to begin planning</p></div>';
      return;
    }

    let html = '';
    plan.vehicles.forEach(v => {
      const occupants = (v.driverId ? 1 : 0) + v.passengerIds.length;
      html += `<div class="vehicle-card" data-vehicle="${v.id}">
        <div class="vehicle-header">
          <span class="vehicle-icon">${vehicleIcon(v.type)}</span>
          <span class="vehicle-name" data-edit-vehicle="${v.id}">${esc(v.name)}</span>
          <span class="vehicle-count">${occupants}/${v.capacity}</span>
          <button class="vehicle-del" data-vehicle-del="${v.id}" title="Delete vehicle">&times;</button>
        </div>
        <div class="vehicle-slots">`;

      // driver slot
      if (v.hasDriver) {
        const driver = v.driverId ? plan.people.find(p => p.id === v.driverId) : null;
        html += `<div class="slot driver-slot ${driver ? 'occupied' : ''}" data-vehicle="${v.id}" data-slot="driver">`;
        if (driver) {
          html += `<span class="slot-chip" style="background:${roleColor(driver.role)}" data-unassign="${driver.id}" data-from="${v.id}">${esc(driver.name)}</span>`;
        } else {
          html += '<span class="slot-label">Driver</span>';
        }
        html += '</div>';
      }

      // passenger slots
      const maxP = maxPassengers(v);
      for (let i = 0; i < maxP; i++) {
        const pid = v.passengerIds[i];
        const person = pid ? plan.people.find(p => p.id === pid) : null;
        html += `<div class="slot passenger-slot ${person ? 'occupied' : ''}" data-vehicle="${v.id}" data-slot="passenger">`;
        if (person) {
          html += `<span class="slot-chip" style="background:${roleColor(person.role)}" data-unassign="${person.id}" data-from="${v.id}">${esc(person.name)}</span>`;
        }
        html += '</div>';
      }

      // meeting override
      const hasOverride = v.meetingPoint || v.meetingTime;
      html += `<div class="vehicle-meeting">`;
      if (hasOverride) {
        html += `<div class="meeting-override-active">`;
        if (v.meetingTime) html += `<span class="meeting-tag">\u23F0 ${esc(v.meetingTime)}</span>`;
        if (v.meetingPoint) html += `<span class="meeting-tag">\uD83D\uDCCD ${esc(v.meetingPoint)}</span>`;
        html += `<button class="meeting-edit-btn" data-meeting-edit="${v.id}">Edit</button>`;
        html += `<button class="meeting-clear-btn" data-meeting-clear="${v.id}">&times;</button>`;
        html += `</div>`;
      } else {
        html += `<button class="meeting-set-btn" data-meeting-edit="${v.id}">Different meeting point/time?</button>`;
      }
      html += `</div>`;

      html += '</div></div>';
    });

    container.innerHTML = html;
    bindDropTargets();
  }

  function render() {
    renderRoster();
    renderVehicles();
    renderPlanSelector();
  }

  /* ── drag & drop ── */
  let draggedId = null;

  function bindDragSources() {
    $$('.person-chip[draggable]').forEach(el => {
      el.addEventListener('dragstart', e => {
        draggedId = el.dataset.id;
        el.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedId);
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('dragging');
        draggedId = null;
      });
    });
  }

  function bindDropTargets() {
    $$('.slot:not(.occupied)').forEach(slot => {
      slot.addEventListener('dragover', e => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        slot.classList.add('drag-over');
      });
      slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
      slot.addEventListener('drop', e => {
        e.preventDefault();
        slot.classList.remove('drag-over');
        const personId = e.dataTransfer.getData('text/plain');
        const vehicleId = slot.dataset.vehicle;
        const slotType = slot.dataset.slot;
        assignPerson(personId, vehicleId, slotType);
      });
    });

    // also allow drop on vehicle card itself (auto-assign to first open slot)
    $$('.vehicle-card').forEach(card => {
      card.addEventListener('dragover', e => {
        if (e.target.closest('.slot')) return; // let slot handle it
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        card.classList.add('drag-over-card');
      });
      card.addEventListener('dragleave', e => {
        if (!card.contains(e.relatedTarget)) card.classList.remove('drag-over-card');
      });
      card.addEventListener('drop', e => {
        if (e.target.closest('.slot')) return;
        e.preventDefault();
        card.classList.remove('drag-over-card');
        const personId = e.dataTransfer.getData('text/plain');
        const vehicleId = card.dataset.vehicle;
        autoAssign(personId, vehicleId);
      });
    });
  }

  function assignPerson(personId, vehicleId, slotType) {
    const v = plan.vehicles.find(x => x.id === vehicleId);
    if (!v) return;

    // remove from any current assignment first
    unassignPerson(personId, true);

    if (slotType === 'driver') {
      if (v.driverId) unassignPerson(v.driverId, true); // bump current driver
      v.driverId = personId;
    } else {
      if (v.passengerIds.length >= maxPassengers(v)) {
        rejectDrop(vehicleId);
        return;
      }
      v.passengerIds.push(personId);
    }

    scheduleSave();
    render();
  }

  function autoAssign(personId, vehicleId) {
    const v = plan.vehicles.find(x => x.id === vehicleId);
    if (!v) return;

    // try driver slot first if empty
    if (v.hasDriver && !v.driverId) {
      assignPerson(personId, vehicleId, 'driver');
    } else if (v.passengerIds.length < maxPassengers(v)) {
      assignPerson(personId, vehicleId, 'passenger');
    } else {
      rejectDrop(vehicleId);
    }
  }

  function unassignPerson(personId, silent) {
    if (!plan) return;
    for (const v of plan.vehicles) {
      if (v.driverId === personId) { v.driverId = null; break; }
      const idx = v.passengerIds.indexOf(personId);
      if (idx >= 0) { v.passengerIds.splice(idx, 1); break; }
    }
    if (!silent) { scheduleSave(); render(); }
  }

  function rejectDrop(vehicleId) {
    const card = $(`.vehicle-card[data-vehicle="${vehicleId}"]`);
    if (card) {
      card.classList.add('reject');
      setTimeout(() => card.classList.remove('reject'), 500);
    }
  }

  /* ── plan selector ── */
  function renderPlanSelector() {
    const sel = $('#plan-select');
    const plans = TransportDB.getPlans();
    let html = '<option value="" disabled>Saved Plans</option>';
    plans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    plans.forEach(p => {
      const selected = plan && p.id === plan.id ? ' selected' : '';
      html += `<option value="${p.id}"${selected}>${esc(p.title)} (${p.date})</option>`;
    });
    sel.innerHTML = html;
    if (!plan) sel.value = '';

    // update header fields
    if (plan) {
      $('#plan-title').value = plan.title;
      $('#plan-date').value = plan.date;
      $('#plan-opponent').value = plan.opponent || '';
      $('#plan-kickoff').value = plan.kickoff || '';
      $('#plan-location').value = plan.locationUrl || '';
      $('#plan-meeting-point').value = plan.meetingPoint || '';
      $('#plan-meeting-time').value = plan.meetingTime || '';
    }
  }

  /* ── people management ── */
  function addPerson() {
    const nameInput = $('#person-name');
    const roleSelect = $('#person-role');
    const name = nameInput.value.trim();
    if (!name || !plan) return;

    plan.people.push(TransportDB.createPerson(name, roleSelect.value));
    nameInput.value = '';
    nameInput.focus();
    scheduleSave();
    render();
  }

  function deletePerson(id) {
    if (!plan) return;
    unassignPerson(id, true);
    plan.people = plan.people.filter(p => p.id !== id);
    scheduleSave();
    render();
  }

  function editPerson(id) {
    const person = plan?.people.find(p => p.id === id);
    if (!person) return;

    const chip = $(`.person-chip[data-id="${id}"] .chip-name, .slot-chip[data-unassign="${id}"]`);
    if (!chip) return;

    const currentName = person.name;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentName;
    input.className = 'inline-edit';
    chip.replaceWith(input);
    input.focus();
    input.select();

    const commit = () => {
      const newName = input.value.trim();
      if (newName && newName !== currentName) {
        person.name = newName;
        scheduleSave();
      }
      render();
    };

    input.addEventListener('blur', commit);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { input.value = currentName; input.blur(); }
    });
  }

  /* ── vehicle management ── */
  function showAddVehicle() {
    const modal = $('#add-vehicle-modal');
    modal.classList.add('visible');
    $('#custom-fields').style.display = 'none';
  }

  function addVehiclePreset(type) {
    if (!plan) return;
    if (type === 'van') {
      const count = plan.vehicles.filter(v => v.type === 'van').length + 1;
      plan.vehicles.push(TransportDB.createVehicle('van', `K\u00f6ln Van ${count}`, 9, true));
    } else if (type === 'car') {
      const count = plan.vehicles.filter(v => v.type === 'car').length + 1;
      plan.vehicles.push(TransportDB.createVehicle('car', `Car ${count}`, 5, true));
    }
    $('#add-vehicle-modal').classList.remove('visible');
    scheduleSave();
    render();
  }

  function showCustomFields() {
    $('#custom-fields').style.display = 'block';
    $('#custom-name').focus();
  }

  function addVehicleCustom() {
    const name = $('#custom-name').value.trim();
    const capacity = parseInt($('#custom-capacity').value, 10);
    const hasDriver = $('#custom-driver').checked;
    if (!name || !capacity || capacity < 1 || !plan) return;

    plan.vehicles.push(TransportDB.createVehicle('custom', name, capacity, hasDriver));
    $('#add-vehicle-modal').classList.remove('visible');
    $('#custom-name').value = '';
    $('#custom-capacity').value = '5';
    $('#custom-driver').checked = false;
    scheduleSave();
    render();
  }

  function deleteVehicle(id) {
    const v = plan?.vehicles.find(x => x.id === id);
    if (!v) return;

    const occupants = (v.driverId ? 1 : 0) + v.passengerIds.length;
    if (occupants > 0 && !confirm(`"${v.name}" has ${occupants} people assigned. Delete and unassign them?`)) return;

    plan.vehicles = plan.vehicles.filter(x => x.id !== id);
    scheduleSave();
    render();
  }

  /* ── plan actions ── */
  function newPlan() {
    plan = TransportDB.createPlan();
    TransportDB.savePlan(plan);
    render();
  }

  function loadPlan(id) {
    const loaded = TransportDB.getPlan(id);
    if (loaded) { plan = loaded; render(); }
  }

  function deletePlanById(id) {
    if (!confirm('Delete this plan?')) return;
    TransportDB.deletePlan(id);
    if (plan && plan.id === id) { plan = null; render(); }
    else renderPlanSelector();
  }

  function updatePlanTitle(title) {
    if (plan) { plan.title = title; scheduleSave(); renderPlanSelector(); }
  }

  function updatePlanDate(date) {
    if (plan) { plan.date = date; scheduleSave(); renderPlanSelector(); }
  }

  /* ── vehicle meeting override ── */
  function editVehicleMeeting(vehicleId) {
    const v = plan?.vehicles.find(x => x.id === vehicleId);
    if (!v) return;

    const container = $(`.vehicle-card[data-vehicle="${vehicleId}"] .vehicle-meeting`);
    if (!container) return;

    container.innerHTML = `
      <div class="meeting-inline-form">
        <input type="text" class="meeting-input" id="vm-point-${vehicleId}" placeholder="Meeting point" value="${esc(v.meetingPoint || '')}">
        <input type="time" class="meeting-input" id="vm-time-${vehicleId}" value="${v.meetingTime || ''}">
        <button class="btn btn-primary meeting-save-btn" style="padding:4px 10px;font-size:11px">OK</button>
      </div>`;

    const save = () => {
      v.meetingPoint = $(`#vm-point-${vehicleId}`).value.trim();
      v.meetingTime = $(`#vm-time-${vehicleId}`).value;
      scheduleSave();
      render();
    };

    container.querySelector('.meeting-save-btn').addEventListener('click', save);
    container.querySelectorAll('.meeting-input').forEach(inp => {
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
    });

    $(`#vm-point-${vehicleId}`).focus();
  }

  function clearVehicleMeeting(vehicleId) {
    const v = plan?.vehicles.find(x => x.id === vehicleId);
    if (!v) return;
    v.meetingPoint = '';
    v.meetingTime = '';
    scheduleSave();
    render();
  }

  /* ── share ── */
  function generateShareText() {
    if (!plan) return '';
    const lines = [];

    // header
    lines.push(`\u26BD *ITP Game Day \u2014 ${plan.date}*`);
    if (plan.opponent) lines.push(`\uD83C\uDD9A vs. ${plan.opponent}`);
    if (plan.kickoff) lines.push(`\u23F0 Kick-off: ${plan.kickoff}`);
    if (plan.locationUrl) lines.push(`\uD83D\uDCCD ${plan.locationUrl}`);

    // default meeting info
    if (plan.meetingPoint || plan.meetingTime) {
      let meetLine = '\uD83D\uDCCD Meeting:';
      if (plan.meetingTime) meetLine += ` ${plan.meetingTime}`;
      if (plan.meetingPoint) meetLine += ` at ${plan.meetingPoint}`;
      lines.push(meetLine);
    }

    lines.push('');

    // vehicles
    for (const v of plan.vehicles) {
      const icon = vehicleIcon(v.type);
      lines.push(`${icon} *${v.name}*`);

      // show meeting override if different from default
      const vPoint = v.meetingPoint || '';
      const vTime = v.meetingTime || '';
      const hasDifferentMeeting = vPoint || vTime;
      if (hasDifferentMeeting) {
        let mLine = '   \uD83D\uDCCD';
        if (vTime) mLine += ` ${vTime}`;
        if (vPoint) mLine += ` at ${vPoint}`;
        lines.push(mLine);
      }

      if (v.hasDriver) {
        const driver = v.driverId ? plan.people.find(p => p.id === v.driverId) : null;
        lines.push(`   \uD83D\uDE97 Driver: ${driver ? driver.name : '(empty)'}`);
      }

      const passengers = v.passengerIds
        .map(id => plan.people.find(p => p.id === id))
        .filter(Boolean)
        .map(p => p.name);

      if (passengers.length > 0) {
        lines.push(`   \uD83D\uDC65 ${passengers.join(', ')}`);
      } else if (!v.driverId || !v.hasDriver) {
        lines.push('   (empty)');
      }

      lines.push('');
    }

    // unassigned
    const unassigned = getUnassigned();
    if (unassigned.length > 0) {
      lines.push(`\u26A0\uFE0F *Unassigned:* ${unassigned.map(p => p.name).join(', ')}`);
    }

    return lines.join('\n').trim();
  }

  function sharePlan() {
    const text = generateShareText();
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
      const btn = $('#btn-share');
      btn.textContent = '\u2705 Copied!';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.innerHTML = '\uD83D\uDCCB Share Plan';
        btn.classList.remove('copied');
      }, 2000);
    });
  }

  /* ── escape html ── */
  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  /* ── init ── */
  function init() {
    // add person
    $('#btn-add-person').addEventListener('click', addPerson);
    $('#person-name').addEventListener('keydown', e => { if (e.key === 'Enter') addPerson(); });

    // plan controls
    $('#btn-new-plan').addEventListener('click', newPlan);
    $('#plan-select').addEventListener('change', e => loadPlan(e.target.value));
    $('#plan-title').addEventListener('change', e => updatePlanTitle(e.target.value));
    $('#plan-date').addEventListener('change', e => updatePlanDate(e.target.value));
    $('#plan-opponent').addEventListener('change', e => { if (plan) { plan.opponent = e.target.value; scheduleSave(); } });
    $('#plan-kickoff').addEventListener('change', e => { if (plan) { plan.kickoff = e.target.value; scheduleSave(); } });
    $('#plan-location').addEventListener('change', e => { if (plan) { plan.locationUrl = e.target.value; scheduleSave(); } });
    $('#plan-meeting-point').addEventListener('change', e => { if (plan) { plan.meetingPoint = e.target.value; scheduleSave(); } });
    $('#plan-meeting-time').addEventListener('change', e => { if (plan) { plan.meetingTime = e.target.value; scheduleSave(); } });
    $('#btn-save').addEventListener('click', () => { if (plan) TransportDB.savePlan(plan); });
    $('#btn-share').addEventListener('click', sharePlan);

    // add vehicle modal
    $('#btn-add-vehicle').addEventListener('click', showAddVehicle);
    $('#add-vehicle-modal').addEventListener('click', e => {
      if (e.target === e.currentTarget) e.target.classList.remove('visible');
    });
    $('#btn-add-van').addEventListener('click', () => addVehiclePreset('van'));
    $('#btn-add-car').addEventListener('click', () => addVehiclePreset('car'));
    $('#btn-show-custom').addEventListener('click', showCustomFields);
    $('#btn-add-custom').addEventListener('click', addVehicleCustom);

    // delegation for dynamic elements
    document.addEventListener('click', e => {
      if (document.getElementById('main-transport').style.display === 'none') return;
      const delPerson = e.target.closest('[data-person-del]');
      if (delPerson) { deletePerson(delPerson.dataset.personDel); return; }

      const unassign = e.target.closest('[data-unassign]');
      if (unassign) { unassignPerson(unassign.dataset.unassign); return; }

      const delVehicle = e.target.closest('[data-vehicle-del]');
      if (delVehicle) { e.stopPropagation(); deleteVehicle(delVehicle.dataset.vehicleDel); return; }

      const editV = e.target.closest('[data-edit-vehicle]');
      if (editV) { editVehicleInline(editV.dataset.editVehicle); return; }

      const meetingEdit = e.target.closest('[data-meeting-edit]');
      if (meetingEdit) { editVehicleMeeting(meetingEdit.dataset.meetingEdit); return; }

      const meetingClear = e.target.closest('[data-meeting-clear]');
      if (meetingClear) { clearVehicleMeeting(meetingClear.dataset.meetingClear); return; }

      const chipName = e.target.closest('.chip-name');
      if (chipName) {
        const chip = chipName.closest('.person-chip');
        if (chip) editPerson(chip.dataset.id);
      }
    });

    // load most recent plan or start fresh
    const plans = TransportDB.getPlans();
    if (plans.length > 0) {
      plans.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      plan = TransportDB.getPlan(plans[0].id);
    }
    render();
  }

  function editVehicleInline(id) {
    const v = plan?.vehicles.find(x => x.id === id);
    if (!v) return;
    const el = $(`[data-edit-vehicle="${id}"]`);
    if (!el) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = v.name;
    input.className = 'inline-edit';
    el.replaceWith(input);
    input.focus();
    input.select();

    const commit = () => {
      const val = input.value.trim();
      if (val && val !== v.name) { v.name = val; scheduleSave(); }
      render();
    };
    input.addEventListener('blur', commit);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { input.value = v.name; input.blur(); }
    });
  }

  return { init, newPlan, render };
})();
