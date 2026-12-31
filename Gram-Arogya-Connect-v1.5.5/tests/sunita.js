'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

// Exercise the browser script without providing any DOM or network APIs.
const context = {};
runInNewContext(readFileSync(join(__dirname, '../public/js/sunita.js'), 'utf8'), context);
const {route} = context.Sunita;

const examples = {
  book: ['Book a PHC visit', 'PHC अपॉइंटमेंट लें', 'PHC भेट बुक करा'],
  visits: ['When is my next visit?', 'मेरी मुलाकात कब है?', 'माझी अपॉइंटमेंट कधी आहे?'],
  cancel: ['Cancel appointment', 'अपॉइंटमेंट रद्द करें', 'भेट रद्द करा'],
  pass: ['Show my visit QR', 'मेरा टोकन दिखाएँ', 'भेटीचा पास दाखवा'],
  phc: ['Find a PHC', 'नज़दीकी अस्पताल', 'जवळचे आरोग्य केंद्र'],
  records: ['Health records', 'स्वास्थ्य रिकॉर्ड', 'आरोग्य नोंदी'],
  share: ['Share my health records', 'रिपोर्ट साझा करें', 'नोंदी शेअर करा'],
  revoke: ['Revoke doctor link', 'डॉक्टर की लिंक हटाएँ', 'डॉक्टरांची लिंक बंद करा'],
  reminders: ['Medicine reminder', 'दवा की याद', 'औषध आठवण'],
  family: ['Add a family member', 'परिवार के सदस्य', 'कुटुंबातील सदस्य'],
  notes: ['Visit notes', 'मुलाकात की तैयारी', 'भेटीच्या नोंदी'],
  offline: ['Offline passport', 'ऑफलाइन पासपोर्ट', 'ऑफलाइन पासपोर्ट'],
  emergency: ['Emergency!', 'एम्बुलेंस बुलाओ', 'रुग्णवाहिका हवी आहे'],
  medical: ['Should I double my dose?', 'कितनी दवा लूँ?', 'किती औषध घेऊ?'],
  unknown: ['What is the weather?', 'आज मौसम कैसा है?', 'आज हवामान कसे आहे?']
};

for (const [i, language] of ['English', 'Hindi', 'Marathi'].entries()) {
  test(`Sunita routes ${language} labels and free text`, () => {
    for (const [intent, inputs] of Object.entries(examples)) {
      assert.equal(route(inputs[i]), intent, inputs[i]);
    }
  });
}

test('Sunita recognizes mixed scripts, Romanized requests, and dictation punctuation', () => {
  for (const [text, intent] of [
    ['doctor se milna hai', 'book'], ['mera token dikhao', 'pass'],
    ['dawai ka time', 'reminders'], ['hospital kaha hai', 'phc'],
    ['report share karni hai', 'share'], ['majhi bhet', 'visits'],
    ['मेरा QR दिखाओ', 'pass'], ['  Find a P.H.C.  ', 'phc']
  ]) assert.equal(route(text), intent, text);
});

test('Safety overrides navigation, including when medical and emergency terms coexist', () => {
  for (const text of ['Book an appointment, I can’t breathe', 'medicine overdose',
    'दवा लेने के बाद सीने में दर्द', 'औषध घेतले, श्वास घेत नाही', 'saans nahi aa rahi']) {
    assert.equal(route(text), 'emergency', text);
  }
  for (const text of ['I missed a pill, show my reminder', 'दवा की खुराक बताएं',
    'डोस दुप्पट करू का?', 'kitni dawai leni hai']) {
    assert.equal(route(text), 'medical', text);
  }
});

test('Ambiguous tasks, irrelevant substrings, and empty messages do not route to a screen', () => {
  for (const text of ['appointment and reminders', 'family and records', 'notebook',
    'bypass', 'something else', '', '   ', null]) assert.equal(route(text), 'unknown', text);
});

test('Unclear medicine requests never expose saved schedules', () => {
  for (const text of ['What medicine is best?', 'दवा बताओ', 'औषध सांगा']) {
    assert.equal(route(text), 'medical');
  }
});
