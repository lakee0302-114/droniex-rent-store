// Local test server: `node dev-server.js`, then open http://localhost:5517
// Serves the site like Vercel (clean URLs) and runs the functions in /api. Keys come from .env.local.
// Not deployed (see .vercelignore).
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const PORT = Number(process.env.PORT) || 5517;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json' };

const envFile = process.env.DEV_ENV_FILE || path.join(root, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

async function runApi(name, url, req, res) {
  const file = path.join(root, 'api', name + '.js');
  if (!/^[a-z][\w-]*$/i.test(name) || !fs.existsSync(file)) return res.writeHead(404).end('Not found');
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
  req.query = Object.fromEntries(url.searchParams);
  if (name !== 'payment-webhook') { // the webhook needs the raw bytes
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
  }
  try {
    await require(file)(req, res);
  } catch (err) {
    console.error(err);
    if (!res.writableEnded) res.writeHead(500).end('Function error');
  }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return res.writeHead(400).end(); }

  if (pathname.startsWith('/api/')) return runApi(pathname.slice(5), url, req, res);
  if (pathname === '/sound') return res.writeHead(308, { Location: '/jbl-partybox-rent-galle' }).end();

  let file = path.join(root, pathname === '/' ? 'index.html' : pathname);
  // Never serve dotfiles (.env.local holds the secret keys) or anything outside the project
  if (!file.startsWith(root + path.sep) || path.relative(root, file).split(path.sep).some((p) => p.startsWith('.'))) {
    return res.writeHead(404).end('Not found');
  }
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end('Not found');

  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`DronieX dev server: http://localhost:${PORT}`);
  console.log(process.env.PAYMENTS_LK_SECRET_KEY ? 'payments.lk key loaded.' : 'No PAYMENTS_LK_SECRET_KEY in .env.local yet: payments will not start.');
});
