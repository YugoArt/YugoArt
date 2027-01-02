'use strict';
/* Pollinations: Modelle selbst wählen (Bild, Ändern), Text vorlesen lassen, Geräusche, Musik und kurze Videos.
   Liste und Preise kommen frisch vom Dienst, darum steht hier keine feste Preisliste. Große Aufträge laufen dort als Auftrag mit Nummer, das Programm fragt alle paar Sekunden nach.
   Guthaben zählt der Dienst in „Pollen“, 1 Pollen = 1 Dollar */
KIU.med = 'https://media.pollinations.ai';
const POM = { L: null, lauf: null, err: '' }, KMART = { sag: 'Vorlesen', ger: 'Geräusch', mus: 'Musik' };
Object.assign(KI, { pm: 'tongyi-mai/z-image-turbo', pem: KIFM, ta: 'sag', ttxt_sag: '', ttxt_ger: '', ttxt_mus: '', ttxt_film: '', k_sag: 'microsoft/mai-voice-2.1-flash', k_ger: '', k_mus: '', k_film: '', k_stimme: '', k_res: '', ts_ger: 5, ts_mus: 30, ts_film: 5, fa: '16:9', mnur: true, fton: true, fbild: false });
const KMBSP = { sag: 'Willkommen in unserem Museum!', ger: 'Schritte auf Kies, dann eine knarrende Tür', mus: 'Ruhige Gitarre mit leisem Meeresrauschen', film: 'Ein Papierboot fährt langsam einen Bach hinunter' };

