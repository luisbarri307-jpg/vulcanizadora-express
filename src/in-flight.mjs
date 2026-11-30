export function inFlightRequests() {
  const pending = new Map();
  return {
    get(key, load) {
      const existing = pending.get(key);
      if (existing) return existing;
      const request = Promise.resolve()
        .then(load)
        .finally(() => {
          if (pending.get(key) === request) pending.delete(key);
        });
      pending.set(key, request);
      return request;
    },
    clear() {
      pending.clear();
    },
  };
}
