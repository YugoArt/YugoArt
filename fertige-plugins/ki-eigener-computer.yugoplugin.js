/* KI auf dem eigenen Computer: ein Plugin für YugoArt. Lizenz: Apache-2.0 */
(() => {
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
/* Spricht mit einem Bildprogramm auf dem eigenen Computer, das die Schnittstelle „sdapi“ hat: Stable Diffusion WebUI, Forge, Forge Neo, SD.Next.
   Dort beim Start einschalten:  --api --cors-allow-origins=*  */
const HOST = 'http://127.0.0.1:7860', wait = ms => new Promise(r => setTimeout(r, ms));
const M = {
  net: T('Das Bildprogramm auf diesem Computer antwortet nicht. Läuft es, und wurde es mit --api --cors-allow-origins=* gestartet? Fragt der Browser nach dem lokalen Netz, bitte erlauben.', 'The image program on this computer does not answer. Is it running, and was it started with --api --cors-allow-origins=* ? If the browser asks about the local network, please allow it.', 'Le programme d’images de cet ordinateur ne répond pas. Est-il lancé avec --api --cors-allow-origins=* ? Si le navigateur demande l’accès au réseau local, autorisez-le.', 'Il programma di immagini su questo computer non risponde. È avviato con --api --cors-allow-origins=* ? Se il browser chiede la rete locale, consenti.', 'Program za slike na ovom računaru ne odgovara. Da li radi i da li je pokrenut sa --api --cors-allow-origins=* ? Ako preglednik pita za lokalnu mrežu, dozvoli.'),
  api: T('Das Bildprogramm läuft, aber ohne Schnittstelle. Bitte mit --api starten.', 'The image program is running, but without its interface. Please start it with --api.', 'Le programme d’images fonctionne, mais sans interface. Lancez-le avec --api.', 'Il programma di immagini è attivo, ma senza interfaccia. Avvialo con --api.', 'Program za slike radi, ali bez veze. Pokreni ga sa --api.'), fail: T('Das Bildprogramm meldet einen Fehler', 'The image program reports an error', 'Le programme d’images signale une erreur', 'Il programma di immagini segnala un errore', 'Program za slike javlja grešku'), paint: T('Dein Computer malt …', 'Your computer is painting …', 'Votre ordinateur peint …', 'Il tuo computer dipinge …', 'Tvoj računar slika …')
};
const bytes = s => { const b = atob(s.replace(/^data:[^,]*,/, '')), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return u; };
async function paint(path, body, ctx) {
  let on = true; ctx.progress(null, say(M.paint, ctx));
  /* Fortschritt nebenher abfragen */
  void (async () => { while (on) { await wait(1500); if (!on) break; try { const j = await (await fetch(HOST + '/sdapi/v1/progress?skip_current_image=true')).json(); if (on && j.progress > 0) ctx.progress(clamp(j.progress, 0, 1), say(M.paint, ctx)); } catch { } } })();
  try {
    let r; try { r = await fetch(HOST + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error(say(M.net, ctx)); } if (r.status === 404 || r.status === 405) throw new Error(say(M.api, ctx)); let j = {}; try { j = await r.json(); } catch { } if (!r.ok || !j.images?.[0]) throw new Error(`${say(M.fail, ctx)}: ${String(j.errors || j.detail?.[0]?.msg || j.detail || j.error || r.status).slice(0, 200)}`);
    const u = bytes(j.images[0]); return new Blob([u], { type: u[0] === 0x89 ? 'image/png' : u[0] === 0xff ? 'image/jpeg' : 'image/webp' });
  } finally { on = false; }
}
const PAR = [{ id: 'steps', name: T('Schritte (Turbo-Modelle 4 bis 9)', 'Steps (turbo models 4 to 9)', 'Étapes (modèles turbo 4 à 9)', 'Passi (modelli turbo da 4 a 9)', 'Koraci (turbo modeli 4 do 9)'), min: 1, max: 60, default: 25 }, { id: 'cfg', name: T('Texttreue (Turbo-Modelle 1)', 'Prompt strength (turbo models 1)', 'Fidélité au texte (modèles turbo 1)', 'Fedeltà al testo (modelli turbo 1)', 'Vjernost tekstu (turbo modeli 1)'), min: 1, max: 15, step: 0.5, default: 6 }, { id: 'big', name: T('Größe', 'Size', 'Taille', 'Dimensione', 'Veličina'), type: 'select', default: '1024', options: [{ id: '512', name: '512' }, { id: '768', name: '768' }, { id: '1024', name: '1024' }, { id: '1536', name: '1536' }] }, { id: 'negative', name: T('Das soll nicht im Bild sein', 'Not in the image', 'À exclure de l’image', 'Da escludere dall’immagine', 'Ovo ne smije biti na slici'), type: 'text', lines: 2, default: '' }];
const fit = (w, h, big) => { const k = Math.sqrt(big * big / (w * h)), f = v => clamp(Math.round(v * k / 64) * 64, 256, 2048); return [f(w), f(h)]; }, base = (prompt, w, h, seed, p) => ({ prompt, negative_prompt: p.negative, width: w, height: h, steps: Math.round(p.steps), cfg_scale: p.cfg, seed, batch_size: 1, n_iter: 1 });
yugoart.plugin({
  api: 1, id: 'yugoart.ki-eigener-computer', name: T('KI auf dem eigenen Computer', 'AI on your own computer', 'IA sur votre propre ordinateur', 'IA sul proprio computer', 'AI na vlastitom računaru'), version: '1.0', author: 'YugoArt', license: 'Apache-2.0', homepage: 'https://github.com/Haoming02/sd-webui-forge-classic',
  description: T('Verbindet das KI-Fenster mit Stable Diffusion WebUI, Forge oder SD.Next auf diesem Computer. Kostenlos und privat, braucht eine gute Grafikkarte. Dort mit --api --cors-allow-origins=* starten. Versuchsfassung: noch nicht mit einem echten Bildprogramm geprüft.', 'Connects the AI window to Stable Diffusion WebUI, Forge or SD.Next on this computer. Free and private, needs a good graphics card. Start it with --api --cors-allow-origins=* (Experimental: not yet tested with a real image program.)', 'Relie la fenêtre IA à Stable Diffusion WebUI, Forge ou SD.Next sur cet ordinateur. Gratuit et privé, exige une bonne carte graphique. À lancer avec --api --cors-allow-origins=* (Version d’essai : pas encore testée avec un vrai programme d’images.)', 'Collega la finestra IA a Stable Diffusion WebUI, Forge o SD.Next su questo computer. Gratis e privato, serve una buona scheda grafica. Avviare con --api --cors-allow-origins=* (Versione di prova: non ancora provata con un vero programma di immagini.)', 'Povezuje AI prozor sa programom Stable Diffusion WebUI, Forge ili SD.Next na ovom računaru. Besplatno i privatno, treba dobru grafičku karticu. Pokreni ga sa --api --cors-allow-origins=* (Probna verzija: još nije provjerena sa pravim programom za slike.)'),
  network: [HOST],
  ai: [
    { id: 'text', name: T('Eigener Computer', 'Own computer', 'Mon ordinateur', 'Il mio computer', 'Vlastiti računar'), kind: 'text-to-image', params: PAR, run({ prompt, width, height, seed, params }, ctx) { const [w, h] = fit(width, height, +params.big); return paint('/sdapi/v1/txt2img', base(prompt, w, h, seed, params), ctx); } },
    { id: 'edit', name: T('Eigener Computer, übermalen', 'Own computer, repaint', 'Mon ordinateur, repeindre', 'Il mio computer, ridipingi', 'Vlastiti računar, preslikaj'), kind: 'edit-image', params: [{ id: 'free', name: T('Freiheit beim Übermalen', 'Freedom when repainting', 'Liberté de repeindre', 'Libertà nel ridipingere', 'Sloboda pri preslikavanju'), unit: '%', min: 10, max: 100, default: 60 }, ...PAR], async run({ prompt, image, width, height, seed, params }, ctx) { const [w, h] = fit(width, height, +params.big), b = new Uint8Array(await (await yugoart.toBlob(image)).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return paint('/sdapi/v1/img2img', { ...base(prompt, w, h, seed, params), init_images: ['data:image/png;base64,' + btoa(t)], denoising_strength: params.free / 100, resize_mode: 0 }, ctx); } }
  ]
});
})();
