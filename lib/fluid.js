/* Strömungsrechnung auf der Grafikkarte, nach „WebGL Fluid Simulation“ von Pavel Dobryakov.
   https://github.com/PavelDoGreat/WebGL-Fluid-Simulation, MIT License, Copyright (c) 2017 Pavel Dobryakov. Voller Lizenztext in lizenzen.txt.
   Geändert für dieses Programm: feste Zeitschritte, damit dieselben Eingaben immer dasselbe Bild ergeben; Farbe und Strömung mit getrennter
   Auflösung nachrechenbar; drei Arten von Farbe (Licht, Tinte, Malfarbe); durchsichtiger Grund; Rauch, Nebel, Wolken, Regen, Schnee und Feuer mit
   Auftrieb, Wind, offenem Rand und eigener Zeichnung; ohne Oberfläche, Werbung und Bilddateien. */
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
  /* Zufall ohne Sinus, damit alle Grafikkarten dasselbe Muster zeigen */
  const NOISE = `uniform vec3 pal[6]; uniform float np;
    float h1 (vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vn (vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float fbm (vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * vn(p); p = vec3(1.6 * p.x + 1.2 * p.y, -1.2 * p.x + 1.6 * p.y, p.z * 1.5) + 17.3; a *= 0.5; } return s; }
    vec3 ramp (float t) { t = clamp(t, 0.0, 1.0) * (np - 1.0); vec3 c = pal[0]; for (int i = 1; i < 6; i++) if (float(i) < np) c = mix(c, pal[i], smoothstep(float(i) - 1.0, float(i), t)); return c; }\n`;
  /* Programme für Rauch und Wetter: RGB Farbe mal Dichte, Alpha Dichte. Der Rand ist offen */
  const GAS = {
    puff: `uniform sampler2D uTarget; uniform float aspectRatio, radius, cap; uniform vec4 color; uniform vec2 point;
      void main () { vec2 p = vUv - point; p.x *= aspectRatio; vec4 b = texture2D(uTarget, vUv); gl_FragColor = b + exp(-dot(p, p) / radius) * color * clamp(1.0 - b.a / cap, 0.0, 1.0); }`,
    force: `uniform sampler2D uVelocity, uHeat; uniform vec2 dir, asp; uniform float buoy, turb, time, seed, dt, soft;
      void main () { vec2 p = vUv * asp, f = vec2(0.0); float h = min(texture2D(uHeat, vUv).x, 2.5);
        for (int i = 0; i < 4; i++) { float k = 5.0 + 5.5 * float(i), a = seed * 1.7 + 2.39 * float(i) + 0.4, w = dot(p, vec2(cos(a), sin(a))) * k - time * (0.7 + 0.45 * float(i)) + seed * float(i + 1); f += vec2(-sin(a), cos(a)) * sin(w + 1.3 * sin(w * 0.37 + time * 0.6)); }
        gl_FragColor = vec4(clamp(mix(texture2D(uVelocity, vUv).xy, 0.25 * (texture2D(uVelocity, vL).xy + texture2D(uVelocity, vR).xy + texture2D(uVelocity, vT).xy + texture2D(uVelocity, vB).xy), soft) + dt * (dir * buoy * h + f * turb), -1000.0, 1000.0), 0.0, 1.0); }`,
    gdiv: `uniform sampler2D uVelocity; void main () { gl_FragColor = vec4(0.5 * (texture2D(uVelocity, vR).x - texture2D(uVelocity, vL).x + texture2D(uVelocity, vT).y - texture2D(uVelocity, vB).y), 0.0, 0.0, 1.0); }`,
    gprs: `uniform sampler2D uPressure, uDivergence;
      void main () { float L = vL.x < 0.0 ? 0.0 : texture2D(uPressure, vL).x, R = vR.x > 1.0 ? 0.0 : texture2D(uPressure, vR).x, T = vT.y > 1.0 ? 0.0 : texture2D(uPressure, vT).x, B = vB.y < 0.0 ? 0.0 : texture2D(uPressure, vB).x; gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0); }`,
    ggrad: `uniform sampler2D uPressure, uVelocity;
      void main () { float L = vL.x < 0.0 ? 0.0 : texture2D(uPressure, vL).x, R = vR.x > 1.0 ? 0.0 : texture2D(uPressure, vR).x, T = vT.y > 1.0 ? 0.0 : texture2D(uPressure, vT).x, B = vB.y < 0.0 ? 0.0 : texture2D(uPressure, vB).x; gl_FragColor = vec4(0.5 * (vec2(L - R, B - T)) + texture2D(uVelocity, vUv).xy, 0.0, 1.0); }`,
    gadv: `uniform sampler2D uVelocity, uSource; uniform vec2 velTexel, wind; uniform float dt, dissipation, cool, open;
      void main () { vec2 q = vUv - dt * (texture2D(uVelocity, vUv).xy + wind) * velTexel; vec4 c = texture2D(uSource, q) / (1.0 + dissipation * dt); if (cool > 0.0) c *= max(0.0, c.a - cool * dt) / max(c.a, 0.0001);
        if (open > 0.5) { vec2 e = smoothstep(vec2(-0.004), vec2(0.0), q) * smoothstep(vec2(-0.004), vec2(0.0), 1.0 - q); c *= e.x * e.y; } gl_FragColor = c; }`,
    /* Fluss von oben: Strömung um Hindernisse (uMask 1 = fest), Wellen als schwingende Oberfläche, Schaum in den Wirbeln */
    rforce: `uniform sampler2D uVelocity, uMask; uniform vec2 flow, asp; uniform float turb, time, seed, dt, soft;
      void main () { vec2 p = vUv * asp, f = vec2(0.0), v = texture2D(uVelocity, vUv).xy; for (int i = 0; i < 4; i++) { float k = 6.0 + 7.0 * float(i), a = seed * 1.7 + 2.39 * float(i) + 0.4, w = dot(p - flow * time / 128.0, vec2(cos(a), sin(a))) * k + time * 0.5 + seed * float(i + 1); f += vec2(-sin(a), cos(a)) * sin(w + 1.3 * sin(w * 0.37)); }
        v = mix(v, 0.25 * (texture2D(uVelocity, vL).xy + texture2D(uVelocity, vR).xy + texture2D(uVelocity, vT).xy + texture2D(uVelocity, vB).xy), soft); v += dt * ((flow - v) * 0.9 + f * turb); float m = 1.0 - smoothstep(0.35, 0.65, texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).x); gl_FragColor = vec4(clamp(v, -600.0, 600.0) * m, 0.0, 1.0); }`,
    rprs: `uniform sampler2D uPressure, uDivergence, uMask; float S (vec2 u) { return texture2D(uMask, vec2(u.x, 1.0 - u.y)).x; }
      void main () { float C = texture2D(uPressure, vUv).x, L = vL.x < 0.0 ? 0.0 : S(vL) > 0.5 ? C : texture2D(uPressure, vL).x, R = vR.x > 1.0 ? 0.0 : S(vR) > 0.5 ? C : texture2D(uPressure, vR).x, T = vT.y > 1.0 ? 0.0 : S(vT) > 0.5 ? C : texture2D(uPressure, vT).x, B = vB.y < 0.0 ? 0.0 : S(vB) > 0.5 ? C : texture2D(uPressure, vB).x; gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0); }`,
    wave: `uniform sampler2D uTexture, uVelocity, uMask; uniform vec2 asp, velTexel; uniform float dt, time, seed, rough;
      void main () { vec2 v = texture2D(uVelocity, vUv).xy, d = dt * v * velTexel, q = vUv - d; vec2 c = texture2D(uTexture, q).xy; float m = texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).x;
        float l = 0.25 * (texture2D(uTexture, vL - d).x + texture2D(uTexture, vR - d).x + texture2D(uTexture, vT - d).x + texture2D(uTexture, vB - d).x) - c.x; float w = dt * 60.0, a = c.y + w * (0.55 * l - 0.006 * c.x);
        a += w * rough * 0.016 * (vn(vec3(vUv * asp * 26.0, time * 5.0 + seed)) + vn(vec3(vUv * asp * 47.0 + 5.0, time * 8.0 + seed)) - 1.0) * (0.25 + length(v) * 0.018); a += w * smoothstep(0.05, 0.4, m) * (1.0 - smoothstep(0.4, 0.8, m)) * (vn(vec3(vUv * asp * 14.0, time * 4.0)) - 0.42) * length(v) * 0.0016; a *= 0.985; gl_FragColor = vec4(clamp((c.x + w * a) * 0.997, -2.0, 2.0) * (1.0 - smoothstep(0.6, 0.9, m)), a, 0.0, 1.0); }`,
    ring: `uniform sampler2D uTarget; uniform vec2 point; uniform float aspectRatio, radius, amount; void main () { vec2 p = vUv - point; p.x *= aspectRatio; gl_FragColor = texture2D(uTarget, vUv) + vec4(0.0, exp(-dot(p, p) / radius) * amount, 0.0, 0.0); }`,
    rfoam: `uniform sampler2D uTexture, uVelocity, uMask; uniform vec2 velTexel; uniform float amt, dt; uniform vec3 color;
      void main () { vec2 e = velTexel * 1.5; float c = texture2D(uVelocity, vUv + vec2(e.x, 0.0)).y - texture2D(uVelocity, vUv - vec2(e.x, 0.0)).y - texture2D(uVelocity, vUv + vec2(0.0, e.y)).x + texture2D(uVelocity, vUv - vec2(0.0, e.y)).x; float m = texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).x; vec4 q = texture2D(uTexture, vUv);
        float g = max(0.0, abs(c) - 15.0) * 0.035 * amt * dt * clamp(1.0 - q.a / 1.6, 0.0, 1.0); gl_FragColor = (q + vec4(color, 1.0) * g) * (1.0 - smoothstep(0.5, 0.8, m)); }`,
    rshow: `uniform sampler2D uTexture, uVelocity, uWave, uMask; uniform vec2 asp; uniform float shade, clear, time, seed; uniform vec3 back; uniform vec2 flow;
      float two (vec2 p, vec2 v, float k, float per) { float a = fract(time / per), b = fract(time / per + 0.5), w = abs(2.0 * a - 1.0); vec2 o = v * per; float x = vn(vec3((p - o * (a - 0.5)) * k, seed + floor(time / per) * 3.7)), y = vn(vec3((p - o * (b - 0.5)) * k + 31.0, seed + floor(time / per + 0.5) * 3.7)); return mix(x, y, w); }
      float hoehe (vec2 u, vec2 v) { vec2 p = u * asp; return texture2D(uWave, u).x * 0.9 + two(p, v, 13.0, 1.4) * 0.40 + two(p + 3.0, v, 34.0, 1.0) * 0.13 + two(p + 7.0, v, 75.0, 0.7) * 0.05; }
      float netz (vec2 p, vec2 v) { float a = 1.0 - abs(two(p, v * 0.55, 9.0, 1.7) * 2.0 - 1.0), b = 1.0 - abs(two(p + 13.0, v * 0.55, 13.0, 1.5) * 2.0 - 1.0); return pow(clamp(a * b * 1.06, 0.0, 1.0), 7.0); }
      void main () { vec2 p = vUv * asp, v = texture2D(uVelocity, vUv).xy / 128.0; float e = 0.0045, sp = length(v); vec2 ex = vec2(e, 0.0) / asp, ey = vec2(0.0, e) / asp; vec2 g = vec2(hoehe(vUv + ex, v) - hoehe(vUv - ex, v), hoehe(vUv + ey, v) - hoehe(vUv - ey, v)) / (2.0 * e);
        vec3 n = normalize(vec3(-g * 0.030, 1.0)); vec2 q = p + n.xy * 0.16; float h = texture2D(uWave, vUv).x;
        float bed = fbm(vec3(q * 3.2, seed + 3.0)), st = vn(vec3(q * 17.0 + 8.0 * bed, seed)) * 0.6 + vn(vec3(q * 38.0, seed + 5.0)) * 0.4; vec3 tief = pal[5], hell = pal[0]; float dp = clamp(0.30 + (bed - 0.5) * 1.5 + (st - 0.5) * 0.30 - h * 0.25, 0.0, 1.0);
        vec3 k = mix(tief, hell, dp * 0.75); k += hell * netz(q, v) * 0.62 * shade; vec3 L = normalize(vec3(-0.45, 0.62, 0.66)), R = reflect(vec3(0.0, 0.0, -1.0), n); float sl = 1.0 - n.z, sky = smoothstep(-0.55, 0.75, n.y * 0.9 - n.x * 0.5);
        k = mix(k, mix(tief * 0.75, vec3(0.86, 0.94, 1.0), sky), clamp(0.16 + sl * 1.5, 0.0, 0.5) * shade); float sun = pow(max(dot(R, L), 0.0), 38.0); k += vec3(1.0, 0.98, 0.92) * sun * 0.9 * shade;
        vec4 c = texture2D(uTexture, vUv); float fo = max(c.a, 0.0), br = two(p, v, 26.0, 1.0) * 0.6 + two(p + 5.0, v, 60.0, 0.8) * 0.4, f = smoothstep(0.62, 1.02, br * 0.95 + min(fo, 1.2) * 0.46) * smoothstep(0.05, 0.5, fo); k = mix(k, clamp(c.rgb / max(fo, 0.001), 0.0, 1.0), f * 0.9);
        float m = 1.0 - smoothstep(0.40, 0.60, texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).x), a = m * (clear > 0.5 ? clamp(0.80 + sl + sun + f, 0.0, 1.0) : 1.0); k = clamp(k, 0.0, 1.0); gl_FragColor = clear > 0.5 ? vec4(k * a, a) : vec4(mix(back, k, a) + (h1(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0, 1.0); }`,
    /* Nebel und Wolken wachsen überall nach: kind 0 Dunst, 1 Nebel, 2 Wolken */
    field: `uniform sampler2D uTexture; uniform vec2 asp, off; uniform float kind, cover, evo, seed, rate;
      void main () { vec2 p = vUv * asp - off; vec3 z = vec3(seed * 13.7, seed * 7.1, evo + seed); float d, u = fbm(vec3(p * 1.1, evo * 0.5) + z.yxz + 40.0);
        if (kind < 0.5) { d = 0.35 + 0.9 * fbm(vec3(p * vec2(1.1, 2.0), evo) + z); d *= mix(1.25, 0.45, vUv.y) * cover; }
        else if (kind < 1.5) { vec2 w = vec2(fbm(vec3(p * 1.7, evo) + z), fbm(vec3(p * 1.7 + 9.0, evo) + z)) - 0.5; float n = fbm(vec3(p * vec2(1.3, 3.0) + w * 1.3, evo) + z); d = (smoothstep(0.32, 0.78, n) * 2.3 + 0.12) * mix(1.5, 0.25, smoothstep(0.0, 1.0, vUv.y)) * cover; }
        else { vec2 w = vec2(fbm(vec3(p * 2.6, evo) + z), fbm(vec3(p * 2.6 + 9.0, evo) + z)) - 0.5; vec3 q = vec3((p + w * 0.16) * vec2(1.7, 2.5), evo) + z; float n = fbm(q), b = 0.0, k = 0.5; vec3 g = q * 2.7 + 5.0;
          for (int i = 0; i < 5; i++) { b += k * (1.0 - abs(vn(g) * 2.0 - 1.0)); g = vec3(1.7 * g.x + 1.1 * g.y, -1.1 * g.x + 1.7 * g.y, g.z * 1.3) + 11.7; k *= 0.5; } b = 1.0 - b;
          float e = 0.63 - 0.13 * cover, m = n + (0.42 - b) * 0.34; d = smoothstep(e, e + 0.26, m); d = d * (0.5 + 2.4 * smoothstep(0.75, 0.15, b)) + smoothstep(e - 0.07, e + 0.12, m) * 0.18; }
        d = max(d, 0.0); gl_FragColor = mix(texture2D(uTexture, vUv), vec4(ramp((u - 0.28) * 2.2) * d, d), max(rate, smoothstep(0.035, 0.0, min(min(vUv.x, 1.0 - vUv.x) * asp.x, min(vUv.y, 1.0 - vUv.y) * asp.y)))); }`,
    /* kind 0 Schwaden, 1 Wolken, 2 Feuer; drop 1 Regen, 2 Schnee */
    gshow: `uniform sampler2D uTexture, uVelocity; uniform vec2 asp, fall; uniform float kind, dens, shade, clear, sky, drop, amt, time, px, seed; uniform vec3 back, dark;
      float den (vec2 u) { return max(texture2D(uTexture, u).a, 0.0); }
      float rain (vec2 p) { float r = 0.0; vec2 s = vec2(fall.y, -fall.x);
        for (int i = 0; i < 6; i++) { float z = float(i) / 5.0, sc = mix(11.0, 46.0, z), rows = mix(2.1, 6.5, z), sp = mix(2.7, 1.5, z) * length(fall); vec2 f = fall / max(length(fall), 0.001), g = vec2(dot(p, vec2(f.y, -f.x)) * sc + z * 7.7, (dot(p, f) - sp * time) * rows); float id = floor(g.x), k = h1(vec3(id, float(i) * 3.0, seed)); g.y += k * 29.0; float h = h1(vec3(id, floor(g.y), float(i) + seed)); vec2 q = fract(g);
          float w = max(mix(0.0021, 0.0011, z), px * 0.8) * sc, x = abs(q.x - 0.15 - 0.7 * h1(vec3(id, floor(g.y) + 0.5, 9.0))), l = 0.35 + 0.6 * k; r = max(r, step(h, amt * 0.5) * smoothstep(w, w * 0.2, x) * smoothstep(1.0 - l, 0.97, q.y) * smoothstep(1.0, 0.975, q.y) * mix(0.75, 0.28, z)); }
        return r; }
      float snow (vec2 p) { float r = 0.0, v = max(length(fall), 0.001); vec2 f = fall / v;
        for (int i = 0; i < 7; i++) { float z = float(i) / 6.0, sc = mix(4.0, 21.0, z); vec2 g = vec2(dot(p, vec2(f.y, -f.x)), dot(p, f) - mix(0.34, 0.12, z) * v * time); g.x += 0.022 * sin(time * (0.9 + 0.3 * z) + g.y * 5.0 + float(i) * 2.1); g = g * sc + float(i) * 3.7; vec2 c = floor(g); float h = h1(vec3(c, float(i) + seed)); vec2 o = vec2(h1(vec3(c, 3.3 + seed)), h1(vec3(c, 7.7 + seed))) * 0.6 + 0.2; float R = max(mix(0.075, 0.15, z) * (0.5 + 0.8 * h1(vec3(c, 5.5))), px * sc * 1.2), d = length(fract(g) - o); r = max(r, step(h, amt * 0.55) * smoothstep(R, R * mix(0.15, 0.5, z), d) * mix(0.95, 0.5, z)); }
        return r; }
      void main () { vec4 q = texture2D(uTexture, vUv); float n = max(q.a, 0.0), a = 1.0 - exp(-n * dens); vec3 c = clamp(q.rgb / max(n, 0.0005), 0.0, 1.0);
        if (kind > 1.5) { float t = n * dens; c = ramp(0.08 + t * 0.62); a = smoothstep(0.04, 0.55, t); c = min(c * (1.0 + 0.25 * smoothstep(1.0, 2.0, t)), 1.0); }
        else { float s = 0.0; vec2 L = vec2(-0.5, 0.86) / asp; for (int i = 1; i <= 9; i++) { float k = float(i); s += den(vUv + L * (0.0022 * k * k + 0.002 * k)) * (0.5 + 0.12 * k); }
          float lit = exp(-s * mix(0.10, 0.075, kind) * dens), e = 0.0035, g = (den(vUv - vec2(e, 0.0) / asp) - den(vUv + vec2(e, 0.0) / asp)) * -0.6 + (den(vUv + vec2(0.0, e) / asp) - den(vUv - vec2(0.0, e) / asp)) * -0.8; lit = clamp(lit + clamp(g * 0.18, -0.16, 0.16) * kind + 0.12 * kind, 0.0, 1.0); c *= mix(vec3(1.0), mix(dark, vec3(1.0), lit), shade); }
        vec3 o = c * a;
        if (drop > 0.5) { vec2 v = texture2D(uVelocity, vUv).xy, p = vUv * asp - v * min(0.0007, 0.1 / max(length(v), 1.0)) * smoothstep(10.0, 60.0, length(v)); float r = drop < 1.5 ? rain(p) : snow(p); o = o * (1.0 - r) + pal[0] * r; a = a + r * (1.0 - a); }
        if (clear < 0.5) { float y = 1.0 - vUv.y; vec3 b = mix(back, mix(back, vec3(1.0), 0.72), sky * y * sqrt(y)); o += b * (1.0 - a) + (h1(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0; a = 1.0; }
        gl_FragColor = vec4(o, a); }`
  };
  const params = { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false };
  let okay = null;
  /* Kann der Browser das? Probe mit einem winzigen Bild */
  function ok() { if (okay === null) try { const s = make({ ar: 1, res: 32 }); s.splat(.5, .5, 10, 0, [1, 1, 1], .01, 1, 0); s.step({ curl: 1, diss: 0, vdiss: 0 }); s.free(); okay = true; } catch (e) { console.warn('Fließende Farben', e); okay = false; } return okay; }
  /* ar = Breite durch Höhe, res = Bildpunkte der Farbe an der kürzeren Seite */
  function make({ ar, res, gas, mask, fein = 1 }) {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', params); if (!gl) throw new Error('WebGL 2 fehlt');
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Gleitkomma-Bilder fehlen');
    const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), size = r => { let w = ar > 1 ? r * ar : r, h = ar > 1 ? r : r / ar; const k = Math.min(1, max / Math.max(w, h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };
    const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, vs = shader(gl.VERTEX_SHADER, VERT), P = {};
    for (const [k, s] of Object.entries(gas ? { scale: FRAG.scale, curl: FRAG.curl, vorticity: FRAG.vorticity, ...GAS } : FRAG)) { const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, HEAD + (/^(field|gshow|wave|rshow)$/.test(k) ? NOISE : '') + s)); gl.bindAttribLocation(p, 0, 'aPosition'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q] = gl.getUniformLocation(p, q); } P[k] = { p, u }; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
    const probe = (i, f) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, i, 4, 4, 0, f, gl.HALF_FLOAT, null); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const g = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.deleteFramebuffer(b); gl.deleteTexture(t); return g && [i, f]; };
    const RGBA = probe(gl.RGBA16F, gl.RGBA), RG = probe(gl.RG16F, gl.RG) || RGBA, R = probe(gl.R16F, gl.RED) || RGBA; if (!RGBA) throw new Error('Gleitkomma-Bilder fehlen');
    const fbo = ([w, h], [i, f], filter) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, gl.HALF_FLOAT, null); const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); return { t, b, w, h }; };
    const two = (...a) => { const d = { r: fbo(...a), w: fbo(...a), swap() { const q = d.r; d.r = d.w; d.w = q; } }; return d; };
    const vs2 = size(SIM), ds = size(res), dye = two(size(Math.max(Math.min(res, 192), res * fein)), RGBA, gl.LINEAR), vel = two(vs2, RG, gl.LINEAR), div = fbo(vs2, R, gl.NEAREST), curl = fbo(vs2, R, gl.NEAREST), prs = two(vs2, R, gl.NEAREST), heat = gas ? two(vs2, R, gl.LINEAR) : null, asp = ar > 1 ? [ar, 1] : [1, 1 / ar]; let bloom = null, pyr = [], ray = null;
    let wave = null, stein = null; const weich = ({ w, h, d }) => { let A = Float32Array.from(d, v => v * 255), B = new Float32Array(w * h); for (let k = 0; k < 2; k++) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; B[i] = (A[i] * 4 + (A[x ? i - 1 : i] + A[x < w - 1 ? i + 1 : i] + A[y ? i - w : i] + A[y < h - 1 ? i + w : i]) * 2 + A[(y ? i - w : i) - (x ? 1 : 0)] + A[(y ? i - w : i) + (x < w - 1 ? 1 : 0)] + A[(y < h - 1 ? i + w : i) - (x ? 1 : 0)] + A[(y < h - 1 ? i + w : i) + (x < w - 1 ? 1 : 0)]) / 16; } [A, B] = [B, A]; } return Uint8Array.from(A, v => Math.round(v)); }; const fluss = () => { if (wave) return; wave = two(size(256), RG, gl.LINEAR); const t = gl.createTexture(), m = mask || { w: 1, h: 1, d: new Uint8Array(1) }; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.w, m.h, 0, gl.RED, gl.UNSIGNED_BYTE, weich(m)); stein = { t }; };
    /* Programm mit Werten füllen und in out zeichnen; Bilder als {t}, Zahlen, Listen */
    const run = (k, V, out) => { const { p, u } = P[k]; gl.useProgram(p); let n = 0; for (const [q, v] of Object.entries(V)) { const l = u[q]; if (!l) continue; if (v.t) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(l, n++); } else if (typeof v === 'number') gl.uniform1f(l, v); else if (q === 'pal[0]') gl.uniform3fv(l, v); else gl['uniform' + v.length + 'fv'](l, v); } gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.b : null); gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const tx = f => [1 / f.w, 1 / f.h], dt = 1 / 60;
    return {
      canvas, size: ds, get lost() { return gl.isContextLost(); },
      reset() { for (const f of [dye.r, dye.w, vel.r, vel.w, div, curl, prs.r, prs.w, ...(heat ? [heat.r, heat.w] : []), ...(wave ? [wave.r, wave.w] : [])]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.b); gl.viewport(0, 0, f.w, f.h); gl.clear(gl.COLOR_BUFFER_BIT); } },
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
      /* Schwaden dazugeben: c Farbe, amt Dichte, warm Auftrieb, dx, dy Stoß */
      puff(x, y, dx, dy, c, radius, amt, warm) {
        const B = { texelSize: tx(vel.r), aspectRatio: ar, point: [x, 1 - y], radius: ar > 1 ? radius * ar : radius, cap: 3 };
        if (dx || dy) { run('puff', { ...B, uTarget: vel.r, cap: 1e6, color: [dx, -dy, 0, 0] }, vel.w); vel.swap(); }
        if (amt > 0) { run('puff', { ...B, uTarget: dye.r, color: [c[0] * amt, c[1] * amt, c[2] * amt, amt] }, dye.w); dye.swap(); }
        if (warm > 0) { run('puff', { ...B, uTarget: heat.r, cap: 1e6, color: [warm, 0, 0, 0] }, heat.w); heat.swap(); }
      },
      /* Ein Schritt mit Auftrieb und Wind. wind in Gitterfeldern je Sekunde, 128 sind die kürzere Seite */
      gasStep(o) {
        const V = tx(vel.r), A = { velTexel: V, dt, wind: o.wind }; run('curl', { texelSize: V, uVelocity: vel.r }, curl); run('vorticity', { texelSize: V, uVelocity: vel.r, uCurl: curl, curl: o.curl, dt }, vel.w); vel.swap();
        run('force', { texelSize: V, soft: o.soft, uVelocity: vel.r, uHeat: heat.r, asp, dt, dir: o.dir, buoy: o.buoy, turb: o.turb, time: o.time, seed: o.seed }, vel.w); vel.swap();
        run('gdiv', { texelSize: V, uVelocity: vel.r }, div); run('scale', { uTexture: prs.r, value: .8 }, prs.w); prs.swap(); for (let i = 0; i < 20; i++) { run('gprs', { texelSize: V, uPressure: prs.r, uDivergence: div }, prs.w); prs.swap(); }
        run('ggrad', { texelSize: V, uPressure: prs.r, uVelocity: vel.r }, vel.w); vel.swap(); run('gadv', { ...A, uVelocity: vel.r, uSource: vel.r, dissipation: o.vdiss, cool: 0, open: 0 }, vel.w); vel.swap();
        run('gadv', { ...A, uVelocity: vel.r, uSource: heat.r, dissipation: o.hdiss, cool: 0, open: 1 }, heat.w); heat.swap(); run('gadv', { ...A, uVelocity: vel.r, uSource: dye.r, dissipation: o.diss, cool: o.cool, open: o.field ? 0 : 1 }, dye.w); dye.swap();
      },
      /* Ein Schritt Fluss: flow in Gitterfeldern je Sekunde */
      flussStep(o) {
        fluss(); const V = tx(vel.r), A = { velTexel: V, dt, wind: [0, 0] }; run('curl', { texelSize: V, uVelocity: vel.r }, curl); run('vorticity', { texelSize: V, uVelocity: vel.r, uCurl: curl, curl: o.curl, dt }, vel.w); vel.swap();
        run('rforce', { texelSize: V, uVelocity: vel.r, uMask: stein, flow: o.flow, asp, turb: o.turb, time: o.time, seed: o.seed, dt, soft: .06 }, vel.w); vel.swap(); run('gdiv', { texelSize: V, uVelocity: vel.r }, div); run('scale', { uTexture: prs.r, value: .95 }, prs.w); prs.swap(); for (let i = 0; i < 30; i++) { run('rprs', { texelSize: V, uPressure: prs.r, uDivergence: div, uMask: stein }, prs.w); prs.swap(); }
        run('ggrad', { texelSize: V, uPressure: prs.r, uVelocity: vel.r }, vel.w); vel.swap(); run('gadv', { ...A, uVelocity: vel.r, uSource: vel.r, dissipation: 0, cool: 0, open: 0 }, vel.w); vel.swap();
        run('gadv', { ...A, uVelocity: vel.r, uSource: dye.r, dissipation: o.diss, cool: 0, open: 1 }, dye.w); dye.swap(); run('rfoam', { uTexture: dye.r, uVelocity: vel.r, uMask: stein, velTexel: V, amt: o.foam, dt, color: [1, 1, 1] }, dye.w); dye.swap();
        run('wave', { texelSize: tx(wave.r), uTexture: wave.r, uVelocity: vel.r, uMask: stein, asp, velTexel: V, dt, time: o.time, seed: o.seed, rough: o.rough, 'pal[0]': o.pal, np: 2 }, wave.w); wave.swap();
      },
      ring(x, y, radius, amount) { fluss(); run('ring', { uTarget: wave.r, point: [x, 1 - y], aspectRatio: ar, radius: ar > 1 ? radius * ar : radius, amount }, wave.w); wave.swap(); },
      flussDraw(w, h, o) { fluss(); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } run('rshow', { ...o, uTexture: dye.r, uVelocity: vel.r, uWave: wave.r, uMask: stein, asp, 'pal[0]': o.pal, np: o.pal.length / 3 }, null); return canvas; },
      /* Nebel oder Wolken nachwachsen lassen, rate 1 setzt den ganzen Himmel */
      grow(o) { run('field', { ...o, uTexture: dye.r, asp, 'pal[0]': o.pal, np: o.pal.length / 3 }, dye.w); dye.swap(); },
      gasDraw(w, h, o) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } run('gshow', { ...o, uTexture: dye.r, uVelocity: vel.r, asp, px: 1 / Math.min(w, h), 'pal[0]': o.pal, np: o.pal.length / 3 }, null); return canvas; },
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
