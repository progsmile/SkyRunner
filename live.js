// Everything the viewers of the stream see about themselves: who sent what, the score, the leaders, the likes. And the door their events come in through.
const $ = id => document.getElementById(id), el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
const HUES = [348, 28, 46, 150, 188, 214, 262, 312];
// a round picture of the viewer; without one (or when it does not load) the first letter of the name
export function avatar(user, url) {
  const e = el('span', 'av', [...(user || '?')][0].toUpperCase()); let h = 0; for (const c of user) h = (h * 31 + c.codePointAt(0)) >>> 0; e.style.background = `hsl(${HUES[h % HUES.length]} 72% 42%)`;
  if (/^https:\/\//.test(url || '')) { const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onload = () => e.replaceChildren(im); im.src = url; } return e;
}
// icon(key): picture of a gift; on: { gift(user, key, n), gust(), shield(user) }; store: true keeps the score of the day over a reload
export function makeLive({ gifts, icon, likesPerGust, bigGift, store, on }) {
  const day = new Date().toLocaleDateString('sv'), blank = () => ({ day, finishes: 0, falls: 0, gifters: {}, hunters: {} }); let S = blank(), saveT = 0;
  if (store) try { const q = JSON.parse(localStorage.getItem('live')); if (q?.day === day) S = { ...S, ...q }; } catch { }
  const save = () => { if (store && !saveT) saveT = setTimeout(() => { saveT = 0; try { localStorage.setItem('live', JSON.stringify(S)); } catch { } }, 800); };
  const pics = new Map(), top = m => Object.entries(m).sort((a, b) => b[1] - a[1]);
  const pop = e => { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); };
  function board() {
    $('nf').textContent = S.finishes; $('nd').textContent = S.falls;
    const g = top(S.gifters).slice(0, 3); $('top').replaceChildren(...(g.length ? [el('b', '', 'Top gifters'), ...g.map(([u, n]) => el('div', '', avatar(u, pics.get(u)), el('span', 'nm', u), el('em', '', String(n))))] : []));
    const h = top(S.hunters)[0]; $('hunter').replaceChildren(...(h ? [el('b', '', 'Hunter of the day'), el('div', '', avatar(h[0], pics.get(h[0])), el('span', 'nm', h[0]), el('em', '', h[1] + (h[1] > 1 ? ' falls' : ' fall')))] : [])); save();
  }
  // small line: "Kate sent Donut". The same viewer with the same gift keeps one line
  const lines = new Map();
  function feed(user, text, pic) {
    const k = user + '|' + text; let q = lines.get(k); if (q) { clearTimeout(q.t); pop(q.e); } else { const e = el('div', 'g', avatar(user, pics.get(user)), el('span', 'nm', user), el('span', '', text)); if (pic) { const im = new Image(); im.src = pic; im.alt = ''; e.append(im); } q = { e }; lines.set(k, q); $('feed').prepend(e); }
    while (lines.size > 3) { const [k0, q0] = lines.entries().next().value; clearTimeout(q0.t); q0.e.remove(); lines.delete(k0); } q.t = setTimeout(() => { q.e.remove(); lines.delete(k); }, 5000);
  }
  // a dear gift fills the screen with the name of the giver, one after the other
  const cards = []; let showing = false;
  function card() {
    const c = cards.shift(); if (!c) { showing = false; return; } showing = true; const im = new Image(); im.src = c.pic; im.alt = '';
    $('big').replaceChildren(im, avatar(c.user, pics.get(c.user)), el('b', '', c.user), el('span', '', `sent ${c.label}!`)); $('big').className = 'on'; setTimeout(() => { $('big').className = ''; setTimeout(card, 250); }, 2300);
  }
  const keyOf = g => String(g ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function gift({ user, gift: name = 'rose', count = 1, avatar: pic } = {}) {
    const k = keyOf(name), G = Object.hasOwn(gifts, k) ? gifts[k] : null, n = G ? Math.floor(Math.min(500, Math.max(0, +count || 0))) : 0; if (!n) return 0; user = clean(user).slice(0, 24) || 'Guest'; if (pic) pics.set(user, String(pic)); if (pics.size > 400) pics.delete(pics.keys().next().value);
    S.gifters[user] = (S.gifters[user] || 0) + n * G.coins; on.gift(user, G, n); board();
    if (G.coins * n >= bigGift) { if (cards.length < 6) cards.push({ user, label: G.label, pic: icon(G.icon) }); if (!showing) card(); } else feed(user, 'sent ' + G.label, icon(G.icon)); return n;
  }
  let likes = 0; const showLikes = () => { $('lk').textContent = `${likes} / ${likesPerGust}`; $('lb').style.width = likes / likesPerGust * 100 + '%'; };
  function like({ count = 1 } = {}) { likes += Math.min(2000, Math.max(0, Math.floor(+count) || 0)); let n = Math.floor(likes / likesPerGust); likes %= likesPerGust; if (n) { on.gust(Math.min(n, 3)); } showLikes(); pop($('likes')); }
  function follow({ user, avatar: pic } = {}) { user = clean(user).slice(0, 24) || 'Guest'; if (pic) pics.set(user, String(pic)); on.shield(user); feed(user, 'gave him a shield'); pop($('follow')); }
  // Events of tiktok-live-connector and of programs built on it: { event | type, data: { user: { nickname, uniqueId }, giftDetails: { giftName, giftType }, repeatCount, repeatEnd, likeCount } }, also with all fields flat.
  // While a viewer keeps tapping, the same gift comes again and again with a growing repeatCount: only what was added counts.
  const streak = new Map();
  function event(m) {
    if (!m || typeof m !== 'object') return; const d = m.data && typeof m.data === 'object' ? m.data : m, u = d.user && typeof d.user === 'object' ? d.user : d, pic0 = u.profilePictureUrl ?? u.avatar ?? u.profilePicture, pic = typeof pic0 === 'string' ? pic0 : pic0?.urls?.[0] ?? pic0?.url?.[0];
    const user = (typeof d.user === 'string' ? d.user : '') || u.nickname || u.uniqueId, type = String(m.event ?? m.type ?? (d.gift || d.giftName || d.giftDetails ? 'gift' : '')).toLowerCase();
    if (type === 'like') return like({ count: d.likeCount ?? d.count ?? 1 }); if (type === 'follow') return follow({ user, avatar: pic }); if (type !== 'gift') return;
    const name = d.giftName ?? d.giftDetails?.giftName ?? (typeof d.gift === 'string' ? d.gift : d.gift?.name); if (d.repeatCount === undefined) return gift({ user, gift: name, count: d.count ?? 1, avatar: pic });
    const k = `${u.uniqueId ?? user}|${name}|${d.groupId ?? ''}`, had = streak.get(k) || 0, n = +d.repeatCount || 1, one = (d.giftType ?? d.giftDetails?.giftType) === 1; if (one && !d.repeatEnd) { streak.set(k, Math.max(n, had)); if (streak.size > 500) streak.delete(streak.keys().next().value); } else streak.delete(k);
    if (n > had) gift({ user, gift: name, count: n - had, avatar: pic });
  }
  board(); showLikes(); setInterval(() => $('board').classList.toggle('b'), 6000); // the leaders and the hunter take turns in one place
  return { gift, like, follow, event, fell(user) { S.falls++; if (user) S.hunters[user] = (S.hunters[user] || 0) + 1; board(); pop($('nd').parentNode); }, finished() { S.finishes++; board(); pop($('nf').parentNode); }, get score() { return S; } };
}
