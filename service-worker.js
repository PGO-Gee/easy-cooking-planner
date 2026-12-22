importScripts('./ocr-assets.js');
const OCR_CACHE_NAME=`wochentisch-ocr-${WochentischOCRAssets.version}:${self.registration.scope}`;
const ocrUrls=new Set(WochentischOCRAssets.files.map(path=>new URL(path,self.registration.scope).href));
const CACHE_PREFIX = 'wochentisch-shell-';
const CACHE_SCOPE = `:${self.registration.scope}`;
const CACHE_NAME = `${CACHE_PREFIX}v191${CACHE_SCOPE}`;
// Recipe URLs carry their own version; app updates must not evict these images.
const IMAGE_CACHE_NAME = `wochentisch-recipe-images-v1${CACHE_SCOPE}`;
const startupImagePath = new URL('./icons/startup/', self.registration.scope).pathname;
const recipeImagePath = new URL('./images/recipes/', self.registration.scope).pathname;
const SUPABASE_SCRIPT = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js';
const SUPABASE_INTEGRITY = 'sha384-TcHRA3zBbn+Lexh5n+Oil4guNPOS3rjNDpGRAN46u/s/mB2IZ50ceC6TYDU2yvgK';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles.css',
  './fonts/comic-relief/ComicRelief-Regular.ttf',
  './fonts/comic-relief/ComicRelief-Bold.ttf',
  './interaction.css',
  './recipes-shopping.css',
  './auth.css',
  './mobile.css',
  './dark-theme.css',
  './supabase-config.js',
  './local-store.js',
  './ingredient-catalog.js',
  './recipe-model.js',
  './cooking-plan.js',
  './planning-ui.js',
  './recipe-import.js',
  './ocr-assets.js',
  './ocr-import.js',
  './ocr-import-ui.js',
  './ocr-worker.js',
  './ocr-layout.js',
  './ocr-cookidoo.js',
  './sync-transport.js',
  './sync-api.js',
  './sync-write-barrier.js',
  './sync-coordinator.js',
  './shopping-route.js',
  './shopping-trip.js',
  './app.js',
  './ui.js',
  './icons/wochentisch.svg',
  './icons/wochentisch-192.png',
  './icons/wochentisch-512.png',
  './icons/wochentisch-maskable-512.png',
  './icons/apple-touch-icon.png',
  './datenschutz.html',
  './datenschutz.css'
];
const shellUrls = new Set(APP_SHELL.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async path => {
      const request = new Request(new URL(path, self.registration.scope), { cache: 'reload' });
      const response = await fetch(request);
      if (!response.ok) throw new Error(`App-Datei konnte nicht vorgeladen werden: ${path}`);
      await cache.put(request, response);
    }));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(SUPABASE_SCRIPT, { mode: 'cors', integrity: SUPABASE_INTEGRITY, signal: controller.signal });
      if (response.ok) await cache.put(SUPABASE_SCRIPT, response);
    } catch (error) {
      // Offline app features remain usable without loading the cloud client.
    } finally {
      clearTimeout(timeout);
    }
  })());
});

// Keep the next few days' large photos and thumbnails available even if
// the first visit happened before the worker took control. Never block install.
const warming=new Set();
async function warmPlanPhotos(files){
  const cache=await caches.open(IMAGE_CACHE_NAME);
  for(const name of new Set(files.slice(0,7))){
    if(typeof name!=='string'||!/^[a-z0-9-]+$/.test(name))continue;
    for(const suffix of ['', '-thumb']){
      const url=new URL(`./images/recipes/${name}${suffix}.jpg?v=2`,self.registration.scope).href;
      if(warming.has(url))continue;
      warming.add(url);
      try{
        if(await cache.match(url))continue;
        const response=await fetch(url,{priority:'low'});
        if(response.ok&&response.headers.get('content-type')?.startsWith('image/'))await cache.put(url,response);
      }catch{return}
      finally{warming.delete(url)}
    }
  }
}

self.addEventListener('message', event => {
  if(event.data?.type==='WARM_PLAN_PHOTOS'&&Array.isArray(event.data.files)){
    event.waitUntil(warmPlanPhotos(event.data.files).catch(()=>{}));
  }
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const oldShellCaches = names.filter(name =>
      name === 'wochentisch-shell-v57' ||
      (name.startsWith(CACHE_PREFIX) && name.endsWith(CACHE_SCOPE) && name !== CACHE_NAME));
    // Preserve already downloaded photos when moving them out of the shell cache.
    for (const name of oldShellCaches) {
      try {
        const imageCache = await caches.open(IMAGE_CACHE_NAME);
        const oldCache = await caches.open(name);
        for (const request of await oldCache.keys()) {
          const url = new URL(request.url);
          if (url.origin !== self.location.origin || !url.pathname.startsWith(recipeImagePath)) continue;
          if (await imageCache.match(request)) continue;
          const response = await oldCache.match(request);
          if (response) await imageCache.put(request, response);
        }
        await caches.delete(name);
      } catch {
        // Keep the old cache if storage is full; activation must still succeed.
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    // Only keep the launch images this device uses. Never make shell installation
    // fetch or depend on the complete set of iPhone sizes.
    const startupImage = url.pathname.startsWith(startupImagePath) &&
      /^\d+x\d+-(light|dark)\.png$/.test(url.pathname.slice(startupImagePath.length)) && !url.search;
    if (startupImage || (request.destination === 'image' && url.pathname.startsWith(recipeImagePath))) {
      event.respondWith((async () => {
        const cache = await caches.open(startupImage ? CACHE_NAME : IMAGE_CACHE_NAME).catch(() => null);
        const cached = await cache?.match(request).catch(() => null);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
          // Return the network stream immediately; storing a clone consumes the
          // entire body and must not delay displaying the image.
          event.waitUntil(cache?.put(request, response.clone()).catch(() => {}) || Promise.resolve());
        }
        return response;
      })());
      return;
    }
    if(ocrUrls.has(url.href)){
      event.respondWith((async()=>{
        try{
          const cache=await caches.open(OCR_CACHE_NAME);
          return await cache.match(url.href)||await fetch(request);
        }catch{
          return new Response('Erkennungsdatei offline nicht verfügbar.',{status:503});
        }
      })());
      return;
    }
    url.search = '';
    if (!shellUrls.has(url.href)) return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(url.href) || fetch(request);
    })());
    return;
  }

  if (url.href === SUPABASE_SCRIPT && request.integrity === SUPABASE_INTEGRITY) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(SUPABASE_SCRIPT);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(SUPABASE_SCRIPT, response.clone());
      return response;
    })());
  }
});
