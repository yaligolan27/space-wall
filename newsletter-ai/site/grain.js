// The stage of "השבוע בבינה": one WebGL canvas behind the whole issue. A story's form is a cloud of grains that comes out
// of noise the way an image model makes a picture: every grain has a place in the form, and what is added to it is noise
// that shrinks step by step. How much noise stays at the end says how sure the story is (issue.js sets it).
// The canvas also paints the ground (each story is a poster in one flat colour, and two posters meet in a halftone edge),
// and opens it in dots over the article's picture, which is an ordinary <img> under the canvas.
(function (root) {
  const VS = `
precision highp float;
attribute vec3 aP; attribute vec4 aD; attribute vec3 aM; attribute vec4 aR;
uniform vec2 uRes, uPtr; uniform vec3 uC; uniform mat3 uRot;
uniform vec4 uKeep, uDisc; uniform float uT, uSig, uJit, uLit, uMode, uDpr, uGrain, uPh, uCut, uAll, uPtrR;
uniform vec3 uInk0, uInk1, uLit0, uLit1, uPal[8];
varying vec3 vC; varying float vS;
float h1(float n) { return fract(sin(n) * 43758.5453123); }
vec2 g2(vec2 s, float k) {
  float a = h1(s.x * 913.7 + k * 7.31 + 1.7), b = h1(s.y * 577.3 + k * 3.97 + 9.2);
  return sqrt(-2. * log(max(a, 1e-4))) * vec2(cos(6.2831853 * b), sin(6.2831853 * b));
}
void main() {
  float ord = aD.y, near = smoothstep(ord - .06, ord, uLit), on = step(ord, uLit) * step(1e-5, uLit);
  vec3 q = aP;
  if (uMode > 1.5) { float a = uT * aM.z, c = cos(a), s = sin(a); vec2 r = aP.xy - aM.xy; q.xy = aM.xy + vec2(c * r.x - s * r.y, s * r.x + c * r.y); }
  else q += uMode > .5 ? aM * (1. - near) : aM * sin(uT * 1.7 + aD.z * 6.2831853);
  q = uRot * q;
  float pz = 1. / max(.2, 1. - q.z * .24);
  vec2 px = uC.xy + q.xy * vec2(1., -1.) * uC.z * pz;
  // the noise: a new draw every step, gliding from one to the next, never thinner on the way
  float k = mod(floor(uPh), 512.), f = fract(uPh), s = f * f * (3. - 2. * f);
  vec2 n = (g2(aR.xy, k) * (1. - s) + g2(aR.xy, k + 1.) * s) / sqrt(s * s + (1. - s) * (1. - s));
  px += n * uJit * uC.z;
  if (uSig > .001) { px += n * uSig * uRes.y; px = mix(px, mod(px + 20., uRes + 40.) - 20., step(.04, uSig)); }
  if (uPtrR > 0.) { vec2 d = px - uPtr; float l = length(d); px += d / max(l, 1.) * uPtrR * .55 * exp(-l * l / (uPtrR * uPtrR)) + n * 14. * exp(-l * l / (uPtrR * uPtrR)); }
  float flow = aD.w > .5 ? pow(fract(aD.z - uT * .16 * aD.w), 7.) : 0.;
  float below = step(uCut, px.y);
  float lit = max(on * step(aD.w, .5), step(.32, flow));
  vC = mix(mix(uInk0, uInk1, below), mix(uLit0, uLit1, below), lit);
  if (aD.w < -.5) vC = uPal[int(-aD.w - .5)];              // a grain in its topic's colour (the cover)
  float sz = aD.x * uGrain * mix(1., pz, .8) * (1. + .5 * lit + 1.1 * flow) * uAll;
  sz *= 1. - uKeep.w * smoothstep(uKeep.x, uKeep.y, uKeep.z > .5 ? px.x : px.y);   // no grain on the words
  sz *= 1. - uDisc.w * smoothstep(uDisc.z - 2., uDisc.z, distance(px, uDisc.xy));         // and in the disc, none outside it
  vS = sz * uDpr;
  gl_Position = vec4(px / uRes * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  gl_PointSize = aD.x > 0. ? max(vS, 1.) + 1. : 0.;
  if (aD.x <= 0.) gl_Position = vec4(9., 9., 9., 1.);
}`;
  const FS = `
precision mediump float;
varying vec3 vC; varying float vS;
void main() {
  float d = length(gl_PointCoord - .5) * (max(vS, 1.) + 1.);
  float a = clamp(vS * .5 + .5 - d, 0., 1.) * min(1., vS);
  gl_FragColor = vec4(vC * a, a);
}`;
  const QV = 'attribute vec2 aQ; void main() { gl_Position = vec4(aQ, 0., 1.); }';
  const QF = `
precision highp float;
uniform vec2 uRes; uniform float uDpr, uCut, uEdge, uCell; uniform vec3 uG0, uG1; uniform vec4 uHole, uFade, uMini; uniform vec2 uTop;
float dots(vec2 p, float cell, float cover) {              // a halftone screen at 45 degrees: 1 where the dot of that cover is
  vec2 q = mat2(.7071, -.7071, .7071, .7071) * p / cell, g = fract(q) - .5;
  float r = sqrt(clamp(cover, 0., 1.)) * .74, aa = .75 / (cell * uDpr);
  return cover <= 0. ? 0. : smoothstep(r + aa, r - aa, length(g));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 col = mix(uG0, uG1, dots(p, uCell, clamp((p.y - uCut) / uEdge + .5, 0., 1.)));
  float a = 1.;
  if (uHole.z > 0.) {
    float open = clamp((uHole.z - distance(p, uHole.xy)) / uHole.w, 0., 1.);
    float along = uFade.z > .5 ? p.x : p.y;
    open *= (1. - smoothstep(uFade.x, uFade.y, uFade.w > .5 ? -along : along)) * smoothstep(uTop.x, uTop.y, p.y);
    a = 1. - dots(p, uCell, open);
  }
  float m = clamp(uMini.z - distance(p, uMini.xy) + .5, 0., 1.) * uMini.w;
  a = max(a, m);
  gl_FragColor = vec4(col * a, a);
}`;
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  root.Grain = function (canvas, N) {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const prog = (v, f) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
      gl.linkProgram(p); const u = {}, a = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(p, i).name; a[n] = gl.getAttribLocation(p, n); }
      return { p, u, a };
    };
    let P, Q, B, last = null, W = 1, H = 1, dpr = 1;
    const rnd = new Float32Array(N * 4); for (let i = 0; i < rnd.length; i++) rnd[i] = Math.random();
    const buf = (d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); return b; };
    function init() {
      P = prog(VS, FS); Q = prog(QV, QF);
      B = { q: buf(new Float32Array([-1, -1, 3, -1, -1, 3])), r: buf(rnd), p: buf(new Float32Array(N * 3)), d: buf(new Float32Array(N * 4)), m: buf(new Float32Array(N * 3)) };
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (last) put(last);
    }
    function put(form) {
      last = form;
      for (const [k, d] of [['p', form.p], ['d', form.d], ['m', form.m]]) { gl.bindBuffer(gl.ARRAY_BUFFER, B[k]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); }
    }
    const at = (loc, b, n) => { if (loc == null || loc < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
    init();
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', init);
    return {
      N, put, hex,
      size(w, h, d) { W = w; H = h; dpr = d; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); },
      draw(s) {
        if (gl.isContextLost()) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(Q.p); at(Q.a.aQ, B.q, 2);
        gl.uniform2f(Q.u.uRes, W, H); gl.uniform1f(Q.u.uDpr, dpr); gl.uniform1f(Q.u.uCut, s.cut); gl.uniform1f(Q.u.uEdge, s.edge); gl.uniform1f(Q.u.uCell, s.cell);
        gl.uniform3fv(Q.u.uG0, s.up[0]); gl.uniform3fv(Q.u.uG1, s.down[0]);
        gl.uniform4fv(Q.u.uHole, s.hole); gl.uniform4fv(Q.u.uFade, s.fade); gl.uniform4fv(Q.u.uMini, s.mini); gl.uniform2f(Q.u.uTop, s.top[0], s.top[1]);
        gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
        if (s.all <= 0) return;
        const u = P.u; gl.useProgram(P.p); at(P.a.aP, B.p, 3); at(P.a.aD, B.d, 4); at(P.a.aM, B.m, 3); at(P.a.aR, B.r, 4);
        gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uPtr, s.ptr[0], s.ptr[1]); gl.uniform1f(u.uPtrR, s.ptr[2]); gl.uniform4fv(u.uKeep, s.keep); gl.uniform4fv(u.uDisc, s.disc); gl.uniform3f(u.uC, s.x, s.y, s.scale);
        const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), cx = Math.cos(s.pitch), sx = Math.sin(s.pitch);
        gl.uniformMatrix3fv(u.uRot, false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);
        for (const [k, v] of [['uT', s.t % 3600], ['uSig', s.sig], ['uJit', s.jit], ['uLit', s.lit], ['uMode', s.mode], ['uDpr', dpr], ['uGrain', s.grain], ['uPh', s.phase % 512], ['uCut', s.cut], ['uAll', s.all]]) gl.uniform1f(u[k], v);
        gl.uniform3fv(u.uInk0, s.up[1]); gl.uniform3fv(u.uLit0, s.up[2]); gl.uniform3fv(u.uInk1, s.down[1]); gl.uniform3fv(u.uLit1, s.down[2]); if (s.pal) gl.uniform3fv(u['uPal[0]'], s.pal);
        gl.drawArrays(gl.POINTS, 0, N);
      },
    };
  };
})(window);
