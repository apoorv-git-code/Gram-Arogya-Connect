'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'public');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const origin = 'https://app.example';
const old = 'gram-arogya-v1.5.8-qr-render2';

function worker(brokenAsset, withClips = false) {
  const handlers = {};
  const stores = new Map([[old, new Map()], ['other-app', new Map()]]);
  let claimed = false;
  let online = true;
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async key => stores.delete(key),
    async open(key) {
      if (!stores.has(key)) stores.set(key, new Map());
      const store = stores.get(key);
      return {
        put: async (key, value) => store.set(key, value),
        match: async key => store.get(key)?.clone()
      };
    }
  };
  const self = {
    location: { origin },
    clients: { claim: async () => { claimed = true; } },
    addEventListener(name, handler) { handlers[name] = handler; }
  };
  async function fetch(asset, options) {
    if (!online) throw new Error('offline');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'reload');
    assert.equal(options.referrer, '');
    const html = asset === brokenAsset || asset === '/index.html';
    if (!html && asset.startsWith('/audio/')) {
      if (!withClips) throw Error('Audio unavailable');
      return new Response('0123456789', {headers:{'content-type':'audio/mpeg'}});
    }
    return new Response(asset, { headers: { 'content-type': html ? 'text/html; charset=utf-8' : 'application/octet-stream' } });
  }
  const context = vm.createContext(Object.assign(self, {
    self, URL, caches, fetch, Response, AbortSignal,
    importScripts(file) {
      vm.runInContext(read(file),context);
      // Test caching independently of the recordings available in this checkout.
      if (file === '/js/phrases.js') {
        const urls = withClips ? ['en','hi','mr'].flatMap(lang =>
          ['greeting','booking'].map(id => `/audio/sunita/${lang}/${id}.mp3`)) : [];
        self.SunitaPhrases = {urls};
      }
    }
  }));
  vm.runInContext(read('sw.js'), context);
  return {
    stores,
    claimed: () => claimed,
    offline: () => { online = false; },
    phase(name) {
      let promise;
      handlers[name]({ waitUntil(value) { promise = value; } });
      assert.ok(promise);
      return promise;
    },
    request(asset, mode = 'cors', method = 'GET', headers = {}) {
      let promise;
      const request = { url: new URL(asset, origin).href, mode, method, headers:new Headers(headers) };
      handlers.fetch({ request, respondWith(value) { promise = value; } });
      return promise;
    }
  };
}

test('installation includes all app assets and updates only our caches', async () => {
  const sw = worker();
  await sw.phase('install');
  assert.ok(sw.stores.has(old));
  await sw.phase('activate');
  assert.ok(sw.claimed());
  assert.equal(sw.stores.has(old), false);
  assert.ok(sw.stores.has('other-app'));
  const shell = [...sw.stores.values()].find(store => store.has('/index.html'));
  const expected = new Set(['/manifest.webmanifest', '/socket.io/socket.io.min.js']);
  for (const html of ['index.html', 'doctor.html']) {
    for (const [, src] of read(html).matchAll(/(?:href|src)="(\/[^"]+)"/g)) {
      if (src !== '/desk.html' && src !== '/facilities-extra.json') expected.add(new URL(src, origin).pathname);
    }
  }
  for (const dir of ['js', 'css', 'images']) {
    for (const file of fs.readdirSync(path.join(root, dir))) expected.add('/' + dir + '/' + file);
  }
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) expected.add(icon.src);
  for (const asset of expected) assert.ok(shell.has(asset), 'Missing offline asset ' + asset);
  for (const asset of shell.keys()) {
    if (asset !== '/socket.io/socket.io.min.js') assert.ok(fs.existsSync(path.join(root, asset)), asset);
  }
});

test('only shell navigation and static assets work from cache, including versioned URLs', async () => {
  const sw = worker();
  await sw.phase('install');
  sw.offline();
  assert.equal(await (await sw.request('/?lang=hi', 'navigate')).text(), '/index.html');
  assert.equal(await (await sw.request('/css/style.css?v=1.5.6')).text(), '/css/style.css');
  assert.equal(await (await sw.request('/js/react-ui.js')).text(), '/js/react-ui.js');
  assert.equal(await (await sw.request('/socket.io/socket.io.min.js')).text(), '/socket.io/socket.io.min.js');
  for (const route of ['/desk.html', '/doctor.html?t=secret', '/doctor?t=secret', '/api/v1/profile', '/api/v1/shared-record/secret',
    '/socket.io/?transport=polling', '/js/missing.js', '/js/app.js?t=secret', 'https://other.example/css/style.css']) {
    assert.equal(sw.request(route), undefined);
    assert.equal(sw.request(route, 'navigate'), undefined);
  }
  assert.equal(sw.request('/'), undefined);
  assert.equal(sw.request('/index.html'), undefined);
  assert.equal(sw.request('/audio/sunita/en/greeting.mp3'), undefined);
  assert.equal(sw.request('/js/app.js', 'cors', 'POST'), undefined);
});

