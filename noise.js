let sd = 7; export const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
export const ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const hs = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const vn = (x, y) => { const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hs(a, b) * (1 - u) + hs(a + 1, b) * u) * (1 - v) + (hs(a, b + 1) * (1 - u) + hs(a + 1, b + 1) * u) * v; };
export const fbm = (x, y, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * vn(x, y); const X = x * 1.6 + y * 1.2 + 7.3; y = y * 1.6 - x * 1.2 + 3.1; x = X; a *= .5; } return s; };
export const ridge = (x, y) => { let s = 0, a = .5, w = 1; for (let i = 0; i < 8; i++) { let n = 1 - Math.abs(vn(x, y) * 2 - 1); n *= n; s += a * n * w; w = Math.min(1, n * 1.6 + .15); const X = x * 1.6 + y * 1.2 + 5.2; y = y * 1.6 - x * 1.2 + 1.7; x = X; a *= .5; } return s; };

