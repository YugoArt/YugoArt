/* ---- Kleine Helfer, in allen YugoArt-Plugins gleich ---- */
/* Text in fünf Sprachen, Kyrillisch entsteht aus der lateinischen Fassung */
const CYR = { 'dž': 'џ', 'lj': 'љ', 'nj': 'њ', a: 'а', b: 'б', c: 'ц', 'č': 'ч', 'ć': 'ћ', d: 'д', 'đ': 'ђ', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', 'š': 'ш', t: 'т', u: 'у', v: 'в', z: 'з', 'ž': 'ж' };
/* Adressen, Startbefehle und Namen bleiben lateinisch */
const cyr = s => s.replace(/--\S+|[\w-]+(?:\.[\w-]+)+(?:\/[\w-]+)*|AI Horde|Stable Diffusion WebUI|Forge|dž|lj|nj|[a-zčćđšž]/gi, m => { const c = CYR[m.toLowerCase()]; return !c ? m : m[0] === m[0].toLowerCase() ? c : c.toUpperCase(); });
const T = (de, en, fr, it, sr) => ({ de, en, fr, it, sr, 'sr-Cyrl': cyr(sr) });
const say = (t, ctx) => t[ctx.language] || t.en;
/* Zufall, der bei gleichem Startwert immer gleich ausfällt */
const dice = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => lerp(v, q[i], t))); };
/* heller (t größer 0) oder dunkler (t kleiner 0) */
const tone = (c, t) => mix(c, t > 0 ? '#ffffff' : '#000000', Math.abs(t));
