'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// Production assets are immutable for the life of a server process. Encode
// once at startup and never intercept dynamic responses or doctor links.
module.exports = function compressedAssets(publicDir) {
  const assets = new Map();
  for (const file of fs.readdirSync(publicDir, { recursive: true })) {
    const url = '/' + file.split(path.sep).join('/');
    if (!/^\/(?:index\.html|sw\.js|(?:js|css)\/[\w.-]+\.(?:css|js|svg))$/.test(url)) continue;
    const bytes = fs.readFileSync(path.join(publicDir, file));
    if (bytes.length < 1024) continue;
    assets.set(url, {
      gzip: zlib.gzipSync(bytes),
      br: zlib.brotliCompressSync(bytes, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
    });
  }

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const url = req.path === '/' ? '/index.html' : req.path;
    const variants = assets.get(url);
    if (!variants || res.hasHeader('Cache-Control')) return next();
    res.vary('Accept-Encoding');
    if (req.headers.range || !req.headers['accept-encoding']) return next();
    const encoding = req.acceptsEncodings('br', 'gzip', 'identity');
    if (!encoding || encoding === 'identity') return next();
    const entry = url === '/index.html' || url === '/sw.js';
    res.type(path.extname(url)).set('Content-Encoding', encoding)
      .set('Cache-Control', entry ? 'public, no-cache' : 'public, max-age=3600')
      .send(variants[encoding]);
  };
};
