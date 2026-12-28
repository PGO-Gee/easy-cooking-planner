const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
function section(start,end){return source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)))}
const navigation=section('function savedView()','function enqueueOfflineStoreWrite(');
for(const view of ['week','dishes','shopping','cooking'])test(`session restores ${view}`,()=>{
  const context={localStorage:{getItem:()=>view},lastViewStorageKey:'view'};vm.runInNewContext(navigation,context);
  assert.equal(context.viewForSession(),view);
});
test('invalid or unavailable navigation storage falls back to the weekly plan',()=>{
  for(const getItem of [()=>null,()=>'<invalid>',()=>{throw Error('storage unavailable')}]){
    const context={localStorage:{getItem},lastViewStorageKey:'view'};vm.runInNewContext(navigation,context);assert.equal(context.viewForSession(),'week');
  }
});
test('cached startup renders the saved screen instead of resetting navigation',()=>{
  const elements=new Map(),calls=[];
  const context={$:selector=>{if(!elements.has(selector))elements.set(selector,{hidden:true,classList:{add(){}}});return elements.get(selector)},state:{},prepareFirstFrame(){},updateCounts(){},renderCalendar(){},viewForSession:()=> 'shopping',setView:view=>calls.push(view),appInitialized:false};
  vm.runInNewContext(section('function renderCachedApp(','function stopRealtimeChannel('),context);context.renderCachedApp();
  assert.deepEqual(calls,['shopping']);assert.equal(context.appInitialized,true);assert.equal(elements.get('#auth-gate').hidden,true);assert.equal(elements.get('.app-shell').hidden,false);
});
function bootContext(remembered=''){
  const calls=[];const context={initializeOfflineData:async()=>{},rememberedOfflineUser:()=>remembered,readUserState:async()=>({dishes:[]}),emptyState:()=>({dishes:[]}),loadOfflineQueues:async()=>{},startOfflineApp:()=>calls.push('offline'),refreshCatalogEditPermission:async()=>{},showLogin:()=>calls.push('login'),ensureAuthentication:async()=>calls.push('auth')};
  vm.runInNewContext(section('async function bootApplication()','void bootApplication();'),context);return {context,calls};
}
test('startup waits for initial authentication instead of flashing login before the session arrives',async()=>{
  const {context,calls}=bootContext();await context.bootApplication();assert.deepEqual(calls,['auth']);
});
test('remembered local data opens before authentication is checked',async()=>{
  const {context,calls}=bootContext('user');await context.bootApplication();assert.deepEqual(calls,['offline','auth']);assert.equal(context.currentUserId,'user');
});
test('signing out in another tab while local data loads cannot reveal the old user',async()=>{
  const {context,calls}=bootContext('user');context.readUserState=async()=>{context.rememberedOfflineUser=()=>'';return {dishes:[]}};
  await context.bootApplication();assert.deepEqual(calls,['login','auth']);assert.equal(context.currentUserId,undefined);
});
for(const result of ['success','offline','unavailable','failed'])test(`pull refresh ${result} finishes in place without a page reload`,async()=>{
  const indicators=[],timers=[];let reloads=0;
  const context={pullRefreshGesture:{dragging:true,distance:90},hasUnfinishedRefreshInput:()=>false,setPullRefreshIndicator:value=>indicators.push(value),refreshAppData:async()=>result,offlineStoreWriteQueue:Promise.resolve(),window:{setTimeout:fn=>timers.push(fn),location:{reload:()=>reloads++}},showToast(){},console,updateSyncStatus(){}};
  vm.runInNewContext(section('function finishPullRefresh()','function cancelPullRefresh()'),context);context.finishPullRefresh();await new Promise(setImmediate);
  assert.equal(indicators[0].refreshing,true);assert.equal(timers.length,1);timers[0]();assert.equal(indicators.at(-1),undefined);assert.equal(reloads,0);
});
test('pull refresh preserves unfinished inputs and skips the sync',()=>{
  let syncs=0;const context={pullRefreshGesture:{dragging:true,distance:90},hasUnfinishedRefreshInput:()=>true,setPullRefreshIndicator(){},showToast(){},refreshAppData:()=>syncs++};
  vm.runInNewContext(section('function finishPullRefresh()','function cancelPullRefresh()'),context);context.finishPullRefresh();assert.equal(syncs,0);
});
test('initially missing sessions still route to login while cached users remain offline',async()=>{
  for(const cached of [false,true]){
    const calls=[];const context={explicitSignOutPending:false,authScope:0,authUserLoad:null,closeFirstSync(){},stopRealtimeChannel(){},cloudReady:true,cloudBaseState:{},interactiveLoginPending:false,signInPromptActive:false,startOfflineApp:()=>{calls.push('offline');return cached},finishSignOut:()=>calls.push('login')};
    vm.runInNewContext(section('async function handleAuthStateChange(','async function initializeAuthentication('),context);await context.handleAuthStateChange('INITIAL_SESSION',null);
    assert.deepEqual(calls,cached?['offline']:['offline','login']);assert.equal(context.cloudReady,false);
  }
});
test('a failed local save ends the refresh and reports the storage error',async()=>{
  const statuses=[],timers=[],indicators=[];let rejectWrite;
  const pendingWrite=new Promise((resolve,reject)=>{rejectWrite=reject});
  const context={pullRefreshGesture:{dragging:true,distance:90},hasUnfinishedRefreshInput:()=>false,setPullRefreshIndicator:value=>indicators.push(value),refreshAppData:async()=> 'success',offlineStoreWriteQueue:pendingWrite,window:{setTimeout:fn=>timers.push(fn)},showToast(){},console:{error(){}},updateSyncStatus:(message,options)=>statuses.push({message,options})};
  vm.runInNewContext(section('function finishPullRefresh()','function cancelPullRefresh()'),context);context.finishPullRefresh();await Promise.resolve();rejectWrite(Error('disk full'));await new Promise(setImmediate);
  assert.equal(statuses.length,1);assert.equal(statuses[0].options.storageError,true);assert.equal(indicators.at(-1),undefined);assert.equal(timers.length,0);
});

