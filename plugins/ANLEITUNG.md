# Plugins für YugoArt

YugoArt kann Plugins laden, die andere Menschen gebaut haben: Pinsel, Effekte, Filter, KI-Dienste, Befehle und Dateiformate. Diese Anleitung beschreibt die Schnittstelle, Version 1. Du brauchst JavaScript und einen Texteditor, sonst nichts. Es gibt keinen Bauschritt und keine Anmeldung.

English: [README.md](README.md). Ein lauffähiges Beispiel: [beispiel.yugoplugin.js](beispiel.yugoplugin.js).

## In fünf Minuten zum ersten Plugin

1. Unter „Plugins › Plugins verwalten“ auf „Beispiel speichern“ klicken.
2. Die Datei mit „Plugins › Plugin-Datei laden“ laden oder auf das Fenster ziehen.
3. In der Datei etwas ändern und sie noch einmal laden. Die neue Fassung ersetzt die alte.

Ein Plugin ist **eine einzige Datei** mit dem Namen `irgendwas.yugoplugin.js`. Sie ruft `yugoart.plugin` genau einmal auf:

```js
yugoart.plugin({
  api: 1,
  id: 'deinname.umkehren',        // Buchstaben, Ziffern, . _ -   später nie ändern
  name: 'Umkehren',               // oder { en: 'Invert', de: 'Umkehren' }
  version: '1.0',
  author: 'Dein Name',
  filters: [{
    id: 'umkehren', name: 'Umkehren',
    run({ image }) {
      const d = image.data;
      for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = 255 - d[i];
      return image;
    }
  }]
});
```

## Was ein Plugin kann und was nicht

Der Code eines Plugins läuft in einem eigenen Web Worker in einem abgeschotteten Rahmen.

* Es gibt keine Seite, kein `document`, keine Ablage und keinen Zugriff auf YugoArt selbst.
* Das Plugin bekommt nur, worauf der Benutzer es anwendet. Andere Zeichnungen und die KI-Schlüssel in YugoArt werden nie übergeben.
* Es hat kein Internet, außer es nennt die Adressen unter `network` und der Benutzer stimmt beim Laden zu.
* `OffscreenCanvas`, `createImageBitmap`, `Path2D` und WebAssembly gehen. Bibliotheken müssen mit in der Datei stehen, `import` aus dem Internet ist gesperrt.
* Ein Plugin ohne Internet wird nach 60 Sekunden angehalten, eines mit Internet nach 10 Minuten, ein KI-Dienst mit Internet nach 30 Minuten. Der Benutzer kann es jederzeit anhalten.

Merke dir nichts zwischen zwei Aufrufen. Der Worker wird beendet, wenn er nichts zu tun hat, und `run` wird oft aufgerufen, während der Benutzer an einem Regler zieht.

## Angaben zum Plugin

| Feld | Bedeutung |
| --- | --- |
| `api` | `1` |
| `id`, `name`, `version`, `author`, `description`, `license`, `homepage` | Sieht der Benutzer vor dem Laden. `homepage` muss mit `https://` beginnen. |
| `network` | Liste der Adressen, zum Beispiel `['https://api.example.com']`. `http://` nur für `localhost` und `127.0.0.1`. |
| `secrets` | Schlüssel, die der Benutzer einträgt: `[{ id: 'key', name: 'API-Schlüssel' }]`. Sie bleiben auf dem Gerät und gehen nur an dieses Plugin, und nur wenn es `network` hat. |
| `filters`, `effects`, `brushes`, `ai`, `commands`, `importers`, `exporters` | Die Funktionen, siehe unten. |

Alle Namen und Beschreibungen können ein Text sein oder ein Objekt mit Sprachen (`en`, `de`, `fr`, `it`, `sr`, `sr-Cyrl`).

### Einstellungen (`params`)

Jede Funktion darf eine Liste `params` haben. YugoArt baut daraus das Fenster.

```js
params: [
  { id: 'size',  name: 'Größe', type: 'number', min: 0, max: 100, step: 1, default: 20, unit: 'pt' },
  { id: 'color', name: 'Farbe', type: 'color', default: '#ff0000' },
  { id: 'mode',  name: 'Art', type: 'select', options: [{ id: 'a', name: 'Weich' }, { id: 'b', name: 'Hart' }], default: 'a' },
  { id: 'round', name: 'Runde Ecken', type: 'checkbox', default: true },
  { id: 'label', name: 'Text', type: 'text', lines: 3, default: '' }
]
```

