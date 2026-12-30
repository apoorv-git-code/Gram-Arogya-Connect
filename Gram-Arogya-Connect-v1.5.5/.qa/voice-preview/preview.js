'use strict';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const state = {language: ['en','hi','mr'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'en'};
const tr = (en,hi,mr) => ({en,hi,mr})[state.language];
const languageConfig = {en:{locale:'en-IN'},hi:{locale:'hi-IN'},mr:{locale:'mr-IN'}};
let selected = 'greeting';
const line = () => SunitaPhrases.texts[state.language][selected];
function theme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#theme').textContent = dark ? 'Light mode' : 'Dark mode';
}
theme(localStorage.getItem('gac-theme') === 'dark');
$('#theme').onclick = () => theme(document.documentElement.dataset.theme !== 'dark');
function choices(container, items, select) {
  for (const [id,label] of Object.entries(items)) {
    const b = document.createElement('button');
    b.value = id;
    b.textContent = label;
    b.onclick = () => { select(id); render(); };
    $(container).append(b);
  }
}
choices('#languages',{en:'English',hi:'हिन्दी',mr:'मराठी'},lang=>{state.language=lang;history.replaceState(null,'','#'+lang)});
choices('#options',{greeting:'Welcome',booking:'Book a visit',reminders:'Medicine reminder',records:'Health records',fallback:'Questions for a doctor'},key=>selected=key);
function source() {
  const lang = state.language;
  const clip = SunitaPhrases.clip(lang,line());
  const local = window.speechSynthesis?.getVoices().some(v=>v.localService && v.lang.split(/[-_]/)[0] === lang);
  $('#source').textContent = clip ? (clip.startsWith('blob:')?'Your recording':'Installed recording') :
    local ? 'Device voice' : 'No local voice available.';
  const n = Object.values(SunitaPhrases.texts[lang]).filter(text=>SunitaPhrases.clip(lang,text)).length;
  $('#count').textContent = n + ' of 5 replies have recordings in this language.';
}
function render() {
  const lang = state.language;
  for (const b of $$('#languages button')) b.setAttribute('aria-pressed', b.value===lang);
  for (const b of $$('#options button')) b.setAttribute('aria-pressed', b.value===selected);
  const msg = $('.chat-message--guide');
  msg.textContent = line();
  msg.lang = languageConfig[lang].locale;
  SunitaVoice.init();
  source();
}
window.speechSynthesis?.addEventListener('voiceschanged',source);

render();
window.localAuditions?.ready.then(source, () => {});
