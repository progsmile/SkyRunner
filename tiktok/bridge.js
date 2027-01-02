// The bridge between a TikTok live stream and the game: reads the gifts, likes and follows of the stream, serves the game and hands them over to it.
//   node bridge.js NAME     the stream of @NAME
//   node bridge.js --test   made-up viewers, without TikTok
// The server only listens on this computer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = +process.env.PORT || 8090;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const AUDIO = ['.mp3', '.m4a', '.ogg', '.wav'], PRIVATE = /^(tiktok|\.[^/]*)(\/|$)/i;
const time = () => new Date().toLocaleTimeString('sv'), say = (...a) => console.log(time(), ...a);

// ---------- to the game ----------
const games = new Set();
export const send = (event, data) => { const s = `data: ${JSON.stringify({ event, data })}\n\n`; for (const r of games) r.write(s); };

// Pictures of viewers: TikTok's server does not let a game draw them, so they come through here. Only from TikTok's own picture servers.
const PICS = /(^|\.)(tiktokcdn(-[a-z]+)?\.com|tiktokcdn\.[a-z]{2,3}|ibyteimg\.com)$/, cache = new Map();
export const picAllowed = u => { try { const q = new URL(u); return q.protocol === 'https:' && !q.port && !q.username && PICS.test(q.hostname); } catch { return false; } };
async function picture(u) {
  if (cache.has(u)) return cache.get(u);
  const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(8000) }), type = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\/(jpeg|png|webp|gif|avif)/.test(type) || +r.headers.get('content-length') > 2e6) throw new Error('no picture');
  const body = Buffer.from(await r.arrayBuffer()); if (body.length > 2e6) throw new Error('too big'); const q = { type, body }; cache.set(u, q); if (cache.size > 300) cache.delete(cache.keys().next().value); return q;
}

export const server = http.createServer(async (q, r) => {
  const end = (code, body = '', type = 'text/plain; charset=utf-8') => { r.writeHead(code, { 'Content-Type': type, 'Cache-Control': type.startsWith('image/') ? 'max-age=3600' : 'no-cache', 'X-Content-Type-Options': 'nosniff' }); r.end(q.method === 'HEAD' ? undefined : body); };
  try {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(q.headers.host || '') || !['GET', 'HEAD'].includes(q.method)) return end(403);
    const url = new URL(q.url, 'http://localhost'), name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    if (name === 'events') { r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }); r.write('retry: 2000\n\n'); games.add(r); say(`Game connected (${games.size})`); q.on('close', () => games.delete(r)); return; }
    if (name === 'avatar') { const u = url.searchParams.get('u'); if (!picAllowed(u)) return end(403); try { const p = await picture(u); return end(200, p.body, p.type); } catch { return end(404); } }
    if (name === 'music/tracks.json') { let l = []; try { l = fs.readdirSync(path.join(ROOT, 'music')).filter(f => AUDIO.includes(path.extname(f).toLowerCase())); } catch { } return end(200, JSON.stringify(l), 'application/json; charset=utf-8'); }
    const file = path.resolve(ROOT, name), type = TYPES[path.extname(file).toLowerCase()], rel = path.relative(ROOT, file).replaceAll('\\', '/');
    if (!type || rel.startsWith('..') || path.isAbsolute(rel) || PRIVATE.test(rel)) return end(404);
    fs.readFile(file, (e, b) => e ? end(404) : end(200, b, type));
  } catch { if (!r.headersSent) end(400); }
});

// ---------- from TikTok ----------
// Field names differ between versions of the library; both are read.
const first = (...a) => a.find(v => v !== undefined && v !== null && v !== '');
const pictureOf = u => { for (const p of [u.profilePicture, u.profilePictureMedium, u.avatarThumb, u.avatarMedium]) { const l = typeof p === 'string' ? [p] : p?.url ?? p?.urls ?? p?.urlList ?? p?.mUrls; const ok = Array.isArray(l) && (l.find(x => picAllowed(x) && !/\.heic/i.test(x))); if (ok) return '/avatar?u=' + encodeURIComponent(ok); } };
const userOf = d => { const u = d.user ?? {}, id = first(u.uniqueId, u.displayId, d.uniqueId); return { nickname: first(u.nickname, d.nickname, id, 'Guest'), uniqueId: String(first(id, u.userId, u.id) ?? ''), avatar: pictureOf(u) }; };
export const giftOf = d => { const g = d.giftDetails ?? d.gift ?? {}, x = d.extendedGiftInfo ?? {}; return { user: userOf(d), giftName: first(g.giftName, g.name, x.name), giftType: +first(g.giftType, g.type, 0), coins: +first(g.diamondCount, x.diamond_count, 0), repeatCount: +first(d.repeatCount, 1), repeatEnd: !!d.repeatEnd, groupId: String(d.groupId ?? '') }; };
export const likeOf = d => ({ user: userOf(d), likeCount: +first(d.likeCount, d.count, 1) });
export const followOf = d => ({ user: userOf(d) });
const known = /^(rose|fingerheart|rosa|donut|doughnut|corgi)$/;
const handlers = {
  gift(d) { const g = giftOf(d); send('gift', g); if (g.giftType !== 1 || g.repeatEnd) say(`${g.user.nickname}: ${g.giftName} x${g.repeatCount}${known.test(String(g.giftName).toLowerCase().replace(/[^a-z0-9]/g, '')) ? '' : `  (${g.coins} coins, does nothing in the game yet)`}`); },
  like(d) { send('like', likeOf(d)); },
  follow(d) { const f = followOf(d); send('follow', f); say(`${f.user.nickname} follows`); },
};

