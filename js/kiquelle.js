'use strict';
/* Weitere Gratis-Quellen neben Hugging Face: Cloudflare (eigenes kleines Skript des Benutzers) und Pollinations.
   Ist bei einer Quelle die Menge verbraucht, geht es bei der nächsten weiter. Auf allen läuft auch FLUX.2 Klein. */
const KIQN = { hf: 'Hugging Face', cf: 'Cloudflare', pol: 'Pollinations' }, KIFM = 'black-forest-labs/flux.2-klein-4b';
Object.assign(KIEN, { cf: 'FLUX.2 Klein bei Cloudflare', pol: 'FLUX.2 Klein bei Pollinations' });
const kiQof = k => String(k).startsWith('pl:') ? 'pl' : k === 'cf' || k === 'pol' ? k : 'hf', kiQkey = q => q === 'pl' ? true : q === 'hf' ? !!KI.keys.hf : q === 'pol' ? !!KI.keys.poll : !!(KI.keys.cf && KI.keys.cfc), kiAny = () => ['hf', 'cf', 'pol'].some(kiQkey);
/* Auswahl der Dienste: nur Quellen mit eingetragenem Schlüssel */
const kiEqs = () => Object.fromEntries(Object.entries({ ...KIEQ, cf: KIEN.cf, pol: KIEN.pol }).filter(([k]) => kiQkey(kiQof(k)) || !kiAny() && kiQof(k) === 'hf').concat(Object.entries(plAiSel('edit'))));
const kiEwgs = () => ({ ...(umgHas() ? { hier: KIEW.hier } : {}), ...kiEqs() });
/* gemerkt bis zum Neuladen: wo die Menge verbraucht ist und ab wann es wieder geht */
const KILEER = {};
function kiLeer(q, m) {
  const t = String(m || '').match(/in (\d+):(\d+):(\d+)/), now = Date.now(); let bis = now + 36e5; if (q === 'hf' && t) bis = now + ((+t[1] * 60 + +t[2]) * 60 + +t[3]) * 1000; if (q === 'cf') { const d = new Date(now); bis = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); } KILEER[q] = bis;
}
const kiIsLeer = q => (KILEER[q] || 0) > Date.now();
const kiMsg = { hf: 'Die Tagesmenge bei Hugging Face ist aufgebraucht', cf: 'Die Tagesmenge bei Cloudflare ist aufgebraucht', pol: 'Das Guthaben bei Pollinations ist aufgebraucht' };
/* Reihenfolge: gewählter Dienst, dann Hugging Face, Cloudflare (jeden Tag neu) und zuletzt Pollinations (Startguthaben) */
function kiChain(eng) { const L = [eng, 'flux', 'flux3', 'fire', 'cf', 'pol'].filter((k, i, a) => a.indexOf(k) === i && (kiQkey(kiQof(k)) || !kiAny() && kiQof(k) === 'hf')), v = L.filter(k => !kiIsLeer(kiQof(k))); return v.length ? v : L; }

