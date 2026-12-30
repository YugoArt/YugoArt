# Plugins for YugoArt

YugoArt can load plugins made by other people: brushes, effects, filters, AI services, commands and file formats. This page describes the interface (version 1). You need JavaScript and a text editor, nothing else. There is no build step and no registration.

Deutsch: [ANLEITUNG.md](ANLEITUNG.md). A working example: [beispiel.yugoplugin.js](beispiel.yugoplugin.js).

## Start in five minutes

1. Save the example (`Plugins > Manage plugins`, button "Save example").
2. Load it with `Plugins > Load plugin file`, or drop the file on the window.
3. Change something in the file and load it again. The new version replaces the old one.

A plugin is **one file** named `something.yugoplugin.js`. It calls `yugoart.plugin` exactly once:

```js
yugoart.plugin({
  api: 1,
  id: 'yourname.invert',          // letters, digits, . _ -   never change it later
  name: 'Invert',                 // or { en: 'Invert', de: 'Umkehren' }
  version: '1.0',
  author: 'Your name',
  filters: [{
    id: 'invert', name: 'Invert',
    run({ image }) {
      const d = image.data;
      for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = 255 - d[i];
      return image;
    }
  }]
});
```

## What a plugin can and cannot do

Plugin code runs in its own Web Worker inside a sandboxed frame.

* There is no page, no `document`, no storage and no access to YugoArt itself.
* It receives only what the user applies it to. Other drawings and the AI keys stored in YugoArt are never handed over.
* It has no network, unless it names the hosts in `network` and the user agrees when loading it.
* `OffscreenCanvas`, `createImageBitmap`, `Path2D` and WebAssembly work. Libraries must be pasted into the file, `import` from the internet is blocked.
* A plugin without network is stopped after 60 seconds, one with network after 10 minutes, an AI service with network after 30 minutes. The user can stop it at any time.

Do not keep state between calls. The worker is ended when it is idle, and `run` may be called many times while the user moves a slider.

## Fields of the plugin

| Field | Meaning |
| --- | --- |
| `api` | `1` |
| `id`, `name`, `version`, `author`, `description`, `license`, `homepage` | Shown to the user before loading. `homepage` must start with `https://`. |
| `network` | List of hosts, for example `['https://api.example.com']`. `http://` only for `localhost` and `127.0.0.1`. |
| `secrets` | Keys the user types in: `[{ id: 'key', name: 'API key' }]`. Stored on the device, handed only to this plugin, and only if it has `network`. |
| `filters`, `effects`, `brushes`, `ai`, `commands`, `importers`, `exporters` | The functions, see below. |

All names and descriptions can be a text or an object with languages (`en`, `de`, `fr`, `it`, `sr`, `sr-Cyrl`).

### Settings (`params`)

Every function may have a list `params`. YugoArt builds the dialog.

```js
params: [
  { id: 'size',  name: 'Size', type: 'number', min: 0, max: 100, step: 1, default: 20, unit: 'pt' },
  { id: 'color', name: 'Color', type: 'color', default: '#ff0000' },
  { id: 'mode',  name: 'Mode', type: 'select', options: [{ id: 'a', name: 'Soft' }, { id: 'b', name: 'Hard' }], default: 'a' },
  { id: 'round', name: 'Round corners', type: 'checkbox', default: true },
  { id: 'label', name: 'Text', type: 'text', lines: 3, default: '' }
]
```

`number` is the default type. With `min` and `max` it gets a slider. The values arrive as `params.size` and so on.

### The second argument: `ctx`

`run(input, ctx)` may be `async`. `ctx` contains:

* `ctx.progress(0.5, 'Halfway')` shows progress. Use `null` instead of a number if you do not know it.
* `ctx.secrets.key` is the key the user typed in.
* `ctx.language` is `de`, `en`, `fr`, `it`, `sr` or `sr-Cyrl`.
* `ctx.scale` matters for filters, see below.

To report a problem, throw: `throw new Error('Please choose a smaller image')`.

## Images

An image is `{ width, height, data }`. `data` is a `Uint8ClampedArray` with red, green, blue, alpha for each pixel, like `ImageData`. Wherever you return an image, a `Blob` (PNG, JPEG, WebP, GIF) works too. Limit: 12000 pixels per side, 60 million pixels in total.

Helpers: `await yugoart.toBlob(image, 'image/png')` and `await yugoart.fromBlob(blob)`.

## Shapes

Coordinates are points (1/72 inch), y points down.

```js
{
  contours: [{ closed: true, points: [{ x: 10, y: 10, inX: 0, inY: 0, outX: 5, outY: 0 }, …] }],
  fill: '#ff0000',      // or null
  stroke: '#000000',    // or null
  strokeWidth: 1,
  opacity: 1,
  name: '',
  like: 0
}
```

