document.addEventListener('DOMContentLoaded', () => {
  UI.loadState();
  if (!UI.state.roster.length) {
    const people = Logic.peopleFromLegacy(Store.readLegacyPlans(), UI.state.roster);
    if (people.length) {
      UI.state.roster = UI.state.roster.concat(people);
      UI.saveRoster();
      UI.toast('Imported ' + people.length + ' people from your old plans');
    }
  }
  UI.start();
});
