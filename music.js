// Background music: plays every file from the music folder in random order, one fading into the next.
const TYPES = /\.(mp3|m4a|ogg|wav)$/i;
// The list comes from music/tracks.json: serve.ps1 makes it on the fly, the GitHub workflow on every deploy. Python's server shows the folder itself instead.
async function findTracks() {
  try { const q = await fetch('music/tracks.json', { cache: 'no-cache' }); if (q.ok) return (await q.json()).filter(n => TYPES.test(n)); } catch { }
  try { const q = await fetch('music/', { cache: 'no-cache' }); if (q.ok) return [...new DOMParser().parseFromString(await q.text(), 'text/html').querySelectorAll('a[href]')].map(a => decodeURIComponent(a.getAttribute('href'))).filter(n => TYPES.test(n) && !n.includes('/')); } catch { }
  return [];
}
export function makeMusic(ac, out, { volume, fade }) {
  const duckG = ac.createGain(), vol = ac.createGain(); vol.gain.value = volume; duckG.connect(vol).connect(out);
  const decks = [0, 1].map(() => { const el = new Audio(), g = ac.createGain(); g.gain.value = 0; ac.createMediaElementSource(el).connect(g).connect(duckG); return { el, g, url: '', live: false }; });
  let tracks = [], bag = [], last = '', cur = 0, busy = false, bad = 0, now = '';
  const pick = () => { // every track once before any comes round again, and never the same one twice in a row
    if (!bag.length) { bag = [...tracks]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag.length > 1 && bag.at(-1) === last) bag.unshift(bag.pop()); }
    return last = bag.pop();
  };
  const ramp = (g, v, t) => { const c = ac.currentTime; g.gain.cancelScheduledValues(c); g.gain.setValueAtTime(g.gain.value, c); g.gain.linearRampToValueAtTime(v, c + t); };
  async function next() {
    if (busy || !tracks.length) return; busy = true; const name = pick(), old = decks[cur], d = decks[1 - cur];
    try {
      // the whole file is loaded first, so that playing never holds up the small local server
      const q = await fetch('music/' + encodeURIComponent(name)); if (!q.ok) throw new Error('HTTP ' + q.status);
      const url = URL.createObjectURL(await q.blob()); if (d.url) URL.revokeObjectURL(d.url); d.url = url; d.el.src = url; await d.el.play();
      const t = old.live ? fade : .6; d.live = true; d.g.gain.value = 0; ramp(d.g, 1, t); ramp(old.g, 0, t); old.live = false; setTimeout(() => { if (!old.live) old.el.pause(); }, t * 1000 + 100); cur = 1 - cur; bad = 0; now = name;
    } catch (e) { console.warn(`music: cannot play ${name}: ${e.message}`); if (++bad >= tracks.length) { tracks = []; } else setTimeout(next, 500); } // all of them broken: give up quietly
    busy = false;
  }
  for (const d of decks) { d.el.addEventListener('timeupdate', () => { if (d === decks[cur] && d.live && d.el.duration - d.el.currentTime < Math.min(fade, d.el.duration / 3)) next(); }); d.el.addEventListener('ended', () => { if (d === decks[cur]) { d.live = false; next(); } }); }
  const begin = () => { if (ac.state === 'running' && tracks.length && !now) next(); }; ac.addEventListener('statechange', begin); findTracks().then(t => { tracks = t; begin(); });
  return {
    next, get state() { return { tracks, now, gains: decks.map(d => +d.g.gain.value.toFixed(2)), duck: +duckG.gain.value.toFixed(2), bad }; },
    // quieter for a moment, so that the blows and the scream are heard
    duck(to, hold) { const c = ac.currentTime, g = duckG.gain; g.cancelScheduledValues(c); g.setTargetAtTime(to, c, .03); g.setTargetAtTime(1, c + hold, .35); },
  };
}