function liveSyncFixture(){
  let nextId=0;
  const timers=new Map(),elements=new Map(),classes=new Set();
  const $=selector=>{
    if(!elements.has(selector))elements.set(selector,{hidden:true,textContent:'',classList:{
      contains:name=>classes.has(name),toggle:(name,on)=>on?classes.add(name):classes.delete(name)
    }});
    return elements.get(selector);
  };
  const status=$('#sync-status'),message=$('#sync-status-message');
  const context={
    $,document:{hidden:false},navigator:{onLine:true},cloudReady:true,currentHouseholdId:'home',
    currentUserId:'user',rememberedOfflineUser:()=>'user',loadCookingHouseholdScope:()=>'',authScope:1,
    appInitialized:false,renderCachedApp(){},unresolvedConflicts:[],
    authClient:{channel:()=>({on(){},subscribe(fn){this.emit=fn}}),removeChannel(){}},
    scheduleCloudSync(){},
    setTimeout(fn,delay){assert.equal(delay,10000);timers.set(++nextId,fn);return nextId},
    clearTimeout(id){timers.delete(id)}
  };
  vm.runInNewContext(section('let realtimeChannel=', 'let cloudSyncTimer;')+
    section('const syncNoticeDelay=', 'function appStateKey(')+
    section('function startOfflineApp(','async function resumeCloudSession(')+
    section('function stopRealtimeChannel(','function chooseFirstSync(')+
    'subscribeToHouseholdChanges();this.channel=realtimeChannel;',context);
  return {context,status,message,timers,emit:context.channel.emit,expire(){for(const fn of timers.values())fn();timers.clear()}};
}
test('fast authentication cancels the startup notice before rendering it',()=>{
  const {context,timers,status,expire}=liveSyncFixture();
  context.startOfflineApp();
  assert.equal(timers.size,1);
  context.updateSyncStatus('');
  assert.equal(timers.size,0);
  expire();
  assert.equal(status.hidden,true);
});
test('a delayed auth notice cannot replace warnings, conflicts or a different session',()=>{
  for(const change of [({status})=>status.hidden=false,({context})=>context.unresolvedConflicts.push({}),({context})=>context.authScope++]){
    const fixture=liveSyncFixture();
    fixture.context.startOfflineApp();
    change(fixture);
    fixture.expire();
    assert.equal(fixture.message.textContent,'');
  }
});
test('reauthentication replaces pending progress without extending the ten second deadline',()=>{
  const {context,timers,status,message,expire}=liveSyncFixture();
  context.startOfflineApp();
  context.startOfflineApp({reauthRequired:true});
  assert.equal(status.hidden,true);
  assert.deepEqual([...timers.keys()],[1]);
  expire();
  assert.match(message.textContent,/erneute Anmeldung/);
  assert.equal(context.$('#sync-status-login').hidden,false);
});
test('offline messages are delayed and dropped if connectivity returns',()=>{
  for(const reconnect of [true,false]){
    const {context,status,message,expire}=liveSyncFixture();
    context.navigator.onLine=false;
    context.startOfflineApp();
    assert.equal(status.hidden,true);
    context.navigator.onLine=reconnect;
    expire();
    assert.equal(status.hidden,reconnect);
    if(!reconnect)assert.match(message.textContent,/^Offline/);
  }
});
test('storage errors and conflicts take priority over background retries',()=>{
  const {context,status,message,expire}=liveSyncFixture();
  context.updateSyncStatus('Retry');
  context.updateSyncStatus('Disk full',{storageError:true});
  assert.equal(status.hidden,false);
  context.updateSyncStatus('Retry');
  expire();
  assert.equal(message.textContent,'Disk full');
  context.unresolvedConflicts.push({});
  context.updateSyncStatus('');
  assert.equal(context.$('#sync-status-conflicts').hidden,false);
});

