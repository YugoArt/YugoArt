/* Strömungsrechnung auf der Grafikkarte, nach „WebGL Fluid Simulation“ von Pavel Dobryakov.
   https://github.com/PavelDoGreat/WebGL-Fluid-Simulation, MIT License, Copyright (c) 2017 Pavel Dobryakov. Voller Lizenztext in lizenzen.txt.
   Geändert für dieses Programm: feste Zeitschritte, damit dieselben Eingaben immer dasselbe Bild ergeben; Farbe und Strömung mit getrennter
   Auflösung nachrechenbar; drei Arten von Farbe (Licht, Tinte, Malfarbe); durchsichtiger Grund; ohne Oberfläche, Werbung und Bilddateien. */
window.FLUIDLIB = (() => {
  'use strict';
  const SIM = 128, VERT = `precision highp float; attribute vec2 aPosition; varying vec2 vUv, vL, vR, vT, vB; uniform vec2 texelSize;
    void main () { vUv = aPosition * 0.5 + 0.5; vL = vUv - vec2(texelSize.x, 0.0); vR = vUv + vec2(texelSize.x, 0.0); vT = vUv + vec2(0.0, texelSize.y); vB = vUv - vec2(0.0, texelSize.y); gl_Position = vec4(aPosition, 0.0, 1.0); }`;
  const HEAD = 'precision highp float; precision highp sampler2D; varying vec2 vUv, vL, vR, vT, vB;\n';
  const FRAG = {
    scale: `uniform sampler2D uTexture; uniform float value; void main () { gl_FragColor = value * texture2D(uTexture, vUv); }`,
    /* mode 0: dazugeben, mode 1: überdecken (Malfarbe, Alpha zählt die Deckung) */
    splat: `uniform sampler2D uTarget; uniform float aspectRatio, radius, mode; uniform vec4 color; uniform vec2 point;
      void main () { vec2 p = vUv - point; p.x *= aspectRatio; float g = exp(-dot(p, p) / radius); vec4 base = texture2D(uTarget, vUv);
        gl_FragColor = mode < 0.5 ? base + g * color : mix(base, vec4(color.rgb, 1.0), smoothstep(0.12, 0.55, g) * color.a); }`,
    advection: `uniform sampler2D uVelocity, uSource; uniform vec2 velTexel; uniform float dt, dissipation;
      void main () { vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * velTexel; gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt); }`,
    divergence: `uniform sampler2D uVelocity;
      void main () { float L = texture2D(uVelocity, vL).x, R = texture2D(uVelocity, vR).x, T = texture2D(uVelocity, vT).y, B = texture2D(uVelocity, vB).y; vec2 C = texture2D(uVelocity, vUv).xy;
        if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x; if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y; gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0); }`,
    curl: `uniform sampler2D uVelocity;
      void main () { float L = texture2D(uVelocity, vL).y, R = texture2D(uVelocity, vR).y, T = texture2D(uVelocity, vT).x, B = texture2D(uVelocity, vB).x; gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0); }`,
    vorticity: `uniform sampler2D uVelocity, uCurl; uniform float curl, dt;
      void main () { float L = texture2D(uCurl, vL).x, R = texture2D(uCurl, vR).x, T = texture2D(uCurl, vT).x, B = texture2D(uCurl, vB).x, C = texture2D(uCurl, vUv).x;
        vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); force /= length(force) + 0.0001; force *= curl * C; force.y *= -1.0;
        vec2 velocity = texture2D(uVelocity, vUv).xy + force * dt; gl_FragColor = vec4(clamp(velocity, -1000.0, 1000.0), 0.0, 1.0); }`,
    pressure: `uniform sampler2D uPressure, uDivergence;
      void main () { float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x, T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x; gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0); }`,
    gradient: `uniform sampler2D uPressure, uVelocity;
      void main () { float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x, T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x; gl_FragColor = vec4(texture2D(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0); }`,
    prefilter: `uniform sampler2D uTexture; uniform vec3 curve; uniform float threshold;
      void main () { vec3 c = texture2D(uTexture, vUv).rgb; float br = max(c.r, max(c.g, c.b)), rq = clamp(br - curve.x, 0.0, curve.y); rq = curve.z * rq * rq; gl_FragColor = vec4(c * max(rq, br - threshold) / max(br, 0.0001), 0.0); }`,
    blur: `uniform sampler2D uTexture; uniform float intensity;
      void main () { gl_FragColor = (texture2D(uTexture, vL) + texture2D(uTexture, vR) + texture2D(uTexture, vT) + texture2D(uTexture, vB)) * 0.25 * intensity; }`,
    mask: `uniform sampler2D uTexture; void main () { vec4 c = texture2D(uTexture, vUv); float br = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c.rgb, 1.0 - min(max(br * 20.0, 0.0), 0.8)); }`,
    rays: `uniform sampler2D uTexture; uniform float weight;
      void main () { vec2 coord = vUv, dir = (vUv - 0.5) / 16.0 * 0.3; float decay = 1.0, color = texture2D(uTexture, vUv).a; for (int i = 0; i < 16; i++) { coord -= dir; color += texture2D(uTexture, coord).a * decay * weight; decay *= 0.95; } gl_FragColor = vec4(color * 0.7, 0.0, 0.0, 1.0); }`,
    gauss: `uniform sampler2D uTexture; uniform vec2 dir; void main () { vec4 s = texture2D(uTexture, vUv) * 0.29411764; s += texture2D(uTexture, vUv - dir * 1.33333333) * 0.35294117; s += texture2D(uTexture, vUv + dir * 1.33333333) * 0.35294117; gl_FragColor = s; }`,
    /* look 0 Licht, 1 Tinte, 2 Malfarbe. Ergebnis mit eingerechnetem Alpha */
    display: `uniform sampler2D uTexture, uBloom, uSunrays; uniform vec2 texelSize; uniform float look, shade, glow, clear; uniform vec3 back;
      vec3 gamma (vec3 c) { c = max(c, vec3(0.0)); return max(1.055 * pow(c, vec3(0.416666667)) - 0.055, vec3(0.0)); }
      float amount (vec4 c) { return look > 1.5 ? dot(c.rgb, vec3(0.45, 0.6, 0.4)) + c.a * 0.3 : length(c.rgb); }
      float hash (vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main () {
        vec4 q = texture2D(uTexture, vUv); vec3 c = q.rgb; float a, d = 1.0;
        float dx = amount(texture2D(uTexture, vR)) - amount(texture2D(uTexture, vL)), dy = amount(texture2D(uTexture, vT)) - amount(texture2D(uTexture, vB));
        vec3 n = normalize(vec3(dx, dy, length(texelSize)));
        d = mix(1.0, clamp(n.z + 0.7, 0.7, 1.0), shade);
        if (look < 0.5) { c *= d; if (glow > 0.0) { float s = texture2D(uSunrays, vUv).r; c *= mix(1.0, s, min(1.0, glow)); c += gamma(texture2D(uBloom, vUv).rgb * s) * glow; } c = clamp(c, 0.0, 1.0); a = max(c.r, max(c.g, c.b)); }
        else if (look < 1.5) { vec3 t = exp(-max(c, vec3(0.0))) * mix(1.0, d, 0.5); if (clear < 0.5) { gl_FragColor = vec4(back * t + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0); return; } float m = min(t.r, min(t.g, t.b)); a = 1.0 - m; c = t - m; }
        else { a = clamp(q.a, 0.0, 1.0); float g = clamp((dx * -0.6 + dy * 0.8) * 3.0, -1.0, 1.0) * shade; c = clamp(c * (1.0 + 0.22 * g) + max(g, 0.0) * 0.10 * a, 0.0, a); }
        if (clear < 0.5) { c += back * (1.0 - a) + (hash(gl_FragCoord.xy) - 0.5) / 255.0; a = 1.0; }
        gl_FragColor = vec4(c, a);
      }`
  };
  const params = { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false };
  let okay = null;
  /* Kann der Browser das? Probe mit einem winzigen Bild */
  function ok() { if (okay === null) try { const s = make({ ar: 1, res: 32 }); s.splat(.5, .5, 10, 0, [1, 1, 1], .01, 1, 0); s.step({ curl: 1, diss: 0, vdiss: 0 }); s.free(); okay = true; } catch (e) { console.warn('Fließende Farben', e); okay = false; } return okay; }
  /* ar = Breite durch Höhe, res = Bildpunkte der Farbe an der kürzeren Seite */
  function make({ ar, res }) {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', params); if (!gl) throw new Error('WebGL 2 fehlt');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Gleitkomma-Bilder fehlen');
    const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), size = r => { let w = ar > 1 ? r * ar : r, h = ar > 1 ? r : r / ar; const k = Math.min(1, max / Math.max(w, h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };
    const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, vs = shader(gl.VERTEX_SHADER, VERT), P = {};
    for (const [k, s] of Object.entries(FRAG)) { const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, HEAD + s)); gl.bindAttribLocation(p, 0, 'aPosition'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q] = gl.getUniformLocation(p, q); } P[k] = { p, u }; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
    const probe = (i, f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i, 4, 4, 0, f, gl.HALF_FLOAT, null); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const g = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.deleteFramebuffer(b); gl.deleteTexture(t); return g && [i, f]; };
    const RGBA = probe(gl.RGBA16F, gl.RGBA), RG = probe(gl.RG16F, gl.RG) || RGBA, R = probe(gl.R16F, gl.RED) || RGBA; if (!RGBA) throw new Error('Gleitkomma-Bilder fehlen');
    const fbo = ([w, h], [i, f], filter) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, gl.HALF_FLOAT, null); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); return { t, b, w, h }; };
    const two = (...a) => { const d = { r: fbo(...a), w: fbo(...a), swap() { const q = d.r; d.r = d.w; d.w = q; } }; return d; };
    const vs2 = size(SIM), ds = size(res), dye = two(ds, RGBA, gl.LINEAR), vel = two(vs2, RG, gl.LINEAR), div = fbo(vs2, R, gl.NEAREST), curl = fbo(vs2, R, gl.NEAREST), prs = two(vs2, R, gl.NEAREST); let bloom = null, pyr = [], ray = null;
    /* Programm mit Werten füllen und in out zeichnen; Bilder als {t}, Zahlen, Listen */
    const run = (k, V, out) => { const { p, u } = P[k]; gl.useProgram(p); let n = 0; for (const [q, v] of Object.entries(V)) { const l = u[q]; if (!l) continue; if (v.t) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(l, n++); } else if (typeof v === 'number') gl.uniform1f(l, v); else gl['uniform' + v.length + 'fv'](l, v); } gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.b : null); gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const tx = f => [1 / f.w, 1 / f.h], dt = 1 / 60;
    return {
      canvas, size: ds, get lost() { return gl.isContextLost(); },
      reset() { for (const f of [dye.r, dye.w, vel.r, vel.w, div, curl, prs.r, prs.w]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.b); gl.viewport(0, 0, f.w, f.h); gl.clear(gl.COLOR_BUFFER_BIT); } },
      /* x, y von 0 bis 1 ab oben links; dx, dy Stoß; c Farbe; amt Menge; mode 1 deckt */
      splat(x, y, dx, dy, c, radius, amt, mode) {
        const rr = ar > 1 ? radius * ar : radius, B = { texelSize: tx(vel.r), aspectRatio: ar, point: [x, 1 - y], radius: rr };
        if (dx || dy) { run('splat', { ...B, uTarget: vel.r, mode: 0, color: [dx, -dy, 0, 0] }, vel.w); vel.swap(); }
        if (amt > 0) { run('splat', { ...B, uTarget: dye.r, mode, color: mode ? [...c, Math.min(1, amt)] : [c[0] * amt, c[1] * amt, c[2] * amt, 0] }, dye.w); dye.swap(); }
      },
      step(o) {
        const V = tx(vel.r); run('curl', { texelSize: V, uVelocity: vel.r }, curl); run('vorticity', { texelSize: V, uVelocity: vel.r, uCurl: curl, curl: o.curl, dt }, vel.w); vel.swap();
        run('divergence', { texelSize: V, uVelocity: vel.r }, div); run('scale', { uTexture: prs.r, value: .8 }, prs.w); prs.swap(); for (let i = 0; i < 20; i++) { run('pressure', { texelSize: V, uPressure: prs.r, uDivergence: div }, prs.w); prs.swap(); }
        run('gradient', { texelSize: V, uPressure: prs.r, uVelocity: vel.r }, vel.w); vel.swap(); run('advection', { velTexel: V, uVelocity: vel.r, uSource: vel.r, dt, dissipation: o.vdiss }, vel.w); vel.swap();
        run('advection', { velTexel: V, uVelocity: vel.r, uSource: dye.r, dt, dissipation: o.diss }, dye.w); dye.swap();
      },
      /* Zeichnet den Stand in w × h Punkten auf canvas. Danach im selben Zug kopieren */
      draw(w, h, o) {
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } const glow = o.look === 0 ? o.glow : 0;
        if (glow > 0) {
          if (!ray) { bloom = fbo(size(256), RGBA, gl.LINEAR); for (let i = 1, s = size(256); i <= 8; i++) { s = s.map(v => v >> 1); if (Math.min(...s) < 2) break; pyr.push(fbo(s, RGBA, gl.LINEAR)); } ray = two(size(196), R, gl.LINEAR); }
          const th = .6, kn = th * .7 + .0001; run('prefilter', { uTexture: dye.r, curve: [th - kn, kn * 2, .25 / kn], threshold: th }, bloom); let l = bloom; for (const d of pyr) { run('blur', { texelSize: tx(l), uTexture: l, intensity: 1 }, d); l = d; }
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = pyr.length - 2; i >= 0; i--) { run('blur', { texelSize: tx(l), uTexture: l, intensity: 1 }, pyr[i]); l = pyr[i]; } gl.disable(gl.BLEND); run('blur', { texelSize: tx(l), uTexture: l, intensity: .8 }, bloom);
          run('mask', { uTexture: dye.r }, dye.w); run('rays', { uTexture: dye.w, weight: 1 }, ray.r); run('gauss', { uTexture: ray.r, dir: [1 / ray.r.w, 0] }, ray.w); run('gauss', { uTexture: ray.w, dir: [0, 1 / ray.r.h] }, ray.r);
        }
        const e = 1 / 900; run('display', { uTexture: dye.r, uBloom: bloom || dye.r, uSunrays: ray ? ray.r : dye.r, texelSize: ar > 1 ? [e / ar, e] : [e, e * ar], look: o.look, shade: o.shade, glow, clear: o.clear ? 1 : 0, back: o.back }, null); return canvas;
      },
      /* Warten, bis die Grafikkarte fertig ist */
      sync() { gl.bindFramebuffer(gl.FRAMEBUFFER, vel.r.b); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); },
      free() { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.width = canvas.height = 1; }
    };
  }
  return { ok, make };
})();
