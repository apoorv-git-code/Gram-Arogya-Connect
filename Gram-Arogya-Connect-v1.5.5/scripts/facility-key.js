'use strict';
const crypto = require('node:crypto');
const key = crypto.randomBytes(32).toString('hex');
const keyHash = crypto.createHash('sha256').update(key).digest('hex');
console.log('Private desk key (save separately):',key);
console.log('Server configuration for .env:');
console.log('FACILITY_PARTNERS=' + JSON.stringify([{id:'partner-dit',name:'DIT Demo PHC',keyHash}]));
