'use strict';
/* Menü „KI“: Bild aus Text, Vektorzeichnung aus Bild, 3D-Körper aus Bild. Gerechnet wird bei fremden Gratis-Diensten.
   Jeder Benutzer trägt seinen eigenen Zugangsschlüssel ein. Im Programm und in den Dokumenten steht keiner. */
const KIU = { free: 'https://image.pollinations.ai', gen: 'https://gen.pollinations.ai', svg: 'https://baidu-unlimited-svg.hf.space', fine: 'https://microsoft-trellis-2.hf.space', fast: 'https://stabilityai-stable-fast-3d.hf.space', hf: 'https://huggingface.co' };
const KIST = { none: ['Ohne Vorgabe', ''], foto: ['Foto', 'photorealistic, natural light, high detail'], logo: ['Logo oder Zeichen', 'flat vector logo, few solid colors, clean simple shapes, centered, plain white background'], flat: ['Flache Illustration', 'flat vector illustration, simple shapes, solid colors, plain white background'], line: ['Strichzeichnung', 'black and white line art, clean ink outlines, plain white background'], aqua: ['Aquarell', 'watercolor painting on paper'], oil: ['Ölgemälde', 'oil painting, visible brush strokes'], comic: ['Comic', 'comic book style, bold outlines'], obj: ['Einzelner Gegenstand (für 3D)', 'one single object, whole object visible, three-quarter view, centered, soft even light, plain white background'] };
const KIFO = { q: ['Quadratisch', 1, 1], l: ['Querformat 4:3', 4, 3], p: ['Hochformat 3:4', 3, 4], w: ['Breitbild 16:9', 16, 9], h: ['Hochkant 9:16', 9, 16] };
const KIMO = { zimage: 'Z-Image Turbo', flux: 'FLUX Schnell' };
const KITAB = { bild: 'Bild', edit: 'Ändern', vec: 'Vektor', d3: '3D', key: 'Konto' };
const KI = { tab: 'bild', txt: '', st: 'none', fo: 'q', mo: 'zimage', det: '4096', q3: 'fast', next: '', src: null, img: null, job: null, out: {}, err: {}, keys: { poll: '', hf: '', cf: '', cfc: '' }, keep: false, chk: {} };
try { const k = JSON.parse(localStorage.getItem('freihand-ki') || 'null'); if (k) { KI.keys.poll = String(k.poll || ''); KI.keys.hf = String(k.hf || ''); KI.keys.cf = String(k.cf || ''); KI.keys.cfc = String(k.cfc || ''); KI.keep = true; } } catch { }
const kiShut = () => !!window.claude?.use, kiOpen = () => dlg.open && !!$('#ki');
function kiSave() { try { if (KI.keep && (KI.keys.poll || KI.keys.hf || KI.keys.cf || KI.keys.rc)) localStorage.setItem('freihand-ki', JSON.stringify(KI.keys)); else localStorage.removeItem('freihand-ki'); } catch { } }

