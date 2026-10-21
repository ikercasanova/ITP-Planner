function fakeStorage() {
  const _data = {};
  return {
    _data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(_data, k) ? _data[k] : null; },
    setItem(k, v) { _data[k] = String(v); },
    removeItem(k) { delete _data[k]; }
  };
}

module.exports = { fakeStorage };
