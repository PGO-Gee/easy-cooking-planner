const assert = require('node:assert/strict');
const { isDeepStrictEqual } = require('node:util');
const test = require('node:test');
const { create } = require('../sync-coordinator.js');
const { create: createBarrier } = require('../sync-write-barrier.js');

function memoryStore() {
  const records = new Map();
  const id = (store, key) => `${store}:${key}`;
  return {
    records,
    async get(store, key) { return structuredClone(records.get(id(store, key))); },
    async put(store, key, value) { records.set(id(store, key), structuredClone(value)); },
    async writeBatch(writes) {
      for (const write of writes) {
        const key = id(write.store, write.key);
        if (write.type === 'put') records.set(key, structuredClone(write.value)); else records.delete(key);
      }
    },
    async writeBatchIfUnchanged(conditions, writes) {
      for (const condition of conditions) {
        const key = id(condition.store, condition.key);
        if (records.has(key) !== condition.exists || (condition.exists && !isDeepStrictEqual(records.get(key), condition.value))) return false;
      }
      for (const write of writes) {
        const key = id(write.store, write.key);
        if (write.type === 'put') records.set(key, structuredClone(write.value)); else records.delete(key);
      }
      return true;
    },
  };
}
const toShared = state => ({ dishes: structuredClone(state.dishes), plans: structuredClone(state.plans) });
const state = (names, noteHidden = false) => ({ dishes: names, plans: {}, noteHidden });

test('preserves edits made during a request and sends them against the submitted state after restart', async () => {
  const store = memoryStore();
  let release, started, id = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const sending = new Promise(resolve => { started = resolve; });
  const sent = [];
  const options = {
    store, userId: 'u', householdId: 'h', newRequestId: () => `r${++id}`, toShared,
    api: { sync: async request => {
      sent.push(structuredClone(request));
      if (sent.length === 1) { started(); await gate; return { state: toShared(state(['local', 'cloud'])), revision: 1, conflicts: [] }; }
      return { state: toShared(state(['local', 'later', 'cloud'])), revision: 2, conflicts: [] };
    } },
  };
  const first = create(options);
  await store.put('records', first.keys.base, toShared(state([])));
  await store.put('records', first.keys.state, state(['local'], true));
  const running = first.flush();
  await sending;
  await store.put('records', first.keys.state, state(['local', 'later'], true));
  release();
  await running;
  assert.deepEqual(await store.get('records', first.keys.state), state(['local', 'later'], true));
  assert.deepEqual(await store.get('records', first.keys.backup), state(['local', 'later'], true));
  assert.deepEqual(await store.get('records', first.keys.base), toShared(state(['local', 'cloud'])));
  assert.deepEqual(await store.get('records', first.keys.pending), { base: toShared(state(['local'])) });
  const restarted = create(options);
  await restarted.flush();
  assert.deepEqual(sent[1].base, toShared(state(['local'])));
  assert.deepEqual(sent[1].local, toShared(state(['local', 'later'])));
  assert.deepEqual(await store.get('records', first.keys.state), state(['local', 'later', 'cloud'], true));
  assert.deepEqual(await store.get('records', first.keys.backup), state(['local', 'later', 'cloud'], true));
  assert.equal(await store.get('records', first.keys.pending), undefined);
});

test('an in-memory edit during the IndexedDB commit is saved with the submitted base', async () => {
  const store = memoryStore();
  let memory = state(['local']), release, started;
  const entered = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const originalCommit = store.writeBatchIfUnchanged.bind(store);
  store.writeBatchIfUnchanged = async (conditions, writes) => { started(); await gate; return originalCommit(conditions, writes); };
  const barrier = createBarrier({ store, stateKey: 'app-state', backupKey: 'wochentisch-cloud-backup-u', pendingKey: 'sync-pending:u:h' });
  const coordinator = create({ store, userId: 'u', householdId: 'h', toShared, newRequestId: () => 'r',
    beforeSnapshot: () => barrier.drain(), writeBarrier: barrier,
    readMemory: () => memory, applyMemory: value => { memory = value; },
    api: { sync: async () => ({ state: toShared(state(['local', 'cloud'])), revision: 1, conflicts: [] }) } });
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, memory);
  const sync = coordinator.flush();
  await entered;
  memory = state(['local', 'later']);
  const saved = barrier.save(memory);
  release();
  await Promise.all([sync, saved]);
  assert.deepEqual(memory, state(['local', 'later']));
  assert.deepEqual(await store.get('records', coordinator.keys.state), memory);
  assert.deepEqual(await store.get('records', coordinator.keys.pending), { base: toShared(state(['local'])) });
});

