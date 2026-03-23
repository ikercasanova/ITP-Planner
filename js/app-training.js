const TrainingApp = (() => {
  let currentView = 'week'; // 'week' or 'day'
  let currentWeekStart = TrainingDB.getMonday(new Date());
  let currentDate = new Date().toISOString().slice(0, 10);
  let currentSession = null;
  let saveTimer = null;
  let openDropdown = null;

  /* ── helpers ── */
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s || '';
    return d.innerHTML;
  }

  function staffRoleColor(role) {
    return role === 'coach' ? '#533483' : '#e94560';
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (currentSession) TrainingDB.saveSession(currentSession);
    }, 500);
  }

  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('visible');
    setTimeout(() => el.classList.remove('visible'), 2500);
  }

  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T12:00:00');
    return `${DAY_NAMES[d.getDay()]}, ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
  }

  function formatWeekLabel(weekStart) {
    const dates = TrainingDB.getWeekDates(weekStart);
    const s = new Date(dates[0] + 'T12:00:00');
    const e = new Date(dates[5] + 'T12:00:00');
    if (s.getMonth() === e.getMonth()) {
      return `${MONTH_NAMES[s.getMonth()]} ${s.getDate()} - ${e.getDate()}, ${s.getFullYear()}`;
    }
    return `${MONTH_NAMES[s.getMonth()]} ${s.getDate()} - ${MONTH_NAMES[e.getMonth()]} ${e.getDate()}, ${s.getFullYear()}`;
  }

  /* ── render staff sidebar ── */
  function renderStaff() {
    const container = $('#staff-list');
    const staff = TrainingDB.getStaff();
    if (staff.length === 0) {
      container.innerHTML = '<p class="empty-msg">No staff added yet</p>';
      return;
    }
    let html = '';
    staff.forEach(s => {
      html += `<span class="staff-chip" style="background:${staffRoleColor(s.role)}">
        <span class="chip-name" data-staff-edit="${s.id}">${esc(s.name)}</span>
        <button class="chip-del" data-staff-del="${s.id}" title="Remove">&times;</button>
      </span>`;
    });
    container.innerHTML = html;
  }

  /* ── week view ── */
  function showWeek() {
    currentView = 'week';
    currentSession = null;
    $('#week-label').textContent = formatWeekLabel(currentWeekStart);
    renderWeekView();
  }

  function renderWeekView() {
    const container = $('#view-container');
    const dates = TrainingDB.getWeekDates(currentWeekStart);
    const today = new Date().toISOString().slice(0, 10);

    let html = '<div class="week-grid">';
    dates.forEach(dateStr => {
      const d = new Date(dateStr + 'T12:00:00');
      const dayName = DAY_NAMES[d.getDay()];
      const dayNum = d.getDate();
      const isToday = dateStr === today;
      const session = TrainingDB.getSessionByDate(dateStr);

      html += `<div class="day-card${isToday ? ' today' : ''}${!session ? ' empty-day' : ''}" data-day="${dateStr}">`;
      html += `<div class="day-header">
        <span class="day-header-name">${dayName}</span>
        <span class="day-header-date">${dayNum}</span>
      </div>`;

      if (session) {
        // badges
        html += '<div class="day-badges">';
        if (session.type === 'gameday') {
          html += `<span class="day-badge-gameday">Game Day</span>`;
        }
        if (session.notes) {
          html += `<span class="day-notes-icon">&#x1F4DD;</span>`;
        }
        html += '</div>';

        // status summary
        const counts = {};
        session.playerStatuses.forEach(ps => {
          counts[ps.status] = (counts[ps.status] || 0) + 1;
        });
        html += '<div class="status-summary">';
        const statuses = TrainingDB.getStatuses();
        for (const st of statuses) {
          if (counts[st.key]) {
            html += `<span class="status-count" style="background:${st.color}">${counts[st.key]}</span>`;
          }
        }
        html += '</div>';
      } else {
        html += '<div class="day-create-btns">';
        html += `<button class="btn-create-session" data-create="${dateStr}" data-type="training">+ Training</button>`;
        html += `<button class="btn-create-session gameday-btn" data-create="${dateStr}" data-type="gameday">+ Game Day</button>`;
        html += '</div>';
      }

      html += '</div>';
    });
    html += '</div>';

    container.innerHTML = html;
  }

  /* ── day view ── */
  function showDay(dateStr) {
    currentView = 'day';
    currentDate = dateStr;
    currentSession = TrainingDB.getSessionByDate(dateStr);
    renderDayView();
  }

  function renderDayView() {
    const container = $('#view-container');
    // Update week label to show we're in day view
    $('#week-label').textContent = formatDate(currentDate);

    if (!currentSession) {
      container.innerHTML = `
        <div class="no-session">
          <p>No session planned for this day</p>
          <div class="no-session-btns">
            <button class="btn btn-outline" data-create="${currentDate}" data-type="training">+ Training</button>
            <button class="btn btn-primary" data-create="${currentDate}" data-type="gameday">+ Game Day</button>
          </div>
        </div>`;
      return;
    }

    let html = '<div class="day-view">';

    // header
    html += '<div class="day-view-header">';
    html += `<button class="btn btn-outline btn-nav" id="btn-back-week">&larr;</button>`;
    html += `<span class="day-view-title">${formatDate(currentDate)}</span>`;
    html += `<span class="session-type-badge ${currentSession.type}">${currentSession.type === 'gameday' ? 'Game Day' : 'Training'}</span>`;
    html += `<div class="spacer"></div>`;
    html += `<button class="btn btn-outline btn-nav" id="btn-prev-day">&lsaquo;</button>`;
    html += `<button class="btn btn-outline btn-nav" id="btn-next-day">&rsaquo;</button>`;
    html += `<button class="btn-delete-session" id="btn-delete-session">Delete Session</button>`;
    html += '</div>';

    // game day extras
    if (currentSession.type === 'gameday') {
      html += `<div class="gameday-info">
        <div class="gameday-field">
          <label>&#x1F3C6; Opponent</label>
          <input type="text" id="gd-opponent" placeholder="e.g., Bayer Leverkusen" value="${esc(currentSession.opponent || '')}">
        </div>
        <div class="gameday-field gameday-time">
          <label>&#x23F0; Kick-off</label>
          <input type="time" id="gd-kickoff" value="${currentSession.kickoff || ''}">
        </div>
        <div class="gameday-field">
          <label>&#x1F4CD; Location</label>
          <input type="text" id="gd-location" placeholder="Location or Maps link" value="${esc(currentSession.location || '')}">
        </div>
      </div>`;
    }

    // bulk actions
    html += `<div class="bulk-actions">
      <button class="btn-bulk" id="btn-set-all-available">Set All Available</button>
      <button class="btn-bulk" id="btn-copy-prev">Copy from Previous Day</button>
    </div>`;

    // player roster grouped by status
    const statuses = TrainingDB.getStatuses();
    const statusGroups = {};
    currentSession.playerStatuses.forEach(ps => {
      if (!statusGroups[ps.status]) statusGroups[ps.status] = [];
      statusGroups[ps.status].push(ps);
    });

    html += '<div class="roster-section">';
    statuses.forEach(st => {
      const players = statusGroups[st.key];
      if (!players || players.length === 0) return;
      players.sort((a, b) => (a.lastName || '').localeCompare(b.lastName || ''));
      html += `<div class="roster-group-header" style="background:${st.color}">${esc(st.label)} (${players.length})</div>`;
      players.forEach(ps => {
        const trialBadge = ps.isTrial ? '<span class="trial-badge">TRIAL</span>' : '';
        const isOpen = activeStatusRow === ps.playerId;
        html += `<div class="roster-row${isOpen ? ' roster-row-active' : ''}" data-player-row="${ps.playerId}">
          <span class="roster-player-name">${esc(ps.lastName)}, ${esc(ps.firstName)} ${trialBadge}</span>
          <button class="roster-status-chip" style="background:${st.color}" data-player-status="${ps.playerId}">${esc(st.label)}</button>
        </div>`;
        if (isOpen) {
          html += '<div class="status-picker">';
          const allStatuses = TrainingDB.getStatuses();
          allStatuses.forEach(s => {
            const active = s.key === ps.status ? ' status-pick-active' : '';
            html += `<button class="status-pick${active}" style="background:${s.color}" data-set-status="${ps.playerId}" data-status-key="${s.key}">${esc(s.label)}</button>`;
          });
          html += '</div>';
        }
      });
    });
    html += '</div>';

    // staff checklist
    const staff = TrainingDB.getStaff();
    if (staff.length > 0) {
      html += '<div class="staff-section">';
      html += '<div class="staff-section-title">Staff Present</div>';
      staff.forEach(s => {
        const checked = currentSession.staffPresent.includes(s.id) ? 'checked' : '';
        html += `<div class="staff-check-row">
          <label>
            <input type="checkbox" data-staff-present="${s.id}" ${checked}>
            ${esc(s.name)}
          </label>
          <span class="staff-role-tag" style="background:${staffRoleColor(s.role)}">${esc(s.role)}</span>
        </div>`;
      });
      html += '</div>';
    }

    // game day roster summary
    if (currentSession.type === 'gameday') {
      const available = [];
      const notAvailable = [];

      currentSession.playerStatuses.forEach(ps => {
        if (ps.status === 'available' || ps.status === 'returning_from_injury') {
          available.push(ps);
        } else {
          notAvailable.push(ps);
        }
      });

      // Players in DB but not in session = "not in roster"
      const dbPlayers = TrainingDB.syncPlayersFromDB();
      const sessionPlayerIds = new Set(currentSession.playerStatuses.map(ps => ps.playerId));
      const notInRoster = dbPlayers.filter(p => !sessionPlayerIds.has(p.playerId));

      html += '<div class="gameday-roster">';

      // Available
      html += '<div class="gameday-roster-col">';
      html += `<div class="gameday-roster-title available">Available to Play <span class="gameday-count">(${available.length})</span></div>`;
      available.forEach(ps => {
        const color = TrainingDB.getStatusColor(ps.status);
        html += `<div class="gameday-player">
          <span>${esc(ps.lastName)}, ${esc(ps.firstName)}</span>
          ${ps.status !== 'available' ? `<span class="gameday-player-status" style="background:${color}">${esc(TrainingDB.getStatusLabel(ps.status))}</span>` : ''}
        </div>`;
      });
      if (available.length === 0) html += '<p class="empty-msg">None</p>';
      html += '</div>';

      // Not available
      html += '<div class="gameday-roster-col">';
      html += `<div class="gameday-roster-title not-available">Not Available <span class="gameday-count">(${notAvailable.length})</span></div>`;
      notAvailable.forEach(ps => {
        const color = TrainingDB.getStatusColor(ps.status);
        html += `<div class="gameday-player">
          <span>${esc(ps.lastName)}, ${esc(ps.firstName)}</span>
          <span class="gameday-player-status" style="background:${color}">${esc(TrainingDB.getStatusLabel(ps.status))}</span>
        </div>`;
      });
      if (notAvailable.length === 0) html += '<p class="empty-msg">None</p>';
      html += '</div>';

      // Not in roster
      html += '<div class="gameday-roster-col">';
      html += `<div class="gameday-roster-title not-in-roster">Not in Roster <span class="gameday-count">(${notInRoster.length})</span></div>`;
      notInRoster.forEach(p => {
        html += `<div class="gameday-player"><span>${esc(p.lastName)}, ${esc(p.firstName)}</span></div>`;
      });
      if (notInRoster.length === 0) html += '<p class="empty-msg">None</p>';
      html += '</div>';

      html += '</div>';
    }

    // notes
    html += `<div class="notes-section">
      <div class="notes-label">Session Notes</div>
      <textarea class="notes-textarea" id="session-notes" placeholder="Training notes, observations, drill plans...">${esc(currentSession.notes || '')}</textarea>
    </div>`;

    html += '</div>';
    container.innerHTML = html;

    // Bind day view events
    bindDayViewEvents();
  }

  function bindDayViewEvents() {
    const backBtn = $('#btn-back-week');
    if (backBtn) backBtn.addEventListener('click', showWeek);

    const prevDay = $('#btn-prev-day');
    if (prevDay) prevDay.addEventListener('click', () => navigateDay(-1));

    const nextDay = $('#btn-next-day');
    if (nextDay) nextDay.addEventListener('click', () => navigateDay(1));

    const deleteBtn = $('#btn-delete-session');
    if (deleteBtn) deleteBtn.addEventListener('click', deleteCurrentSession);

    // game day fields
    const opp = $('#gd-opponent');
    if (opp) opp.addEventListener('input', e => { currentSession.opponent = e.target.value; scheduleSave(); });
    const kick = $('#gd-kickoff');
    if (kick) kick.addEventListener('change', e => { currentSession.kickoff = e.target.value; scheduleSave(); });
    const loc = $('#gd-location');
    if (loc) loc.addEventListener('input', e => { currentSession.location = e.target.value; scheduleSave(); });

    // notes
    const notes = $('#session-notes');
    if (notes) notes.addEventListener('input', e => { currentSession.notes = e.target.value; scheduleSave(); });

    // bulk actions
    const setAll = $('#btn-set-all-available');
    if (setAll) setAll.addEventListener('click', setAllAvailable);

    const copyPrev = $('#btn-copy-prev');
    if (copyPrev) copyPrev.addEventListener('click', copyFromPrevious);

    // staff checkboxes
    $$('[data-staff-present]').forEach(cb => {
      cb.addEventListener('change', e => {
        const staffId = e.target.dataset.staffPresent;
        if (e.target.checked) {
          if (!currentSession.staffPresent.includes(staffId)) {
            currentSession.staffPresent.push(staffId);
          }
        } else {
          currentSession.staffPresent = currentSession.staffPresent.filter(id => id !== staffId);
        }
        scheduleSave();
      });
    });
  }

  function navigateDay(offset) {
    const d = new Date(currentDate + 'T12:00:00');
    d.setDate(d.getDate() + offset);
    showDay(d.toISOString().slice(0, 10));
  }

  function setAllAvailable() {
    if (!currentSession) return;
    currentSession.playerStatuses.forEach(ps => { ps.status = 'available'; });
    scheduleSave();
    renderDayView();
    showToast('All players set to Available');
  }

  function copyFromPrevious() {
    if (!currentSession) return;
    // Find most recent session before current date
    const sessions = TrainingDB.getSessions()
      .filter(s => s.date < currentDate)
      .sort((a, b) => b.date.localeCompare(a.date));

    if (sessions.length === 0) {
      showToast('No previous session found');
      return;
    }

    const prev = sessions[0];
    currentSession.playerStatuses.forEach(ps => {
      const prevPs = prev.playerStatuses.find(p => p.playerId === ps.playerId);
      if (prevPs) ps.status = prevPs.status;
    });
    currentSession.staffPresent = [...prev.staffPresent];
    scheduleSave();
    renderDayView();
    showToast(`Copied statuses from ${formatDate(prev.date)}`);
  }

  function deleteCurrentSession() {
    if (!currentSession) return;
    if (!confirm('Delete this session?')) return;
    TrainingDB.deleteSession(currentSession.id);
    currentSession = null;
    renderDayView();
  }

  /* ── status chip inline selector ── */
  let activeStatusRow = null;

  function showStatusSelector(playerId) {
    // If already open for this player, close it
    if (activeStatusRow === playerId) {
      activeStatusRow = null;
      renderDayView();
      return;
    }
    activeStatusRow = playerId;
    renderDayView();
  }

  function setPlayerStatus(playerId, statusKey) {
    if (!currentSession) return;
    const ps = currentSession.playerStatuses.find(p => p.playerId === playerId);
    if (ps) {
      ps.status = statusKey;
      activeStatusRow = null;
      scheduleSave();
      renderDayView();
    }
  }

  /* ── create session ── */
  function createSession(dateStr, type) {
    const session = TrainingDB.createSession(dateStr, type);
    TrainingDB.saveSession(session);
    if (currentView === 'day') {
      showDay(dateStr);
    } else {
      renderWeekView();
      showDay(dateStr);
    }
    const playerCount = session.playerStatuses.length;
    showToast(`${type === 'gameday' ? 'Game Day' : 'Training'} created with ${playerCount} player${playerCount !== 1 ? 's' : ''}`);
  }

  /* ── sync players ── */
  function syncPlayers() {
    const dbPlayers = TrainingDB.syncPlayersFromDB();
    if (dbPlayers.length === 0) {
      showToast('No players found in ITP Database');
      return;
    }

    // If we're in day view with an active session, merge
    if (currentSession) {
      const existingIds = new Set(currentSession.playerStatuses.map(ps => ps.playerId));
      let added = 0;
      dbPlayers.forEach(p => {
        if (!existingIds.has(p.playerId)) {
          currentSession.playerStatuses.push({
            playerId: p.playerId,
            firstName: p.firstName,
            lastName: p.lastName,
            ageGroup: p.ageGroup,
            positions: p.positions,
            status: 'available'
          });
          added++;
        }
      });
      if (added > 0) {
        scheduleSave();
        renderDayView();
      }
      showToast(`Synced: ${dbPlayers.length} players (${added} new)`);
    } else {
      showToast(`${dbPlayers.length} players found in ITP Database. Create a session to use them.`);
    }
  }

  /* ── player management ── */
  function addPlayer() {
    const firstInput = $('#player-first');
    const lastInput = $('#player-last');
    const trialCheck = $('#player-trial');
    const first = firstInput.value.trim();
    const last = lastInput.value.trim();
    if (!first || !last) return;

    const player = TrainingDB.addPlayer(first, last, trialCheck.checked);
    firstInput.value = '';
    lastInput.value = '';
    trialCheck.checked = false;
    firstInput.focus();

    // If we're in day view with an active session, add to current session
    if (currentSession) {
      currentSession.playerStatuses.push({
        playerId: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        isTrial: player.isTrial,
        status: 'available'
      });
      scheduleSave();
      renderDayView();
    }
    showToast(`${first} ${last} added${player.isTrial ? ' (trial)' : ''}`);
  }

  /* ── staff management ── */
  function addStaff() {
    const nameInput = $('#staff-name');
    const roleSelect = $('#staff-role');
    const name = nameInput.value.trim();
    if (!name) return;

    TrainingDB.addStaff(name, roleSelect.value);
    nameInput.value = '';
    nameInput.focus();
    renderStaff();
  }

  function deleteStaffMember(id) {
    TrainingDB.deleteStaff(id);
    renderStaff();
  }

  function editStaffInline(id) {
    const staff = TrainingDB.getStaff();
    const person = staff.find(s => s.id === id);
    if (!person) return;

    const el = $(`[data-staff-edit="${id}"]`);
    if (!el) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = person.name;
    input.className = 'inline-edit';
    el.replaceWith(input);
    input.focus();
    input.select();

    const commit = () => {
      const val = input.value.trim();
      if (val && val !== person.name) TrainingDB.updateStaff(id, val);
      renderStaff();
    };
    input.addEventListener('blur', commit);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { input.value = person.name; input.blur(); }
    });
  }

  /* ── status modal ── */
  function showStatusModal() {
    const modal = $('#status-modal');
    modal.classList.add('visible');
    renderStatusModal();
  }

  function renderStatusModal() {
    const statuses = TrainingDB.getStatuses();

    // Status list
    let listHtml = '';
    statuses.forEach(s => {
      listHtml += `<div class="status-item">
        <span class="status-swatch" style="background:${s.color}"></span>
        <span class="status-label-text">${esc(s.label)}</span>
        ${s.isDefault ? '<span class="status-default-tag">default</span>' : `<button class="status-del-btn" data-status-del="${s.key}">&times;</button>`}
      </div>`;
    });
    $('#status-list').innerHTML = listHtml;

    // Color swatches
    const CUSTOM_COLORS = ['#9b59b6', '#1abc9c', '#34495e', '#e91e63', '#795548', '#00bcd4', '#ff5722', '#607d8b'];
    let swatchHtml = '';
    CUSTOM_COLORS.forEach((c, i) => {
      swatchHtml += `<span class="color-swatch${i === 0 ? ' selected' : ''}" data-color="${c}" style="background:${c}"></span>`;
    });
    $('#color-swatches').innerHTML = swatchHtml;
  }

  /* ── navigation ── */
  function prevWeek() {
    currentWeekStart.setDate(currentWeekStart.getDate() - 7);
    showWeek();
  }

  function nextWeek() {
    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    showWeek();
  }

  function goToday() {
    currentWeekStart = TrainingDB.getMonday(new Date());
    showWeek();
  }

  /* ── init ── */
  function init() {
    // Staff form
    $('#btn-add-staff').addEventListener('click', addStaff);
    $('#staff-name').addEventListener('keydown', e => { if (e.key === 'Enter') addStaff(); });

    // Player form
    $('#btn-add-player').addEventListener('click', addPlayer);
    $('#player-last').addEventListener('keydown', e => { if (e.key === 'Enter') addPlayer(); });

    // Sidebar actions
    $('#btn-sync').addEventListener('click', syncPlayers);
    $('#btn-manage-statuses').addEventListener('click', showStatusModal);

    // Week navigation
    $('#btn-prev-week').addEventListener('click', prevWeek);
    $('#btn-next-week').addEventListener('click', nextWeek);
    $('#btn-today').addEventListener('click', goToday);

    // Status modal
    $('#status-modal').addEventListener('click', e => {
      if (e.target === e.currentTarget) e.target.classList.remove('visible');
    });

    $('#btn-add-status').addEventListener('click', () => {
      const label = $('#new-status-label').value.trim();
      const selectedSwatch = $('#color-swatches .color-swatch.selected');
      const color = selectedSwatch ? selectedSwatch.dataset.color : '#9b59b6';
      if (!label) return;

      if (TrainingDB.addStatus(label, color)) {
        $('#new-status-label').value = '';
        renderStatusModal();
        showToast(`Status "${label}" added`);
      } else {
        showToast('Status already exists');
      }
    });

    // Event delegation
    document.addEventListener('click', e => {
      if (document.getElementById('main-training').style.display === 'none') return;
      // Create session
      const createBtn = e.target.closest('[data-create]');
      if (createBtn) {
        e.stopPropagation();
        createSession(createBtn.dataset.create, createBtn.dataset.type);
        return;
      }

      // Day card click (week view)
      const dayCard = e.target.closest('.day-card:not(.empty-day)');
      if (dayCard && currentView === 'week') {
        const session = TrainingDB.getSessionByDate(dayCard.dataset.day);
        if (session) showDay(dayCard.dataset.day);
        return;
      }

      // Staff delete
      const staffDel = e.target.closest('[data-staff-del]');
      if (staffDel) { deleteStaffMember(staffDel.dataset.staffDel); return; }

      // Staff edit
      const staffEdit = e.target.closest('[data-staff-edit]');
      if (staffEdit) { editStaffInline(staffEdit.dataset.staffEdit); return; }

      // Set status from inline picker
      const setStatus = e.target.closest('[data-set-status]');
      if (setStatus) {
        setPlayerStatus(setStatus.dataset.setStatus, setStatus.dataset.statusKey);
        return;
      }

      // Player status chip or row click — toggle picker
      const statusChip = e.target.closest('[data-player-status]');
      const playerRow = e.target.closest('[data-player-row]');
      if (statusChip) {
        showStatusSelector(statusChip.dataset.playerStatus);
        return;
      }
      if (playerRow && !e.target.closest('.status-picker')) {
        showStatusSelector(playerRow.dataset.playerRow);
        return;
      }

      // Status delete in modal
      const statusDel = e.target.closest('[data-status-del]');
      if (statusDel) {
        if (confirm('Delete this status? Players with this status will be reset to Available.')) {
          TrainingDB.deleteStatus(statusDel.dataset.statusDel);
          renderStatusModal();
          if (currentSession) renderDayView();
        }
        return;
      }

      // Color swatch selection
      const swatch = e.target.closest('.color-swatch');
      if (swatch) {
        $$('.color-swatch').forEach(s => s.classList.remove('selected'));
        swatch.classList.add('selected');
        return;
      }
    });

    // Keyboard navigation
    document.addEventListener('keydown', e => {
      if (document.getElementById('main-training').style.display === 'none') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (currentView === 'day') {
        if (e.key === 'ArrowLeft') navigateDay(-1);
        if (e.key === 'ArrowRight') navigateDay(1);
        if (e.key === 'Escape') showWeek();
      }
    });

    // Initial render
    renderStaff();
    showWeek();
  }

  return { init, showWeek, showDay };
})();
