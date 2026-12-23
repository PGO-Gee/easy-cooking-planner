// Run with Playwright and its Chromium headless shell. All data stays in an isolated context.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch();
  try{
    const context=await browser.newContext({serviceWorkers:'block'});
    const errors=[];
    context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
    let stallAssets=false,releaseAssets;
    const slowAssets=new Promise(resolve=>{releaseAssets=resolve});
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='http://localhost')return route.abort();
      if(stallAssets&&(url.pathname.startsWith('/images/')||url.pathname.startsWith('/fonts/')))await slowAssets;
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(root+path.sep))return route.abort();
      try{await fs.access(file);await route.fulfill({path:file})}catch{await route.abort()}
    });
    const observeFrame=()=>{
      new MutationObserver(()=>{
        const shell=document.querySelector('.app-shell');
        if(!shell||shell.hidden||shell.classList.contains('preparing-view')||window.firstFrame)return;
        const photos=[...document.querySelectorAll('#week-view img')].filter(img=>{
          const rect=img.getBoundingClientRect();return rect.width&&rect.top<innerHeight;
        });
        window.firstFrame={
          ms:Math.round(performance.now()),count:photos.length,
          ready:photos.every(img=>img.complete&&img.naturalWidth>0),
          fonts:[400,700].every(weight=>document.fonts.check(weight+' 16px "Comic Relief"')),
          fallback:shell.classList.contains('use-system-font'),
          hero:document.querySelector('.focus-meal img')?.src
        };
      }).observe(document,{subtree:true,attributes:true,childList:true});
    };
    await context.addInitScript(observeFrame);
    const page=await context.newPage();
    let releaseStyles;
    const stylesBlocked=new Promise(resolve=>{releaseStyles=resolve});
    await page.route('**/styles.css*',async route=>{await stylesBlocked;await route.fallback()});
    const navigation=page.goto('http://localhost/',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#startup-gate',{timeout:2000});
    await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0,null,{timeout:2000});
    for(const [width,height] of [[320,568],[393,852],[852,393],[390,300],[1280,800]]){
      for(const colorScheme of ['light','dark']){
        await page.setViewportSize({width,height});
        await page.emulateMedia({colorScheme,reducedMotion:'reduce'});
        const gate=await page.locator('#startup-gate').evaluate(element=>{
          const logo=element.querySelector('svg').getBoundingClientRect();
          const copy=element.querySelector('p').getBoundingClientRect();
          return {background:getComputedStyle(element).backgroundColor,
            centered:Math.abs(logo.x+logo.width/2-innerWidth/2)<1 && Math.abs(logo.y+logo.height/2-innerHeight/2)<1,
            fits:logo.width===72 && copy.top>logo.bottom && copy.bottom<=innerHeight && document.documentElement.scrollWidth===innerWidth};
        });
        assert.equal(gate.background,colorScheme==='dark'?'rgb(23, 27, 33)':'rgb(246, 247, 250)');
        assert.ok(gate.centered && gate.fits,JSON.stringify({width,height,gate}));
      }
    }
    releaseStyles();
    await navigation;
    await page.waitForFunction(()=>offlineStoreReady);
    const seedWeek=async()=>{
      const record=emptyState();
      const names=['Gnocchi-Auflauf','Iglo Schlemmer-Filet mit Reis','Spätzle-Pfanne','Nudel-Hähnchen-Pfanne','Chicken Wings mit Kartoffeln und Salat','Lachsfilet mit Kartoffeln und Spinat','Spinat-Nudeln'];
      for(const [index,date] of rangeDates().entries()){
        const monday=keyFor(mondayFor(date)),id=crypto.randomUUID();
        record.dishes.push({id,name:names[index],catalogSourceId:'catalog-'+index});
        record.plans[monday]??=Array.from({length:7},()=>[]);
        record.plans[monday][dayIndex(date)]=[id];
      }
      await WochentischStore.put('records',appStateKey('test'),record);
      localStorage.setItem(offlineSessionStorageKey,'test');
    };
    await page.evaluate(seedWeek);
    for(const [width,height] of [[320,568],[390,844],[844,390],[1280,800]]){
      for(const colorScheme of ['light','dark']){
        await page.setViewportSize({width,height});
        await page.emulateMedia({colorScheme,reducedMotion:colorScheme==='dark'?'reduce':'no-preference'});
        await page.reload({waitUntil:'domcontentloaded'});
        await page.waitForSelector('#calendar:not([inert]) .meal-name',{timeout:2000});
        const result=await page.evaluate(()=>({
          ...window.firstFrame,overflow:document.documentElement.scrollWidth-innerWidth,
          name:document.querySelector('#calendar .meal-name').innerText
        }));
        console.log(width,height,colorScheme,result);
        assert.equal(result.overflow,0);
        assert.ok(result.count>0);
        assert.equal(result.ready,true);
        assert.equal(result.fonts,true);
        assert.equal(result.fallback,false);
        if(width<1024)assert.match(result.hero,/gnocchi-auflauf\.jpg/);
        assert.equal(result.name,'Gnocchi-Auflauf');
        await page.locator('#account-avatar').click({timeout:1500});
        const summary=page.locator('.startup-report summary');
        await summary.click({timeout:1500});
        await page.waitForSelector('.startup-report dd',{timeout:1500});
        const report=await page.locator('#account-dialog').evaluate(dialog=>({
          fits:dialog.scrollWidth<=dialog.clientWidth&&dialog.getBoundingClientRect().height<=innerHeight,
          touch:dialog.querySelector('summary').getBoundingClientRect().height,
          values:Object.fromEntries([...dialog.querySelectorAll('dt')].map(dt=>[dt.textContent,dt.nextElementSibling.textContent]))
        }));
        assert.ok(report.fits&&report.touch>=44);
        assert.match(report.values['Ansicht freigegeben'],/^\d+ ms$/);
        assert.match(report.values['Lokale Daten bereit'],/^\d+ ms$/);
        await page.keyboard.press('Escape');
      }
    }
    const pulls=await page.evaluate(async()=>{
      currentHouseholdId='house';
      const original=await WochentischStore.get('records',appStateKey());
      await WochentischStore.put('records',cloudBaseStorageKey(),original);
      const calls=[];
      authClient={rpc:async name=>{
        calls.push(name);
        const remote=structuredClone(original);
        remote.manualShoppingItems={week:['Salat','Suppe'].slice(0,calls.length)};
        return {data:{state:remote,revision:calls.length,conflicts:[]}};
      }};
      const coordinator=getSyncCoordinator();
      await coordinator.flush();
      await coordinator.flush();
      return {calls,items:state.manualShoppingItems.week};
    });
    assert.deepEqual(pulls,{calls:['read_household_v3','read_household_v3'],items:['Salat','Suppe']});
    const other=await context.newPage();
    await other.goto('http://localhost/',{waitUntil:'domcontentloaded'});
    await other.waitForSelector('#calendar .meal-name');
    await page.evaluate(async()=>{
      state.manualShoppingItems.week=['Milch'];
      save();await offlineStoreWriteQueue;
    });
    const result=await other.evaluate(async()=>{
      setView('shopping');
      await offlineStoreWriteQueue;
      state.noteHidden=true;save();
      let errorCode;
      try{await offlineStoreWriteQueue}catch(error){errorCode=error.code}
      const record=await WochentischStore.get('records',appStateKey());
      return {errorCode,items:record.manualShoppingItems.week};
    });
    assert.deepEqual(result,{errorCode:'STALE_VIEW',items:['Milch']});
    await page.setViewportSize({width:390,height:400});
    await page.evaluate(()=>setView('shopping'));
    await page.locator('#shopping-item-input').focus();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    stallAssets=true;
    await page.evaluate(()=>setView('week'));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#calendar:not([inert]) .meal-name',{timeout:1500});
    const fallback=await page.evaluate(()=>window.firstFrame);
    console.log('Blocked assets',fallback);
    assert.equal(fallback.fallback,true);
    assert.equal(fallback.count,0);
    releaseAssets();
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('.focus-meal .meal-image-placeholder').count(),1);
    assert.equal(await page.locator('.app-shell.use-system-font').count(),1);
    await context.close();
    // Exercise the real service worker, then start a fresh tab without network.
    const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ttf':'font/ttf','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png'};
    const server=require('node:http').createServer(async(req,res)=>{
      const pathname=new URL(req.url,'http://localhost').pathname;
      const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
      try{
        const data=await fs.readFile(file);
        res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(data);
      }catch{res.writeHead(404).end()}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    try{
      const pwa=await browser.newContext({viewport:{width:393,height:852},screen:{width:393,height:852},deviceScaleFactor:3,isMobile:true,hasTouch:true,colorScheme:'dark'});
      pwa.on('page',tab=>tab.on('pageerror',error=>errors.push(error.message)));
      await pwa.addInitScript(observeFrame);
      await pwa.route('https://**/*',route=>route.abort());
      const url='http://127.0.0.1:'+server.address().port+'/';
      const installed=await pwa.newPage();
      await installed.goto(url);
      await installed.waitForFunction(()=>navigator.serviceWorker.controller&&offlineStoreReady,null,{timeout:15000});
      await installed.evaluate(seedWeek);
      await installed.reload();
      await installed.waitForFunction(async()=>{
        const key=(await caches.keys()).find(key=>key.startsWith('wochentisch-recipe-images-'));
        return key&&(await (await caches.open(key)).keys()).length>=14;
      },null,{timeout:8000});
      await installed.waitForFunction(async()=>Boolean(await caches.match('./icons/startup/1179x2556-dark.png')),null,{timeout:3000});
      await installed.close();
      await pwa.setOffline(true);
      const offline=await pwa.newPage();
      await offline.goto(url);
      await offline.waitForFunction(()=>window.firstFrame,null,{timeout:2500});
      const result=await offline.evaluate(()=>window.firstFrame);
      console.log('Offline restart',result);
      assert.ok(result.count>1&&result.ready&&result.fonts&&!result.fallback);
      assert.equal(await offline.locator('#calendar img').count(),7);
      await offline.locator('#account-avatar').click({timeout:1500});
      await offline.locator('.startup-report summary').click({timeout:1500});
      await offline.waitForSelector('.startup-report dd',{timeout:1500});
      assert.match(await offline.locator('.startup-report').innerText(),/1179x2556-dark.png/);
      await offline.locator('.startup-report').getByText('geladen',{exact:true}).waitFor({timeout:2000});
      // A blocked request can also occur while the OS still reports a connection.
      await offline.keyboard.press('Escape');
      assert.equal(await offline.locator('#sync-status').isVisible(),false);
      await offline.waitForSelector('#sync-status:not([hidden])',{timeout:15000});
      assert.match(await offline.locator('#sync-status-message').innerText(),/Cloud-Synchronisierung nicht verfügbar|Offline – zuletzt/);
      assert.ok(await offline.evaluate(()=>performance.now()-performance.getEntriesByName('wt-render')[0].startTime>=10000));
      // Exercise a populated household on a slower CPU with the shell cached.
      // Keep the auth callback pending so a successful render cannot depend on login.
      await offline.evaluate(async()=>{
        const record=structuredClone(state);
        const ingredients=['Zwiebeln','Tomaten','Paprika','Kartoffeln','Knoblauch','Salz','Pfeffer','Milch','Butter','Mehl','Karotten','Olivenöl'];
        while(record.dishes.length<250){
          record.dishes.push({id:crypto.randomUUID(),name:'Rezept '+record.dishes.length,ingredients,
            recipe:{servings:4,ingredients:ingredients.map(name=>({name,amount:50,unit:'g'})),steps:['Vorbereiten','Kochen']}});
        }
        for(let i=1;i<=52;i++){
          const monday=mondayFor(rangeDates()[0]);
          monday.setDate(monday.getDate()-7*i);
          record.plans[keyFor(monday)]=Array.from({length:7},(_,j)=>[record.dishes[i+j].id]);
        }
        record.cookingEntries=WochentischCookingPlan.normalizeEntries(record);
        const today=keyFor(rangeDates()[0]);
        Object.values(record.cookingEntries).find(entry=>entry.date===today).portions=5;
        await WochentischStore.put('records',appStateKey(),record);
      });
      await offline.close();
      await pwa.setOffline(false);
      const samples=[];
      for(let i=0;i<5;i++){
        const tab=await pwa.newPage();
        const cdp=await pwa.newCDPSession(tab);
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
        await tab.addInitScript(()=>{
          window.supabase={createClient:()=>({auth:{
            onAuthStateChange(){window.authStarted=performance.now()}
          }})};
          const get=IDBObjectStore.prototype.get;
          IDBObjectStore.prototype.get=function(...args){
            const request=get.apply(this,args);
            request.addEventListener('success',()=>{window.firstRead??=performance.now()});
            return request;
          };
        });
        await tab.goto(url,{waitUntil:'domcontentloaded'});
        await tab.waitForFunction(()=>window.firstFrame&&window.authStarted,null,{timeout:5000});
        const timing=await tab.evaluate(()=>({
          read:Math.round(window.firstRead),authStart:Math.round(window.authStarted),visible:window.firstFrame.ms,
          dishes:state.dishes.length,meals:document.querySelectorAll('#calendar .meal-name').length
        }));
        assert.equal(timing.dishes,250);
        assert.equal(timing.meals,7);
        assert.equal(await tab.locator('#calendar .meal-ingredient').first().textContent(),'5 Portionen');
        assert.equal(await tab.evaluate(()=>shoppingListItems().selected[0].entry.portions),5);
        assert.equal(await tab.locator('#sync-status').isVisible(),false,await tab.locator('#sync-status-message').textContent());
        if(i===0){
          await tab.waitForSelector('#sync-status:not([hidden])',{timeout:12500});
          assert.ok(await tab.evaluate(()=>performance.now()-performance.getEntriesByName('wt-render')[0].startTime>=10000));
          assert.match(await tab.locator('#sync-status-message').innerText(),/Anmeldestatus wird noch geprüft/);
          await tab.locator('#account-avatar').tap({timeout:1500});
          await tab.locator('.startup-report summary').tap({timeout:1500});
          await tab.waitForSelector('.startup-report dd',{timeout:1500});
          assert.equal(await tab.locator('.startup-report dd').last().textContent(),'–');
        }
        samples.push(timing);
        await tab.close();
      }
      console.log('Cached start, 4x CPU slowdown (ms)',samples);
      await pwa.close();
    }finally{server.close()}
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