test('short live sync interruptions stay silent and repeated failures keep the original deadline',()=>{
  const {emit,timers,status,expire}=liveSyncFixture();
  emit('CHANNEL_ERROR');
  assert.equal(status.hidden,true);
  assert.equal(timers.size,1);
  emit('TIMED_OUT');
  assert.deepEqual([...timers.keys()],[1]);
  emit('SUBSCRIBED');
  assert.equal(timers.size,0);
  expire();
  assert.equal(status.hidden,true);
});
test('a sustained live sync interruption is reported until reconnect',()=>{
  const {emit,status,message,expire}=liveSyncFixture();
  emit('TIMED_OUT');
  expire();
  assert.match(message.textContent,/Live-Sync pausiert/);
  emit('SUBSCRIBED');
  assert.equal(status.hidden,true);
});
test('old household channels and background time cannot trigger a live sync notice',()=>{
  const {context,emit,status,timers,expire}=liveSyncFixture();
  emit('CHANNEL_ERROR');
  context.document.hidden=true;
  context.setLiveSyncPaused(true);
  assert.equal(timers.size,0);
  context.document.hidden=false;
  context.setLiveSyncPaused(true);
  assert.deepEqual([...timers.keys()],[2]);
  context.subscribeToHouseholdChanges();
  emit('TIMED_OUT');
  assert.equal(timers.size,0);
  expire();
  assert.equal(status.hidden,true);
});
test('live sync errors and recovery leave offline and conflict messages alone',()=>{
  const {context,emit,status,message,expire}=liveSyncFixture();
  emit('CHANNEL_ERROR');
  context.updateSyncStatus('Offline');
  expire();
  emit('SUBSCRIBED');
  assert.equal(message.textContent,'Offline');
  context.updateSyncStatus('');
  context.unresolvedConflicts.push({});
  emit('TIMED_OUT');
  expire();
  assert.equal(status.hidden,true);
});
