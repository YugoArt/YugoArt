'use strict';
/* Fenster „Über und Lizenzen“, „Datenschutz“ und „Kontakt“. Die offenen Angaben stehen in js/angaben.js. */
const ueO = (k, was) => ANG[k] ? esc(ANG[k]) : `<mark>noch offen: ${was}</mark>`, UETAB = { ueber: 'Über', daten: 'Datenschutz', imp: 'Kontakt', liz: 'Lizenzen' };
const ueT = {
  ueber: () => { const N = esc(ANG.name); return `<p>${N} ist ein kostenloses Zeichenprogramm für Vektoren, Bilder und 3D. Es darf frei genutzt, verändert und weitergegeben werden. Der eigene Code steht unter der Apache License 2.0. Eingebaute Teile anderer Urheber behalten ihre eigenen Lizenzen. Die zwei Farbprofile dürfen nicht verändert oder verkauft werden.</p>
<p>Quelltext: ${ANG.quelltext ? `<a href="${esc(ANG.quelltext)}" target="_blank" rel="noopener noreferrer">${esc(ANG.quelltext)}</a>` : ueO('quelltext', 'Adresse des Quelltexts')}</p>
<p>Das Programm wird ohne Gewähr bereitgestellt. Eine Haftung ist ausgeschlossen, soweit das Gesetz es erlaubt.</p><p>Einzelne fremde KI-Dienste können Geld kosten. ${N} selbst verlangt nie Geld.</p>
<p>Zeichnungen, die du mit ${N} machst, gehören dir. Bei Ergebnissen aus KI-Diensten und bei fremden 3D-Modellen gelten zusätzlich deren Bedingungen.</p>
${umgHas() ? `<h3>In den USA gesperrt</h3><p>„Bereichsreparatur“, „Objekt entfernen“, „Auswahl aus der Umgebung füllen“ und das Entfernen „Ohne KI“ sind in den USA nicht verfügbar, weil dort ein Patent auf das Verfahren besteht. ${N} lädt sie erst, wenn der Server das Land geprüft hat. Ohne Internet oder ohne Ergebnis bleiben sie gesperrt. Entfernen mit KI kannst du überall nutzen.</p>
<p class="note">Länderdaten auf dem Server: <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer">IP Geolocation by DB-IP</a></p>` : '<h3>Nicht enthalten</h3><p>„Bereichsreparatur“, „Objekt entfernen“ und „Auswahl aus der Umgebung füllen“ sind in dieser Fassung nicht enthalten, weil in den USA ein Patent auf das Verfahren besteht. Entfernen mit KI, den „Reparatur-Pinsel mit Quelle“ und „Staub und Kratzer entfernen“ kannst du überall nutzen.</p>'}
<p class="note">FreeHand, Illustrator, Photoshop, Fireworks und CorelDRAW sind Marken ihrer Inhaber. ${N} liest Dateien einiger dieser Programme, gehört aber nicht zu diesen Firmen und wird nicht von ihnen unterstützt.${N === 'YugoArt' ? ' Das Programm YugoArt hat nichts mit der Theaterfirma Yugoart d.o.o. in Serbien zu tun.' : ''}</p>`; },
  daten: () => { const N = esc(ANG.name); return `<p><b>Verantwortlich:</b> ${ueO('verantwortlich', 'Name')}, Schweiz, ${ueO('mail', 'E-Mail')}</p>
<h3>Auf deinem Gerät</h3><p>Deine Zeichnungen, Einstellungen und Pinsel speichert ${N} nur in deinem Browser. Zugangsschlüssel für KI-Dienste bleiben ebenfalls dort, und nur dann dauerhaft, wenn du „merken“ wählst. Du löschst alles, indem du die Daten der Seite im Browser löschst. ${N} verwendet keine Werbung und keine Besucherstatistik.</p>
<h3>Webseite</h3><p>Beim Aufruf der Seite verarbeitet der Anbieter des Webspace technische Daten wie IP-Adresse, Uhrzeit und Browser, um die Seite auszuliefern und zu schützen. Anbieter: ${ueO('webspace', 'Name und Land')}. Aufbewahrung: ${ueO('aufbewahrung', 'Dauer laut Anbieter')}.</p>
${ANG.umgebung ? `<h3>Länderprüfung</h3><p>Nutzt du eine der in den USA gesperrten Funktionen, fragt ${N} eine Datei von unserem Server ab. Der Server bestimmt aus der IP-Adresse das Land und liefert die Datei nur außerhalb der USA aus. Anbieter: ${ueO('server', 'Name und Land')}.</p>` : ''}
<h3>KI-Dienste</h3><p>Erst wenn du eine KI-Funktion startest, gehen deine Beschreibung, das nötige Bild oder der Bildausschnitt, dein Zugangsschlüssel und deine IP-Adresse an den gewählten Dienst. Ist seine Gratis-Menge verbraucht, kann ${N} den Auftrag an einen anderen dieser Dienste schicken (nie an Recraft). Dienste sind Hugging Face, Pollinations, Cloudflare und Recraft. Sie können Daten weltweit verarbeiten, auch in den USA. Es gelten ihre eigenen Datenschutzregeln. Schicke keine Bilder von Personen ohne deren Einverständnis und keine vertraulichen Inhalte.</p>
<h3>3D-Modelle</h3><p>Suchst du ein fertiges Modell, lädt ${N} Vorschau und Modell von Hugging Face. Dabei erhält der Dienst deine IP-Adresse.</p>
<h3>Deine Rechte</h3><p>Du kannst Auskunft, Berichtigung oder Löschung deiner Daten verlangen. In der Schweiz ist der Eidgenössische Datenschutz- und Öffentlichkeitsbeauftragte (EDÖB) zuständig, in der EU die Behörde an deinem Wohnort.</p><p class="note">Stand: ${esc(ANG.stand)}</p>`; },
  imp: () => `<p>${esc(ANG.name)} ist ein privates, nicht kommerzielles Projekt.</p><p>${ueO('verantwortlich', 'Vorname und Name')}, Schweiz<br>${ueO('mail', 'E-Mail')}</p>`,
  liz: () => '<pre id="ue_liz" tabindex="0">Die Lizenztexte werden geladen …</pre>'
};
let ueRun = 0;
function openUeber(tab = 'ueber') {
  form(`Über ${esc(ANG.name)} und Lizenzen`, [], 'Schließen'); dlg.querySelector('[data-x]').remove(); dlg.querySelector('h2').insertAdjacentHTML('afterend', `<div class="seg" id="ue_t">${Object.entries(UETAB).map(([k, n]) => `<button type="button" data-u="${k}">${n}</button>`).join('')}</div><div class="help" id="ue_b"></div>`);
  const show = t => { const n = ++ueRun, B = $('#ue_b'); $$('#ue_t button').forEach(b => { b.classList.toggle('on', b.dataset.u === t); b.setAttribute('aria-pressed', b.dataset.u === t); }); B.innerHTML = ueT[t](); B.scrollTop = 0; if (t === 'liz') void ueLiz().then(x => { if (n === ueRun && $('#ue_liz')) $('#ue_liz').textContent = x; }); };
  $('#ue_t').onclick = e => { const u = e.target.dataset?.u; if (u) show(u); }; show(tab);
}
async function ueLiz() {
  let t = window.LIBTEXT?.lizenzen; if (!t) try { const r = await fetch('lib/lizenzen.txt'); t = r.ok ? await r.text() : ''; } catch { } if (!t) return 'Die Lizenztexte konnten nicht geladen werden. Sie stehen vollständig in der Datei zum Herunterladen.';
  return t.replaceAll('{NAME}', ANG.name).replace(/\[ADRESSE DES QUELLTEXTS EINTRAGEN\]/g, ANG.quelltext || '[noch offen: Adresse des Quelltexts]');
}
