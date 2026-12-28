const emojiMap=Object.assign(Object.create(null),{'Hühnchen':'🍗','Rind':'🥘','Fisch':'🐟','Schwein':'🥓','Wurst':'🌭','Vegetarisch':'🥦','Pasta':'🍝','Ei':'🍳'});
const shortDays=['MO','DI','MI','DO','FR','SA','SO'];
const timeBlocks=[15,30,45,60,90,120];
const nutritionFields=[
  {key:'kcal',id:'dish-nutrition-kcal'},
  {key:'protein',id:'dish-nutrition-protein'},
  {key:'fat',id:'dish-nutrition-fat'},
  {key:'carbs',id:'dish-nutrition-carbs'}
];
const $=s=>document.querySelector(s);
// Start both local faces in parallel with the IndexedDB read.
const startupFonts=Promise.all([400,700].map(weight=>document.fonts.load(weight+' 16px "Comic Relief"')))
  .then(faces=>faces.every(list=>list.length>0),()=>false);
const supabaseConfig=window.WOCHENTISCH_SUPABASE;
const supabaseScriptUrl='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js';
const supabaseScriptIntegrity='sha384-TcHRA3zBbn+Lexh5n+Oil4guNPOS3rjNDpGRAN46u/s/mB2IZ50ceC6TYDU2yvgK';
let authClient=null;
let authClientReadyPromise=null;
let state=emptyState(); let weekOffset=0; let toastTimer;let pantryDraft=[];let dishIngredientDraft=[];let mealDragState=null;let mealActionPointerState=null;let suppressedMealActionClick=null;let shoppingDoneExpanded=false;
let shoppingManualOnly=false;
let unresolvedConflicts=[];
let pendingCatalogImports=[];
let offlineStoreReady=false;
let offlineStoreWriteQueue=Promise.resolve();
let appInitialized=false;
let authScope=0,authUserLoad=null,hasLocalState=false;
let currentUserId='';
let currentHouseholdId='';
let cookingHouseholdScopeId='';
let interactiveLoginPending=false;
const lastViewStorageKey='wochentisch-last-view';
const sidebarCollapsedStorageKey='wochentisch-sidebar-collapsed';
const compactNavigationQuery=window.matchMedia('(max-width: 1023px), (orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
const offlineSessionStorageKey='wochentisch-last-signed-in-user';
function cookingHouseholdStorageKey(userId){return`wochentisch-cooking-household:${userId}`}
function rememberCookingHouseholdScope(householdId,userId=currentUserId){
  cookingHouseholdScopeId=householdId||'';
  if(!userId||!householdId)return;
  safeLocalStorageSet(cookingHouseholdStorageKey(userId),householdId);
}
function loadCookingHouseholdScope(userId){
  try{return userId?localStorage.getItem(cookingHouseholdStorageKey(userId))||'':''}catch(error){return''}
}
let cloudReady=false;
let cloudBaseState=null;
let stateWriter=null, recoveredLocalState=false;
let syncCoordinator=null, syncWriteBarrier=null, syncCoordinatorKey='';
let cloudConnectPromise;
let realtimeChannel=null;
let liveSyncNoticeTimer;
let liveSyncPaused=false;
const liveSyncNotice='Live-Sync pausiert – beim Öffnen wird die Liste aktualisiert.';
let cloudSyncTimer;
let cloudSyncInProgress=false;
let cloudSyncRequested=false;
let cloudSyncNotificationRequested=false;
let cloudSyncPromise=null;
let pullRefreshGesture=null;
let loadingCloudState=false;
let cloudStateOverrideInProgress=false;
let cloudStateOverrideError='';
let offlineMode=false;
let explicitSignOutPending=false;
let signInPromptActive=false;
let renderedCalendarSnapshot=null;
let calendarRenderSequence=0,recipeOpenSequence=0;
let renderedDishesSnapshot=null;
let renderedShoppingSnapshot=null;
let recipeEditorMode='dish';
let catalogEditDraft=null;
let catalogEditPermission=false;
let adminCatalogDishes=[];
let recipeReturnScroll=0;
let cookingStage='list';
let selectedRecipeDishId='';
let recipeDetailPreviousView='week';
let cookingProgress=null;
let selectedCookServings=2;
function catalogDishNameKey(value){return String(value||'').trim().toLocaleLowerCase('de-DE').replace(/[^\p{L}\p{N}]+/gu,'')}
const catalogRecipePhotoFiles=new Map([
  ["Gnocchi-Auflauf","gnocchi-auflauf"],
  ["Iglo Schlemmer-Filet mit Reis","iglo-schlemmer-filet-mit-reis"],
  ["Spätzle-Pfanne","spaetzle-pfanne"],
  ["Nudel-Hähnchen-Pfanne","nudel-haehnchen-pfanne"],
  ["Chicken Wings mit Kartoffeln und Salat","chicken-wings-mit-kartoffeln-und-salat"],
  ["Lachsfilet mit Kartoffeln und Spinat","lachsfilet-mit-kartoffeln-und-spinat"],
  ["Spinat-Nudeln","spinat-nudeln"],
  ["Thunfisch-Nudel-Auflauf","thunfisch-nudel-auflauf"],
  ["Kritharaki mit Buttergemüse und Würstchen","kritharaki-mit-buttergemuese-und-wuerstchen"],
  ["Garnelen-Tomaten-Spaghetti","garnelen-tomaten-spaghetti"],
  ["Reistopf mit Buttergemüse","reistopf-mit-buttergemuese"],
  ["Nudeln mit Käse-Schinken-Soße","nudeln-mit-kaese-schinken-sosse"],
  ["Gulaschsuppe","gulaschsuppe"],
  ['Rotes Thai-Curry mit Hähnchen und Reis','rotes-thai-curry'],
  ['Schnitzel mit Pommes','schnitzel-mit-pommes'],
  ['Gulasch mit Reis','gulasch-mit-reis'],
  ['Kartoffelgratin','kartoffelgratin'],
  ['Hähnchenschenkel mit Ofenkartoffeln','haehnchenschenkel-mit-ofenkartoffeln'],
  ['Teriyaki-Lachs mit Reis','teriyaki-lachs-mit-reis'],
  ['Frikadellen mit Kartoffelpüree','frikadellen-mit-kartoffelpueree'],
  ['Hühnerfrikassee mit Reis','huehnerfrikassee-mit-reis'],
  ['Currywurst mit Pommes','currywurst-mit-pommes'],
  ['Schweinebraten mit Semmelknödeln','schweinebraten-mit-semmelknoedeln'],
  ['Bauernomelett mit Kartoffeln','bauernomelett-mit-kartoffeln'],
  ['Fischstäbchen mit Kartoffelpüree','fischstaebchen-mit-kartoffelpueree'],
  ['Kartoffelpuffer mit Apfelmus','kartoffelpuffer-mit-apfelmus'],
  ['Butter Chicken mit Reis','butter-chicken-mit-reis'],
  ['Gebratener Reis mit Hähnchen und Ei','gebratener-reis-mit-haehnchen-und-ei'],
  ['Hähnchen-Woknudeln','haehnchen-woknudeln'],
  ["Apfelkuchen","apfelkuchen"],
  ["Bienenstich","bienenstich"],
  ["Blaubeermuffins","blaubeermuffins"],
  ["Brownies","brownies"],
  ["Buchweizen-Eintopf","buchweizen-eintopf"],
  ["Burger und Kartoffel-Pommes","burger-und-kartoffel-pommes"],
  ["Chili con Carne mit Reis","chili-con-carne-mit-reis"],
  ["Fisch mit Kartoffeln","fisch-mit-kartoffeln"],
  ["Gegrilltes Hühnchen mit Offengemüse","gegrilltes-huehnchen-mit-offengemuese"],
  ["Hühnchen mit Kartoffeln","huehnchen-mit-kartoffeln"],
  ["Hühnchen-Wraps","huehnchen-wraps"],
  ["Käsekuchen","kaesekuchen"],
  ["Linsen-Kürbis-Eintopf","linsen-kuerbis-eintopf"],
  ["Linsensuppe","linsensuppe"],
  ["Marmorkuchen","marmorkuchen"],
  ["Miso-Ramen mit Hähnchen","miso-ramen-mit-haehnchen"],
  ["Nudeln mit Fleisch und Gemüse","nudeln-mit-fleisch-und-gemuese"],
  ["Nudelsuppe mit Würstchen","nudelsuppe-mit-wuerstchen"],
  ["Ofenkartoffel mit Quark","ofenkartoffel-mit-quark"],
  ["Pad Thai mit Hähnchen","pad-thai-mit-haehnchen"],
  ["Pelmeni (russische Teigtaschen)","pelmeni-russische-teigtaschen"],
  ["Pizza Prosciutto e funghi","pizza-prosciutto-e-funghi"],
  ["Plov mit Hühnchen","plov-mit-huehnchen"],
  ["Pommes und Chicken Nuggets","pommes-und-chicken-nuggets"],
  ["Reis mit Hühnchen und Gemüse","reis-mit-huehnchen-und-gemuese"],
  ["Reis-Bowl mit Salat","reis-bowl-mit-salat"],
  ["Schokomuffins","schokomuffins"],
  ["Schwarzwälder Kirschtorte","schwarzwaelder-kirschtorte"],
  ["Spaghetti Bolognese","spaghetti-bolognese"],
  ["Streuselkuchen","streuselkuchen"],
  ["Thunfisch-Nudeln","thunfisch-nudeln"],
  ["Tofu-Curry mit Reis","tofu-curry-mit-reis"],
  ["Zitronenkuchen","zitronenkuchen"]
].map(([name,file])=>[catalogDishNameKey(name),file]));
// Native dialogs usually lock page scrolling, but iOS Safari can still move the
// document during touch gestures. Keep the page position fixed while any dialog is open.
let dialogScrollLockCount=0;
let dialogScrollY=0;
let lastVisualViewportHeight=0;
let lastVisualViewportTop=0;
let lastDishEditorField=null;
function revealDishEditorField(dialog,field){
  const viewport=window.visualViewport;
  if(!dialog.open)return;
  const bounds=dialog.getBoundingClientRect(),rect=field.getBoundingClientRect();
  const viewportTop=viewport?.offsetTop??0;
  const entry=field.closest('.recipe-ingredient-row.is-quick-entry:last-child, .recipe-step-row:last-child');
  const viewportHeight=viewport?.height??window.innerHeight;
  const inset=entry&&viewportHeight<190?2:8;
  const top=Math.max(bounds.top+dialog.clientTop,viewportTop)+inset;
  const bottom=Math.min(bounds.top+dialog.clientTop+dialog.clientHeight,viewportTop+viewportHeight)-inset;
  if(entry){
    const card=entry.getBoundingClientRect();
    const addButton=dialog.querySelector(field.dataset.recipeField==='step'?'#recipe-add-step':'#recipe-add-ingredient');
    const addBottom=addButton.getBoundingClientRect().bottom;
    const suggestions=field.matches('[data-recipe-field=name]')&&entry.querySelector('.recipe-ingredient-suggestions:not([hidden])');
    const fits=addBottom-card.top<=bottom-top;
    if(fits){
      // Leave room above the card for autocomplete without covering its fields.
      if(suggestions||addBottom>bottom)dialog.scrollTop+=addBottom-bottom;
      else if(card.top<top)dialog.scrollTop+=card.top-top;
    }
    if(suggestions){
      const room=fits?Math.floor(field.getBoundingClientRect().top-top-6):0;
      if(room>=44)suggestions.style.maxHeight=`${Math.min(room,144)}px`;
      else{
        suggestions.hidden=true;
        field.setAttribute('aria-expanded','false');
        field.removeAttribute('aria-activedescendant');
      }
    }
    if(fits)return;
  }
  // Scroll only the editor so revealing a lower field does not pan the iOS page.
  if(rect.top<top||rect.height>bottom-top)dialog.scrollTop+=rect.top-top;
  else if(rect.bottom>bottom)dialog.scrollTop+=rect.bottom-bottom;
}
function syncVisualViewport(){
  const viewport=window.visualViewport;
  if(!viewport)return;
  document.documentElement.style.setProperty('--visual-viewport-height',`${viewport.height}px`);
  document.documentElement.style.setProperty('--visual-viewport-top',`${viewport.offsetTop}px`);
  const focused=document.activeElement;
  const textImportFocus=focused?.closest('#recipe-import-dialog[data-text-import][open]');
  const screenshotEditorFocus=focused?.matches('#recipe-import-input.screenshot-mode > textarea');
  const isEditable=focused?.matches('input, textarea');
  const dishEditor=isEditable&&focused.closest('#dish-dialog[open]');
  const trialEditorFocus=isEditable&&focused.closest('#recipe-import-dialog[data-trial][open]');
  const viewportReduction=window.innerHeight-viewport.height;
  const keyboardOpen=viewportReduction>(textImportFocus||screenshotEditorFocus||dishEditor?100:150);
  document.documentElement.classList.toggle('dish-keyboard-open',keyboardOpen&&Boolean(textImportFocus||screenshotEditorFocus||dishEditor||trialEditorFocus));
  const heightChanged=lastVisualViewportHeight!==viewport.height;lastVisualViewportHeight=viewport.height;
  const topChanged=lastVisualViewportTop!==viewport.offsetTop;lastVisualViewportTop=viewport.offsetTop;
  const dishFieldChanged=lastDishEditorField!==(dishEditor?focused:null);
  lastDishEditorField=dishEditor?focused:null;
  if(dishEditor&&(dishFieldChanged||keyboardOpen&&(heightChanged||topChanged)))requestAnimationFrame(()=>{
    if(document.activeElement===focused)revealDishEditorField(dishEditor,focused);
  });
  if(heightChanged&&trialEditorFocus&&keyboardOpen)requestAnimationFrame(()=>focused.scrollIntoView({block:'nearest',inline:'nearest'}));
  if((heightChanged||topChanged)&&screenshotEditorFocus&&keyboardOpen)requestAnimationFrame(()=>{
    if(document.activeElement===focused)focused.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  if(heightChanged&&focused?.matches('.shopping-row-editor input'))requestAnimationFrame(()=>revealShoppingEditorField(focused));
  if((heightChanged||topChanged)&&isEditable&&focused.closest('#trip-panel'))requestAnimationFrame(()=>{
    if(document.activeElement===focused)focused.scrollIntoView({block:'center'});
  });
  if(heightChanged&&focused?.id==='choose-dish-search'&&$('#choose-dialog').open)requestAnimationFrame(revealChooserResults);
}
function revealChooserResults(){
  const search=$('#choose-dish-search'),list=$('#choose-dish-list');
  if(document.activeElement===search)list.scrollTop=0;
}
syncVisualViewport();
window.visualViewport?.addEventListener('resize',syncVisualViewport);
window.visualViewport?.addEventListener('scroll',syncVisualViewport);
document.addEventListener('focusin',()=>requestAnimationFrame(syncVisualViewport));
document.addEventListener('focusout',()=>requestAnimationFrame(syncVisualViewport));
function lockPageScroll(){
  dialogScrollLockCount++;
  if(dialogScrollLockCount!==1)return;
  dialogScrollY=window.scrollY;
  document.body.classList.add('has-open-dialog');
  document.body.style.top=`-${dialogScrollY}px`;
}
function unlockPageScroll(){
  dialogScrollLockCount=Math.max(0,dialogScrollLockCount-1);
  if(dialogScrollLockCount)return;
  document.body.classList.remove('has-open-dialog');
  document.body.style.removeProperty('top');
  window.scrollTo(0,dialogScrollY);
}
function setupNativeDialog(dialog,{restoreFocus=false,revealImmediately=false}={}){
  const show=dialog.showModal.bind(dialog);
  let opener=null,cancelReveal=null,motion=null;
  const resetReveal=()=>{
    cancelReveal?.();cancelReveal=null;
    motion?.cancel();motion=null;
    dialog.classList.remove('is-waiting-to-reveal');
  };
  dialog.showModal=()=>{
    if(dialog.open)return;
    resetReveal();
    opener=document.activeElement;
    if(!revealImmediately)dialog.classList.add('is-waiting-to-reveal');
    lockPageScroll();
    try{
      syncVisualViewport();
      show();
    }catch(error){
      resetReveal();
      unlockPageScroll();
      throw error;
    }
    if(revealImmediately)return;
    // Let native focus and the iOS visual viewport settle before revealing the panel.
    cancelReveal=afterDialogBoundsSettle(dialog,()=>{
      cancelReveal=null;
      if(dialog.open)motion=fadeDialogIn(dialog);
      dialog.classList.remove('is-waiting-to-reveal');
    });
  };
  dialog.addEventListener('close',()=>{
    unlockPageScroll();
    if(dialog.open)return;
    resetReveal();
    if(restoreFocus&&opener?.isConnected&&!document.querySelector('dialog[open]'))opener.focus({preventScroll:true});
  });
}
document.querySelectorAll('dialog').forEach(dialog=>{
  setupNativeDialog(dialog,{revealImmediately:dialog.id==='pantry-dialog'||dialog.id.startsWith('trip-'),restoreFocus:dialog.id==='shopping-history-dialog'});
  dialog.addEventListener('close',()=>{if(dialog.id==='dish-dialog'&&!dialog.open)document.documentElement.classList.remove('dish-keyboard-open')});
  dialog.addEventListener('focusin',event=>{
    if(!event.target.matches('input,select,textarea'))return;
    if(dialog.id==='pantry-dialog'||(dialog.id==='dish-dialog'&&event.target.matches('input,textarea')))return;
    requestAnimationFrame(()=>{
      if(dialog.open&&document.activeElement===event.target)event.target.scrollIntoView({block:'nearest',inline:'nearest'});
    });
  });
});
function showAuthError(message){const error=$('#auth-error');error.textContent=message;error.hidden=!message}
// Only count foreground time. Retry bursts must not restart the deadline.
const syncNoticeDelay=10000;
let pendingSyncNotice, syncNoticeTimer;
function cancelSyncNotice(){
  clearTimeout(syncNoticeTimer);
  syncNoticeTimer=undefined;
  pendingSyncNotice=undefined;
}
function scheduleSyncNotice(){
  if(!pendingSyncNotice||document.hidden||syncNoticeTimer!==undefined)return;
  syncNoticeTimer=setTimeout(()=>{
    const notice=pendingSyncNotice;
    cancelSyncNotice();
    if(!notice||notice.scope!==authScope||document.hidden||unresolvedConflicts.length)return;
    if(notice.online!==navigator.onLine)return;
    if(!$('#sync-status').hidden&&$('#sync-status-message').textContent!==liveSyncNotice)return;
    renderSyncStatus(notice.message,notice);
  },syncNoticeDelay);
}
function updateSyncStatus(message,{reauthRequired=false,storageError=false,immediate=false}={}){
  if(!message||storageError||immediate||unresolvedConflicts.length){
    cancelSyncNotice();
    renderSyncStatus(message,{reauthRequired,storageError});
    return;
  }
  const status=$('#sync-status');
  if(status.classList.contains('is-storage-error'))return;
  if(!status.hidden&&$('#sync-status-message').textContent===message)return;
  if(!status.hidden)renderSyncStatus('');
  if(pendingSyncNotice?.scope!==authScope||pendingSyncNotice?.online!==navigator.onLine)cancelSyncNotice();
  pendingSyncNotice={message,reauthRequired,scope:authScope,online:navigator.onLine};
  scheduleSyncNotice();
}
function renderSyncStatus(message,{reauthRequired=false,storageError=false,online}={}){
  const status=$('#sync-status');if(!status)return;
  status.classList.toggle('is-offline-notice',online===false);
  const hasConflicts=unresolvedConflicts.length>0;
  $('#sync-status-message').textContent=message||(hasConflicts?`${unresolvedConflicts.length} Änderung${unresolvedConflicts.length===1?'':'en'} muss${unresolvedConflicts.length===1?'':'en'} geprüft werden.`:'');
  $('#sync-status-login').hidden=!reauthRequired;
  $('#sync-status-conflicts').hidden=!hasConflicts;
  status.hidden=!(message||hasConflicts);
  status.classList.toggle('is-storage-error',storageError);
}
function appStateKey(userId=currentUserId){return `app-state:${userId}`}
function cloudBackupKey(userId=currentUserId){return `wochentisch-cloud-backup-${userId}`}
function rememberedOfflineUser(){try{return localStorage.getItem(offlineSessionStorageKey)||''}catch(error){return''}}
function savedView(){try{const view=localStorage.getItem(lastViewStorageKey);return ['home','week','dishes','shopping','cooking','catalog-admin'].includes(view)?view:'week'}catch(error){return 'week'}}
function viewForSession(){return savedView()}
function enqueueOfflineStoreWrite(store,key,value){
  if(!window.WochentischStore)return Promise.resolve();
  const snapshot=structuredClone(value);
  offlineStoreWriteQueue=offlineStoreWriteQueue.catch(()=>{}).then(()=>window.WochentischStore.put(store,key,snapshot));
  offlineStoreWriteQueue.catch(error=>{console.warn('Lokale Offline-Daten konnten nicht gespeichert werden:',error);updateSyncStatus('Lokaler Speicher ist gerade nicht verfügbar. Lass die App geöffnet und versuche es erneut.',{storageError:true})});
  return offlineStoreWriteQueue;
}
function safeLocalStorageSet(key,value){try{localStorage.setItem(key,value);return true}catch(error){return false}}
async function readUserState(userId){
  await offlineStoreWriteQueue.catch(()=>{});
  const valid=value=>Boolean(value&&Array.isArray(value.dishes)&&value.plans);
  if((currentUserId||rememberedOfflineUser())!==userId)return null;
  stateWriter=null;recoveredLocalState=true;
  syncCoordinator=null;syncWriteBarrier=null;syncCoordinatorKey='';
  if(offlineStoreReady){
    try{
      for(const key of [appStateKey(userId),cloudBackupKey(userId)]){
        const saved=await window.WochentischStore.get('records',key);
        if((currentUserId||rememberedOfflineUser())!==userId)return null;
        if(key===appStateKey(userId)){
          stateWriter=window.WochentischSyncWriteBarrier.createWriter(window.WochentischStore,key,saved);
          recoveredLocalState=!valid(saved)||Boolean(saved.recoveredLocalState);
        }
        if(valid(saved))return normalizeState(structuredClone(saved));
      }
      if(localStorage.getItem('wochentisch-local-owner')===userId){
        const legacy=await window.WochentischStore.get('records','app-state');
        if(valid(legacy))return normalizeState(legacy);
      }
    }catch(error){console.warn('Lokaler Kontostand konnte nicht gelesen werden:',error)}
  }
  try{
    const saved=localStorage.getItem(appStateKey(userId))||localStorage.getItem(cloudBackupKey(userId))||
      (localStorage.getItem('wochentisch-local-owner')===userId?localStorage.getItem('wochentisch-sync-v1'):null);
    const value=JSON.parse(saved);
    return valid(value)?normalizeState(value):null;
  }catch(error){return null}
}
function cleanIngredients(ingredients){return window.WochentischIngredients?.unique(ingredients)||[]}
function cleanHiddenShoppingItems(items){return [...new Set((Array.isArray(items)?items:[]).map(manualItemKey).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'de-DE'))}
function cleanRestDays(days){return [...new Set((Array.isArray(days)?days:[]).map(Number).filter(day=>Number.isInteger(day)&&day>=0&&day<7))].sort((a,b)=>a-b)}
function cleanNutrition(nutrition){
  if(!nutrition||typeof nutrition!=='object'||Array.isArray(nutrition))return null;
  const cleaned={};
  nutritionFields.forEach(({key})=>{
    const raw=nutrition[key];
    if(raw===null||raw===undefined||(typeof raw==='string'&&!raw.trim())||typeof raw==='boolean')return;
    const value=typeof raw==='number'?raw:typeof raw==='string'?Number(raw.trim()):NaN;
    if(Number.isFinite(value)&&value>=0)cleaned[key]=value;
  });
  return Object.keys(cleaned).length?cleaned:null;
}
function cloudError(message){console.error(message);if(message?.code==='STALE_VIEW'){updateSyncStatus(message.message,{storageError:true});return}updateSyncStatus('Keine Verbindung – Änderungen bleiben auf diesem Gerät gespeichert.')}
function householdError(message){const error=$('#household-error');error.textContent=message;error.hidden=!message}
function ensureUuid(value){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)}
function newId(){
  if(crypto.randomUUID)return crypto.randomUUID();
  if(crypto.getRandomValues){
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&0x0f)|0x40;bytes[8]=(bytes[8]&0x3f)|0x80;
    const hex=[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,character=>{const random=Math.random()*16|0;return(character==='x'?random:(random&0x3|0x8)).toString(16)});
}
function prepareLocalIdsForCloud(){
  const idMap=new Map();
  state.dishes.forEach(dish=>{if(!ensureUuid(dish.id)){const id=newId();idMap.set(dish.id,id);dish.id=id}});
  if(idMap.size){
    Object.values(state.plans).forEach(days=>days.forEach(day=>{for(let index=0;index<day.length;index++)day[index]=idMap.get(day[index])||day[index]}));
    for(const entry of Object.values(state.cookingEntries||{}))entry.dishId=idMap.get(entry.dishId)||entry.dishId;
    pendingCatalogImports.forEach(item=>{const previous=item.dishId,next=idMap.get(previous);if(next){item.dishId=next;window.WochentischStore?.remove('imports',previous).catch(()=>{});enqueueOfflineStoreWrite('imports',next,item)}});
  }
  return idMap.size>0;
}
async function getCurrentHousehold(){
  const {data,error}=await authClient.rpc('ensure_my_household');
  if(error)throw error;
  if(!data)throw new Error('Für dieses Konto konnte kein Haushalt angelegt werden.');
  return data;
}
async function readStateFromCloud(householdId=currentHouseholdId){
  const snapshot=await window.WochentischSyncApi.create(authClient).pull(householdId);
  if(snapshot){
    const rawState=snapshot.state;
    return {
      state:normalizeState({...rawState,noteHidden:state.noteHidden})
    };
  }
  return readLegacyStateFromCloud(householdId);
}
async function readLegacyStateFromCloud(householdId=currentHouseholdId){
  const [dishesResult,plansResult]=await Promise.all([
    authClient.from('dishes').select('*').eq('household_id',householdId).order('created_at'),
    authClient.from('weekly_plans').select('id, household_id, week_start, pantry_ingredients, rest_days, shopping_quantities, shopping_hidden_items, updated_at').eq('household_id',householdId).order('week_start')
  ]);
  if(dishesResult.error)throw dishesResult.error;
  if(plansResult.error)throw plansResult.error;
  const plans=plansResult.data||[],planIds=plans.map(plan=>plan.id);
  let meals=[],shoppingItems=[],shoppingChecks=[];
  if(planIds.length){
    const [mealsResult,itemsResult,checksResult]=await Promise.all([
      authClient.from('planned_meals').select('*').in('weekly_plan_id',planIds).order('position'),
      authClient.from('shopping_items').select('*').in('weekly_plan_id',planIds),
      authClient.from('shopping_item_checks').select('*').in('weekly_plan_id',planIds)
    ]);
    if(mealsResult.error)throw mealsResult.error;
    if(itemsResult.error)throw itemsResult.error;
    if(checksResult.error)throw checksResult.error;
    meals=mealsResult.data||[];shoppingItems=itemsResult.data||[];shoppingChecks=checksResult.data||[];
  }
  const dishRows=dishesResult.data||[];
  const nextState={dishes:dishRows.map(dish=>({
    id:dish.id,name:dish.name,ingredient:dish.ingredient,type:dish.recipe_type==='baking'?'baking':'meal',time:dish.cooking_time_minutes,
    emoji:dish.emoji,ingredients:cleanIngredients(dish.ingredients),nutrition:cleanNutrition(dish.nutrition),
    recipe:window.WochentischRecipes.normalizeRecipe(dish.recipe),catalogSourceId:dish.catalog_source_id||null,
    catalogSourceVersion:Number.isInteger(dish.catalog_source_version)?dish.catalog_source_version:null,
    isTrial:dish.is_trial,trialSource:dish.trial_source
  })),plans:{},pinnedMeals:{},restDays:{},noteHidden:state.noteHidden,shoppingChecks:{},hiddenShoppingItems:{},manualShoppingItems:{},shoppingQuantities:{}};
  nextState.pantryIngredients={};
  const weekByPlanId=new Map();
  plans.forEach(plan=>{nextState.plans[plan.week_start]=Array.from({length:7},()=>[]);nextState.pinnedMeals[plan.week_start]=Array.from({length:7},()=>[]);nextState.restDays[plan.week_start]=cleanRestDays(plan.rest_days);nextState.pantryIngredients[plan.week_start]=cleanIngredients(plan.pantry_ingredients);nextState.hiddenShoppingItems[plan.week_start]=cleanHiddenShoppingItems(plan.shopping_hidden_items);Object.assign(nextState.shoppingQuantities,window.WochentischIngredients.normalizeQuantities(plan.shopping_quantities||{}));weekByPlanId.set(plan.id,plan.week_start)});
  meals.forEach(meal=>{const week=weekByPlanId.get(meal.weekly_plan_id);if(week&&nextState.plans[week][meal.day_of_week]){nextState.plans[week][meal.day_of_week][meal.position]=meal.dish_id;nextState.pinnedMeals[week][meal.day_of_week][meal.position]=Boolean(meal.is_pinned)}});
  Object.entries(nextState.plans).forEach(([week,days])=>days.forEach((day,index)=>{const entries=day.map((id,position)=>({id,pinned:Boolean(nextState.pinnedMeals[week][index][position])})).filter(item=>item.id);days[index]=entries.map(item=>item.id);nextState.pinnedMeals[week][index]=entries.map(item=>item.pinned)}));
  shoppingItems.forEach(item=>{const week=weekByPlanId.get(item.weekly_plan_id);if(week)(nextState.manualShoppingItems[week]??=[]).push(item.name)});
  shoppingChecks.forEach(item=>{const week=weekByPlanId.get(item.weekly_plan_id);if(week){const key=window.WochentischIngredients.manualKey(String(item.item_key||'').replace(/^manual:/i,''));if(key)(nextState.shoppingChecks[week]??=Object.create(null))[key]=true}});
  const normalizedState=normalizeState(nextState);
  return {
    state:normalizedState,
    planIds:Object.fromEntries(plans.map(plan=>[plan.week_start,plan.id])),
    planRows:plans,
    dishRows,
    mealRows:meals,
    shoppingItemRows:shoppingItems,
    shoppingCheckRows:shoppingChecks
  };
}
function stableValue(value){
  if(Array.isArray(value))return value.map(stableValue);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stableValue(value[key])]));
  return value;
}
function sameValue(first,second){return JSON.stringify(stableValue(first))===JSON.stringify(stableValue(second))}
function mapValue(map,key){return Object.prototype.hasOwnProperty.call(map||{},key)?map[key]:undefined}
function conflictRecord(kind,key,label,baseValue,localValue,remoteValue){
  const keyParts=Array.isArray(key)?key:[key];
  return{id:`${kind}:${keyParts.map(value=>encodeURIComponent(String(value))).join(':')}`,kind,key:keyParts,label,baseValue:structuredClone(baseValue),localValue:structuredClone(localValue),remoteValue:structuredClone(remoteValue),createdAt:Date.now()};
}
function chooseMergedValue(baseValue,localValue,remoteValue,descriptor,conflicts){
  const localChanged=!sameValue(localValue,baseValue),remoteChanged=!sameValue(remoteValue,baseValue);
  if(!localChanged)return remoteValue;
  if(remoteChanged&&!sameValue(localValue,remoteValue)){conflicts.push(conflictRecord(descriptor.kind,descriptor.key,descriptor.label,baseValue,localValue,remoteValue));return remoteValue}
  return localValue;
}
function mergeKeyedArrays(baseItems=[],localItems=[],remoteItems=[],keyOf=item=>item.id,label='Eintrag',conflicts=[],kind='dish'){
  const toMap=items=>new Map((items||[]).map(item=>[keyOf(item),item])),base=toMap(baseItems),local=toMap(localItems),remote=toMap(remoteItems),result=[];
  const keys=new Set([...remote.keys(),...local.keys(),...base.keys()]);
  keys.forEach(key=>{const value=chooseMergedValue(base.get(key),local.get(key),remote.get(key),{kind,key,label:`${label}:${key}`},conflicts);if(value!==undefined)result.push(value)});
  return result;
}
function mergeKeyedObjects(baseObject={},localObject={},remoteObject={},label,conflicts,normalize=value=>value,kind='value'){
  const result={},keys=new Set([...Object.keys(baseObject||{}),...Object.keys(localObject||{}),...Object.keys(remoteObject||{})]);
  keys.forEach(key=>{const value=chooseMergedValue(normalize(mapValue(baseObject,key)),normalize(mapValue(localObject,key)),normalize(mapValue(remoteObject,key)),{kind,key,label:`${label}:${key}`},conflicts);if(value!==undefined)result[key]=value});
  return result;
}
function mergeShoppingItems(baseItems={},localItems={},remoteItems={},conflicts){
  const result={},weeks=new Set([...Object.keys(baseItems||{}),...Object.keys(localItems||{}),...Object.keys(remoteItems||{})]);
  const asMap=items=>new Map((items||[]).map(name=>[name.toLocaleLowerCase('de-DE'),name]));
  weeks.forEach(week=>{
    const base=asMap(baseItems[week]),local=asMap(localItems[week]),remote=asMap(remoteItems[week]),names=new Set([...base.keys(),...local.keys(),...remote.keys()]),merged=[];
    names.forEach(key=>{
      const before=base.get(key),localName=local.get(key),remoteName=remote.get(key);
      let name=remoteName;
      if(localName!==before){
        if(remoteName!==before&&localName!==remoteName){
          conflicts.push(conflictRecord('manual-item',[week,key],`Einkaufsartikel: ${localName||remoteName||key}`,before,localName,remoteName));
        }else name=localName;
      }
      if(name!==undefined)merged.push(name);
    });
    if(merged.length)result[week]=merged;
  });
  return result;
}
function mergeShoppingChecks(baseChecks={},localChecks={},remoteChecks={},conflicts){
  const result={},weeks=new Set([...Object.keys(baseChecks||{}),...Object.keys(localChecks||{}),...Object.keys(remoteChecks||{})]);
  weeks.forEach(week=>{
    const base=baseChecks[week]||{},local=localChecks[week]||{},remote=remoteChecks[week]||{},keys=new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)]),merged={};
    keys.forEach(key=>{
      const baseValue=Boolean(base[key]),localValue=Boolean(local[key]),remoteValue=Boolean(remote[key]);
      const value=chooseMergedValue(baseValue,localValue,remoteValue,{kind:'shopping-check',key:[week,key],label:`Einkaufsstatus: ${key}`},conflicts);
      if(value)merged[key]=true;
    });
    if(Object.keys(merged).length)result[week]=merged;
  });
  return result;
}
function mergeHiddenShoppingItems(baseItems={},localItems={},remoteItems={},conflicts){
  const result={},weeks=new Set([...Object.keys(baseItems||{}),...Object.keys(localItems||{}),...Object.keys(remoteItems||{})]);
  weeks.forEach(week=>{
    const base=new Set(cleanHiddenShoppingItems(baseItems[week])),local=new Set(cleanHiddenShoppingItems(localItems[week])),remote=new Set(cleanHiddenShoppingItems(remoteItems[week])),keys=new Set([...base,...local,...remote]),merged=[];
    keys.forEach(key=>{if(chooseMergedValue(base.has(key),local.has(key),remote.has(key),{kind:'hidden-item',key:[week,key],label:`Ausgeblendeter Eintrag: ${key}`},conflicts))merged.push(key)});
    if(merged.length)result[week]=merged.sort((a,b)=>a.localeCompare(b,'de-DE'));
  });
  return result;
}
function planDay(stateValue,week,day){
  if(!Object.prototype.hasOwnProperty.call(stateValue.plans||{},week))return undefined;
  const meals=(stateValue.plans?.[week]?.[day]||[]).slice(),pins=(stateValue.pinnedMeals?.[week]?.[day]||[]).slice(0,meals.length).map(Boolean);
  if(!meals.length)return undefined;
  while(pins.length<meals.length)pins.push(false);
  return {meals,pins};
}
function mergePlanDays(baseState,localState,remoteState,conflicts){
  const plans={},pinnedMeals={},weeks=new Set([
    ...Object.keys(baseState.plans||{}),...Object.keys(localState.plans||{}),...Object.keys(remoteState.plans||{}),
    ...Object.keys(baseState.pantryIngredients||{}),...Object.keys(localState.pantryIngredients||{}),...Object.keys(remoteState.pantryIngredients||{}),
    ...Object.keys(baseState.restDays||{}),...Object.keys(localState.restDays||{}),...Object.keys(remoteState.restDays||{})
  ]);
  weeks.forEach(week=>{
    const days=Array.from({length:7},()=>[]),pins=Array.from({length:7},()=>[]);
    let hasPlan=[baseState,localState,remoteState].some(value=>Object.prototype.hasOwnProperty.call(value.plans||{},week));
    for(let day=0;day<7;day++){
      const merged=chooseMergedValue(planDay(baseState,week,day),planDay(localState,week,day),planDay(remoteState,week,day),{kind:'plan-day',key:[week,day],label:`Wochenplan ${week}, ${shortDays[day]}`},conflicts);
      if(merged!==undefined){hasPlan=true;days[day]=merged.meals;pins[day]=merged.pins}
    }
    if(hasPlan){plans[week]=days;pinnedMeals[week]=pins}
  });
  return {plans,pinnedMeals};
}
function mergeHouseholdState(baseState,localState,remoteState){
  const base=baseState||remoteState,conflicts=[],planData=mergePlanDays(base,localState,remoteState,conflicts);
  return {
    state:{
      dishes:mergeKeyedArrays(base.dishes,localState.dishes,remoteState.dishes,item=>item.id,'Gericht',conflicts,'dish'),
      ...planData,
      pantryIngredients:mergeKeyedObjects(base.pantryIngredients,localState.pantryIngredients,remoteState.pantryIngredients,'Vorrat',conflicts,items=>items===undefined?undefined:cleanIngredients(items),'pantry'),
      restDays:mergeKeyedObjects(base.restDays,localState.restDays,remoteState.restDays,'Reste',conflicts,days=>days===undefined?undefined:cleanRestDays(days),'rest-days'),
      shoppingChecks:mergeShoppingChecks(base.shoppingChecks,localState.shoppingChecks,remoteState.shoppingChecks,conflicts),
      hiddenShoppingItems:mergeHiddenShoppingItems(base.hiddenShoppingItems,localState.hiddenShoppingItems,remoteState.hiddenShoppingItems,conflicts),
      manualShoppingItems:mergeShoppingItems(base.manualShoppingItems,localState.manualShoppingItems,remoteState.manualShoppingItems,conflicts),
      shoppingQuantities:mergeKeyedObjects(base.shoppingQuantities,localState.shoppingQuantities,remoteState.shoppingQuantities,'Menge',conflicts,value=>value,'quantity'),
      noteHidden:localState.noteHidden
    },
    conflicts
  };
}
async function persistConflicts(conflicts=[]){
  const byId=new Map(unresolvedConflicts.map(conflict=>[conflict.id,conflict]));
  conflicts.forEach(conflict=>{
    const existing=byId.get(conflict.id);
    byId.set(conflict.id,existing?{...existing,remoteValue:structuredClone(conflict.remoteValue),updatedAt:Date.now()}:conflict);
  });
  unresolvedConflicts=[...byId.values()];
  await Promise.all(conflicts.map(conflict=>{
    const storageKey=`${currentUserId||'local'}:${currentHouseholdId||'unknown'}:${conflict.id}`;
    const value={...byId.get(conflict.id),userId:currentUserId||'',householdId:currentHouseholdId||'',storageKey};
    byId.set(conflict.id,value);
    return enqueueOfflineStoreWrite('conflicts',storageKey,value);
  }));
  unresolvedConflicts=[...byId.values()];
  updateSyncStatus('');
}
async function loadOfflineQueues(userId=currentUserId,householdId=''){
  if(!window.WochentischStore)return;
  try{
    const [conflictRecords,importRecords]=await Promise.all([window.WochentischStore.getAll('conflicts'),window.WochentischStore.getAll('imports')]);
    if(userId!==currentUserId||(householdId&&householdId!==currentHouseholdId))return;
    unresolvedConflicts=conflictRecords.map(record=>record.value).filter(value=>value?.id&&value?.kind&&value.userId===userId&&(!householdId||value.householdId===householdId));
    pendingCatalogImports=importRecords.map(record=>record.value).filter(value=>value?.dishId&&value?.catalogId&&value.userId===userId);
    if(householdId||unresolvedConflicts.length||!$('#sync-status-conflicts').hidden)updateSyncStatus('');
  }catch(error){console.warn('Offline-Vormerkungen konnten nicht geladen werden:',error)}
}
function conflictEntityValue(value,conflict){
  const [first,second]=conflict.key;
  switch(conflict.kind){
    case 'cooking-plan': return cookingPlanSnapshot(value);
    case 'planning-settings': return value.planningSettings;
    case 'quantity-override': return value.quantityOverrides?.[first];
    case 'dish': return value.dishes?.find(dish=>dish.id===conflict.key[0]);
    case 'plan-day': return planDay(value,first,second);
    case 'pantry': return mapValue(value.pantryIngredients,first);
    case 'rest-days': return mapValue(value.restDays,first);
    case 'quantity': return mapValue(value.shoppingQuantities,first);
    case 'shopping-check': return Boolean(value.shoppingChecks?.[first]?.[second]);
    case 'hidden-item': return (value.hiddenShoppingItems?.[first]||[]).includes(second);
    case 'manual-item': return (value.manualShoppingItems?.[first]||[]).find(name=>manualItemKey(name)===second);
    default: return undefined;
  }
}
async function appendFreshWriteConflict(conflicts,baseState,localState,kind,key,label){
  let latestState;
  try{latestState=(await readStateFromCloud()).state}catch(error){latestState=baseState}
  const descriptor={kind,key,label},baseValue=conflictEntityValue(baseState,descriptor),localValue=conflictEntityValue(localState,descriptor),remoteValue=conflictEntityValue(latestState,descriptor);
  const normalize=value=>{
    if(value===undefined)return value;
    if(kind==='pantry')return cleanIngredients(value);
    if(kind==='rest-days')return cleanRestDays(value);
    return value;
  };
  if(!sameValue(normalize(localValue),normalize(remoteValue)))conflicts.push(conflictRecord(kind,key,label,normalize(baseValue),normalize(localValue),normalize(remoteValue)));
}
function describeConflictValue(conflict,value){
  if(value===undefined)return 'Eintrag wurde gelöscht';
  switch(conflict.kind){
    case 'cooking-plan': return `${Object.keys(value.cookingEntries||{}).length} Kochvorgänge mit verknüpften Restetagen`;
    case 'planning-settings': return `${value.adults} Erwachsene, ${value.children} Kinder · ${value.days} Tage je Gericht`;
    case 'quantity-override': return `${value}`;
    case 'dish': return `${value.name}${value.ingredient?` · ${value.ingredient}`:''}${value.time?` · ${value.time} Min.`:''}`;
    case 'plan-day': {
      const names=(value.meals||[]).map(id=>state.dishes.find(dish=>dish.id===id)?.name||'Gericht nicht mehr vorhanden');
      return names.length?names.join(', '):'Kein Gericht geplant';
    }
    case 'pantry': return Array.isArray(value)&&value.length?value.join(', '):'Kein Vorrat ausgewählt';
    case 'rest-days': return Array.isArray(value)&&value.length?value.map(day=>shortDays[day]||day).join(', '):'Keine Reste';
    case 'quantity': return shoppingAmountLabel(value?.amount??Number(value),value?.unit||'Stück');
    case 'shopping-check': return value?'Als eingekauft markiert':'Noch offen';
    case 'hidden-item': return value?'Ausgeblendet':'Sichtbar';
    case 'manual-item': return value||'Nicht auf dem Einkaufszettel';
    default: return String(value);
  }
}
function assignConflictValue(conflict,value){
  const [first,second]=conflict.key;
  switch(conflict.kind){
    case 'cooking-plan': Object.assign(state,structuredClone(value));break;
    case 'planning-settings': state.planningSettings=structuredClone(value||{});break;
    case 'quantity-override': if(value===undefined)delete state.quantityOverrides[first];else state.quantityOverrides[first]=value;break;
    case 'dish': {
      const index=state.dishes.findIndex(dish=>dish.id===conflict.key[0]);
      if(index>=0)state.dishes.splice(index,1);
      if(value)state.dishes.push(structuredClone(value));
      else Object.entries(state.plans||{}).forEach(([week,days])=>days.forEach((day,dayIndexValue)=>{
        const pins=state.pinnedMeals?.[week]?.[dayIndexValue]||[];
        for(let position=day.length-1;position>=0;position--)if(day[position]===conflict.key[0]){day.splice(position,1);pins.splice(position,1)}
      }));
      break;
    }
    case 'plan-day': {
      state.plans[first]??=Array.from({length:7},()=>[]);
      state.pinnedMeals[first]??=Array.from({length:7},()=>[]);
      state.plans[first][second]=value?.meals?.slice()||[];
      state.pinnedMeals[first][second]=value?.pins?.slice()||[];
      break;
    }
    case 'pantry': if(value===undefined)delete state.pantryIngredients[first];else state.pantryIngredients[first]=structuredClone(value);break;
    case 'rest-days': if(value===undefined)delete state.restDays[first];else state.restDays[first]=structuredClone(value);break;
    case 'quantity': if(value===undefined)delete state.shoppingQuantities[first];else state.shoppingQuantities[first]=structuredClone(value);break;
    case 'shopping-check': {
      state.shoppingChecks[first]??={};
      if(value)state.shoppingChecks[first][second]=true;else delete state.shoppingChecks[first][second];
      if(!Object.keys(state.shoppingChecks[first]).length)delete state.shoppingChecks[first];
      break;
    }
    case 'hidden-item': {
      const items=new Set(state.hiddenShoppingItems[first]||[]);
      if(value)items.add(second);else items.delete(second);
      if(items.size)state.hiddenShoppingItems[first]=[...items].sort((a,b)=>a.localeCompare(b,'de-DE'));else delete state.hiddenShoppingItems[first];
      break;
    }
    case 'manual-item': {
      const items=(state.manualShoppingItems[first]||[]).filter(name=>manualItemKey(name)!==second);
      if(value)items.push(value);
      if(items.length)state.manualShoppingItems[first]=items;else delete state.manualShoppingItems[first];
      break;
    }
  }
}
function updateConflictCloudAction(){
  const cloudButton=$('#conflict-cloud-all'),cloudHint=$('#conflict-cloud-hint');
  if(!cloudButton||!cloudHint)return;
  cloudButton.hidden=!unresolvedConflicts.length;
  cloudButton.disabled=!cloudReady||!navigator.onLine||cloudStateOverrideInProgress;
  if(cloudStateOverrideError){cloudHint.textContent=cloudStateOverrideError;cloudHint.hidden=false}
  else{
    cloudHint.hidden=cloudReady&&navigator.onLine;
    cloudHint.textContent=navigator.onLine?'Die Cloud ist gerade nicht verbunden.':'Zum Übernehmen brauchst du eine Internetverbindung.';
  }
  document.querySelectorAll('#conflict-list .conflict-choice').forEach(button=>{button.disabled=cloudStateOverrideInProgress});
}
function renderConflictReview(){
  const list=$('#conflict-list');list.replaceChildren();
  updateConflictCloudAction();
  if(!unresolvedConflicts.length){const empty=document.createElement('p');empty.className='empty-state';empty.textContent='Alle Änderungen sind geklärt.';list.append(empty);return}
  unresolvedConflicts.forEach(conflict=>{
    const card=document.createElement('article');card.className='conflict-card';
    const title=document.createElement('h3');title.textContent=conflict.label;
    const choices=document.createElement('div');choices.className='conflict-choices';
    [['local','Deine Fassung',conflict.localValue],['remote','Haushaltsfassung',conflict.remoteValue]].forEach(([source,label,value])=>{
      const button=document.createElement('button');button.type='button';button.className='conflict-choice';
      button.disabled=cloudStateOverrideInProgress;
      const strong=document.createElement('strong');strong.textContent=label;
      const detail=document.createElement('span');detail.textContent=describeConflictValue(conflict,value);
      button.append(strong,detail);button.addEventListener('click',()=>resolveConflict(conflict.id,source));choices.append(button);
    });
    card.append(title,choices);list.append(card);
  });
}
function openConflictReview(){renderConflictReview();const dialog=$('#conflict-dialog');if(!dialog.open)dialog.showModal()}
async function resolveConflict(id,source){
  const conflict=unresolvedConflicts.find(item=>item.id===id);if(!conflict)return;
  if(!cloudReady||!navigator.onLine||cloudStateOverrideInProgress){updateSyncStatus('Zum Klären der Änderung ist eine Verbindung nötig.');return}
  cloudStateOverrideInProgress=true;updateConflictCloudAction();
  try{
    if(cloudSyncInProgress&&cloudSyncPromise)await cloudSyncPromise;
    const coordinator=getSyncCoordinator();
    await coordinator.resolve(conflict,source);
    await syncWriteBarrier.drain();
    await removeOrphanedCookingProgress();
    cloudBaseState=await readCloudBase();
    await loadOfflineQueues(currentUserId,currentHouseholdId);
    updateCounts();refreshVisibleView();updateSyncStatus('');
    if(unresolvedConflicts.length)renderConflictReview();else $('#conflict-dialog').close();
  }catch(error){console.warn('Konflikt konnte nicht geklärt werden:',error);updateSyncStatus('Die Änderung konnte nicht geklärt werden. Bitte erneut versuchen.')}
  finally{cloudStateOverrideInProgress=false;updateConflictCloudAction();if(cloudReady&&hasCloudChanges(cloudBaseState,state))scheduleCloudSync()}
}
async function takeCloudStateForAllConflicts(){
  if(!unresolvedConflicts.length||!cloudReady||!navigator.onLine||cloudStateOverrideInProgress)return;
  const button=$('#conflict-cloud-all'),hint=$('#conflict-cloud-hint');
  cloudStateOverrideError='';
  cloudStateOverrideInProgress=true;button.disabled=true;button.textContent='Cloud-Stand wird geladen …';hint.hidden=true;updateConflictCloudAction();
  clearTimeout(cloudSyncTimer);
  try{
    if(cloudSyncInProgress&&cloudSyncPromise)await cloudSyncPromise;
    clearTimeout(cloudSyncTimer);cloudSyncRequested=false;cloudSyncNotificationRequested=false;
    const coordinator=getSyncCoordinator();
    for(const conflict of [...unresolvedConflicts])await coordinator.resolve(conflict,'remote');
    await syncWriteBarrier.drain();
    await removeOrphanedCookingProgress();
    cloudBaseState=await readCloudBase();
    await loadOfflineQueues(currentUserId,currentHouseholdId);
    updateCounts();refreshVisibleView();updateSyncStatus('');
    if(unresolvedConflicts.length){renderConflictReview();showToast('Der Haushaltsstand hat sich geändert. Bitte prüfe die verbleibenden Änderungen.')}
    else{$('#conflict-dialog').close();showToast('Die Haushaltsfassungen wurden übernommen.')}
  }catch(error){
    console.error('Cloud-Stand konnte nicht vollständig übernommen werden:',error);
    cloudStateOverrideError='Cloud-Stand konnte nicht übernommen werden. Prüfe die Verbindung und versuche es erneut.';
  }finally{
    cloudStateOverrideInProgress=false;
    button.textContent='Alle Haushaltsfassungen übernehmen';updateConflictCloudAction();
  }
}
function cloudComparable(value){
  const shoppingChecks=Object.fromEntries(Object.entries(value.shoppingChecks||{}).map(([week,checks])=>[
    week,window.WochentischIngredients.normalizeChecks(checks)
  ]).filter(([,checks])=>Object.keys(checks).length));
  const manualShoppingItems=Object.fromEntries(Object.entries(value.manualShoppingItems||{}).map(([week,items])=>[
    week,(Array.isArray(items)?items:[]).map(normalizeManualItem).filter(Boolean).sort((a,b)=>a.localeCompare(b,'de-DE'))
  ]).filter(([,items])=>items.length));
  const hiddenShoppingItems=Object.fromEntries(Object.entries(value.hiddenShoppingItems||{}).map(([week,items])=>[
    week,cleanHiddenShoppingItems(items)
  ]).filter(([,items])=>items.length));
  return {
    dishes:(value.dishes||[]).map(dish=>({
      id:dish.id,name:dish.name,ingredient:dish.ingredient||'',type:dish.type==='baking'?'baking':'meal',time:Number(dish.time)||30,
      emoji:dish.emoji||emojiMap[dish.ingredient]||'🍽️',ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(dish.recipe,dish.ingredients)),nutrition:cleanNutrition(dish.nutrition),
      recipe:window.WochentischRecipes.normalizeRecipe(dish.recipe),catalogSourceId:dish.catalogSourceId||null,
      catalogSourceVersion:Number.isInteger(dish.catalogSourceVersion)?dish.catalogSourceVersion:null,
      ...trialDishFields(dish)
    })).sort((a,b)=>String(a.id).localeCompare(String(b.id))),
    plans:value.plans||{},pinnedMeals:value.pinnedMeals||{},pantryIngredients:Object.fromEntries(Object.entries(value.pantryIngredients||{}).map(([week,items])=>[week,cleanIngredients(items)])),restDays:value.restDays||{},
    cookingEntries:window.WochentischCookingPlan.normalizeEntries(value),planningSettings:window.WochentischCookingPlan.settings(value.planningSettings),quantityOverrides:normalizeQuantityOverrides(value.quantityOverrides),
    shoppingChecks,
    hiddenShoppingItems,
    manualShoppingItems,
    shoppingQuantities:window.WochentischIngredients.normalizeQuantities(value.shoppingQuantities||{})
  };
}
function hasCloudChanges(first,second){return !sameValue(cloudComparable(first),cloudComparable(second))}
function cloudBaseStorageKey(){return currentUserId&&currentHouseholdId?`wochentisch-cloud-base-${currentUserId}-${currentHouseholdId}`:''}
async function readCloudBase(){
  const key=cloudBaseStorageKey();if(!key)return null;
  if(offlineStoreReady){try{const value=await window.WochentischStore?.get('records',key);return value&&Array.isArray(value.dishes)&&value.plans?normalizeState(value):null}catch(error){return null}}
  try{const value=JSON.parse(localStorage.getItem(key));return value&&Array.isArray(value.dishes)&&value.plans?normalizeState(value):null}catch(error){return null}
}
function manualItemKey(name){return window.WochentischIngredients.manualKey(name)}
function shoppingItemChecked(week,key){return Object.hasOwn(state.shoppingChecks?.[week]||{},key)&&Boolean(state.shoppingChecks[week][key])}
function dayEntry(day,pins,position){return position<(day||[]).length?{dish_id:day[position],is_pinned:Boolean(pins?.[position])}:null}
function dishRow(dish){return {id:dish.id,household_id:currentHouseholdId,name:dish.name,ingredient:dish.ingredient||'',cooking_time_minutes:Number(dish.time)||30,emoji:dish.emoji||'🍽️',ingredients:cleanIngredients(dish.ingredients),nutrition:cleanNutrition(dish.nutrition)}}
async function writeMergedStateToCloud(remote,target,metadata,conflicts){
  const remoteDishes=new Map((metadata.dishRows||[]).map(row=>[row.id,row])),targetDishes=new Map((target.dishes||[]).map(dish=>[dish.id,dish]));
  for(const [id,dish] of targetDishes){
    const current=remoteDishes.get(id),cloudDish=remote.dishes.find(item=>item.id===id);
    if(cloudDish&&sameValue(cloudDish,dish)&&sameValue(current?.ingredients,cleanIngredients(dish.ingredients)))continue;
    if(current){
      const {data,error}=await authClient.from('dishes').update(dishRow(dish)).eq('id',id).eq('household_id',currentHouseholdId).eq('updated_at',current.updated_at).select('id');
      if(error)throw error;
      if(!data?.length)await appendFreshWriteConflict(conflicts,remote,target,'dish',[id],`Gericht: ${dish.name}`);
    }else{
      const {error}=await authClient.from('dishes').insert(dishRow(dish));
      if(error&&error.code!=='23505')throw error;
    }
  }

  const targetWeeks=[...new Set(['plans','pantryIngredients','restDays','shoppingChecks','hiddenShoppingItems','manualShoppingItems'].flatMap(field=>Object.keys(target[field]||{})))];
  for(const week of targetWeeks){
    if(Object.prototype.hasOwnProperty.call(remote.plans||{},week))continue;
    const {error}=await authClient.from('weekly_plans').upsert({household_id:currentHouseholdId,week_start:week},{onConflict:'household_id,week_start',ignoreDuplicates:true});
    if(error)throw error;
  }
  const {data:planRows,error:planError}=await authClient.from('weekly_plans').select('id, household_id, week_start, pantry_ingredients, rest_days, shopping_quantities, shopping_hidden_items, updated_at').eq('household_id',currentHouseholdId);
  if(planError)throw planError;
  const planByWeek=new Map((planRows||[]).map(plan=>[plan.week_start,plan]));
  for(const week of targetWeeks){
    const plan=planByWeek.get(week);if(!plan)continue;
    const updates={},targetPantry=target.pantryIngredients?.[week]||[];
    const remoteRest=remote.restDays?.[week]||[],targetRest=target.restDays?.[week]||[];
    const targetHidden=cleanHiddenShoppingItems(target.hiddenShoppingItems?.[week]);
    if(!sameValue(plan.pantry_ingredients,cleanIngredients(targetPantry)))updates.pantry_ingredients=cleanIngredients(targetPantry);
    if(!sameValue(remoteRest,cleanRestDays(targetRest)))updates.rest_days=cleanRestDays(targetRest);
    if(!sameValue(plan.shopping_hidden_items,targetHidden))updates.shopping_hidden_items=targetHidden;
    const normalizedPlanQuantities=window.WochentischIngredients.normalizeQuantities(plan.shopping_quantities||{});
    if(!sameValue(plan.shopping_quantities||{},normalizedPlanQuantities))updates.shopping_quantities=normalizedPlanQuantities;
    if(!Object.keys(updates).length)continue;
    const {data,error}=await authClient.from('weekly_plans').update(updates).eq('id',plan.id).eq('updated_at',plan.updated_at).select('id');
    if(error)throw error;
    if(!data?.length){
      const latest=(await readLegacyStateFromCloud()).state;
      const fields=[
        ['pantry_ingredients','pantry','Vorrat'],
        ['rest_days','rest-days','Reste'],
        ['shopping_hidden_items','hidden-item','Ausgeblendete Einträge']
      ];
      for(const [field,kind,label] of fields){
        if(!Object.prototype.hasOwnProperty.call(updates,field))continue;
        const baseValue=kind==='pantry'?remote.pantryIngredients?.[week]:kind==='rest-days'?remote.restDays?.[week]:remote.hiddenShoppingItems?.[week];
        const localValue=kind==='pantry'?target.pantryIngredients?.[week]:kind==='rest-days'?target.restDays?.[week]:target.hiddenShoppingItems?.[week];
        const remoteValue=kind==='pantry'?latest.pantryIngredients?.[week]:kind==='rest-days'?latest.restDays?.[week]:latest.hiddenShoppingItems?.[week];
        if(kind==='hidden-item'){
          const baseItems=new Set(cleanHiddenShoppingItems(baseValue)),localItems=new Set(cleanHiddenShoppingItems(localValue)),remoteItems=new Set(cleanHiddenShoppingItems(remoteValue));
          for(const itemKey of new Set([...baseItems,...localItems,...remoteItems])){
            const wasHidden=baseItems.has(itemKey),isHidden=localItems.has(itemKey),nowHidden=remoteItems.has(itemKey);
            if(isHidden!==nowHidden)conflicts.push(conflictRecord(kind,[week,itemKey],`${label}: ${itemKey}`,wasHidden,isHidden,nowHidden));
          }
        }else if(!sameValue(localValue,remoteValue))conflicts.push(conflictRecord(kind,[week],`${label}: ${week}`,baseValue,localValue,remoteValue));
      }
    }
  }

  const quantityUpdates={},quantityRemovals=[];
  const quantityKeys=new Set([...Object.keys(remote.shoppingQuantities||{}),...Object.keys(target.shoppingQuantities||{})]);
  quantityKeys.forEach(key=>{
    const before=mapValue(remote.shoppingQuantities,key),after=mapValue(target.shoppingQuantities,key);
    if(sameValue(before,after))return;
    if(after===undefined)quantityRemovals.push(key);else quantityUpdates[key]=after;
  });
  if(Object.keys(quantityUpdates).length||quantityRemovals.length){
    const {error}=await authClient.rpc('merge_shopping_quantities',{p_household_id:currentHouseholdId,p_quantity_updates:quantityUpdates,p_keys_to_remove:quantityRemovals});
    if(error)throw error;
  }

  const remoteMealRows=metadata.mealRows||[],planIdByWeek=new Map([...planByWeek.entries()].map(([week,plan])=>[week,plan.id]));
  for(const week of targetWeeks){
    const planId=planIdByWeek.get(week);if(!planId)continue;
    const remoteDays=remote.plans?.[week]||[],targetDays=target.plans?.[week]||[];
    const remotePins=remote.pinnedMeals?.[week]||[],targetPins=target.pinnedMeals?.[week]||[];
    for(let day=0;day<7;day++){
      if(sameValue(planDay(remote,week,day),planDay(target,week,day)))continue;
      const existing=remoteMealRows.filter(row=>row.weekly_plan_id===planId&&Number(row.day_of_week)===day);
      const existingByPosition=new Map(existing.map(row=>[Number(row.position),row]));
      const maxPosition=Math.max(remoteDays[day]?.length||0,targetDays[day]?.length||0,...existing.map(row=>Number(row.position)+1),0);
      const changedPositions=[];
      for(let position=0;position<maxPosition;position++){
        if(!sameValue(dayEntry(remoteDays[day],remotePins[day],position),dayEntry(targetDays[day],targetPins[day],position)))changedPositions.push(position);
      }
      const deletedPositions=new Set(),blockedPositions=new Set();
      for(const position of changedPositions){
        const row=existingByPosition.get(position);if(!row){deletedPositions.add(position);continue;}
        let query=authClient.from('planned_meals').delete().eq('id',row.id).eq('weekly_plan_id',planId).eq('day_of_week',day).eq('position',position).eq('dish_id',row.dish_id).eq('is_pinned',Boolean(row.is_pinned));
        const {data,error}=await query.select('id');
        if(error)throw error;
        if(data?.length)deletedPositions.add(position);else{blockedPositions.add(position);await appendFreshWriteConflict(conflicts,remote,target,'plan-day',[week,day],`Wochenplan ${week}, ${shortDays[day]}`)}
      }
      const mealRows=[];
      for(const position of changedPositions){
        if(blockedPositions.has(position)||!deletedPositions.has(position))continue;
        const entry=dayEntry(targetDays[day],targetPins[day],position);if(!entry)continue;
        mealRows.push({weekly_plan_id:planId,day_of_week:day,position,dish_id:entry.dish_id,is_pinned:entry.is_pinned});
      }
      if(mealRows.length){
        const {error}=await authClient.from('planned_meals').upsert(mealRows,{onConflict:'weekly_plan_id,day_of_week,position',ignoreDuplicates:true});
        if(error)throw error;
      }
    }
  }

  const weekForPlan=new Map((planRows||[]).map(plan=>[plan.id,plan.week_start]));
  const manualRows=metadata.shoppingItemRows||[];
  for(const week of targetWeeks){
    const planId=planIdByWeek.get(week);if(!planId)continue;
    const existing=new Map(manualRows.filter(row=>weekForPlan.get(row.weekly_plan_id)===week).map(row=>[row.normalized_name,row]));
    const desired=new Map((target.manualShoppingItems?.[week]||[]).map(name=>[manualItemKey(name),name]));
    for(const [key,name] of desired){
      const current=existing.get(key);
      if(current){
        if(current.name!==name){const {error}=await authClient.from('shopping_items').update({name}).eq('id',current.id);if(error)throw error}
        continue;
      }
      const {error}=await authClient.from('shopping_items').upsert({weekly_plan_id:planId,name,normalized_name:key},{onConflict:'weekly_plan_id,normalized_name',ignoreDuplicates:true});
      if(error)throw error;
    }
    for(const [key,row] of existing){
      if(desired.has(key))continue;
      const {error}=await authClient.from('shopping_items').delete().eq('id',row.id);
      if(error)throw error;
    }
  }
  const checkRows=metadata.shoppingCheckRows||[];
  for(const week of targetWeeks){
    const planId=planIdByWeek.get(week);if(!planId)continue;
    const desired=window.WochentischIngredients.normalizeChecks(target.shoppingChecks?.[week]||{});
    const existing=checkRows.filter(row=>weekForPlan.get(row.weekly_plan_id)===week);
    const existingByKey=new Map(existing.map(row=>[row.item_key,row]));
    for(const [key,checked] of Object.entries(desired)){
      if(!checked||existingByKey.has(key))continue;
      const {error}=await authClient.from('shopping_item_checks').upsert({weekly_plan_id:planId,item_key:key},{onConflict:'weekly_plan_id,item_key',ignoreDuplicates:true});
      if(error)throw error;
    }
    for(const [key,row] of existingByKey){
      if(desired[key])continue;
      const {error}=await authClient.from('shopping_item_checks').delete().eq('weekly_plan_id',planId).eq('item_key',key).eq('checked_at',row.checked_at);
      if(error)throw error;
    }
  }

  const dishIdsToDelete=[];
  for(const [id,dish] of new Map((remote.dishes||[]).map(dish=>[dish.id,dish]))){
    if(targetDishes.has(id))continue;
    const stillPlanned=Object.values(target.plans||{}).some(days=>days.some(day=>day.includes(id)));
    if(stillPlanned){conflicts.push(conflictRecord('dish',[id],`Gericht: ${dish.name}`,dish,undefined,dish));continue;}
    const row=remoteDishes.get(id);if(row)dishIdsToDelete.push(row);
  }
  for(const row of dishIdsToDelete){
    const {data,error}=await authClient.from('dishes').delete().eq('id',row.id).eq('household_id',currentHouseholdId).eq('updated_at',row.updated_at).select('id');
    if(error)throw error;
    if(!data?.length)await appendFreshWriteConflict(conflicts,remote,target,'dish',[row.id],`Gericht: ${dish.name}`);
  }
}
function localShoppingItems(value){
  const items=new Map(),days=rangeDates();
  const dishesById=new Map((value.dishes||[]).map(dish=>[dish.id,dish]));
  days.forEach(date=>{
    const week=keyFor(mondayFor(date)),day=dayIndex(date);
    (value.plans?.[week]?.[day]||[]).forEach(id=>{
      const dish=dishesById.get(id);
      (dish?.ingredients||[]).forEach(name=>{const normalized=manualItemKey(name);if(normalized&&!items.has(normalized))items.set(normalized,name)});
    });
    (value.manualShoppingItems?.[week]||[]).forEach(name=>{const normalized=manualItemKey(name);if(normalized&&!items.has(normalized))items.set(normalized,name)});
  });
  return items;
}
async function reconcileCatalogImports(remoteState){
  if(!pendingCatalogImports.length)return;
  const remoteIds=new Set((remoteState?.dishes||[]).map(dish=>dish.id)),localIds=new Set(state.dishes.map(dish=>dish.id));
  const finished=pendingCatalogImports.filter(item=>remoteIds.has(item.dishId)||!localIds.has(item.dishId));
  if(!finished.length)return;
  await Promise.all(finished.map(item=>window.WochentischStore?.remove('imports',item.dishId).catch(error=>console.warn('Katalogimport bleibt lokal vorgemerkt:',error))));
  const finishedIds=new Set(finished.map(item=>item.dishId));pendingCatalogImports=pendingCatalogImports.filter(item=>!finishedIds.has(item.dishId));
}
function getSyncCoordinator(){
  const key=`${currentUserId}:${currentHouseholdId}`;
  if(syncCoordinator&&syncCoordinatorKey===key)return syncCoordinator;
  if(!offlineStoreReady||!currentUserId||!currentHouseholdId)throw new Error('Der Offline-Speicher für die Synchronisierung ist nicht verfügbar.');
  syncCoordinatorKey=key;
  syncWriteBarrier=window.WochentischSyncWriteBarrier.create({store:window.WochentischStore,stateKey:appStateKey(),backupKey:cloudBackupKey(),pendingKey:`sync-pending:${key}`,writer:stateWriter});
  const barrier=syncWriteBarrier;
  syncCoordinator=window.WochentischSyncCoordinator.create({
    store:window.WochentischStore,api:window.WochentischSyncApi.create(authClient),userId:currentUserId,householdId:currentHouseholdId,stateKey:appStateKey(),
    apiVersion:3,newRequestId:newId,toShared:cloudComparable,writeBarrier:barrier,writer:stateWriter,normalize:normalizeState,
    beforeSnapshot:async()=>{await offlineStoreWriteQueue;await barrier.drain();if(`${currentUserId}:${currentHouseholdId}`!==key)throw new Error('Der Haushalt wurde während der Synchronisierung gewechselt.')},
    readMemory:()=>`${currentUserId}:${currentHouseholdId}`===key?state:null,applyMemory:value=>{state=normalizeState(value)}
  });
  return syncCoordinator;
}
async function syncStateToCloud({notify=false}={}){
  if(!cloudReady||!currentHouseholdId)return;
  if(prepareLocalIdsForCloud())save({sync:false});
  const beforeShopping=localShoppingItems(state),coordinator=getSyncCoordinator();
  const scope=authScope,householdId=currentHouseholdId,barrier=syncWriteBarrier;
  await coordinator.flush();
  await barrier.drain();
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  await removeOrphanedCookingProgress();
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  const base=await readCloudBase();
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  cloudBaseState=base;
  await loadOfflineQueues(currentUserId,householdId);
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  await reconcileCatalogImports(cloudBaseState);
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  if(appInitialized){
    $('#bottom-note').classList.toggle('hidden',state.noteHidden);
    updateCounts();refreshVisibleView();
  }
  if(notify&&document.visibilityState==='visible'){
    const afterShopping=localShoppingItems(state),added=[...afterShopping.entries()].filter(([key])=>!beforeShopping.has(key)).map(([,name])=>name);
    if(added.length===1)showToast(`${added[0]} wurde auf den Einkaufszettel gesetzt.`);
    else if(added.length>1)showToast(`${added[0]} und ${added.length-1} weitere Artikel wurden ergänzt.`);
  }
  updateSyncStatus(unresolvedConflicts.length?'Synchronisierung abgeschlossen. Bitte prüfe die markierten Änderungen.':'');
  const pending=await window.WochentischStore.get('records',coordinator.keys.pending);
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  if(pending||hasCloudChanges(cloudBaseState,state))scheduleCloudSync();
  try{await syncShoppingClearHistory(scope,householdId)}
  catch(error){console.warn('Aktivität im Einkaufsverlauf bleibt zur Synchronisierung vorgemerkt:',error)}
}
function scheduleCloudSync({notify=false}={}){
  if(!cloudReady||loadingCloudState||cloudStateOverrideInProgress||!navigator.onLine)return;
  cloudSyncNotificationRequested=cloudSyncNotificationRequested||notify;clearTimeout(cloudSyncTimer);
  cloudSyncTimer=setTimeout(()=>{cloudSyncRequested=true;flushCloudSync()},notify?500:350);
}
function flushCloudSync(){
  if(cloudSyncInProgress){cloudSyncRequested=true;return cloudSyncPromise||Promise.resolve(false)}
  if(!cloudSyncRequested||cloudStateOverrideInProgress)return Promise.resolve(true);
  cloudSyncInProgress=true;
  cloudSyncPromise=(async()=>{
    let succeeded=true;
    try{
      while(cloudSyncRequested&&!cloudStateOverrideInProgress){
        cloudSyncRequested=false;
        const notify=cloudSyncNotificationRequested;cloudSyncNotificationRequested=false;
        await syncStateToCloud({notify});
      }
    }catch(error){succeeded=false;cloudError(error)}
    finally{cloudSyncInProgress=false;cloudSyncPromise=null}
    return succeeded;
  })();
  return cloudSyncPromise;
}
async function checkForPwaUpdate(){
  if(!('serviceWorker' in navigator))return;
  try{const registration=await navigator.serviceWorker.getRegistration();await registration?.update()}catch(error){console.debug('App-Update konnte gerade nicht geprüft werden:',error)}
}
async function refreshAppData(){
  if(!navigator.onLine){updateSyncStatus('Offline – deine Änderungen bleiben auf diesem Gerät gespeichert.');return'offline'}
  void checkForPwaUpdate();
  try{
    if(!authClient)await ensureAuthentication();
    if(!authClient){updateSyncStatus('Synchronisierung ist gerade nicht verfügbar – Änderungen bleiben lokal gespeichert.');return'unavailable'}
    if(!cloudReady&&currentUserId){if(offlineMode)await resumeCloudSession();else await connectToCloud()}
    if(!cloudReady){
      if(!unresolvedConflicts.length)updateSyncStatus('Zum Synchronisieren ist eine erneute Anmeldung nötig.',{reauthRequired:true});
      return'unavailable';
    }
    clearTimeout(cloudSyncTimer);cloudSyncRequested=true;cloudSyncNotificationRequested=false;
    const succeeded=await flushCloudSync();
    if(!succeeded)return'failed';
    return'success';
  }catch(error){cloudError(error);return'failed'}
}
function standalonePwa(){return window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true}
function setPullRefreshIndicator({visible=false,refreshing=false,pulling=false,ready=false,progress=0,offset=0,message='Zum Aktualisieren ziehen'}={}){
  const indicator=$('#pull-refresh-indicator');if(!indicator)return;
  indicator.style.setProperty('--pull-refresh-offset',`${offset}px`);
  indicator.classList.toggle('is-visible',visible);indicator.classList.toggle('is-pulling',pulling);indicator.classList.toggle('is-ready',ready);indicator.classList.toggle('is-refreshing',refreshing);
  const ring=indicator.querySelector('.pull-refresh-progress'),normalizedProgress=Math.max(0,Math.min(1,progress));
  if(ring)ring.style.strokeDashoffset=String(refreshing?0:100-(normalizedProgress*100));
  indicator.setAttribute('aria-hidden',String(!visible));$('#pull-refresh-message').textContent=message;
}
function beginPullRefresh(event){
  if(!standalonePwa()||!compactNavigationQuery.matches||!appInitialized||$('.app-shell').hidden||pullRefreshGesture||mealDragState||document.querySelector('dialog[open]'))return;
  if(event.touches.length!==1||window.scrollY>2||(document.scrollingElement?.scrollTop||0)>2)return;
  const target=event.target instanceof Element?event.target:null;
  if(target?.closest('input,textarea,select,[contenteditable="true"],dialog,[data-no-pull-refresh]'))return;
  const touch=event.touches[0];
  pullRefreshGesture={startX:touch.clientX,startY:touch.clientY,distance:0,dragging:false};
}
function movePullRefresh(event){
  const gesture=pullRefreshGesture;if(!gesture)return;
  if(mealDragState?.touchGesture&&mealDragState.dragging){cancelPullRefresh();return}
  if(event.touches.length!==1){cancelPullRefresh();return}
  const touch=event.touches[0],deltaX=touch.clientX-gesture.startX,deltaY=touch.clientY-gesture.startY;
  if(deltaY<0||Math.abs(deltaX)>Math.max(14,deltaY*.8)){cancelPullRefresh();return}
  if(deltaY<10)return;
  if(window.scrollY>2||(document.scrollingElement?.scrollTop||0)>2){cancelPullRefresh();return}
  gesture.dragging=true;gesture.distance=deltaY;
  if(event.cancelable)event.preventDefault();
  const offset=Math.min(88,deltaY*.9),ready=deltaY>=72;
  setPullRefreshIndicator({visible:true,pulling:true,ready,progress:deltaY/72,offset,message:ready?'Loslassen zum Aktualisieren':'Zum Aktualisieren ziehen'});
}
function hasUnfinishedRefreshInput(){
  return Boolean($('#shopping-item-input')?.value.trim()||[...document.querySelectorAll('#password-sign-in input')].some(input=>input.value.trim()));
}
function finishPullRefresh(){
  const gesture=pullRefreshGesture;if(!gesture)return;
  pullRefreshGesture=null;
  if(!gesture.dragging){setPullRefreshIndicator();return}
  if(gesture.distance<72){setPullRefreshIndicator();return}
  if(hasUnfinishedRefreshInput()){
    setPullRefreshIndicator();showToast('Schließe zuerst die offene Eingabe.');
    return;
  }
  setPullRefreshIndicator({visible:true,refreshing:true,offset:76,message:'Wird synchronisiert …'});
  refreshAppData().then(async result=>{
    const message=result==='success'?'Aktualisiert':result==='offline'?'Offline – lokale Daten bleiben verfügbar':result==='failed'?'Abgleich fehlgeschlagen':'Synchronisierung derzeit nicht verfügbar';
    setPullRefreshIndicator({visible:true,refreshing:result==='success',offset:76,message});
    try{await offlineStoreWriteQueue}catch(error){
      console.error('Offline-Daten konnten vor dem Neuladen nicht gesichert werden:',error);
      updateSyncStatus('Lokale Speicherung fehlgeschlagen. Bitte versuche es erneut.',{storageError:true});
      setPullRefreshIndicator();showToast('Lokaler Speicher nicht verfügbar.');
      return;
    }
    // Sync updates the visible view in place; keep navigation and inputs intact.
    window.setTimeout(()=>setPullRefreshIndicator(),600);
  });
}
function cancelPullRefresh(){pullRefreshGesture=null;setPullRefreshIndicator()}
document.addEventListener('touchstart',beginPullRefresh,{capture:true,passive:true});
document.addEventListener('touchmove',movePullRefresh,{capture:true,passive:false});
document.addEventListener('touchend',finishPullRefresh,{capture:true,passive:true});
document.addEventListener('touchcancel',cancelPullRefresh,{capture:true,passive:true});
// Decode the actual nodes in the restored view. Share one short deadline
// across every asset so a cold network cannot hold up an offline start.
let startupSequence=0;
async function prepareFirstFrame(shell){
  performance.mark('wt-render');
  const sequence=++startupSequence;
  shell.classList.add('preparing-view');
  $('#startup-gate').hidden=false;
  const pending=new Set();
  let fontsReady=false,timer;
  try{
    const tasks=[startupFonts.then(ready=>{fontsReady=ready})];
    const photos=shell.querySelectorAll('.view:not(.hidden) img');
    const visible=[...photos].filter(photo=>{
      const rect=photo.getBoundingClientRect();
      return rect.width&&rect.height&&rect.top<=window.innerHeight+160;
    });
    for(const photo of visible){
      photo.loading='eager';
      pending.add(photo);
      tasks.push(photo.decode().then(()=>pending.delete(photo),()=>{}));
    }
    await Promise.race([Promise.all(tasks),new Promise(resolve=>{timer=setTimeout(resolve,120)})]);
    if(sequence!==startupSequence||shell.hidden)return;
    shell.classList.toggle('use-system-font',!fontsReady);
    for(const photo of pending){
      if(!photo.isConnected||photo.naturalWidth)continue;
      const style=photo.closest('.meal-card')?'meal-image-placeholder':
        photo.closest('.dish-row')?'dish-icon':photo.closest('.recipe-list-card')?'recipe-list-icon':'recipe-placeholder';
      photo.replaceWith(uiPlaceholder(style));
    }
  }finally{
    clearTimeout(timer);
    if(sequence===startupSequence){
      shell.classList.remove('preparing-view');
      if(!shell.hidden){$('#startup-gate').hidden=true;performance.mark('wt-ready')}
    }
  }
}
function renderCachedApp({showHome=false}={}){
  $('#auth-gate').hidden=true;$('.app-shell').hidden=false;
  if(state.noteHidden)$('#bottom-note').classList.add('hidden');
  updateCounts();renderCalendar({initial:true});setView(viewForSession(showHome));
  appInitialized=true;
  void prepareFirstFrame($('.app-shell'));
}
function stopRealtimeChannel(){
  const previous=realtimeChannel;
  realtimeChannel=null;
  setLiveSyncPaused(false);
  if(previous&&authClient)authClient.removeChannel(previous);
}
function setLiveSyncPaused(paused){
  liveSyncPaused=paused;
  // Give the channel a fresh grace period after returning from the background.
  if(!paused||document.hidden){
    clearTimeout(liveSyncNoticeTimer);
    liveSyncNoticeTimer=undefined;
    if($('#sync-status-message').textContent===liveSyncNotice)renderSyncStatus('');
    return;
  }
  if(liveSyncNoticeTimer!==undefined)return;
  const channel=realtimeChannel;
  liveSyncNoticeTimer=setTimeout(()=>{
    liveSyncNoticeTimer=undefined;
    if(channel!==realtimeChannel||!liveSyncPaused||document.hidden||!navigator.onLine||!cloudReady)return;
    if($('#sync-status').hidden&&!unresolvedConflicts.length&&!pendingSyncNotice)renderSyncStatus(liveSyncNotice);
  },syncNoticeDelay);
}
function subscribeToHouseholdChanges(){
  if(!authClient||!currentHouseholdId||!cloudReady)return;
  stopRealtimeChannel();
  const channel=authClient.channel(`household-sync:${currentHouseholdId}`);
  ['households','dishes','weekly_plans','planned_meals','shopping_items','shopping_item_checks'].forEach(table=>{
    channel.on('postgres_changes',{event:'*',schema:'public',table},()=>scheduleCloudSync({notify:true}));
  });
  realtimeChannel=channel;
  globalThis.ShoppingTrip?.subscribe(channel);
  channel.subscribe(status=>{
    if(channel!==realtimeChannel)return;
    if(status==='SUBSCRIBED'){
      globalThis.ShoppingTrip?.schedule();
      setLiveSyncPaused(false);
      scheduleCloudSync({notify:true});
    }
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')setLiveSyncPaused(true);
  });
}
function chooseFirstSync(){
  const dialog=$('#first-sync-dialog');
  return new Promise(resolve=>{
    const finish=choice=>{
      dialog.removeEventListener('click',onClick);
      dialog.removeEventListener('cancel',onCancel);
      dialog.removeEventListener('close',onClose);
      resolve(choice);
    };
    const onClick=event=>{
      const button=event.target.closest('button[value]');
      if(!button)return;
      event.preventDefault();
      finish(['cloud','local'].includes(button.value)?button.value:'later');
    };
    const onCancel=event=>{event.preventDefault();finish('later')};
    const onClose=()=>finish('later');
    dialog.addEventListener('click',onClick);
    dialog.addEventListener('cancel',onCancel);
    dialog.addEventListener('close',onClose);
    dialog.showModal();
  });
}
function closeFirstSync(){const dialog=$('#first-sync-dialog');if(dialog.open)dialog.close()}
async function adoptHouseholdState(local,base,original){
  if(!offlineStoreReady||!stateWriter)throw new Error('Der Abgleich benötigt den lokalen Offline-Speicher.');
  const writer=stateWriter,key=appStateKey(),baseKey=cloudBaseStorageKey(),backupKey=cloudBackupKey();
  const suffix=`${currentUserId}:${currentHouseholdId}`;
  const scope=authScope,household=currentHouseholdId;
  const snapshot=structuredClone(local);
  delete snapshot.recoveredLocalState;
  // Serialize adoption with edits, including edits made while IndexedDB commits.
  // Never advance the base independently of the state shown on this device.
  const commit=offlineStoreWriteQueue.then(async()=>{
    if(scope!==authScope||household!==currentHouseholdId||!sameValue(state,original))throw new Error('Lokale Daten haben sich geändert.');
    await writer.write([
      {type:'put',store:'records',key,value:snapshot},
      {type:'put',store:'records',key:baseKey,value:structuredClone(base)},
      {type:'put',store:'records',key:backupKey,value:snapshot},
      {type:'remove',store:'records',key:`sync-pending:${suffix}`}
    ],[{store:'records',key:`sync-request:${suffix}`,exists:false}]);
    if(scope!==authScope||household!==currentHouseholdId)return;
    if(!sameValue(state,original)){
      await writer.write([
        {type:'put',store:'records',key,value:structuredClone(state)},
        {type:'put',store:'records',key:backupKey,value:structuredClone(state)},
        {type:'remove',store:'records',key:baseKey}
      ]);
      throw new Error('Lokale Daten haben sich geändert.');
    }
    state=structuredClone(snapshot);hasLocalState=true;recoveredLocalState=false;
  });
  offlineStoreWriteQueue=commit.catch(()=>{});
  await commit;
}
async function connectToCloud(){
  if(cloudReady||loadingCloudState||!currentUserId||!authClient)return;
  const scope=authScope,userId=currentUserId;
  if(cloudConnectPromise){
    if(cloudConnectPromise.scope===scope)return cloudConnectPromise;
    await cloudConnectPromise;
    if(scope===authScope)return connectToCloud();
    return;
  }
  const checkScope=()=>{if(scope!==authScope)throw new Error('Das Konto wurde während der Synchronisierung gewechselt.')};
  cloudConnectPromise=(async()=>{
    try{
      const householdId=await getCurrentHousehold();
      checkScope();
      const householdChanged=Boolean(cookingHouseholdScopeId&&cookingHouseholdScopeId!==householdId);
      currentHouseholdId=householdId;
      await loadOfflineQueues(userId,householdId);
      checkScope();
      const previousBase=householdChanged||!hasLocalState||recoveredLocalState?null:await readCloudBase();
      checkScope();
      let firstSyncChoice='';
      if(previousBase){
        // The coordinator reads the current IndexedDB pair under the sync lock.
        // Opening a tab must never save its potentially older in-memory copy.
        cloudBaseState=previousBase;
      }else{
        const original=structuredClone(state);
        let cloud=await readStateFromCloud(householdId);
        checkScope();
        if(!householdChanged&&hasCloudChanges(emptyState(),original)){
          firstSyncChoice=await chooseFirstSync();
          checkScope();
          if(firstSyncChoice==='later'){
            updateSyncStatus('Erster Abgleich ausstehend – deine Änderungen bleiben auf diesem Gerät.');
            return;
          }
          const refreshed=await readStateFromCloud(householdId);
          checkScope();
          if(firstSyncChoice==='local'&&hasCloudChanges(cloud.state,refreshed.state)){
            updateSyncStatus('Der Haushaltsstand hat sich während der Auswahl geändert. Bitte starte den ersten Abgleich erneut.',{immediate:true});
            return;
          }
          cloud=refreshed;
        }
        const local=firstSyncChoice==='local'?original:{...cloud.state,noteHidden:original.noteHidden};
        await adoptHouseholdState(local,cloud.state,original);
        checkScope();
        cloudBaseState=cloud.state;
      }
      rememberCookingHouseholdScope(householdId,userId);
      await removeOrphanedCookingProgress();
      checkScope();
      cloudReady=true;offlineMode=false;
      updateConflictCloudAction();
      if(firstSyncChoice==='cloud')await reconcileCatalogImports(state);
      checkScope();
      updateSyncStatus(unresolvedConflicts.length?'Änderungen wurden synchronisiert. Bitte prüfe noch die markierten Konflikte.':'');
      if(previousBase||hasCloudChanges(cloudBaseState,state))scheduleCloudSync();
      if(appInitialized){$('#bottom-note').classList.toggle('hidden',state.noteHidden);updateCounts();refreshVisibleView()}
      subscribeToHouseholdChanges();
    }catch(error){
      if(scope!==authScope)return;
      cloudReady=false;offlineMode=true;
      updateConflictCloudAction();
      console.warn('Cloud-Synchronisierung vorübergehend nicht verfügbar:',error);
      if(error.code==='STALE_VIEW')updateSyncStatus(error.message,{storageError:true});
      else updateSyncStatus('Keine Verbindung – die gespeicherte Einkaufsliste bleibt verfügbar.');
    }finally{closeFirstSync()}
  })().finally(()=>{cloudConnectPromise=undefined});
  cloudConnectPromise.scope=scope;
  return cloudConnectPromise;
}
function startOfflineApp({reauthRequired=false}={}){
  if(!currentUserId||currentUserId!==rememberedOfflineUser())return false;
  currentHouseholdId='';cookingHouseholdScopeId=loadCookingHouseholdScope(currentUserId);cloudReady=false;offlineMode=true;
  if(!appInitialized)renderCachedApp();
  else{$('#startup-gate').hidden=true;$('#auth-gate').hidden=true;$('.app-shell').hidden=false}
  if(!navigator.onLine)updateSyncStatus('Offline – zuletzt gespeicherte Einkaufsliste verfügbar.');
  else if(reauthRequired)updateSyncStatus('Zum Synchronisieren ist eine erneute Anmeldung nötig.',{reauthRequired:true});
  else updateSyncStatus('Anmeldestatus wird noch geprüft – Änderungen bleiben lokal gespeichert.');
  return true;
}
async function resumeCloudSession(){
  if(!currentUserId)return;
  try{
    if(!authClient)await ensureAuthentication();
    if(!authClient)return;
    const scope=authScope,{data,error}=await authClient.auth.getSession();
    if(scope!==authScope)return;
    if(data?.session)await handleAuthStateChange('SIGNED_IN',data.session);
    else if(error)updateSyncStatus('Anmeldestatus konnte nicht geprüft werden – Änderungen bleiben lokal gespeichert.');
    else updateSyncStatus('Zum Synchronisieren ist eine erneute Anmeldung nötig.',{reauthRequired:true});
  }catch(error){updateSyncStatus('Keine Verbindung – Änderungen bleiben lokal gespeichert.')}
}
async function revealApp({showHome=false}={}){
  if(!appInitialized)renderCachedApp({showHome});
  offlineMode=false;
  if(navigator.onLine)updateSyncStatus('');
  await connectToCloud();
}
async function loadHouseholdMembers(){
  if(!authClient||!navigator.onLine)throw new Error('Haushaltsinformationen sind offline nicht verfügbar.');
  const list=$('#household-members'),scope=authScope,householdId=currentHouseholdId;
  list.innerHTML='<p class="household-loading">Wird geladen …</p>';
  const {data,error}=await authClient.rpc('list_my_household_members');
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  if(error)throw error;
  list.replaceChildren();
  (data||[]).forEach(member=>{
    const row=document.createElement('div');row.className='household-member-row';
    const email=document.createElement('span');email.textContent=member.email||'Mitglied';
    const role=document.createElement('small');role.textContent=member.role==='owner'?'Verwaltung':'Mitglied';
    row.append(email,role);list.append(row);
  });
  if(!data?.length)list.innerHTML='<p class="household-loading">Noch keine Mitglieder gefunden.</p>';
}
const householdNameForm=$('#household-name-form'),householdNameInput=$('#household-display-name');
const householdNameStatus=$('#household-name-status');
async function loadHouseholdDisplayName(){
  if(!authClient||!navigator.onLine)return;
  const {data,error}=await authClient.auth.getSession();
  const user=data?.session?.user;
  if(error||!user||user.id!==currentUserId||!$('#household-dialog').open)return;
  const name=user.user_metadata?.display_name;
  householdNameInput.value=typeof name==='string'?name.trim().slice(0,60):'';
  householdNameForm.hidden=false;
}
householdNameForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=householdNameForm.querySelector('button'),scope=authScope;
  const name=householdNameInput.value.trim();
  householdNameStatus.textContent='';
  button.disabled=true;householdNameInput.readOnly=true;
  try{
    if(!authClient||!navigator.onLine)throw new Error('offline');
    const {error}=await authClient.auth.updateUser({data:{display_name:name||null}});
    if(error)throw error;
    if(scope!==authScope)return;
    householdNameInput.value=name;
    if(typeof updateAccountIdentity==='function')updateAccountIdentity({id:currentUserId,user_metadata:{display_name:name}});
    householdNameStatus.textContent='Gespeichert.';
  }catch(error){
    if(scope===authScope)householdNameStatus.textContent='Name konnte nicht gespeichert werden.';
  }finally{
    button.disabled=false;householdNameInput.readOnly=false;
  }
});
$('#household-open').addEventListener('click',async()=>{
  closeProfileActionsMenu({restoreFocus:true});if(compactNavigationQuery.matches)closeMobileMenu();
  householdError('');$('#household-code-result').hidden=true;$('#household-code').textContent='';
  householdNameForm.hidden=true;householdNameStatus.textContent='';
  $('#household-dialog').showModal();
  void loadHouseholdDisplayName().catch(error=>console.error(error));
  try{await loadHouseholdMembers()}catch(error){if(navigator.onLine)console.error(error);householdError(navigator.onLine?'Mitglieder konnten gerade nicht geladen werden.':'Mitglieder und Einladungen sind offline nicht verfügbar. Die Haushaltsportionen kannst du weiter bearbeiten.')}
});
$('#household-close').addEventListener('click',()=>$('#household-dialog').close());
$('#create-household-code').addEventListener('click',async event=>{
  const button=event.currentTarget,scope=authScope,householdId=currentHouseholdId;button.disabled=true;householdError('');
  try{
    if(!authClient||!navigator.onLine)throw new Error('Haushaltsaktionen benötigen eine Internetverbindung.');
    const {data,error}=await authClient.rpc('create_household_join_code');
    if(scope!==authScope||householdId!==currentHouseholdId)return;
    if(error)throw error;
    $('#household-code').textContent=data;$('#household-code-result').hidden=false;
  }catch(error){console.error(error);householdError('Der Beitrittscode konnte nicht erstellt werden. Bitte später erneut versuchen.')}
  finally{button.disabled=false}
});
$('#household-join-code').addEventListener('input',event=>{event.currentTarget.value=event.currentTarget.value.toUpperCase().replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g,'')});
$('#household-join-form').addEventListener('submit',async event=>{
  event.preventDefault();const button=event.currentTarget.querySelector('button[type="submit"]');
  const code=$('#household-join-code').value.trim(),scope=authScope;
  button.disabled=true;householdError('');loadingCloudState=true;
  try{
    if(!authClient||!navigator.onLine)throw new Error('Haushaltsaktionen benötigen eine Internetverbindung.');
    const {data,error}=await authClient.rpc('join_household_with_code',{join_code:code});
    if(scope!==authScope)return;
    if(error)throw error;
    if(!data)throw new Error('Household was not returned');
    stopRealtimeChannel();cloudReady=false;
    clearTimeout(cloudSyncTimer);cloudSyncRequested=false;
    if(cloudSyncPromise)await cloudSyncPromise;
    const original=structuredClone(state);
    const cloud=await readStateFromCloud(data);
    if(scope!==authScope)return;
    globalThis.ShoppingTrip?.reset();
    currentHouseholdId=data;selectedRecipeDishId='';cookingProgress=null;cookingStage='list';
    await adoptHouseholdState(cloud.state,cloud.state,original);
    if(scope!==authScope)return;
    cloudBaseState=cloud.state;
    rememberCookingHouseholdScope(data);
    await loadOfflineQueues(currentUserId,data);
    if(scope!==authScope)return;
    cloudReady=true;loadingCloudState=false;weekOffset=0;
    $('#household-dialog').close();renderCalendar();refreshVisibleView();
    subscribeToHouseholdChanges();
    showToast('Du bist dem Haushalt beigetreten.');
  }catch(error){
    if(scope!==authScope)return;
    if(!cloudReady)offlineMode=true;
    console.error(error);
    householdError(/Invalid or expired join code/i.test(error.message)?'Der Code ist ungültig, abgelaufen oder wurde bereits verwendet.':'Beitritt fehlgeschlagen. Bitte prüfe den Code und versuche es erneut.');
  }finally{loadingCloudState=false;button.disabled=false}
});
function showLogin({message='',allowOfflineReturn=false}={}){
  $('#startup-gate').hidden=true;
  $('.app-shell').hidden=true;
  $('#auth-gate').hidden=false;
  $('#auth-context').textContent=message;
  $('#auth-context').hidden=!message;
  $('#auth-offline-return').hidden=!allowOfflineReturn;
  updateSyncStatus('');
}
function openSignInForSync(){
  if(!currentUserId)return;
  save({sync:false});
  signInPromptActive=true;offlineMode=false;cloudReady=false;currentHouseholdId='';
  stopRealtimeChannel();appInitialized=false;
  showLogin({message:'Deine gespeicherte Liste bleibt auf diesem Gerät. Melde dich erneut an, um wieder zu synchronisieren.',allowOfflineReturn:true});
  showAuthError('');
}
$('#sync-status-login').addEventListener('click',openSignInForSync);
$('#auth-offline-return').addEventListener('click',()=>{
  signInPromptActive=false;
  if(!appInitialized)renderCachedApp();
  offlineMode=true;
  updateSyncStatus(navigator.onLine?'Zum Synchronisieren ist eine erneute Anmeldung nötig. Änderungen bleiben lokal gespeichert.':'Offline – zuletzt gespeicherte Einkaufsliste verfügbar.',{reauthRequired:navigator.onLine});
});
$('#password-sign-in').addEventListener('submit',async event=>{
  event.preventDefault();
  const button=$('#password-sign-in-button');
  const email=$('#auth-email').value.trim();
  const password=$('#auth-password').value;
  interactiveLoginPending=true;
  button.disabled=true;showAuthError('');
  try{
    if(!authClient)await ensureAuthentication();
    if(!authClient)throw new Error('Anmeldung ist nicht verfügbar.');
    const {error}=await authClient.auth.signInWithPassword({
      email,
      password
    });
    if(error){interactiveLoginPending=false;showAuthError('E-Mail-Adresse oder Passwort sind nicht korrekt.');button.disabled=false}
  }catch(error){interactiveLoginPending=false;showAuthError('Anmeldung fehlgeschlagen. Bitte prüfe deine Internetverbindung.');button.disabled=false}
});
function finishSignOut(){
  globalThis.ShoppingTrip?.reset();
  authScope++;authUserLoad=null;
  stopRealtimeChannel();clearTimeout(cloudSyncTimer);cloudSyncRequested=false;
  currentUserId='';currentHouseholdId='';cookingHouseholdScopeId='';cloudReady=false;cloudBaseState=null;appInitialized=false;offlineMode=false;
  catalogEditPermission=false;$('#catalog-admin-nav').hidden=true;
  selectedRecipeDishId='';cookingProgress=null;cookingStage='list';unresolvedConflicts=[];pendingCatalogImports=[];
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  state=emptyState();hasLocalState=false;
  $('#auth-password').value='';$('#password-sign-in-button').disabled=false;
  showLogin();
}
window.addEventListener('storage',event=>{
  if(event.key===offlineSessionStorageKey&&!event.newValue&&currentUserId)finishSignOut();
});
$('#sign-out').addEventListener('click',async()=>{
  closeProfileActionsMenu();closeMobileMenu();
  try{
    if(!authClient)await ensureAuthentication();
    if(!authClient)throw new Error('Abmeldung ist nicht verfügbar.');
    explicitSignOutPending=true;
    const {error}=await authClient.auth.signOut({scope:'local'});
    if(error)throw error;
    try{localStorage.removeItem(offlineSessionStorageKey)}catch(error){}
    finishSignOut();
  }catch(error){showToast(`Abmelden fehlgeschlagen: ${error.message||'Bitte später erneut versuchen.'}`)}
  finally{explicitSignOutPending=false}
});
function loadSupabaseScript(){
  if(window.supabase?.createClient)return Promise.resolve(window.supabase);
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=supabaseScriptUrl;script.integrity=supabaseScriptIntegrity;script.crossOrigin='anonymous';script.async=true;
    script.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(new Error('Supabase-Client konnte nicht initialisiert werden.'));
    script.onerror=()=>reject(new Error('Supabase-Client konnte nicht geladen werden.'));
    document.head.append(script);
  });
}
async function handleAuthStateChange(event,session){
  if(session){
    if(typeof updateAccountIdentity==='function')updateAccountIdentity(session.user);
    const userId=session.user.id;
    if(currentUserId===userId&&cloudReady&&!signInPromptActive&&!interactiveLoginPending)return;
    const showHome=event==='SIGNED_IN'&&interactiveLoginPending;
    signInPromptActive=false;interactiveLoginPending=false;$('#auth-context').hidden=true;$('#auth-offline-return').hidden=true;
    $('#auth-password').value='';$('#password-sign-in-button').disabled=false;
    if(currentUserId!==userId){
      globalThis.ShoppingTrip?.reset();
      const scope=++authScope;
      stopRealtimeChannel();clearTimeout(cloudSyncTimer);cloudSyncRequested=false;
      cloudReady=false;currentHouseholdId='';cloudBaseState=null;appInitialized=false;
      selectedRecipeDishId='';cookingProgress=null;cookingStage='list';catalogEditPermission=false;
      unresolvedConflicts=[];pendingCatalogImports=[];currentUserId=userId;
      cookingHouseholdScopeId=loadCookingHouseholdScope(userId);
      $('.app-shell').hidden=true;$('#auth-gate').hidden=true;$('#startup-gate').hidden=false;
      document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
      authUserLoad=(async()=>{
        const saved=await readUserState(userId);
        if(scope!==authScope)return;
        state=saved||emptyState();hasLocalState=Boolean(saved);
        await loadOfflineQueues(userId);
      })();
    }
    const scope=authScope,loading=authUserLoad;
    if(loading){
      await loading;
      if(scope!==authScope)return;
      if(authUserLoad===loading)authUserLoad=null;
    }
    safeLocalStorageSet(offlineSessionStorageKey,userId);
    void refreshCatalogEditPermission();
    await revealApp({showHome});
    return;
  }
  if(explicitSignOutPending)return;
  globalThis.ShoppingTrip?.reset();
  authScope++;authUserLoad=null;closeFirstSync();
  stopRealtimeChannel();cloudReady=false;cloudBaseState=null;interactiveLoginPending=false;
  if(signInPromptActive){showLogin({message:'Melde dich an, um wieder zu synchronisieren. Deine gespeicherte Liste bleibt erhalten.',allowOfflineReturn:true});return}
  if(startOfflineApp({reauthRequired:true}))return;
  finishSignOut();
}
async function initializeAuthentication(){
  if(!supabaseConfig?.url||!supabaseConfig?.publishableKey)throw new Error('Supabase-Konfiguration fehlt.');
  const sdk=await loadSupabaseScript();
  authClient=sdk.createClient(supabaseConfig.url,supabaseConfig.publishableKey);
  authClient.auth.onAuthStateChange((event,session)=>{
    if(event==='INITIAL_SESSION')performance.mark('wt-auth');
    setTimeout(()=>{void handleAuthStateChange(event,session).catch(cloudError)},0);
  });
  return authClient;
}
function ensureAuthentication(){
  if(!authClientReadyPromise){
    authClientReadyPromise=initializeAuthentication().catch(error=>{
      authClientReadyPromise=null;
      console.warn('Supabase ist gerade nicht erreichbar:',error);
      if(appInitialized){
        if(navigator.onLine&&!unresolvedConflicts.length&&!$('#sync-status').classList.contains('is-storage-error')){
          updateSyncStatus('Cloud-Synchronisierung nicht verfügbar – Änderungen bleiben lokal gespeichert.');
        }
      }
      else{showLogin();showAuthError('Anmeldung nicht verfügbar. Bitte verbinde dich mit dem Internet und versuche es erneut.')}
      return null;
    });
  }
  return authClientReadyPromise;
}
async function bootApplication(){
  globalThis.performance?.mark?.('wt-boot');
  await initializeOfflineData();
  const rememberedUser=rememberedOfflineUser();
  if(rememberedUser){
    const saved=await readUserState(rememberedUser);
    globalThis.performance?.mark?.('wt-local');
    if(rememberedUser===rememberedOfflineUser()){
      currentUserId=rememberedUser;state=saved||emptyState();hasLocalState=Boolean(saved);
      startOfflineApp();
      await loadOfflineQueues(rememberedUser);
      void refreshCatalogEditPermission();
    }else showLogin();
  }
  // Without a remembered offline user, keep the startup screen until the SDK
  // reports the initial session. A valid session must never flash the login form.
  void ensureAuthentication();
}
void bootApplication();
window.addEventListener('online',()=>{
  if(pendingSyncNotice?.online===false)cancelSyncNotice();
  if($('#sync-status').classList.contains('is-offline-notice'))renderSyncStatus('');
  updateConflictCloudAction();void refreshCatalogEditPermission();if(cloudReady)scheduleCloudSync({notify:true});else if(offlineMode)resumeCloudSession();else if(!authClient)void ensureAuthentication()});
window.addEventListener('offline',()=>{updateConflictCloudAction();if(appInitialized)updateSyncStatus('Offline – Änderungen bleiben lokal gespeichert.')});
window.addEventListener('pageshow',()=>{if(!appInitialized)return;if(cloudReady)scheduleCloudSync({notify:true});else if(offlineMode&&navigator.onLine)resumeCloudSession()});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    clearTimeout(syncNoticeTimer);
    syncNoticeTimer=undefined;
  }else scheduleSyncNotice();
  if(liveSyncPaused)setLiveSyncPaused(true);
  if(document.visibilityState!=='visible'||!appInitialized)return;
  if(cloudReady)scheduleCloudSync({notify:true});else if(offlineMode&&navigator.onLine)resumeCloudSession()});
function trialDishFields(dish){
  return {
    ...(typeof dish.isTrial==='boolean'?{isTrial:dish.isTrial}:{}),
    ...(typeof dish.trialSource==='string'?{trialSource:dish.trialSource}:{})
  };
}
function collectionDishes(dishes=state.dishes){return dishes.filter(dish=>!dish.isTrial)}
function emptyState(){return{cookingEntries:{},planningSettings:{},quantityOverrides:{},dishes:[],plans:{},pinnedMeals:{},restDays:{},pantryIngredients:{},noteHidden:false,shoppingChecks:{},hiddenShoppingItems:{},manualShoppingItems:{},shoppingQuantities:{}}}
function normalizeState(s){
  if(!s||!Array.isArray(s.dishes)||!s.plans)return emptyState();
  const normalized=window.WochentischIngredients.normalizeStateIngredients(s);
  return{
    ...normalized,
    dishes:normalized.dishes.map(dish=>{
      const recipe=window.WochentischRecipes.normalizeRecipe(dish.recipe);
      const {isTrial,trialSource,...fields}=dish;
      return{...fields,...trialDishFields(dish),type:dish.type==='baking'?'baking':'meal',ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(recipe,dish.ingredients)),recipe,
        catalogSourceId:typeof dish.catalogSourceId==='string'?dish.catalogSourceId:null,
        catalogSourceVersion:Number.isInteger(dish.catalogSourceVersion)?dish.catalogSourceVersion:null,
        nutrition:cleanNutrition(dish.nutrition)};
    }),
    plans:normalized.plans||{},pinnedMeals:normalized.pinnedMeals||{},restDays:normalized.restDays||{},
    cookingEntries:window.WochentischCookingPlan.normalizeEntries(normalized),planningSettings:window.WochentischCookingPlan.settings(normalized.planningSettings),quantityOverrides:normalizeQuantityOverrides(normalized.quantityOverrides),
    noteHidden:Boolean(normalized.noteHidden)
  };
}
async function initializeOfflineData(){
  if(!window.WochentischStore)return;
  try{
    await window.WochentischStore.openDatabase();
    offlineStoreReady=true;
  }catch(error){
    offlineStoreReady=false;
    console.warn('IndexedDB konnte nicht initialisiert werden; lokale Sicherung wird verwendet:',error);
    updateSyncStatus('Der sichere Offline-Speicher konnte nicht geöffnet werden. Änderungen werden vorübergehend auf diesem Gerät gesichert.',{storageError:true});
  }
}
function save({sync=true}={}){
  state=normalizeState(state);
  if(syncCoordinatorKey!==`${currentUserId}:${currentHouseholdId}`){syncCoordinator=null;syncWriteBarrier=null;syncCoordinatorKey=''}
  if(currentUserId){
    hasLocalState=true;
    if(offlineStoreReady){
      const writer=stateWriter??=window.WochentischSyncWriteBarrier.createWriter(window.WochentischStore,appStateKey(),undefined);
      if(syncWriteBarrier)offlineStoreWriteQueue=syncWriteBarrier.save(state);
      else{
        const operation={type:'put',store:'records',key:appStateKey(),value:structuredClone(state)};
        if(recoveredLocalState)operation.value.recoveredLocalState=true;
        offlineStoreWriteQueue=offlineStoreWriteQueue.catch(()=>{}).then(()=>writer.write([operation]));
      }
      offlineStoreWriteQueue.catch(error=>{
        console.warn('Lokale Speicherung fehlgeschlagen:',error);
        updateSyncStatus(error.code==='STALE_VIEW'?error.message:'Lokaler Speicher ist gerade nicht verfügbar.',{storageError:true});
      });
    }
    else safeLocalStorageSet(appStateKey(),JSON.stringify(state));
  }
  updateCounts();if(sync)scheduleCloudSync();
}
function updateCounts(){const count=collectionDishes().length;$('#dish-count').textContent=count;$('#dish-heading-count').textContent=count}
function mondayFor(date=new Date()){const d=new Date(date);d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d}
function rangeStart(){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+weekOffset*7);return d}
function rangeDates(start=rangeStart()){return Array.from({length:7},(_,index)=>{const date=new Date(start);date.setDate(start.getDate()+index);return date})}
function keyFor(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function dayIndex(date){return (date.getDay()+6)%7}
function planForDate(date){const weekKey=keyFor(mondayFor(date));return state.plans?.[weekKey]?.[dayIndex(date)]||[]}
function ensurePlanWeek(weekKey){state.plans??={};state.plans[weekKey]??=Array.from({length:7},()=>[]);return state.plans[weekKey]}
function ensurePlanForDate(date){const weekKey=keyFor(mondayFor(date)),index=dayIndex(date),week=ensurePlanWeek(weekKey);week[index]??=[];return week[index]}
function pinnedMealsForDate(date){const weekKey=keyFor(mondayFor(date)),index=dayIndex(date),pins=state.pinnedMeals?.[weekKey]?.[index]||[],plan=planForDate(date);return plan.map((_,position)=>Boolean(pins[position]))}
function ensurePinnedMealsForDate(date){const weekKey=keyFor(mondayFor(date)),index=dayIndex(date),plan=ensurePlanForDate(date);state.pinnedMeals??={};state.pinnedMeals[weekKey]??=Array.from({length:7},()=>[]);state.pinnedMeals[weekKey][index]??=[];const pins=state.pinnedMeals[weekKey][index];while(pins.length<plan.length)pins.push(false);if(pins.length>plan.length)pins.splice(plan.length);return pins}
function restDaysForWeek(weekKey){state.restDays??={};const days=cleanRestDays(state.restDays[weekKey]);if(Object.prototype.hasOwnProperty.call(state.restDays,weekKey))state.restDays[weekKey]=days;return days}
function isRestDay(date){return restDaysForWeek(keyFor(mondayFor(date))).includes(dayIndex(date))}
function setRestDay(date,isRest){const weekKey=keyFor(mondayFor(date)),index=dayIndex(date),days=new Set(restDaysForWeek(weekKey));ensurePlanWeek(weekKey);if(isRest)days.add(index);else days.delete(index);if(days.size)state.restDays[weekKey]=[...days].sort((a,b)=>a-b);else delete state.restDays[weekKey]}
function replaceDayPlan(date,{meals,pins,isRest}){const weekKey=keyFor(mondayFor(date)),index=dayIndex(date),plan=ensurePlanWeek(weekKey);plan[index]=meals.slice();state.pinnedMeals??={};state.pinnedMeals[weekKey]??=Array.from({length:7},()=>[]);state.pinnedMeals[weekKey][index]=pins.slice(0,meals.length);while(state.pinnedMeals[weekKey][index].length<meals.length)state.pinnedMeals[weekKey][index].push(false);setRestDay(date,isRest)}
// Build one index per range. Normalizing the entire history for each meal
// made both the calendar and the shopping badge slower as the plan grew.
function planDaysInRange(start,entries={}){
  const byDate=new Map();
  for(const entry of Object.values(entries)){
    if(!byDate.has(entry.date))byDate.set(entry.date,[]);
    byDate.get(entry.date)[entry.position]=entry;
  }
  return rangeDates(start).map(date=>({
    date,weekKey:keyFor(mondayFor(date)),day:planForDate(date),isRest:isRestDay(date),
    entries:byDate.get(keyFor(date))||[]
  }));
}
function calendarStateForRange(value){
  const dishesById=new Map((value.dishes||[]).map(dish=>[dish.id,dish]));
  const entries=Object.values(value.cookingEntries||{});
  return rangeDates().map(date=>{
    const dateKey=keyFor(date);
    const week=keyFor(mondayFor(date)),day=dayIndex(date),mealIds=value.plans?.[week]?.[day]||[],pins=value.pinnedMeals?.[week]?.[day]||[];
    return{
      date:keyFor(date),
      isRest:(value.restDays?.[week]||[]).includes(day),
      cookingEntries:typeof window!=='undefined'?structuredClone(entries.filter(entry=>entry.date===dateKey||entry.restDates?.includes(dateKey))):[],
      meals:mealIds.map((id,index)=>{
        const dish=dishesById.get(id);
        return{id,pinned:Boolean(pins[index]),dish:dish?{
          name:dish.name,ingredient:dish.ingredient||'Lieblingsgericht',time:dish.time||25,
          emoji:dish.emoji||emojiMap[dish.ingredient]||'🍽️',nutrition:nutritionText(dish.nutrition),
          catalogSourceId:dish.catalogSourceId||null,type:dish.type,isTrial:Boolean(dish.isTrial),recipe:structuredClone(dish.recipe||null)
        }:null};
      })
    };
  });
}
function dishesStateForView(value){return cloudComparable(value).dishes}
function shoppingStateForView(value){return cloudComparable(value)}
function refreshVisibleView(){
  const view=savedView();
  if(view==='week'&&!sameValue(renderedCalendarSnapshot,calendarStateForRange(state)))renderCalendar();
  else if(view==='dishes'&&!sameValue(renderedDishesSnapshot,dishesStateForView(state)))renderDishes();
  else if(view==='shopping'&&!sameValue(renderedShoppingSnapshot,shoppingStateForView(state)))renderShoppingList();
  else if(view==='cooking')renderCooking();
}
function snapshotPlanDays(dates){return{days:dates.map(date=>({date:new Date(date),meals:planForDate(date).slice(),pins:pinnedMealsForDate(date),isRest:isRestDay(date)}))}}
function samePlanDay(a,b){return sameValue({meals:a.meals,pins:a.pins,isRest:a.isRest},{meals:b.meals,pins:b.pins,isRest:b.isRest})}
function restorePlanDays(snapshot,expected,firstIndex=0,lastIndex=snapshot.days.length-1){const affected=snapshot.days.slice(firstIndex,lastIndex+1);if(expected&&affected.some((day,offset)=>{const index=firstIndex+offset,current={date:day.date,meals:planForDate(day.date).slice(),pins:pinnedMealsForDate(day.date),isRest:isRestDay(day.date)};return !samePlanDay(current,expected.days[index])}))return{restored:0,skipped:affected.length};affected.forEach(day=>replaceDayPlan(day.date,day));return{restored:affected.length,skipped:0}}
function capturePlanDays(dates){return{days:dates.map(date=>({date:new Date(date),meals:planForDate(date).slice(),pins:pinnedMealsForDate(date),isRest:isRestDay(date)}))}}
function undoRestInsertion(before,after,firstIndex=0,lastIndex=before.days.length-1){const result=restorePlanDays(before,after,firstIndex,lastIndex);if(result.skipped){showToast(`Rückgängig nicht möglich: ${result.skipped===1?'Ein betroffener Tag hat':'Betroffene Tage haben'} sich seitdem geändert. Deine Änderungen blieben erhalten.`);return}save();renderCalendar();showToast('Plan wiederhergestellt.')}
function markRestDay(dayOffset){
  if(typeof window!=='undefined'&&window.WochentischCookingPlan){const date=rangeDates()[Number(dayOffset)];if(date)commitCookingChange(()=>window.WochentischCookingPlan.manualRest(state,keyFor(date)),'Restetag eingefügt. Bestehende Kochblöcke wurden verschoben.');return}
  const dates=rangeDates(),index=Number(dayOffset);
  if(!Number.isInteger(index)||index<0||index>=dates.length)return;
  const snapshot=snapshotPlanDays(dates),selected=snapshot.days[index];
  if(selected.isRest)return;
  if(selected.meals.length){
    for(let day=dates.length-1;day>index;day--)replaceDayPlan(dates[day],snapshot.days[day-1]);
    replaceDayPlan(dates[index],{meals:[],pins:[],isRest:true});
  }else setRestDay(dates[index],true);
  save();renderCalendar();const after=capturePlanDays(dates);
  if(!selected.meals.length){showToast('Als Reste markiert.',{actionLabel:'Rückgängig',duration:6500,onAction:()=>undoRestInsertion(snapshot,after,index,index)});return}
  const last=snapshot.days[snapshot.days.length-1],dropped=[...last.meals.map(id=>state.dishes.find(dish=>dish.id===id)?.name).filter(Boolean),...(last.isRest?['Reste']:[])];
  const droppedMessage=dropped.length?`${dropped.join(', ')} ${dropped.length===1&&dropped[0]!=='Reste'?'fällt':'fallen'} am letzten Tag aus dem Plan.`:'Am letzten Tag fällt kein Eintrag aus dem Plan.';
  showToast(`Plan um einen Tag verschoben. ${droppedMessage}`,{actionLabel:'Rückgängig',duration:6500,onAction:()=>undoRestInsertion(snapshot,after,index)});
}
function ingredientKey(value){return window.WochentischIngredients.key(value)}
function ingredientMatches(a,b){return window.WochentischIngredients.pantryMatches(a,b)}
function availablePantryIngredients(){const values=new Map();[...(window.COMMON_INGREDIENTS||[]),...state.dishes.flatMap(dish=>dish.ingredients||[])].forEach(raw=>{const name=normalizeIngredient(raw),key=ingredientKey(name);if(name&&key&&!values.has(key))values.set(key,name)});return [...values.values()].sort((a,b)=>a.localeCompare(b,'de-DE'))}
function mainIngredientKey(value){return String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('de-DE')}
function availableMainIngredients(){const values=new Map();['Vegetarisch','Hühnchen','Suppe','Vegan','Fisch','Rind','Schwein','Pasta',...state.dishes.map(dish=>String(dish.ingredient||''))].map(name=>String(name||'').trim()).filter(Boolean).forEach(name=>{const key=mainIngredientKey(name);if(!values.has(key))values.set(key,name)});return [...values.values()].sort((a,b)=>a.localeCompare(b,'de-DE'))}
function renderDishIngredientChips(){const chips=$('#dish-ingredient-chips');chips.replaceChildren();if(!dishIngredientDraft.length){const empty=document.createElement('p');empty.className='pantry-empty-selection';empty.textContent='Noch keine Zutaten ausgewählt.';chips.append(empty)}dishIngredientDraft.forEach(name=>{const chip=document.createElement('span');chip.className='pantry-chip';const icon=document.createElement('span');icon.className='pantry-ingredient-icon';icon.setAttribute('aria-hidden','true');icon.textContent=ingredientIcon(name);const label=document.createElement('span');label.textContent=name;const remove=document.createElement('button');remove.type='button';remove.className='pantry-chip-remove';remove.setAttribute('aria-label',`${name} entfernen`);remove.textContent='×';remove.addEventListener('click',()=>{dishIngredientDraft=dishIngredientDraft.filter(item=>ingredientKey(item)!==ingredientKey(name));$('#dish-ingredients').value=dishIngredientDraft.join(', ');renderDishIngredientChips();renderDishIngredientSuggestions()});chip.append(icon,label,remove);chips.append(chip)});$('#dish-ingredients').value=dishIngredientDraft.join(', ')}
function addDishIngredient(value){const name=normalizeIngredient(value);if(!name)return;if(!dishIngredientDraft.some(item=>ingredientKey(item)===ingredientKey(name)))dishIngredientDraft.push(name);$('#dish-ingredient-input').value='';renderDishIngredientChips();renderDishIngredientSuggestions();$('#dish-ingredient-input').focus({preventScroll:true})}
function renderDishIngredientSuggestions(){const input=$('#dish-ingredient-input'),list=$('#dish-ingredient-suggestions'),query=ingredientKey(input.value),selected=new Set(dishIngredientDraft.map(ingredientKey));const matches=query?availablePantryIngredients().filter(name=>ingredientKey(name).includes(query)&&!selected.has(ingredientKey(name))).slice(0,60):[];renderIngredientOptions(list,matches,name=>addDishIngredient(name));input.setAttribute('aria-expanded',String(matches.length>0))}
function renderMainIngredientSuggestions(){const input=$('#dish-ingredient'),list=$('#dish-main-ingredient-suggestions'),query=mainIngredientKey(input.value);const matches=query?availableMainIngredients().filter(name=>mainIngredientKey(name).includes(query)).slice(0,8):[];renderIngredientOptions(list,matches,name=>{input.value=name;list.hidden=true;input.setAttribute('aria-expanded','false')});input.setAttribute('aria-expanded',String(matches.length>0))}
function renderIngredientOptions(list,matches,onSelect){
  const input=document.querySelector(`[aria-controls="${list.id}"]`);
  const query=(input?.value||'').trim().toLocaleLowerCase('de-DE');
  list.replaceChildren();list.scrollTop=0;
  list.setAttribute('aria-label','Passende Vorschläge');
  input?.removeAttribute('aria-activedescendant');
  matches.forEach((name,index)=>{
    const option=document.createElement('button');
    option.type='button';option.className='pantry-suggestion';option.role='option';
    option.id=`${list.id}-${index}`;option.tabIndex=-1;option.setAttribute('aria-selected','false');
    const icon=document.createElement('span');icon.className='pantry-ingredient-icon';
    icon.setAttribute('aria-hidden','true');icon.textContent=ingredientIcon(name);
    const label=document.createElement('span');label.className='ingredient-suggestion-label';
    const offset=query?name.toLocaleLowerCase('de-DE').indexOf(query):-1;
    if(offset>=0){
      const highlight=document.createElement('mark');highlight.textContent=name.slice(offset,offset+query.length);
      label.append(name.slice(0,offset),highlight,name.slice(offset+query.length));
    }else label.textContent=name;
    option.append(icon,label);
    option.addEventListener('pointerdown',event=>event.preventDefault());
    option.addEventListener('click',()=>onSelect(name));list.append(option);
  });
  list.hidden=!matches.length;
}
// The input keeps keyboard focus; options are reached with the arrow keys.
function bindIngredientSuggestions(input,render){
  const list=document.getElementById(input.getAttribute('aria-controls'));
  const close=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')};
  input.addEventListener('focus',render);
  input.addEventListener('focusout',event=>{if(!list.contains(event.relatedTarget))close()});
  list.addEventListener('focusout',event=>{if(event.relatedTarget!==input&&!list.contains(event.relatedTarget))close()});
  input.addEventListener('keydown',event=>{
    if(event.isComposing||list.hidden)return;
    const options=[...list.children],current=options.findIndex(option=>option.id===input.getAttribute('aria-activedescendant'));
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close()}
    else if(['ArrowDown','ArrowUp'].includes(event.key)){
      event.preventDefault();event.stopImmediatePropagation();
      const index=event.key==='ArrowDown'?Math.min(current+1,options.length-1):(current<0?options.length-1:Math.max(0,current-1));
      options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));
      input.setAttribute('aria-activedescendant',options[index].id);options[index].scrollIntoView({block:'nearest'});
    }else if(event.key==='Enter'&&current>=0){event.preventDefault();event.stopImmediatePropagation();options[current].click()}
  },true);
}

function addManualShoppingItem(value){
  const {quantity}=window.WochentischRecipes.parseShoppingItem($('#shopping-item-input').value);
  submitManualShoppingItem({name:normalizeManualItem(value),quantity});
}
function submitManualShoppingItem({name,quantity},tripStart){
  if(!name)return;
  const weekKey=keyFor(mondayFor(tripStart||rangeStart())),dates=rangeDates(tripStart);
  const visibleWeekKeys=[...new Set(dates.map(date=>keyFor(mondayFor(date))))],itemKey=manualItemKey(name);
  const status=$('#shopping-add-status'),suggestions=$('#shopping-item-suggestions');
  state.manualShoppingItems??={};
  state.hiddenShoppingItems??={};
  const duplicate=visibleWeekKeys.some(week=>(state.manualShoppingItems[week]||[]).some(item=>manualItemKey(item)===itemKey));
  suggestions.hidden=true;
  shoppingInput.setAttribute('aria-expanded','false');
  if(duplicate){
    const relevantWeeks=visibleWeekKeys.filter(week=>(state.manualShoppingItems[week]||[]).some(item=>manualItemKey(item)===itemKey)||
      dates.some(date=>keyFor(mondayFor(date))===week&&planForDate(date).some(id=>
        (state.dishes.find(dish=>dish.id===id)?.ingredients||[]).some(item=>manualItemKey(item)===itemKey))));
    const checked=relevantWeeks.every(week=>shoppingItemChecked(week,itemKey));
    status.textContent=checked?'Dieser Artikel ist bereits abgehakt. Tippe ihn erneut an, um ihn wieder zu öffnen.':'Dieser Artikel steht bereits auf dem Einkaufszettel.';
    status.hidden=false;
    if(tripStart)return false;
    requestAnimationFrame(()=>{
      if(document.activeElement===shoppingInput)revealShoppingAddForm();
      else $('#shopping-add-form').scrollIntoView({block:'nearest',inline:'nearest'});
    });
    return;
  }
  status.hidden=true;
  state.manualShoppingItems[weekKey]??=[];
  state.manualShoppingItems[weekKey].push(name);
  if(quantity){
    state.shoppingQuantities??=Object.create(null);
    state.shoppingQuantities[itemKey]=quantity;
  }
  delete state.shoppingChecks[weekKey]?.[itemKey];
  delete state.shoppingChecks[weekKey]?.[`manual:${itemKey}`];
  save();
  shoppingInput.value='';
  suggestions.replaceChildren();
  renderShoppingList();
  if(tripStart)return true;
  shoppingInput.focus({preventScroll:true});
  requestAnimationFrame(revealShoppingAddForm);
}
function positionShoppingSuggestions(){
  const input=$('#shopping-item-input'),list=$('#shopping-item-suggestions');
  if(list.hidden)return;
  const viewport=window.visualViewport,top=viewport?.offsetTop||0,height=viewport?.height||window.innerHeight,rect=input.getBoundingClientRect();
  const below=Math.max(0,top+height-rect.bottom-14);
  const above=Math.max(0,rect.top-top-14);
  const openBelow=below>=144||below>=above;
  list.classList.toggle('opens-below',openBelow);
  list.style.setProperty('--shopping-suggestions-space',`${Math.floor(openBelow?below:above)}px`);
}
function revealShoppingAddForm(){
  positionShoppingSuggestions();
}
const shoppingInput=$('#shopping-item-input');
shoppingInput.addEventListener('focus',()=>{
  requestAnimationFrame(revealShoppingAddForm);
  setTimeout(revealShoppingAddForm,400);
});
$('#shopping-add-form button[type="submit"]').addEventListener('pointerdown',event=>{if(document.activeElement===shoppingInput)event.preventDefault()});
window.visualViewport?.addEventListener('resize',()=>requestAnimationFrame(revealShoppingAddForm));
window.visualViewport?.addEventListener('scroll',()=>requestAnimationFrame(revealShoppingAddForm));
window.addEventListener('scroll',positionShoppingSuggestions,true);
function renderShoppingItemSuggestions(){$('#shopping-add-status').hidden=true;const input=$('#shopping-item-input'),list=$('#shopping-item-suggestions'),query=manualItemKey(window.WochentischRecipes.parseShoppingItem(input.value).name),catalog=[...(window.COMMON_MAIN_INGREDIENTS||[]),...state.dishes.flatMap(dish=>dish.ingredients||[])],values=new Map();catalog.forEach(raw=>{const name=normalizeManualItem(raw),key=manualItemKey(name);if(name&&key&&!values.has(key))values.set(key,name)});const matches=query?[...values.values()].filter(name=>manualItemKey(name).includes(query)).sort((a,b)=>a.localeCompare(b,'de-DE')).slice(0,8):[];renderIngredientOptions(list,matches,addManualShoppingItem);list.scrollTop=0;positionShoppingSuggestions();input.setAttribute('aria-expanded',String(matches.length>0))}
function addPantryIngredient(value){const name=normalizeIngredient(value);if(!name)return;const key=ingredientKey(name);if(!pantryDraft.some(item=>ingredientKey(item)===key))pantryDraft.push(name);$('#pantry-input').value='';renderPantryEditor();$('#pantry-input').focus()}
function openPantryPlanner(){
  const dialog=$('#pantry-dialog');
  if(dialog.open)return;
  const key=keyFor(mondayFor(rangeStart()));
  pantryDraft=(state.pantryIngredients?.[key]||[]).slice();
  $('#pantry-input').value='';
  try{
    renderPantryEditor();
    const planMenu=$('#plan-menu');
    if(planMenu?.open){
      planMenu.open=false;
      planMenu.querySelector('summary').focus({preventScroll:true});
    }
    dialog.showModal();
  }catch(error){
    console.error('Wochenplan-Dialog konnte nicht geöffnet werden:',error);
    showToast('Der Wochenplan-Dialog konnte gerade nicht geöffnet werden. Bitte erneut versuchen.');
  }
}
function renderPantryEditor(){const selected=$('#pantry-selected'),input=$('#pantry-input'),list=$('#pantry-suggestions'),query=ingredientKey(input.value);selected.replaceChildren();$('#pantry-selected-count').textContent=pantryDraft.length;$('#pantry-empty-selection').hidden=pantryDraft.length>0;pantryDraft.forEach(name=>{const chip=document.createElement('span');chip.className='pantry-chip';const icon=document.createElement('span');icon.className='pantry-ingredient-icon';icon.setAttribute('aria-hidden','true');icon.textContent=ingredientIcon(name);const label=document.createElement('span');label.textContent=name;const remove=document.createElement('button');remove.type='button';remove.className='pantry-chip-remove';remove.setAttribute('aria-label',`${name} entfernen`);remove.textContent='×';remove.addEventListener('click',()=>{pantryDraft=pantryDraft.filter(item=>ingredientKey(item)!==ingredientKey(name));renderPantryEditor()});chip.append(icon,label,remove);selected.append(chip)});const matches=query?availablePantryIngredients().filter(name=>ingredientKey(name).includes(query)&&!pantryDraft.some(item=>ingredientKey(item)===ingredientKey(name))).slice(0,8):[];renderIngredientOptions(list,matches,addPantryIngredient);input.setAttribute('aria-expanded',String(matches.length>0));input.removeAttribute('aria-activedescendant')}
function planningIngredientOverlap(dishes,keyForIngredient=ingredientKey){
  const excluded=new Set(['Salz','Pfeffer','Paprikapulver','Geräuchertes Paprikapulver','Currypulver','Kreuzkümmel','Kurkuma','Chiliflocken','Cayennepfeffer','Zimt','Muskatnuss','Oregano','Thymian','Rosmarin','Basilikum','Petersilie','Schnittlauch','Dill','Koriander','Minze','Lorbeerblätter','Italienische Kräuter','Kräuter der Provence','Wasser','Rapsöl','Olivenöl','Sesamöl','Kokosöl','Sonnenblumenöl','Öl','Essig','Balsamico','Apfelessig','Gemüsebrühe','Hühnerbrühe','Rinderbrühe','Brühe','Gemüsefond','Hühnerfond','Rinderfond','Fond'].map(ingredientKey));
  const reduced=new Set(['Zwiebeln','Knoblauch'].map(ingredientKey));
  const ingredients=new Map();
  for(const dish of dishes){
    if(dish&&!ingredients.has(dish.id))ingredients.set(dish.id,new Set((dish.ingredients||[]).map(keyForIngredient).filter(key=>key&&!excluded.has(key))));
  }
  return (first,second)=>{
    let score=0;
    for(const key of ingredients.get(first.id)||[]){
      if(ingredients.get(second.id)?.has(key))score+=reduced.has(key)?1:3;
    }
    return score;
  };
}
function makePlan(start,pantry=[],pinnedDays=new Set(),pinnedDishIds=new Set(),fixedDays=[],currentPlan=[]){
  const dishes=shuffle(collectionDishes().filter(dish=>dish.type!=='baking'&&!pinnedDishIds.has(dish.id)));
  const currentDishIds=new Set(currentPlan.flat());
  const dishesById=new Map(state.dishes.map(dish=>[dish.id,dish]));
  const history=Array.from({length:7},(_,index)=>{
    const date=new Date(start);
    date.setDate(date.getDate()-index-1);
    return planForDate(date).map(id=>dishesById.get(id)).filter(dish=>dish&&dish.type!=='baking');
  });
  const overlap=planningIngredientOverlap([...dishes,...fixedDays.flat(),...history.flat()]);
  const priority=[];
  for(const item of pantry){const dish=dishes.find(d=>!priority.includes(d.id)&&(d.ingredients||[]).some(i=>ingredientMatches(item,i)));if(dish)priority.push(dish.id)}
  const availableSlots=7-pinnedDays.size;
  const required=new Set(priority.slice(0,availableSlots));
  let variants=[{days:[],used:new Set(),score:0}];
  for(let day=0;day<7;day++){
    if(pinnedDays.has(day)){variants.forEach(v=>v.days.push([]));continue}
    const currentDayIds=new Set(currentPlan[day]);
    const baseScores=new Map(dishes.map(dish=>{
      // Prefer new recipes, then a different day for recipes that return.
      let score=(currentDishIds.has(dish.id)?6:0)+(currentDayIds.has(dish.id)?3:0);
      for(let index=0;index<history.length-day;index++){
        const distance=day+index+1;
        const weight=distance===1?6:distance===2?2:1;
        for(const previous of history[index]){
          const sameDish=dish.id===previous.id?3:0;
          score+=(overlap(dish,previous)+sameDish)*weight;
        }
      }
      return [dish.id,score];
    }));
    const next=[];
    for(const variant of variants){
      const used=variant.used.size===dishes.length?new Set():variant.used;
      const remainingSlots=Array.from({length:7-day},(_,i)=>day+i).filter(i=>!pinnedDays.has(i)).length;
      const missing=[...required].filter(id=>!variant.days.some(ids=>ids.includes(id)));
      let candidates=dishes.filter(d=>!used.has(d.id));
      if(missing.length>=Math.min(remainingSlots,dishes.length-used.size)&&missing.length)candidates=candidates.filter(d=>missing.includes(d.id));
      if(!candidates.length){next.push({days:[...variant.days,[]],used,score:variant.score});continue}
      for(const dish of candidates){
        let score=variant.score+baseScores.get(dish.id);
        for(let other=0;other<7;other++){
          const distance=Math.abs(day-other);if(distance<1||distance>2)continue;
          const neighbors=other<day?(fixedDays[other]||[]).concat(variant.days[other].map(id=>dishesById.get(id))):(fixedDays[other]||[]);
          for(const neighbor of neighbors)if(neighbor)score+=overlap(dish,neighbor)*(distance===1?6:2);
        }
        next.push({days:[...variant.days,[dish.id]],used:new Set([...used,dish.id]),score});
      }
    }
    next.sort((a,b)=>a.score-b.score);variants=next.slice(0,32);
  }
  return variants[0].days;
}
function shoppingKeysForPlan(plan){const dishes=plan.flatMap(day=>day.map(id=>state.dishes.find(d=>d.id===id)).filter(Boolean));return [...new Set(dishes.flatMap(d=>(d.ingredients||[]).map(manualItemKey).filter(Boolean)))]}
function pantryShoppingKeys(plan,pantry){const dishes=plan.flatMap(day=>day.map(id=>state.dishes.find(d=>d.id===id)).filter(Boolean));return [...new Set(dishes.flatMap(d=>(d.ingredients||[]).filter(i=>pantry.some(item=>ingredientMatches(item,i))).map(manualItemKey).filter(Boolean)))]}
function replaceRangePlan(pantry){
  if(typeof window!=='undefined'&&window.WochentischCookingPlan)return replaceCookingRange(pantry);
  const dates=rangeDates(),plans=dates.map(date=>planForDate(date)),pinFlags=dates.map(date=>pinnedMealsForDate(date)),pinnedDays=new Set(),pinnedDishIds=new Set();
  pinFlags.forEach((flags,index)=>{plans[index].forEach((id,mealIndex)=>{if(flags[mealIndex]&&state.dishes.find(d=>d.id===id)?.type!=='baking'){pinnedDays.add(index);pinnedDishIds.add(id)}})});
  const fixedDays=plans.map((day,index)=>day.filter((id,mealIndex)=>pinFlags[index][mealIndex]).map(id=>state.dishes.find(d=>d.id===id)).filter(d=>d&&d.type!=='baking'));
  const generated=makePlan(dates[0],pantry,pinnedDays,pinnedDishIds,fixedDays,plans),weekKeys=[...new Set(dates.map(date=>keyFor(mondayFor(date))))],resetKeysByWeek={};
  dates.forEach((date,index)=>{const weekKey=keyFor(mondayFor(date));resetKeysByWeek[weekKey]??=new Set();shoppingKeysForPlan([plans[index].filter(id=>state.dishes.find(d=>d.id===id)?.type!=='baking'),generated[index]]).forEach(key=>resetKeysByWeek[weekKey].add(key))});
  state.shoppingChecks??={};state.hiddenShoppingItems??={};state.pantryIngredients??={};
  weekKeys.forEach(weekKey=>{
    const resetKeys=resetKeysByWeek[weekKey]||new Set(),checks=state.shoppingChecks[weekKey]||{};
    resetKeys.forEach(key=>delete checks[key]);
    if(Object.keys(checks).length)state.shoppingChecks[weekKey]=checks;else delete state.shoppingChecks[weekKey];
    const hidden=cleanHiddenShoppingItems(state.hiddenShoppingItems[weekKey]).filter(key=>!resetKeys.has(key));
    if(hidden.length)state.hiddenShoppingItems[weekKey]=hidden;else delete state.hiddenShoppingItems[weekKey];
    state.pantryIngredients[weekKey]=pantry.slice();
  });
  dates.forEach((date,index)=>{
    const weekKey=keyFor(mondayFor(date)),dayIndexValue=dayIndex(date),plan=ensurePlanWeek(weekKey);
    state.pinnedMeals??={};state.pinnedMeals[weekKey]??=Array.from({length:7},()=>[]);
    const kept=[],keptPins=[];let insertion=-1;
    plans[index].forEach((id,mealIndex)=>{const baking=state.dishes.find(d=>d.id===id)?.type==='baking';if(baking||pinFlags[index][mealIndex]){kept.push(id);keptPins.push(Boolean(pinFlags[index][mealIndex]))}else if(insertion<0)insertion=kept.length});
    if(!pinnedDays.has(index)&&generated[index].length){if(insertion<0)insertion=kept.length;kept.splice(insertion,0,...generated[index]);keptPins.splice(insertion,0,...generated[index].map(()=>false))}
    plan[dayIndexValue]=kept;state.pinnedMeals[weekKey][dayIndexValue]=keptPins;
    setRestDay(date,false);
  });
  weekKeys.forEach(weekKey=>{const days=dates.filter(date=>keyFor(mondayFor(date))===weekKey).map(date=>planForDate(date).filter(id=>state.dishes.find(d=>d.id===id)?.type!=='baking'));pantryShoppingKeys(days,pantry).forEach(key=>{state.shoppingChecks[weekKey]??=Object.create(null);state.shoppingChecks[weekKey][key]=true})});
  save();
  return generated.some((day,index)=>!pinnedDays.has(index)&&!day.length);
}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function formatRange(start){const end=new Date(start);end.setDate(end.getDate()+6);const opts={day:'numeric',month:'short'};const monthA=start.toLocaleDateString('de-DE',{month:'long'}),monthB=end.toLocaleDateString('de-DE',{month:'long'});return monthA===monthB?`${start.getDate()}. – ${end.getDate()}. ${monthA} ${end.getFullYear()}`:`${start.toLocaleDateString('de-DE',opts)} – ${end.toLocaleDateString('de-DE',opts)} ${end.getFullYear()}`}
function nutritionFromDishForm(){
  return cleanNutrition(Object.fromEntries(nutritionFields.map(({key,id})=>[key,$(`#${id}`).value.trim()]).filter(([,value])=>value!=='').map(([key,value])=>[key,Number(value)])));
}
function nutritionText(n){
  const values=cleanNutrition(n);if(!values)return'';
  const parts=[];
  if(values.kcal!==undefined)parts.push(`~${values.kcal} kcal`);
  if(values.protein!==undefined)parts.push(`E ${values.protein} g`);
  if(values.fat!==undefined)parts.push(`F ${values.fat} g`);
  if(values.carbs!==undefined)parts.push(`KH ${values.carbs} g`);
  return parts.length?`${parts.join(' · ')} / Portion`:'';
}
function clearMealDropPreview(drag){
  if(!drag)return;
  drag?.previewElements?.forEach(meal=>meal.classList.remove('drop-shifted'));
  drag?.previewContent?.style.removeProperty('--meal-drop-shift');
  drag.previewElements=null;drag.previewContent=null;drag.previewVisibleIndex=null;
}
function clearMealDragVisuals(drag,{keepGhost=false}={}){
  if(drag?.scrollFrame)cancelAnimationFrame(drag.scrollFrame);
  if(drag?.touchTimer)clearTimeout(drag.touchTimer);
  drag?.activeDayTarget?.classList.remove('is-drop-target');
  if(!keepGhost)drag?.ghost?.remove();
  drag?.meal?.classList.remove('is-dragging');
  drag?.meal?.removeAttribute('aria-grabbed');
  clearMealDropPreview(drag);
  const calendar=$('#calendar');
  calendar.querySelectorAll('.meal-card.drop-shifted,.add-meal.drop-shifted').forEach(meal=>meal.classList.remove('drop-shifted'));
  calendar.querySelectorAll('.day-content').forEach(content=>content.style.removeProperty('--meal-drop-shift'));
}
function cancelMealDrag(){
  const drag=mealDragState;
  if(!drag)return;
  if(drag.pointerId!==null){try{drag.meal.releasePointerCapture(drag.pointerId)}catch(error){}}
  clearMealDragVisuals(drag);mealDragState=null;
}
function removeMealFromDay(date,mealIndex,dishId){
  cancelMealDrag();
  if(window.WochentischCookingPlan){const entry=window.WochentischCookingPlan.entryAt(state,keyFor(date),mealIndex);if(entry?.dishId===dishId){commitCookingChange(()=>window.WochentischCookingPlan.remove(state,entry.id),'Kochblock entfernt.',{trialDishId:dishId});return}if(entry)return}
  const day=ensurePlanForDate(date),pins=ensurePinnedMealsForDate(date),index=day[mealIndex]===dishId?mealIndex:day.indexOf(dishId);
  if(index<0)return;
  day.splice(index,1);pins.splice(index,1);save();renderCalendar();
}
function setMealPinned(date,mealIndex,dishId){
  cancelMealDrag();
  const day=ensurePlanForDate(date),index=day[mealIndex]===dishId?mealIndex:day.indexOf(dishId);
  if(index<0)return;
  const pins=ensurePinnedMealsForDate(date);pins[index]=!Boolean(pins[index]);save();renderCalendar();
}
// Keep meal actions on the persistent calendar so an in-flight render cannot detach their handlers.
function mealActionTargetAt(x,y){
  const hit=document.elementFromPoint(x,y),button=hit?.closest?.('.meal-remove,.meal-pin'),meal=button?.closest('.meal-card'),content=meal?.closest('.day-content');
  if(!button||!meal||!content)return null;
  const day=Number(content.dataset.day),mealIndex=Number(meal.dataset.mealIndex),date=rangeDates()[day],dishId=meal.dataset.dishId;
  return date&&dishId?{date,day,mealIndex,dishId,action:button.matches('.meal-remove')?'remove':'pin'}:null;
}
function startMealActionPointer(event){
  const target=event.target.closest?.('.meal-remove,.meal-pin');
  if(!target||event.isPrimary===false||event.button!==0)return;
  suppressedMealActionClick=null;
  cancelMealDrag();event.stopPropagation();
  const meal=target.closest('.meal-card'),content=target.closest('.day-content');
  if(!meal||!content)return;
  mealActionPointerState={pointerId:event.pointerId,day:Number(content.dataset.day),mealIndex:Number(meal.dataset.mealIndex),dishId:meal.dataset.dishId,action:target.matches('.meal-remove')?'remove':'pin',x:event.clientX,y:event.clientY};
}
function finishMealActionPointer(event){
  const pending=mealActionPointerState;
  if(!pending||pending.pointerId!==event.pointerId)return;
  mealActionPointerState=null;
  if(Math.hypot(event.clientX-pending.x,event.clientY-pending.y)>18)return;
  const target=mealActionTargetAt(event.clientX,event.clientY);
  if(!target||target.day!==pending.day||target.mealIndex!==pending.mealIndex||target.dishId!==pending.dishId||target.action!==pending.action)return;
  if(event.cancelable)event.preventDefault();
  event.stopPropagation();
  suppressedMealActionClick={expires:Date.now()+700};
  suppressedMealOpenUntil=Date.now()+700;
  if(target.action==='remove')removeMealFromDay(target.date,target.mealIndex,target.dishId);
  else setMealPinned(target.date,target.mealIndex,target.dishId);
}
function handleMealActionClick(event){
  const button=event.target.closest?.('.meal-remove,.meal-pin');
  if(!button)return;
  event.stopPropagation();
  const meal=button.closest('.meal-card'),content=button.closest('.day-content');
  if(!meal||!content)return;
  const day=Number(content.dataset.day),mealIndex=Number(meal.dataset.mealIndex),dishId=meal.dataset.dishId;
  const action=button.matches('.meal-remove')?'remove':'pin',suppressed=suppressedMealActionClick;
  if(event.detail!==0&&suppressed&&Date.now()<=suppressed.expires){
    suppressedMealActionClick=null;event.preventDefault();return;
  }
  suppressedMealActionClick=null;
  const date=rangeDates()[day];
  if(!date||!dishId)return;
  if(action==='remove')removeMealFromDay(date,mealIndex,dishId);
  else setMealPinned(date,mealIndex,dishId);
}
function createMealDragGhost(drag){
  drag.dragging=true;drag.meal.classList.add('is-dragging');drag.meal.setAttribute('aria-grabbed','true');
  const rect=drag.meal.getBoundingClientRect(),style=getComputedStyle(drag.meal);
  drag.grabOffsetX=drag.startX-rect.left;drag.grabOffsetY=drag.startY-rect.top;
  const ghost=drag.meal.cloneNode(true);
  drag.ghost=ghost;
  ghost.classList.remove('is-dragging');ghost.classList.add('meal-drag-ghost');
  ghost.setAttribute('aria-hidden','true');
  ghost.querySelectorAll('button').forEach(button=>button.remove());
  ghost.style.background=style.background;
  if(drag.touchGesture){
    ghost.classList.add('is-touch-ghost');
    ghost.style.setProperty('--meal-ghost-width',`${rect.width}px`);
    ghost.style.setProperty('--meal-ghost-height',`${rect.height}px`);
    ghost.style.setProperty('--meal-ghost-padding',style.paddingTop);
    ghost.style.transformOrigin='center';
    drag.grabOffsetX=Math.min(240,window.innerWidth-32)/2;drag.grabOffsetY=60;
  }else{
    ghost.style.width=`${rect.width}px`;ghost.style.height=`${rect.height}px`;
    ghost.style.paddingTop=style.paddingTop;
    ghost.style.transformOrigin=`${drag.grabOffsetX}px ${drag.grabOffsetY}px`;
  }
  positionMealDragGhost(drag,drag.clientX,drag.clientY);
  document.body.append(ghost);
  if(drag.touchGesture)ghost.getBoundingClientRect();
  requestAnimationFrame(()=>ghost.classList.add('is-held'));
}
function positionMealDragGhost(drag,x,y){
  if(!drag.ghost)return;
  const left=x-drag.grabOffsetX;
  drag.ghost.style.left=`${drag.touchGesture?Math.max(8,Math.min(window.innerWidth-Math.min(240,window.innerWidth-32)-8,left)):left}px`;
  drag.ghost.style.top=`${y-drag.grabOffsetY}px`;
}
function updateMealDragPosition(drag,clientX,clientY){
  drag.clientX=clientX;drag.clientY=clientY;
  drag.hasMoved ||= Math.hypot(clientX-drag.startX,clientY-drag.startY)>10;
  positionMealDragGhost(drag,clientX,clientY);
  updateMealDropTarget(clientX,clientY);
}
function updateMealDropTarget(clientX,clientY){
  const drag=mealDragState,calendar=$('#calendar');
  if(!drag)return;
  if(drag.touchGesture&&!drag.hasMoved)return;
  const hit=document.elementFromPoint(clientX,clientY);
  // The whole visible day row is a target, including its date and empty/rest state.
  if(document.documentElement.classList.contains('design')){
    const card=hit?.closest('.day-card'),day=card&&calendar.contains(card)?Number(card.dataset.dayIndex):null;
    const active=day!==null&&day!==drag.sourceDay?card:null;
    if(drag.activeDayTarget!==active){
      drag.activeDayTarget?.classList.remove('is-drop-target');
      active?.classList.add('is-drop-target');
      drag.activeDayTarget=active;
    }
    drag.targetDay=active?day:null;
    drag.insertIndex=Infinity;
    return;
  }
  const content=hit?.closest('.day-content');
  if(!content||!calendar.contains(content)){clearMealDropPreview(drag);drag.targetDay=null;return}
  const meals=[...content.querySelectorAll('.meal-card:not(.is-dragging)')],hovered=hit.closest('.meal-card');
  let visibleInsertIndex=meals.length;
  if(hovered&&meals.includes(hovered)){
    const rect=hovered.getBoundingClientRect(),index=meals.indexOf(hovered),after=clientY>=rect.top+rect.height/2;
    visibleInsertIndex=index+(after?1:0);
  }else{
    const nextIndex=meals.findIndex(meal=>clientY<meal.getBoundingClientRect().top+meal.getBoundingClientRect().height/2);
    if(nextIndex>=0)visibleInsertIndex=nextIndex;
  }
  drag.targetDay=Number(content.dataset.day);
  drag.insertIndex=visibleInsertIndex+(drag.targetDay===drag.sourceDay&&drag.mealIndex<=visibleInsertIndex?1:0);
  if(drag.previewContent===content&&drag.previewVisibleIndex===visibleInsertIndex)return;
  clearMealDropPreview(drag);
  const gap=parseFloat(getComputedStyle(content).rowGap)||8;
  content.style.setProperty('--meal-drop-shift',`${drag.meal.getBoundingClientRect().height+gap}px`);
  const addButton=content.querySelector('.add-meal');
  drag.previewElements=new Set([...meals.slice(visibleInsertIndex),addButton].filter(Boolean));
  drag.previewElements.forEach(meal=>meal.classList.add('drop-shifted'));
  drag.previewContent=content;drag.previewVisibleIndex=visibleInsertIndex;
}
function autoScrollMealDrag(){
  const drag=mealDragState;
  if(!drag?.dragging)return;
  if(drag.touchGesture&&!drag.hasMoved){drag.scrollFrame=requestAnimationFrame(autoScrollMealDrag);return}
  const viewport=window.visualViewport,top=viewport?.offsetTop||0;
  const dock=document.querySelector('.mobile-nav-dock')?.getBoundingClientRect();
  const bottom=Math.min(top+(viewport?.height||window.innerHeight),dock?.height?dock.top:Infinity);
  const edge=Math.min(72,(bottom-top)/4),maximum=14,y=drag.clientY;
  let speed=0;
  if(y<top+edge)speed=-Math.ceil(maximum*Math.min(1,(top+edge-y)/edge));
  else if(y>bottom-edge)speed=Math.ceil(maximum*Math.min(1,(y-(bottom-edge))/edge));
  if(speed)window.scrollBy(0,speed);
  updateMealDropTarget(drag.clientX,drag.clientY);
  drag.scrollFrame=requestAnimationFrame(autoScrollMealDrag);
}
function startMealPointerDrag(event){
  const meal=event.target.closest?.('.meal-card');
  if(!meal||mealDragState||event.target.closest?.('.meal-remove,.meal-pin')||event.pointerType==='touch'||event.pointerType==='mouse'&&event.button!==0)return;
  const content=meal.closest('.day-content');
  if(!content)return;
  event.preventDefault();
  mealDragState={pointerId:event.pointerId,meal,mealIndex:Number(meal.dataset.mealIndex),dishId:meal.dataset.dishId,sourceDay:Number(content.dataset.day),targetDay:null,insertIndex:0,startX:event.clientX,startY:event.clientY,clientX:event.clientX,clientY:event.clientY,dragging:false,ghost:null,scrollFrame:0};
  try{meal.setPointerCapture(event.pointerId)}catch(error){}
}
function moveMealPointerDrag(event){
  const drag=mealDragState;
  if(!drag||drag.pointerId!==event.pointerId)return;
  if(!drag.dragging){
    if(Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<8)return;
    createMealDragGhost(drag);drag.scrollFrame=requestAnimationFrame(autoScrollMealDrag);
  }
  event.preventDefault();updateMealDragPosition(drag,event.clientX,event.clientY);
}
function startMealTouchDrag(event){
  // iOS may suspend a home-screen app before touchend arrives. Drop an old
  // gesture before processing the next tap so it cannot consume that tap.
  if(mealDragState)cancelMealDrag();
  if(event.touches.length!==1||event.target.closest?.('.meal-remove,.meal-pin,.add-meal'))return;
  const meal=event.target.closest?.('.meal-card'),content=meal?.closest('.day-content');
  if(!meal||!content)return;
  const touch=event.touches[0],drag={pointerId:null,touchGesture:true,meal,mealIndex:Number(meal.dataset.mealIndex),dishId:meal.dataset.dishId,sourceDay:Number(content.dataset.day),targetDay:null,insertIndex:0,startX:touch.clientX,startY:touch.clientY,clientX:touch.clientX,clientY:touch.clientY,dragging:false,ghost:null,scrollFrame:0,touchTimer:0};
  mealDragState=drag;
  drag.touchTimer=setTimeout(()=>{
    if(mealDragState!==drag)return;
    createMealDragGhost(drag);drag.scrollFrame=requestAnimationFrame(autoScrollMealDrag);
  },500);
}
function moveMealTouchDrag(event){
  const drag=mealDragState;
  if(!drag?.touchGesture||drag.cancelled)return;
  if(event.touches.length!==1){cancelMealTouchDrag();return}
  const touch=event.touches[0];drag.clientX=touch.clientX;drag.clientY=touch.clientY;
  if(!drag.dragging){
    if(Math.hypot(touch.clientX-drag.startX,touch.clientY-drag.startY)>10){suppressedMealOpenUntil=Date.now()+700;clearMealDragVisuals(drag);drag.cancelled=true}
    return;
  }
  if(event.cancelable)event.preventDefault();
  updateMealDragPosition(drag,touch.clientX,touch.clientY);
}
function moveMealToDropTarget(drag){
  if(window.WochentischCookingPlan){const dates=rangeDates(),entry=window.WochentischCookingPlan.entryAt(state,keyFor(dates[drag.sourceDay]),drag.mealIndex);if(!entry||drag.targetDay===null||drag.sourceDay===drag.targetDay)return null;const date=dates[drag.targetDay];if(!commitCookingChange(()=>window.WochentischCookingPlan.change(state,entry.id,{date:keyFor(date)}),'Kochblock verschoben.'))return null;return {date,day:drag.targetDay,mealIndex:entry.position,dishId:entry.dishId}}
  if(drag.targetDay===null)return null;
  const dates=rangeDates(),sourceDate=dates[drag.sourceDay],destinationDate=dates[drag.targetDay];
  if(!sourceDate||!destinationDate)return null;
  const sourcePlan=ensurePlanForDate(sourceDate),destinationPlan=ensurePlanForDate(destinationDate),sourcePins=ensurePinnedMealsForDate(sourceDate),destinationPins=ensurePinnedMealsForDate(destinationDate);
  let sourceIndex=drag.mealIndex;
  if(sourcePlan[sourceIndex]!==drag.dishId)sourceIndex=sourcePlan.indexOf(drag.dishId);
  if(sourceIndex<0)return null;
  let insertIndex=Math.max(0,Math.min(drag.insertIndex,destinationPlan.length));
  if(sourcePlan===destinationPlan&&sourceIndex<insertIndex)insertIndex--;
  if(sourcePlan===destinationPlan&&sourceIndex===insertIndex)return null;
  const [dishId]=sourcePlan.splice(sourceIndex,1),[isPinned]=sourcePins.splice(sourceIndex,1),finalIndex=Math.max(0,Math.min(insertIndex,destinationPlan.length));
  destinationPlan.splice(finalIndex,0,dishId);destinationPins.splice(finalIndex,0,isPinned);
  setRestDay(destinationDate,false);
  return {date:destinationDate,day:drag.targetDay,mealIndex:finalIndex,dishId};
}
function animateMealDrop(ghost,destination){
  if(!ghost)return;
  const target=$(`#calendar .day-content[data-day="${destination.day}"] .meal-card[data-meal-index="${destination.mealIndex}"]`);
  if(!target||window.matchMedia('(prefers-reduced-motion: reduce)').matches){ghost.remove();return}
  const rect=target.getBoundingClientRect();
  ghost.classList.add('is-landing');
  requestAnimationFrame(()=>{ghost.style.left=`${rect.left}px`;ghost.style.top=`${rect.top}px`});
  setTimeout(()=>{ghost.classList.add('is-settling');setTimeout(()=>ghost.remove(),100)},250);
}
function finishMealDrop(drag,cancelled=false){
  if(drag.dragging)suppressedMealOpenUntil=Date.now()+700;
  if(drag.dragging&&!cancelled)updateMealDropTarget(drag.clientX,drag.clientY);
  const usesCookingPlan=Boolean(window.WochentischCookingPlan);
  const dates=!usesCookingPlan&&drag.targetDay!==null&&!cancelled?rangeDates():null;
  const affectedDates=dates?[dates[drag.sourceDay],dates[drag.targetDay]]:null;
  const before=affectedDates?snapshotPlanDays(affectedDates):null;
  const destination=drag.dragging&&!cancelled?moveMealToDropTarget(drag):null,dish=state.dishes.find(item=>item.id===drag.dishId);
  clearMealDragVisuals(drag,{keepGhost:Boolean(destination)});mealDragState=null;
  if(!destination)return;
  const after=before?snapshotPlanDays(affectedDates):null;
  save();renderCalendar({droppedMeal:destination}).then(rendered=>{if(rendered)animateMealDrop(drag.ghost,destination);else drag.ghost?.remove()});
  // Cooking blocks already saved a complete undo in moveMealToDropTarget().
  // Keep it: restoring only source/target days duplicates displaced blocks.
  if(usesCookingPlan)return;
  const weekday=destination.date.toLocaleDateString('de-DE',{weekday:'long'});
  showToast(`${dish?.name||'Gericht'} auf ${weekday} verschoben.`,before?{
    actionLabel:'Rückgängig',duration:6500,onAction:()=>undoRestInsertion(before,after)
  }:undefined);
}
function finishMealPointerDrag(event,cancelled=false){
  const drag=mealDragState;
  if(!drag||drag.pointerId===null||event.pointerId!==drag.pointerId)return;
  drag.clientX=event.clientX;drag.clientY=event.clientY;
  if(drag.dragging)positionMealDragGhost(drag,event.clientX,event.clientY);
  const openAfterTap=!drag.dragging&&!cancelled,dishId=drag.dishId;finishMealDrop(drag,cancelled);
  if(openAfterTap){suppressedMealOpenUntil=Date.now()+700;openPlannedMeal(drag.meal)}
}
function finishMealTouchDrag(event,cancelled=false){
  const drag=mealDragState;
  if(!drag?.touchGesture)return;
  if(drag.dragging&&event.cancelable)event.preventDefault();
  const touch=event.changedTouches?.[0];
  if(touch){drag.clientX=touch.clientX;drag.clientY=touch.clientY;if(drag.dragging)positionMealDragGhost(drag,touch.clientX,touch.clientY);}
  // A touch tap opens once here; the compatibility click is suppressed.
  // Scrolling, cancelling or dropping must never open a dish on release.
  const openAfterTap=!cancelled&&!drag.cancelled&&!drag.dragging;
  if(event.cancelable)event.preventDefault();
  suppressedMealOpenUntil=Date.now()+700;
  finishMealDrop(drag,cancelled||drag.cancelled);
  if(openAfterTap)openPlannedMeal(drag.meal);
}
function cancelMealTouchDrag(){
  const drag=mealDragState;
  if(!drag?.touchGesture)return;
  clearMealDragVisuals(drag);drag.cancelled=true;
}
async function renderCalendarContent({shuffleAnimation=false,droppedMeal=null,initial=false}={}){
  const sequence=++calendarRenderSequence,scope=authScope,householdId=currentHouseholdId;
  state.cookingEntries=window.WochentischCookingPlan.normalizeEntries(state);
  const snapshot=calendarStateForRange(state),photos=[];
  const start=rangeStart(),days=planDaysInRange(start,state.cookingEntries),planned=days.reduce((n,item)=>n+item.day.length,0);
  const today=keyFor(new Date()),grid=$('#calendar'),fragment=document.createDocumentFragment(),dishesById=new Map(state.dishes.map(dish=>[dish.id,dish]));
  const firstRender=initial||!grid.children.length;
  const focus=typeof focusPlanEntry==='function'&&!uiDesktop()?focusPlanEntry(days,new Date(),new Set(dishesById.keys())):null;
  grid.inert=true;grid.setAttribute('aria-busy','true');
  days.forEach(({date,day,isRest},i)=>{
    const isToday=keyFor(date)===today,card=document.createElement('article');card.className='day-card'+(isToday?' today':'')+(isRest?' is-rest-day':'')+(shuffleAnimation?' shuffle-in':'');
    if(shuffleAnimation)card.style.setProperty('--shuffle-index',i);
    card.innerHTML=`<div class="day-head"><div><div class="day-name">${shortDays[dayIndex(date)]}</div><div class="day-num">${date.getDate()} <span style="font:400 10px var(--sans);color:#a0a79e">${date.toLocaleDateString('de-DE',{month:'short'})}</span></div></div>${isToday?'<span class="today-pill">Heute</span>':''}</div><div class="day-content" data-day="${i}"></div>`;
    const content=card.querySelector('.day-content'),pinned=pinnedMealsForDate(date);
    if(isRest){
      const restCard=document.createElement('div');restCard.className='rest-day-tile';restCard.innerHTML='<span class="rest-day-icon" aria-hidden="true">🥡</span><span class="rest-day-copy"><strong>Reste</strong><small></small></span>';
      restCard.querySelector('.rest-day-copy small').textContent=isToday?'Heute bleibt die Küche kalt.':'Kein Kochen geplant.';content.append(restCard);
    }
    day.forEach((id,j)=>{
      const dish=dishesById.get(id);if(!dish)return;
      const isPinned=Boolean(pinned[j]),wasDropped=droppedMeal?.day===i&&droppedMeal.mealIndex===j,meal=document.createElement('div');meal.className='meal-card'+(isPinned?' is-pinned':'')+(wasDropped?' just-dropped':'');meal.dataset.mealIndex=j;meal.dataset.dishId=id;meal.setAttribute('role','button');meal.setAttribute('tabindex','0');meal.setAttribute('aria-label',`${dish.name} öffnen`);
      meal.innerHTML=`<div class="meal-actions"><button type="button" class="meal-pin" aria-label="${isPinned?'Gericht nicht mehr fixieren':'Gericht fixieren'}" aria-pressed="${isPinned}"><svg class="meal-pin-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 2H8v2l1 1v5.17L5.59 14.6A2 2 0 0 0 7 18h4v4h2v-4h4a2 2 0 0 0 1.41-3.4L15 10.17V5l1-1V2z"/></svg></button><button type="button" class="meal-remove" aria-label="Gericht entfernen">×</button></div><div class="meal-title"><span class="meal-icon"></span><div class="meal-name" lang="de"></div></div><div class="meal-meta"><span class="meal-time"></span><span class="dot">·</span><span class="meal-ingredient"></span></div><div class="meal-nutrition"></div>`;
      meal.querySelector('.meal-time').textContent=`◷ ${dish.time||25} min`;
      meal.querySelector('.meal-ingredient').textContent=dish.ingredient||'Lieblingsgericht';
      meal.querySelector('.meal-icon').textContent=dish.emoji||emojiMap[dish.ingredient]||'🍽️';meal.querySelector('.meal-name').textContent=dish.name;meal.querySelector('.meal-name').title=dish.name;meal.querySelector('.meal-nutrition').textContent=nutritionText(dish.nutrition);meal.querySelector('.meal-nutrition').hidden=!dish.nutrition;
      const hero=focus?.day===i&&focus.meal===j;
      const photo=hero?recipePhoto(dish):recipePhoto(dish,{thumbnail:true,loading:'eager'});
      if(hero&&photo)photo.className='recipe-list-photo';
      if(photo){
        const icon=meal.querySelector('.meal-icon'),title=meal.querySelector('.meal-title');
        icon.classList.add('hidden');
        const fallback=()=>{
          if(photo.isConnected&&typeof uiPlaceholder==='function')photo.replaceWith(uiPlaceholder('meal-image-placeholder'));
          else photo.remove();
          icon.classList.remove('hidden');
        };
        photo.addEventListener('error',fallback,{once:true});
        if(firstRender)photo.decoding='async';
        else photos.push(prepareRecipePhoto(photo).then(ready=>{if(!ready)fallback()}));
        title.before(photo);
      }
      content.append(meal);
    });
    const add=document.createElement('button');add.type='button';add.className='add-meal';add.textContent=isRest?'＋ Gericht statt Reste eintragen':'＋ Eintragen';add.addEventListener('click',()=>{cancelMealDrag();chooseDish(i)});content.append(add);fragment.append(card);
  });
  // Keep the previous plan on screen until the exact new image nodes are decoded.
  if(photos.length)await Promise.all(photos);
  if(sequence!==calendarRenderSequence)return false;
  grid.inert=false;grid.removeAttribute('aria-busy');
  if(scope!==authScope||householdId!==currentHouseholdId||!sameValue(snapshot,calendarStateForRange(state)))return false;
  grid.replaceChildren(fragment);renderedCalendarSnapshot=snapshot;
  if(typeof enhanceWeekView==='function')enhanceWeekView(days);
  $('#week-date').textContent=formatRange(start);$('#heading-period').textContent=`· ${start.toLocaleDateString('de-DE',{month:'long',year:'numeric'})}`;$('#nav-count').textContent=planned;$('#plan-meta').textContent=`${planned} ${planned===1?'Rezept':'Rezepte'} geplant`;
  $('#bottom-note').classList.toggle('hidden',state.noteHidden);updateShoppingNavCount();
  return true;
}
function renderCalendar(options){cancelMealDrag();return renderCalendarContent(options)}
const mealCalendar=$('#calendar');
let suppressedMealOpenUntil=0;
function openMealCardFromEvent(event){
  const meal=event.target.closest?.('.meal-card');
  if(!meal||event.target.closest?.('.meal-remove,.meal-pin')||mealDragState||Date.now()<suppressedMealOpenUntil)return;
  cancelMealDrag();openPlannedMeal(meal);
}
mealCalendar.addEventListener('click',openMealCardFromEvent);
mealCalendar.addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key)||event.target.closest?.('.meal-remove,.meal-pin'))return;const meal=event.target.closest?.('.meal-card');if(!meal)return;event.preventDefault();openPlannedMeal(meal)});
mealCalendar.addEventListener('pointerdown',startMealActionPointer,true);
mealCalendar.addEventListener('click',handleMealActionClick,true);
window.addEventListener('pointerup',finishMealActionPointer,true);
window.addEventListener('pointercancel',()=>{mealActionPointerState=null},true);
mealCalendar.addEventListener('pointerdown',startMealPointerDrag);
mealCalendar.addEventListener('pointerup',finishMealPointerDrag);
mealCalendar.addEventListener('pointercancel',event=>finishMealPointerDrag(event,true));
mealCalendar.addEventListener('touchstart',startMealTouchDrag,{passive:true});
mealCalendar.addEventListener('touchmove',moveMealTouchDrag,{passive:false});
mealCalendar.addEventListener('touchend',finishMealTouchDrag);
mealCalendar.addEventListener('touchcancel',event=>finishMealTouchDrag(event,true));
mealCalendar.addEventListener('contextmenu',event=>{if(event.target.closest?.('.meal-card'))event.preventDefault()});
document.addEventListener('selectstart',event=>{
  if(mealDragState||event.target.closest?.('#calendar .meal-card'))event.preventDefault();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelMealDrag();mealActionPointerState=null;cancelPullRefresh()}});
window.addEventListener('pagehide',()=>{cancelMealDrag();mealActionPointerState=null;cancelPullRefresh()});
window.addEventListener('blur',()=>{mealActionPointerState=null});
window.addEventListener('pointermove',moveMealPointerDrag,{passive:false});
window.addEventListener('pointerup',finishMealPointerDrag);
window.addEventListener('pointercancel',event=>finishMealPointerDrag(event,true));
const dishesPageSize=12;
let dishesPage=0,dishesPageCount=1,dishesPageFilter='';
function renderDishPagination(total){
  document.querySelectorAll('.dish-pagination').forEach(nav=>{
    nav.hidden=dishesPageCount<=1;
    nav.querySelector('.dish-page-status').textContent=`Seite ${dishesPage+1} von ${dishesPageCount} · ${total} Rezepte`;
    nav.querySelector('[data-dish-page="-1"]').disabled=dishesPage===0;
    nav.querySelector('[data-dish-page="1"]').disabled=dishesPage>=dishesPageCount-1;
  });
}
function changeDishesPage(direction){
  const next=Math.max(0,Math.min(dishesPageCount-1,dishesPage+direction));
  if(next===dishesPage)return false;
  dishesPage=next;renderDishes();
  $('#dish-pagination').scrollIntoView({block:'start',behavior:'instant'});
  return true;
}
function renderDishesContent(){
  const query=$('#search-dishes').value.trim().toLowerCase(),list=$('#dish-list'),type=selectedRecipeType($('#dishes-type'));
  const filter=JSON.stringify([authScope,currentHouseholdId,type,query]);
  if(filter!==dishesPageFilter){dishesPage=0;dishesPageFilter=filter}
  const dishes=collectionDishes().filter(dish=>(dish.type==='baking'?'baking':'meal')===type&&(dish.name.toLowerCase().includes(query)||String(dish.ingredient||'').toLowerCase().includes(query)||(dish.ingredients||[]).some(name=>name.toLowerCase().includes(query))));
  dishesPageCount=Math.max(1,Math.ceil(dishes.length/dishesPageSize));
  dishesPage=Math.min(dishesPage,dishesPageCount-1);
  renderDishPagination(dishes.length);
  if(!dishes.length){
    list.innerHTML=type==='baking'?'<div class="empty-state"><b>Keine Backrezepte gefunden.</b>Ändere die Suche oder füge ein Backrezept hinzu.</div>':'<div class="empty-state"><b>Keine Gerichte gefunden.</b>Ändere die Suche oder füge ein Gericht hinzu.</div>';
    return;
  }
  const rows=document.createDocumentFragment();
  for(const dish of dishes.slice(dishesPage*dishesPageSize,(dishesPage+1)*dishesPageSize)){
    const row=document.createElement('div');row.className='dish-row';row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label',`${dish.name} bearbeiten`);
    row.innerHTML='<div class="dish-icon"></div><div class="dish-copy"><b></b><small><span class="dish-time"></span> <span style="padding:0 5px;color:#d0d5cc">·</span> <span class="dish-ingredient"></span></small><small class="dish-nutrition"></small><small class="dish-ingredients-preview"></small></div><span class="dish-tag"></span><span class="row-edit" aria-hidden="true">···</span>';
    const icon=row.querySelector('.dish-icon');
    icon.textContent=dish.emoji||emojiMap[dish.ingredient]||'🍽️';
    const thumbnail=typeof galleryPhoto==='function'?galleryPhoto(dish,icon,rows.childNodes.length):recipeThumbnail(dish,icon);
    if(thumbnail!==icon)icon.replaceWith(thumbnail);
    row.querySelector('.dish-copy b').textContent=dish.name;
    row.querySelector('.dish-time').textContent=`◷ ${dish.time||25} Min.`;
    row.querySelector('.dish-ingredient').textContent=dish.ingredient||'Ohne Angabe';
    row.querySelector('.dish-tag').textContent=dish.type==='baking'?'Backen':(dish.ingredient||'Gericht');
    const nutrition=row.querySelector('.dish-nutrition');
    nutrition.textContent=nutritionText(dish.nutrition);nutrition.hidden=!dish.nutrition;
    row.querySelector('.dish-ingredients-preview').textContent=(dish.ingredients||[]).join(' · ')||'Noch keine Zutaten';
    row.setAttribute('aria-label',`${dish.name} ansehen`);
    row.addEventListener('click',()=>openRecipe(dish.id,{from:'dishes'}));
    row.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openRecipe(dish.id,{from:'dishes'})}});
    rows.append(row);
  }
  list.replaceChildren(rows);
}
function renderDishes(){renderDishesContent();renderedDishesSnapshot=dishesStateForView(state)}
document.querySelectorAll('[data-dish-page]').forEach(button=>button.addEventListener('click',()=>changeDishesPage(Number(button.dataset.dishPage))));
// Horizontal swipes turn pages; vertical gestures remain native scrolling.
let dishSwipeStart=null,dishSwipeSuppressUntil=0;
const dishSwipeList=$('#dish-list');
dishSwipeList.addEventListener('touchstart',event=>{
  dishSwipeStart=event.touches.length===1?{x:event.touches[0].clientX,y:event.touches[0].clientY}:null;
},{passive:true});
dishSwipeList.addEventListener('touchmove',event=>{
  if(!dishSwipeStart)return;
  if(event.touches.length!==1||Math.abs(event.touches[0].clientY-dishSwipeStart.y)>30)dishSwipeStart=null;
},{passive:true});
dishSwipeList.addEventListener('touchend',event=>{
  const start=dishSwipeStart;dishSwipeStart=null;
  if(!start||!event.changedTouches.length)return;
  const dx=event.changedTouches[0].clientX-start.x,dy=event.changedTouches[0].clientY-start.y;
  if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5)return;
  dishSwipeSuppressUntil=Date.now()+500;
  changeDishesPage(dx<0?1:-1);
},{passive:true});
dishSwipeList.addEventListener('touchcancel',()=>{dishSwipeStart=null},{passive:true});
dishSwipeList.addEventListener('click',event=>{if(Date.now()<dishSwipeSuppressUntil){event.preventDefault();event.stopImmediatePropagation()}},true);
function showToast(text,{actionLabel='',onAction=null,duration=2600,scopeBound=true}={}){const t=$('#toast'),message=document.createElement('span');t.replaceChildren();t.classList.toggle('has-action',Boolean(actionLabel&&onAction));message.className='toast-message';message.textContent=text;t.append(message);if(actionLabel&&onAction){const scope=authScope,householdId=currentHouseholdId,action=document.createElement('button');action.type='button';action.className='toast-action';action.textContent=actionLabel;action.addEventListener('click',()=>{clearTimeout(toastTimer);t.classList.remove('show','has-action');if(!scopeBound||(scope===authScope&&householdId===currentHouseholdId))onAction()});t.append(action)}t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show','has-action'),duration)}
function recipeRowControl(tag,attrs={}){const element=document.createElement(tag);Object.entries(attrs).forEach(([key,value])=>{if(key==='text')element.textContent=value;else if(key==='className')element.className=value;else element.setAttribute(key,value)});return element}
let recipeIngredientSuggestionId=0,recipeIngredientPage=0,recipeStepPage=0;
let dishImport=null,importDefaultType='meal',dishSectionIngredients=false;
function renderRecipeIngredientRows(items=[]){
  const container=$('#recipe-ingredient-rows');
  container.replaceChildren();
  if(items.length)items.forEach(item=>appendRecipeIngredientRow(container,item));
  else appendRecipeIngredientRow(container);
  updateRecipePagers();
}
function appendRecipeIngredientRow(container,item){
  const quickEntry=!item;
  item??={name:''};
  const row=document.createElement('div');row.className='recipe-ingredient-row has-ingredient-note';
  row.classList.toggle('is-quick-entry',quickEntry);
  const nameWrap=document.createElement('div');nameWrap.className='recipe-ingredient-name';
  const listId=`recipe-ingredient-suggestions-${++recipeIngredientSuggestionId}`;
  const name=recipeRowControl('input',{type:'text',maxlength:'100',autocomplete:'off',placeholder:'Zutat',value:normalizeIngredient(item.name),role:'combobox','aria-autocomplete':'list','aria-expanded':'false','aria-controls':listId});name.dataset.recipeField='name';name.setAttribute('aria-label','Zutat');
  const list=recipeRowControl('div',{id:listId,className:'pantry-suggestions recipe-ingredient-suggestions',role:'listbox'});list.hidden=true;
  let blurTimer;
  const closeSuggestions=()=>{clearTimeout(blurTimer);list.hidden=true;name.setAttribute('aria-expanded','false');name.removeAttribute('aria-activedescendant')};
  const showSuggestions=()=>{const query=ingredientKey(name.value),matches=query?availablePantryIngredients().filter(value=>ingredientKey(value).includes(query)).slice(0,8):[];renderIngredientOptions(list,matches,value=>{name.value=value;clearTimeout(blurTimer);name.focus({preventScroll:true});closeSuggestions()});[...list.children].forEach((option,index)=>option.id=`${listId}-${index}`);name.setAttribute('aria-expanded',String(matches.length>0));name.removeAttribute('aria-activedescendant')};
  name.addEventListener('input',()=>{
    showSuggestions();
    if(!list.hidden&&row.classList.contains('is-quick-entry'))revealDishEditorField(recipeEditorDialog,name);
  });
  name.addEventListener('focus',()=>{clearTimeout(blurTimer);showSuggestions()});name.addEventListener('blur',()=>{blurTimer=setTimeout(closeSuggestions,200)});
  name.addEventListener('keydown',event=>{const options=[...list.children];if(event.key==='Escape'&&!list.hidden){event.preventDefault();event.stopPropagation();closeSuggestions()}else if(!list.hidden&&['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const current=options.findIndex(option=>option.id===name.getAttribute('aria-activedescendant'));const index=event.key==='ArrowDown'?Math.min(current+1,options.length-1):(current<0?options.length-1:Math.max(current-1,0));options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));name.setAttribute('aria-activedescendant',options[index].id);options[index].scrollIntoView({block:'nearest'})}else if(event.key==='Enter'){event.preventDefault();const active=options.find(option=>option.id===name.getAttribute('aria-activedescendant'));if(!list.hidden&&active)active.click();else closeSuggestions()}});
  nameWrap.append(name,list);
  const amount=recipeRowControl('input',{type:'text',inputmode:'decimal',maxlength:'40',placeholder:'Menge',value:item.amount??''});amount.dataset.recipeField='amount';amount.setAttribute('aria-label','Menge');
  const unit=recipeRowControl('select',{'aria-label':'Einheit'});unit.dataset.recipeField='unit';
  const units=['','g','kg','ml','l','EL','TL','Prise','Stück','Dose','Bund'];
  if(item.unit&&!units.includes(item.unit))units.push(item.unit);
  units.forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=value||'Einheit';unit.append(option)});unit.value=item.unit||'';
  const unitWrap=recipeRowControl('div',{className:'recipe-ingredient-unit'});
  const unitLabel=recipeRowControl('span',{className:'recipe-ingredient-unit-label','aria-hidden':'true'});
  const showUnit=()=>{unitLabel.textContent=unit.selectedOptions[0]?.textContent||'Einheit'};
  unit.addEventListener('change',showUnit);
  showUnit();
  unitWrap.append(unitLabel,unit);

  const noteId=`recipe-ingredient-note-${recipeIngredientSuggestionId}`;
  const note=recipeRowControl('input',{id:noteId,type:'text',maxlength:'100',placeholder:'z. B. fein gehackt',value:item.note||'','aria-label':'Hinweis'});
  note.dataset.recipeField='note';
  note.hidden=!(quickEntry||item.note);
  const noteToggle=recipeRowControl('button',{type:'button',className:'recipe-ingredient-note-toggle',text:'Hinweis','aria-controls':noteId,'aria-expanded':String(!note.hidden)});
  noteToggle.addEventListener('click',()=>{
    note.hidden=!note.hidden;
    noteToggle.setAttribute('aria-expanded',String(!note.hidden));
    if(!note.hidden)note.focus({preventScroll:true});
  });
  const remove=recipeRowControl('button',{type:'button',className:'recipe-row-remove',text:'×','aria-label':'Zutat entfernen'});remove.addEventListener('click',()=>{row.remove();if(!container.children.length)renderRecipeIngredientRows([]);updateRecipePagers()});
  row.append(nameWrap,remove,amount,unitWrap,noteToggle,note);
  container.append(row);
  return name;
}
function appendRecipeStepRow(container,step=''){
  const index=container.children.length;
  const row=recipeRowControl('div',{className:'recipe-step-row'});
  const number=recipeRowControl('span',{className:'recipe-step-number',text:`${index+1}.`,'aria-hidden':'true'});
  const text=recipeRowControl('textarea',{rows:'5',maxlength:'1200',placeholder:`Schritt ${index+1}`,'aria-label':`Zubereitungsschritt ${index+1}`});
  text.value=step;
  text.dataset.recipeField='step';
  const actions=recipeRowControl('div',{className:'recipe-step-actions'});
  [['↑','Schritt nach oben',-1],['↓','Schritt nach unten',1],['×','Schritt löschen',0]].forEach(([label,aria,direction])=>{
    const button=recipeRowControl('button',{type:'button',className:'recipe-row-move',text:label,'aria-label':aria});
    button.addEventListener('click',()=>{
      if(direction===0)row.remove();
      else{
        const sibling=direction<0?row.previousElementSibling:row.nextElementSibling;
        if(sibling){
          direction<0?container.insertBefore(row,sibling):container.insertBefore(sibling,row);
          recipeStepPage=Math.max(0,recipeStepPage+direction);
        }
      }
      renderRecipeStepRows([...container.querySelectorAll('[data-recipe-field="step"]')].map(input=>input.value));
    });
    actions.append(button);
  });
  row.append(number,text,actions);
  container.append(row);
  return text;
}
function updateRecipeStepActions(container){
  [...container.children].forEach((row,index)=>{
    const [up,down]=row.querySelectorAll('button');
    up.disabled=index===0;
    down.disabled=index===container.children.length-1;
  });
  const addButton=$('#recipe-add-step'),atLimit=container.children.length>=100;addButton.disabled=atLimit;addButton.textContent=atLimit?'Maximal 100 Schritte':'＋ Schritt hinzufügen';
  updateRecipePagers();
}
function renderRecipeStepRows(steps=[]){
  const container=$('#recipe-step-rows');
  container.replaceChildren();
  (steps.length?steps:['']).forEach(step=>appendRecipeStepRow(container,step));
  updateRecipeStepActions(container);
}
function recipeEditorValue(){
  const servingsText=$('#recipe-servings').value.trim(),servings=servingsText?Number(servingsText):null;
  if(servingsText&&(!Number.isInteger(servings)||servings<1||servings>100))throw new Error('Die Basis-Portionszahl muss eine positive ganze Zahl sein.');
  const ingredients=[];
  $('#recipe-ingredient-rows').querySelectorAll('.recipe-ingredient-row').forEach(row=>{
    const item=Object.fromEntries([...row.querySelectorAll('[data-recipe-field]')].map(input=>[input.dataset.recipeField,input.value.trim()]));
    if(!item.name&&!item.amount&&!item.unit&&!item.note)return;
    if(!item.name)throw new Error('Gib für jede ausgefüllte Zutatenzeile einen Namen an.');
    if(item.amount&&/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?$/i.test(item.amount)){const numericAmount=window.WochentischRecipes.parseAmount(item.amount);if(numericAmount===null||numericAmount>1000000000)throw new Error('Zahlenmengen müssen positiv sein und dürfen eine Milliarde nicht überschreiten.')}
    ingredients.push({name:item.name,amount:window.WochentischRecipes.normalizeAmount(item.amount),unit:item.unit,note:item.note});
  });
  const steps=[...$('#recipe-step-rows').querySelectorAll('[data-recipe-field="step"]')].map(input=>input.value.trim()).filter(Boolean);
  const hasData=Boolean(servingsText||ingredients.length||steps.length);
  return hasData?window.WochentischRecipes.normalizeRecipe({servings,ingredients,steps}):null;
}
// The section-based editor reuses the existing fields and save path.
let recipeEditorInitial='';
const recipeEditorForm=$('#dish-form'),recipeEditorDialog=$('#dish-dialog');
function updateRecipePagers(){
  ['#recipe-ingredient-rows','#recipe-step-rows'].forEach(selector=>$(selector).querySelectorAll(':scope > [hidden]').forEach(row=>row.hidden=false));
}
const portionHint=document.createElement('p');portionHint.className='recipe-per-portion';portionHint.textContent='Mengen pro Portion';$('#recipe-ingredient-rows').before(portionHint);
const servingsSuffix=document.createElement('span');servingsSuffix.className='recipe-servings-suffix';servingsSuffix.textContent='Portionen';$('#recipe-servings').after(servingsSuffix);

const sectionImportPanels={};
[['ingredients','Zutaten'],['preparation','Zubereitung'],['nutrition','Nährwerte']].forEach(([key,label])=>{
  const panel=document.createElement('details');panel.className='dish-section-import';panel.hidden=true;
  const textId=`dish-section-${key}-text`,hint=key==='nutrition'?'Bitte nur Nährwerte pro Portion einfügen.':'Deutschen Text einfügen und die erkannten Angaben prüfen.';
  panel.innerHTML=`<summary>${label} aus Text hinzufügen</summary><p>${hint} Die Auswertung bleibt auf diesem Gerät.</p><label for="${textId}">Text für ${label}</label><textarea id="${textId}" rows="5"></textarea><button type="button" class="secondary-button dish-section-import-action">Text übernehmen</button><p class="dish-section-import-status" role="status" aria-live="polite"></p><pre class="dish-section-import-unassigned"></pre>`;
  sectionImportPanels[key]={panel,text:panel.querySelector('textarea'),status:panel.querySelector('.dish-section-import-status'),unassigned:panel.querySelector('pre'),pending:[],lastSource:''};
  const anchor=key==='ingredients'?$('.recipe-servings-control'):key==='preparation'?$('#recipe-step-rows'):$('.dish-nutrition-fieldset');anchor.before(panel);
  panel.querySelector('button').addEventListener('click',()=>importDishSection(key));
  sectionImportPanels[key].ocr=window.WochentischOCRUI.attach({before:panel.querySelector('label'),text:sectionImportPanels[key].text,parseButton:panel.querySelector('.dish-section-import-action')});
});
function resetSectionImports(){dishSectionIngredients=false;Object.values(sectionImportPanels).forEach(entry=>{entry.ocr.reset();entry.text.value='';entry.status.textContent='';entry.unassigned.textContent='';entry.pending=[];entry.lastSource='';entry.panel.open=false})}
function sectionImportHasUnreviewed(){return Object.values(sectionImportPanels).some(entry=>entry.pending.length||entry.ocr.hasPending()||(entry.text.value.trim()&&entry.text.value!==entry.lastSource))}
function showSectionImportStatus(entry,message){entry.status.textContent=message;requestAnimationFrame(()=>entry.status.scrollIntoView({block:'center',inline:'nearest'}))}
function importDishSection(key){
  const entry=sectionImportPanels[key],source=entry.text.value,result=window.WochentischRecipeImport.parseSection(source,key);
  if(result.error){showSectionImportStatus(entry,`Import nicht erfolgreich: ${result.error}`);return}
  if(source===entry.lastSource){showSectionImportStatus(entry,'Dieser Text wurde bereits übernommen. Ändere den Text, um weitere Angaben hinzuzufügen.');return}
  let current;
  if(key==='ingredients')current={ingredients:[...$('#recipe-ingredient-rows').querySelectorAll('.recipe-ingredient-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-recipe-field]')].map(input=>[input.dataset.recipeField,input.value]))),servings:$('#recipe-servings').value};
  else if(key==='preparation')current={steps:[...$('#recipe-step-rows').querySelectorAll('[data-recipe-field="step"]')].map(input=>input.value)};
  else current={nutrition:Object.fromEntries(nutritionFields.map(({key,id})=>[key,$(`#${id}`).value]))};
  const merged=window.WochentischRecipeImport.mergeSection(key,current,result);
  if(merged.error){if(key==='ingredients'){dishSectionIngredients=true;renderRecipeForm()}showSectionImportStatus(entry,`Import nicht erfolgreich: ${merged.error}`);return}
  let summary;
  if(key==='ingredients'){
    dishSectionIngredients=true;$('#recipe-servings').value=merged.servings??'';recipeIngredientPage=Math.max(0,merged.ingredients.length-result.ingredients.length);renderRecipeIngredientRows(merged.ingredients);
    summary=`${result.ingredients.length} ${result.ingredients.length===1?'Zutat hinzugefügt':'Zutaten hinzugefügt'}.`;
    if(!merged.servings)summary+=' Basis-Portionen unbekannt: Bitte prüfen.';
  }else if(key==='preparation'){
    recipeStepPage=Math.max(0,merged.steps.length-result.steps.length);renderRecipeStepRows(merged.steps);
    summary=`${result.steps.length} ${result.steps.length===1?'Zubereitungsschritt hinzugefügt':'Zubereitungsschritte hinzugefügt'}.`;
  }else{
    const existing=current.nutrition;nutritionFields.forEach(({key:field,id})=>{$(`#${id}`).value=merged.nutrition[field]??''});
    const added=Object.keys(result.nutrition).filter(field=>existing[field]===''||existing[field]===undefined).length;
    summary=added?`${added} ${added===1?'Nährwert übernommen':'Nährwerte übernommen'}.`:'Keine neuen Nährwerte übernommen.';
    if(merged.skipped.length){summary+=' Vorhandene Werte wurden beibehalten.';entry.pending.push(...merged.skipped.map(field=>result.nutritionLines[field]||source))}
  }
  entry.pending.push(...(result.unassigned||[]));entry.lastSource=source;
  entry.unassigned.textContent=entry.pending.length?`Nicht übernommen (wird nicht gespeichert):\n${entry.pending.join('\n')}`:'';
  renderRecipeForm();showSectionImportStatus(entry,`Import abgeschlossen: ${summary}${entry.pending.length?' Nicht zugeordnete Angaben bitte prüfen.':''}`);
}
const recipeEditorGroups={
  name:[$('#dish-recipe-title').closest('label'),$('#dish-type').closest('.dish-type-label')],
  main:[$('.dish-main-ingredient-field')],time:[$('.time-slider-label')],
  ingredients:[$('.recipe-servings-control'),$('.recipe-editor-hint'),portionHint,$('#recipe-ingredient-rows'),$('#recipe-add-ingredient')],
  preparation:[$('#recipe-step-rows'),$('#recipe-add-step')],
  nutrition:[$('.dish-nutrition-fieldset')]
};
function recipeEditorSnapshot(){
  return JSON.stringify({fields:[...recipeEditorForm.querySelectorAll('input:not([type=hidden]), textarea, select:not(.dish-wizard-section)')].map(el=>el.value),type:selectedRecipeType($('#dish-type')),ingredients:dishIngredientDraft});
}
let dishImportSourceStep='';
function recipeEditorError(message,field){let ancestor=field?.parentElement;while(ancestor){if(ancestor.tagName==='DETAILS')ancestor.open=true;ancestor=ancestor.parentElement}const error=$('#dish-form-error');error.textContent=message;error.hidden=false;field?.focus()}
function validateRecipeSection(step){
  $('#dish-form-error').hidden=true;
  const minutes=document.getElementById('dish-minutes');if(step==='name'&&minutes&&!minutes.validity.valid){recipeEditorError('Bitte gib eine Zeit zwischen 1 und 1440 Minuten ein.',minutes);return false}
  if(step==='name'&&!$('#dish-recipe-title').value.trim()){recipeEditorError('Bitte gib einen Namen für das Rezept ein.',$('#dish-recipe-title'));return false}
  if(step==='ingredients'){
    if(!$('#recipe-servings').validity.valid){recipeEditorError('Die Portionszahl muss eine ganze Zahl zwischen 1 und 100 sein.',$('#recipe-servings'));return false}
    for(const [index,row] of [...$('#recipe-ingredient-rows').querySelectorAll('.recipe-ingredient-row')].entries()){
      const name=row.querySelector('[data-recipe-field="name"]'),amount=row.querySelector('[data-recipe-field="amount"]');
      if(!name.value.trim()&&[...row.querySelectorAll('[data-recipe-field]')].some(input=>input.value.trim())){recipeIngredientPage=index;updateRecipePagers();recipeEditorError('Gib für jede ausgefüllte Zutatenzeile einen Namen an.',name);return false}
      const value=amount.value.trim();if(value&&/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?$/i.test(value)){const n=window.WochentischRecipes.parseAmount(value);if(n===null||n>1000000000){recipeIngredientPage=index;updateRecipePagers();recipeEditorError('Zahlenmengen müssen positiv sein und dürfen eine Milliarde nicht überschreiten.',amount);return false}}
    }
  }
  if(step==='nutrition'){for(const {id} of nutritionFields){const field=$(`#${id}`);if(!field.validity.valid){recipeEditorError('Bitte gib einen gültigen Nährwert ab 0 ein.',field);return false}}}
  return true;
}
function closeDishEditor(){if((dishImport||sectionImportHasUnreviewed()||Object.values(sectionImportPanels).some(entry=>entry.ocr.hasDraft())||recipeEditorSnapshot()!==recipeEditorInitial)&&!confirm('Deine Eingaben gehen verloren. Rezept wirklich verwerfen?'))return;recipeEditorDialog.close()}
recipeEditorDialog.addEventListener('cancel',event=>{if(event.target!==recipeEditorDialog)return;event.preventDefault();closeDishEditor()});
const dishImportSource=document.createElement('details');dishImportSource.className='recipe-import-source';dishImportSource.hidden=true;
dishImportSource.innerHTML='<summary>Quelltext ansehen</summary><pre id="dish-import-source-text" tabindex="0" role="region" aria-label="Quelltext des Rezepts"></pre><p class="recipe-import-unassigned" aria-live="polite"></p>';
$('#dish-form-error').after(dishImportSource);
const dishImportSourceText=dishImportSource.querySelector('pre'),dishImportUnassigned=dishImportSource.querySelector('.recipe-import-unassigned');
const dishImportDefaults=document.createElement('p');dishImportDefaults.className='recipe-import-defaults';dishImportDefaults.hidden=true;$('#dish-recipe-title').closest('label').before(dishImportDefaults);
const trialSourcePanel=document.createElement('details');
trialSourcePanel.className='editor-disclosure trial-source-editor';
trialSourcePanel.hidden=true;
trialSourcePanel.innerHTML='<summary>Rezepttext einfügen</summary><label for="trial-recipe-source">Rezepttext, optional</label><textarea id="trial-recipe-source" rows="5" placeholder="Zutaten, Zubereitung oder Notizen …"></textarea><button type="button" class="secondary-button">Rezept erkennen</button><p role="status"></p>';
$('#dish-recipe-title').closest('label').after(trialSourcePanel);
const trialSourceInput=trialSourcePanel.querySelector('textarea'),trialSourceStatus=trialSourcePanel.querySelector('[role="status"]');
trialSourceInput.maxLength=window.WochentischRecipeImport.MAX_SOURCE;
const trialAnalyze=trialSourcePanel.querySelector('button');
let trialEditor=null;
trialSourceInput.addEventListener('input',()=>{trialAnalyze.disabled=!trialSourceInput.value.trim();trialSourceStatus.textContent=''});
trialAnalyze.addEventListener('click',()=>{
  const result=window.WochentischRecipeImport.parse(trialSourceInput.value),message=recipeImportMessage(result);
  if(message){trialSourceStatus.textContent=message;return}
  if(!result.ingredients.length&&!result.steps.length){
    trialSourceStatus.textContent='Keine Zutaten oder Zubereitungsschritte erkannt. Du kannst den Text speichern und die Angaben selbst ergänzen.';return
  }
  const rowsHaveInput=recipeEditorForm.querySelectorAll('#recipe-ingredient-rows input, #recipe-ingredient-rows textarea, #recipe-step-rows textarea');
  if([...rowsHaveInput].some(input=>input.value.trim())&&!confirm('Zutaten und Zubereitung mit den erkannten Angaben ersetzen?'))return;
  if(!$('#dish-recipe-title').value.trim())$('#dish-recipe-title').value=result.name;
  if(result.time)setRecipeEditorTime(result.time);
  if(result.servings!=null)$('#recipe-servings').value=String(result.servings);
  recipeIngredientPage=0;recipeStepPage=0;
  renderRecipeIngredientRows(result.ingredients);renderRecipeStepRows(result.steps);
  $('#editor-ingredients').open=Boolean(result.ingredients.length);
  $('#editor-preparation').open=Boolean(result.steps.length);
  const unassigned=result.unassigned.length?` ${result.unassigned.length} Zeilen bleiben im Rezepttext erhalten.`:'';
  trialSourceStatus.textContent=`${result.ingredients.length} Zutaten und ${result.steps.length} Schritte erkannt. Bitte prüfe die Angaben.${unassigned}`;
});
function recipeImportMessage(result){return result.error||(result.errors||[]).join(' ')}
function setRecipeEditorTime(minutes){
  const closest=timeBlocks.reduce((best,block,index)=>Math.abs(block-minutes)<Math.abs(timeBlocks[best]-minutes)?index:best,0);
  $('#dish-time').value=String(closest);$('#dish-time-output').textContent=`${timeBlocks[closest]} Min.`;
  if(typeof uiSetRecipeMinutes==='function')uiSetRecipeMinutes(minutes);
}
function applyRecipeImport(result,source,notice=''){
  resetSectionImports();dishImport={result,source};dishImportSourceText.textContent=source;
  dishImportUnassigned.textContent=result.unassigned.length?(trialEditor?.date?`${result.unassigned.length} Zeilen bleiben im Originaltext erhalten.`:`${result.unassigned.length} Textzeilen wurden nicht übernommen. Ergänze wichtige Angaben in den Rezeptfeldern.`):'';
  dishImportDefaults.setAttribute('role','status');dishImportDefaults.textContent=notice||`Import abgeschlossen: ${result.ingredients.length} Zutaten und ${result.steps.length} Zubereitungsschritte erkannt. Bitte prüfen. Rezeptart: Voreinstellung. ${result.time?'Zeit aus dem Text übernommen.':'Zeit: Voreinstellung (30 Min.).'} ${result.name?'':'Bitte ergänze den Rezeptnamen.'}`;
  $('#dish-recipe-title').value=result.name;setRecipeTypeFilter($('#dish-type'),importDefaultType);updateDishTypeFields();$('#dish-ingredient').value='';dishIngredientDraft=[];$('#dish-ingredient-input').value='';renderDishIngredientChips();
  setRecipeEditorTime(result.time||30);
  nutritionFields.forEach(({id})=>{$(`#${id}`).value=''});$('#recipe-servings').value=result.servings??'';
  recipeIngredientPage=0;recipeStepPage=0;renderRecipeIngredientRows(result.ingredients);renderRecipeStepRows(result.steps);
}
const recipeImportDialog=$('#recipe-import-dialog'),recipeImportInput=$('#recipe-import-input'),recipeImportText=$('#recipe-import-text'),recipeImportError=$('#recipe-import-error');let creationDefaultType='meal';
let trialImportTarget=null;
const fullRecipeOCR=window.WochentischOCRUI.attach({before:recipeImportInput.querySelector('label'),text:recipeImportText,parseButton:$('#recipe-import-analyze'),review:()=>!recipeImportDialog.hasAttribute('data-trial')});
function updateRecipeImportAction(){
  const screenshotMode=recipeImportInput.classList.contains('screenshot-mode');
  $('#recipe-import-analyze').disabled=fullRecipeOCR.isBusy()||!recipeImportText.value.trim();
  $('#recipe-import-back').disabled=screenshotMode&&fullRecipeOCR.isBusy();
}
recipeImportText.addEventListener('input',updateRecipeImportAction);
fullRecipeOCR.panel.addEventListener('ocr-state-change',updateRecipeImportAction);
function openRecipeCreation(defaultType='meal',{trialDate=null}={}){
  fullRecipeOCR.reset();recipeImportInput.classList.remove('screenshot-mode');
  trialImportTarget=trialDate?{date:trialDate,scope:authScope,householdId:currentHouseholdId}:null;
  const trial=Boolean(trialImportTarget);
  recipeImportDialog.toggleAttribute('data-trial',trial);
  recipeImportDialog.removeAttribute('data-text-import');
  $('#recipe-import-title').textContent=trial?'Probegericht einplanen':'Rezept hinzufügen';
  recipeImportDialog.querySelector('.eyebrow').hidden=trial;
  recipeImportInput.hidden=!trial;$('#recipe-import-choice').hidden=trial;
  fullRecipeOCR.panel.hidden=true;$('#recipe-import-back').hidden=trial;
  $('#recipe-import-hint').textContent=trial?'Ein Name genügt. Du kannst auch Zutaten und Zubereitung einfügen.':'Deutsche Rezepttexte werden auf diesem Gerät ausgewertet.';
  recipeImportText.placeholder=trial?'Name oder Rezepttext …':'Zutaten und Zubereitung hier einfügen …';
  recipeImportText.rows=trial?5:10;
  if(trial)recipeImportText.maxLength=window.WochentischRecipeImport.MAX_SOURCE;
  else recipeImportText.removeAttribute('maxlength');
  $('#recipe-import-analyze').textContent=trial?'Rezept übernehmen':'Rezept erkennen';
  creationDefaultType=defaultType;recipeImportText.value='';recipeImportError.hidden=true;updateRecipeImportAction();
  recipeImportDialog.showModal();
  if(trial)recipeImportText.focus({preventScroll:true});
}
let recipeImportTouchY=null;
let recipeImportTouchInDialog=false;
recipeImportDialog.addEventListener('touchstart',event=>{
  recipeImportTouchY=null;
  if(!recipeImportDialog.hasAttribute('data-text-import')||event.touches.length!==1)return;
  const touch=event.touches[0],bounds=recipeImportDialog.getBoundingClientRect();
  recipeImportTouchY=touch.clientY;
  recipeImportTouchInDialog=touch.clientX>=bounds.left&&touch.clientX<=bounds.right&&touch.clientY>=bounds.top&&touch.clientY<=bounds.bottom;
},{passive:true});
recipeImportDialog.addEventListener('touchmove',event=>{
  if(event.touches.length!==1){recipeImportTouchY=null;return}
  if(recipeImportTouchY===null||!recipeImportDialog.hasAttribute('data-text-import'))return;
  const y=event.touches[0].clientY,delta=recipeImportTouchY-y;
  recipeImportTouchY=y;
  if(!delta)return;

  // Keep iOS from panning the page when the gesture has no room to scroll locally.
  const scrollArea=event.target===recipeImportText&&recipeImportText.scrollHeight>recipeImportText.clientHeight
    ?recipeImportText:recipeImportDialog;
  const maxScroll=scrollArea.scrollHeight-scrollArea.clientHeight;
  const canScroll=recipeImportTouchInDialog&&(delta>0?scrollArea.scrollTop<maxScroll-1:scrollArea.scrollTop>0);
  if(!canScroll&&event.cancelable)event.preventDefault();
},{passive:false});
function closeRecipeImport(){
  const hasImages=fullRecipeOCR.hasDraft();
  const message=hasImages?'Rezeptimport mit den ausgewählten Bildern verwerfen?':'Rezepttext verwerfen?';
  if((recipeImportText.value.trim()||hasImages)&&!confirm(message))return;
  recipeImportDialog.close();
}
$('#recipe-import-close').addEventListener('click',closeRecipeImport);
recipeImportDialog.addEventListener('cancel',event=>{if(event.target!==recipeImportDialog)return;event.preventDefault();closeRecipeImport()});
$('#recipe-import-manual').addEventListener('click',()=>{if((recipeImportText.value.trim()||fullRecipeOCR.hasDraft())&&!confirm('Ausgewählte Bilder und eingefügter Text gehen verloren. Selbst eingeben?'))return;recipeImportDialog.close();openDish('',{defaultType:creationDefaultType})});
$('#recipe-import-text-choice').addEventListener('click',()=>{
  recipeImportDialog.setAttribute('data-text-import','');
  $('#recipe-import-title').textContent='Rezepttext einfügen';
  recipeImportInput.classList.remove('screenshot-mode');
  fullRecipeOCR.panel.hidden=true;
  $('#recipe-import-choice').hidden=true;
  recipeImportInput.hidden=false;
  updateRecipeImportAction();
  (recipeImportText.hidden?recipeImportInput.querySelector('.recipe-text-review-header button'):recipeImportText).focus({preventScroll:true});
});
$('#recipe-import-screenshot-choice').addEventListener('click',()=>{recipeImportInput.classList.add('screenshot-mode');$('#recipe-import-choice').hidden=true;recipeImportInput.hidden=false;fullRecipeOCR.panel.hidden=false;fullRecipeOCR.panel.open=true;updateRecipeImportAction();fullRecipeOCR.panel.querySelector('input').focus()});
$('#recipe-import-back').addEventListener('click',()=>{
  recipeImportDialog.removeAttribute('data-text-import');
  $('#recipe-import-title').textContent='Rezept hinzufügen';
  recipeImportInput.hidden=true;
  $('#recipe-import-choice').hidden=false;
  recipeImportError.hidden=true;
  $('#recipe-import-text-choice').focus();
});
$('#recipe-import-analyze').addEventListener('click',()=>{
  if(recipeImportInput.classList.contains('screenshot-mode')&&fullRecipeOCR.hasPending()&&!confirm('Noch nicht erkannte Bilder werden nicht übernommen. Mit dem vorhandenen Text fortfahren?'))return;
  const source=recipeImportText.value,result=window.WochentischRecipeImport.parse(source),message=recipeImportMessage(result);
  const target=trialImportTarget;
  const trialTitleOnly=target&&!result.error&&!result.ingredients.length&&!result.steps.length;
  const targetChanged=target&&(target.scope!==authScope||target.householdId!==currentHouseholdId);
  if(targetChanged||(message&&!trialTitleOnly)){
    recipeImportError.textContent=targetChanged?'Der Haushalt wurde inzwischen gewechselt. Wähle den Tag erneut aus.':message;
    recipeImportError.hidden=false;
    if(recipeImportInput.classList.contains('screenshot-mode')||recipeImportText.hidden){recipeImportError.tabIndex=-1;recipeImportError.focus()}
    else recipeImportText.focus();
    return
  }
  let notice='';
  if(trialTitleOnly){
    result.name||=source.trim().split(/\r?\n/,1)[0].trim().slice(0,$('#dish-recipe-title').maxLength);
    notice='Prüfe den Namen. Der Originaltext bleibt beim Probegericht gespeichert.';
  }
  recipeImportDialog.close();
  openDish('',{defaultType:creationDefaultType,trialDate:target?.date,importData:{source,result,notice}});
});
recipeEditorDialog.addEventListener('close',()=>{resetSectionImports();dishImport=null;dishImportSourceStep='';dishImportSourceText.textContent='';dishImportUnassigned.textContent='';dishImportSource.open=false;trialEditor=null;trialSourceInput.value='';trialSourceStatus.textContent=''});
recipeImportDialog.addEventListener('close',()=>{if(recipeImportDialog.open)return;fullRecipeOCR.reset();recipeImportText.value='';trialImportTarget=null});
function catalogDishForEditor(dish){return{...dish,time:Number(dish.cooking_time_minutes)||30,ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(dish.recipe,dish.ingredients)),recipe:window.WochentischRecipes.normalizeRecipe(dish.recipe),nutrition:cleanNutrition(dish.nutrition)}}
function openDish(id='',{catalogDish=null,catalogCreate=false,defaultType='meal',importData=null,trialDate=null,promoteTrial=false}={}){
  resetSectionImports();dishImport=importData;importDefaultType=defaultType;
  const catalogMode=Boolean(catalogDish)||catalogCreate,blankCatalogDish={name:'',ingredient:'',time:30,ingredients:[],nutrition:null,recipe:{servings:2,ingredients:[],steps:[]},version:1},d=catalogMode?catalogDishForEditor(catalogDish||blankCatalogDish):state.dishes.find(x=>x.id===id),minutes=Number(d?.time)||30;
  if(promoteTrial&&!d?.isTrial){showToast('Dieses Probegericht ist inzwischen nicht mehr verfügbar.');return}
  trialEditor=trialDate||d?.isTrial?{date:trialDate,promote:promoteTrial,original:structuredClone(d),scope:authScope,householdId:currentHouseholdId}:null;
  trialSourcePanel.hidden=catalogMode||Boolean(trialDate)||(!trialEditor&&d?.trialSource===undefined);
  trialSourcePanel.open=false;trialSourceInput.value=catalogMode?'':d?.trialSource||'';trialSourceStatus.textContent='';
  trialAnalyze.disabled=!trialSourceInput.value.trim();
  recipeIngredientPage=0;recipeStepPage=0;
  recipeEditorMode=catalogMode?'catalog':'dish';catalogEditDraft=catalogMode?{id:catalogCreate?'':d.id,version:Number(d.version)||1,original:structuredClone(d),creating:catalogCreate}:null;
  $('#dish-editor-mode').value=recipeEditorMode;$('#dish-dialog-context').textContent=catalogMode?'STANDARDKATALOG FÜR ALLE':trialEditor?'WOCHENPLAN':'DEINE REZEPTSAMMLUNG';
  $('#dish-id').value=catalogMode?(catalogCreate?'':d.id):id;$('#dish-form-error').hidden=true;$('#dish-form-error').textContent='';$('#dish-recipe-title').value=d?.name||'';setRecipeTypeFilter($('#dish-type'),(d?.type||d?.recipe_type||defaultType)==='baking'?'baking':'meal');updateDishTypeFields();$('#dish-ingredient').value=d?.ingredient||'';$('#dish-main-ingredient-suggestions').hidden=true;
  dishIngredientDraft=(d?.ingredients||[]).slice();$('#dish-ingredient-input').value='';renderDishIngredientChips();renderDishIngredientSuggestions();
  const nutrition=cleanNutrition(d?.nutrition)||{};nutritionFields.forEach(({key,id:fieldId})=>{$(`#${fieldId}`).value=nutrition[key]===undefined?'':String(nutrition[key])});
  const recipe=window.WochentischRecipes.normalizeRecipe(d?.recipe);$('#recipe-servings').value=recipe?.servings??(d||trialDate?'':'2');renderRecipeIngredientRows(window.WochentischRecipes.editableIngredients(recipe,d?.ingredients));renderRecipeStepRows(recipe?.steps||[]);
  if(dishImport){
    applyRecipeImport(dishImport.result,dishImport.source,dishImport.notice);
    if(trialDate){
      $('#editor-ingredients').open=Boolean(dishImport.result.ingredients.length);
      $('#editor-preparation').open=Boolean(dishImport.result.steps.length);
    }
  }
  else setRecipeEditorTime(minutes);
  $('#dialog-title').textContent=catalogCreate?'Standardgericht hinzufügen':catalogMode?`${d.name} bearbeiten`:trialDate?'Probegericht einplanen':promoteTrial?'In meine Gerichte übernehmen':trialEditor?'Probegericht bearbeiten':d?'Rezept bearbeiten':'Rezept hinzufügen';
  $('#dish-form [type="submit"]').textContent=catalogCreate?'Standardgericht hinzufügen':catalogMode?'Änderungen speichern':trialDate?'Einplanen':promoteTrial?'Übernehmen':'Speichern';
  hideCatalogVersionConflict();renderRecipeForm();recipeEditorInitial=recipeEditorSnapshot();$('#dish-dialog').showModal();$('#dish-recipe-title').focus({preventScroll:true});
}
function normalizeIngredient(value){return window.WochentischIngredients.normalize(value)}
function normalizeManualItem(value){return window.WochentischIngredients.manualName(value)}
function dishFingerprint(name,ingredient,ingredients){const normalizedName=name.toLocaleLowerCase('de-DE').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'');const normalizedIngredients=[...new Set((ingredients||[]).map(normalizeIngredient).filter(Boolean).map(value=>value.toLocaleLowerCase('de-DE').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'')).filter(Boolean))].sort();return `${normalizedName}|${String(ingredient||'').toLocaleLowerCase('de-DE').trim()}|${normalizedIngredients.join(',')}`}
function ingredientIcon(name){
  const value=String(name||'').toLocaleLowerCase('de-DE');
  // Specific products come before broad ingredients contained in their names.
  const icons=[
    [/hundefutter|katzenfutter|tierfutter|katzenstreu/,'🐾'],[/toilettenpapier|küchenrolle|taschentuch/,'🧻'],[/müllbeutel|müllsack/,'🗑️'],[/zahnbürste|zahnpasta/,'🪥'],[/spülmittel|waschmittel|reiniger|shampoo|seife|putzmittel/,'🧴'],
    [/orangensaft|apfelsaft|saft|limonade|getränk|(?:^|[^a-z])cola(?:$|[^a-z])/,'🥤'],[/wassermelone/,'🍉'],[/wasser|sprudel/,'💧'],[/(?:^|[^a-z])bier(?:$|[^a-z])|(?:weiß|weiss|dunkel|malz|weizen)bier\b/,'🍺'],[/(?:^|[^a-z])wein(?:$|[^a-z])|(?:rot|weiß|weiss|rosé|rose|glüh|schaum)wein\b/,'🍷'],[/kaffee/,'☕'],[/tee/,'🫖'],
    [/tomatenmark|tomatensoße|tomatensauce|passierte tomaten|gehackte tomaten|tomaten aus der dose|ketchup/,'🥫'],[/brühe|fond|sauce|soße/,'🥣'],
    [/paprikapulver|curry|kurkuma|kreuzkümmel|kümmel|zimt|gewürz|salz|pfeffer|muskat|chiliflocken|chilipulver/,'🧂'],[/honig/,'🍯'],[/marmelade/,'🍓'],[/schokolade|kakao/,'🍫'],[/zucker|bonbon/,'🍬'],
    [/suppenhuhn|huhn|hühn|hähnchen|chicken|pute|entenbrust|entenschenkel/,'🍗'],[/garnel|shrimp/,'🦐'],[/fisch|lachs|forelle|thunfisch|kabeljau|seelachs|sardell/,'🐟'],[/wurst|würstchen|salami/,'🌭'],[/prosciutto|speck|bacon|schinken/,'🥓'],[/hackfleisch|fleisch|rind|schwein|lamm/,'🥩'],
    [/frischkäse|käse|mozzarella|feta|parmesan|gouda|cheddar|ricotta|mascarpone|halloumi/,'🧀'],[/milch/,'🥛'],[/joghurt|schmand|quark|sauerrahm|sahne|crème|creme/,'🥣'],[/(^|[\s-])ei(?:er)?($|[\s-])|freilandei|bioei/,'🥚'],[/butter/,'🧈'],
    [/erdbeer/,'🍓'],[/himbeer|blaubeer|brombeer|heidelbeer|beere/,'🫐'],[/apfel|äpfel/,'🍎'],[/birne/,'🍐'],[/banane/,'🍌'],[/orange|mandarine/,'🍊'],[/zitrone|limette/,'🍋'],[/traube/,'🍇'],[/mango/,'🥭'],[/melone/,'🍈'],[/pfirsich|aprikose/,'🍑'],[/kirsche/,'🍒'],[/kiwi/,'🥝'],[/ananas/,'🍍'],
    [/paprika/,'🫑'],[/karotte|möhre/,'🥕'],[/brokkoli/,'🥦'],[/tomat/,'🍅'],[/gurke|zucchini/,'🥒'],[/zwiebel|lauch|schalotte/,'🧅'],[/knoblauch/,'🧄'],[/avocado/,'🥑'],[/kartoffel|pommes/,'🥔'],[/aubergine/,'🍆'],[/mais/,'🌽'],[/pilz|champignon|shiitake/,'🍄'],[/salat|sellerie|spinat|kohl|rucola|mangold/,'🥬'],[/mungobohnensprossen|sojasprossen/,'🌱'],[/bohnenkraut/,'🌿'],[/tofu|erbsen|bohnen|linsen|kichererbsen/,'🫘'],[/ingwer/,'🫚'],[/chili/,'🌶️'],
    [/pelmeni|knödel|dumpling/,'🥟'],[/reisnudel|nudel|ramen/,'🍜'],[/spaghetti|pasta|penne|fusilli|makkaroni/,'🍝'],[/reis/,'🍚'],[/brot|brötchen|baguette|toast|wrap|teig/,'🥖'],[/mehl|getreide|hafer|couscous|bulgur|buchweizen/,'🌾'],[/sonnenblumenöl/,'🌻'],[/olivenöl/,'🫗'],[/oliven/,'🫒'],[/sesamöl/,'🥜'],[/rapsöl/,'🌼'],[/öl|essig/,'🫗'],[/nuss|nüsse|mandel|cashew|kerne|samen|sesam/,'🥜'],[/petersilie|basilikum|thymian|rosmarin|kräuter|schnittlauch|koriander|dill|oregano|majoran|lorbeer/,'🌿'],[/dose|konserve/,'🥫']
  ];
  return icons.find(([pattern])=>pattern.test(value))?.[1]||'🛒';
}
function updateShoppingNavCount(counts=shoppingListItems().counts){
  const openCount=[...counts].filter(([key,item])=>!shoppingListItemChecked(key,item)).length;
  $('#shopping-nav-count').textContent=openCount;
  $('#shopping-nav-count').parentElement.setAttribute('aria-label',`Einkaufszettel, ${openCount} offene Artikel`);
}
function syncShoppingDoneDisclosure(){
  const section=$('#shopping-done-section'),toggle=$('#shopping-done-toggle');
  if(!section||!toggle)return;
  const hasItems=Boolean($('#shopping-done .shopping-tile'));
  if(!hasItems)shoppingDoneExpanded=false;
  const expanded=shoppingDoneExpanded;
  section.classList.toggle('is-expanded',expanded);
  section.classList.toggle('has-items',hasItems);
  toggle.setAttribute('aria-expanded',String(expanded));
}
function plannedShoppingItems(meals,hiddenByWeek){
  if(typeof window!=='undefined'&&window.WochentischCookingPlan)return window.WochentischCookingPlan.demand(meals,hiddenByWeek);
  const items=new Map();
  for(const {dish,weekKey} of meals){
    const seen=new Set();
    for(const raw of dish.ingredients||[]){
      const name=normalizeIngredient(raw),key=manualItemKey(name);
      if(!key||seen.has(key))continue;
      seen.add(key);
      if(!items.has(key))items.set(key,{name,dishes:new Set(),manual:false,weekKeys:new Set(),plannedQuantity:0});
      const item=items.get(key);
      item.dishes.add(dish.name);
      item.weekKeys.add(weekKey);
      if(!hiddenByWeek[weekKey]?.includes(key))item.plannedQuantity++;
    }
  }
  return items;
}
function revealShoppingEditorField(input){
  if(document.activeElement===input)input.scrollIntoView({block:'nearest',inline:'nearest'});
}
function focusShoppingEditButton(key){
  const button=[...document.querySelectorAll('.shopping-edit-button')].find(candidate=>candidate.dataset.ingredient===key);
  button?.focus({preventScroll:true});
  button?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function shoppingManualFields(name,quantity,canEditName,additional){
  const fields=document.createElement('div');
  fields.className='shopping-manual-fields';
  const addField=(title,value,type)=>{
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=title;
    input.type=type;
    input.defaultValue=value;
    input.required=true;
    label.append(input);
    fields.append(label);
    return input;
  };
  let nameInput=null,quantityInput=null;
  if(canEditName){
    nameInput=addField('Artikel',name,'text');
    nameInput.maxLength=80;
    nameInput.autocomplete='off';
    nameInput.addEventListener('input',()=>nameInput.setCustomValidity(''));
  }
  if(quantity){
    const number=quantity.amount.toLocaleString('de-DE',{maximumFractionDigits:20,useGrouping:false});
    const unit=shoppingAmountUnit(quantity.amount,quantity.unit);
    const title=additional?'Zusätzliche Menge':'Menge';
    quantityInput=addField(title,additional&&!quantity.explicit?'':`${number} ${unit}`,'text');
    quantityInput.required=!additional;
    quantityInput.placeholder=additional?'z. B. 500 g':'';
    quantityInput.autocomplete='off';
    quantityInput.addEventListener('input',()=>quantityInput.setCustomValidity(''));
  }
  return {fields,nameInput,quantityInput};
}
function renameShoppingItem(key,name,manualWeeks,plannedWeeks){
  const nextKey=manualItemKey(name);
  for(const week of manualWeeks){
    state.manualShoppingItems[week]=state.manualShoppingItems[week].map(item=>manualItemKey(item)===key?name:item);
    if(nextKey===key)continue;
    if(shoppingItemChecked(week,key)){
      state.shoppingChecks[week][nextKey]=true;
      if(!plannedWeeks.has(week))delete state.shoppingChecks[week][key];
    }else if(state.shoppingChecks[week]){
      delete state.shoppingChecks[week][nextKey];
    }
  }
  if(nextKey===key)return;
  if(Object.hasOwn(state.shoppingQuantities||{},key)){
    state.shoppingQuantities[nextKey]=state.shoppingQuantities[key];
    const stillUsed=plannedWeeks.size||Object.values(state.manualShoppingItems).some(items=>items.some(item=>manualItemKey(item)===key));
    if(!stillUsed)delete state.shoppingQuantities[key];
  }else delete state.shoppingQuantities?.[nextKey];
}
function attachShoppingEditor(shell,item,recipe,quantity,context){
  const {name,manualName}=item,key=manualItemKey(name);
  if(!recipe&&!manualName&&quantity===null)return;
  const editable=Boolean(manualName||quantity||recipe?.editable);
  const edit=document.createElement('button'),form=document.createElement('form');
  edit.className='shopping-edit-button';
  edit.type='button';
  edit.dataset.ingredient=key;
  const title=editable?`${name} bearbeiten`:`Mengenangaben für ${name}`;
  edit.setAttribute('aria-label',title);
  edit.setAttribute('aria-expanded','false');
  edit.setAttribute('aria-controls',`shopping-row-editor-${context.index}`);
  edit.innerHTML=`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${editable?'<path d="m15 5 4 4M4 20l4-.8L20 7.2 16.8 4 4.8 16z"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>'}</svg>`;
  form.id=`shopping-row-editor-${context.index}`;
  form.className='shopping-row-editor';
  form.setAttribute('aria-label',title);
  form.hidden=true;
  const {fields,nameInput,quantityInput}=shoppingManualFields(manualName||name,quantity,Boolean(manualName),Boolean(recipe?.label));
  if(fields.childElementCount)form.append(fields);
  if(recipe)form.append(recipe.fields);
  const actions=document.createElement('div'),cancel=document.createElement('button');
  actions.className='shopping-editor-actions';
  const remove=document.createElement('button');
  remove.type='button';
  remove.className='text-button shopping-editor-remove';
  remove.textContent='Entfernen';
  remove.addEventListener('click',context.remove);
  cancel.type='button';
  cancel.className='secondary-button';
  cancel.textContent=editable?'Abbrechen':'Schließen';
  actions.append(remove,cancel);
  if(editable){
    const submit=document.createElement('button');
    submit.type='submit';
    submit.className='primary-button';
    submit.textContent='Speichern';
    actions.append(submit);
  }
  form.append(actions);
  const close=({restoreFocus=true}={})=>{
    if(form.hidden)return;
    form.hidden=true;
    form.reset();
    form.querySelectorAll('input').forEach(input=>input.setCustomValidity(''));
    edit.setAttribute('aria-expanded','false');
    if(restoreFocus)edit.focus({preventScroll:true});
  };
  edit.addEventListener('click',()=>{
    if(!form.hidden){close();return}
    document.querySelector('.shopping-edit-button[aria-expanded="true"]')?.click();
    form.hidden=false;
    edit.setAttribute('aria-expanded','true');
    if(nameInput||quantityInput)(nameInput||quantityInput).focus({preventScroll:true});
    form.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  cancel.addEventListener('click',()=>close());
  form.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();close()}
  });
  form.addEventListener('focusin',event=>{
    if(event.target.matches('input'))revealShoppingEditorField(event.target);
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const draft=nameInput?window.WochentischRecipes.parseShoppingItem(nameInput.value):{name};
    const nextName=draft.name,nextKey=manualItemKey(nextName);
    const quantityChanged=quantityInput&&quantityInput.value.trim()!==quantityInput.defaultValue;
    const nextQuantity=draft.quantity||(quantityChanged&&window.WochentischRecipes.parseShoppingAmount(quantityInput.value,quantity.unit));
    const manualWeeks=context.weekKeys.filter(week=>(state.manualShoppingItems[week]||[]).some(item=>manualItemKey(item)===key));
    if(nameInput&&!manualWeeks.length){renderShoppingList();return}
    if(nameInput&&(!nextKey||nextKey!==key&&context.itemKeys.has(nextKey))){
      nameInput.setCustomValidity(nextKey?'Dieser Artikel steht bereits auf dem Einkaufszettel.':'Gib einen Artikelnamen ein.');
      nameInput.reportValidity();
      return;
    }
    if(quantityChanged&&!nextQuantity&&(quantityInput.required||quantityInput.value.trim())){
      quantityInput.setCustomValidity('Gib eine Menge ein, zum Beispiel 500 g, 250 ml oder 2 Stk.');
      quantityInput.reportValidity();
      return;
    }
    if(nameInput&&nextName!==manualName)renameShoppingItem(key,nextName,manualWeeks,context.plannedWeeks);
    if(nextQuantity){
      state.shoppingQuantities??=Object.create(null);
      state.shoppingQuantities[nextKey]=nextQuantity;
    }else if(quantityChanged)delete state.shoppingQuantities?.[nextKey];
    recipe?.apply();
    save();
    renderShoppingList();
    focusShoppingEditButton(nextKey);
  });
  shell.querySelector('.shopping-swipe-content').append(edit);
  shell.append(form);
  return close;
}
function updateShoppingSummaryCount(){
  const open=$('#shopping-open'),checked=open.querySelectorAll('.shopping-tile.is-checked').length;
  const remaining=open.querySelectorAll('.shopping-tile').length-checked;
  $('#shopping-open-count').textContent=`${remaining} offen · ${checked} erledigt`;
  if(typeof updateShoppingCheckedVisibility==='function')updateShoppingCheckedVisibility(open,remaining,checked);
}
function shoppingListItems(start){
  const days=planDaysInRange(start,window.WochentischCookingPlan.normalizeEntries(state));
  const weekKeys=[...new Set(days.map(item=>item.weekKey))];
  const selected=days.flatMap(({entries,weekKey,day})=>day.map((id,position)=>({
    dish:state.dishes.find(d=>d.id===id),weekKey,entry:entries[position]
  })).filter(item=>item.dish));
  state.shoppingChecks??={};state.hiddenShoppingItems??={};state.manualShoppingItems??={};
  // A hidden planned ingredient can still have a manual entry in the same week.
  const counts=plannedShoppingItems(selected,state.hiddenShoppingItems);
  for(const item of counts.values())item.plannedWeeks=new Set(item.weekKeys);
  const plannedWeeksByItem=new Map();
  for(const {dish,weekKey} of selected)for(const ingredient of dish.ingredients||[]){
    const key=manualItemKey(ingredient);
    if(!plannedWeeksByItem.has(key))plannedWeeksByItem.set(key,new Set());
    plannedWeeksByItem.get(key).add(weekKey);
  }
  const editableItemKeys=new Set(plannedWeeksByItem.keys());
  for(const weekKey of weekKeys)for(const rawName of state.manualShoppingItems[weekKey]||[]){
    const name=normalizeManualItem(rawName),key=manualItemKey(name);
    if(!key)continue;
    editableItemKeys.add(key);
    if(!counts.has(key))counts.set(key,{name,dishes:new Set(),weekKeys:new Set()});
    const item=counts.get(key);
    item.manual=true;
    item.manualName??=name;
    item.weekKeys.add(weekKey);
  }
  return {counts,weekKeys,selected,plannedWeeksByItem,editableItemKeys};
}
function shoppingListItemChecked(key,item){
  return [...item.weekKeys].every(week=>shoppingItemChecked(week,key));
}
function shoppingLabels(item){
  const key=manualItemKey(item.name),manual=item.manual;
  const recipe=item.amounts?.size||item.unknown?.size?shoppingRecipeQuantity(item):null;
  const storedQuantity=state.shoppingQuantities?.[key],explicit=Boolean(storedQuantity?.unit);
  const quantity=manual||!recipe?{
    amount:explicit?storedQuantity.amount:Math.max(0.001,Number(storedQuantity)||item.plannedQuantity||1),
    unit:explicit?storedQuantity.unit:'Stück',explicit
  }:null;
  const manualLabel=quantity&&(!recipe?.label||explicit)?shoppingAmountLabel(quantity.amount,quantity.unit):'';
  const amountLabel=[recipe?.label,manualLabel].filter(Boolean).join(' + ');
  return {recipe,quantity,amountLabel};
}
function changeShoppingCheck(item){
  const {name}=item,checkKey=manualItemKey(name),relevantWeeks=[...item.weekKeys];
  const availableWeeks=relevantWeeks.filter(week=>!state.hiddenShoppingItems[week]?.includes(checkKey)||
    state.manualShoppingItems[week]?.some(name=>manualItemKey(name)===checkKey));
  if(!availableWeeks.length)return;
  const changedWeeks=availableWeeks.filter(week=>!shoppingItemChecked(week,checkKey));
  const checking=changedWeeks.length>0,quantity=state.shoppingQuantities?.[checkKey];
  for(const week of availableWeeks){
    state.shoppingChecks[week]??=Object.create(null);
    if(checking)state.shoppingChecks[week][checkKey]=true;
    else delete state.shoppingChecks[week][checkKey];
    if(!Object.keys(state.shoppingChecks[week]).length)delete state.shoppingChecks[week];
  }
  if(!checking&&pendingShoppingCheckUndo?.key===checkKey)pendingShoppingCheckUndo=null;
  return {checking,changedWeeks,quantity};
}
function renderShoppingListContent(){
  const {counts,weekKeys,selected,plannedWeeksByItem,editableItemKeys}=shoppingListItems();
  document.querySelectorAll('.shopping-tile').forEach(tile=>tile._disposeAssociation?.());
  $('#shopping-period').textContent=formatRange(rangeStart());
  let editorIndex=0;
  const hasHiddenShoppingItems=selected.some(({dish,weekKey})=>(dish.ingredients||[]).some(name=>state.hiddenShoppingItems[weekKey]?.includes(manualItemKey(name))))||weekKeys.some(weekKey=>cleanHiddenShoppingItems(state.hiddenShoppingItems[weekKey]).length>0);
  const visibleItems=[...counts.values()].filter(item=>!shoppingManualOnly||item.manual);
  const open=$('#shopping-open'),done=$('#shopping-done'),empty=$('#shopping-empty');open.replaceChildren();done.replaceChildren();empty.classList.toggle('hidden',visibleItems.length>0);empty.textContent=shoppingManualOnly?'Keine manuell hinzugefügten Artikel.':hasHiddenShoppingItems?'Die Einkaufsliste ist leer. Du kannst oben neue Artikel hinzufügen.':selected.length?'Für die geplanten Gerichte sind keine Zutaten eingetragen.':'Für diese 7 Tage sind keine Gerichte geplant. Du kannst oben eigene Artikel hinzufügen.';
  const {shoppingCategory,shoppingCategories}=window.WochentischIngredients,grouped=new Map();
  for(const item of visibleItems){const category=shoppingCategory(item.name);if(!grouped.has(category))grouped.set(category,[]);grouped.get(category).push(item)}
  for(const category of shoppingCategories){const items=grouped.get(category);if(!items?.length)continue;for(const container of [open,done]){const categoryItems=items.filter(item=>shoppingListItemChecked(manualItemKey(item.name),item)===(container===done));if(!categoryItems.length)continue;const heading=document.createElement('h3');heading.className='shopping-category-title';heading.textContent=category;container.append(heading);
    for(const item of categoryItems.sort((a,b)=>a.name.localeCompare(b.name,'de'))){const {name,dishes,manual}=item,key=manualItemKey(name),checkKey=key,checked=container===done,shell=document.createElement('div'),tile=document.createElement('button');shell.className='shopping-tile-shell';tile.type='button';tile.className=`shopping-tile${checked?' is-checked':''}`;tile.setAttribute('aria-pressed',String(checked));tile.dataset.ingredient=key;tile.dataset.name=name;tile.innerHTML=`<span class="shopping-tile-icon" aria-hidden="true">${ingredientIcon(name)}</span><span class="shopping-tile-copy"><strong><span class="shopping-strike"></span></strong><small></small></span>${checked?'<span class="shopping-tile-status" aria-label="Eingekauft">✓</span>':''}`;tile.querySelector('.shopping-strike').textContent=name;tile.querySelector('small').textContent=[dishes.size?[...dishes].join(', '):'',manual?'Manuelle Eingabe':''].filter(Boolean).join(' · ')||'Keinem Gericht zugeordnet';
      const mealHint=document.createElement('div');mealHint.className='shopping-tile-meal-hint';mealHint.setAttribute('role','status');const mealLabels=[...dishes].map(dishName=>{const meal=selected.find(({dish})=>dish.name===dishName)?.dish;return `${meal?.emoji||emojiMap[meal?.ingredient]||'🍽️'} ${dishName}`});const hintLabels=mealLabels.length?mealLabels:manual?['Keinem Gericht zugeordnet']:[];mealHint.textContent=hintLabels.join(', ');
      const plannedWeeks=plannedWeeksByItem.get(key)||new Set();
      const remove=event=>removeShoppingItem(item,event.detail===0);
      shell.append(shoppingSwipeRow(tile,name,remove),mealHint);
      let pointerStart=null,wasScroll=false;
      tile.addEventListener('pointerdown',event=>{pointerStart={x:event.clientX,y:event.clientY};wasScroll=false});
      tile.addEventListener('pointermove',event=>{if(pointerStart&&Math.hypot(event.clientX-pointerStart.x,event.clientY-pointerStart.y)>8)wasScroll=true});
      tile.addEventListener('pointercancel',()=>{pointerStart=null;wasScroll=true});
      if(typeof wireShoppingAssociation==='function')wireShoppingAssociation(tile,hintLabels);
      tile.addEventListener('click',event=>{
        if(wasScroll&&event.detail){event.preventDefault();wasScroll=false;return}
        pointerStart=null;
        const change=changeShoppingCheck(item);
        if(!change)return;
        const {checking,changedWeeks,quantity}=change;
        if(checking)closeEditor?.({restoreFocus:false});
        tile.classList.toggle('is-checked',checking);
        tile.setAttribute('aria-pressed',String(checking));
        updateShoppingSummaryCount();
        updateShoppingNavCount(counts);
        save();
        renderedShoppingSnapshot=shoppingStateForView(state);
        if(checking)offerShoppingCheckUndo({key:checkKey,name,changedWeeks,quantity,scope:authScope,householdId:currentHouseholdId});
      });
      const {recipe,quantity,amountLabel}=shoppingLabels(item);
      if(amountLabel){
        const heading=tile.querySelector('.shopping-strike'),amount=document.createElement('span');
        amount.className='shopping-inline-amount';
        amount.textContent=amountLabel;
        heading.append(' ',amount);
      }
      const closeEditor=attachShoppingEditor(shell,item,recipe,quantity,{
        weekKeys,itemKeys:editableItemKeys,plannedWeeks,index:editorIndex++,remove
      });
      container.append(shell);
    }
  }}
  $('#shopping-done-count').textContent=`(${done.querySelectorAll('.shopping-tile').length})`;syncShoppingDoneDisclosure();if(typeof enhanceShoppingList==='function')enhanceShoppingList();updateShoppingSummaryCount();updateShoppingNavCount(counts)
}
function renderShoppingList(){renderShoppingListContent();globalThis.ShoppingTrip?.refresh();renderedShoppingSnapshot=shoppingStateForView(state)}
function openShoppingList(){$('#shopping-add-status').hidden=true;setView('shopping');renderShoppingList()}
function removeShoppingItemSources(key,item,source){
  const removed=[];
  for(const week of item.weekKeys){
    const names=state.manualShoppingItems[week]||[];
    const manual=names.find(name=>manualItemKey(name)===key);
    const planned=Boolean(item.plannedWeeks?.has(week));
    const removeManual=manual&&source!=='planned';
    const hidePlanned=planned&&source!=='manual';
    if(!removeManual&&!hidePlanned)continue;
    const clearCheck=(!manual||removeManual)&&(!planned||hidePlanned);
    const checked=clearCheck&&shoppingItemChecked(week,key);
    removed.push({week,key,manual:removeManual?manual:undefined,hidePlanned,checked});
    if(removeManual){
      const remaining=names.filter(name=>manualItemKey(name)!==key);
      if(remaining.length)state.manualShoppingItems[week]=remaining;
      else delete state.manualShoppingItems[week];
    }
    if(hidePlanned)state.hiddenShoppingItems[week]=cleanHiddenShoppingItems([...(state.hiddenShoppingItems[week]||[]),key]);
    if(clearCheck){
      const checks=state.shoppingChecks[week]||{};
      delete checks[key];
      delete checks[`manual:${key}`];
      if(!Object.keys(checks).length)delete state.shoppingChecks[week];
    }
  }
  if(removed.length&&pendingShoppingCheckUndo?.key===key)pendingShoppingCheckUndo=null;
  return removed;
}
function restoreShoppingItemSources(removed){
  let restored=false;
  for(const {week,key,manual,hidePlanned,checked} of removed){
    const hidden=state.hiddenShoppingItems[week];
    const restorePlanned=hidePlanned&&hidden?.includes(key);
    const restoreManual=manual&&!state.manualShoppingItems[week]?.some(name=>manualItemKey(name)===key);
    if(restoreManual)(state.manualShoppingItems[week]??=[]).push(manual);
    if(restorePlanned){
      const remaining=hidden.filter(name=>name!==key);
      if(remaining.length)state.hiddenShoppingItems[week]=remaining;
      else delete state.hiddenShoppingItems[week];
    }
    if(!restoreManual&&!restorePlanned)continue;
    if(checked&&(!hidePlanned||restorePlanned))(state.shoppingChecks[week]??=Object.create(null))[key]=true;
    restored=true;
  }
  return restored;
}
function removeShoppingItem(item,restoreFocus){
  const {name}=item,key=manualItemKey(name);
  const removed=removeShoppingItemSources(key,item,'all');
  if(!removed.length)return;
  const tiles=[...document.querySelectorAll('#shopping-open .shopping-tile')];
  const index=tiles.findIndex(tile=>tile.dataset.ingredient===key);
  save();
  renderShoppingList();
  if(restoreFocus){
    const remaining=[...document.querySelectorAll('#shopping-open .shopping-tile')];
    (remaining[Math.min(index,remaining.length-1)]||$('#shopping-add-form button[type="submit"]')).focus();
  }
  const scope=authScope,householdId=currentHouseholdId;
  showToast(`${name} entfernt.`,{
    actionLabel:'Rückgängig',
    duration:10000,
    onAction:()=>{
      if(scope!==authScope||householdId!==currentHouseholdId)return;
      if(!restoreShoppingItemSources(removed))return;
      save();
      if(savedView()==='shopping')renderShoppingList();
      else updateShoppingNavCount();
      showToast(`${name} ist wieder auf der Liste.`);
    }
  });
}
const shoppingCheckUndoDuration=10000;
let pendingShoppingCheckUndo=null;

function offerShoppingCheckUndo(details){
  if($('#shopping-view').classList.contains('hidden'))return;
  const action={...details,expiresAt:Date.now()+shoppingCheckUndoDuration};
  pendingShoppingCheckUndo=action;
  showToast(`${action.name} abgehakt.`,{
    actionLabel:'Rückgängig',
    duration:shoppingCheckUndoDuration,
    onAction:()=>undoShoppingCheck(action)
  });
}
function undoShoppingCheck(action){
  if(action!==pendingShoppingCheckUndo||Date.now()>=action.expiresAt||action.scope!==authScope||action.householdId!==currentHouseholdId)return;
  if($('#shopping-view').classList.contains('hidden'))return;
  if(!action.changedWeeks.every(week=>shoppingItemChecked(week,action.key)&&(!state.hiddenShoppingItems?.[week]?.includes(action.key)||
    state.manualShoppingItems?.[week]?.some(name=>manualItemKey(name)===action.key))))return;
  pendingShoppingCheckUndo=null;
  for(const week of action.changedWeeks){
    const checks=state.shoppingChecks[week];
    delete checks[action.key];
    if(!Object.keys(checks).length)delete state.shoppingChecks[week];
  }
  if(action.quantity!==undefined&&state.shoppingQuantities?.[action.key]===undefined){
    state.shoppingQuantities??=Object.create(null);
    state.shoppingQuantities[action.key]=action.quantity;
  }
  save();renderShoppingList();
  showToast(`${action.name} ist wieder auf der Liste.`);
}
let shoppingHistoryLoad=0;
function shoppingClearHistoryPrefix(householdId){
  return `shopping-clear:${currentUserId}:${householdId}:`;
}
async function pendingShoppingClearHistory(householdId){
  if(!offlineStoreReady||!currentUserId||!householdId)return [];
  const store=window.WochentischStore;
  const keys=await store.getKeys('records',shoppingClearHistoryPrefix(householdId));
  const events=await Promise.all(keys.map(async key=>({key,args:await store.get('records',key)})));
  return events.filter(({args})=>args);
}
async function syncShoppingClearHistory(scope,householdId){
  await offlineStoreWriteQueue;
  if(scope!==authScope||householdId!==currentHouseholdId)return;
  for(const {key,args} of await pendingShoppingClearHistory(householdId)){
    if(scope!==authScope||householdId!==currentHouseholdId)return;
    const {error}=await authClient.rpc('record_shopping_clear',args);
    if(error){
      if(error.code==='PGRST202')return;
      throw error;
    }
    await window.WochentischStore.remove('records',key);
  }
}
async function openShoppingHistory(){
  const dialog=$('#shopping-history-dialog'),status=$('#shopping-history-status'),list=$('#shopping-history-list');
  const load=++shoppingHistoryLoad,scope=authScope,householdId=currentHouseholdId||cookingHouseholdScopeId;
  list.replaceChildren();
  status.textContent='Wird geladen …';
  dialog.showModal();
  $('#shopping-history-title').focus({preventScroll:true});
  const weeks=[...new Set(rangeDates().map(date=>keyFor(mondayFor(date))))];
  const local=await offlineStoreWriteQueue.then(()=>pendingShoppingClearHistory(householdId)).catch(()=>[]);
  const stillOpen=()=>dialog.open&&load===shoppingHistoryLoad&&scope===authScope&&householdId===(currentHouseholdId||cookingHouseholdScopeId);
  if(!stillOpen())return;
  let data=[],message='Verlauf gerade nicht verfügbar.';
  if(!navigator.onLine)message='Der Haushaltsverlauf ist offline nicht verfügbar.';
  else if(authClient&&currentHouseholdId){
    const args={p_household_id:householdId,p_weeks:weeks};
    let result=await authClient.rpc('read_shopping_history_v2',args);
    if(result.error?.code==='PGRST202')result=await authClient.rpc('read_shopping_history',args);
    if(!stillOpen())return;
    if(!result.error){data=result.data||[];message=''}
  }
  const synced=new Set(data.map(entry=>entry.event_id));
  const pending=local.filter(({args})=>!synced.has(args.p_request_id)&&args.p_weeks.some(week=>weeks.includes(week)))
    .map(({args})=>({actor_id:currentUserId,added_at:args.p_cleared_at,clear_scope:args.p_scope,include_checked:args.p_include_checked}));
  const entries=[...pending,...data].sort((a,b)=>Date.parse(b.added_at)-Date.parse(a.added_at)).slice(0,30);
  status.textContent=message||(entries.length?'':'Noch keine Aktivitäten.');
  const groups=[];
  for(const entry of entries){
    const date=new Date(entry.added_at),previous=groups.at(-1);
    if(!entry.clear_scope&&previous&&!previous.clearScope&&previous.actorId===entry.actor_id&&previous.date-date<=5*60*1000)previous.items.push(...entry.items);
    else groups.push({actorId:entry.actor_id,actorName:entry.actor_name,date,items:[...(entry.items||[])],clearScope:entry.clear_scope,includeChecked:entry.include_checked});
  }
  const formatDate=new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'short'});
  const clearLabels={manual:'manuelle Artikel',planned:'Artikel aus dem Wochenplan',all:'alle Artikel'};
  for(const {actorId,actorName,date,items,clearScope,includeChecked} of groups){
    const row=document.createElement('li'),title=document.createElement('strong');
    const time=document.createElement('time');
    const who=actorId===currentUserId?'Du hast':`${actorName||'Haushaltsmitglied'} hat`;
    title.textContent=clearScope
      ?`${who} ${includeChecked?clearLabels[clearScope]:clearScope==='all'?'alle offenen Artikel':`offene ${clearLabels[clearScope]}`} von der Liste entfernt`
      :`${who} ${items.length} Artikel hinzugefügt`;
    time.dateTime=date.toISOString();
    time.textContent=formatDate.format(date);
    row.append(title,time);
    if(items.length){
      const names=document.createElement('p');
      names.textContent=items.join(', ');
      row.append(names);
    }
    list.append(row);
  }
}
function clearShoppingList(source,includeChecked){
  const {counts}=shoppingListItems(),removed=[];
  for(const [key,item] of counts){
    if(!includeChecked&&shoppingListItemChecked(key,item))continue;
    removed.push(...removeShoppingItemSources(key,item,source));
  }
  if(!removed.length){showToast('Keine Artikel in dieser Auswahl.');return}
  const householdId=currentHouseholdId||cookingHouseholdScopeId;
  if(currentUserId&&householdId&&offlineStoreReady){
    const requestId=newId();
    enqueueOfflineStoreWrite('records',shoppingClearHistoryPrefix(householdId)+requestId,{
      p_household_id:householdId,p_request_id:requestId,p_scope:source,p_include_checked:includeChecked,
      p_weeks:[...new Set(removed.map(({week})=>week))],p_cleared_at:new Date().toISOString()
    });
  }
  save();renderShoppingList();
  showToast('Artikel entfernt.',{actionLabel:'Rückgängig',duration:6500,onAction:()=>{
    if(!restoreShoppingItemSources(removed))return;
    save();renderShoppingList();showToast('Artikel wiederhergestellt.');
  }});
}
function reopenShoppingIngredients(date,dish){
  const weekKey=keyFor(mondayFor(date)),keys=[...new Set(cleanIngredients(dish?.ingredients).map(manualItemKey).filter(Boolean))];
  if(!keys.length)return;
  const reopened=new Set(keys);
  state.hiddenShoppingItems??={};
  const hidden=cleanHiddenShoppingItems(state.hiddenShoppingItems[weekKey]).filter(key=>!reopened.has(key));
  if(hidden.length)state.hiddenShoppingItems[weekKey]=hidden;else delete state.hiddenShoppingItems[weekKey];
  state.shoppingChecks??={};
  const checks=state.shoppingChecks[weekKey]||{};
  keys.forEach(key=>{delete checks[key];delete checks[`manual:${key}`]});
  if(Object.keys(checks).length)state.shoppingChecks[weekKey]=checks;else delete state.shoppingChecks[weekKey];
}
function selectedRecipeType(group){return group.querySelector('[aria-pressed="true"]')?.dataset.type||'meal'}
function setRecipeTypeFilter(group,type){group.querySelectorAll('button[data-type]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.type===type)))}
let chooseDishDay=null,chooseDishDateKey=null,chooseDishOpener=null,restPreviewSnapshot=null;
const restConfirmPreferenceKey='wochentisch-skip-rest-confirmation';
function skipRestConfirmation(){try{return localStorage.getItem(restConfirmPreferenceKey)==='true'}catch(error){return false}}
function formatChooserDate(date){return date.toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})}
function randomDayDishes(date){
  const plannedIds=planForDate(date);
  const candidates=collectionDishes().filter(dish=>dish.type!=='baking'&&!plannedIds.includes(dish.id));
  if(candidates.length<2)return candidates;

  const dishesById=new Map(state.dishes.map(dish=>[dish.id,dish]));
  const nearbyMeals=[-2,-1,1,2].flatMap(offset=>{
    const day=new Date(date);
    day.setDate(day.getDate()+offset);
    const leftovers=window.WochentischCookingPlan.restsAt(state,keyFor(day));
    const ids=new Set([...planForDate(day),...leftovers.map(entry=>entry.dishId)]);
    const weight=Math.abs(offset)===1?6:2;
    return [...ids].map(id=>dishesById.get(id)).filter(dish=>dish&&dish.type!=='baking').map(dish=>({dish,weight}));
  });
  if(!nearbyMeals.length)return candidates;

  const overlap=planningIngredientOverlap([...candidates,...nearbyMeals.map(meal=>meal.dish)],
    name=>ingredientKey(['Reis','Pasta'].find(group=>ingredientMatches(group,name))||name));
  let lowestScore=Infinity;
  const best=[];
  for(const dish of candidates){
    const score=nearbyMeals.reduce((sum,meal)=>sum+(overlap(dish,meal.dish)+(dish.id===meal.dish.id?3:0))*meal.weight,0);
    if(score>lowestScore)continue;
    if(score<lowestScore){best.length=0;lowestScore=score}
    best.push(dish);
  }
  return best;
}
function planDayDish(date,dish,{trial=false,onError}={}){
  const model=window.WochentischCookingPlan,dateKey=keyFor(date);
  const insert=()=>{
    const options=householdPlanningDefaults();
    const draft=trial?{...state,dishes:[...state.dishes,dish]}:state;
    if(!draft.dishes.some(item=>item.id===dish.id))throw new Error('Dieses Gericht ist inzwischen nicht mehr verfügbar.');
    return model.add(draft,dish.id,dateKey,model.dailyPortions(options,dish),1,newId());
  };
  return commitCookingChange(insert,trial?'Probegericht eingeplant.':'Gericht eingeplant.',{
    trialDishId:trial?dish.id:undefined,shopping:{date,dish},onError
  });
}
function renderRestConfirmation({forceConfirm=false}={}){
  const dates=rangeDates(),index=dates.findIndex(date=>keyFor(date)===chooseDishDateKey);if(index<0){$('#choose-dialog').close();showToast('Der ausgewählte Tag ist nicht mehr im sichtbaren Zeitraum. Bitte erneut auswählen.');return}chooseDishDay=index;
  const before=snapshotPlanDays(dates),selected=before.days[index],preview=$('#choose-rest-preview'),confirm=$('#choose-rest-confirm');
  restPreviewSnapshot=before;
  if(selected.meals.length&&!forceConfirm&&skipRestConfirmation()){$('#choose-dialog').close();markRestDay(index);return}
  if(!selected.meals.length&&!forceConfirm){setRestDay(selected.date,true);save();const after=capturePlanDays(dates);$('#choose-dialog').close();renderCalendar();showToast('Als Reste markiert.',{actionLabel:'Rückgängig',duration:6500,onAction:()=>undoRestInsertion(before,after,index,index)});return}
  preview.textContent=selected.meals.length?'Die folgenden Kochblöcke rücken einen Tag weiter, auch über diese Ansicht hinaus. Fixierte Gerichte bleiben geschützt.':'Der Tag ist inzwischen frei. Nur Reste werden eingetragen.';
  $('#choose-rest-commit').textContent=selected.meals.length?'Reste eintragen und Plan verschieben':'Reste eintragen';
  $('#choose-more-options').hidden=true;$('#choose-plan-options').hidden=true;$('#choose-rest-action').hidden=true;$('#choose-rest-confirm').hidden=false;$('#choose-dish-type').hidden=true;$('#choose-dish-search').parentElement.hidden=true;$('#choose-dish-list').hidden=true;
  $('#choose-day-actions').hidden=true;
  $('#choose-rest-commit').focus({preventScroll:true});
}
function chooseDish(day){
  chooseDishDay=Number(day);chooseDishDateKey=keyFor(rangeDates()[day]);chooseDishOpener=document.activeElement;restPreviewSnapshot=null;$('#choose-rest-skip-confirm').checked=false;
  const targetDate=rangeDates()[day],list=$('#choose-dish-list'),search=$('#choose-dish-search'),filterType=$('#choose-dish-type');setRecipeTypeFilter(filterType,'meal');
  $('#choose-plan-options').hidden=false;renderPlanningDefault($('#choose-plan-options'));
  $('#choose-dialog-title').textContent='Gericht auswählen';
  $('#choose-dialog-date').textContent=formatChooserDate(targetDate);
  $('#choose-more-options').open=false;$('#choose-more-options').hidden=false;setChooserSearchMode(false);
  $('#choose-rest-action').hidden=isRestDay(targetDate);$('#choose-rest-confirm').hidden=true;filterType.hidden=false;search.parentElement.hidden=false;list.hidden=false;
  const randomAction=$('#choose-random-dish'),randomHint=$('#choose-random-hint'),available=collectionDishes();
  function randomCandidates(){
    const dishes=randomDayDishes(targetDate);
    randomAction.disabled=!dishes.length;
    randomHint.hidden=Boolean(dishes.length);
    randomHint.textContent=dishes.length?'':collectionDishes().some(dish=>dish.type!=='baking')?'Alle Kochgerichte sind an diesem Tag bereits eingeplant.':'In Meine Gerichte gibt es noch keine Kochgerichte.';
    return dishes;
  }
  $('#choose-day-actions').hidden=false;randomCandidates();
  randomAction.onclick=()=>{
    const dishes=randomCandidates(),draw=dishes[Math.floor(Math.random()*dishes.length)];
    if(draw&&planDayDish(targetDate,draw,{onError:message=>{randomHint.hidden=false;randomHint.textContent=message}}))$('#choose-dialog').close();
  };
  $('#choose-trial-dish').onclick=()=>{
    $('#choose-dialog').close();
    openRecipeCreation('meal',{trialDate:keyFor(targetDate)});
  };
  $('#choose-rest-action').onclick=renderRestConfirmation;
  $('#choose-rest-cancel').onclick=()=>{$('#choose-more-options').hidden=false;$('#choose-plan-options').hidden=false;$('#choose-day-actions').hidden=false;restPreviewSnapshot=null;$('#choose-rest-confirm').hidden=true;filterType.hidden=false;search.parentElement.hidden=search.hidden;list.hidden=false;$('#choose-rest-action').hidden=isRestDay(rangeDates()[chooseDishDay]);$('#choose-rest-action').focus()};
  $('#choose-rest-commit').onclick=()=>{
    const current=snapshotPlanDays(rangeDates());
    if(!restPreviewSnapshot||!sameValue(restPreviewSnapshot.days.map(day=>({date:keyFor(day.date),meals:day.meals,pins:day.pins,isRest:day.isRest})),current.days.map(day=>({date:keyFor(day.date),meals:day.meals,pins:day.pins,isRest:day.isRest})))){renderRestConfirmation({forceConfirm:true});return}
    if($('#choose-rest-skip-confirm').checked)safeLocalStorageSet(restConfirmPreferenceKey,'true');
    $('#choose-dialog').close();markRestDay(chooseDishDay);
  };
  list.replaceChildren();search.value='';
  if(!available.length){
    const message=document.createElement('p');message.className='empty-state';message.textContent='Noch keine Gerichte vorhanden.';
    const add=document.createElement('button');add.type='button';add.className='primary-button';add.textContent='Gericht hinzufügen';
    add.addEventListener('click',()=>{$('#choose-dialog').close();openRecipeCreation()});list.append(message,add);search.hidden=true;search.parentElement.hidden=true;
  }else{
    search.hidden=false;
    const dishes=available.sort((a,b)=>a.name.localeCompare(b.name,'de-DE',{sensitivity:'base'})),entries=[];
    dishes.forEach(d=>{
      const button=document.createElement('button');button.type='button';button.className='choose-item';
      const icon=document.createElement('span');icon.className='choose-icon';icon.textContent=d.emoji||emojiMap[d.ingredient]||'🍽️';
      const copy=document.createElement('span');copy.className='choose-copy';const name=document.createElement('b');name.textContent=d.name;
      const details=document.createElement('small');details.textContent=`${d.time||25} Min. · ${d.type==='baking'?'Backen':(d.ingredient||'Gericht')}`;
      copy.append(name,details);button.append(recipeThumbnail(d,icon),copy);
      button.addEventListener('click',()=>{const dish=collectionDishes().find(item=>item.id===d.id);if(dish&&planDayDish(targetDate,dish))$('#choose-dialog').close()});
      entries.push({dish:d,button});
    });
    const empty=document.createElement('p');empty.className='empty-state choose-no-results';empty.hidden=true;empty.textContent='Keine passenden Gerichte gefunden.';
    list.append(...entries.map(entry=>entry.button),empty);
    const filter=()=>{const query=search.value.trim().toLocaleLowerCase('de-DE');let visible=0;for(const {dish,button} of entries){const haystack=[dish.name,dish.ingredient,...(dish.ingredients||[])].join(' ').toLocaleLowerCase('de-DE'),match=(dish.type==='baking'?'baking':'meal')===selectedRecipeType(filterType)&&haystack.includes(query);button.hidden=!match;if(match)visible++}empty.hidden=visible>0;requestAnimationFrame(revealChooserResults)};
    search.oninput=filter;filterType.onclick=event=>{const button=event.target.closest('button[data-type]');if(button){setRecipeTypeFilter(filterType,button.dataset.type);filter()}};filter();
  }
  $('#choose-dialog').showModal();
  $('#close-chooser').focus({preventScroll:true});
}
function setChooserSearchMode(active){
  $('#choose-dialog').classList.toggle('is-searching',active);
  $('#choose-search-done').hidden=!active;
}
$('#choose-dish-search').addEventListener('focus',()=>{setChooserSearchMode(true);requestAnimationFrame(revealChooserResults)});
$('#choose-search-done').addEventListener('click',()=>{setChooserSearchMode(false);$('#choose-dish-search').blur();$('#close-chooser').focus({preventScroll:true})});
$('#choose-dish-search').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('#choose-search-done').click()}});
$('#choose-dialog').addEventListener('close',()=>{
  if($('#choose-dialog').open||!Number.isInteger(chooseDishDay))return;
  const index=rangeDates().findIndex(date=>keyFor(date)===chooseDishDateKey);
  const opener=chooseDishOpener;
  requestAnimationFrame(()=>{if(document.querySelector('dialog[open]'))return;const button=$(`#calendar .day-content[data-day="${index}"] .add-meal`);(button||opener)?.focus?.({preventScroll:true})});
  chooseDishDay=null;chooseDishDateKey=null;chooseDishOpener=null;restPreviewSnapshot=null;
});
function showCatalogFeedback(text){const feedback=$('#catalog-feedback');feedback.textContent=text;feedback.hidden=!text}
function catalogDishToLocalDish(dish){const recipe=window.WochentischRecipes.normalizeRecipe(dish.recipe);return{id:newId(),name:dish.name,type:dish.recipe_type==='baking'?'baking':'meal',ingredient:dish.ingredient||'',time:Number(dish.cooking_time_minutes)||30,emoji:dish.emoji||emojiMap[dish.ingredient]||'🍽️',ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(recipe,dish.ingredients)),nutrition:cleanNutrition(dish.nutrition),recipe,catalogSourceId:dish.id,catalogSourceVersion:Number.isInteger(dish.version)?dish.version:1}}
async function removeCatalogImportForDish(dishId){pendingCatalogImports=pendingCatalogImports.filter(item=>item.dishId!==dishId);try{await window.WochentischStore?.remove('imports',dishId)}catch(error){console.warn('Vorgemerkter Katalogimport konnte nicht entfernt werden:',error)}}
function adoptCatalogDish(catalogDish){return adoptCatalogDishes([catalogDish])>0}
function adoptCatalogDishes(dishes){
  const names=new Set(collectionDishes().map(dish=>dish.name.trim().toLocaleLowerCase('de-DE'))),added=[],newImports=[];
  (dishes||[]).forEach(catalogDish=>{
    const name=catalogDish.name.trim().toLocaleLowerCase('de-DE');
    if(names.has(name))return;
    names.add(name);
    const dish=catalogDishToLocalDish(catalogDish);state.dishes.push(dish);added.push(dish);
    const queued={dishId:dish.id,catalogId:catalogDish.id,name:catalogDish.name,userId:currentUserId};pendingCatalogImports.push(queued);newImports.push(queued);
  });
  if(!added.length)showCatalogFeedback('Alle ausgewählten Standardgerichte sind bereits in deiner Sammlung.');
  else{save();newImports.forEach(item=>enqueueOfflineStoreWrite('imports',item.dishId,item));renderDishes();renderCalendar();showCatalogFeedback(`${added.length} ${added.length===1?'Gericht ist':'Gerichte sind'} vorgemerkt und werden synchronisiert.`)}
  renderCatalogDishes(dishes,{offline:!navigator.onLine});
  return added.length;
}
function renderCatalogDishes(dishes,{offline=false}={}){
  const list=$('#catalog-list'),search=$('#catalog-search'),type=selectedRecipeType($('#catalog-dish-type')),query=search.value.trim().toLocaleLowerCase('de-DE');
  const filtered=(dishes||[]).filter(dish=>(dish.recipe_type==='baking'?'baking':'meal')===type&&dish.name.toLocaleLowerCase('de-DE').includes(query));
  list.replaceChildren();
  const ownNames=new Set(collectionDishes().map(dish=>dish.name.toLocaleLowerCase('de-DE'))),queuedCatalogIds=new Set(pendingCatalogImports.map(item=>item.catalogId));
  const addAll=$('#catalog-add-all'),available=filtered.filter(dish=>!ownNames.has(dish.name.toLocaleLowerCase('de-DE'))).length;
  addAll.disabled=!available;addAll.textContent=available?'Angezeigte übernehmen':filtered.length?'Alles bereits übernommen':'Keine Rezepte ausgewählt';addAll.onclick=()=>{adoptCatalogDishes(filtered);renderCatalogDishes(dishes,{offline:!navigator.onLine})};
  const entries=[];
  (dishes||[]).forEach(dish=>{
    const alreadyAdded=ownNames.has(dish.name.toLocaleLowerCase('de-DE')),queued=queuedCatalogIds.has(dish.id);
    const button=document.createElement('button');button.type='button';button.className='choose-item';button.disabled=alreadyAdded;
    const icon=document.createElement('span');icon.className='choose-icon';icon.textContent=dish.emoji||emojiMap[dish.ingredient]||'🍽️';
    const copy=document.createElement('span');copy.className='choose-copy';const name=document.createElement('b');name.textContent=dish.name;
    const details=document.createElement('small');details.textContent=alreadyAdded?(queued?'Vorgemerkt · wird synchronisiert':'Bereits hinzugefügt'):`${dish.recipe_type==='baking'?'Backen':(dish.ingredient||'Gericht')} · ${dish.cooking_time_minutes||30} Min.`;
    copy.append(name,details);button.append(recipeThumbnail(dish,icon,{catalog:true}),copy);
    button.addEventListener('click',()=>{if(adoptCatalogDish(dish)){renderCatalogDishes(dishes,{offline:!navigator.onLine});showCatalogFeedback(`${dish.name} ist vorgemerkt und wird synchronisiert.`)}});
    button.hidden=!filtered.includes(dish);entries.push({dish,button});
  });
  const empty=document.createElement('p');empty.className='empty-state catalog-no-results';empty.hidden=true;empty.textContent='Keine passenden Gerichte gefunden.';
  list.append(...entries.map(entry=>entry.button),empty);
  empty.hidden=entries.some(entry=>!entry.button.hidden)||!entries.length;
  if(!entries.length){empty.textContent='Der Standardkatalog ist noch leer.';empty.hidden=false}
  search.oninput=()=>renderCatalogDishes(dishes,{offline:!navigator.onLine});
  $('#catalog-dish-type').onclick=event=>{const button=event.target.closest('button[data-type]');if(button){setRecipeTypeFilter($('#catalog-dish-type'),button.dataset.type);renderCatalogDishes(dishes,{offline:!navigator.onLine})}};
  if(offline)showCatalogFeedback('Offline: Es wird der zuletzt geladene Standardkatalog angezeigt.');
}
async function cacheCatalogDishes(dishes,cached){
  const previousById=new Map(cached.map(dish=>[dish.id,dish]));
  const writes=dishes.filter(dish=>!sameValue(dish,previousById.get(dish.id)))
    .map(dish=>({type:'put',store:'catalog',key:dish.id,value:dish}));
  try{await window.WochentischStore?.writeBatch(writes)}
  catch(error){console.warn('Standardkatalog konnte lokal nicht zwischengespeichert werden:',error)}
}
async function openCatalog(){
  const dialog=$('#catalog-dialog'),list=$('#catalog-list'),search=$('#catalog-search'),addAll=$('#catalog-add-all'),typeFilter=$('#catalog-dish-type');$('#catalog-feedback').hidden=true;search.value='';search.oninput=null;typeFilter.onclick=null;addAll.disabled=true;addAll.onclick=null;addAll.textContent='Katalog wird geladen …';setRecipeTypeFilter(typeFilter,'meal');list.innerHTML='<p class="empty-state">Standardkatalog wird geladen …</p>';if(!dialog.open)dialog.showModal();
  let cached=[];
  try{cached=(await window.WochentischStore?.getAll('catalog')||[]).map(record=>record.value).filter(Boolean).map(dish=>({...dish,ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(dish.recipe,dish.ingredients))})).sort((a,b)=>(a.name||'').localeCompare(b.name||'','de-DE',{sensitivity:'base'}))}catch(error){console.warn('Lokaler Standardkatalog konnte nicht gelesen werden:',error)}
  if(cached.length)renderCatalogDishes(cached,{offline:!navigator.onLine});
  if(!navigator.onLine){if(!cached.length){list.replaceChildren();const message=document.createElement('p');message.className='empty-state';message.textContent='Der Standardkatalog wird nach dem nächsten Onlinebesuch offline verfügbar sein.';list.append(message);$('#catalog-add-all').disabled=true}return}
  if(!authClient)await ensureAuthentication();
  if(!authClient){if(!cached.length){list.replaceChildren();const message=document.createElement('p');message.className='empty-state';message.textContent='Der Katalog kann gerade nicht aktualisiert werden.';list.append(message)}return}
  try{
    const {data,error}=await authClient.from('catalog_dishes').select('*');if(error)throw error;
    const dishes=(data||[]).map(dish=>({...dish,ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(dish.recipe,dish.ingredients))})).sort((a,b)=>(a.name||'').localeCompare(b.name||'','de-DE',{sensitivity:'base'}));
    if(!cached.length||!sameValue(cached,dishes))renderCatalogDishes(dishes);
    await cacheCatalogDishes(dishes,cached);
  }catch(error){
    console.warn('Online-Katalog konnte nicht geladen werden:',error);
    if(cached.length)showCatalogFeedback('Der letzte Katalogstand wird angezeigt. Aktualisieren ist gerade nicht möglich.');
    else{list.replaceChildren();const message=document.createElement('p');message.className='empty-state';message.textContent='Standardkatalog konnte gerade nicht geladen werden. Bitte später erneut versuchen.';list.append(message)}
  }
}
function cookingProgressKey(dishId){return`cook-progress:${currentUserId||'guest'}:${currentHouseholdId||cookingHouseholdScopeId||'local'}:${dishId}`}
async function loadCookingProgress(dishId){try{return await window.WochentischStore?.get('records',cookingProgressKey(dishId))||null}catch(error){console.warn('Kochfortschritt konnte nicht geladen werden:',error);return null}}
async function removeDishProgressForCurrentScope(dishId){try{await window.WochentischStore?.remove('records',cookingProgressKey(dishId))}catch(error){console.warn('Kochfortschritt des gelöschten Gerichts blieb lokal erhalten:',error)}}
async function removeOrphanedCookingProgress(){
  if(!currentUserId||!currentHouseholdId||!window.WochentischStore)return;
  try{
    const prefix=`cook-progress:${currentUserId}:${currentHouseholdId}:`,dishIds=new Set(state.dishes.map(dish=>dish.id));
    const keys=await window.WochentischStore.getKeys('records',prefix);
    const removals=keys.filter(key=>!dishIds.has(key.slice(prefix.length))).map(key=>({type:'remove',store:'records',key}));
    await window.WochentischStore.writeBatch(removals);
  }catch(error){console.warn('Verwaister Kochfortschritt konnte nicht entfernt werden:',error)}
}
async function saveCookingProgress(){
  const dish=state.dishes.find(item=>item.id===selectedRecipeDishId);
  if(!dish||!currentUserId||!window.WochentischStore||!['cook','done'].includes(cookingStage))return;
  const record={dishId:dish.id,step:cookingStage==='done'?(dish.recipe?.steps?.length||0):Math.max(0,cookingProgress?.step||0),servings:selectedCookServings,fingerprint:window.WochentischRecipes.fingerprint(dish),completed:cookingStage==='done',updatedAt:Date.now()};
  cookingProgress=record;try{await window.WochentischStore.put('records',cookingProgressKey(dish.id),record)}catch(error){console.warn('Kochfortschritt konnte nicht gespeichert werden:',error)}
}
async function invalidateRecipeProgress(dish){
  if(!dish||!currentUserId)return;
  const progress=await loadCookingProgress(dish.id);if(!progress)return;
  // The saved fingerprint intentionally stays unchanged. The next visit marks it stale and asks for a restart.
  if(progress.fingerprint!==window.WochentischRecipes.fingerprint(dish)&&selectedRecipeDishId===dish.id){cookingProgress={...progress,stale:true};if(savedView()==='cooking')renderCooking()}
}
function plannedDishIds(){const ids=[],seen=new Set();rangeDates().forEach(date=>planForDate(date).forEach(id=>{if(state.dishes.some(d=>d.id===id)&&!seen.has(id)){ids.push(id);seen.add(id)}}));return ids}
function prepareRecipePhoto(photo){
  if(!photo)return Promise.resolve(false);
  // A stalled or broken image must never prevent navigation or planning.
  return new Promise(resolve=>{
    const timeout=setTimeout(()=>resolve(false),3000);
    photo.decode().then(()=>{clearTimeout(timeout);resolve(true)},()=>{clearTimeout(timeout);resolve(false)});
  });
}
function recipePhoto(dish,{thumbnail=false,catalog=false,loading=thumbnail?'lazy':'eager'}={}){
  const sourceId=catalog?dish.id:dish.catalogSourceId;
  if(!sourceId)return null;
  const file=catalogRecipePhotoFiles.get(catalogDishNameKey(dish.name));
  if(!file)return null;
  const photo=document.createElement('img');
  photo.className=thumbnail?'recipe-list-photo':'recipe-detail-photo';
  photo.alt='';
  photo.width=thumbnail?168:960;
  photo.height=thumbnail?126:720;
  photo.decoding=loading==='eager'?'sync':'async';
  photo.loading=loading;
  if(!thumbnail)photo.fetchPriority='high';
  photo.src=`./images/recipes/${file}${thumbnail?'-thumb':''}.jpg?v=2`;
  return photo;
}
function recipeThumbnail(dish,fallback,{catalog=false}={}){
  const photo=recipePhoto(dish,{thumbnail:true,catalog});
  if(!photo)return fallback;
  photo.addEventListener('error',()=>fallback?photo.replaceWith(fallback):photo.remove(),{once:true});
  return photo;
}
function recipeListCard(dish,{planned=false}={}){
  const button=document.createElement('button');button.type='button';button.className='recipe-list-card';
  button.dataset.dishId=dish.id;
  const icon=document.createElement('span');icon.className='recipe-list-icon';icon.textContent=dish.emoji||emojiMap[dish.ingredient]||'🍽️';
  const copy=document.createElement('span');copy.className='recipe-list-copy';const name=document.createElement('strong');name.textContent=dish.name;
  const detail=document.createElement('small');detail.textContent=`${dish.time||30} Min. · ${dish.recipe?.steps?.length||0} Schritte`;
  copy.append(name,detail);button.append(recipeThumbnail(dish,icon),copy);if(planned){const tag=document.createElement('span');tag.className='recipe-planned-tag';tag.textContent='Geplant';button.append(tag)}
  button.addEventListener('click',()=>openRecipe(dish.id,{from:'cooking'}));return button;
}
function renderCookingList(){
  const content=$('#cooking-content'),planned=plannedDishIds(),plannedSet=new Set(planned);content.replaceChildren();
  const search=document.createElement('input');search.type='search';search.id='cooking-search';search.placeholder='Gericht suchen …';search.autocomplete='off';search.setAttribute('aria-label','Rezepte zum Zubereiten suchen');search.className='cooking-search';content.append(search);
  const plannedSection=document.createElement('section');plannedSection.className='recipe-picker-section';const plannedTitle=document.createElement('h2');plannedTitle.textContent='Im angezeigten Plan';plannedSection.append(plannedTitle);const plannedList=document.createElement('div');plannedList.className='recipe-list';planned.forEach(id=>{const dish=state.dishes.find(item=>item.id===id);if(dish)plannedList.append(recipeListCard(dish,{planned:true}))});if(!planned.length){const empty=document.createElement('p');empty.className='empty-state';empty.textContent='Für diesen Zeitraum sind noch keine Gerichte geplant.';plannedList.append(empty)}plannedSection.append(plannedList);content.append(plannedSection);
  const allSection=document.createElement('section');allSection.className='recipe-picker-section';const allTitle=document.createElement('h2');allTitle.textContent='Alle eigenen Gerichte';allSection.append(allTitle);const allList=document.createElement('div');allList.className='recipe-list';
  const own=collectionDishes();
  own.filter(dish=>!plannedSet.has(dish.id)).sort((a,b)=>a.name.localeCompare(b.name,'de-DE',{sensitivity:'base'})).forEach(dish=>allList.append(recipeListCard(dish)));
  const ownPlanned=planned.map(id=>own.find(dish=>dish.id===id)).filter(Boolean);ownPlanned.forEach(dish=>allList.append(recipeListCard(dish,{planned:true})));allSection.append(allList);content.append(allSection);
  search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase('de-DE');content.querySelectorAll('.recipe-list-card').forEach(card=>{card.hidden=!card.textContent.toLocaleLowerCase('de-DE').includes(query)})});
  if(typeof enhanceCookingList==='function')enhanceCookingList();
}
function appendRecipeIngredients(container,dish,servings=selectedCookServings){
  const ingredients=dish.recipe?.ingredients||[];
  if(!ingredients.length){const message=document.createElement('p');message.className='recipe-missing-data';message.textContent='Für dieses Gericht sind noch keine Rezeptmengen erfasst.';container.append(message);return}
  if(!dish.recipe?.servings){const note=document.createElement('p');note.className='recipe-missing-data';note.textContent='Die Basis-Portionszahl ist nicht bekannt. Mengen werden unverändert angezeigt.';container.append(note)}
  const list=document.createElement('ul');list.className='recipe-ingredient-list';
  ingredients.forEach(item=>{
    const row=document.createElement('li'),amount=window.WochentischRecipes.parseAmount(item.amount);
    let quantity='Menge fehlt';
    if(item.amount!==null&&item.amount!==undefined&&String(item.amount).trim()){
      const scaled=dish.recipe?.servings?window.WochentischRecipes.scaledAmount(amount??item.amount,servings,dish.recipe.servings):null;
      quantity=scaled===null?String(item.amount):window.WochentischRecipes.formatAmount(scaled);
    }
    const strong=document.createElement('strong');strong.textContent=[quantity,item.unit].filter(Boolean).join(' ');const name=document.createElement('span');name.textContent=item.name;row.append(strong,name);
    const detail=[item.note].filter(Boolean).join(' · ');if(detail){const note=document.createElement('small');note.textContent=detail;row.append(note)}list.append(row);
  });container.append(list);
}
function recipePortionControl(dish){
  const label=document.createElement('label');label.className='recipe-portion-control';label.textContent='Portionen';const input=document.createElement('input');input.type='number';input.min='0.1';input.max='700';input.step='any';input.inputMode='decimal';input.setAttribute('aria-label','Gewünschte Portionszahl');input.value=selectedCookServings;
  input.addEventListener('change',()=>{if(!input.checkValidity()||Number(input.value)<=0){input.reportValidity();return}selectedCookServings=Number(input.value);if(cookingStage==='cook')void saveCookingProgress();renderCooking()});label.append(input);return label;
}
async function openRecipe(dishId,{from='cooking',servings=null}={}){
  const dish=state.dishes.find(item=>item.id===dishId);if(!dish)return;
  const sequence=++recipeOpenSequence,scope=authScope,householdId=currentHouseholdId,photo=recipePhoto(dish);
  const [progress,photoReady]=await Promise.all([loadCookingProgress(dishId),prepareRecipePhoto(photo)]);
  if(sequence!==recipeOpenSequence||scope!==authScope||householdId!==currentHouseholdId||!state.dishes.includes(dish))return;
  recipeDetailPreviousView=['week','dishes'].includes(from)?from:'cooking';if(from==='week')recipeReturnScroll=window.scrollY;
  selectedRecipeDishId=dishId;cookingProgress=progress;
  selectedCookServings=Number(servings)||Number(cookingProgress?.servings)||Number(dish.recipe?.servings)||2;
  cookingStage='overview';setView('cooking',{render:false});renderCooking({photo:photoReady?photo:null});
  if(typeof presentRecipeOverview==='function')presentRecipeOverview();
  window.scrollTo(0,0);
}
function renderRecipeOverview(dish,preparedPhoto=undefined){
  const content=$('#cooking-content');content.replaceChildren();const back=document.createElement('button');back.type='button';back.className='secondary-button recipe-back';back.textContent=recipeDetailPreviousView==='week'?'← Wochenplan':'← Alle Gerichte';back.addEventListener('click',()=>returnFromRecipe());content.append(back);
  const header=document.createElement('div');header.className='recipe-detail-heading';const icon=document.createElement('span');icon.className='recipe-list-icon';icon.textContent=dish.emoji||emojiMap[dish.ingredient]||'🍽️';const title=document.createElement('div');const h=document.createElement('h2');h.textContent=dish.name;const meta=document.createElement('p');meta.textContent=`${dish.time||30} Min. · ${nutritionText(dish.nutrition)||'Nährwerte nicht angegeben'}`;title.append(h,meta);header.append(icon,title);content.append(header);
  const photo=preparedPhoto===undefined?recipePhoto(dish):preparedPhoto;
  if(photo){
    photo.addEventListener('error',()=>photo.remove(),{once:true});
    content.append(photo);
  }
  const progress=cookingProgress,stale=progress&&!progress.completed&&progress.fingerprint!==window.WochentischRecipes.fingerprint(dish);
  if(stale){const warning=document.createElement('p');warning.className='recipe-stale-note';warning.textContent='Das Rezept wurde seit deinem letzten Start geändert. Bitte starte mit der neuen Fassung neu.';content.append(warning)}
  const ingredientPanel=document.createElement('section');ingredientPanel.className='recipe-overview-panel';const ingredientHead=document.createElement('div');ingredientHead.className='recipe-panel-heading';const ingredientTitle=document.createElement('h3');ingredientTitle.textContent='Zutaten';ingredientHead.append(ingredientTitle,recipePortionControl(dish));ingredientPanel.append(ingredientHead);appendRecipeIngredients(ingredientPanel,dish);content.append(ingredientPanel);
  const steps=document.createElement('section');steps.className='recipe-overview-panel';const stepsTitle=document.createElement('h3');stepsTitle.textContent='Zubereitung';steps.append(stepsTitle);if(dish.recipe?.steps?.length){const list=document.createElement('ol');list.className='recipe-step-overview';dish.recipe.steps.forEach(text=>{const li=document.createElement('li');li.textContent=text;list.append(li)});steps.append(list)}else{const missing=document.createElement('p');missing.className='recipe-missing-data';missing.textContent='Für dieses Gericht gibt es noch keine Anleitung.';steps.append(missing)}content.append(steps);
  if(dish.trialSource){
    const source=document.createElement('details'),summary=document.createElement('summary'),original=document.createElement('pre');
    source.className='recipe-overview-panel recipe-import-source';summary.textContent='Originaltext ansehen';
    original.textContent=dish.trialSource;source.append(summary,original);content.append(source);
  }
  const actions=document.createElement('div');actions.className='recipe-detail-actions';
  if(dish.recipe?.steps?.length){const start=document.createElement('button');start.type='button';start.className='primary-button';start.textContent=progress&&!progress.completed&&!stale?'Neu starten':'Zubereitung starten';start.addEventListener('click',()=>startCooking(dish));actions.append(start);if(progress&&!progress.completed&&!stale){const resume=document.createElement('button');resume.type='button';resume.className='secondary-button';resume.textContent='Fortsetzen';resume.addEventListener('click',()=>{cookingStage='cook';cookingProgress={...progress,servings:selectedCookServings,step:Math.min(progress.step||0,dish.recipe.steps.length-1)};void saveCookingProgress();renderCooking()});actions.append(resume)}}
  else{const edit=document.createElement('button');edit.type='button';edit.className='primary-button';edit.textContent='Anleitung ergänzen';edit.addEventListener('click',()=>openDish(dish.id));actions.append(edit)}
  if(dish.catalogSourceId&&catalogEditPermission){const editCatalog=document.createElement('button');editCatalog.type='button';editCatalog.className='secondary-button';editCatalog.textContent='Standardrezept bearbeiten';editCatalog.disabled=!navigator.onLine;if(editCatalog.disabled)editCatalog.title='Zum Bearbeiten ist eine Internetverbindung nötig.';editCatalog.addEventListener('click',()=>{recipeDetailPreviousView='cooking';void editCatalogDishById(dish.catalogSourceId)});actions.append(editCatalog)}
  content.append(actions);
  if(!dish.isTrial&&!dish.recipe?.ingredients?.length&&!dish.recipe?.steps?.length)void showCatalogRecipeOffer(dish,content);
  else if(dish.catalogSourceId)void showCatalogUpdateOffer(dish,content);
  if(typeof enhanceRecipeOverview==='function')enhanceRecipeOverview(dish);
}
async function startCooking(dish){
  cookingStage='cook';const detailDialog=document.getElementById('recipe-detail-dialog');if(detailDialog?.open)detailDialog.close();setView('cooking',{render:false});
  await window.WochentischStore?.remove('records',cookingProgressKey(dish.id)).catch(()=>{});cookingProgress={dishId:dish.id,step:0,servings:selectedCookServings,fingerprint:window.WochentischRecipes.fingerprint(dish),completed:false};cookingStage='cook';await saveCookingProgress();renderCooking();
}
function renderCookingStep(dish){
  const steps=dish.recipe?.steps||[],index=Math.min(Math.max(0,cookingProgress?.step||0),Math.max(steps.length-1,0)),content=$('#cooking-content');content.replaceChildren();
  const back=document.createElement('button');back.type='button';back.className='secondary-button recipe-back';back.textContent='← Rezeptübersicht';back.addEventListener('click',()=>{void saveCookingProgress();cookingStage='overview';renderCooking()});content.append(back);
  const progress=document.createElement('div');progress.className='cook-progress';progress.setAttribute('role','progressbar');progress.setAttribute('aria-valuemin','1');progress.setAttribute('aria-valuemax',String(steps.length));progress.setAttribute('aria-valuenow',String(index+1));progress.setAttribute('aria-label',`Schritt ${index+1} von ${steps.length}`);const fill=document.createElement('span');fill.style.width=`${((index+1)/steps.length)*100}%`;progress.append(fill);content.append(progress);
  const count=document.createElement('p');count.className='cook-step-count';count.textContent=`Schritt ${index+1} von ${steps.length}`;content.append(count);const title=document.createElement('h2');title.className='cook-step-title';title.textContent=dish.name;content.append(title);const text=document.createElement('p');text.className='cook-step-text';text.textContent=steps[index]||'';content.append(text);
  const actions=document.createElement('div');actions.className='cook-step-actions';const previous=document.createElement('button');previous.type='button';previous.className='secondary-button';previous.textContent='Zurück';previous.disabled=index===0;previous.addEventListener('click',()=>{cookingProgress={...cookingProgress,step:index-1};void saveCookingProgress();renderCooking()});const next=document.createElement('button');next.type='button';next.className='primary-button';next.textContent=index===steps.length-1?'Fertig':'Weiter';next.addEventListener('click',()=>{if(index===steps.length-1){cookingStage='done';cookingProgress={...cookingProgress,completed:true};void saveCookingProgress();renderCooking();return}cookingProgress={...cookingProgress,step:index+1};void saveCookingProgress();renderCooking()});actions.append(previous,next);content.append(actions);
  const ingredients=document.createElement('section');ingredients.className='cook-ingredients-details';ingredients.setAttribute('aria-labelledby','cook-ingredients-heading');const ingredientHead=document.createElement('div');ingredientHead.className='recipe-panel-heading';const ingredientTitle=document.createElement('h3');ingredientTitle.id='cook-ingredients-heading';ingredientTitle.textContent='Zutaten';ingredientHead.append(ingredientTitle,recipePortionControl(dish));ingredients.append(ingredientHead);appendRecipeIngredients(ingredients,dish);content.append(ingredients);
  if(typeof enhanceCookingStep==='function')enhanceCookingStep();
}
function renderCookingDone(dish){const content=$('#cooking-content');content.replaceChildren();const card=document.createElement('section');card.className='cook-done-card';const icon=document.createElement('span');icon.textContent='✓';icon.className='cook-done-icon';const heading=document.createElement('h2');heading.textContent='Fertig zubereitet';const name=document.createElement('p');name.textContent=dish.name;const restart=document.createElement('button');restart.type='button';restart.className='primary-button';restart.textContent='Noch einmal zubereiten';restart.addEventListener('click',()=>startCooking(dish));const back=document.createElement('button');back.type='button';back.className='secondary-button';back.textContent=recipeDetailPreviousView==='week'?'Zurück zum Wochenplan':'Zur Rezeptübersicht';back.addEventListener('click',()=>{if(recipeDetailPreviousView==='week')returnFromRecipe();else{cookingStage='overview';renderCooking()}});card.append(icon,heading,name,restart,back);content.append(card);if(typeof syncDesignNavigation==='function')syncDesignNavigation()}
function renderCooking({photo=undefined}={}){$('#cooking-view').classList.toggle('is-cooking-step',cookingStage==='cook'&&Boolean(state.dishes.find(item=>item.id===selectedRecipeDishId)));const dish=state.dishes.find(item=>item.id===selectedRecipeDishId);if(cookingStage==='list'||!dish){cookingStage='list';selectedRecipeDishId='';renderCookingList();return}if(cookingStage==='cook'&&cookingProgress&&cookingProgress.fingerprint!==window.WochentischRecipes.fingerprint(dish)){cookingProgress={...cookingProgress,stale:true};cookingStage='overview'}if(cookingStage==='cook'){renderCookingStep(dish);return}if(cookingStage==='done'){renderCookingDone(dish);return}cookingStage='overview';renderRecipeOverview(dish,photo)}
function returnFromRecipe(){
  void saveCookingProgress();const target=recipeDetailPreviousView==='cooking'?'cooking':recipeDetailPreviousView;selectedRecipeDishId='';cookingStage='list';setView(target,{render:true});requestAnimationFrame(()=>window.scrollTo(0,target==='week'?recipeReturnScroll:0));
}
function setCatalogAdminFeedback(text){const element=$('#catalog-admin-feedback');element.textContent=text;element.hidden=!text}
async function openCatalogAdmin(){if(!await refreshCatalogEditPermission()){showToast('Für diese Funktion ist eine aktive Katalogberechtigung erforderlich.');return}setView('catalog-admin',{render:false});void loadCatalogAdmin()}
async function openNewCatalogDish(){if(!navigator.onLine||!authClient){showToast('Standardgerichte können nur mit aktiver Internetverbindung hinzugefügt werden.');return}if(!await refreshCatalogEditPermission()){showToast('Für diese Funktion ist eine aktive Katalogberechtigung erforderlich.');return}openDish('',{catalogCreate:true})}
function catalogDishToEditorDish(dish){return{...dish,time:Number(dish.cooking_time_minutes)||30,ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(dish.recipe,dish.ingredients)),recipe:window.WochentischRecipes.normalizeRecipe(dish.recipe),nutrition:cleanNutrition(dish.nutrition)}}
let catalogPermissionRequest=null;
function refreshCatalogEditPermission(){
  const nav=$('#catalog-admin-nav'),userId=currentUserId,scope=authScope;
  if(!userId){catalogEditPermission=false;nav.hidden=true;return Promise.resolve(false)}
  if(catalogPermissionRequest?.scope===scope)return catalogPermissionRequest.result;
  const result=(async()=>{
    let allowed=false;
    try{
      if(!navigator.onLine){
        const saved=await window.WochentischStore?.get('records',`catalog-permission:${userId}`);
        allowed=Boolean(saved?.allowed);
      }else if(authClient){
        const {data,error}=await authClient.rpc('catalog_edit_allowed_v1');
        if(error)throw error;
        allowed=Boolean(data);
        await window.WochentischStore?.put('records',`catalog-permission:${userId}`,{allowed}).catch(()=>{});
      }
    }catch(error){console.warn('Katalogberechtigung konnte nicht geprüft werden:',error)}
    if(scope!==authScope)return false;
    catalogEditPermission=allowed;nav.hidden=!allowed;
    return allowed;
  })().finally(()=>{if(catalogPermissionRequest?.result===result)catalogPermissionRequest=null});
  catalogPermissionRequest={scope,result};
  return result;
}
function renderCatalogAdmin(){
  const list=$('#catalog-admin-list'),query=$('#catalog-admin-search').value.trim().toLocaleLowerCase('de-DE');$('#catalog-admin-add').disabled=!navigator.onLine;list.replaceChildren();
  const entries=adminCatalogDishes.filter(dish=>String(dish.name||'').toLocaleLowerCase('de-DE').includes(query));
  if(!entries.length){const empty=document.createElement('p');empty.className='empty-state';empty.textContent=adminCatalogDishes.length?'Keine passenden Gerichte gefunden.':'Noch keine Standardgerichte vorhanden.';list.append(empty);if(!navigator.onLine){const note=document.createElement('p');note.className='catalog-offline-note';note.textContent='Offline wird der zuletzt gespeicherte Katalog angezeigt. Hinzufügen und Bearbeiten ist nur online möglich.';list.prepend(note)}return}
  entries.forEach(dish=>{const row=document.createElement('article');row.className='catalog-admin-row';const copy=document.createElement('div');const name=document.createElement('h2');name.textContent=dish.name;const meta=document.createElement('p');meta.textContent=`${dish.cooking_time_minutes||30} Min. · Version ${dish.version||1}`;const photo=recipeThumbnail(dish,null,{catalog:true});
    if(photo)copy.append(photo);
    copy.append(name,meta);const button=document.createElement('button');button.type='button';button.className='secondary-button';button.textContent='Bearbeiten';button.disabled=!navigator.onLine;button.addEventListener('click',()=>openDish('',{catalogDish:dish}));row.append(copy,button);list.append(row)});
  if(!navigator.onLine){const note=document.createElement('p');note.className='catalog-offline-note';note.textContent='Offline wird der zuletzt gespeicherte Katalog angezeigt. Hinzufügen und Bearbeiten ist nur online möglich.';list.prepend(note)}
}
async function loadCatalogAdmin(){
  try{adminCatalogDishes=(await window.WochentischStore?.getAll('catalog')||[]).map(record=>record.value).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'de-DE'));renderCatalogAdmin()}catch(error){}
  if(!navigator.onLine||!authClient){renderCatalogAdmin();return}
  try{const {data,error}=await authClient.from('catalog_dishes').select('*').order('name');if(error)throw error;const cached=adminCatalogDishes;adminCatalogDishes=data||[];renderCatalogAdmin();await cacheCatalogDishes(adminCatalogDishes,cached)}
  catch(error){console.warn('Standardkatalog kann nicht aktualisiert werden:',error);setCatalogAdminFeedback('Der gespeicherte Katalogstand wird angezeigt. Aktualisieren ist gerade nicht möglich.')}
}
async function editCatalogDishById(catalogId){
  if(!await refreshCatalogEditPermission()){showToast('Für die Verwaltung des Standardkatalogs ist eine aktive Berechtigung nötig.');return}
  let dish=adminCatalogDishes.find(item=>item.id===catalogId);
  if(!dish&&navigator.onLine&&authClient){const {data,error}=await authClient.from('catalog_dishes').select('*').eq('id',catalogId).maybeSingle();if(!error)dish=data}
  if(dish)openDish('',{catalogDish:dish});else showToast('Das Standardrezept ist nicht verfügbar.');
}
function showCatalogVersionConflict(current,draft){
  let panel=$('#catalog-version-conflict');if(!panel){panel=document.createElement('section');panel.id='catalog-version-conflict';panel.className='catalog-version-conflict';$('#dish-form-error').after(panel)}
  panel.replaceChildren();const heading=document.createElement('h3');heading.textContent='Das Katalogrezept wurde zwischenzeitlich geändert.';const currentSummary=document.createElement('p');currentSummary.textContent=`Aktuelle Fassung: Version ${current.version} · ${current.name}`;
  const comparison=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Fassungen vergleichen';const currentData=document.createElement('pre');currentData.textContent=`Aktuelle Fassung\n${JSON.stringify({name:current.name,type:current.recipe_type||'meal',ingredient:current.ingredient,time:current.cooking_time_minutes,ingredients:current.ingredients,nutrition:current.nutrition,recipe:current.recipe},null,2)}`;const draftData=document.createElement('pre');draftData.textContent=`Dein Entwurf\n${JSON.stringify(draft,null,2)}`;comparison.append(summary,currentData,draftData);
  const instruction=document.createElement('p');instruction.textContent='Dein Entwurf bleibt erhalten. Vergleiche beide Fassungen und bestätige erst danach, wenn du ihn auf die aktuelle Version übertragen möchtest.';
  const action=document.createElement('button');action.type='button';action.className='secondary-button';action.textContent=`Entwurf bewusst auf Version ${current.version} übertragen`;action.addEventListener('click',()=>{catalogEditDraft.version=current.version;catalogEditDraft.original=structuredClone(current);catalogEditDraft.rebased=true;$('#dish-form-error').hidden=true;panel.hidden=true;$('#dish-form').requestSubmit()});panel.append(heading,currentSummary,comparison,instruction,action);panel.hidden=false;
}
function hideCatalogVersionConflict(){const panel=$('#catalog-version-conflict');if(panel)panel.hidden=true}
async function saveCatalogDishDraft(values){
  const error=$('#dish-form-error');if(!navigator.onLine||!authClient){error.textContent='Zentrale Änderungen können nur mit aktiver Internetverbindung gespeichert werden.';error.hidden=false;return}
  if(!await refreshCatalogEditPermission()){error.textContent='Du hast aktuell keine Berechtigung, den Standardkatalog zu bearbeiten.';error.hidden=false;return}
  if(!catalogEditDraft||(!catalogEditDraft.creating&&catalogEditDraft.id!==values.id)||(catalogEditDraft.creating&&values.id)){error.textContent='Der Katalogeintrag wurde nicht geladen. Bitte schließe den Editor und öffne ihn erneut.';error.hidden=false;return}
  if(catalogEditDraft.creating&&(!values.recipe||!Number.isInteger(values.recipe.servings)||!values.recipe.ingredients.length||!values.recipe.steps.length)){error.textContent='Für ein Standardgericht brauchst du Basis-Portionen, mindestens eine Rezeptzutat und einen Zubereitungsschritt.';error.hidden=false;return}
  if(!catalogEditDraft.creating&&catalogEditDraft.conflict&&!catalogEditDraft.rebased){error.textContent='Lade die aktuelle Fassung und übertrage deinen Entwurf bewusst, bevor du erneut speicherst.';error.hidden=false;return}
  error.hidden=true;hideCatalogVersionConflict();const saveButton=$('#dish-form [type="submit"]');saveButton.disabled=true;saveButton.textContent='Wird gespeichert …';
  try{
    const changes={name:values.name,recipe_type:values.type,ingredient:values.ingredient,cooking_time_minutes:values.time,emoji:emojiMap[values.ingredient]||'🍽️',ingredients:values.ingredients,nutrition:values.nutrition,recipe:values.recipe};
    const creating=catalogEditDraft.creating,{data,error:rpcError}=creating?await authClient.rpc('create_catalog_dish_v1',{p_changes:changes}):await authClient.rpc('update_catalog_dish_v1',{p_catalog_id:values.id,p_expected_version:catalogEditDraft.version,p_changes:changes});if(rpcError)throw rpcError;
    if(creating&&data?.status==='duplicate'){error.textContent=`„${data.existing?.name||values.name}“ ist bereits im Standardkatalog vorhanden. Du kannst den vorhandenen Eintrag in der Liste bearbeiten.`;error.hidden=false;return}
    if(data?.status==='version_conflict'&&data.current){catalogEditDraft.conflict=true;catalogEditDraft.rebased=false;catalogEditDraft.current=data.current;adminCatalogDishes=adminCatalogDishes.map(item=>item.id===data.current.id?data.current:item);await window.WochentischStore?.put('catalog',data.current.id,data.current).catch(()=>{});showCatalogVersionConflict(data.current,values);return}
    const stored=data?.dish||data?.entry||data;if(!stored?.id||!Number.isInteger(stored.version))throw new Error('Der Server hat keine bestätigte Katalogfassung zurückgegeben.');
    await window.WochentischStore?.put('catalog',stored.id,stored).catch(cacheError=>console.warn('Katalogeintrag konnte lokal nicht zwischengespeichert werden:',cacheError));adminCatalogDishes=creating?[...adminCatalogDishes.filter(item=>item.id!==stored.id),stored].sort((a,b)=>a.name.localeCompare(b.name,'de-DE')):adminCatalogDishes.map(item=>item.id===stored.id?stored:item);if(creating)$('#catalog-admin-search').value='';$('#dish-dialog').close();renderCatalogAdmin();setCatalogAdminFeedback(creating?`${stored.name} wurde zum Standardkatalog hinzugefügt.`:`${stored.name} wurde in Version ${stored.version} gespeichert.`);
    if(savedView()==='cooking'&&selectedRecipeDishId){const local=state.dishes.find(item=>item.id===selectedRecipeDishId);if(local?.catalogSourceId===stored.id)void showCatalogUpdateOffer(local,$('#cooking-content'))}
  }catch(saveError){console.error('Katalogrezept konnte nicht gespeichert werden:',saveError);error.textContent=saveError.message||'Änderung konnte nicht gespeichert werden. Dein Entwurf ist noch geöffnet.';error.hidden=false}
  finally{saveButton.disabled=false;saveButton.textContent=catalogEditDraft?.creating?'Standardgericht hinzufügen':'Änderungen speichern'}
}
async function showCatalogUpdateOffer(dish,container){
  if(!dish.catalogSourceId)return;
  let catalog=navigator.onLine?await fetchCatalogDish(dish.catalogSourceId):adminCatalogDishes.find(item=>item.id===dish.catalogSourceId);
  if(!catalog){try{catalog=await window.WochentischStore?.get('catalog',dish.catalogSourceId)}catch(error){}}
  if(!catalog||Number(catalog.version||1)<=Number(dish.catalogSourceVersion||0)||!container.isConnected||selectedRecipeDishId!==dish.id)return;
  const panel=document.createElement('section');panel.className='catalog-update-offer';const title=document.createElement('h3');title.textContent='Eine neuere Katalogfassung ist verfügbar';const info=document.createElement('p');info.textContent=`Deine Kopie ist Version ${dish.catalogSourceVersion||'unbekannt'}, der Standardkatalog ist Version ${catalog.version}. Eine Übernahme ersetzt deine Rezeptfelder und Nährwerte.`;const apply=document.createElement('button');apply.type='button';apply.className='secondary-button';apply.textContent='Katalogfassung übernehmen';apply.addEventListener('click',async()=>{if(!confirm('Die eigenen Rezeptanpassungen werden durch die Katalogfassung ersetzt. Wochenplan und Einkaufsstatus bleiben erhalten. Übernehmen?'))return;const refreshed=await fetchCatalogDish(dish.catalogSourceId);if(!refreshed){showToast('Die aktuelle Katalogfassung konnte nicht geladen werden.');return}Object.assign(dish,{name:refreshed.name,type:refreshed.recipe_type==='baking'?'baking':'meal',ingredient:refreshed.ingredient||'',time:Number(refreshed.cooking_time_minutes)||30,emoji:refreshed.emoji||'🍽️',ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(refreshed.recipe,refreshed.ingredients)),nutrition:cleanNutrition(refreshed.nutrition),recipe:window.WochentischRecipes.normalizeRecipe(refreshed.recipe),catalogSourceId:refreshed.id,catalogSourceVersion:refreshed.version});await invalidateRecipeProgress(dish);save();renderCooking();renderDishes();renderCalendar();showToast('Die Katalogfassung wurde übernommen.')});panel.append(title,info,apply);container.append(panel);
}
async function fetchCatalogDish(id){if(!navigator.onLine||!authClient)return null;try{const {data,error}=await authClient.from('catalog_dishes').select('*').eq('id',id).maybeSingle();if(error)throw error;if(data)await window.WochentischStore?.put('catalog',data.id,data);return data}catch(error){return null}}
async function catalogRecipeForDish(dish){
  if(dish.catalogSourceId){
    const online=await fetchCatalogDish(dish.catalogSourceId);if(online)return online;
    try{return await window.WochentischStore?.get('catalog',dish.catalogSourceId)||null}catch(error){return null}
  }
  let cached=null;
  try{
    const key=catalogDishNameKey(dish.name),matches=(await window.WochentischStore?.getAll('catalog')||[]).map(record=>record.value).filter(item=>catalogDishNameKey(item?.name)===key);
    if(matches.length===1)cached=matches[0];
  }catch(error){console.warn('Lokaler Standardkatalog konnte nicht gelesen werden:',error)}
  if(cached&&navigator.onLine){const refreshed=await fetchCatalogDish(cached.id);if(refreshed)return refreshed}
  if(navigator.onLine&&authClient){
    try{
      const {data,error}=await authClient.from('catalog_dishes').select('*').eq('normalized_name',catalogDishNameKey(dish.name)).maybeSingle();
      if(error)throw error;
      if(data){await window.WochentischStore?.put('catalog',data.id,data);return data}
    }catch(error){console.warn('Passendes Standardrezept konnte nicht geladen werden:',error)}
  }
  return cached;
}
async function showCatalogRecipeOffer(dish,container){
  const panel=document.createElement('section');panel.className='catalog-update-offer';const title=document.createElement('h3');title.textContent='Standardrezept suchen';const info=document.createElement('p');info.textContent='Ich prüfe, ob es für dieses Gericht ein Rezept im Standardkatalog gibt.';panel.append(title,info);container.append(panel);
  const catalog=await catalogRecipeForDish(dish);
  if(!panel.isConnected||selectedRecipeDishId!==dish.id||cookingStage!=='overview')return;
  const recipe=window.WochentischRecipes.normalizeRecipe(catalog?.recipe);
  if(!catalog||!recipe?.ingredients?.length||!recipe?.steps?.length){panel.remove();return}
  title.textContent='Rezept im Standardkatalog gefunden';info.textContent='Du kannst Zutaten und Anleitung übernehmen. Deine übrigen Gerichtedaten und Wochenplan-Zuordnungen bleiben erhalten.';
  const apply=document.createElement('button');apply.type='button';apply.className='secondary-button';apply.textContent='Standardrezept übernehmen';apply.addEventListener('click',async()=>{
    if(!confirm('Das Standardrezept ersetzt die fehlenden Rezeptdaten und aktualisiert die Zutaten für den Einkaufszettel. Name, Kategorie, Zeitaufwand, Nährwerte, Wochenplan und abgehakte Einkäufe bleiben erhalten. Übernehmen?'))return;
    if(state.dishes.find(item=>item.id===dish.id)!==dish||dish.recipe?.ingredients?.length||dish.recipe?.steps?.length){showToast('Dieses Gericht wurde inzwischen geändert. Öffne es erneut, um die aktuelle Fassung zu sehen.');return}
    const latest=catalog.id&&navigator.onLine?await fetchCatalogDish(catalog.id):catalog;
    const latestRecipe=window.WochentischRecipes.normalizeRecipe(latest?.recipe);
    if(!latest||!latestRecipe?.ingredients?.length||!latestRecipe?.steps?.length){showToast('Das Standardrezept konnte gerade nicht geladen werden.');return}
    Object.assign(dish,{recipe:latestRecipe,ingredients:cleanIngredients(window.WochentischRecipes.shoppingIngredients(latestRecipe,latest.ingredients)),catalogSourceId:latest.id,catalogSourceVersion:Number.isInteger(latest.version)?latest.version:1});
    selectedCookServings=Math.max(1,Math.min(12,Number(latestRecipe.servings)||selectedCookServings||2));
    await invalidateRecipeProgress(dish);save();renderCooking();renderDishes();renderCalendar();showToast('Standardrezept wurde übernommen.');
  });panel.append(apply);
}
function setView(view,{render=true}={}){recipeOpenSequence++;closeProfileActionsMenu();const views={home:'#home-view',week:'#week-view',dishes:'#dishes-view',shopping:'#shopping-view',cooking:'#cooking-view','catalog-admin':'#catalog-admin-view'};if(!views[view]||view==='home'||(view==='catalog-admin'&&!catalogEditPermission))view='week';if(savedView()==='cooking'&&view!=='cooking')void saveCookingProgress();try{localStorage.setItem(lastViewStorageKey,view)}catch(error){}Object.entries(views).forEach(([name,selector])=>$(selector).classList.toggle('hidden',name!==view));document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===view));const labels={week:'Wochenplan',dishes:'Meine Gerichte',shopping:'Einkaufszettel',cooking:'Zubereiten','catalog-admin':'Standardkatalog verwalten'};$('#crumb-view').textContent=labels[view]||'';$('#crumb-view').hidden=view==='home';$('#crumb-separator').hidden=view==='home';if(render&&view==='dishes')renderDishes();if(render&&view==='shopping')renderShoppingList();if(render&&view==='cooking')renderCooking();if(render&&view==='catalog-admin')renderCatalogAdmin();if(typeof syncDesignNavigation==='function')syncDesignNavigation()}
function savedSidebarCollapsed(){try{return localStorage.getItem(sidebarCollapsedStorageKey)==='true'}catch(error){return false}}
function updateMenuToggleState(){const compact=compactNavigationQuery.matches,open=$('#sidebar').classList.contains('mobile-open'),collapsed=$('.app-shell').classList.contains('sidebar-collapsed'),menuLabel=open?'Menü schließen':'Menü öffnen',sidebarLabel=collapsed?'Seitenleiste ausklappen':'Seitenleiste einklappen';$('#menu-toggle').setAttribute('aria-expanded',String(compact&&open));$('#menu-toggle').setAttribute('aria-label',menuLabel);$('#menu-toggle').title=menuLabel;$('#sidebar-toggle').setAttribute('aria-expanded',String(!collapsed));$('#sidebar-toggle').setAttribute('aria-label',sidebarLabel);$('#sidebar-toggle').title=sidebarLabel;$('#sidebar-toggle').firstElementChild.textContent=collapsed?'›':'‹'}
function openProfileActionsMenu({focusFirst=false}={}){const menu=$('#profile-actions-menu'),toggle=$('#profile-menu-toggle');menu.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','Kontomenü schließen');toggle.title='Kontomenü schließen';if(focusFirst)menu.querySelector('button')?.focus()}
function closeProfileActionsMenu({restoreFocus=false}={}){const menu=$('#profile-actions-menu'),toggle=$('#profile-menu-toggle');if(menu.hidden)return;menu.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Kontomenü öffnen');toggle.title='Kontomenü öffnen';if(restoreFocus)toggle.focus()}
function closeMobileMenu(){$('#sidebar').classList.remove('mobile-open');$('#menu-backdrop').hidden=true;closeProfileActionsMenu();updateMenuToggleState()}
function toggleMobileMenu(){const open=$('#sidebar').classList.toggle('mobile-open');if(!open)closeProfileActionsMenu();$('#menu-backdrop').hidden=!open;updateMenuToggleState()}
function setSidebarCollapsed(collapsed){const shouldCollapse=Boolean(collapsed)&&!compactNavigationQuery.matches;$('.app-shell').classList.toggle('sidebar-collapsed',shouldCollapse);try{localStorage.setItem(sidebarCollapsedStorageKey,String(Boolean(collapsed)))}catch(error){}updateMenuToggleState()}
function applyResponsiveNavigation(){const compact=compactNavigationQuery.matches;$('#sidebar').classList.remove('mobile-open');$('#menu-backdrop').hidden=true;closeProfileActionsMenu();$('.app-shell').classList.toggle('sidebar-collapsed',!compact&&savedSidebarCollapsed());updateMenuToggleState()}
$('#shopping-done-toggle').addEventListener('click',()=>{shoppingDoneExpanded=!shoppingDoneExpanded;syncShoppingDoneDisclosure()});
const systemTheme=window.matchMedia('(prefers-color-scheme: dark)');let themeOverride=null;
function updateThemeButton(){const button=$('#theme-toggle'),icon=button.querySelector('.sidebar-action-icon'),label=themeOverride?(systemTheme.matches?'Dark Mode':'Light Mode'):(systemTheme.matches?'Light Mode':'Dark Mode');icon.textContent=label==='Dark Mode'?'☾':'☀';button.querySelector('.theme-toggle-label').textContent=label;button.setAttribute('aria-label',`${label} aktivieren`);button.title=`${label} aktivieren`}
function applyTheme(){const link=$('#theme-stylesheet');link.media=themeOverride?(themeOverride==='dark'?'all':'not all'):'(prefers-color-scheme: dark)';updateThemeButton()}
function toggleTheme(){themeOverride=themeOverride?null:systemTheme.matches?'light':'dark';applyTheme()}
const installButton=$('#install-app');
const installDialog=$('#install-dialog');
const standaloneDisplay=window.matchMedia('(display-mode: standalone)');
let pendingInstallPrompt=null;
let appInstalled=false;

function updateInstallButton(){
  installButton.hidden=appInstalled||standalonePwa();
}

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  pendingInstallPrompt=event;
});
window.addEventListener('appinstalled',()=>{
  appInstalled=true;
  pendingInstallPrompt=null;
  updateInstallButton();
});
standaloneDisplay.addEventListener('change',updateInstallButton);
updateInstallButton();

installButton.addEventListener('click',async()=>{
  closeProfileActionsMenu({restoreFocus:true});
  const prompt=pendingInstallPrompt;
  pendingInstallPrompt=null;
  if(prompt){
    try{
      await prompt.prompt();
      return;
    }catch(error){
      console.debug('Installationsdialog konnte nicht geöffnet werden:',error);
    }
  }

  const userAgent=navigator.userAgent;
  const appleMobile=/iPhone|iPad|iPod/.test(userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let instructions='Öffne das Browsermenü und wähle „Installieren“ oder „Zum Startbildschirm hinzufügen“, falls verfügbar.';
  if(appleMobile){
    instructions='Öffne Wochentisch in Safari. Tippe auf „Teilen“ und dann auf „Zu Home-Bildschirm hinzufügen“. Aktiviere „Als Web-App öffnen“, falls die Option angezeigt wird, und tippe auf „Hinzufügen“.';
  }else if(/Macintosh/.test(userAgent)&&/Safari/.test(userAgent)&&!/Chrome|Chromium|Edg/.test(userAgent)){
    instructions='Wähle in Safari „Ablage“ → „Zum Dock hinzufügen“ und bestätige mit „Hinzufügen“.';
  }
  $('#install-instructions').textContent=instructions;
  installDialog.showModal();
});

$('#profile-menu-toggle').addEventListener('click',()=>{$('#profile-actions-menu').hidden?openProfileActionsMenu():closeProfileActionsMenu()});
$('#profile-menu-toggle').addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();openProfileActionsMenu({focusFirst:true})}});
document.addEventListener('click',event=>{if(!document.getElementById('account-dialog')?.open&&!event.target.closest('.profile-menu-anchor'))closeProfileActionsMenu()});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.getElementById('account-dialog')?.open&&!$('#profile-actions-menu').hidden){event.preventDefault();closeProfileActionsMenu({restoreFocus:true})}});
$('#theme-toggle').addEventListener('click',()=>{toggleTheme();closeProfileActionsMenu({restoreFocus:true})});systemTheme.addEventListener('change',updateThemeButton);applyTheme();$('#menu-toggle').addEventListener('click',toggleMobileMenu);$('#sidebar-toggle').addEventListener('click',()=>setSidebarCollapsed(!$('.app-shell').classList.contains('sidebar-collapsed')));compactNavigationQuery.addEventListener('change',applyResponsiveNavigation);applyResponsiveNavigation();$('#menu-backdrop').addEventListener('click',closeMobileMenu);document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.view==='catalog-admin')void openCatalogAdmin();else setView(b.dataset.view);closeMobileMenu()}));document.querySelectorAll('[data-home-view]').forEach(b=>b.addEventListener('click',()=>{setView(b.dataset.homeView)}));$('#catalog-admin-add').addEventListener('click',()=>void openNewCatalogDish());$('#catalog-admin-search').addEventListener('input',renderCatalogAdmin);$('#home-breadcrumb').addEventListener('click',()=>setView(window.matchMedia('(max-width: 700px)').matches?'home':'week'));window.matchMedia('(max-width: 700px)').addEventListener('change',event=>{if(!event.matches&&$('#home-view').classList.contains('hidden')===false)setView('week')});$('#shopping-btn').addEventListener('click',openShoppingList);$('#shopping-back').addEventListener('click',()=>setView('week'));$('#shopping-item-input').addEventListener('input',renderShoppingItemSuggestions);$('#shopping-item-input').addEventListener('keydown',event=>{if(event.key==='Escape'){$('#shopping-item-suggestions').hidden=true;event.currentTarget.setAttribute('aria-expanded','false')}});$('#shopping-add-form').addEventListener('submit',event=>{
  event.preventDefault();
  submitManualShoppingItem(window.WochentischRecipes.parseShoppingItem(shoppingInput.value));
});
$('#prev-week').addEventListener('click',()=>{weekOffset--;renderCalendar()});$('#next-week').addEventListener('click',()=>{weekOffset++;renderCalendar()});$('#today-btn').addEventListener('click',()=>{weekOffset=0;renderCalendar()});
$('#dish-ingredient-input').addEventListener('input',renderDishIngredientSuggestions);$('#dish-ingredient-input').addEventListener('keydown',event=>{if(event.key!=='Enter')return;event.preventDefault();const value=normalizeIngredient(event.currentTarget.value);if(value)addDishIngredient(value)});
$('#dish-ingredient').addEventListener('input',renderMainIngredientSuggestions);$('#dish-ingredient').addEventListener('keydown',event=>{if(event.key==='Enter'&& !$('#dish-main-ingredient-suggestions').hidden){event.preventDefault();$('#dish-main-ingredient-suggestions').querySelector('.pantry-suggestion')?.click()}});
$('#dish-time').addEventListener('input',event=>{$('#dish-time-output').textContent=`${timeBlocks[Number(event.currentTarget.value)]||30} Min.`});
$('#mix-btn').addEventListener('click',openPantryPlanner);
$('#pantry-close').addEventListener('click',()=>$('#pantry-dialog').close());
$('#pantry-cancel').addEventListener('click',()=>$('#pantry-dialog').close());
$('#pantry-input').addEventListener('input',renderPantryEditor);
$('#pantry-input').addEventListener('keydown',event=>{if(event.key!=='Enter')return;event.preventDefault();const value=normalizeIngredient(event.currentTarget.value);if(!value){$('#pantry-form').requestSubmit();return}const options=availablePantryIngredients(),key=ingredientKey(value),suggestion=options.find(name=>ingredientKey(name)===key)||options.find(name=>ingredientKey(name).startsWith(key)&&!pantryDraft.some(item=>ingredientKey(item)===ingredientKey(name)));addPantryIngredient(suggestion||value)});
$('#pantry-form').addEventListener('submit',async event=>{event.preventDefault();const pantry=pantryDraft.slice(),unmatched=pantry.filter(item=>!state.dishes.some(d=>d.type!=='baking'&&(d.ingredients||[]).some(i=>ingredientMatches(item,i))));let hasEmptyDays;try{hasEmptyDays=replaceRangePlan(pantry)}catch(error){showToast(error.message);return}$('#pantry-dialog').close();if(!await renderCalendar({shuffleAnimation:true}))return;showCookingPlanToast(hasEmptyDays?'Keine passenden Gerichte zum Würfeln verfügbar. Backrezepte bleiben im Plan.':unmatched.length?`7 Tage gemischt. Keine passenden Gerichte für: ${unmatched.join(', ')}`:'Deine nächsten 7 Tage wurden neu gemischt.',{duration:4500})});
function updateDishTypeFields(){const baking=selectedRecipeType($('#dish-type'))==='baking';$('.dish-main-ingredient-field').hidden=baking;$('#dish-form').classList.toggle('is-baking-recipe',baking);if(baking){$('#dish-main-ingredient-suggestions').hidden=true;$('#dish-ingredient').setAttribute('aria-expanded','false')}}
$('#dish-type').addEventListener('click',event=>{const button=event.target.closest('button[data-type]');if(button){setRecipeTypeFilter($('#dish-type'),button.dataset.type);updateDishTypeFields();renderRecipeForm()}});
function deleteDish(){
  const id=$('#dish-id').value,dish=state.dishes.find(item=>item.id===id);
  if(!dish||!confirm(`„${dish.name}“ wirklich löschen? Das Rezept wird auch aus dem Wochenplan entfernt.`))return;
  if(window.WochentischCookingPlan){for(const entry of Object.values(window.WochentischCookingPlan.normalizeEntries(state)))if(entry.dishId===id)state=window.WochentischCookingPlan.remove(state,entry.id)}
  void removeCatalogImportForDish(id);state.dishes=state.dishes.filter(item=>item.id!==id);
  Object.entries(state.plans).forEach(([week,days])=>days.forEach((day,dayIndexValue)=>{const pins=state.pinnedMeals?.[week]?.[dayIndexValue]||[];for(let i=day.length-1;i>=0;i--)if(day[i]===id){day.splice(i,1);pins.splice(i,1)}}));
  void removeDishProgressForCurrentScope(id);save();$('#dish-dialog').close();renderDishes();renderCalendar();showToast('Rezept gelöscht.');
}
$('#add-dish-btn').addEventListener('click',()=>openRecipeCreation(selectedRecipeType($('#dishes-type'))));$('#starter-add').addEventListener('click',()=>openRecipeCreation(selectedRecipeType($('#dishes-type'))));$('#search-dishes').addEventListener('input',renderDishes);$('#dishes-type').addEventListener('click',event=>{const button=event.target.closest('button[data-type]');if(!button)return;setRecipeTypeFilter($('#dishes-type'),button.dataset.type);renderDishes()});$('#close-dish-dialog').addEventListener('click',closeDishEditor);$('#cancel-dialog').addEventListener('click',closeDishEditor);$('#delete-dish').addEventListener('click',deleteDish);
$('#recipe-add-ingredient').addEventListener('click',()=>{
  const container=$('#recipe-ingredient-rows');
  const previous=container.querySelector('.is-quick-entry');
  if(previous){
    previous.classList.remove('is-quick-entry');
    const note=previous.querySelector('[data-recipe-field=note]');
    if(!note.value.trim()){
      note.hidden=true;
      previous.querySelector('.recipe-ingredient-note-toggle').setAttribute('aria-expanded','false');
    }
  }
  const name=appendRecipeIngredientRow(container);
  recipeIngredientPage=container.children.length-1;
  updateRecipePagers();
  revealDishEditorField(recipeEditorDialog,name);
  name.focus({preventScroll:true});
});
$('#recipe-add-step').addEventListener('click',()=>{
  const container=$('#recipe-step-rows');
  if(container.children.length>=100)return;
  const step=appendRecipeStepRow(container);
  recipeStepPage=container.children.length-1;
  updateRecipeStepActions(container);
  revealDishEditorField(recipeEditorDialog,step);
  step.focus({preventScroll:true});
});
$('#dish-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(typeof renderRecipeForm==='function'){for(const key of ['name','ingredients','nutrition'])if(!validateRecipeSection(key))return;}
  const pendingIngredient=$('#dish-ingredient-input').value.trim();if(pendingIngredient)addDishIngredient(pendingIngredient);
  const id=$('#dish-id').value,name=$('#dish-recipe-title').value.trim(),type=selectedRecipeType($('#dish-type')),ingredient=$('#dish-ingredient').value.trim(),time=Number(document.getElementById('dish-minutes')?.value)||timeBlocks[Number($('#dish-time').value)]||30,nutrition=nutritionFromDishForm(),catalogMode=recipeEditorMode==='catalog';
  if(!name)return;
  let recipe;try{recipe=recipeEditorValue()}catch(error){$('#dish-form-error').textContent=error.message;$('#dish-form-error').hidden=false;return}
  const ingredients=cleanIngredients((recipe?.ingredients||[]).map(item=>item.name));
  const duplicate=!catalogMode&&(!trialEditor||trialEditor.promote)&&collectionDishes().find(d=>d.id!==id&&(d.name.trim().toLocaleLowerCase('de-DE')===name.toLocaleLowerCase('de-DE')||dishFingerprint(d.name,d.ingredient,d.ingredients)===dishFingerprint(name,ingredient,ingredients)));
  if(duplicate){const error=$('#dish-form-error');error.textContent=`Ähnliches Gericht existiert bereits: ${duplicate.name}`;error.hidden=false;$('#dish-recipe-title').focus();return}
  if(catalogMode){void saveCatalogDishDraft({id,name,type,ingredient,time,ingredients,recipe,nutrition});return}
  if(((!trialEditor?.date&&dishImport?.result.unassigned.length)||sectionImportHasUnreviewed())&&!confirm('Nicht zugeordnete oder nachträglich geänderte Inhalte aus dem Quelltext und noch nicht erkannte Screenshots werden nicht gespeichert. Rezept trotzdem speichern?'))return;
  const existing=state.dishes.find(d=>d.id===id);
  if(trialEditor&&(trialEditor.scope!==authScope||trialEditor.householdId!==currentHouseholdId||(id&&!sameValue(existing,trialEditor.original)))){
    recipeEditorError('Das Probegericht oder der Haushalt wurde inzwischen geändert. Öffne den Eintrag erneut.');return
  }
  const fields={name,type,ingredient,time,ingredients,emoji:emojiMap[ingredient]||'🍽️',nutrition,recipe};
  const rawSource=trialEditor?.date?dishImport?.source:trialSourcePanel.hidden?null:trialSourceInput.value;
  if(rawSource!=null){
    const source=rawSource.replaceAll(String.fromCharCode(0),'');
    if(source.length>trialSourceInput.maxLength){recipeEditorError('Der Rezepttext ist zu lang.',trialSourceInput);return}
    if(source.trim()||existing?.trialSource!==undefined)fields.trialSource=source.trim()?source:'';
  }
  if(trialEditor?.date){
    const date=rangeDates().find(day=>keyFor(day)===trialEditor.date);
    if(!date){recipeEditorError('Der ausgewählte Tag ist nicht mehr im sichtbaren Zeitraum.');return}
    const dish={id:newId(),...fields,isTrial:true,catalogSourceId:null,catalogSourceVersion:null};
    if(!planDayDish(date,dish,{trial:true,onError:recipeEditorError})){
      $('#dish-form-error').scrollIntoView({block:'nearest'});return
    }
    $('#dish-dialog').close();return
  }
  const promoting=Boolean(trialEditor?.promote);
  if(promoting)fields.isTrial=false;
  if(existing){const oldFingerprint=window.WochentischRecipes.fingerprint(existing);Object.assign(existing,fields);if(oldFingerprint!==window.WochentischRecipes.fingerprint(existing))void invalidateRecipeProgress(existing)}
  else state.dishes.push({id:newId(),...fields,catalogSourceId:null,catalogSourceVersion:null});
  save();$('#dish-form-error').hidden=true;$('#dish-form-error').textContent='';$('#dish-dialog').close();renderDishes();renderCalendar();if(savedView()==='cooking')renderCooking();showToast(promoting?'In Meine Gerichte übernommen.':trialEditor?'Probegericht aktualisiert.':existing?'Rezept aktualisiert.':'Rezept hinzugefügt.')
});
$('#catalog-btn').addEventListener('click',openCatalog);$('#close-catalog').addEventListener('click',event=>{event.preventDefault();const dialog=$('#catalog-dialog');if(dialog.open)dialog.close()});$('#catalog-dialog').addEventListener('click',event=>{if(event.target===$('#catalog-dialog'))$('#catalog-dialog').close()});
$('#sync-status-conflicts').addEventListener('click',openConflictReview);$('#close-conflicts').addEventListener('click',()=>$('#conflict-dialog').close());$('#conflict-cloud-all').addEventListener('click',takeCloudStateForAllConflicts);
window.addEventListener('wochentisch:update-ready',event=>showToast('Ein App-Update ist bereit. Deine lokalen Änderungen bleiben erhalten.',{actionLabel:'Jetzt aktualisieren',duration:12000,scopeBound:false,onAction:()=>window.activateWochentischUpdate?.(event.detail)}));
window.addEventListener('wochentisch:update-blocked',event=>showToast('Schließe zuerst die offene Eingabe. Danach kannst du das Update starten.',{actionLabel:'Jetzt aktualisieren',duration:20000,scopeBound:false,onAction:()=>window.activateWochentischUpdate?.(event.detail)}));
$('#close-chooser').addEventListener('click',()=>{const dialog=$('#choose-dialog');if(dialog.open)dialog.close()});$('#choose-dialog').addEventListener('click',event=>{if(event.target===$('#choose-dialog'))$('#choose-dialog').close()});
$('#note-close').addEventListener('click',()=>{state.noteHidden=true;$('#bottom-note').classList.add('hidden');save()});
if(typeof initializeDesign==='function')initializeDesign();
if(state.noteHidden)$('#bottom-note').classList.add('hidden');updateCounts();


[['pantry-input',renderPantryEditor],['dish-ingredient-input',renderDishIngredientSuggestions],['dish-ingredient',renderMainIngredientSuggestions],['shopping-item-input',renderShoppingItemSuggestions]].forEach(([id,render])=>bindIngredientSuggestions(document.getElementById(id),render));

initializePlanningUI();