/* ---------- Liste der Modelle ---------- */
async function pmLade(neu) {
  if (POM.L && !neu || POM.lauf || kiShut()) return; if (POM.err && !neu) return; POM.err = '';
  POM.lauf = (async () => { try { const r = await kiFetch(KIU.gen + '/v1/models', {}, 'Pollinations'), j = r.ok ? await r.json() : null; if (!Array.isArray(j?.data)) throw kiSay(r.ok ? '' : r.status, 'Pollinations'); POM.L = j.data.filter(m => m && typeof m.id === 'string' && /^[\w./:-]{1,120}$/.test(m.id) && !m.community && Array.isArray(m.input_modalities) && Array.isArray(m.output_modalities)).map(m => ({ ...m, title: String(m.title || m.id).slice(0, 60), pricing: m.pricing || {} })); } catch (e) { console.warn(e); POM.err = e instanceof KiErr ? e.message : 'Die Liste der Modelle lässt sich gerade nicht lesen.'; } finally { POM.lauf = null; kiDraw(); } })(); return POM.lauf;
}
const pmIn = (m, a) => m.input_modalities.includes(a), pmOut = (m, a) => m.output_modalities.includes(a), pmFrei = m => m.paid_only !== true;
const PMART = {
  pm: m => m.category === 'image' && pmIn(m, 'text') && pmOut(m, 'image') && !m.output_formats && !/svg|hotshot/i.test(m.id) && m.supported_endpoints?.includes('/image/{prompt}'),
  pem: m => m.category === 'image' && pmIn(m, 'image') && pmOut(m, 'image') && !m.output_formats?.svg && m.supported_endpoints?.includes('/v1/images/edits'),
  sag: m => m.category === 'audio' && pmIn(m, 'text') && pmOut(m, 'audio') && Array.isArray(m.voices) && m.voices.length > 0 && !/dialogue|voice-design/.test(m.id),
  ger: m => m.category === 'audio' && pmIn(m, 'text') && !pmIn(m, 'video') && pmOut(m, 'audio') && /sound/.test(m.id),
  mus: m => m.category === 'audio' && pmIn(m, 'text') && pmOut(m, 'audio') && /music|lyria|stable-audio/.test(m.id),
  film: m => m.category === 'video' && pmIn(m, 'text') && pmOut(m, 'video') && m.default_duration > 0 && ((m.video_capabilities || []).includes('start_frame') || !(m.video_capabilities || []).some(c => /^reference/.test(c)))
};
/* Preis in Dollar, null: erst hinterher bekannt. o: { n Zeichen, sek, res, ton, bild } */
function pmPreis(m, o = {}) {
  const V = m.pricing_variants?.find(v => v.name === o.res), q = { ...m.pricing, ...(V?.pricing || {}) }, z = k => +q[k] || 0; if (m.pricing_adjustments?.length) return null;
  if (m.category === 'video') return z('completionVideoSeconds') ? z('completionVideoSeconds') * o.sek + (o.ton ? z('completionAudioSeconds') * o.sek : 0) + (o.bild ? z('promptImageTokens') : 0) : null;
  if (m.flat_rate) return z('completionImageTokens') + z('completionAudioTokens') + (o.bild ? z('promptImageTokens') : 0) || null; if (z('completionAudioSeconds') && o.sek) return z('completionAudioSeconds') * o.sek;
  if (m.category === 'audio' && z('completionAudioTokens') && o.n) { const e = m.pricing_units?.completionAudioTokens?.unit; return e === 'token' ? null : z('completionAudioTokens') * (e === 'byte' ? new TextEncoder().encode(o.t || '').length : o.n); } return null;
}
const pmGeld = d => d < .0005 ? 'weniger als 0,1 Cent' : rcGeld(Math.round(d * 1e4) / 10);
const pmFuer = d => d < .0005 ? ' für weniger als 0,1 Cent' : ` für etwa ${pmGeld(d)}`;
const pmListe = (art, zus = () => true) => (POM.L || []).filter(m => PMART[art](m) && zus(m)).sort((a, b) => pmFrei(b) - pmFrei(a) || (pmPreis(a, { sek: 5, n: 100 }) ?? 9) - (pmPreis(b, { sek: 5, n: 100 }) ?? 9) || a.title.localeCompare(b.title));
/* gewähltes Modell; gibt es das nicht mehr, gilt das erste der Liste */
function pmWahl(key, art, zus) { const L = pmListe(art, zus); if (L.length && !L.some(m => m.id === KI[key])) KI[key] = L[0].id; return L.find(m => m.id === KI[key]) || null; }
function pmOpt(art, key, zus) {
  const sek = m => art === 'film' || art === 'ger' || art === 'mus' && !m.flat_rate, was = m => { if (sek(m)) { const p = pmPreis(m, { sek: 1 }); return p === null ? 'Preis nach Verbrauch' : pmGeld(p) + ' je Sekunde'; } if (art === 'sag') { const p = pmPreis(m, { n: 1000, t: 'x'.repeat(1000) }); return p === null ? 'Preis nach Verbrauch' : pmGeld(p) + ' je 1000 Zeichen'; } const p = pmPreis(m, { bild: art === 'pem' }); return p === null ? 'Preis nach Verbrauch' : pmGeld(p); };
  return Object.fromEntries(pmListe(art, zus).map(m => [m.id, `${esc(m.title)}: ${was(m)}${pmFrei(m) ? ' · auch mit Gratis-Guthaben' : ''}`]));
}
const pmWarte = () => POM.err ? `<p class="warn" role="alert">${esc(POM.err)} <button type="button" data-k="km:neu">Noch einmal versuchen</button></p>` : '<p class="note" role="status">Die Liste der Modelle wird geladen …</p>';
const pmHtml = (Se, key, an) => !an ? '' : !POM.L ? pmWarte() : (pmWahl(key, key), Se(key, 'KI-Modell', pmOpt(key, key)));
function pmKnopf(key, an, bild) { const m = an && POM.L && pmWahl(key, key); if (!m) return ''; const p = pmPreis(m, { bild }); return p === null ? ', Preis nach Verbrauch' : pmFuer(p); }
const pmNeed = B => `<p class="kin">Dafür brauchst du einen eigenen Schlüssel von Pollinations. ${B('tab:key', 'Schlüssel eintragen')}</p>`;