/* ---------- Fehler in verständlichen Sätzen ---------- */
class KiErr extends Error { constructor(m, key) { super(m); this.key = key; } }
function kiSay(m, svc) {
  const s = String(m || ''), t = s.match(/try again in ([\d:]+)/i)?.[1], hf = !!KI.keys.hf;
  if (/moderat|flagged|content filter|safety|nsfw|policy/i.test(s)) return Object.assign(new KiErr('Der Dienst lehnt diesen Auftrag ab. Bitte die Beschreibung oder die markierte Stelle ändern.'), { flag: 1 });
  if (/quota|runs limit|too many .*zerogpu/i.test(s)) return hf ? Object.assign(new KiErr(`Deine kostenlose Rechenzeit bei Hugging Face reicht heute nicht mehr.${t ? ` Neuer Versuch möglich in ${t} (Stunden:Minuten:Sekunden).` : ' Bitte morgen wieder versuchen.'}`), { leer: 1 }) : new KiErr('Ohne eigenes Konto ist die Gratis-Menge schon verbraucht. Mit einem kostenlosen Konto bei Hugging Face bekommst du täglich eigene Rechenzeit.', 1);
  if (/no gpu|gpu.*(unavailable|not available)|queue.*full/i.test(s)) return new KiErr('Beim Dienst ist gerade kein Rechner frei. Bitte in ein paar Minuten noch einmal versuchen.');
  if (/uploaded image|could not be read/i.test(s)) return new KiErr('Der Dienst konnte die Vorlage nicht lesen. Bitte ein anderes Bild versuchen.');
  if (/^\W*\w*(Error|Exception)\W*$|task aborted/i.test(s)) return new KiErr(`Der Dienst ${svc} ist gerade gestört. Das liegt nicht an deinem Bild. Bitte später noch einmal versuchen.`);
  return new KiErr(`Der Dienst ${svc} meldet einen Fehler.${s && s !== 'null' ? ' Seine Meldung: „' + s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 160) + '“' : ' Bitte später noch einmal versuchen.'}`);
}
async function kiFetch(u, o, svc) {
  try { return await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', ...o }); } catch (e) { if (o?.signal?.aborted) throw e; throw new KiErr(navigator.onLine === false ? 'Es besteht keine Verbindung zum Internet.' : `Der Dienst ${svc} ist nicht erreichbar. Entweder ist er gerade ausgefallen, oder ein Werbeblocker oder eine Firewall sperrt ihn.`); }
}
const kiWait = (ms, sig) => new Promise((r, j) => { const t = setTimeout(r, ms); sig.addEventListener('abort', () => { clearTimeout(t); j(new DOMException('', 'AbortError')); }, { once: true }); });

/* ---------- Bild aus Text (Pollinations) ---------- */
async function kiPolText(o, job, mit) {
  const [, a, b] = KIFO[o.fo], key = mit ? KI.keys.poll : '', max = key ? 1024 : 768, k = max / Math.max(a, b), st = KIST[o.st][1], p = o.txt.trim().slice(0, 1200) + (st ? ', ' + st : ''), q = new URLSearchParams({ width: Math.round(a * k / 16) * 16, height: Math.round(b * k / 16) * 16, seed: 1 + Math.floor(Math.random() * 2e9) }); if (key) q.set('model', o.mo); else q.set('private', 'true');
  const u = (key ? KIU.gen + '/image/' : KIU.free + '/prompt/') + encodeURIComponent(p).replace(/%2F/gi, '%20') + '?' + q;
  for (let n = 0; ; n++) {
    job.say('Das Bild entsteht …'); const r = await kiFetch(u, { signal: job.sig, headers: key ? { Authorization: 'Bearer ' + key } : {} }, 'Pollinations');
    if (r.ok) { const f = await r.blob(); if (!/^image\//.test(f.type)) throw kiSay('', 'Pollinations'); const im = await kiBlobCvs(f); return { c: im, url: await readAs(f, 'DataURL') }; }
    let e = {}; try { e = (await r.json()).error || {}; } catch { } const code = String(e.code || ''), m = String(e.message || e || '');
    if (/FREE_LIMIT/.test(code) || !key && r.status === 429) { if (n >= 6) throw new KiErr('Ohne Konto gibt es nur alle 45 Sekunden ein Bild je Internetanschluss, und gerade ist jemand schneller. Bitte später noch einmal versuchen oder unter „Konto“ einen eigenen Schlüssel eintragen.', 1); const w = clamp(+r.headers.get('retry-after') || 45, 1, 120) + 1; for (let s = w; s > 0; s--) { job.say(`Der Dienst erlaubt ohne Konto alle 45 Sekunden ein Bild. Weiter geht es in ${s} Sekunden …`); await kiWait(1000, job.sig); } continue; }
    if (r.status === 401) throw new KiErr('Pollinations kennt diesen Schlüssel nicht. Bitte unter „Konto“ prüfen.', 1);
    if (r.status === 402) throw Object.assign(new KiErr('Auf deinem Pollinations-Konto ist kein Guthaben mehr.', 1), { leer: 1 });
    if ((r.status === 429 || r.status === 503) && n < 6) { const w = clamp(+r.headers.get('retry-after') || +m.match(/after (\d+)\s*s/i)?.[1] || 15, 1, 90) + 1; job.say('Der Dienst ist gerade ausgelastet, gleich geht es weiter …'); await kiWait(w * 1000, job.sig); continue; }
    if (r.status === 503 || r.status === 429) throw new KiErr('Der Bilddienst ist gerade überlastet. Bitte in ein paar Minuten noch einmal versuchen.'); if (/content_blocked|safety|moderation/i.test(code + m)) throw Object.assign(new KiErr('Der Dienst lehnt diese Beschreibung ab. Bitte anders formulieren.'), { flag: 1 }); if (r.status >= 500 && n < 1) { await kiWait(4000, job.sig); continue; } throw kiSay(m || r.status, 'Pollinations');
  }
}
async function kiBlobCvs(f) { const u = URL.createObjectURL(f); try { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 2048 / Math.max(im.naturalWidth, im.naturalHeight)), c = cvs(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k), true); c.g.imageSmoothingQuality = 'high'; c.g.drawImage(im, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); } }
const kiBlob = (c, t, q) => new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new KiErr('Das Bild lässt sich nicht umwandeln')), t, q));

