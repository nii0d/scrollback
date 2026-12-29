// Local preview: node serve.js, then open http://localhost:4173
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((q, r) => {
  const f = path.join(__dirname, path.basename(q.url.split('?')[0]) || 'index.html');
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'Content-Type': types[path.extname(f)] || 'text/plain', 'Cache-Control': 'no-store' }); r.end(e ? 'Not found' : b); });
}).listen(4173, '127.0.0.1');
