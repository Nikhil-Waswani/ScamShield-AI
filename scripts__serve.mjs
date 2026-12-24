import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import worker from '../worker/index.js';
const types = {
  '.html': 'text/html;charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.wav': 'audio/wav',
};
const port = +(process.env.PORT || process.argv.find((x) => /^\d+$/.test(x)) || 8000);
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://' + req.headers.host);
      if (url.pathname === '/api/verify') {
        const chunks = [];
        let size = 0;
        for await (const b of req) {
          size += b.length;
          if (size > 2500) {
            res.writeHead(413).end();
            return;
          }
          chunks.push(b);
        }
        const r = await worker.fetch(
          new Request(url, {
            method: req.method,
            headers: req.headers,
            ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}),
          }),
          { BRAVE_SEARCH_API_KEY: process.env.BRAVE_SEARCH_API_KEY },
        );
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(Buffer.from(await r.arrayBuffer()));
        return;
      }
      const file = url.pathname === '/' ? '/index.html' : url.pathname;
      if (!/^\/[A-Za-z0-9._\/-]+$/.test(file) || file.includes('..')) throw Error();
      const bytes = await readFile('public' + file);
      res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
      res.end(bytes);
    } catch {
      res.writeHead(404).end('Not found');
    }
  })
  .listen(port, process.env.SITES_MANAGED_LINUX_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1', () =>
    console.log('ScamShield on http://127.0.0.1:' + port),
  );