test('a missing script served as SPA HTML cannot replace a working revision', async () => {
  const sw = worker('/js/care.js');
  await assert.rejects(sw.phase('install'), /Unavailable shell asset/);
  assert.deepEqual([...sw.stores.keys()], [old, 'other-app']);
});

test('offline speech uses only fixed public phrases and skips missing clips served as HTML', async () => {
  const missing = '/audio/sunita/mr/greeting.mp3';
  const sw = worker(missing, true);
  await sw.phase('install');
  sw.offline();
  assert.equal(await (await sw.request('/js/phrases.js')).text(), '/js/phrases.js');
  await assert.rejects(sw.request(missing), /offline/);
  for (const lang of ['en','hi','mr']) {
    const clip = '/audio/sunita/' + lang + '/booking.mp3';
    assert.equal(await (await sw.request(clip)).text(), '0123456789');
    assert.equal(sw.request(clip + '?patientId=secret'), undefined);
    assert.equal(sw.request(clip, 'navigate'), undefined);
    assert.equal(sw.request('https://other.example' + clip), undefined);
  }
  assert.equal(sw.request('/audio/sunita/en/private.mp3'), undefined);
});

test('offline audio seeks return partial content without storing partial responses', async () => {
  const sw = worker(undefined, true);
  await sw.phase('install');
  sw.offline();
  const path = '/audio/sunita/hi/greeting.mp3';
  const seek = range => sw.request(path,'no-cors','GET',{Range:'bytes=' + range});
  for (const [range, bytes, positions] of [
    ['0-1','01','0-1'], ['7-','789','7-9'], ['-4','6789','6-9'], ['8-25','89','8-9']
  ]) {
    const response = await seek(range);
    assert.equal(response.status,206);
    assert.equal(response.headers.get('content-type'),'audio/mpeg');
    assert.equal(response.headers.get('content-range'),'bytes ' + positions + '/10');
    assert.equal(response.headers.get('content-length'),String(bytes.length));
    assert.equal(await response.text(),bytes);
  }
  for (const range of ['10-', '5-1', '-0']) {
    const response = await seek(range);
    assert.equal(response.status,416);
    assert.equal(response.headers.get('content-range'),'bytes */10');
  }
  assert.equal(await (await sw.request(path)).text(), '0123456789');
});

test('an encrypted offline pass retains the QR and excludes medical and desk data', async () => {
  const handlers = {};
  const node = () => ({after(){}, before(){}, setAttribute(){}, replaceChildren(){}, append(){}});
  const env = vm.createContext({
    crypto: require('node:crypto').webcrypto, TextEncoder, TextDecoder, atob, btoa,
    window:{addEventListener(){}},
    document:{createElement:node, addEventListener(name,handler){handlers[name]=handler;}},
    $:node, $$:()=>[], translate:s=>s, navigator:{onLine:true}, localStorage:{getItem(){}},
    state:{profile:{conditions:'private'},language:'en'},currentUser:{name:'Parent'}
  });
  vm.runInContext(read('js/care.js'),env);
  vm.runInContext(read('js/offline.js'),env);
  const pass = {facility:'Test clinic',date:'2030-01-01',slot:'12:00',tokenNumber:'private-token',qrSvg:'<svg/>',dependentName:'Child',recordId:'desk-only'};
  handlers['visits:updated']({detail:{visits:[pass]}});
  const encrypted = await vm.runInContext(`(async()=>{
    const salt=randomBytes(16);
    vaultKey=await derive('local test phrase',salt);
    return seal(vaultKey,salt,passSnapshot());
  })()`,env);
  assert.doesNotMatch(encrypted,/private-token|Child|Test clinic/);
  env.entry=JSON.parse(encrypted);
  const {visits:[visit]}=await vm.runInContext('unseal(vaultKey,entry)',env);
  assert.equal(visit.name,'Child');
  assert.equal(visit.qrSvg,pass.qrSvg);
  assert.equal(visit.tokenNumber,pass.tokenNumber);
  assert.equal(visit.recordId,undefined);
  assert.equal(visit.conditions,undefined);
  await assert.rejects(vm.runInContext("derive('different phrase',decode(entry.salt)).then(key=>unseal(key,entry))",env));
});

