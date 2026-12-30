'use strict';
/* Reiter „Konto“: persönliche KI-Daten (Schlüssel, Adresse, Einstellungen der KI-Plugins) in eine Datei sichern und wieder einlesen.
   Die Schlüssel stehen offen lesbar in der Datei, darum kommt vorher eine Warnung. Gesendet wird dabei nichts. */
const KDN = { hf: 'Hugging Face', cf: 'Cloudflare', poll: 'Pollinations', rc: 'Recraft' }; let KD = null;
const kdKey = v => typeof v === 'string' ? v.trim().replace(/^Bearer\s+/i, '').replace(/[^\x21-\x7e]/g, '').slice(0, 1000) : '', kdHost = u => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const kdObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
function kdPack() {
  const keys = {}; for (const k in KDN) if (KI.keys[k]) keys[k] = KI.keys[k]; if (keys.cf) keys.cfc = KI.keys.cfc;
  const plugins = PLG.filter(P => P.man.ai.length).map(P => ({ id: P.id, name: plNm(P.man.name), hosts: P.hosts, sec: Object.fromEntries(P.man.secrets.filter(s => P.sec?.[s.id]).map(s => [s.id, P.sec[s.id]])), ai: P.ai || {} })).filter(p => Object.keys(p.sec).length || Object.keys(p.ai).length);
  return { app: 'yugoart-ki', v: 1, keep: KI.keep, keys, plugins };
}
/* Datei prüfen. Übernommen wird nur, was das Programm kennt. */
function kdParse(t) {
  let j; try { j = JSON.parse(t); } catch { } if (!kdObj(j) || j.app !== 'yugoart-ki' || !kdObj(j.keys)) throw new KiErr('In dieser Datei sind keine KI-Daten.'); if (j.v !== 1) throw new KiErr('Diese KI-Daten stammen aus einer neueren Fassung des Programms.');
  const keys = {}; for (const k in KDN) { const v = k === 'cf' ? kiCfUrl(kdKey(j.keys.cf)) : kdKey(j.keys[k]); if (v) keys[k] = v; } if (keys.cf) keys.cfc = kdKey(j.keys.cfc);
  const pl = [], miss = []; for (const p of (Array.isArray(j.plugins) ? j.plugins : []).slice(0, 200)) {
    if (!kdObj(p) || typeof p.id !== 'string') continue; const P = plOf(p.id), H = Array.isArray(p.hosts) ? p.hosts : [];
    /* Schlüssel nur an ein Plugin geben, das nicht mehr Adressen erreicht als beim Export */
    if (!P || !P.hosts.every(h => H.includes(h))) { miss.push(String(p.name || p.id).slice(0, 80)); continue; }
    const sec = {}, ai = {}; for (const s of P.man.secrets) if (kdObj(p.sec) && Object.hasOwn(p.sec, s.id) && typeof p.sec[s.id] === 'string' && p.sec[s.id]) sec[s.id] = p.sec[s.id].slice(0, 4000); for (const a of P.man.ai) if (a.params.length && kdObj(p.ai) && Object.hasOwn(p.ai, a.id) && kdObj(p.ai[a.id])) ai[a.id] = plVal(a.params, p.ai[a.id]);
    if (Object.keys(sec).length || Object.keys(ai).length) pl.push({ id: p.id, sec, ai });
  }
  if (!Object.keys(keys).length && !pl.length && !miss.length) throw new KiErr('In dieser Datei sind keine KI-Daten.'); return { keys, pl, miss, keep: j.keep === true };
}
const kdRead = () => { if ($('#ki_hf')) kiRead(); }, kdShow = () => { kiDraw(); $('#ki_kd')?.scrollIntoView({ block: 'end' }); };
async function kdPick() {
  const f = await new Promise(r => { const n = document.createElement('input'); n.type = 'file'; n.accept = '.json,application/json'; n.onchange = () => r(n.files[0]); n.oncancel = () => r(null); n.click(); }); if (!f) return; await kdLoad(f);
}
async function kdLoad(f) { kdRead(); try { if (f.size > 5e6) throw new KiErr('In dieser Datei sind keine KI-Daten.'); KD = { m: 'im', n: f.name, ...kdParse(await f.text()) }; } catch (e) { KD = { m: 'no', t: e instanceof KiErr ? e.message : 'Diese Datei lässt sich nicht lesen.' }; } kdShow(); }
async function kdDo(b) {
  if (b === 'no') { kdRead(); KD = null; return kdShow(); } if (b === 'im') return kdPick();
  if (b === 'ex') { kdRead(); const d = kdPack(); if (!Object.keys(d.keys).length && !d.plugins.length) { KD = { m: 'no', t: 'Es ist noch nichts zum Exportieren da. Trage zuerst einen Schlüssel ein.' }; return kdShow(); } KD = { m: 'ex' }; return kdShow(); }
  if (b === 'save') { kdRead(); try { if (!await saveBlob(ANG.name + '-KI-Daten.json', new Blob([JSON.stringify(kdPack(), null, 2)], { type: 'application/json' }))) return; } catch (e) { return toast(e.message); } KD = null; kdShow(); return toast('Die KI-Daten sind gespeichert'); }
  if (b === 'ok' && KD?.m === 'im') {
    const d = KD, keep = !!$('#ki_keepi')?.checked; kdRead(); Object.assign(KI.keys, d.keys); KI.keep = keep; KI.chk = {}; KI.rcg = null; for (const q of ['hf', 'cf', 'pol']) delete KILEER[q]; kiSave();
    for (const p of d.pl) { const P = plOf(p.id); if (P) { P.sec = { ...P.sec, ...p.sec }; P.ai = { ...P.ai, ...p.ai }; } } if (d.pl.length) await plSave();
    KD = null; kdShow(); toast(keep ? 'Die KI-Daten sind übernommen' : 'Die KI-Daten sind übernommen, aber nur bis zum Schließen des Programms');
  }
}
function kdHtml(B) {
  const li = (k, s = '') => `<li><b data-roh>${KDN[k]}</b>${s}</li>`, host = u => ` <small data-roh>${esc(kdHost(u))}</small>`, pn = n => `<li>Plugin <b data-roh>${esc(n)}</b></li>`; let h = '';
  if (KD?.m === 'no') h = `<p class="warn" role="alert">${esc(KD.t)}</p>`;
  if (KD?.m === 'ex') { const d = kdPack(); h = `<div class="kin" role="group" aria-label="KI-Daten exportieren"><p class="warn">Deine Schlüssel stehen in dieser Datei offen lesbar. Wer sie bekommt, kann deine Konten benutzen und dein Guthaben verbrauchen. Bewahre sie sicher auf und gib sie nicht weiter.</p><p>In die Datei kommen:</p><ul>${Object.keys(KDN).filter(k => d.keys[k]).map(k => li(k, k === 'cf' ? host(d.keys.cf) : '')).join('')}${d.plugins.map(p => pn(p.name)).join('')}</ul><div class="bt">${B('kd:no', 'Abbrechen')}${B('kd:save', 'Datei speichern', 'pri')}</div></div>`; }
  if (KD?.m === 'im') {
    const st = k => { const a = KI.keys[k], b = KD.keys[k]; return !a ? 'neu' : a === b && (k !== 'cf' || KI.keys.cfc === KD.keys.cfc) ? 'unverändert' : 'ersetzt den jetzigen Eintrag'; }, K = Object.keys(KDN).filter(k => KD.keys[k]), any = K.length || KD.pl.length;
    h = `<div class="kin" role="group" aria-label="KI-Daten importieren">${any ? `<p>In der Datei gefunden:</p><ul>${K.map(k => li(k, `${k === 'cf' ? host(KD.keys.cf) : ''} <small>${st(k)}</small>`)).join('')}${KD.pl.map(p => pn(plNm(plOf(p.id)?.man.name || p.id))).join('')}</ul>` : ''}${KD.miss.length ? `<p class="warn">Diese Plugins sind hier nicht geladen oder dürfen inzwischen zu anderen Adressen. Ihre Schlüssel werden nicht übernommen:</p><p data-roh>${KD.miss.map(esc).join(', ')}</p>` : ''}${any ? `<label class="ck"><input type="checkbox" id="ki_keepi"${KI.keep || KD.keep ? ' checked' : ''}><span>Auf diesem Gerät merken (nur auf dem eigenen Computer)</span></label>` : ''}<div class="bt">${B('kd:no', 'Abbrechen')}${any ? B('kd:ok', 'Übernehmen', 'pri') : ''}</div></div>`;
  }
  return `<div id="ki_kd"><h3>KI-Daten sichern oder auf ein anderes Gerät bringen</h3><p class="note">Alle Schlüssel und Adressen von dieser Seite und die Einstellungen deiner KI-Plugins in einer Datei. Beim Importieren bleibt erhalten, was nicht in der Datei steht.</p><div class="bt">${B('kd:ex', 'KI-Daten exportieren …')}${B('kd:im', 'KI-Daten importieren …')}</div>${h}</div>`;
}
