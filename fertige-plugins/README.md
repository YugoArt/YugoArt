# Fertige Plugins für YugoArt

Alle zusammen: [YugoArt-Plugins.zip](YugoArt-Plugins.zip). Entpacken, dann in YugoArt `Plugins > Plugin-Datei laden …` wählen. Die Plugins gibt es auf Deutsch, Englisch, Französisch, Italienisch und Serbokroatisch.

| Datei | Inhalt |
| --- | --- |
| `pinsel.yugoplugin.js` | Ranke, Fell und Gras, Seil und Kette, Lichterkette, Geschenkband, Tannenwald |
| `effekte.yugoplugin.js` | Puzzle (auch als Schnittlinien für den Laser), Scherben, Facetten, Kreise, Wellenlinien |
| `filter.yugoplugin.js` | Kleiner Planet, Miniatur, Lichtstrahlen, Nebel, Buntglas, Spiegelung im Wasser, Regentropfen |
| `ki-gratisnetz.yugoplugin.js` | **Versuchsfassung.** Bilder über AI Horde, gerechnet von Freiwilligen. Text und Vorlage gehen an deren Rechner. Ohne Schlüssel sind die Bilder nicht privat, und die Wartezeit ist lang oder der Auftrag verfällt. Mit Schlüssel noch nicht geprüft. |
| `ki-eigener-computer.yugoplugin.js` | **Versuchsfassung.** Bilder mit Stable Diffusion WebUI, Forge oder SD.Next auf dem eigenen Computer. Bisher nur mit einem nachgebauten Programm geprüft, nicht mit einem echten. |

*Ready-made plugins: unzip, then choose `Plugins > Load plugin file`. Brushes, effects and filters are finished. The two AI plugins are experimental: AI Horde has not been tested with a key, and the local one has not been tested with a real image program.*

Quelltext in `quelle/`, bauen mit `python3 quelle/bauen.py quelle/clipper.min.js .`

Lizenz: Apache-2.0. `effekte.yugoplugin.js` enthält Clipper 6.4.2 (Boost Software License 1.0, Text in [LIZENZEN.txt](../LIZENZEN.txt)).
