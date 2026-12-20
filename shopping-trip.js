globalThis.ShoppingTrip=(()=>{
  const find=s=>document.querySelector(s)
  function el(tag,text,cls){
    const node=document.createElement(tag)
    if(text!=null)node.textContent=text
    if(cls)node.className=cls
    return node
  }
  const screen=el('dialog'),panel=el('dialog')
  screen.id='trip-screen'
  panel.id='trip-panel'
  document.body.append(screen,panel)
  screen.setAttribute('aria-labelledby','trip-title')
  panel.setAttribute('aria-labelledby','trip-heading')
  screen.innerHTML=`
    <div id="trip"><header>
      <div class="line"><button class="cart" aria-label="Zur Einkaufsliste">‹</button>
      <h1 id="trip-title"></h1><button id="trip-add" aria-label="Artikel hinzufügen">＋</button>
      <button id="trip-menu" aria-label="Markteinstellungen">•••</button></div>
      <div id="trip-status" class="line" aria-live="polite"><b></b><small></small><button id="trip-undo" hidden></button></div>
      <div id="trip-track"><div></div></div><small id="trip-network"></small>
    </header><div id="trip-list"></div>
    <footer><button id="trip-done"></button><button class="trip-primary" id="trip-end">Beenden</button></footer></div>`
  const start=find('#trip-start'),invite=find('#trip-invite'),list=find('#trip-list')
  const label=s=>[s.chain,s.branch].filter(Boolean).join(' · ')
  const blank=()=>({stores:[],items:[],active:null})
  const online=()=>navigator.onLine&&cloudReady&&currentHouseholdId&&authClient
  let data=blank(),scope='',session=null,store=null,route=[],busy=false,request=0,stale=false
  let opened=new Set(),pending=new Set(),later=new Set(),events=new Map(),timer,wake,refreshTimer
  const undo=find('#trip-undo'),batch=new Map()
  let undoTimer
  function clearUndo(){
    clearTimeout(undoTimer)
    batch.clear()
    undo.hidden=true
  }
  function updateUndo(){
    clearTimeout(undoTimer)
    undo.hidden=!batch.size
    undo.textContent='↶ Rückgängig ('+batch.size+')'
    undo.setAttribute('aria-label',batch.size+' Häkchen rückgängig machen')
    undoTimer=setTimeout(clearUndo,5000)
  }
  undo.onclick=()=>{
    if(!session)return
    const current=new Map(rows().map(r=>[r.key,r]))
    for(const [key,weeks] of batch){
      const r=current.get(key)
      if(!r?.checked)continue
      for(const week of weeks){
        if(!r.item.weekKeys.has(week)||!state.shoppingChecks[week])continue
        delete state.shoppingChecks[week][key]
        if(!Object.keys(state.shoppingChecks[week]).length)delete state.shoppingChecks[week]
      }
      events.delete(key)
      pending.delete(key)
      opened.add(r.section)
    }
    clearUndo()
    clearTimeout(timer)
    save()
    render()
  }
  const memoryKey=()=> 'shopping-trip:'+currentUserId+':'+(currentHouseholdId||cookingHouseholdScopeId||'local')
  function reset(){
    request++
    clearTimeout(refreshTimer)
    leave()
    scope=''
    store=null
    data=blank()
    invite.hidden=true
    start.hidden=false
    invite.textContent=''
    stale=false
  }
  function ensureScope(){
    const next=memoryKey()
    if(scope===next)return
    reset()
    scope=next
    try{data=JSON.parse(localStorage.getItem(scope))||blank()}catch{}
    banner()
  }
  function banner(){
    const t=data.active,s=data.stores.find(s=>s.id===t?.store_id)
    const joined=t?.participants.includes(currentUserId)
    invite.hidden=!s
    if(s)invite.textContent=(joined?'Einkauf fortsetzen':(t.starter||'Jemand')+' kauft ein · Beitreten')+' · '+label(s)
    start.hidden=!!s
    if(screen.open){
      const shared=data.active?.shared
      if(shared)events.clear()
      find('#trip-network').textContent=!online()?'Offline · Lokal gespeichert':session?.local?'Lokaler Einkauf':stale?'Verbindung wird geprüft …':shared?'Gemeinsam · Lernen pausiert':''
    }
  }
  async function load(){
    ensureScope()
    if(!online()){banner();return}
    const id=++request,h=currentHouseholdId
    const read=table=>authClient.from(table).select('*').eq('household_id',h)
    try{
      const results=await Promise.all([read('shopping_stores'),read('shopping_store_items'),read('shopping_sessions').is('ended_at',null)])
      if(id!==request)return
      if(results.some(r=>r.error))throw Error('Marktdaten konnten nicht geladen werden.')
      const [stores,items,trips]=results.map(r=>r.data)
      data={stores,items,active:trips[0]||null}
      stale=false
      try{localStorage.setItem(scope,JSON.stringify(data))}catch{}
      if(session&&!session.local&&session.id!==data.active?.id){
        leave()
        showToast('Einkauf beendet.')
      }
      store=stores.find(s=>s.id===store?.id)||store
      // Keep the walk stable during a trip, even if another device changes the route.
      if(session)for(const name of store.sections)if(!route.includes(name))route.push(name)
      banner()
      if(screen.open)render()
    }catch(error){
      if(id===request){stale=true;banner();throw error}
    }
  }
  function schedule(){
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(()=>{
      if(busy){schedule();return}
      load().catch(()=>{})
    },250)
  }
  function subscribe(channel){
    for(const table of ['shopping_stores','shopping_sessions']){
      channel.on('postgres_changes',{event:'*',schema:'public',table,filter:'household_id=eq.'+currentHouseholdId},schedule)
    }
    schedule()
  }
  async function command(op,params={}){
    if(!online()||session?.local)throw Error('Dafür brauchst du einen verbundenen Einkauf.')
    const before=scope
    const {data:id,error}=await authClient.rpc('shopping_trip_v1',{h:currentHouseholdId,op,p:params})
    if(scope!==before||before!==memoryKey())throw Error('Haushalt gewechselt.')
    if(error){
      schedule()
      throw Error(error.code==='23505'?'Markt oder Einkauf existiert bereits.':error.message==='stale store'?'Markt wurde geändert. Bitte erneut öffnen.':'Änderung nicht gespeichert. Bitte erneut versuchen.')
    }
    await load()
    if(scope!==before||before!==memoryKey())throw Error('Haushalt gewechselt.')
    return id
  }
  function edit(op,params){
    return command(op,{store:store.id,revision:editingRevision,...params})
  }
  let editingRevision
  function problem(message){
    if(panel.open){
      panel.querySelector('[role=alert]')?.remove()
      const error=el('p',message)
      error.setAttribute('role','alert')
      panel.prepend(error)
      panel.scrollTop=0
    }else if(screen.open)find('#trip-network').textContent=message
    else showToast(message)
  }
  async function run(fn){
    if(busy)return
    busy=true
    try{await fn()}catch(error){problem(error.message)}finally{busy=false}
  }
  function button(text,fn,cls){
    const b=el('button',text,cls)
    b.type='button'
    b.onclick=()=>run(fn)
    return b
  }
  function sheet(title,...nodes){
    const heading=el('h2',title)
    heading.id='trip-heading'
    panel.replaceChildren(heading,...nodes,button('Schließen',()=>panel.close(),'trip-close'))
    panel.showModal()
    panel.scrollTop=0
  }
  function field(placeholder,value='',max=60){
    const input=el('input')
    input.setAttribute('aria-label',placeholder)
    input.placeholder=placeholder
    input.maxLength=max
    input.value=value
    return input
  }
  function draft(chain){
    return {chain,branch:'',sections:ShoppingRoute.template(chain),locked:[],samples:[],learning:true}
  }
  function markets(local=false){
    const choices=ShoppingRoute.chains.flatMap(chain=>{
      const matches=data.stores.filter(s=>s.chain===chain)
      return matches.length?matches:[draft(chain)]
    }).concat(data.stores.filter(s=>!ShoppingRoute.chains.includes(s.chain)))
    let last
    try{last=localStorage.getItem(scope+':last')}catch{}
    choices.sort((a,b)=>Number(b.id===last)-Number(a.id===last))
    sheet('Markt auswählen',...choices.map(s=>button(label(s),()=>begin(s,local))),
      ...(!local&&online()?[button('＋ Markt oder Filiale',addStore)]:[]))
  }
  function addStore(){
    const chain=field('Markt, z. B. Lidl','',50),branch=field('Filiale (optional)')
    sheet('Markt hinzufügen',chain,branch,button('Speichern',async()=>{
      const name=chain.value.trim()
      if(!name)throw Error('Bitte einen Markt eintragen.')
      const known=ShoppingRoute.chains.find(c=>c.toLowerCase()===name.toLowerCase())
      const s=draft(known||name)
      await command('create',{chain:s.chain,branch:branch.value,sections:s.sections})
      markets()
    },'trip-primary'))
  }
  async function begin(s,local){
    if(local||!online()){
      enter({local:true,range_start:keyFor(rangeStart()),shared:true},s)
      return
    }
    if(!s.id){
      const id=await command('create',{chain:s.chain,sections:s.sections})
      s=data.stores.find(x=>x.id===id)
    }
    if(!s)throw Error('Markt bitte erneut auswählen.')
    const id=await command('start',{store:s.id,date:keyFor(rangeStart())})
    if(data.active?.id===id)enter(data.active,data.stores.find(x=>x.id===s.id))
  }
  async function join(){
    const t=data.active
    if(!t)return
    if(online()){
      await load()
      if(t.id!==data.active?.id)throw Error('Einkauf ist nicht mehr aktiv.')
    }
    if(!t.participants.includes(currentUserId))await command('join',{trip:t.id})
    if(data.active?.id===t.id)enter(data.active,data.stores.find(s=>s.id===t.store_id))
  }
  start.onclick=()=>run(async()=>{
    try{await load()}catch{
      return sheet('Verbindung fehlt',button('Lokal einkaufen',()=>markets(true)))
    }
    if(data.active)return join()
    markets()
  })
  invite.onclick=()=>run(join)
  async function stayAwake(){
    if(!screen.open||document.hidden||wake&&!wake.released)return
    try{
      wake=await navigator.wakeLock?.request('screen')
      if(!screen.open)wake?.release()
    }catch{}
  }
  function enter(t,s){
    if(!s)throw Error('Markt nicht gefunden.')
    panel.close()
    session=t
    store=s
    try{if(s.id)localStorage.setItem(scope+':last',s.id)}catch{}
    route=ShoppingRoute.order(s)
    setView('shopping')
    opened=new Set(available().slice(0,2))
    render()
    screen.showModal()
    screen.scrollTop=0
    banner()
    stayAwake()
  }
  function leave(){
    const wasOpen=screen.open
    panel.close()
    screen.close()
    session=null
    clearUndo()
    clearTimeout(timer)
    pending.clear()
    later.clear()
    events.clear()
    wake?.release()
    wake=null
    if(wasOpen&&scope===memoryKey())renderShoppingList()
  }
  screen.oncancel=e=>{e.preventDefault();leave()}
  find('#trip .cart').onclick=leave
  window.addEventListener('online',schedule)
  window.addEventListener('offline',banner)
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){schedule();stayAwake()}
  })
  function tripDate(){return new Date(session.range_start+'T00:00:00')}
  function assignments(){return data.items.filter(i=>i.store_id===store.id)}
  function rows(){
    const overrides=new Map(assignments().map(i=>[i.item_key,i.section]))
    return Array.from(shoppingListItems(tripDate()).counts.values(),item=>{
      const key=manualItemKey(item.name)
      const section=overrides.get(key)||ShoppingRoute.section(item.name,WochentischIngredients.shoppingCategory(item.name))
      return {key,item,checked:shoppingListItemChecked(key,item),section:route.includes(section)?section:'Sonstiges'}
    }).sort((a,b)=>a.item.name.localeCompare(b.item.name,'de'))
  }
  function available(){
    const names=new Set(rows().filter(r=>!r.checked&&!later.has(r.key)).map(r=>r.section))
    return route.filter(s=>names.has(s))
  }
  function advance(){
    pending.clear()
    const active=available()
    const lost=[...opened].filter(name=>name!==null&&!active.includes(name))
    for(const name of lost)opened.delete(name)
    if(lost.length||!opened.size){
      for(const name of active){
        if(opened.size>=2)break
        opened.add(name)
      }
    }
    if(later.size&&!active.length)opened.add(null)
    render()
  }
  function toggle(r){
    const current=rows().find(x=>x.key===r.key)
    if(!current||current.checked!==r.checked){panel.close();render();return}
    const change=changeShoppingCheck(current.item)
    if(!change)return
    if(change.checking){
      if(!pending.size)clearUndo()
      batch.set(r.key,change.changedWeeks)
      pending.add(r.key)
      if(!session.shared&&!data.active?.shared&&store.learning)events.set(r.key,{time:Date.now(),section:r.section})
    }else{
      events.delete(r.key)
      batch.delete(r.key)
      pending.delete(r.key)
    }
    later.delete(r.key)
    updateUndo()
    save()
    render()
    clearTimeout(timer)
    timer=setTimeout(advance,1800)
  }
  const icons=new Map([
    ['Obst & Gemüse','M12 8C1 2 1 15 7 21c2 2 3 0 5 0s3 2 5 0C23 15 23 2 12 8ZM12 8Q12 4 9 2M13 5Q14 1 19 2Q18 6 13 5Z'],
    ['Backwaren','M4 13C-1 11 2 4 8 4h8c6 0 9 7 4 9v5q0 2-2 2H6q-2 0-2-2ZM8 4l2 5m3-5 2 5'],
    ['Fleisch & Fisch','M2 12Q12 1 19 12Q12 23 2 12ZM18 12l4-5v10ZM7 8q4 4 0 8'],
    ['Kühlregal','M5 9l4-5V2h8v2l3 5v12H5ZM5 9h15M14 9l3-5H9M14 9v12'],
    ['Frühstück','M4 8h13v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6ZM17 9h2a3 3 0 0 1 0 6h-2M7 2v3m5-3v3'],
    ['Nudeln & Reis','M2 11h20Q21 20 12 20T2 11ZM8 21h8M7 11V5l14-3M10 11V6l11-1M13 11V8'],
    ['Konserven & Soßen','M5 4h14v16H5ZM5 8h14M5 16h14M4 4h16M4 20h16'],
    ['Backen & Gewürze','M6 8h12l2 13H4ZM8 8V3h8v5M12 12v5m-2-2h4'],
    ['Snacks','M5 2h14l-2 10 2 10H5l2-10ZM6 6h12M6 18h12'],
    ['Getränke','M9 2h6v5l3 4v10H6V11l3-4ZM9 5h6M6 13h12M6 18h12'],
    ['Haushalt & Pflege','M7 10h10q2 0 2 3v8H5v-8q0-3 2-3ZM9 10V6h6v4M12 6V3h6'],
    ['Tiefkühl','M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4M17 18l-1-4 4-1M4 13l4 1-1 4M17 6l-1 4 4 1'],
  ])
  function icon(d){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('aria-hidden','true')
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('d',d)
    svg.append(path)
    return svg
  }
  function itemButton(r,action){
    const b=button('',action,'item')
    b.setAttribute('aria-pressed',String(r.checked))
    b.append(el('i'),el('span',r.item.name),el('small',shoppingLabels(r.item).amountLabel))
    return b
  }
  function tile(r){
    let press,held=false
    const b=itemButton(r,()=>{if(!held)toggle(r);held=false})
    b.onpointerdown=e=>{
      held=false
      clearTimeout(press)
      press=setTimeout(()=>{
        if(b.isConnected){held=true;options(r)}
      },550)
      b.onpointermove=move=>{
        if(Math.hypot(move.clientX-e.clientX,move.clientY-e.clientY)>9)clearTimeout(press)
      }
    }
    b.onpointerup=b.onpointercancel=b.onpointerleave=()=>clearTimeout(press)
    b.oncontextmenu=e=>{e.preventDefault();clearTimeout(press);held=true;options(r)}
    return b
  }
  function render(){
    if(!session)return
    const all=rows(),n=all.filter(r=>r.checked).length
    find('#trip-title').textContent=label(store)
    find('#trip-status b').textContent=!all.length?'Liste leer':n===all.length?'Alles im Wagen':'Noch '+(all.length-n)+' Artikel'
    find('#trip-status small').textContent=n+' von '+all.length
    find('#trip-track div').style.width=(all.length?100*n/all.length:0)+'%'
    find('#trip-done').textContent='✓ Erledigt · '+n
    const blocks=[]
    for(const name of [...route,null]){
      const group=all.filter(r=>(!r.checked||pending.has(r.key))&&(later.has(r.key)?name===null:r.section===name))
      if(!group.length)continue
      const section=el('section'),items=el('div')
      const toggle=button('',()=>{
        if(opened.has(name))opened.delete(name)
        else opened.add(name)
        render()
      },'group')
      toggle.append(icon(icons.get(name)||'M4 5h16v15H4ZM4 10h16M9 14h6'),name||'Für später',
        el('span',group.filter(r=>!r.checked).length),icon('M6 9l6 6 6-6'))
      toggle.setAttribute('aria-expanded',String(opened.has(name)))
      if(opened.has(name))items.append(...group.map(tile))
      section.append(toggle,items)
      blocks.push(section)
    }
    list.replaceChildren(...blocks)
  }
  function options(r){
    sheet(r.item.name,el('small',label(store)+' · '+r.section),
      ...(!session.local&&online()?[button('Bereich ändern',()=>assign(r.key,r.item.name))]:[]),
      button('Menge bearbeiten',()=>quantity(r)),
      button(later.has(r.key)?'Zurück in den Bereich':'Für später zurückstellen',()=>{
        if(later.has(r.key))later.delete(r.key)
        else later.add(r.key)
        panel.close()
        advance()
      }))
  }
  function quantity(r){
    const {recipe,quantity}=shoppingLabels(r.item)
    if(!quantity&&!recipe?.editable)throw Error('Für diesen Artikel ist keine Menge hinterlegt.')
    const input=quantity&&field('Menge',shoppingAmountLabel(quantity.amount,quantity.unit))
    sheet(r.item.name,...[input,recipe?.fields].filter(Boolean),button('Speichern',()=>{
      if(recipe&&[...recipe.fields.querySelectorAll('input')].some(i=>!i.reportValidity()||Number(i.value)<=0))throw Error('Bitte Menge prüfen.')
      if(input){
        const value=WochentischRecipes.parseShoppingAmount(input.value,quantity.unit)
        if(!value)throw Error('Menge prüfen, z. B. 500 g.')
        state.shoppingQuantities[r.key]=value
      }
      recipe?.apply()
      save()
      renderShoppingList()
      panel.close()
    },'trip-primary'))
  }
  find('#trip-add').onclick=()=>{
    const input=field('Artikel, z. B. Milch 1 l','',80)
    const add=button('Hinzufügen',()=>{
      const parsed=WochentischRecipes.parseShoppingItem(input.value)
      if(!parsed.name)throw Error('Artikel fehlt.')
      if(!submitManualShoppingItem(parsed,tripDate()))throw Error(find('#shopping-add-status').textContent)
      const r=rows().find(r=>r.key===manualItemKey(parsed.name))
      if(r)opened.add(r.section)
      panel.close()
      render()
    },'trip-primary')
    input.onkeydown=e=>{if(e.key==='Enter')add.click()}
    sheet('Artikel hinzufügen',input,add)
    input.focus()
  }
  function done(){
    const items=rows().filter(r=>r.checked)
    sheet('Erledigt · '+items.length,...items.map(r=>itemButton(r,()=>{
      const y=panel.scrollTop
      toggle(r)
      if(panel.open){done();panel.scrollTop=y}
    })))
  }
  find('#trip-done').onclick=done
  find('#trip-end').onclick=()=>{
    const remaining=rows().filter(r=>!r.checked)
    sheet('Einkauf beenden?',el('p',remaining.length?remaining.length+' offene Artikel bleiben auf der Liste.':'Alles im Wagen.'),
      button(session.local?'Beenden':'Für alle beenden',async()=>{
        if(session.local){leave();return}
        const t=session
        if(!online())throw Error('Zum gemeinsamen Beenden bitte wieder verbinden.')
        clearTimeout(cloudSyncTimer)
        cloudSyncRequested=true
        if(!await flushCloudSync()||unresolvedConflicts.length)throw Error('Bitte zuerst die Liste synchronisieren.')
        if(session!==t)return
        const checked=new Set(rows().filter(r=>r.checked).map(r=>r.key))
        const ranks=ShoppingRoute.ranks([...events].filter(([key])=>checked.has(key)).map(([,event])=>event))
        await command('finish',{trip:t.id,ranks})
      },'trip-primary'),
      button('Zur Liste zurück',leave))
  }
  function settings(){
    editingRevision=store.revision
    const editItems=button('Artikel bearbeiten',()=>sheet('Artikel bearbeiten',...rows().filter(r=>!r.checked).map(r=>button(r.item.name,()=>options(r)))))
    if(session.local||!online())return sheet(label(store),editItems,el('p','Markteinstellungen sind online verfügbar.'))
    const branch=field('Filiale (optional)',store.branch)
    const learning=el('input')
    learning.type='checkbox'
    learning.checked=store.learning
    const toggle=el('label','Automatisch lernen')
    toggle.append(learning)
    sheet(store.chain,branch,toggle,button('Speichern',async()=>{
      await edit('settings',{branch:branch.value,learning:learning.checked})
      panel.close()
    },'trip-primary'),
    button('Laufweg bearbeiten',editRoute),
    button('Artikelzuordnungen',mappings),
    editItems,
    button('Laufweg zurücksetzen',()=>sheet('Reihenfolge zurücksetzen?',
      el('p','Eigene Bereiche und Artikelzuordnungen bleiben erhalten. Gelernte Reihenfolgen werden gelöscht.'),
      button('Zurücksetzen',async()=>{
        const sections=ShoppingRoute.template(store.chain)
        await edit('reset',{sections:sections.concat(store.sections.filter(s=>!sections.includes(s)))})
        route=store.sections.slice()
        panel.close()
        render()
      }))))
  }
  find('#trip-menu').onclick=settings
  function editRoute(){
    editingRevision=store.revision
    const sections=ShoppingRoute.order(store),locked=new Set(store.locked),box=el('div')
    function move(i,j){
      if(i===j||j<0||j>=sections.length)return
      const [name]=sections.splice(i,1)
      sections.splice(j,0,name)
      locked.add(name)
      draw()
      box.children[j].scrollIntoView({block:'nearest'})
    }
    function draw(){
      box.replaceChildren()
      sections.forEach((s,i)=>{
        const line=el('div',null,'trip-move')
        line.append(el('span',s))
        for(const offset of [-1,1]){
          const arrow=button(offset<0?'↑':'↓',()=>move(i,i+offset))
          arrow.disabled=!sections[i+offset]
          arrow.setAttribute('aria-label',s+(offset<0?' nach oben':' nach unten'))
          line.append(arrow)
        }
        // Keep the text scrollable. Only the handle captures a vertical drag.
        const handle=el('i','☰','trip-grip')
        handle.setAttribute('aria-hidden','true')
        handle.onpointerdown=e=>{
          if(!e.isPrimary||e.button!==0)return
          handle.setPointerCapture(e.pointerId)
          let target=i
          function clear(){box.children[target].classList.remove('trip-target')}
          handle.onpointermove=event=>{
            const y=event.clientY,bounds=panel.getBoundingClientRect()
            if(y<bounds.top+36)panel.scrollTop-=10
            if(y>bounds.bottom-60)panel.scrollTop+=10
            clear()
            const index=[...box.children].findIndex(row=>row.getBoundingClientRect().bottom>y)
            target=index<0?sections.length-1:index
            box.children[target].classList.add('trip-target')
          }
          handle.onlostpointercapture=()=>{handle.onpointermove=null;clear()}
          handle.onpointerup=()=>move(i,target)
        }
        line.append(handle)
        box.append(line)
      })
    }
    draw()
    const input=field('Eigener Bereich')
    sheet('Laufweg bearbeiten',box,input,button('Speichern',async()=>{
      const name=input.value.trim()
      if(name&&sections.includes(name))throw Error('Bereich existiert bereits.')
      const next=name?[...sections,name]:sections
      await edit('route',{sections:next,locked:[...locked]})
      route=next
      panel.close()
      advance()
    },'trip-primary'))
  }
  function mappings(){
    const input=field('Artikelname','',80)
    sheet('Artikelzuordnungen',input,button('＋ Artikel zuordnen',()=>{
      if(!manualItemKey(input.value))throw Error('Artikel fehlt.')
      assign(manualItemKey(input.value),input.value.trim())
    }),...assignments().map(i=>button(i.label+' · '+i.section,()=>assign(i.item_key,i.label))))
  }
  function assign(key,name){
    editingRevision=store.revision
    const current=assignments().find(i=>i.item_key===key)?.section||ShoppingRoute.section(name,WochentischIngredients.shoppingCategory(name))
    async function choose(section){
      await edit('assign',{key,label:name,section})
      events.delete(key)
      panel.close()
      render()
    }
    sheet(name+' · '+label(store),button('Standard verwenden',()=>choose(null)),
      ...route.map(s=>button(s+(s===current?' ✓':''),()=>choose(s))),
      button('＋ Eigener Bereich',()=>{
        const input=field('Bereich')
        sheet('Bereich hinzufügen',input,button('Übernehmen',async()=>{
          const section=input.value.trim()
          if(!section||route.includes(section))throw Error('Anderen Namen wählen.')
          const next=[...ShoppingRoute.order(store),section]
          await edit('route',{sections:next,locked:store.locked})
          route=next
          editingRevision=store.revision
          await choose(section)
        }))
      }))
  }
  function refresh(){
    ensureScope()
    if(screen.open){
      if(!pending.size)advance()
      else render()
    }
  }
  return {subscribe,reset,refresh,schedule}
})()