test('failed network call keeps the same request through restart', async () => {
  const store = memoryStore();
  let ids = 0, calls = 0, firstRequest;
  const options = { store, userId: 'u', householdId: 'h', newRequestId: () => `r${++ids}`, toShared,
    api: { sync: async request => {
      calls++;
      if (calls === 1) { firstRequest = structuredClone(request); throw Error('offline'); }
      assert.deepEqual(request, firstRequest);
      return { state: request.local, revision: 1, conflicts: [] };
    } },
  };
  const coordinator = create(options);
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, state(['local']));
  await assert.rejects(coordinator.flush(), /offline/);
  await create(options).flush();
  assert.equal(ids, 1);
  assert.equal(await store.get('records', coordinator.keys.request), undefined);
});

test('a missing base never starts an upload', async () => {
  const store = memoryStore();
  let sent = false;
  const coordinator = create({ store, userId: 'u', householdId: 'h', toShared, newRequestId: () => 'r', api: { sync: async () => { sent = true; } } });
  await store.put('records', coordinator.keys.state, state(['local']));
  await assert.rejects(coordinator.flush(), /Ausgangsstand/);
  assert.equal(sent, false);
});

test('stores a server deletion in the form expected by the existing conflict display', async () => {
  const store = memoryStore();
  const conflict = { id: 'dish:["a"]', kind: 'dish', key: ['a'], label: 'A', basePresent: true, baseValue: { id: 'a' }, localPresent: false, localValue: null, remotePresent: true, remoteValue: { id: 'a' } };
  const coordinator = create({ store, userId: 'u', householdId: 'h', toShared, newRequestId: () => 'r',
    api: { sync: async () => ({ state: toShared(state([])), revision: 0, conflicts: [conflict] }) } });
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, state([]));
  await coordinator.flush();
  const stored = await store.get('conflicts', 'u:h:dish:["a"]');
  assert.equal(stored.localValue, undefined);
  assert.equal(stored.localPresent, false);
  assert.deepEqual(stored.remoteValue, { id: 'a' });
});

test('sends new household snapshots with v2 and records that version on conflicts', async () => {
  const store = memoryStore();
  const conflict = { id: 'dish:["a"]', kind: 'dish', key: ['a'], label: 'A', basePresent: true, baseValue: { id: 'a' }, localPresent: true, localValue: { id: 'a', recipe: { servings: 2 } }, remotePresent: true, remoteValue: { id: 'a' } };
  let sent;
  const coordinator = create({ store, userId: 'u', householdId: 'h', toShared, newRequestId: () => 'r',
    api: { sync: async request => { sent = request; return { state: toShared(state([])), revision: 1, conflicts: [conflict] }; } } });
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, state([{ id: 'a', recipe: { servings: 2 } }]));
  await coordinator.flush();
  assert.equal(sent.version, 2);
  assert.equal((await store.get('conflicts', 'u:h:dish:["a"]')).apiVersion, 2);
});

test('keeps a stored v2 conflict on v2 while older conflicts keep the v1 default', async () => {
  const store = memoryStore();
  const conflict = { id: 'dish:["a"]', kind: 'dish', key: ['a'], label: 'A', basePresent: true, baseValue: { id: 'a' }, localPresent: true, localValue: { id: 'a' }, remotePresent: true, remoteValue: { id: 'a' }, storageKey: 'u:h:dish:["a"]', apiVersion: 2 };
  let sent;
  const coordinator = create({ store, userId: 'u', householdId: 'h', toShared, newRequestId: () => 'r',
    api: { resolve: async request => { sent = request; return { state: toShared(state([])), revision: 1, conflicts: [] }; } } });
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, state([]));
  await store.put('conflicts', conflict.storageKey, conflict);
  await coordinator.resolve(conflict, 'local');
  assert.equal(sent.version, 2);
});

