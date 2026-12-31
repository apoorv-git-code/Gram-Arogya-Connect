'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const compressedAssets = require('../src/middleware/compressedAssets');

test('compressed UI modules retain bytes and bypass private and range requests', async t => {
  const dir = path.resolve(__dirname, '../public');
  const app = express();
  app.use(compressedAssets(dir));
  app.use((req, res) => res.sendStatus(404));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const encoding of ['br', 'gzip']) {
    const result = await fetch(base + '/js/react-runtime.js', {headers:{'Accept-Encoding':encoding}});
    assert.equal(result.headers.get('content-encoding'), encoding);
    assert.match(result.headers.get('content-type'), /javascript/);
    assert.equal(await result.text(), fs.readFileSync(path.join(dir,'js/react-runtime.js'), 'utf8'));
  }
  for (const url of ['/doctor.html?t=test', '/api/v1/profile', '/desk.html']) {
    assert.equal((await fetch(base + url)).status, 404);
  }
  assert.equal((await fetch(base + '/js/app.js', {headers:{Range:'bytes=0-100'}})).status, 404);
});
