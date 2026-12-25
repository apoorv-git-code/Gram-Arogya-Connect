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

function worker(brokenAsset) {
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
    return new Response(asset, { headers: { 'content-type': html ? 'text/html; charset=utf-8' : 'application/octet-stream' } });
  }
  vm.runInNewContext(read('sw.js'), { self, URL, caches, fetch });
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
    request(asset, mode = 'cors', method = 'GET') {
      let promise;
      const request = { url: new URL(asset, origin).href, mode, method };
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
  const expected = new Set(['/manifest.webmanifest', '/socket.io/socket.io.js']);
  for (const html of ['index.html', 'doctor.html']) {
    for (const [, src] of read(html).matchAll(/(?:href|src)="(\/[^"]+)"/g)) {
      expected.add(new URL(src, origin).pathname);
    }
  }
  for (const dir of ['js', 'css', 'images']) {
    for (const file of fs.readdirSync(path.join(root, dir))) expected.add('/' + dir + '/' + file);
  }
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) expected.add(icon.src);
  for (const asset of expected) assert.ok(shell.has(asset), 'Missing offline asset ' + asset);
  for (const asset of shell.keys()) {
    if (asset !== '/socket.io/socket.io.js') assert.ok(fs.existsSync(path.join(root, asset)), asset);
  }
});

test('only shell navigation and static assets work from cache, including versioned URLs', async () => {
  const sw = worker();
  await sw.phase('install');
  sw.offline();
  assert.equal(await (await sw.request('/?lang=hi', 'navigate')).text(), '/index.html');
  assert.equal(await (await sw.request('/css/style.css?v=1.5.6')).text(), '/css/style.css');
  assert.equal(await (await sw.request('/socket.io/socket.io.js')).text(), '/socket.io/socket.io.js');
  for (const route of ['/doctor.html?t=secret', '/doctor?t=secret', '/api/v1/profile', '/api/v1/shared-record/secret',
    '/socket.io/?transport=polling', '/js/missing.js', '/js/app.js?t=secret', 'https://other.example/css/style.css']) {
    assert.equal(sw.request(route), undefined);
    assert.equal(sw.request(route, 'navigate'), undefined);
  }
  assert.equal(sw.request('/'), undefined);
  assert.equal(sw.request('/index.html'), undefined);
  assert.equal(sw.request('/js/app.js', 'cors', 'POST'), undefined);
});

test('a missing script served as SPA HTML cannot replace a working revision', async () => {
  const sw = worker('/js/care.js');
  await assert.rejects(sw.phase('install'), /Unavailable shell asset/);
  assert.deepEqual([...sw.stores.keys()], [old, 'other-app']);
});
