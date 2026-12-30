'use strict';
/* Alle Angaben, die sich vor der Veröffentlichung noch ändern, stehen nur hier.
   Leere Felder erscheinen im Fenster „Über und Lizenzen“ als „noch offen“. */
const ANG = {
  name: 'YugoArt',
  datei: '.yugoart.json', // Endung gespeicherter Zeichnungen, ältere .freihand.json gehen weiter auf
  verantwortlich: 'Hrgovic Modell',   // Vorname Name
  mail: 'YugoArt1943@protonmail.com',
  webspace: 'GitHub Pages, GitHub Inc., USA',         // Anbieter und Land
  aufbewahrung: 'GitHub nennt keine feste Dauer',     // wie lange der Anbieter Zugriffsdaten behält
  quelltext: 'https://github.com/YugoArt/YugoArt',        // Adresse des Quelltexts (auch von libcdr und libfreehand)
  stand: '29.12.2026'
};
document.title = ANG.name + ' Zeichenprogramm' + (ANG.zusatz || ''); { const n = document.querySelector('#top strong'); if (n) n.textContent = ANG.name; }
