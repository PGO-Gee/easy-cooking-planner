(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WochentischSyncWriteBarrier = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // A tab may still be displaying yesterday's state after another tab has
  // advanced both the stored state and the cloud base. Never blind-write it.
  function createWriter(store, stateKey, initial) {
    let expected = initial;
    async function write(writes, conditions = []) {
      const state = writes.find(op => op.store === 'records' && op.key === stateKey);
      if (!state) throw new Error('Lokaler Datenstand fehlt.');
      const applied = await store.writeBatchIfUnchanged([
        { store: 'records', key: stateKey, exists: expected !== undefined, value: expected },
        ...conditions,
      ], writes);
      if (!applied) throw Object.assign(new Error('Ein anderes Fenster hat die Daten geändert. Deine Eingabe wurde nicht gespeichert. Bitte prüfe sie vor dem Neuladen.'), { code: 'STALE_VIEW' });
      expected = state.value;
    }
    return { write, current: () => expected, accepted(value) { expected = value; } };
  }

  // App saves and acknowledgement commits must share this queue. Saves made
  // while a commit is in progress retain the submitted base in the same
  // transaction as the new local state.
  function create({ store, stateKey, backupKey, pendingKey, writer }) {
    let tail = Promise.resolve(), activeAcknowledgement;
    function enqueue(action) {
      const next = tail.catch(() => {}).then(action);
      tail = next;
      return next;
    }
    function save(value) {
      const snapshot = structuredClone(value);
      const acknowledgement = activeAcknowledgement;
      return enqueue(() => {
        const writes = [
          { type: 'put', store: 'records', key: stateKey, value: snapshot },
          { type: 'put', store: 'records', key: backupKey, value: snapshot },
        ];
        if (acknowledgement?.applied) writes.push({ type: 'put', store: 'records', key: pendingKey, value: { base: acknowledgement.base } });
        return writer ? writer.write(writes) : store.writeBatch(writes);
      });
    }
    function acknowledge(base, commit, adopt) {
      if (activeAcknowledgement !== undefined) throw new Error('Eine Sync-Bestätigung läuft bereits.');
      activeAcknowledgement = { base: structuredClone(base), applied: false };
      return enqueue(async () => {
        try {
          const result = await commit();
          activeAcknowledgement.applied = Boolean(result);
          // Runs before the next queued save and before another browser event.
          if (result && adopt) adopt();
          return result;
        } finally { activeAcknowledgement = undefined; }
      });
    }
    return Object.freeze({ save, acknowledge, drain: () => tail });
  }
  return Object.freeze({ create, createWriter });
});
