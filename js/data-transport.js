const TransportDB = (() => {
  const STORAGE_KEY = 'itp_transport_plans';

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function _readAll() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  }

  function _writeAll(plans) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  }

  function getPlans() {
    return _readAll().map(p => ({ id: p.id, title: p.title, date: p.date, updatedAt: p.updatedAt }));
  }

  function getPlan(id) {
    return _readAll().find(p => p.id === id) || null;
  }

  function savePlan(plan) {
    const plans = _readAll();
    const idx = plans.findIndex(p => p.id === plan.id);
    plan.updatedAt = new Date().toISOString();
    if (idx >= 0) plans[idx] = plan;
    else {
      plan.createdAt = plan.createdAt || new Date().toISOString();
      plans.push(plan);
    }
    _writeAll(plans);
    return plan;
  }

  function deletePlan(id) {
    _writeAll(_readAll().filter(p => p.id !== id));
  }

  function createPlan(title, date) {
    return {
      id: uid(),
      title: title || 'Game Day',
      date: date || new Date().toISOString().slice(0, 10),
      opponent: '',
      locationUrl: '',
      kickoff: '',
      meetingPoint: '',
      meetingTime: '',
      people: [],
      vehicles: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function createPerson(name, role) {
    return { id: uid(), name, role };
  }

  function createVehicle(type, name, capacity, hasDriver) {
    return {
      id: uid(),
      type,
      name,
      capacity,
      hasDriver: hasDriver !== false,
      driverId: null,
      passengerIds: [],
      meetingPoint: '',
      meetingTime: ''
    };
  }

  return { getPlans, getPlan, savePlan, deletePlan, createPlan, createPerson, createVehicle, uid };
})();
