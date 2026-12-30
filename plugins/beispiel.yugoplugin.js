/* A tiny example plugin for YugoArt: one filter, one effect, one brush.
   Copy it, change it, share it. Guide: README.md (English), ANLEITUNG.md (Deutsch). */
yugoart.plugin({
  api: 1,
  id: 'example.first-steps',
  name: { en: 'Example', de: 'Beispiel' },
  version: '1.0',
  author: 'YugoArt',
  license: 'Apache-2.0',
  description: { en: 'Three very small functions to learn from.', de: 'Drei sehr kleine Funktionen zum Lernen.' },

  filters: [{
    id: 'two-colors',
    name: { en: 'Two colors', de: 'Zwei Farben' },
    params: [
      { id: 'dark', name: { en: 'Dark', de: 'Dunkel' }, type: 'color', default: '#1d2b53' },
      { id: 'light', name: { en: 'Light', de: 'Hell' }, type: 'color', default: '#ffec9e' }
    ],
    run({ image, params }) {
      const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
      const a = rgb(params.dark), b = rgb(params.light), d = image.data;
      for (let i = 0; i < d.length; i += 4) {
        const t = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
        for (let k = 0; k < 3; k++) d[i + k] = a[k] + (b[k] - a[k]) * t;
      }
      return image;
    }
  }],

  effects: [{
    id: 'echo',
    name: { en: 'Echo', de: 'Echo' },
    params: [
      { id: 'count', name: { en: 'Copies', de: 'Kopien' }, min: 1, max: 12, default: 4 },
      { id: 'step', name: { en: 'Distance', de: 'Abstand' }, unit: 'pt', min: 1, max: 60, default: 10 }
    ],
    run({ shapes, params }) {
      const out = [];
      for (let n = params.count; n >= 0; n--) for (const s of shapes) out.push({
        ...s,
        opacity: s.opacity * (1 - n / (params.count + 1)),
        contours: s.contours.map(c => ({ ...c, points: c.points.map(p => ({ ...p, x: p.x + n * params.step, y: p.y + n * params.step })) }))
      });
      return { shapes: out };
    }
  }],

  brushes: [{
    id: 'beads',
    name: { en: 'Beads', de: 'Perlen' },
    stroke({ points, size, color }) {
      const shapes = [];
      let last = null;
      for (const p of points) {
        const r = size / 2 * (0.4 + 0.6 * p.pressure);
        if (last && Math.hypot(p.x - last.x, p.y - last.y) < r + last.r) continue;
        last = { x: p.x, y: p.y, r };
        shapes.push({ path: `M${p.x - r} ${p.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, fill: color });
      }
      return { shapes };
    }
  }]
});