/* ---------- Hugging Face: Warteschlange eines „Space“ ---------- */
function kiPatch(o, L) { for (const [act, path, val] of L) { if (!path.length) { o = act === 'append' ? o + val : val; continue; } let q = o; for (const k of path.slice(0, -1)) q = q[k]; const k = path[path.length - 1]; if (act === 'append') q[k] += val; else if (act === 'add' && Array.isArray(q)) q.splice(k, 0, val); else if (act === 'delete') Array.isArray(q) ? q.splice(k, 1) : delete q[k]; else q[k] = val; } return o; }
async function kiSpace(base, svc, job) {
  const H = KI.keys.hf ? { Authorization: 'Bearer ' + KI.keys.hf } : {}, bad = r => r.status === 401 || r.status === 403 ? new KiErr('Hugging Face nimmt diesen Schlüssel nicht an. Bitte unter „Konto“ prüfen.', 1) : r.status === 429 ? new KiErr('Der Dienst bekommt gerade zu viele Anfragen. Bitte in ein paar Minuten noch einmal versuchen.') : new KiErr(`Der Dienst ${svc} läuft gerade nicht (Meldung ${r.status}). Oft wird er neu gestartet, dann hilft ein neuer Versuch in ein paar Minuten.`);
  const get = async (u, o = {}) => { const r = await kiFetch(u, { signal: job.sig, ...o, headers: { ...H, ...o.headers } }, svc); if (!r.ok) throw bad(r); return r; };
  let cfg; try { cfg = await (await get(base + '/config')).json(); } catch (e) { if (e instanceof KiErr || job.sig.aborted) throw e; throw kiSay('', svc); } const P1 = base + (cfg.api_prefix || ''), sh = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-3);
  return {
    get, base,
    async up(blob, name) { const f = new FormData(); f.append('files', blob, name); const p = (await (await get(P1 + '/upload', { method: 'POST', body: f })).json())[0]; return { path: p, url: null, orig_name: name, size: blob.size, mime_type: blob.type, meta: { _type: 'gradio.FileData' } }; },
    /* Dateien nur vom selben Dienst holen, damit der Schlüssel nirgendwo anders hingeht */
    async file(d) { if (!d?.path) throw kiSay('', svc); return (await get(P1 + '/file=' + d.path.split('/').map(encodeURIComponent).join('/'))).blob(); },
    async run(api, data, on) {
      const fn = cfg.dependencies?.find(d => d.api_name === api) || null; if (!fn) throw new KiErr(`Der Dienst ${svc} wurde umgebaut und passt nicht mehr zu diesem Programm.`); const J = (u, b) => get(P1 + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
      const { event_id: id } = await (await J('/queue/join?', { data, fn_index: fn.id, session_hash: sh, event_data: null, trigger_id: null })).json(), stop = () => { fetch(P1 + '/cancel', { method: 'POST', keepalive: true, credentials: 'omit', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ session_hash: sh, fn_index: fn.id, event_id: id }) }).catch(() => { }); }; job.sig.addEventListener('abort', stop, { once: true });
      try {
        const r = await get(P1 + '/queue/data?session_hash=' + sh, { headers: { Accept: 'text/event-stream' } }), rd = r.body.getReader(), td = new TextDecoder(); let buf = '', cur = null;
        for (; ;) {
          const { done, value } = await rd.read(); if (done) throw new KiErr('Die Verbindung zum Dienst ist abgebrochen. Bitte noch einmal versuchen.'); buf += td.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:')) continue; let m; try { m = JSON.parse(l.slice(5)); } catch { continue; } if (m.event_id && m.event_id !== id) continue;
            if (m.msg === 'estimation') job.say(m.rank > 0 ? `In der Warteschlange, noch ${m.rank} vor dir${m.rank_eta > 1 ? `, etwa ${kiTime(m.rank_eta)}` : ''} …` : 'Gleich geht es los …');
            else if (m.msg === 'process_starts') job.say(on?.start || 'Der Dienst rechnet …'); else if (m.msg === 'progress') { const p = m.progress_data?.at(-1); if (p) job.say((on?.start || 'Der Dienst rechnet …') + (p.length ? ` Schritt ${Math.min(p.length, (p.index || 0) + 1)} von ${p.length}` : ''), p.length ? (p.index || 0) / p.length : undefined); }
            else if (m.msg === 'process_generating' && m.output?.data) { if (!cur) cur = m.output.data; else cur = cur.map((c, j) => Array.isArray(m.output.data[j]) ? kiPatch(c, m.output.data[j]) : c); on?.part?.(cur); }
            else if (m.msg === 'process_completed') { rd.cancel().catch(() => { }); if (m.success === false || m.output?.error || !m.output?.data) throw kiSay(m.output?.error || m.title || '', svc); return m.output.data; }
            else if (m.msg === 'unexpected_error') { rd.cancel().catch(() => { }); throw kiSay(m.message, svc); }
          }
        }
      } finally { job.sig.removeEventListener('abort', stop); }
    }
  };
}
const kiTime = s => s < 90 ? Math.max(1, Math.round(s)) + ' Sekunden' : Math.round(s / 60) + ' Minuten';

/* ---------- Vektorzeichnung aus Bild (Unlimited-SVG) ---------- */
/* Angefangenes SVG gültig abschließen: halbes Element weg, offene Gruppen zu */
function kiMend(s) {
  const a = s.search(/<svg[\s>]/i); if (a < 0) return null; s = s.slice(a); const e = s.search(/<\/svg\s*>/i); if (e >= 0) return { s: s.slice(0, e) + '</svg>', cut: false }; const g = s.lastIndexOf('>'); if (g < 0) return null; s = s.slice(0, g + 1);
  const st = []; let good = s.length; for (const m of s.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g)) { if (m[1]) { while (st.length && st.pop()[0] !== m[2]); } else if (!/\/\s*$/.test(m[3])) st.push([m[2], m.index]); } for (; st.length && /^(text|tspan|style|title|desc)$/.test(st[st.length - 1][0]);) good = st.pop()[1]; return { s: s.slice(0, good) + st.reverse().map(q => `</${q[0]}>`).join(''), cut: true };
}
async function kiVector(c, o, job) {
  job.say('Die Vorlage wird übertragen …'); const k = Math.min(1, 2048 / Math.max(c.width, c.height)), w = cvs(Math.round(c.width * k), Math.round(c.height * k), true); w.g.fillStyle = '#fff'; w.g.fillRect(0, 0, w.width, w.height); w.g.imageSmoothingQuality = 'high'; w.g.drawImage(c, 0, 0, w.width, w.height);
  const S1 = await kiSpace(KIU.svg, 'Unlimited-SVG', job), up = await (await S1.get(KIU.svg + '/upload', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: await kiBlob(w, 'image/jpeg', .95) })).json(); if (!up.path) throw kiSay('', 'Unlimited-SVG');
  let txt = '', n = 0, last = '', end = null, t0 = 0; const take = v => { if (typeof v !== 'string' || v === last) return; last = v; let j; try { j = JSON.parse(v); } catch { return; } if (j.error) throw kiSay(j.error, 'Unlimited-SVG'); if (j.done) end = j; if (j.add && j.tokens > n) { txt += j.add; n = j.tokens; if (performance.now() - t0 > 700) { t0 = performance.now(); job.say(`Die KI zeichnet, ${(txt.match(/<(path|rect|circle|ellipse|polygon|line|polyline|text)\b/g) || []).length} Formen bis jetzt …`); job.part?.(kiMend(txt)); } } };
  const d = await S1.run('generate', [up.path, 0, +o.det, '', null], { start: 'Die KI schaut sich die Vorlage an …', part: v => take(v[0]) }); take(d[0]); const m = kiMend(txt); if (!m) throw new KiErr('Der Dienst hat keine Zeichnung geliefert. Bitte eine einfachere Vorlage versuchen.'); try { importSvg(m.s); } catch { throw new KiErr('Die gelieferte Zeichnung war leer oder fehlerhaft. Bitte noch einmal versuchen.'); } return { svg: m.s, cut: m.cut || end && n >= end.limit };
}

