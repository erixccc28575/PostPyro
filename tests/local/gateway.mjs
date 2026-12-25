// Puts the local auth server and PostgREST behind one Supabase-style address, adds file storage,
// a mail catcher (GET /mail) and serves the built app on :4173.
import http from 'node:http'; import net from 'node:net'; import fs from 'node:fs'; import path from 'node:path';
const dist = path.resolve(process.argv[2] ?? 'dist-test'), files = new Map(), mails = [];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png' };
const sub = q => { try { return JSON.parse(Buffer.from(q.headers.authorization.split('.')[1], 'base64url')).sub; } catch { return null; } };
const body = q => new Promise(r => { const c = []; q.on('data', d => c.push(d)); q.on('end', () => r(Buffer.concat(c))); });
function filePart(q, b) { // the client library uploads as multipart form data
  const m = /boundary=(.+)$/.exec(q.headers['content-type'] ?? ''); if (!m) return [b, q.headers['content-type']];
  const sep = Buffer.from('--' + m[1]); let i = 0; const parts = [];
  for (;;) { const s = b.indexOf(sep, i); if (s < 0) break; const e = b.indexOf(sep, s + sep.length); if (e < 0) break; parts.push(b.subarray(s + sep.length + 2, e - 2)); i = e; }
  for (const p of parts) { const h = p.indexOf('\r\n\r\n'), head = p.subarray(0, h).toString(); if (/filename=|name=""/.test(head)) return [p.subarray(h + 4), /content-type: (.+)/i.exec(head)?.[1]]; }
  return [b, ''];
}
http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'); const json = (s, o) => { r.writeHead(s, { ...cors, 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (q.method === 'OPTIONS') { r.writeHead(200, cors); return r.end(); }
  if (u.pathname === '/mail') return json(200, mails);
  const up = u.pathname.startsWith('/auth/v1') ? [29999, u.pathname.slice(8)] : u.pathname.startsWith('/rest/v1') ? [23000, u.pathname.slice(8)] : null;
  if (up) {
    const h = { ...q.headers }; delete h.host; delete h.origin; if (up[0] === 23000 && !sub(q)) delete h.authorization;
    const p = http.request({ host: '127.0.0.1', port: up[0], path: up[1] + u.search, method: q.method, headers: h }, x => { const o = { ...x.headers, ...cors }; r.writeHead(x.statusCode, o); x.pipe(r); });
    p.on('error', () => json(502, {})); return q.pipe(p);
  }
  if (u.pathname.startsWith('/storage/v1/object')) {
    const rest = decodeURIComponent(u.pathname.slice(19)), b = await body(q), id = sub(q);
    if (rest.startsWith('public/pp-media/')) {
      const f = files.get(rest.slice(16)); if (!f) return json(404, {});
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), h = { ...cors, 'content-type': f.type, 'accept-ranges': 'bytes' };
      if (m) { const s = +m[1], e = m[2] ? +m[2] : f.data.length - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${s}-${e}/${f.data.length}`, 'content-length': e - s + 1 }); return r.end(f.data.subarray(s, e + 1)); }
      r.writeHead(200, { ...h, 'content-length': f.data.length }); return r.end(f.data);
    }
    if (rest.startsWith('list/')) { const { prefix } = JSON.parse(b); return json(200, [...files.keys()].filter(k => id && k.startsWith(id + '/') && k.startsWith(prefix)).map(k => ({ name: k.split('/')[1], id: k }))); }
    if (q.method === 'DELETE') { const { prefixes } = JSON.parse(b), gone = prefixes.filter(p => id && p.startsWith(id + '/') && files.delete(p)); return json(200, gone.map(name => ({ name }))); }
    const key = rest.replace(/^pp-media\//, ''); if (!id || !key.startsWith(id + '/')) return json(403, { message: 'row-level security' });
    const [data, type] = filePart(q, b); files.set(key, { data, type }); return json(200, { Key: 'pp-media/' + key, Id: key });
  }
  json(404, {});
}).listen(24321);
http.createServer((q, r) => {
  let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; const f = path.join(dist, path.normalize(p));
  if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(4173);
net.createServer(s => { let data = false, buf = ''; s.on('error', () => {}); s.write('220 test\r\n'); s.on('data', d => { for (const l of d.toString().split('\r\n')) { if (data) { if (l === '.') { data = false; mails.push(buf); buf = ''; s.write('250 ok\r\n'); } else buf += l + '\n'; } else if (/^(EHLO|HELO|MAIL|RCPT|RSET)/i.test(l)) s.write('250 ok\r\n'); else if (/^DATA/i.test(l)) { data = true; s.write('354 go\r\n'); } else if (/^QUIT/i.test(l)) { s.write('221 bye\r\n'); s.end(); } } }); }).listen(22500);
console.log('gateway ready');