test('retries a conflict decision after a lost response and removes it only after acknowledgement', async () => {
  const store = memoryStore();
  let attempts = 0, first;
  const conflict = { id: 'dish:["a"]', kind: 'dish', key: ['a'], label: 'A', storageKey: 'u:h:dish:["a"]', localValue: { id: 'a' }, remoteValue: { id: 'b' } };
  const coordinator = create({ store, userId: 'u', householdId: 'h', toShared, newRequestId: () => 'id',
    api: { resolve: async request => {
      if (++attempts === 1) { first = structuredClone(request); throw Error('offline'); }
      assert.deepEqual(request, first);
      return { state: toShared(state(['chosen'])), revision: 1, conflicts: [] };
    } } });
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, state([]));
  await store.put('conflicts', conflict.storageKey, conflict);
  await assert.rejects(coordinator.resolve(conflict, 'local'), /offline/);
  assert.equal(first.version, 1);
  assert.deepEqual(await store.get('conflicts', conflict.storageKey), conflict);
  await coordinator.flush();
  assert.equal(await store.get('conflicts', conflict.storageKey), undefined);
  assert.deepEqual(await store.get('records', coordinator.keys.state), state(['chosen']));
});

test('reads clean state without a mutation and still saves local changes with the same account key', async () => {
  const store = memoryStore();
  let pulls = 0, pushes = 0;
  const coordinator = create({ store, userId: 'u', householdId: 'h', stateKey: 'app-state:u',
    toShared, newRequestId: () => 'r',
    api: {
      pull: async household => {
        assert.equal(household, 'h');
        pulls++;
        return { state: toShared(state(['remote'])), revision: 1, conflicts: [] };
      },
      sync: async request => {
        assert.deepEqual(request.base, toShared(state(['remote'])));
        pushes++;
        return { state: request.local, revision: 2, conflicts: [] };
      }
    }
  });
  await store.put('records', coordinator.keys.base, toShared(state([])));
  await store.put('records', coordinator.keys.state, state([], true));
  await store.put('records', 'app-state:other', state(['other']));
  await coordinator.flush();
  assert.deepEqual(await store.get('records', coordinator.keys.state), state(['remote'], true));
  await store.put('records', coordinator.keys.state, state(['remote', 'local'], true));
  await coordinator.flush();
  assert.equal(pulls, 1);
  assert.equal(pushes, 1);
  assert.deepEqual(await store.get('records', 'app-state:other'), state(['other']));
});

test('v3 upgrades an older pending base through the shared-state normalizer', async () => {
  const store=memoryStore();let sent;
  const shared=value=>({...toShared(value),cookingEntries:value.cookingEntries||{},planningSettings:value.planningSettings||{days:1},quantityOverrides:value.quantityOverrides||{}});
  const options={store,userId:'upgrade-user',householdId:'upgrade-household',apiVersion:3,newRequestId:()=> 'new-v3',toShared:shared,api:{sync:async request=>{sent=request;return {state:request.local,revision:1,conflicts:[]}}}};
  const coordinator=create(options);await store.put('records',coordinator.keys.base,state([]));await store.put('records',coordinator.keys.pending,{base:state([])});await store.put('records',coordinator.keys.state,state(['later edit']));await coordinator.flush();
  assert.equal(sent.version,3);assert.deepEqual(sent.base.planningSettings,{days:1});assert.deepEqual(sent.base.cookingEntries,{});assert.deepEqual(sent.local.dishes,['later edit']);
});

