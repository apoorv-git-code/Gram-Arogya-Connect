'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {Script} = require('node:vm');
const sos = require('../src/controllers/sosController');

test('SOS does not claim dispatch without a provider', () => {
  const res = {status(code){this.code=code;return this;},json(value){this.body=value;}};
  sos.dispatch({},res);
  assert.equal(res.code,503);
  assert.equal(res.body.success,false);
  assert.equal(res.body.data,undefined);
});

test('browser scripts can share a global scope and all page IDs are unique', () => {
  const root = join(__dirname, '..','public');
  const html = readFileSync(join(root,'index.html'),'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  const scripts = [...html.matchAll(/<script src="\/(js\/[^"?]+)/g)].map(m=>readFileSync(join(root,m[1]),'utf8'));
  assert.ok(scripts.length>=5);
  new Script(scripts.join('\n'));
});