/* ---------- 3D-Körper aus Bild (TRELLIS.2 oder Stable Fast 3D) ---------- */
const kiClear = c => { const d = c.g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 10) n++; return n > d.length / 4 * .02; };
/* Hintergrund hier im Browser wegnehmen, damit der Dienst nur den Gegenstand sieht */
async function kiCut(c) { const f = await findSubject({ asset: 'ki' + uid() }, { c }); if (!f) return null; const m = cvs(f.w, f.h, true), D = m.g.createImageData(f.w, f.h); f.v.forEach((v, i) => { D.data[i * 4 + 3] = clamp((v - .3) / .4, 0, 1) * 255; }); m.g.putImageData(D, 0, 0); const o = cvs(c.width, c.height, true); o.g.drawImage(c, 0, 0); o.g.globalCompositeOperation = 'destination-in'; o.g.imageSmoothingQuality = 'high'; o.g.drawImage(m, 0, 0, c.width, c.height); return kiClear(o) ? o : null; }
async function kiBody(c, o, job) {
  const k = Math.min(1, 1024 / Math.max(c.width, c.height)); let w = cvs(Math.round(c.width * k), Math.round(c.height * k), true); w.g.imageSmoothingQuality = 'high'; w.g.drawImage(c, 0, 0, w.width, w.height); const seed = Math.floor(Math.random() * 2e9); let f;
  if (o.q3 === 'fast') {
    if (!kiClear(w)) { job.say('Der Gegenstand wird freigestellt …'); w = await kiCut(w); if (!w) throw new KiErr('In der Vorlage ist kein einzelner Gegenstand zu erkennen. Am besten geht ein Bild mit einem Gegenstand vor ruhigem Hintergrund.'); } job.say('Die Vorlage wird übertragen …'); const S1 = await kiSpace(KIU.fast, 'Stable Fast 3D', job), u = await S1.up(await kiBlob(w, 'image/png'), 'vorlage.png');
    await S1.run('requires_bg_remove', [u, .85]); const d = await S1.run('run_button', ['Run', u, null, .85, 'None', -1, 1024], { start: 'Der 3D-Körper entsteht …' }); f = d[4]?.value || d[4]; job.say('Der 3D-Körper wird geholt …'); f = await S1.file(f);
  } else {
    if (!kiClear(w)) { job.say('Der Gegenstand wird freigestellt …'); w = await kiCut(w) || w; } job.say('Die Vorlage wird übertragen …'); const S1 = await kiSpace(KIU.fine, 'TRELLIS.2', job), u = await S1.up(await kiBlob(w, 'image/png'), 'vorlage.png'); await S1.run('start_session', []); const [p] = await S1.run('preprocess_image', [u], { start: 'Der Gegenstand wird freigestellt …' });
    const d = await S1.run('generate_glb', [p, seed, '1024', 7.5, .7, 12, 5, 7.5, .5, 12, 3, 1, 0, 12, 3, 100000, 1024], { start: 'Der 3D-Körper entsteht, das dauert etwa ein bis drei Minuten …' }); job.say('Der 3D-Körper wird geholt …'); f = await S1.file(d[0]?.value || d[0]);
  } const h = new Uint8Array(await f.slice(0, 4).arrayBuffer()); if (String.fromCharCode(...h) !== 'glTF') throw kiSay('', 'für 3D'); return { glb: f };
}

