'use strict';
/* Aus der Umgebung füllen: Das Verfahren ist in den USA patentiert und darum nicht Teil dieses Programms.
   Es wird bei Bedarf vom eigenen Server geholt, der das Land selbst prüft und Anfragen aus den USA ablehnt.
   Ohne Adresse, ohne Internet oder bei Ablehnung bleibt alles gesperrt. Das Geholte gilt nur, bis das Programm geschlossen wird. */
const UMG = { fill: null, run: null, why: '' }, umgHas = () => !!(UMG.fill || ANG.umgebung || window.UMGTEXT), UMGN = umgHas() ? 'nicht in den USA' : 'nicht enthalten', UMGTIP = umgHas() ? ' Nicht in den USA verfügbar.' : ' In dieser Fassung nicht enthalten.', UMGMSG = {
  leer: 'Diese Funktion ist in dieser Fassung nicht enthalten, weil in den USA ein Patent auf das Verfahren besteht.',
  ansicht: 'In dieser Ansicht auf claude.ai lässt sich das Land nicht prüfen. Darum bleibt die Funktion hier gesperrt.',
  usa: 'Der Server ordnet deinen Anschluss den USA zu oder kennt sein Land nicht. Darum bleibt die Funktion gesperrt.',
  netz: 'Das Land ließ sich nicht prüfen. Entweder fehlt das Internet, oder der Server antwortet nicht. Bis dahin bleibt die Funktion gesperrt.'
};
const umgSet = t => { UMG.fill = new Function(t)().healFill; UMG.why = ''; return true; };
function umgLoad() {
  if (UMG.fill) return Promise.resolve(true); if (window.UMGTEXT) return Promise.resolve(umgSet(window.UMGTEXT));
  return UMG.run ||= (async () => {
    const no = w => { UMG.why = w; return false; }; if (kiShut()) return no('ansicht'); if (!/^https:\/\/|^http:\/\/localhost[:/]/.test(ANG.umgebung)) return no('leer');
    const ac = new AbortController(), h = setTimeout(() => ac.abort(), 12000);
    try { const r = await fetch(ANG.umgebung, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ac.signal }); if (r.status === 451 || r.status === 403) return no('usa'); const t = r.ok ? await r.text() : ''; if (!/javascript/.test(r.headers.get('content-type') || '') || !t.includes('healFill')) return no('netz'); return umgSet(t); } catch { return no('netz'); } finally { clearTimeout(h); }
  })().finally(() => { UMG.run = null; });
}
/* true, wenn gefüllt werden darf. Sonst sagt ein Fenster, warum nicht und was stattdessen geht. */
async function umgNeed() {
  if (UMG.fill) return true; const t = setTimeout(() => toast('Das Land wird geprüft …'), 500), ok = await umgLoad(); clearTimeout(t); if (ok) return true; if (dlg.open) return false;
  const p = form(UMG.why === 'leer' ? 'Nicht enthalten: Aus der Umgebung füllen' : 'Hier gesperrt: Aus der Umgebung füllen', [], UMG.why === 'leer' || UMG.why === 'ansicht' ? 'Schließen' : 'Noch einmal prüfen'), x = dlg.querySelector('[data-x]');
  dlg.querySelector('h2').insertAdjacentHTML('afterend', `<div id="umg_i"><p>${UMGMSG[UMG.why]}</p>${UMG.why === 'leer' ? '' : '<p>In den USA besteht ein Patent auf das Verfahren. Überall sonst ist die Funktion frei, sobald der Server das Land bestätigt hat.</p>'}<p class="note">Das geht überall: Entfernen mit KI, der „Reparatur-Pinsel mit Quelle“ und „Staub und Kratzer entfernen“.</p></div>`);
  x.textContent = 'Mit KI entfernen …'; x.onclick = () => { dlgDone?.(null); void kiOpenEd('weg'); };
  const again = UMG.why !== 'leer' && UMG.why !== 'ansicht'; if (await p && again) return umgNeed(); return false;
}
function* healFill(...a) { if (!UMG.fill) throw new Error('Diese Funktion ist gesperrt, weil das Land nicht geprüft ist'); return yield* UMG.fill(...a); }