/* ---------- Bild bei Cloudflare oder Pollinations rechnen; s = Vorlage oder null ---------- */
const kiErrQ = (m, o) => Object.assign(new KiErr(m, o.key), o);
async function kiJpg(s, max) { let q = .93, b; do { b = await kiBlob(s, 'image/jpeg', q); q -= .09; } while (b.size > max && q > .4); return b; }
async function kiCfBild(s, p, w, h, seed, job) {
  const f = new FormData(); f.append('prompt', p); f.append('width', w); f.append('height', h); f.append('seed', seed);
  /* der Dienst nimmt nur Vorlagen unter 512 Pixeln an */
  if (s) { const k = Math.min(1, 508 / Math.max(s.width, s.height)), c = cvs(Math.max(1, Math.round(s.width * k)), Math.max(1, Math.round(s.height * k)), true); c.g.imageSmoothingQuality = 'high'; c.g.fillStyle = '#fff'; c.g.fillRect(0, 0, c.width, c.height); c.g.drawImage(s, 0, 0, c.width, c.height); f.append('input_image_0', await kiBlob(c, 'image/png'), 'vorlage.png'); }
  job.say('Cloudflare arbeitet am Bild …'); const r = await kiFetch(KI.keys.cf, { method: 'POST', body: f, signal: job.sig, headers: { Authorization: 'Bearer ' + KI.keys.cfc } }, 'Cloudflare'); let j = {}; try { j = await r.json(); } catch { } const m = String(j.error || '');
  if (r.ok && j.image) return kiBlobCvs(await (await fetch('data:image/jpeg;base64,' + j.image)).blob());
  if (r.status === 401) throw kiErrQ('Cloudflare: Der Code passt nicht zum Skript. Bitte unter „Konto“ prüfen.', { key: 1 }); if (/^binding$/.test(m)) throw kiErrQ('Cloudflare: Im Skript fehlt die Verbindung „AI“. Bitte Schritt 4 unter „Konto“ nachholen.', { key: 1 });
  if (/neuron|daily free|3036|4006/i.test(m)) throw kiErrQ(kiMsg.cf + '.', { leer: 1 }); if (r.status === 404 && !m) throw kiErrQ('Unter der Adresse bei Cloudflare antwortet kein Skript. Bitte unter „Konto“ prüfen.', { key: 1 }); throw kiSay(m || '', 'Cloudflare');
}
async function kiPolBild(s, p, w, h, seed, job) {
  /* unter 1 MB im Auftrag selbst, dann legt Pollinations die Vorlage nicht als Datei ab */
  const b = await kiJpg(s, 7e5), body = JSON.stringify({ model: KIFM, prompt: p, image: [{ image_url: await readAs(b, 'DataURL') }], size: `${w}x${h}`, seed, response_format: 'b64_json' });
  for (let n = 0; ; n++) {
    job.say('Pollinations arbeitet am Bild …'); const r = await kiFetch(KIU.gen + '/v1/images/edits', { method: 'POST', body, signal: job.sig, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KI.keys.poll } }, 'Pollinations'); let j = {}; try { j = await r.json(); } catch { }
    const x = j.data?.[0]?.b64_json; if (r.ok && x) return kiBlobCvs(await (await fetch('data:image/png;base64,' + x)).blob()); const e = j.error || {}, m = String(e.message || e || ''), c = String(e.code || '');
    if (r.status === 402) throw kiErrQ(kiMsg.pol + '.', { leer: 1 }); if (r.status === 401 || r.status === 403) throw kiErrQ('Pollinations nimmt diesen Schlüssel nicht an. Bitte unter „Konto“ prüfen.', { key: 1 }); if (r.status === 422 || /policy|content_blocked/i.test(c + m)) throw kiSay('policy', 'Pollinations');
    if ((r.status === 429 || r.status === 503) && n < 2) { const t = clamp(+r.headers.get('retry-after') || 12, 1, 60); job.say('Pollinations ist gerade ausgelastet, gleich geht es weiter …'); await kiWait(t * 1000, job.sig); continue; } throw kiSay(m || r.status, 'Pollinations');
  }
}
/* einen Dienst bei Hugging Face rechnen lassen; ohne Vorlage entsteht ein neues Bild */
async function kiHfBild(k, s, p, w, h, seed, job) {
  const nm = KIEN[k], on = { start: 'Die KI arbeitet am Bild …' }, S1 = await kiSpace(KIU[k], nm, job); let d, f;
  if (k === 'fire') { d = (await S1.run('edit_image', [JSON.stringify([s.toDataURL('image/png')]), p, seed, false, 1, 4], on))[0]; if (d?.status === 'blocked') throw kiSay('flagged', nm); if (!/^data:image\//.test(d?.image || '')) throw kiSay('', nm); return kiBlobCvs(await (await fetch(d.image)).blob()); }
  const gal = s ? [{ image: await S1.up(await kiBlob(s, 'image/png'), 'ausschnitt.png'), caption: null }] : []; d = k === 'flux3' ? await S1.run('generate', [p, gal, 'Distilled (16 steps)', seed, false, w, h, 16, 1, true], on) : await S1.run('infer', [p, gal, 'Distilled (4 steps)', seed, false, w, h, 4, 1, false], on);
  f = d[0]?.value ?? d[0]; if (Array.isArray(f)) f = f[0]; job.say('Das Ergebnis wird geholt …'); return kiBlobCvs(await S1.file(f?.image || f));
}
const kiOne = (k, s, p, w, h, seed, job) => k === 'cf' ? kiCfBild(s, p, w, h, seed, job) : k === 'pol' ? kiPolBild(s, p, w, h, seed, job) : kiHfBild(k, s, p, w, h, seed, job);
/* Der Reihe nach fragen. Verbraucht, gestört oder falscher Schlüssel: weiter zum nächsten. Nur bei einer Ablehnung des Inhalts ist Schluss. */
async function kiAsk(L, s, p, w, h, job, still) {
  const seed = Math.floor(Math.random() * 2e9), why = [], out = new Set(); let last = null, key = 0;
  if (L.length && !still) for (const q of ['hf', 'cf', 'pol']) if (kiQkey(q) && kiIsLeer(q) && !L.some(k => kiQof(k) === q)) { why.push(kiMsg[q] + '.'); out.add(q); }
  for (const k of L) {
    const q = kiQof(k); if (out.has(q)) continue; try {
      job.say(last ? `${last}, jetzt übernimmt ${KIEN[k]} …` : 'Das Bild wird übertragen …'); const c = await kiOne(k, s, p, w, h, seed, job); delete KILEER[q]; return { c, k, by: why.length ? `${why.join(' ')} Dieses Ergebnis kommt von ${KIEN[k]}.` : '' };
    } catch (e) { if (job.sig.aborted || e.flag) throw e; console.warn(KIEN[k], e); if (e.leer) { kiLeer(q, e.message); out.add(q); last = kiMsg[q]; why.push(kiMsg[q] + (KILEER[q] && q === 'hf' && /\d:\d\d/.test(e.message) ? ' (wieder frei um ' + new Date(KILEER[q]).toLocaleTimeString(spLoc(), { hour: '2-digit', minute: '2-digit' }) + ' Uhr)' : '') + '.'); } else if (e.key) { out.add(q); key = 1; last = KIQN[q] + ' nimmt den Schlüssel nicht an'; why.push(e.message); } else { last = KIEN[k] + ' ist gestört'; why.push(e instanceof KiErr && q !== 'hf' ? e.message : last + '.'); } }
  }
  const frei = kiAny() ? ['cf', 'pol', 'hf'].filter(q => !kiQkey(q)) : []; throw new KiErr(why.join(' ') + (frei.length ? ` Mit einem kostenlosen Konto bei ${KIQN[frei[0]]} geht es dann automatisch weiter.` : kiAny() || !key ? ' Bitte später noch einmal versuchen.' : '') + (KI.tab === 'edit' && KI.em === 'weg' && kiOpen() && umgHas() ? ' Entfernen geht außerhalb der USA auch „Ohne KI“.' : ''), key || frei.length ? 1 : 0);
}
async function kiEdAsk(s, p, eng, job, E) { E.by = ''; if (String(eng).startsWith('pl:')) return plAiEdit(eng, s, p, s.width, s.height, 1 + Math.floor(Math.random() * 1e6), job); const r = await kiAsk(kiChain(eng), s, p, s.width, s.height, job); E.by = r.by; return r.c; }

/* ---------- Bild aus Text: Pollinations, sonst Cloudflare, der Gratis-Weg ohne Konto und Hugging Face ---------- */
async function kiImage(o, job) {
  const [, a, b] = KIFO[o.fo], k = 1024 / Math.max(a, b), w = Math.round(a * k / 16) * 16, h = Math.round(b * k / 16) * 16, st = KIST[o.st][1], p = o.txt.trim().slice(0, 1200) + (st ? ', ' + st : ''), W = [KI.keys.poll && !kiIsLeer('pol') && 'poll', kiQkey('cf') && !kiIsLeer('cf') && 'cf', 'frei', kiQkey('hf') && !kiIsLeer('hf') && 'hf'].filter(Boolean), why = []; let er;
  if (kiIsLeer('pol') && KI.keys.poll) why.push(kiMsg.pol + '.'); if (kiIsLeer('cf') && kiQkey('cf')) why.push(kiMsg.cf + '.');
  for (const q of W) try {
    if (q === 'poll' || q === 'frei') { const r = await kiPolText(o, job, q === 'poll'); return { ...r, by: why.join(' ') + (why.length && q === 'frei' ? ' Dieses Bild kommt vom Gratis-Dienst ohne Konto, darum ist es kleiner.' : '') }; }
    const r = await kiAsk(q === 'cf' ? ['cf'] : ['flux', 'flux3'], null, p, w, h, job, true); return { c: r.c, url: r.c.toDataURL('image/png'), by: [...why, r.by || `Dieses Bild kommt von ${KIEN[r.k]}.`].join(' ') };
  } catch (e) { if (job.sig.aborted || e.flag || !(e instanceof KiErr)) throw e; console.warn(q, e); if (e.leer) kiLeer('pol'); why.push(e.leer ? kiMsg.pol + '.' : q === 'cf' && kiIsLeer('cf') ? kiMsg.cf + '.' : q === 'poll' ? e.message : (q === 'cf' ? 'Cloudflare' : 'Der Gratis-Dienst') + ' antwortet gerade nicht.'); er ||= e; }
  throw W.length > 1 ? new KiErr(why.join(' ') + ' Bitte später noch einmal versuchen.', er?.key) : er;
}

/* ---------- Cloudflare einrichten ---------- */
const KICF = 'freihand-ki-cf';
function kiCfCode() { if (KI.keys.cfc) return KI.keys.cfc; let c = ''; try { c = localStorage.getItem(KICF) || ''; } catch { } if (!/^[a-z0-9]{24}$/.test(c)) { c = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); try { localStorage.setItem(KICF, c); } catch { } } return KI.keys.cfc = c; }
const kiCfScript = code => `// ${ANG.name}: rechnet Bilder mit FLUX.2 Klein in deinem eigenen Cloudflare-Konto.
// Der Code schützt deine Tagesmenge. Bitte nicht weitergeben.
const CODE = '${code}';
export default {
  async fetch(req, env) {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400' };
    const say = (o, status = 200) => Response.json(o, { status, headers: h });
    if (req.method === 'OPTIONS') return new Response(null, { headers: h });
    if (req.headers.get('authorization') !== 'Bearer ' + CODE) return say({ error: 'code' }, 401);
    if (!env.AI) return say({ error: 'binding' }, 500);
    if (req.method !== 'POST') return say({ ok: true });
    try {
      const form = new Response(await req.formData());
      const out = await env.AI.run('@cf/black-forest-labs/flux-2-klein-4b', { multipart: { body: form.body, contentType: form.headers.get('content-type') } });
      return say({ image: out.image });
    } catch (e) {
      return say({ error: String(e && e.message || e) }, 502);
    }
  }
};
`;
const kiCfUrl = v => { v = String(v || '').trim(); if (!v) return ''; if (!/^https?:\/\//i.test(v)) v = 'https://' + v; try { const u = new URL(v); return u.protocol === 'https:' || /^(127\.0\.0\.1|localhost)$/.test(u.hostname) ? u.origin + '/' : ''; } catch { return ''; } };
async function kiCfCheck() {
  if (!KI.keys.cf) { KI.chk.cf = null; return; } KI.chk.cf = ['', 'Wird geprüft …']; kiDraw(); try { const r = await kiFetch(KI.keys.cf, { headers: { Authorization: 'Bearer ' + KI.keys.cfc } }, 'Cloudflare'), j = await r.json().catch(() => ({})); KI.chk.cf = r.ok && j.ok ? ['ok', 'Verbunden.'] : r.status === 401 ? ['no', 'Der Code im Skript ist ein anderer. Bitte das Skript noch einmal kopieren, einfügen und auf „Deploy“ klicken.'] : j.error === 'binding' ? ['no', 'Das Skript läuft, aber die Verbindung „AI“ fehlt noch (Schritt 4).'] : ['no', 'Unter dieser Adresse antwortet nicht das Skript aus diesem Programm. Bitte die Schritte 2 und 3 prüfen.']; } catch { KI.chk.cf = ['no', 'Unter dieser Adresse antwortet nicht das Skript aus diesem Programm. Bitte die Adresse und Schritt 3 prüfen.']; }
}
async function kiCfCopy() { const t = kiCfScript(kiCfCode()); kiSave(); try { await navigator.clipboard.writeText(t); toast('Das Skript ist kopiert'); } catch { const n = $('#ki_scr'); if (n) { n.hidden = false; n.value = t; n.select(); toast('Bitte mit Strg und C kopieren'); } } }
const kiCfHtml = (link, B, st) => `<h3>Zweite Quelle: Cloudflare, jeden Tag neu</h3><p class="note">Kostenlos und ohne Kreditkarte, rechnerisch etwa 80 Bilder am Tag, auch mit FLUX.2 Klein. Das Einrichten dauert ein paar Minuten und ist nur einmal nötig. Vorlagen gehen dort nur mit etwa 500 Pixeln hinein, feine Einzelheiten werden darum weicher.</p><details${KI.keys.cf && KI.chk.cf?.[0] !== 'no' ? '' : ' open'}><summary>So geht es</summary><ol><li>${link('https://dash.cloudflare.com/sign-up/workers-and-pages', 'Konto anlegen')} und die E-Mail bestätigen.</li><li>${link('https://dash.cloudflare.com/?to=/:account/workers-and-pages', '„Workers &amp; Pages“ öffnen')}, „Create application“, dann die Vorlage „Hello World“ wählen und „Deploy“ klicken.</li><li>Dort „Edit code“ öffnen, alles löschen, das Skript einfügen und „Deploy“ klicken. <div class="bt">${B('cfcopy', 'Skript kopieren')}</div><textarea id="ki_scr" rows="4" hidden readonly aria-label="Skript"></textarea></li><li>Zurück beim Worker unter „Settings“ und „Bindings“ auf „Add“ klicken, „Workers AI“ wählen, als Namen <b>AI</b> eintragen und speichern.</li><li>Die Adresse des Workers kopieren (sie endet auf workers.dev) und hier einfügen.</li></ol></details><label for="ki_cf">Adresse bei Cloudflare</label><input type="text" id="ki_cf" autocomplete="off" spellcheck="false" placeholder="https://….workers.dev" value="${esc(KI.keys.cf)}"><label for="ki_cfc">Code im Skript (kommt von selbst)</label><input type="password" id="ki_cfc" autocomplete="off" spellcheck="false" value="${esc(kiCfCode())}">${st('cf')}`;