/* ---------- Auftrag ausführen, auch bei geschlossenem Fenster ---------- */
async function kiGo(tab) {
  if (KI.job) return; if (tab === 'bild' && !KI.txt.trim()) { KI.err.bild = new KiErr('Bitte zuerst beschreiben, was auf dem Bild zu sehen sein soll.'); return kiDraw(); } if (tab === 'edit') { if (!KI.ed) return; if (KI.em !== 'weg' && !KI.etxt.trim()) { KI.err.edit = new KiErr('Bitte zuerst beschreiben, was sich ändern soll.'); return kiDraw(); } KI.ed.res = KI.ed.view = null; } else if (tab === 'vec' && KI.vq === 'text') { if (!KI.vtxt.trim()) { KI.err.vec = new KiErr('Bitte zuerst beschreiben, was gezeichnet werden soll.'); return kiDraw(); } } else if (tab !== 'bild' && !KI.src) { KI.err[tab] = new KiErr('Bitte zuerst eine Vorlage wählen.'); return kiDraw(); }
  const ac = new AbortController(), job = { tab, ac, sig: ac.signal, t0: Date.now(), msg: 'Verbindung wird aufgebaut …', p: undefined, home: TAB, at: KI.src?.at, say(m, p) { this.msg = m; this.p = p; kiTick(); }, part: tab === 'vec' ? m => { if (m) { KI.live = m.s; const n = $('#ki_live'); if (n) n.src = kiSvgUrl(m.s); } } : null }; KI.job = job; KI.live = ''; delete KI.err[tab]; kiDraw(); const iv = setInterval(kiTick, 1000);
  try {
    if (tab !== 'edit' && plKi(tab)) await plKiGo(tab, job); else if (tab === 'bild') { const r = await kiImage(KI, job); KI.img = { ...r, txt: KI.txt.trim() }; } else if (tab === 'edit') await kiEditRun(job); else if (tab === 'vec' && rcOn()) KI.out.vec = { ...await rcRun(job), home: job.home }; else { const src = KI.src, r = await (tab === 'vec' ? kiVector : kiBody)(src.c, KI, job); KI.out[tab] = { ...r, src, home: job.home }; }
    if (!kiOpen()) toast('Die KI ist fertig. Das Ergebnis liegt im Menü „KI“.');
  } catch (e) { if (!ac.signal.aborted) { console.warn(e); KI.err[tab] = e instanceof KiErr ? e : new KiErr('Das hat nicht geklappt: ' + (e.message || e)); if (!kiOpen()) toast(KI.err[tab].message); } }
  finally { clearInterval(iv); KI.job = null; KI.live = ''; kiDraw(); }
}
const kiSvgUrl = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(/xmlns=/.test(s.slice(0, 400)) ? s : s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"'));
function kiTick() { const j = KI.job, n = $('#ki_say'); if (!j || !n) return; n.textContent = j.msg; const t = Math.round((Date.now() - j.t0) / 1000); $('#ki_t').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; const p = $('#ki_p'); if (j.p === undefined) p.removeAttribute('value'); else p.value = j.p; }

/* ---------- Vorlage ---------- */
async function kiFromSel() { const s = ordered().filter(i => !i.hide); if (!s.length) return false; const b = s.map(i => visBounds(i) || bounds(i)).filter(Boolean).reduce((r, q) => uni(r, q), null); if (!b || !(b.w > 0 && b.h > 0)) return false; const { c } = await rasterArea(b, 72 * 1536 / Math.max(b.w, b.h), { only: s.map(i => i.id) }), n = cvs(c.width, c.height, true); n.g.drawImage(c, 0, 0); KI.src = { c: n, url: kiThumb(n), n: 'Auswahl in der Zeichnung', at: b, home: TAB }; return true; }
const kiThumb = c => { const k = Math.min(1, 480 / Math.max(c.width, c.height)), n = cvs(Math.round(c.width * k), Math.round(c.height * k)); n.g.imageSmoothingQuality = 'high'; n.g.drawImage(c, 0, 0, n.width, n.height); return n.toDataURL(); };
const kiUseImg = () => { KI.src = { c: KI.img.c, url: KI.img.url, n: 'KI-Bild: ' + KI.img.txt.slice(0, 60) }; };
async function kiPick() { const f = await new Promise(r => { const n = document.createElement('input'); n.type = 'file'; n.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'; n.onchange = () => r(n.files[0]); n.oncancel = () => r(null); n.click(); }); if (!f) return; try { const c = await kiBlobCvs(f); KI.src = { c, url: kiThumb(c), n: f.name }; delete KI.err[KI.tab]; } catch { KI.err[KI.tab] = new KiErr('Diese Datei ist kein lesbares Bild.'); } kiDraw(); }

/* ---------- Ergebnis in die Zeichnung ---------- */
async function kiPut(tab) {
  if (tab === 'edit') return kiEdPut(); const nm = s => (s || 'KI').replace(/\s+/g, ' ').slice(0, 40); if (tab === 'bild') { const i = KI.img; dlgDone?.(null); await placeImage(i.url, null, undefined, 'KI'); const it = S()[0]; if (it) { it.name = 'KI ' + nm(i.txt); refresh(); } return toast('Das Bild liegt in der Zeichnung'); }
  const o = KI.out[tab]; dlgDone?.(null); if (tab === 'vec' && o.cost !== undefined) return rcPut(o); if (tab === 'vec') { const it = importSvg(o.svg), b = bounds(it), at = o.src.home === TAB && o.src.at; it.name = 'KI-Vektor'; if (at) { const k = Math.min(at.w / b.w, at.h / b.h); xf(it, mul(mT(at.x + at.w / 2 - (b.x + b.w / 2) * k, at.y + at.h / 2 - (b.y + b.h / 2) * k), mS(k, k)), k); addItem(it); ui.tool = 'pointer'; commit(); } else placeItem(it); return toast(at ? 'Die Vektorzeichnung liegt genau über der Vorlage' : 'Die Vektorzeichnung liegt in der Zeichnung'); }
  await importFiles([new File([o.glb], 'KI-Körper.glb')]);
}

/* ---------- Fenster ---------- */
function openKi(tab, next) {
  endText(); finishPen(); KD = null; if (tab) KI.tab = tab; KI.next = next || ''; if (next === 'vec' && ['none', 'foto', 'obj'].includes(KI.st)) KI.st = 'flat'; if (next === 'd3') KI.st = 'obj'; dlgDone?.(null); dlg.innerHTML = '<form method="dialog" id="ki"></form>'; dlgDone = () => { dlgDone = null; dlg.close(); };
  const F = $('#ki'); F.onsubmit = e => e.preventDefault(); F.oninput = e => { const k = e.target.dataset.v; if (k) KI[k] = e.target.value; if (['ewg', 'eng', 'vd', 'vm', 'bq', 'q3'].includes(k)) kiDraw(); }; F.onclick = e => { const b = e.target.closest('[data-k]'); if (b) Promise.resolve(kiDo(b.dataset.k)).catch(fail); };
  F.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'ki_txt') { e.preventDefault(); void kiGo('bild'); } }; kiDraw(); dlg.showModal(); if (tab === 'bild') $('#ki_txt')?.focus();
}
async function kiOpenSrc(tab) { KI.vq = 'bild'; try { await kiFromSel(); } catch (e) { console.warn(e); } openKi(tab); }
async function kiDo(k) {
  const [a, b] = k.split(':'); if (a === 'kd') return kdDo(b); KD = null; if (a === 'x') return dlgDone?.(null); if (a === 'daten') { dlgDone?.(null); return openUeber('daten'); } if (a === 'ed') return kiEdDo(b); if (a === 'uedit') { await kiPut('bild'); return kiOpenEd('um'); } if (a === 'tab') { if (KI.tab === 'key') kiRead(); KI.tab = b; if (b === 'edit' && !KI.job) await kiEdLoad(); return kiDraw(); } if (a === 'go') return kiGo(b); if (a === 'stop') return KI.job?.ac.abort(); if (a === 'put') return kiPut(b); if (a === 'file') return kiPick();
  if (a === 'sel') { if (!await kiFromSel()) { KI.err[KI.tab] = new KiErr('In der Zeichnung ist nichts ausgewählt. Bitte das Fenster schließen, ein Bild oder Objekt anklicken und wiederkommen.'); } else delete KI.err[KI.tab]; return kiDraw(); }
  if (a === 'txt') { KI.next = b; if (b === 'd3') KI.st = 'obj'; else if (['none', 'foto', 'obj'].includes(KI.st)) KI.st = 'flat'; KI.tab = 'bild'; kiDraw(); return $('#ki_txt')?.focus(); } if (a === 'use') { kiUseImg(); KI.tab = b; KI.vq = 'bild'; delete KI.err[b]; return kiDraw(); }
  if (a === 'vq') { KI.vq = b; delete KI.err.vec; kiDraw(); return b === 'text' ? $('#ki_vtxt')?.focus() : undefined; } if (a === 'cfcopy') { kiRead(); return kiCfCopy(); } if (a === 'chk') { kiRead(); return kiCheck(); } if (a === 'out') { KI.keys = { poll: '', hf: '', cf: '', cfc: '', rc: '' }; KI.rcg = null; try { localStorage.removeItem(KICF); } catch { } KI.keep = false; KI.chk = {}; kiSave(); kiDraw(); return toast('Die Schlüssel sind von diesem Gerät gelöscht'); }
}
function kiRead() { const g = i => ($('#' + i)?.value || '').trim().replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7e]/g, ''), p = g('ki_poll'), h = g('ki_hf'); if (p !== KI.keys.poll) KI.chk.poll = null; if (h !== KI.keys.hf) KI.chk.hf = null; const c = kiCfUrl(g('ki_cf')), cc = g('ki_cfc'); if (c !== KI.keys.cf || cc !== KI.keys.cfc) KI.chk.cf = null; for (const q of ['hf', 'cf', 'pol']) delete KILEER[q]; const rc = g('ki_rc'); if (rc !== KI.keys.rc) { KI.chk.rc = null; KI.rcg = null; } KI.keys = { poll: p, hf: h, cf: c, cfc: cc, rc }; KI.keep = !!$('#ki_keep')?.checked; kiSave(); }
/* Schlüssel beim jeweiligen Dienst prüfen */
async function kiCheck() {
  const one = async (k, u, svc, good) => { if (!KI.keys[k]) { KI.chk[k] = null; return; } KI.chk[k] = ['', 'Wird geprüft …']; kiDraw(); try { const r = await kiFetch(u, { headers: { Authorization: 'Bearer ' + KI.keys[k] } }, svc); KI.chk[k] = r.ok ? ['ok', good(await r.json().catch(() => ({})))] : r.status === 401 || r.status === 403 ? ['no', `${svc} kennt diesen Schlüssel nicht. Bitte noch einmal vollständig kopieren.`] : ['no', `${svc} antwortet gerade nicht richtig (Meldung ${r.status}).`]; } catch (e) { KI.chk[k] = ['no', e.message]; } };
  await Promise.all([one('hf', KIU.hf + '/api/whoami-v2', 'Hugging Face', j => `Verbunden${j.name ? ' als ' + j.name : ''}.`), one('poll', KIU.gen + '/account/key', 'Pollinations', () => 'Verbunden.'), kiCfCheck(), rcGuthaben()]); kiDraw(); if (!KI.keys.hf && !KI.keys.poll && !KI.keys.cf && !KI.keys.rc) toast('Es ist noch kein Schlüssel eingetragen');
}
function kiDraw() {
  const F = $('#ki'); if (!F || !dlg.open && F.innerHTML) return; plKiFix(); const act = document.activeElement?.id, t = KI.tab, J1 = KI.job, busy = J1?.tab === t, E1 = KI.err[t], shut = kiShut();
  const Se = (k, l, o) => `<label for="ki_${k}">${l}</label><select id="ki_${k}" data-v="${k}">${Object.entries(o).map(([q, n]) => `<option value="${q}"${String(KI[k]) === q ? ' selected' : ''}>${Array.isArray(n) ? n[0] : n}</option>`).join('')}</select>`, link = (u, n) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${n}</a>`, B = (k, n, c = '', d) => `<button type="button" data-k="${k}"${c ? ` class="${c}"` : ''}${d ? ' disabled' : ''}>${n}</button>`;
  const src = KI.src, well = `<div class="kiw${KI.out[t] || E1 ? ' sm' : ''}">${src ? `<img src="${src.url}" alt="Vorlage"><small>${esc(src.n)}</small>` : '<p>Noch keine Vorlage</p>'}</div><div class="bt">${B('sel', 'Auswahl nehmen')}${B('file', 'Bilddatei wählen …')}${B('txt:' + t, 'Aus Text erzeugen')}</div>`;
  const run = busy ? `<div class="kij" role="status"><p><span id="ki_say"></span> <output id="ki_t"></output></p><progress id="ki_p" max="1"></progress>${t === 'vec' ? `<img id="ki_live" alt=""${KI.live ? ` src="${kiSvgUrl(KI.live)}"` : ''}>` : ''}<p class="note">Du kannst das Fenster schließen und weiterzeichnen. Es meldet sich, wenn es fertig ist.</p></div>` : '', err = E1 ? `<p class="warn" role="alert">${esc(E1.message)}${E1.key ? ' ' + B('tab:key', 'Zum Konto') : ''}</p>` : '';
  const need = (t === 'vec' || t === 'd3') && !KI.keys.hf && !plKi(t) ? `<p class="kin">Dafür brauchst du ein kostenloses Konto bei Hugging Face. ${B('tab:key', 'Konto einrichten')}</p>` : '', other = J1 && !busy ? '<p class="note">Es läuft noch ein anderer Auftrag. Danach geht es hier weiter.</p>' : ''; let h = '', foot = '';
  if (t === 'bild') {
    h = `<label for="ki_txt">Was soll auf dem Bild sein?</label><textarea id="ki_txt" data-v="txt" rows="3" maxlength="1200" placeholder="Ein roter Fuchs sitzt im Schnee">${esc(KI.txt)}</textarea>${plAis('bild').length ? Se('bq', 'Dienst', { frei: 'Eingebaute Dienste', ...plAiSel('bild') }) : ''}<div class="ki2"><div>${Se('st', 'Stil', KIST)}</div><div>${Se('fo', 'Format', KIFO)}</div>${KI.keys.poll && !plKi('bild') ? `<div>${Se('mo', 'KI-Modell', KIMO)}</div>` : ''}</div>${run}${err}${KI.img && !busy ? `<div class="kiw big"><img src="${KI.img.url}" alt="${esc(KI.img.txt)}"><small>${KI.img.c.width} × ${KI.img.c.height} Pixel</small></div>${KI.img.by ? `<p class="note">${esc(KI.img.by)}</p>` : ''}<div class="bt">${B('use:vec', 'Vektorzeichnung daraus …', KI.next === 'vec' ? 'pri' : '')}${B('use:d3', '3D-Körper daraus …', KI.next === 'd3' ? 'pri' : '')}${B('uedit', 'Etwas daran ändern …')}</div>` : ''}${plKi('bild') ? plKiNote('bild') : `<p class="note">${KI.keys.poll ? 'Mit deinem Pollinations-Konto. Bilder kosten dort etwas Guthaben.' : 'Kostenlos ohne Konto: alle 45 Sekunden ein Bild, bis 768 Pixel, mit kleinem Schriftzug des Dienstes in der Ecke.'} Der Text geht an pollinations.ai${kiQkey('cf') || kiQkey('hf') ? ', und wenn es dort nicht weitergeht, an deine anderen Dienste' : ''}.</p>`}`;
    foot = (KI.img && !busy ? B('put:bild', 'In die Zeichnung', KI.next ? '' : 'pri') : '') + (busy ? B('stop', 'Anhalten') : B('go:bild', KI.img ? 'Neues Bild' : 'Bild erzeugen', KI.img ? '' : 'pri', J1 || shut));
  } else if (t === 'edit') { ({ h, foot } = kiEdHtml({ B, Se, run, err, busy, J1 }));
  } else if (t === 'vec') {
    ({ h, foot } = rcHtml({ B, Se, well, need, run, err, busy, J1, shut })); rcSee();
  } else if (t === 'd3') {
    const o = KI.out.d3; h = `${need}${well}${Se('q3', 'Dienst', { ...KI3, ...plAiSel('d3') })}${run}${err}${o && !busy ? `<p class="kin ok">Der 3D-Körper ist fertig (${(o.glb.size / 1048576).toLocaleString(spLoc(), { maximumFractionDigits: 1 })} MB).</p>` : ''}${plKi('d3') ? plKiNote('d3') : '<p class="note">Am besten geht ein einzelner Gegenstand, ganz im Bild, vor ruhigem Hintergrund. Die Rückseite erfindet die KI. Die Vorlage geht an den gewählten Dienst bei Hugging Face.</p>'}`;
    foot = (o && !busy ? B('put:d3', 'In die Zeichnung', 'pri') : '') + (busy ? B('stop', 'Anhalten') : B('go:d3', o ? 'Neu erzeugen' : '3D erzeugen', o ? '' : 'pri', J1 || shut || !src));
  } else {
    const st = k => { const c = KI.chk[k]; return c ? `<p class="${c[0] === 'no' ? 'warn' : 'note'}" role="status">${c[0] === 'ok' ? '✓ ' : ''}${esc(c[1])}</p>` : ''; };
    h = `<p>Ein Konto genügt. Mit zwei oder drei geht es automatisch weiter, wenn eine Gratis-Menge aufgebraucht ist. Jeder Benutzer nimmt seine eigenen Konten. Der Zugangsschlüssel ist wie ein Passwort: nicht weitergeben. Er steht nie in deinen Zeichnungen.</p>
<h3>Erste Quelle: Hugging Face, für Ändern, Vektor und 3D</h3><ol><li>${link('https://huggingface.co/join', 'Konto anlegen')} und die Bestätigung im E-Mail-Postfach anklicken.</li><li>${link('https://huggingface.co/settings/tokens/new?tokenType=read', 'Neuen Schlüssel anlegen')}, Art „Read“, Name zum Beispiel „${esc(ANG.name)}“, dann „Create token“.</li><li>Den Schlüssel kopieren (er beginnt mit hf_) und hier einfügen.</li></ol><label for="ki_hf">Schlüssel von Hugging Face</label><input type="password" id="ki_hf" autocomplete="off" spellcheck="false" placeholder="hf_…" value="${esc(KI.keys.hf)}">${st('hf')}<p class="note">Kostenlos sind dort 5 Minuten Rechenzeit am Tag, für Ändern, Vektor und 3D zusammen.</p>
${kiCfHtml(link, B, st)}
<h3>Dritte Quelle: Pollinations, Startguthaben</h3><p class="note">Am schnellsten eingerichtet: ${link('https://enter.pollinations.ai/keys', 'Konto und Schlüssel anlegen')} (beginnt mit sk_), ohne Kreditkarte. Zum ersten Schlüssel gibt es einmalig 0,25 Dollar Guthaben, das reicht rechnerisch für etwa 50 Änderungen mit FLUX.2 Klein. Danach kostet es Geld. Das Programm nimmt es zum Ändern zuletzt, für „Bild aus Text“ zuerst.</p><label for="ki_poll">Schlüssel von Pollinations</label><input type="password" id="ki_poll" autocomplete="off" spellcheck="false" placeholder="sk_…" value="${esc(KI.keys.poll)}">${st('poll')}
${rcKonto(link, st)}
<label class="ck"${KD?.m === 'im' ? ' style="display:none"' : ''}><input type="checkbox" id="ki_keep"${KI.keep ? ' checked' : ''}><span>Auf diesem Gerät merken (nur auf dem eigenen Computer)</span></label>
${kdHtml(B)}`;
    foot = (KI.keys.hf || KI.keys.poll || KI.keys.cf || KI.keys.rc ? B('out', 'Schlüssel löschen') : '') + B('chk', 'Speichern und prüfen', 'pri');
  }
  F.innerHTML = `<h2>KI</h2><div class="seg" role="tablist">${Object.entries(KITAB).map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === t}" data-k="tab:${k}"${k === t ? ' class="on"' : ''}>${n}</button>`).join('')}</div><div class="kib">${shut && !(t === 'edit' && kiEdHere()) ? '<p class="kin">In dieser Ansicht auf claude.ai sind fremde Dienste gesperrt. Die KI läuft in der Datei ' + esc(ANG.name) + '.html: herunterladen und mit Doppelklick öffnen.</p>' : ''}${h}${other}<p class="note"><button type="button" class="lnk" data-k="daten">Datenschutz: Was geht an welchen Dienst?</button></p></div><menu>${B('x', 'Schließen')}${foot}</menu>`; if (t === 'edit') kiEdMount(); if (busy) kiTick(); if (act && F.querySelector('#' + CSS.escape(act))) { const n = $('#' + act); n.focus(); if (n.tagName === 'TEXTAREA') n.setSelectionRange(n.value.length, n.value.length); }
}
const KI3 = { fast: 'Schnell und einfach (Stable Fast 3D)', fine: 'Fein, braucht fast die ganze Tagesmenge (TRELLIS.2)' };
const KIMENU = [['Bild aus Text …', '', () => openKi('bild')], '-', ['Im Bild ändern oder entfernen …', '', () => void kiOpenEd()], ['Gegenstand entfernen …', '', () => void kiOpenEd('weg')], '-', ['Vektorzeichnung aus Bild …', '', () => void kiOpenSrc('vec')], ['Vektorzeichnung aus Text …', '', () => openKi('bild', 'vec')], ['Vektorzeichnung mit Recraft (kostet) …', '', () => { KI.vq = 'text'; openKi('vec'); }], '-', ['Fertiges 3D-Modell suchen …', '', () => void moOpen().catch(d3Fail)], ['3D-Objekt mit KI bemalen …', '', () => D3MENU.find(m => m[0] === '3D-Objekt mit KI bemalen …')[2]()], ['3D-Körper aus Bild …', '', () => void kiOpenSrc('d3')], ['3D-Körper aus Text …', '', () => openKi('bild', 'd3')], '-', ['Konto und Zugangsschlüssel …', '', () => openKi('key')]];