/* ---------- Auftrag ---------- */
async function kmFehler(r) {
  let j = {}; try { j = await r.json(); } catch { } const e = j.error || j, m = String(e.message || e || ''), c = String(e.code || ''), s = r.status; if (s === 401) return new KiErr('Pollinations kennt diesen Schlüssel nicht. Bitte unter „Konto“ prüfen.', 1);
  if (s === 402) return new KiErr('Dein Guthaben bei Pollinations reicht dafür nicht. Viele dieser Modelle gehen nur mit gekauftem Guthaben, nicht mit dem geschenkten.', 1); if (/policy|content_blocked|safety|moderat/i.test(c + m)) return kiSay('policy', 'Pollinations');
  if (s === 403) return new KiErr('Dieser Schlüssel darf das Modell nicht benutzen, oder es ist in deiner Gegend gesperrt. Bitte ein anderes Modell wählen.'); if (s === 429 || s === 503) return new KiErr('Dieses Modell ist gerade überlastet. Bitte in ein paar Minuten noch einmal versuchen oder ein anderes wählen.'); return kiSay(m && m !== '[object Object]' ? m : s, 'Pollinations');
}
/* Auftrag abschicken und das Ergebnis holen. Der Schlüssel geht nur an gen.pollinations.ai */
async function kmAuftrag(weg, init, job, was) {
  const H = { Authorization: 'Bearer ' + KI.keys.poll }, r = await kiFetch(KIU.gen + weg, { ...init, signal: job.sig, headers: { ...H, Prefer: 'respond-async', ...init.headers } }, 'Pollinations'); if (!r.ok) throw await kmFehler(r); if (r.status !== 202) return r.blob();
  const id = String((await r.json()).id || ''); if (!/^[\w-]{1,128}$/.test(id)) throw kiSay('', 'Pollinations'); let aus = 0;
  for (; ;) {
    job.say(was); await kiWait(KIU.takt || 5000, job.sig); let q, j; try { q = await kiFetch(KIU.gen + '/v1/jobs/' + id, { signal: job.sig, headers: H }, 'Pollinations'); if (q.status >= 500 || q.status === 429) throw new KiErr('Der Dienst Pollinations antwortet gerade nicht.'); } catch (e) { if (job.sig.aborted || ++aus > 8) throw e; continue; }
    aus = 0; if (!q.ok) throw await kmFehler(q); j = await q.json(); if (j.status === 'failed') { const m = j.error?.message || j.error || ''; throw kiSay(typeof m === 'string' ? m : '', 'Pollinations'); } if (j.status === 'succeeded') break; if (Date.now() - job.t0 > 18e5) throw new KiErr('Der Dienst ist nach einer halben Stunde noch nicht fertig. Bitte später noch einmal versuchen.');
  }
  job.say('Das Ergebnis wird geholt …'); const f = await kiFetch(KIU.gen + '/v1/jobs/' + id + '/result', { signal: job.sig, headers: H }, 'Pollinations'); if (!f.ok) throw await kmFehler(f); return f.blob();
}
/* Startbild: das Modell braucht eine Adresse, darum liegt das Bild kurz bei Pollinations und wird danach gelöscht */
async function kmHoch(c, job) { const f = new FormData(); f.append('file', await kiJpg(rbPass(c, 1920), 8e6), 'startbild.jpg'); job.say('Das Startbild wird übertragen …'); const r = await kiFetch(KIU.med + '/upload', { method: 'POST', body: f, signal: job.sig, headers: { Authorization: 'Bearer ' + KI.keys.poll } }, 'Pollinations'); if (!r.ok) throw await kmFehler(r); const j = await r.json(); if (!/^https?:\/\//.test(j.url || '')) throw kiSay('', 'Pollinations'); return j; }
const kmTilg = id => { if (id) kiFetch(KIU.med + '/media/' + encodeURIComponent(id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + KI.keys.poll } }, 'Pollinations').then(r => { if (!r.ok) console.warn('Startbild nicht gelöscht', r.status); }).catch(e => console.warn(e)); };
const kmArt = t => t === 'film' ? 'film' : KI.ta, kmZus = art => art === 'film' && KI.fbild ? m => (m.video_capabilities || []).includes('start_frame') : undefined, kmModell = art => pmWahl('k_' + art, art, kmZus(art));
/* Länge, wie das Modell sie erlaubt: { L feste Längen } oder { a, b }; null: bestimmt das Modell */
function kmDauer(m, art) { if (!m || art === 'sag') return null; if (m.allowed_durations?.length) return { L: m.allowed_durations }; if (art === 'ger') return { a: 1, b: m.max_duration || 22 }; return m.max_duration ? { a: m.min_duration || 1, b: m.max_duration } : null; }
function kmSek(m, art) { const D1 = kmDauer(m, art), v = Math.round(+KI['ts_' + art]) || 5; return !D1 ? null : D1.L ? D1.L.reduce((x, y) => Math.abs(y - v) < Math.abs(x - v) ? y : x) : clamp(v, D1.a, D1.b); }
const kmRes = m => m.resolutions?.includes(KI.k_res) ? KI.k_res : m.resolutions?.[0] || '', kmTon = m => (m.video_capabilities || []).includes('audio_output');
function kmPreis(art) { const m = kmModell(art); if (!m) return null; const t = KI['ttxt_' + art].trim(); return pmPreis(m, { n: [...t].length, t, sek: kmSek(m, art), res: art === 'film' ? kmRes(m) : '', ton: KI.fton && kmTon(m), bild: KI.fbild }); }
function kmPruef(tab) { if (tab !== 'ton' && tab !== 'film') return null; const art = kmArt(tab); if (!KI.keys.poll) return new KiErr('Dafür brauchst du einen eigenen Schlüssel von Pollinations.', 1); if (!KI['ttxt_' + art].trim()) return new KiErr(art === 'sag' ? 'Bitte zuerst den Text eingeben, der vorgelesen werden soll.' : 'Bitte zuerst beschreiben, was entstehen soll.'); if (!kmModell(art)) return new KiErr('Die Liste der Modelle fehlt noch. Bitte kurz warten.'); if (art === 'film' && KI.fbild && !KI.src) return new KiErr('Bitte zuerst ein Startbild wählen.'); return null; }
async function kmRun(tab, job) {
  const art = kmArt(tab), m = kmModell(art), txt = KI['ttxt_' + art].trim(), sek = kmSek(m, art), seed = 1 + Math.floor(Math.random() * 2e9); let b, hoch = null;
  if (tab === 'ton') {
    const o = { model: m.id, input: txt.slice(0, 4000) }; if (art === 'sag') o.voice = kmStimme(m); else { o.seed = seed; if (sek) o.duration = sek; if (art === 'mus' && KI.mnur) { if (/elevenlabs/.test(m.id)) o.instrumental = true; else o.input += '. Instrumental, no vocals.'; } } job.say('Der Ton entsteht …');
    b = await kmAuftrag('/v1/audio/speech', { method: 'POST', body: JSON.stringify(o), headers: { 'Content-Type': 'application/json' } }, job, 'Der Ton entsteht …');
  } else try {
    const q = new URLSearchParams({ model: m.id, duration: sek, seed }); if (m.resolutions?.length) q.set('resolution', kmRes(m)); const A = m.aspect_ratios || ['16:9', '9:16']; q.set('aspectRatio', A.includes(KI.fa) ? KI.fa : A[0]); if (kmTon(m)) q.set('audio', String(!!KI.fton));
    if (KI.fbild) { hoch = await kmHoch(KI.src.c, job); q.set('image', hoch.url); } job.say('Das Video entsteht, das dauert oft ein paar Minuten …'); b = await kmAuftrag('/video/' + encodeURIComponent(txt.slice(0, 1500)).replace(/%2F/gi, '%20') + '?' + q, {}, job, 'Das Video entsteht, das dauert oft ein paar Minuten …');
  } finally { kmTilg(hoch?.id); }
  if (!b.size || /json|text/.test(b.type)) throw kiSay('', 'Pollinations'); if (!/^(audio|video)\//.test(b.type)) b = new Blob([b], { type: tab === 'ton' ? 'audio/mpeg' : 'video/mp4' }); const alt = KI.out[tab]; if (alt?.url) URL.revokeObjectURL(alt.url);
  const nm = txt.replace(/\s+/g, ' ').replace(/[\\/:*?"<>|]/g, '').slice(0, 40).trim() || 'KI', e = tab === 'film' ? /webm/.test(b.type) ? 'webm' : 'mp4' : /wav/.test(b.type) ? 'wav' : /ogg|opus/.test(b.type) ? 'ogg' : /flac/.test(b.type) ? 'flac' : /mp4|aac|m4a/.test(b.type) ? 'm4a' : 'mp3'; return { f: new File([b], `${nm}.${e}`, { type: b.type }), url: URL.createObjectURL(b), by: m.title };
}
async function kmPut(tab) { const o = KI.out[tab]; if (!o) return; dlgDone?.(null); return tab === 'ton' ? toAdd([o.f]) : importFiles([o.f]); }

/* ---------- Bedienung ---------- */
/* „de-DE-Klaus“ wird zu „Klaus, Deutsch (Deutschland)“, Stimmen der eigenen Sprache stehen oben */
const kmEigen = v => v.toLowerCase().startsWith((LANG === 'sc' ? 'sr' : LANG) + '-');
function kmStimme(m) { const V = m.voices; if (V.includes(KI.k_stimme)) return KI.k_stimme; return KI.k_stimme = V.find(kmEigen) || (V.includes('nova') ? 'nova' : V[0]); }
function kmStimmen(m) { let N; try { N = new Intl.DisplayNames([{ sr: 'bs-Latn', sc: 'bs-Cyrl' }[LANG] || spLoc()], { type: 'language' }); } catch { } return Object.fromEntries([...m.voices].filter(v => /^[\w .:-]{1,80}$/.test(v)).sort((a, b) => kmEigen(b) - kmEigen(a) || a.localeCompare(b)).map(v => { const q = /^([a-z]{2}-[A-Z]{2})-(.+)$/.exec(v); let s = v[0].toUpperCase() + v.slice(1); if (q) try { s = `${q[2]}, ${N.of(q[1])}`; } catch { } return [v, esc(s)]; })); }
const kmWort = art => art === 'film' ? 'Video erzeugen' : art === 'sag' ? 'Vorlesen lassen' : art === 'ger' ? 'Geräusch erzeugen' : 'Musik erzeugen';
const kmKnText = art => { const p = kmPreis(art); return kmWort(art) + (!POM.L || art === 'sag' && !KI.ttxt_sag.trim() ? '' : p === null ? ', Preis nach Verbrauch' : pmFuer(p)); };
function kmKnopf() { const t = KI.tab, b = $(`#ki [data-k="go:${t}"]`); if (b) b.textContent = kmKnText(kmArt(t)); }
function kmHtml({ t, B, Se, run, err, busy, J1, shut }) {
  const art = kmArt(t), film = t === 'film', o = KI.out[t], m = kmModell(art), D1 = kmDauer(m, art), k = 'ttxt_' + art, sek = m && kmSek(m, art), S1 = (key, l, L, v) => `<label for="ki_${key}">${l}</label><select id="ki_${key}" data-v="${key}">${Object.entries(L).map(([q, n]) => `<option value="${q}"${String(v) === q ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  const len = !D1 ? m && art !== 'sag' ? '<p class="note">Die Länge bestimmt dieses Modell selbst. Du kannst sie in der Beschreibung nennen.</p>' : '' : D1.L ? S1('ts_' + art, 'Länge', Object.fromEntries(D1.L.map(s => [s, `${s} Sekunden`])), sek) : `<label for="ki_ts_${art}">Länge in Sekunden (${D1.a} bis ${D1.b})</label><input type="number" id="ki_ts_${art}" data-v="ts_${art}" min="${D1.a}" max="${D1.b}" value="${sek}">`, ck = (id, an, n) => `<label class="ck"><input type="checkbox" id="${id}"${an ? ' checked' : ''}><span>${n}</span></label>`;
  const seg = film ? '' : `<div class="bt kis">${Object.entries(KMART).map(([q, n]) => B('km:a-' + q, n, q === art ? 'on' : '', busy)).join('')}</div>`, wer = { sag: 'Was soll vorgelesen werden?', ger: 'Welches Geräusch?', mus: 'Welche Musik?', film: 'Was soll im Video passieren?' }[art];
  let wahl = ''; if (!POM.L) wahl = shut ? '' : pmWarte(); else if (!m) wahl = '<p class="warn">Dafür bietet der Dienst gerade kein Modell an.</p>'; else {
    wahl = Se('k_' + art, 'KI-Modell', pmOpt(art, 'k_' + art, kmZus(art))); if (art === 'sag') wahl += S1('k_stimme', 'Stimme', kmStimmen(m), kmStimme(m)); wahl += len; if (art === 'mus') wahl += ck('km_nur', KI.mnur, 'Nur Instrumente, kein Gesang');
    if (film) { const A = m.aspect_ratios || ['16:9', '9:16'], N = { '16:9': 'Breitbild 16:9', '9:16': 'Hochkant 9:16', '1:1': 'Quadratisch', '4:3': 'Querformat 4:3', '3:4': 'Hochformat 3:4' }; wahl += `<div class="ki2"><div>${S1('fa', 'Format', Object.fromEntries(A.filter(a => /^\d+:\d+$/.test(a)).map(a => [a, N[a] || a])), KI.fa)}</div>${m.resolutions?.length > 1 ? `<div>${S1('k_res', 'Auflösung', Object.fromEntries(m.resolutions.filter(r => /^\w{2,8}$/.test(r)).map(r => [r, r])), kmRes(m))}</div>` : ''}</div>${kmTon(m) ? ck('km_ton', KI.fton, 'Mit Ton') : ''}`; }
  }
  const bild = film ? ck('km_bild', KI.fbild, 'Mit einem Startbild') + (KI.fbild ? rbWell(B) + '<p class="note">Das Startbild liegt für den Auftrag kurz unter einer öffentlichen, geheimen Adresse bei Pollinations und wird danach dort gelöscht.</p>' : '') : '';
  const h = `${KI.keys.poll ? '' : pmNeed(B)}${seg}<label for="ki_${k}">${wer}</label><textarea id="ki_${k}" data-v="${k}" rows="3" maxlength="${art === 'sag' ? 4000 : 1500}" placeholder="${KMBSP[art]}">${esc(KI[k])}</textarea>${bild}${wahl}${run}${err}${o && !busy ? `<div class="kiw big">${film ? `<video controls playsinline src="${o.url}"></video>` : `<audio controls src="${o.url}"></audio>`}<small><span data-roh>${esc(o.by)}</span></small></div><div class="bt">${B('km:save-' + t, 'Als Datei speichern …')}</div>` : ''}<p class="note">${film ? 'Die Beschreibung geht' : 'Der Text geht'} an pollinations.ai und von dort an den Anbieter des Modells. Bezahlt wird mit deinem Guthaben dort. „Anhalten“ nach dem Absenden spart das Geld meist nicht mehr.</p>`;
  return { h, foot: (o && !busy ? B('put:' + t, film ? 'In die Zeichnung' : 'In die Zeitleiste', 'pri') : '') + (busy ? B('stop', 'Anhalten') : B('go:' + t, kmKnText(art), o ? '' : 'pri', J1 || shut || !KI.keys.poll || !m)) };
}
{ const alt = rbMount; rbMount = function () { alt(); for (const [id, k] of [['km_nur', 'mnur'], ['km_ton', 'fton'], ['km_bild', 'fbild']]) { const n = $('#' + id); if (n) n.onchange = () => { KI[k] = n.checked; if (k === 'mnur') return; kiDraw(); }; } }; }
async function kmDo(b) {
  if (b === 'neu') { const p = pmLade(true); kiDraw(); return p; } if (b.startsWith('a-')) { KI.ta = b.slice(2); delete KI.err.ton; const o = KI.out.ton; if (o) { URL.revokeObjectURL(o.url); delete KI.out.ton; } kiDraw(); return $('#ki_ttxt_' + KI.ta)?.focus(); }
  if (b.startsWith('save-')) { const o = KI.out[b.slice(5)]; if (o && await saveBlob(o.f.name, o.f)) toast('Die Datei ist gespeichert'); }
}
async function kmOpen(art) { if (art === 'film') { try { if (await kiFromSel()) KI.fbild = true; } catch (e) { console.warn(e); } return openKi('film'); } if (KI.ta !== art && !KI.job) { KI.ta = art; if (KI.out.ton) { URL.revokeObjectURL(KI.out.ton.url); delete KI.out.ton; } } openKi('ton'); }
