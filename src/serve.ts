import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html;charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.txt': 'text/plain;charset=utf-8',
};

const parseHeaders = (text: string) => {
  const rules: { pattern: RegExp; headers: [string, string][] }[] = [];
  for (const line of text.split('\n').filter(Boolean)) {
    if (line.startsWith('/')) rules.push({ pattern: new RegExp(`^${line.replace(/\./g, '\\.').replace(/\*/g, '.*')}$`), headers: [] });
    else rules.at(-1)?.headers.push(line.trim().split(/: (.*)/, 2) as [string, string]);
  }
  return (url: string) => Object.fromEntries(rules.filter((r) => r.pattern.test(url)).flatMap((r) => r.headers));
};

export const serve = async (root: string, port = 0) => {
  const server = http.createServer((request, response) => {
    const headersFor = parseHeaders(fs.readFileSync(path.join(root, '_headers'), 'utf8'));
    const { pathname } = new URL(request.url || '/', 'http://localhost');
    const wanted = path.join(root, path.normalize(pathname), pathname.endsWith('/') ? 'index.html' : '');
    const found = fs.existsSync(wanted) && fs.statSync(wanted).isFile();
    const file = found ? wanted : path.join(root, '404.html');
    const headers = { 'content-type': TYPES[path.extname(file)], 'content-encoding': 'br', ...headersFor(pathname) };
    response.writeHead(found ? 200 : 404, headers).end(zlib.brotliCompressSync(fs.readFileSync(file)));
  });
  await new Promise<void>((ready) => server.listen(port, '127.0.0.1', ready));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
};

if (import.meta.main) console.log((await serve(new URL('../dist/', import.meta.url).pathname, Number(process.env.PORT || 4734))).url);
