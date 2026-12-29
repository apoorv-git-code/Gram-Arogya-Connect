'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/config/db');
const User = require('../src/models/User');
const recovery = require('../src/controllers/recoveryController');
const { scrypt } = require('../src/controllers/userAuthController');

const loginId = 'patient@example.test';
const request = {body:{loginId}};
function response() {
  return {
    statusCode:200,
    status(value) { this.statusCode=value; return this; },
    json(body) { this.body=body; return this; }
  };
}

test('production rejects console delivery even when the demo switch is set', t => {
  t.mock.method(db,'isDbConnected',()=>true);
  Object.assign(process.env,{ NODE_ENV:'production', RESET_DEMO_CONSOLE:'true', RESET_WEBHOOK_URL:'' });
  const res = response();
  recovery.requestCode(request,res);
  assert.equal(res.statusCode,503);
});

test('delivery stays out of responses, invalid codes fail, valid code rotates credentials and revokes sessions', async t => {
  Object.assign(process.env,{
    NODE_ENV:'production', RESET_WEBHOOK_URL:'https://notify.example.test/reset',
    RESET_HMAC_KEY:'12'.repeat(32), RESET_WEBHOOK_TOKEN:'example'
  });
  t.mock.method(db,'isDbConnected',()=>true);
  let record, delivery, updated;
  t.mock.method(global,'fetch',async (url,options)=>{
    delivery = {url,...options,body:JSON.parse(options.body)};
    return new Response(null,{status:204});
  });
  t.mock.method(User,'updateOne',async (filter,change)=>{
    if (change.$set.recovery) {
      if (filter.loginId !== loginId || record) return {modifiedCount:0};
      record = change.$set.recovery;
    } else {
      assert.equal(filter['recovery.digest'],record.digest);
      assert.equal(filter['recovery.issuedAt'],record.issuedAt);
      assert.ok(filter['recovery.expiresAt'].$gt instanceof Date);
      assert.ok(change.$unset.recovery);
      updated = change.$set;
      record = null;
    }
    return {modifiedCount:1};
  });
  t.mock.method(User,'findOneAndUpdate',async (filter,change)=>{
    assert.equal(filter.loginId,loginId);
    assert.equal(filter['recovery.attempts'].$lt,5);
    assert.ok(filter['recovery.expiresAt'].$gt instanceof Date);
    assert.equal(change.$inc['recovery.attempts'],1);
    return record && {_id:'1', recovery:record};
  });
  const known = response(), unknown = response();
  recovery.requestCode(request,known);
  recovery.requestCode({body:{loginId:'unknown@example.test'}},unknown);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(known.statusCode,202);
  assert.deepEqual(known.body,{success:true,demo:false});
  assert.deepEqual(unknown.body,known.body);
  assert.equal(delivery.headers.Authorization,'Bearer example');
  assert.equal(delivery.redirect,'error');
  const {code} = delivery.body;
  assert.match(code,/^\d{8}$/);
  assert.equal(delivery.body.loginId,loginId);
  assert.equal(record.expiresAt-record.issuedAt,600000);
  assert.notEqual(record.digest,code);
  const password = 'new-password';
  async function reset(input) {
    const res = response();
    await recovery.resetPassword({body:{loginId,password,code:input}},res,error=>{ throw error; });
    return res.statusCode;
  }
  assert.equal(await reset(code==='11111111'?'00000000':'11111111'),400);
  assert.equal(updated,undefined);
  assert.equal(await reset(code),200);
  assert.equal(updated.sessionTokenHash,null);
  assert.equal(updated.sessionExpiresAt,null);
  assert.equal(updated.passwordHash,await scrypt(password,updated.passwordSalt));
  assert.equal(await reset(code),400);
});