`inX`, `inY`, `outX`, `outY` are the curve handles **relative to the point**. Leave them out for corners. Text arrives as outlines, gradients as one color.

When you return shapes:

* Instead of `contours` you may give `path`, an SVG path such as `'M0 0L10 0L10 10Z'`. `path` wins. `yugoart.toPath(contours)` converts contours to a path, useful with `Path2D`.
* `like` is the number of the input shape this one comes from. If you copy a shape with `{ ...shape }` it is already there. YugoArt then keeps everything you did not change, for example gradients, dashes and live effects.
* The first shape in the list is at the back.

## Filters: change pixels

```js
filters: [{ id, name, params, run({ image, params }, ctx) { return image; } }]
```

The result must have the same size. A pixel selection is applied by YugoArt. The preview uses a smaller copy of large images: `ctx.scale` is then below 1. Multiply lengths by it, for example `radius * ctx.scale`, so that preview and result look alike.

## Effects: change shapes

```js
effects: [{ id, name, params, run({ shapes, bounds, params, seed }, ctx) { return { shapes }; } }]
```

`bounds` is `{ x, y, width, height }`. Use `seed` as the start of your random numbers, then the effect looks the same each time it is recalculated. YugoArt keeps the original with the drawing. The user can change the settings later or get the original back, and the drawing stays complete on devices without your plugin.

An effect can also return `{ svg }` or `{ image }`, each with `x`, `y`, `width`, `height` in points. Without a position the result is centered on the original.

## Brushes

```js
brushes: [{ id, name, params, stroke({ points, size, color, params, seed }, ctx) { return { shapes }; } }]
```

`points` is a list of `{ x, y, pressure, time }`, pressure from 0 to 1, time in milliseconds. `stroke` is called when the user lifts the pen. It may return shapes, `{ svg }` or `{ image }` with a position.

## AI services

```js
ai: [{ id, name, kind: 'text-to-image', params, async run(input, ctx) { … } }]
```

| `kind` | Receives | Returns |
| --- | --- | --- |
| `text-to-image` | `prompt`, `width`, `height`, `seed` | image |
| `edit-image` | `prompt`, `image`, `width`, `height`, `seed` | image, also in another size |
| `image-to-vector` | `image`, `width`, `height`, `seed` | `{ svg: '<svg …>' }` |
| `image-to-3d` | `image`, `width`, `height`, `seed` | `{ glb }` as `Blob`, `ArrayBuffer` or `Uint8Array` |

The service appears in the AI window next to the built-in ones. Settings of AI services are in the plugin manager. A plugin service is used only when the user picks it, never as an automatic replacement.

```js
yugoart.plugin({
  api: 1, id: 'yourname.my-ai', name: 'My AI', version: '1.0',
  network: ['https://api.example.com'],
  secrets: [{ id: 'key', name: 'API key' }],
  ai: [{
    id: 'draw', name: 'My image model', kind: 'text-to-image',
    async run({ prompt, width, height, seed }, ctx) {
      ctx.progress(null, 'The model is drawing …');
      const r = await fetch('https://api.example.com/v1/images', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + ctx.secrets.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, width, height, seed })
      });
      if (!r.ok) throw new Error('The service answered ' + r.status);
      return r.blob();
    }
  }]
});
```

**The server must allow requests from browsers (CORS).** Plugins send the origin `null`, so the answer needs `Access-Control-Allow-Origin: *`. The same is true for a model on your own computer: `network: ['http://localhost:1234']`, and allow all origins in that program. Some browsers ask for permission before a page may reach the local network, or refuse it.

If the service redirects to another host, for example to download the result, list that host too.

## Commands

```js
commands: [{ id, name, input: 'none', params, run(input, ctx) { … } }]
```

`input` decides what the command gets: `'none'`, `'shapes'` (as with effects), `'svg'` or `'image'` (the selection). All commands get `page` and `seed`, and `bounds` if something is selected. The result can be `{ shapes }`, `{ svg }`, `{ image }`, or `{ message: 'Text' }` to only show a message. With `replace: true` the result replaces the selection.

## File formats

```js
importers: [{ id, name, extensions: ['xyz'], run({ bytes, name }, ctx) { return { svg }; } }],
exporters: [{ id, name, extension: 'xyz', mime: 'text/plain', input: 'svg',
  run({ svg, width, height, params }, ctx) { return { data: 'text or Uint8Array' }; } }]
```

An importer returns `{ shapes, width, height }`, `{ svg }` or `{ image }`. Formats YugoArt already knows cannot be replaced. An exporter gets the current page as `svg`, or with `input: 'image'` as `image`. Extensions of programs and scripts (`exe`, `js`, `html` and similar) are not allowed.

## Sharing

Give people the file, for example from your own repository. There is no central directory and nobody checks plugins, the loading window says so. State your license, and only include code and brushes you may pass on.