Ohne `type` gilt `number`. Mit `min` und `max` gibt es einen Schieberegler. Die Werte kommen als `params.size` und so weiter an.

### Das zweite Argument: `ctx`

`run(eingabe, ctx)` darf `async` sein. In `ctx` steht:

* `ctx.progress(0.5, 'Halb fertig')` zeigt den Fortschritt. Statt der Zahl geht `null`, wenn er unbekannt ist.
* `ctx.secrets.key` ist der Schlüssel, den der Benutzer eingetragen hat.
* `ctx.language` ist `de`, `en`, `fr`, `it`, `sr` oder `sr-Cyrl`.
* `ctx.scale` ist bei Filtern wichtig, siehe unten.

Ein Problem meldest du so: `throw new Error('Bitte ein kleineres Bild wählen')`.

## Bilder

Ein Bild ist `{ width, height, data }`. `data` ist ein `Uint8ClampedArray` mit Rot, Grün, Blau und Deckkraft je Pixel, wie bei `ImageData`. Überall, wo du ein Bild zurückgibst, geht auch ein `Blob` (PNG, JPEG, WebP, GIF). Grenze: 12000 Pixel je Seite, 60 Millionen Pixel insgesamt.

Hilfen: `await yugoart.toBlob(image, 'image/png')` und `await yugoart.fromBlob(blob)`.

## Formen

Maße sind Punkt (1/72 Zoll), y zeigt nach unten.

```js
{
  contours: [{ closed: true, points: [{ x: 10, y: 10, inX: 0, inY: 0, outX: 5, outY: 0 }, …] }],
  fill: '#ff0000',      // oder null
  stroke: '#000000',    // oder null
  strokeWidth: 1,
  opacity: 1,
  name: '',
  like: 0
}
```

`inX`, `inY`, `outX`, `outY` sind die Kurvengriffe **vom Punkt aus gemessen**. Bei Ecken weglassen. Text kommt als Umriss an, ein Verlauf als eine Farbe.

Wenn du Formen zurückgibst:

* Statt `contours` geht `path`, ein SVG-Pfad wie `'M0 0L10 0L10 10Z'`. `path` hat Vorrang. `yugoart.toPath(contours)` macht aus Konturen einen Pfad, nützlich mit `Path2D`.
* `like` ist die Nummer der Eingabeform, aus der diese entstanden ist. Wer eine Form mit `{ ...shape }` kopiert, hat sie schon dabei. YugoArt behält dann alles, was du nicht geändert hast, zum Beispiel Verläufe, Strichelung und Live-Effekte.
* Die erste Form der Liste liegt ganz hinten.

## Filter: Pixel verändern

```js
filters: [{ id, name, params, run({ image, params }, ctx) { return image; } }]
```

Das Ergebnis muss gleich groß sein. Eine Pixelauswahl berücksichtigt YugoArt selbst. Die Vorschau rechnet bei großen Bildern mit einer kleineren Kopie, dann ist `ctx.scale` kleiner als 1. Nimm Längen damit mal, zum Beispiel `radius * ctx.scale`, dann sehen Vorschau und Ergebnis gleich aus.

## Effekte: Formen verändern

```js
effects: [{ id, name, params, run({ shapes, bounds, params, seed }, ctx) { return { shapes }; } }]
```

`bounds` ist `{ x, y, width, height }`. Nimm `seed` als Startwert für Zufallszahlen, dann sieht der Effekt bei jeder neuen Berechnung gleich aus. YugoArt bewahrt das Original in der Zeichnung auf. Der Benutzer kann die Einstellungen später ändern oder das Original zurückholen, und die Zeichnung bleibt auch auf Geräten ohne dein Plugin vollständig.

Ein Effekt darf auch `{ svg }` oder `{ image }` liefern, jeweils mit `x`, `y`, `width`, `height` in Punkt. Ohne Platz sitzt das Ergebnis mittig auf dem Original.

## Pinsel

```js
brushes: [{ id, name, params, stroke({ points, size, color, params, seed }, ctx) { return { shapes }; } }]
```

