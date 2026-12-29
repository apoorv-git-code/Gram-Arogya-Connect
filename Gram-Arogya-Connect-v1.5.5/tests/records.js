'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const RecordShare = require('../src/models/RecordShare');
const {shareStatus} = require('../src/controllers/recordShareController');

test('sharing status counts only the signed-in patient’s live links and returns no tokens', async t => {
  const start = Date.now();
  t.mock.method(RecordShare,'countDocuments', async query => {
    assert.equal(query.patientId,'self');
    assert.equal(query.revokedAt,null);
    assert.ok(query.expiresAt.$gt.getTime() >= start);
    return 2;
  });
  let response;
  await shareStatus({user:{patientId:'self'},query:{patientId:'someone-else'}},
    {json(body){response=body;}},assert.fail);
  assert.deepEqual(response,{success:true,data:{count:2}});
});
