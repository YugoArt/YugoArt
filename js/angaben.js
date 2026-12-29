'use strict';
/* Alle Angaben, die sich vor der Veröffentlichung noch ändern, stehen nur hier.
   Leere Felder erscheinen im Fenster „Über und Lizenzen“ als „noch offen“.
   umgebung: Adresse von umgebung.php auf dem Server mit Ländersperre (https://…). Solange sie leer ist, gelten die betroffenen Funktionen als „in dieser Fassung nicht enthalten“. */
const ANG = {
  name: 'YugoArt',
  datei: '.yugoart.json', // Endung gespeicherter Zeichnungen, ältere .freihand.json gehen weiter auf
  umgebung: '',
  verantwortlich: 'Hrgovic Modell',   // Vorname Name
  mail: 'YugoArt1943@protonmail.com',
  webspace: 'GitHub Pages, GitHub Inc., USA',         // Anbieter und Land
  aufbewahrung: 'GitHub nennt keine feste Dauer',     // wie lange der Anbieter Zugriffsdaten behält
  server: '',           // Anbieter und Land des Servers mit der Ländersperre
  quelltext: 'https://github.com/YugoArt/YugoArt',        // Adresse des Quelltexts (auch von libcdr und libfreehand)
  stand: '29.12.2026'
};
document.title = ANG.name + ' Zeichenprogramm' + (window.UMGTEXT ? ' (privat)' : ''); { const n = document.querySelector('#top strong'); if (n) n.textContent = ANG.name; }