test('saved pass dialogs close on cross-tab replacement and clear without closing unrelated dialogs', () => {
  const handlers = {};
  const node = () => ({dataset:{},after(){},before(){},setAttribute(){},replaceChildren(){},append(){}});
  const dialog = {open:false,close(){this.open=false;}};
  let content;
  let saved = 'first';
  const env = vm.createContext({
    window:{addEventListener(name,handler){handlers[name]=handler;}},
    document:{createElement:node,addEventListener(name,handler){handlers[name]=handler;}},
    $(selector) {
      if (selector === '#care-dialog') return dialog;
      if (selector === '#care-dialog form') return content;
      if (selector === '[data-offline-passport]') return 'offlinePassport' in content.dataset;
      if (selector === '[data-offline-passes]') return 'offlinePasses' in content.dataset;
      if (selector === '[data-offline-passport]') return 'offlinePassport' in content.dataset;
      if (selector === '[data-offline-passes="save"]') return content.dataset.offlinePasses === 'save';
      return node();
    },
    $$:()=>[], translate:s=>s, tr:s=>s, navigator:{onLine:true},
    state:{profile:{},language:'en'},languageConfig:{en:{locale:'en-IN'}},
    localStorage:{getItem:()=>saved},
    passport(){dialog.open=true;content=node();}
  });
  vm.runInContext(read('js/offline.js'),env);
  const key = vm.runInContext('offlinePassKey',env);
  const button = vm.runInContext('unlockPasses',env);
  button.onclick();
  handlers.storage({key:'gac-language'});
  handlers.storage({key:'gac-passport-v1'});
  assert.equal(dialog.open,true);
  saved = 'second';
  handlers.storage({key});
  assert.equal(dialog.open,false);
  assert.equal(button.hidden,false);
  button.onclick();
  content = env.copy = node();
  vm.runInContext('renderPassSnapshot(copy,{saved:Date.now(),visits:[]})',env);
  saved = null;
  handlers.storage({key:null});
  assert.equal(dialog.open,false);
  assert.equal(button.hidden,true);
  content = node();
  dialog.open = true;
  handlers.storage({key});
  assert.equal(dialog.open,true);
  handlers.storage({key:null});
  assert.equal(dialog.open,true);
  content.dataset.offlinePassport = 'true';
  handlers.storage({key:'gac-passport-v1'});
  assert.equal(dialog.open,false);
  vm.runInContext('openPassDialog(true)',env);
  handlers['visits:updated']({detail:{visits:[]}});
  assert.equal(dialog.open,false);
  assert.throws(()=>vm.runInContext('passSnapshot()',env), /No available passes/);
});

test('a profile draft survives reload only in its owner’s encrypted household',async()=>{
  const store = new Map();
  const env = vm.createContext({
    crypto:require('node:crypto').webcrypto, TextEncoder, TextDecoder, atob, btoa,
    localStorage:{getItem:key=>store.get(key) ?? null,setItem:(key,value)=>store.set(key,value)},
    currentUser:{patientId:'first'}, state:{profile:{}},
    saveJSON(){}, showToast:assert.fail
  });
  vm.runInContext(read('js/care.js'),env);
  await vm.runInContext(`(async()=>{
    refreshMember=()=>{};
    const wrapper=encode(randomBytes(32));
    await unlockHousehold('test password',wrapper);
    household.people[0].draft={allergies:'sample allergy'};
    await saveHousehold();
    state.profile={};
    await unlockHousehold('test password',wrapper);
  })()`,env);
  assert.doesNotMatch(store.get('gac-family-v2:first'),/sample allergy/);
  assert.equal(env.state.profile.allergies,'sample allergy');
  assert.equal(env.state.profile.syncPending,'draft');
  env.currentUser.patientId='second';
  env.state.profile={};
  await vm.runInContext("unlockHousehold('test password',encode(randomBytes(32)))",env);
  assert.equal(env.state.profile.allergies,undefined);
});
