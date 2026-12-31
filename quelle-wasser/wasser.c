/* Rechenkern für lib/wasser.js: Wasser mit freier Oberfläche nach dem FLIP-Verfahren, eigene Umsetzung für YugoArt.
   Übersetzen: siehe wasser-bauen.sh. Zwei Fassungen, mit und ohne 128-Bit-Rechenwerk, beide ergeben dieselben Zahlen.
   Längen in Gitterfeldern, y zeigt nach unten. Alles in einfacher Genauigkeit und ohne Winkelfunktionen, damit jeder Browser gleich rechnet. */
typedef float v4 __attribute__((vector_size(16), aligned(4)));
typedef int i4 __attribute__((vector_size(16), aligned(4)));
#define API __attribute__((visibility("default")))
#define CAP 30000
#define CELLS 46000
#define FINE 150000
#define MASK 380000
#define M 2
#define REST 4.f
#define D .56f
static float x[CAP + 4], y[CAP + 4], a[CAP + 4], b[CAP + 4], f[CAP + 4], r[CAP + 4], t[CAP + 4];
static float u[CELLS], v[CELLS], pu[CELLS], pv[CELLS], du[CELLS], dv[CELLS], den[CELLS], s[CELLS], co[CELLS], bi[CELLS], sd[MASK];
static unsigned char typ[CELLS];
static int first[FINE], cl[CAP], ord[CAP], L[CELLS];
static int N, nx, ny, gw, gh, mw, mh, tub; static float W, H, mk; static long long w = 1;
static inline float cf(float q, float l, float h) { return q < l ? l : q > h ? h : q; }
static inline int ci(int q, int l, int h) { return q < l ? l : q > h ? h : q; }
static inline float ab(float q) { return __builtin_fabsf(q); }
static inline float wu(float q) { return __builtin_sqrtf(q); }
API float *feld(int i) { float *A[] = { x, y, a, b, f, r, sd }; return A[i]; }
API int zahl(void) { return N; }
static float wall(float X, float Y) {
  if (!mw) return 99; X = cf(X * mk - .5f, 0, mw - 1.001f); Y = cf(Y * mk - .5f, 0, mh - 1.001f); int i = X, j = Y; float p = X - i, q = Y - j, *S = sd + j * mw + i;
  return (S[0] * (1 - p) + S[1] * p) * (1 - q) + (S[mw] * (1 - p) + S[mw + 1] * p) * q;
}
API void neu(float W0, float H0, int nx0, int ny0, int gw0, int gh0, int mw0, int mh0, int tub0) {
  W = W0; H = H0; nx = nx0; ny = ny0; gw = gw0; gh = gh0; mw = mw0; mh = mh0; tub = tub0; mk = mw / W; N = 0; w = 1;
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { float X = i - M + .5f, Y = j - M + .5f; int k = j * nx + i, out = X < 0 || Y < 0 || X > W || Y > H; den[k] = 0; s[k] = !i || !j || i == nx - 1 || j == ny - 1 ? 0 : out ? !tub : mw && wall(X, Y) < 0 ? 0 : 1; }
}
static void kill(int i) { int n = --N; x[i] = x[n]; y[i] = y[n]; a[i] = a[n]; b[i] = b[n]; f[i] = f[n]; r[i] = r[n]; }
/* Ist alles voll, läuft unten so viel ab, wie oben dazukommt */
static void abfluss(void) { int q = 0; for (int k = 0; k < 24; k++) { w = (w * 16807 + 11) % 2147483647; int i = w % N; if (!k || y[i] > y[q]) q = i; } kill(q); }
API int add(float X, float Y, float vx, float vy, float rnd, float foam) {
  if (!(X >= .1f && Y >= .1f && X <= W - .1f && Y <= H - .1f) || wall(X, Y) < .1f || den[(int)(Y + M) * nx + (int)(X + M)] > REST * 1.9f) return 0;
  if (N >= CAP) abfluss(); int i = N++; x[i] = X; y[i] = Y; a[i] = vx; b[i] = vy; f[i] = foam; r[i] = rnd; return 1;
}
API void push(float X, float Y, float vx, float vy, float R) { for (int i = 0; i < N; i++) { float d = ((x[i] - X) * (x[i] - X) + (y[i] - Y) * (y[i] - Y)) / (R * R); if (d < 1) { float k = (1 - d) * .8f; a[i] += (vx - a[i]) * k; b[i] += (vy - b[i]) * k; } } }
/* Teilchen bewegen, an Wänden abgleiten */
static void move(float dt, float g) {
  const float e = .22f;
  for (int i = 0; i < N; i++) {
    float A = a[i], B = b[i] + g * dt, X = x[i], Y = y[i], sp = wu(A * A + B * B), mx = 420; if (sp > mx) { A *= mx / sp; B *= mx / sp; }
    int k = ci((int)__builtin_ceilf(sp * dt / .7f), 1, 6); float h = dt / k;
    for (int q = 0; q < k; q++) {
      X += A * h; Y += B * h;
      if (mw) { float d = wall(X, Y); if (d < e) { float n = wall(X + .3f, Y) - wall(X - .3f, Y), m = wall(X, Y + .3f) - wall(X, Y - .3f), l = wu(n * n + m * m); if (l > 0) { n /= l; m /= l; } X += n * (e - d); Y += m * (e - d); float vn = A * n + B * m; if (vn < 0) { A -= n * vn * 1.05f; B -= m * vn * 1.05f; } } }
      if (tub) { if (X < e) { X = e; A = ab(A) * .05f; } if (X > W - e) { X = W - e; A = -ab(A) * .05f; } if (Y > H - e) { Y = H - e; B = -ab(B) * .05f; } if (Y < e) { Y = e; B = 0; } }
    }
    x[i] = X; y[i] = Y; a[i] = A; b[i] = B; if (!(X > -1.6f && Y > -1.6f && X < W + 1.6f && Y < H + 1.6f)) { kill(i); i--; }
  }
}
/* Teilchen nach ihrem Platz ordnen: Nachbarn liegen danach auch im Speicher nebeneinander */
static void sort(void) {
  const float q = 1 / D; const int n = gw * gh; for (int i = 0; i <= n; i++) first[i] = 0;
  for (int i = 0; i < N; i++) first[cl[i] = ci((int)((x[i] + M) * q), 0, gw - 1) + gw * ci((int)((y[i] + M) * q), 0, gh - 1)]++;
  int S = 0; for (int i = 0; i <= n; i++) { S += first[i]; first[i] = S; } for (int i = N - 1; i >= 0; i--) ord[--first[cl[i]]] = i;
  float *A[] = { x, y, a, b, f, r }; for (int k = 0; k < 6; k++) { float *p = A[k]; for (int i = 0; i < N; i++) t[i] = p[ord[i]]; __builtin_memcpy(p, t, N * 4); }
}
/* Zu nahe Teilchen auseinanderschieben, damit das Wasser sein Volumen behält */
static void part(void) {
  sort(); for (int i = N; i < N + 4; i++) x[i] = y[i] = 1e6f;
  for (int cy = 0; cy < gh; cy++) for (int cx = 0; cx < gw; cx++) { const int c0 = first[cy * gw + cx], c1 = first[cy * gw + cx + 1]; if (c0 == c1) continue; const int l = cx ? cx - 1 : 0, h = cx < gw - 1 ? cx + 2 : gw, j0 = cy ? cy - 1 : 0, j1 = cy < gh - 1 ? cy + 1 : cy;
    for (int i = c0; i < c1; i++) for (int j = j0; j <= j1; j++) for (int m = first[j * gw + l], e = first[j * gw + h]; m < e; m += 4) {
      v4 X = *(v4 *)(x + m), Y = *(v4 *)(y + m), dx = X - x[i], dy = Y - y[i], d2 = dx * dx + dy * dy; i4 in = (d2 < D * D) & (d2 > 0) & ((i4){ 0, 1, 2, 3 } < e - m);
      if (!(in[0] | in[1] | in[2] | in[3])) continue; v4 d = { wu(d2[0]), wu(d2[1]), wu(d2[2]), wu(d2[3]) }, k = (v4)((i4)(.5f * (D - d) / d) & in); dx *= k; dy *= k; *(v4 *)(x + m) = X + dx; *(v4 *)(y + m) = Y + dy; x[i] -= dx[0] + dx[1] + dx[2] + dx[3]; y[i] -= dy[0] + dy[1] + dy[2] + dy[3]; } }
}
#define ECKEN(P, Q) int I = P, J = Q, k = J * nx + I; float p = P - I, q = Q - J, w0 = (1 - p) * (1 - q), w1 = p * (1 - q), w2 = (1 - p) * q, w3 = p * q;
#define DAZU(F, V) F[k] += w0 * (V); F[k + 1] += w1 * (V); F[k + nx] += w2 * (V); F[k + nx + 1] += w3 * (V);
#define HOL(F) (w0 * F[k] + w1 * F[k + 1] + w2 * F[k + nx] + w3 * F[k + nx + 1])
#define VERSATZ 2
#define ZELLE(Z) { const int l = Z, k = L[l]; const float p = (bi[l] - (u[k + 1] - u[k] + v[k + nx] - v[k])) * co[l]; u[k] -= s[k - 1] * p; u[k + 1] += s[k + 1] * p; v[k] -= s[k - nx] * p; v[k + nx] += s[k + nx] * p; }
static void grid(float flip, float dt, float foam) {
  const int n = nx * ny; for (int k = 0; k < n; k++) { u[k] = v[k] = du[k] = dv[k] = den[k] = 0; typ[k] = 0; }
  for (int i = 0; i < N; i++) {
    const float X = cf(x[i] + M, 1.01f, nx - 2.01f), Y = cf(y[i] + M, 1.01f, ny - 2.01f), P = X - .5f, Q = Y - .5f, A = a[i], B = b[i]; typ[(int)Y * nx + (int)X] = 1;
    { ECKEN(X, Q) DAZU(u, A) DAZU(du, 1.f) } { ECKEN(P, Y) DAZU(v, B) DAZU(dv, 1.f) } { ECKEN(P, Q) DAZU(den, 1.f) }
  }
  for (int k = 0; k < n; k++) { if (du[k] > 0) u[k] /= du[k]; if (dv[k] > 0) v[k] /= dv[k]; if (!s[k] || (k && !s[k - 1])) u[k] = 0; if (!s[k] || (k >= nx && !s[k - nx])) v[k] = 0; pu[k] = u[k]; pv[k] = v[k]; du[k] = du[k] > 0; dv[k] = dv[k] > 0; }
  int m = 0; for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) { int k = j * nx + i; if (typ[k] && s[k]) { float S = s[k - 1] + s[k + 1] + s[k - nx] + s[k + nx]; if (S > 0) { L[m] = k; co[m] = 1.88f / S; bi[m++] = den[k] > REST ? (den[k] - REST) * 5 : 0; } } }
  /* Mehrere Durchgänge laufen versetzt nebeneinander: jeder folgt dem vorigen mit mehr als einer Zeile Abstand, das Ergebnis ist genau dasselbe wie nacheinander */
  int g = 1; for (int z = 0, e = 0; z < m; z++) { while (e < m && L[e] <= L[z] + nx) e++; if (e - z > g) g = e - z; }
  for (int it = 0; it < 34; it += VERSATZ) { const int e = m + g * (VERSATZ - 1); for (int z = 0; z < e; z++) if (z >= g * (VERSATZ - 1) && z < m) for (int c = 0; c < VERSATZ; c++) ZELLE(z - c * g) else for (int c = 0; c < VERSATZ; c++) { const int o = z - c * g; if (o >= 0 && o < m) ZELLE(o) } }
  for (int i = 0; i < N; i++) {
    const float X = cf(x[i] + M, 1.01f, nx - 2.01f), Y = cf(y[i] + M, 1.01f, ny - 2.01f), P = X - .5f, Q = Y - .5f, oa = a[i], ob = b[i];
    { ECKEN(X, Q) w0 *= du[k]; w1 *= du[k + 1]; w2 *= du[k + nx]; w3 *= du[k + nx + 1]; float g = w0 + w1 + w2 + w3; if (g > 0) { float pic = HOL(u) / g, o = HOL(pu) / g; a[i] = (1 - flip) * pic + flip * (oa + pic - o); } }
    { ECKEN(P, Y) w0 *= dv[k]; w1 *= dv[k + 1]; w2 *= dv[k + nx]; w3 *= dv[k + nx + 1]; float g = w0 + w1 + w2 + w3; if (g > 0) { float pic = HOL(v) / g, o = HOL(pv) / g; b[i] = (1 - flip) * pic + flip * (ob + pic - o); } }
    /* Schaum entsteht, wo schnelles Wasser hart gebremst wird und Luft dazukommt */
    const float hit = wu((a[i] - oa) * (a[i] - oa) + (b[i] - ob) * (b[i] - ob)) - 28, air = 1 - cf(den[(int)Y * nx + (int)X] / (REST * .9f), 0, 1), sp = wu(a[i] * a[i] + b[i] * b[i]) - 90;
    f[i] = cf(f[i] + foam * ((hit > 0 ? hit : 0) * .0026f + air * (sp > 0 ? sp : 0) * .00012f) - f[i] * dt * 1.8f, 0, 1);
  }
}
API void halb(float dt, float g, float flip, float foam) { move(dt, g); part(); move(0, 0); grid(flip, dt, foam); }
