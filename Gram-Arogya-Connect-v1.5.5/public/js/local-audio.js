'use strict';

// Local auditions are isolated to this loopback origin. Never attach a custom
// recording to a free-form answer or derive a path from patient data.
if (['localhost','127.0.0.1','[::1]'].includes(location.hostname) && window.caches) {
  const catalog = window.SunitaPhrases;
  const sources = new Map();
  const storage = caches.open('sunita-auditions-v1');
  function path(locale, text) {
    const id = catalog.id(locale, text);
    return id ? '/voice-preview/local/' + locale.split('-')[0] + '/' + id : null;
  }
  function replace(key, blob) {
    if (sources.has(key)) URL.revokeObjectURL(sources.get(key));
    if (blob) sources.set(key, URL.createObjectURL(blob));
    else sources.delete(key);
  }
  const ready = storage.then(async cache => {
    for (const [lang, lines] of Object.entries(catalog.texts)) {
      for (const line of Object.values(lines)) {
        const key = path(lang,line);
        const response = await cache.match(key);
        if (response) replace(key, await response.blob());
      }
    }
  });
  ready.catch(() => {}); // Storage can be disabled. Installed clips still work.
  window.SunitaPhrases = Object.freeze({...catalog,
    clip(locale,text) {
      return sources.get(path(locale,text)) || catalog.clip(locale,text);
    }
  });
  window.localAuditions = {
    ready,
    async set(locale, text, blob) {
      await ready;
      const key = path(locale,text);
      if (!key) throw Error('Unknown phrase');
      const cache = await storage;
      if (blob) await cache.put(key,new Response(blob));
      else await cache.delete(key);
      replace(key,blob);
    }
  };
}