async function tiktok(name) {
  const { TikTokLiveConnection } = await import('tiktok-live-connector'); let wait = 30;
  for (; ;) {
    const c = new TikTokLiveConnection(name, { processInitialData: false });
    for (const e in handlers) c.on(e, d => { try { handlers[e](d); } catch (x) { say(`${e}: ${x.message}`); } });
    c.on('error', e => say('TikTok:', e?.info || e?.message || e?.exception?.message || e));
    const over = new Promise(done => { c.on('disconnected', () => done('Connection lost.')); c.on('streamEnd', () => done('The stream has ended.')); });
    try { say(`Connecting to @${name} ...`); await c.connect(); wait = 30; say(`Connected to the stream of @${name}.`); say(await over); }
    catch (e) { say(`No connection: ${e?.message || e}`); say('Is the stream running, and is the name right?'); }
    try { await c.disconnect(); } catch { }
    say(`Next try in ${wait} s`); await new Promise(r => setTimeout(r, wait * 1000)); wait = Math.min(120, wait * 2); // not too often: the number of connections per day is limited
  }
}
// made-up events in the form the library delivers them
function pretend() {
  const U = ['Kate', 'Максим', 'Luna🌙', 'Big Tom', 'Zoe'].map((nickname, i) => ({ nickname, uniqueId: 'test' + i })), pick = a => a[Math.random() * a.length | 0], G = [['Rose', 1, 1], ['Rose', 1, 1], ['Rose', 1, 1], ['Finger Heart', 1, 5], ['Rosa', 1, 10], ['Doughnut', 1, 30], ['Corgi', 2, 299]]; let id = 0;
  const gift = () => { const user = pick(U), [giftName, giftType, diamondCount] = pick(G), n = giftType === 1 ? 1 + Math.random() * 3 | 0 : 1, groupId = String(++id), one = (repeatCount, repeatEnd) => handlers.gift({ user, giftDetails: { giftName, giftType, diamondCount }, repeatCount, repeatEnd, groupId }); if (giftType === 1) for (let i = 1; i <= n; i++) setTimeout(one, i * 300, i, 0); setTimeout(one, n * 300 + 400, n, 1); setTimeout(gift, 4000 + Math.random() * 7000); };
  setTimeout(gift, 3000); setInterval(() => handlers.like({ user: pick(U), likeCount: 1 + Math.random() * 15 | 0 }), 900); setInterval(() => handlers.follow({ user: pick(U) }), 45000);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (process.argv[2] || '').trim(), name = (arg.match(/@([\w.]+)/)?.[1] ?? arg), test = arg === '--test';
  if (!test && !/^[\w.]{2,30}$/.test(name)) { console.log('Usage: node bridge.js NAME   (the name of the TikTok account without @)'); process.exit(1); }
  server.on('error', e => { console.log(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy: is the bridge already running in another window?` : e.message); process.exit(1); });
  server.listen(PORT, '127.0.0.1', () => { const u = `http://localhost:${PORT}/?stream&live${test ? "=test" : ""}`; console.log(`\n  The game for the stream: ${u}\n  Close this window to stop.\n`); if (process.env.OPEN) spawn('explorer.exe', [u], { stdio: 'ignore' }).on('error', () => { }); if (test) { say('Test: made-up viewers, TikTok is not used.'); pretend(); } else tiktok(name).catch(e => { console.log(e.code === 'ERR_MODULE_NOT_FOUND' ? 'The TikTok library is not installed: start tiktok.bat.' : e); process.exit(1); }); });
  setInterval(() => { for (const r of games) r.write(': \n\n'); }, 20000).unref();
}