test('a rejected persisted legacy sync is upgraded durably with a new ID and v3 conflict routing', async () => {
 const store=memoryStore(),sent=[];let counter=0;const shared=value=>({...toShared(value),cookingEntries:value.cookingEntries||{},planningSettings:{days:1},quantityOverrides:{}});
 const options={store,userId:'u',householdId:'h',apiVersion:3,toShared:shared,newRequestId:()=>`upgrade-${++counter}`,api:{sync:async request=>{sent.push(structuredClone(request));if(request.version===2)throw Object.assign(new Error('Bitte die App aktualisieren, bevor du Kochmengen oder den Wochenplan änderst.'),{code:'22023'});assert(await store.get('records','sync-upgrade:u:h:legacy-id'),'upgraded request must be durable before send');return {state:request.local,revision:2,conflicts:[{id:'cooking-plan:[]',kind:'cooking-plan',key:[],label:'Plan',basePresent:true,baseValue:{},localPresent:true,localValue:{},remotePresent:true,remoteValue:{}}]}}}};
 const coordinator=create(options);await store.put('records',coordinator.keys.base,state([]));await store.put('records',coordinator.keys.state,state(['legacy edit']));const original={operation:'sync',version:2,householdId:'h',requestId:'legacy-id',base:toShared(state([])),local:toShared(state(['legacy edit']))};await store.put('records',coordinator.keys.request,original);await coordinator.flush();
 assert.deepEqual(sent[0],original);assert.equal(sent[1].version,3);assert.equal(sent[1].requestId,'upgrade-1');assert.equal(await store.get('records',coordinator.keys.request),undefined);assert.equal(await store.get('records','sync-upgrade:u:h:legacy-id'),undefined);assert.equal((await store.get('conflicts','u:h:cooking-plan:[]')).apiVersion,3);
});

test('two successive pulls update normalized UI before an unrelated local edit', async () => {
  const store = memoryStore();
  const raw = state(['Pasta']);
  const normalize = value => ({ ...value, planningSettings: { adults: 2 } });
  let memory = normalize(raw), revision = 0;
  const writer = require('../sync-write-barrier.js').createWriter(store, 'app-state', raw);
  const barrier = createBarrier({ store, stateKey: 'app-state', backupKey: 'backup', pendingKey: 'pending', writer });
  const uploads = [];
  const coordinator = create({
    store, writer, normalize, writeBarrier: barrier, userId: 'u', householdId: 'h',
    newRequestId: () => String(revision + 1), toShared,
    readMemory: () => memory, applyMemory: value => { memory = normalize(value); },
    api: {
      pull: async () => ({ state: toShared(state(++revision === 1 ? ['Pasta','Salat'] : ['Pasta','Salat','Suppe'])), revision, conflicts: [] }),
      sync: async request => { uploads.push(request); return {state:request.local,revision:++revision,conflicts:[]}; },
    },
  });
  await store.put('records', coordinator.keys.base, raw);
  await store.put('records', coordinator.keys.state, raw);
  await coordinator.flush();
  assert.deepEqual(memory.dishes, ['Pasta','Salat']);
  await coordinator.flush();
  assert.deepEqual(memory.dishes, ['Pasta','Salat','Suppe']);
  assert.equal(uploads.length, 0);
  memory.dishes.push('Pizza');
  await barrier.save(memory);
  await coordinator.flush();
  assert.deepEqual(uploads[0].base.dishes, ['Pasta','Salat','Suppe']);
  assert.deepEqual(uploads[0].local.dishes, ['Pasta','Salat','Suppe','Pizza']);
});

test('idle tab adopts a newer IndexedDB pair without uploading its stale view', async () => {
  const store = memoryStore();
  let memory = state(['Pasta']);
  const newer = state(['Pasta','Salat']);
  const writer = require('../sync-write-barrier.js').createWriter(store, 'app-state', structuredClone(memory));
  const barrier = createBarrier({store, stateKey:'app-state', backupKey:'backup', pendingKey:'pending', writer});
  const coordinator = create({
    store, writer, writeBarrier:barrier, userId:'u', householdId:'h', newRequestId:()=> 'r', toShared,
    readMemory:()=>memory, applyMemory:value=>{memory=value},
    api:{pull:async()=>({state:newer,revision:2,conflicts:[]}),sync:assert.fail},
  });
  await store.put('records',coordinator.keys.state,newer);
  await store.put('records',coordinator.keys.base,newer);
  await coordinator.flush();
  assert.deepEqual(memory,newer);
  memory.dishes.push('Pizza');
  await barrier.save(memory);
  assert.deepEqual(await store.get('records',coordinator.keys.state),memory);
});
