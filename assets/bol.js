/*
 * De Yomi-bol: twaalf linten uit het logo, die per onderdeel een andere vorm aannemen.
 *
 * HTML:  <div class="slot" data-bol="bol|stroom|lussen|balken|opbouw|ring" [data-invers]></div>
 * Elk slot reserveert ruimte. Op brede schermen reist één bol van slot naar slot,
 * op smalle schermen tekent elk zichtbaar slot zijn eigen bol.
 */
(() => {
  const SHAPES = { bol: 0, stroom: 1, lussen: 2, balken: 3, opbouw: 4, ring: 5 };
  const slots = [...document.querySelectorAll('[data-bol]')].map((el) => ({
    el, area: el.closest('.vlak, section'), shape: SHAPES[el.dataset.bol], invers: 'invers' in el.dataset ? 1 : 0,
  }));
  if (!slots.length) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'bol-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) { document.documentElement.classList.add('no-gl'); return; }
  document.body.prepend(canvas);

  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPos;     // s langs het lint, v dwars, h dikte
  layout(location=1) in vec3 aNor;     // zelfde lokale assen
  uniform vec2 uRes, uCenter, uTilt;
  uniform float uR, uSpin, uTime, uMix, uBuild, uReach;
  uniform int uFrom, uTo;
  out vec3 vN; out vec3 vA; out float vZ; flat out int vK;
  const float PI = 3.14159265, TAU = 6.2831853, N = 12., HW = PI/N*.7;

  mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0, 0,c,s, 0,-s,c);}
  mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s, 0,1,0, s,0,c);}
  mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0, -s,c,0, 0,0,1);}

  float built(float k){
    float order = mod(k*5., N) / N;
    return smoothstep(order*.45, order*.45 + .55, uBuild);
  }

  // Omwentelingslichaam: straal rho op hoogte y, lint k gedraaid over lon.
  vec3 turn(float rho, float y, float lon){ return vec3(rho*sin(lon), y, rho*cos(lon)); }

  // Alle vormen houden dv x ds naar buiten gericht.
  vec3 surf(int st, float s, float v, float k){
    float t = s*2. - 1., base = k*TAU/N;
    mat3 lean = rz(.5) * rx(.5);
    if (st == 0 || st == 4) {
      float b = st == 0 ? 1. : built(k);
      float phi = (.05 + s*3.04) * mix(.36, 1., b), kap = mix(.3, 1., b);
      float rho = sin(kap*phi)/kap, y = (1. - cos(kap*phi))/kap - 1.;
      float wide = HW * min(1., sin(.05 + s*3.04)/max(rho, .03));
      return lean * turn(rho, y, base + uSpin + t*2.05*b + v*wide);
    }
    if (st == 1) {
      float q = s*2., rho, y, u = 0.;
      if (q < 1.) { float phi = .05 + q*3.0; rho = sin(phi); y = -cos(phi); }
      else {
        u = q - 1.;
        rho = .092 + 1.15*min(1., uReach*.45)*pow(u, 1.7);
        y = .9958 + u*uReach;
        rho += .05*u*sin(u*9. + uTime*2.2 + k*1.7);
      }
      float wide = min(HW, .085*(1.+u)/rho) ;
      if (q < 1.) wide = min(HW, .085/max(rho,.02));
      wide = mix(wide, HW, smoothstep(1., .75, q));
      return rz(-.82) * rx(.38) * turn(rho, y, base + uSpin + min(q,1.)*4.1 + u*1.5 + v*wide) * .92;
    }
    if (st == 2) {
      float a = s*TAU, psi = base + a*2. + uSpin*1.3 + v*HW;
      float R = .8 + .03*sin(uTime*.9 + a*3.), r = .37;
      vec3 q = vec3((R + r*cos(psi))*cos(a), r*sin(psi), (R + r*cos(psi))*sin(a));
      return rz(.42) * rx(.92) * ry(uSpin*.35) * q;
    }
    if (st == 3) {
      float col = floor(k*.5), row = mod(k, 2.);
      float h = .75 + .5*sin(uTime*1.1 + col*1.15 + row*2.4) + .22*sin(uTime*2.3 + k*2.9);
      return rx(.42) * ry(-.62) * vec3((col-2.5)*.36 + v*.135, -.8 + s*(.14 + h), (row-.5)*-.62);
    }
    float ang = base + uSpin*.55 + s*.95;
    float rho = 1.1 + s*.4;
    ang -= v*HW*(.35 + .65*sin(s*PI));
    return vec3(rho*cos(ang), rho*sin(ang), .1*sin(s*PI));
  }

  float thick(int st){ return st == 3 ? .135 : st == 2 ? .035 : .042; }

  vec3 at(float s, float v, float k, float m){
    vec3 a = surf(uFrom, s, v, k);
    return m <= 0. ? a : mix(a, surf(uTo, s, v, k), m);
  }

  void main(){
    float k = float(gl_InstanceID);
    float m = clamp(uMix*1.5 - mod(k*5., N)/N*.5, 0., 1.);
    m = m*m*(3.-2.*m);
    const float e = .003;
    vec3 c = at(aPos.x, aPos.y, k, m);
    vec3 T = normalize(at(aPos.x+e, aPos.y, k, m) - at(aPos.x-e, aPos.y, k, m) + 1e-7);
    vec3 B = normalize(at(aPos.x, aPos.y+.03, k, m) - at(aPos.x, aPos.y-.03, k, m) + 1e-7);
    vec3 O = normalize(cross(B, T));
    B = cross(T, O);
    mat3 look = rx(uTilt.y) * ry(uTilt.x);
    vec3 P = look * (c + O * aPos.z * mix(thick(uFrom), thick(uTo), m));
    vN = look * normalize(T*aNor.x + B*aNor.y + O*aNor.z);
    vA = aPos; vZ = P.z; vK = gl_InstanceID;
    float persp = 1. / (1. - P.z*.2);
    vec2 px = uCenter + vec2(P.x, -P.y) * uR * persp;
    gl_Position = vec4(px/uRes*vec2(2,-2) + vec2(-1,1), -P.z*.12, 1);
  }`;

  const FS = `#version 300 es
  precision highp float;
  in vec3 vN; in vec3 vA; in float vZ; flat in int vK;
  uniform float uInvers, uTime;
  uniform vec3 uGround;
  out vec4 o;
  vec3 lin(vec3 c){return pow(c, vec3(2.2));}
  void main(){
    vec3 n = normalize(vN);
    float s = clamp(vA.x, 0., 1.);
    int c = vK % 3;
    vec3 a, b;
    if (c == 2) { a = vec3(1.,.27,.10); b = vec3(1.,.50,.22); }
    else if (uInvers > .5) { a = c==0 ? vec3(1.) : vec3(.62,.90,1.); b = c==0 ? vec3(.80,.92,1.) : vec3(1.); }
    else { a = c==0 ? vec3(.0,.20,1.) : vec3(.0,.72,1.); b = c==0 ? vec3(.0,.62,1.) : vec3(.0,.24,1.); }
    vec3 base = lin(mix(a, b, smoothstep(.1,.9,s)));

    float d = dot(n, normalize(vec3(-.45,.7,.65)))*.5 + .5;
    vec3 col = base * (.30 + .92*d*d);
    vec3 r = reflect(vec3(0,0,-1), n);
    float box = smoothstep(.45,.56,r.y) * smoothstep(-.8,-.66,r.x) * (1.-smoothstep(.22,.34,r.x));
    float strip = smoothstep(.66,.72,r.x) * (1.-smoothstep(.82,.88,r.x)) * smoothstep(-.7,-.2,r.y);
    col += (box*.42 + strip*.26) * mix(vec3(1.), base, .35);
    col += pow(1. - clamp(abs(n.z),0.,1.), 3.) * base * .9;

    // Lichtpuls: de data die door de linten loopt.
    float p = fract(s*1.25 + uTime*.22 + float(vK)*.417);
    float pulse = exp(-pow((p-.5)*13., 2.)) * (1. - .55*abs(vA.y)) * step(0., vA.z);
    col += pulse * mix(vec3(.55,.8,1.), vec3(1.,.75,.35), c == 2 ? 1. : uInvers*.8) * mix(.75, .45, uInvers);

    if (vA.z < -.5) col *= .42;
    col = mix(col, lin(uGround), clamp(-vZ*.16, 0., .2));
    o = vec4(pow(min(col, 1.), vec3(1./2.2)), 1.);
  }`;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };

  function ribbonMesh() {
    const verts = [], idx = [], ROWS = 150;
    const loop = (s) => {
      const rv = .26, rh = .9, pts = [];
      const arc = (sv, sh, from, to) => {
        for (let i = 0; i <= 4; i++) {
          const a = from + (to - from) * i / 4, c = Math.cos(a), n = Math.sin(a);
          pts.push([s, sv * (1 - rv) + rv * c, sh * (1 - rh) + rh * n, 0, c, n]);
        }
      };
      const flat = (h) => { for (let i = 1; i < 6; i++) pts.push([s, h * (-1 + i / 3) * (1 - rv), h, 0, 0, h]); };
      flat(1); arc(1, 1, Math.PI / 2, 0); arc(1, -1, 0, -Math.PI / 2);
      flat(-1); arc(-1, -1, -Math.PI / 2, -Math.PI); arc(-1, 1, Math.PI, Math.PI / 2);
      return pts;
    };
    const push = (p) => (verts.push(...p), verts.length / 6 - 1);
    const rows = [];
    for (let i = 0; i <= ROWS; i++) rows.push(loop(i / ROWS).map(push));
    const n = rows[0].length;
    for (let i = 0; i < ROWS; i++) for (let j = 0; j < n; j++) {
      const a = rows[i][j], b = rows[i][(j + 1) % n], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % n];
      idx.push(a, b, c, b, d, c);
    }
    for (const [s, dir] of [[0, -1], [1, 1]]) {
      const c = push([s, 0, 0, dir, 0, 0]);
      const rim = loop(s).map((p) => push([p[0], p[1], p[2], dir, 0, 0]));
      rim.forEach((a, i) => idx.push(c, a, rim[(i + 1) % n]));
    }
    return [verts, idx];
  }

  const upload = ([verts, idx]) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vao, count: idx.length };
  };

  let U, ribbon;
  function init() {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    U = new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(prog, k)) });
    ribbon = upload(ribbonMesh());
    gl.enable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
  }
  try { init(); } catch (err) {
    console.error(err); canvas.remove(); document.documentElement.classList.add('no-gl'); return;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 900px)');
  const steps = [...document.querySelectorAll('[data-stap]')];
  let paused = calm.matches, spin = 4.3, time = 0, intro = calm.matches || scrollY > 80 ? 1 : 0, push = 0, tx = 0, ty = 0, gx = 0, gy = 0, lastY = scrollY, last = 0, W = 0, H = 0, raf = 0;

  const clamp = (x) => Math.min(1, Math.max(0, x));
  const mix = (a, b, t) => a + (b - a) * t;

  function resize() {
    W = document.documentElement.clientWidth; H = canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    wake();
  }

  const place = (slot) => {
    const b = slot.el.getBoundingClientRect();
    const size = Math.min(b.width, b.height);
    // Op smalle schermen moet ook de instroom binnen het slot passen.
    const tight = !wide.matches && slot.shape === SHAPES.stroom;
    return { ...slot, x: b.left + b.width / 2 - (tight ? size * .13 : 0), y: b.top + b.height / 2 + (tight ? size * .13 : 0), h: b.height,
      r: size * (tight ? .3 : slot.el.dataset.maat || .39) };
  };

  function buildProgress() {
    if (!steps.length) return 1;
    const line = H * .62;
    let done = 0;
    for (const step of steps) {
      const b = step.getBoundingClientRect();
      done += clamp((line - b.top) / b.height);
    }
    return clamp(done / steps.length * 1.05);
  }

  function scene() {
    const P = slots.map(place), out = [];
    const visible = (p) => p.y + p.h > 0 && p.y - p.h < H;
    const single = (p) => {
      if (!visible(p)) return;
      const a = p.area.getBoundingClientRect();
      out.push({ ...p, to: p.shape, t: 0, top: a.top, bottom: a.bottom });
    };
    const near = (p, q) => wide.matches && p && q && p.invers === q.invers && q.y - p.y < H * 1.25 && p.y < H / 2 - 1;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[i + 1];
      if (near(P[i - 1], a) && a.y > H / 2) continue;
      if (near(a, b) && b.y > H / 2) {
        const raw = clamp((H / 2 - a.y) / (b.y - a.y));
        const u = clamp((raw - .12) / .76), t = calm.matches ? Math.round(u) : u, e = t * t * (3 - 2 * t);
        out.push({ ...a, x: mix(a.x, b.x, e), y: mix(a.y, b.y, raw), r: mix(a.r, b.r, e), to: b.shape, t, top: 0, bottom: H });
      } else if (!near(a, b)) single(a);
    }
    return out;
  }

  const GROUNDS = [[.91, .945, 1], [0, .278, 1]];

  function draw() {
    const k = canvas.width / W;
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform2f(U.uTilt, gx, gy);
    gl.uniform1f(U.uSpin, spin);
    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uReach, wide.matches ? 2.6 : 1.25);
    gl.bindVertexArray(ribbon.vao);
    const list = scene();
    for (const s of list) {
      const top = Math.max(0, s.top), bottom = Math.min(H, s.bottom);
      if (bottom <= top) continue;
      gl.scissor(0, Math.round((H - bottom) * k), canvas.width, Math.round((bottom - top) * k));
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const opening = intro < 1 && s.el === slots[0].el && s.shape === SHAPES.bol;
      gl.uniform2f(U.uCenter, s.x, s.y);
      gl.uniform1f(U.uR, s.r);
      gl.uniform1f(U.uMix, s.t);
      gl.uniform1f(U.uBuild, opening ? 1 - Math.pow(1 - intro, 3) : buildProgress());
      gl.uniform1f(U.uInvers, s.invers);
      gl.uniform3fv(U.uGround, GROUNDS[s.invers]);
      gl.uniform1i(U.uFrom, opening ? SHAPES.opbouw : s.shape);
      gl.uniform1i(U.uTo, s.to);
      gl.drawElementsInstanced(gl.TRIANGLES, ribbon.count, gl.UNSIGNED_SHORT, 0, 12);
    }
    return list.length;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) {
      push = Math.max(-9, Math.min(9, push + (scrollY - lastY) * .0022));
      time += dt * (1 + Math.min(2, Math.abs(push) * .3));
      intro = Math.min(1, intro + dt / 2.2);
    } else intro = 1;
    lastY = scrollY;
    push *= Math.exp(-dt * 1.6);
    gx += (tx - gx) * Math.min(1, dt * 5); gy += (ty - gy) * Math.min(1, dt * 5);
    spin += dt * ((paused ? 0 : .62) + push);
    const shown = draw();
    if (shown && !document.hidden && (!paused || Math.abs(push) > .01)) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  addEventListener('resize', resize);
  addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 1; });
  canvas.addEventListener('webglcontextrestored', () => { init(); raf = 0; resize(); });

  addEventListener('pointermove', (e) => {
    if (paused || e.pointerType === 'touch') return;
    tx = (e.clientX / W - .5) * .7; ty = (e.clientY / H - .5) * .5;
  }, { passive: true });

  for (const { el } of slots) {
    let x = null;
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; x = e.clientX; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (x === null) return;
      push = Math.max(-9, Math.min(9, push + (e.clientX - x) * .035));
      x = e.clientX; wake();
    });
    for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => { x = null; });
  }

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'bol-toggle';
  const label = () => { toggle.textContent = paused ? 'Laat weer draaien' : 'Zet beweging stil'; };
  toggle.addEventListener('click', () => { paused = !paused; push = 0; label(); wake(); });
  calm.addEventListener('change', () => { paused = calm.matches; label(); wake(); });
  label();
  slots[0].el.append(toggle);

  resize();
})();