`points` ist eine Liste aus `{ x, y, pressure, time }`, Druck von 0 bis 1, Zeit in Millisekunden. `stroke` wird aufgerufen, wenn der Benutzer den Stift hebt. Zurück kommen Formen oder `{ svg }` oder `{ image }` mit Platzangabe.

## KI-Dienste

```js
ai: [{ id, name, kind: 'text-to-image', params, async run(input, ctx) { … } }]
```

| `kind` | Bekommt | Liefert |
| --- | --- | --- |
| `text-to-image` | `prompt`, `width`, `height`, `seed` | Bild |
| `edit-image` | `prompt`, `image`, `width`, `height`, `seed` | Bild, auch in anderer Größe |
| `image-to-vector` | `image`, `width`, `height`, `seed` | `{ svg: '<svg …>' }` |
| `image-to-3d` | `image`, `width`, `height`, `seed` | `{ glb }` als `Blob`, `ArrayBuffer` oder `Uint8Array` |

Der Dienst erscheint im KI-Fenster neben den eingebauten. Einstellungen von KI-Diensten stehen unter „Plugins verwalten“. Ein Dienst aus einem Plugin läuft nur, wenn der Benutzer ihn wählt, nie als automatischer Ersatz.

```js
yugoart.plugin({
  api: 1, id: 'deinname.meine-ki', name: 'Meine KI', version: '1.0',
  network: ['https://api.example.com'],
  secrets: [{ id: 'key', name: 'API-Schlüssel' }],
  ai: [{
    id: 'malen', name: 'Mein Bildmodell', kind: 'text-to-image',
    async run({ prompt, width, height, seed }, ctx) {
      ctx.progress(null, 'Das Modell malt …');
      const r = await fetch('https://api.example.com/v1/images', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + ctx.secrets.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, width, height, seed })
      });
      if (!r.ok) throw new Error('Der Dienst antwortet mit ' + r.status);
      return r.blob();
    }
  }]
});
```

**Der Server muss Anfragen aus Browsern erlauben (CORS).** Plugins melden sich mit der Herkunft `null`, die Antwort braucht also `Access-Control-Allow-Origin: *`. Das gilt auch für ein Modell auf dem eigenen Computer: `network: ['http://localhost:1234']`, und in jenem Programm alle Herkünfte erlauben. Manche Browser fragen vorher, ob eine Seite ins lokale Netz darf, oder lehnen es ab.

Leitet der Dienst auf eine andere Adresse weiter, zum Beispiel zum Abholen des Ergebnisses, gehört auch diese in die Liste.

## Befehle

```js
commands: [{ id, name, input: 'none', params, run(input, ctx) { … } }]
```

`input` bestimmt, was der Befehl bekommt: `'none'`, `'shapes'` (wie bei Effekten), `'svg'` oder `'image'` (die Auswahl). Alle Befehle bekommen `page` und `seed`, und `bounds`, wenn etwas ausgewählt ist. Zurück kommt `{ shapes }`, `{ svg }`, `{ image }` oder nur `{ message: 'Text' }` für eine Meldung. Mit `replace: true` ersetzt das Ergebnis die Auswahl.

## Dateiformate

```js
importers: [{ id, name, extensions: ['xyz'], run({ bytes, name }, ctx) { return { svg }; } }],
exporters: [{ id, name, extension: 'xyz', mime: 'text/plain', input: 'svg',
  run({ svg, width, height, params }, ctx) { return { data: 'Text oder Uint8Array' }; } }]
```

Ein Import liefert `{ shapes, width, height }`, `{ svg }` oder `{ image }`. Formate, die YugoArt schon kennt, lassen sich nicht ersetzen. Ein Export bekommt die aktuelle Seite als `svg` oder mit `input: 'image'` als `image`. Endungen von Programmen und Skripten (`exe`, `js`, `html` und ähnliche) sind nicht erlaubt.

## Weitergeben

Gib die Datei weiter, zum Beispiel aus einem eigenen Repository. Es gibt kein zentrales Verzeichnis, und niemand prüft Plugins. Das steht auch im Fenster beim Laden. Nenne deine Lizenz und nimm nur Code und Pinsel hinein, die du weitergeben darfst.
