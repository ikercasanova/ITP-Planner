document.addEventListener('DOMContentLoaded', () => {
  UI.loadState();
  // Import people from the old Transport Planner once, never again (even if the roster is later emptied).
  if (!UI.state.settings.legacyImported) {
    if (!UI.state.roster.length) {
      const people = Logic.peopleFromLegacy(Store.readLegacyPlans(), UI.state.roster);
      if (people.length) {
        UI.state.roster = UI.state.roster.concat(people);
        UI.saveRoster();
        UI.toast('Imported ' + people.length + ' people from your old plans');
      }
    }
    UI.state.settings.legacyImported = true;
    UI.saveSettings();
  }
  UI.start();
});
