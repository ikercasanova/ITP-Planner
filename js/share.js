// WhatsApp message builder and pre-send warnings. Pure; plain text output.
const Share = (function () {
  const L = typeof module !== 'undefined' ? require('./logic.js') : Logic;
  const ICONS = { van: '🚐', car: '🚗', custom: '🚌' };

  function known(id, game, roster) {
    return roster.some(p => p.id === id) || !!(game.snapshot && game.snapshot.names && game.snapshot.names[id]);
  }

  function names(ids, game, roster, today) {
    return ids.filter(id => known(id, game, roster)).map(id => L.nameOf(id, game, roster, today));
  }

  function timeAt(time, point) {
    return [time, point ? 'at ' + point : ''].filter(Boolean).join(' ');
  }

  function buildMessage(game, roster, settings, today) {
    const lines = [];
    lines.push(`⚽ *ITP Game Day — ${game.date}* (${game.venue === 'away' ? 'Away' : 'Home'})`);
    if (game.opponent) lines.push(`🆚 vs. ${game.opponent}`);
    if (game.kickoff) lines.push(`⏰ Kick-off: ${game.kickoff}`);
    if (game.locationUrl && game.locationName) lines.push(`📍 ${game.locationName}`, `   ${game.locationUrl}`);
    else if (game.locationUrl) lines.push(`📍 ${game.locationUrl}`);
    const meet = timeAt(game.meetingTime, game.meetingPoint);
    if (meet) lines.push(`📍 Meeting: ${meet}`);
    lines.push('');

    (game.vehicles || []).forEach(v => {
      lines.push(`${ICONS[v.type] || ICONS.custom} *${v.name}*${v.confirmed ? '' : ' (to be confirmed)'}`);
      const own = timeAt(v.meetingTime, v.meetingPoint);
      if (own) lines.push(`   📍 ${own}`);
      const driver = v.driverId && known(v.driverId, game, roster) ? L.nameOf(v.driverId, game, roster, today) : '(empty)';
      lines.push(`   🚗 Driver: ${driver}`);
      const pax = names(v.passengerIds || [], game, roster, today);
      if (pax.length) lines.push(`   👥 ${pax.join(', ')}`);
      lines.push('');
    });

    const own = Object.keys(game.attendance || {}).filter(id => game.attendance[id] === 'own');
    const ownNames = names(own, game, roster, today);
    if (ownNames.length) lines.push(`🚶 *On their own:* ${ownNames.join(', ')}`);
    const un = names(L.unseated(game, roster, today), game, roster, today);
    if (un.length) lines.push(`⚠️ *Not seated:* ${un.join(', ')}`);

    if (game.tasksOn && (game.tasks || []).length) {
      const groups = [];
      (settings.departments || []).forEach(d => {
        const t = game.tasks.filter(x => !x.personId && x.departmentId === d.id).map(x => x.text);
        if (t.length) groups.push(`*${d.name.toUpperCase()}:* ${t.join(', ')}`);
      });
      const deptIds = new Set((settings.departments || []).map(d => d.id));
      const orphan = game.tasks.filter(x => !x.personId && !deptIds.has(x.departmentId)).map(x => x.text);
      if (orphan.length) groups.push('*OTHER:* ' + orphan.join(', '));
      const seen = [];
      game.tasks.filter(x => x.personId).forEach(x => { if (!seen.includes(x.personId)) seen.push(x.personId); });
      seen.forEach(pid => {
        if (!known(pid, game, roster)) return;
        const t = game.tasks.filter(x => x.personId === pid).map(x => x.text);
        groups.push(`*${L.nameOf(pid, game, roster, today)}:* ${t.join(', ')}`);
      });
      if (groups.length) {
        if (lines[lines.length - 1] !== '') lines.push('');
        lines.push('📋 *TASKS*', ...groups);
      }
    }
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function warnings(game, roster, today) {
    const out = [];
    const un = names(L.unseated(game, roster, today), game, roster, today);
    if (un.length) out.push('Not seated: ' + un.join(', '));
    const vs = game.vehicles || [];
    const noDriver = vs.filter(v => !v.driverId).map(v => v.name);
    if (noDriver.length) out.push('No driver: ' + noDriver.join(', '));
    const unconf = vs.filter(v => !v.confirmed).map(v => v.name);
    if (unconf.length) out.push('Not confirmed: ' + unconf.join(', '));
    const s = L.seatSummary(game, roster, today).suggestion;
    if (s) out.push(s);
    const flagged = L.flaggedTasks(game);
    if (flagged.length) {
      out.push('Tasks of people not coming: ' +
        flagged.map(t => `${L.nameOf(t.personId, game, roster, today)} (${t.text})`).join(', '));
    }
    return out;
  }

  return { buildMessage, warnings };
})();

if (typeof module !== 'undefined') module.exports = Share;
