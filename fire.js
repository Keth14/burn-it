'use strict';
// The burning: fire spreading through the fibres on a grid, then drawn with WebGL
// (curling, charring paper plus flames that rise off whatever is alight).
const Fire = (() => { try {
  const W = 720, H = 1280;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const gl = cv.getContext('webgl', { alpha: false, antialias: true, preserveDrawingBuffer: true });
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return null;

  /* ---------- the sheet as a grid of fibres ---------- */
  let gw = 200, gh = 320, heat, age, tough, data, lit = [], burnt = 0;
  let rect = { x: 0, y: 0, w: 1, h: 1 }; // where the sheet sits, 0..1, top-left origin
  const LIFE = 2.6; // seconds a fibre takes from catching to gone
  function noise(x, y, s) {
    const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v;
  }
  function reset() {
    heat = new Float32Array(gw * gh); age = new Float32Array(gw * gh); tough = new Float32Array(gw * gh); data = new Uint8Array(gw * gh * 4);
    lit = []; burnt = 0; shed = [];
    const seed = Math.random() * 100;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, n = .55 * noise(x / 22, y / 22, seed) + .3 * noise(x / 8, y / 8, seed + 1) + .15 * noise(x / 3, y / 3, seed + 2);
      tough[i] = .25 + 3.2 * n * n; // uneven paper gives a ragged edge
      data[i * 4 + 2] = Math.random() * 255; data[i * 4 + 3] = 255;
    }
    dirty = true;
  }
  function catchCell(i) { if (age[i] === 0) { age[i] = .001; lit.push(i); burnt++; } }
  // warm a spot; u,v are 0..1 across the sheet
  function touch(u, v, amount) {
    const cx = Math.round(u * gw), cy = Math.round(v * gh), R = 5;
    let caught = false;
    for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) {
      if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
      const d = Math.hypot(x - cx, y - cy) / R; if (d > 1) continue;
      const i = y * gw + x; if (age[i]) continue;
      heat[i] += amount * (1 - d * .6);
      if (heat[i] >= 1) { catchCell(i); caught = true; }
    }
    dirty = true;
    return caught;
  }
  let dirty = true, carry = 0, shed = [];
  function step(dt) {
    carry = Math.min(.5, carry + dt * 1.7); // burn clock: slow enough to watch the edge travel
    while (carry >= 1 / 60) {
      carry -= 1 / 60;
      const n = lit.length, spread = 1 / 60 * 17;
      for (let k = 0; k < n; k++) {
        const i = lit[k]; age[i] += 1 / 60;
        if (age[i] >= .4 && age[i] < .4 + 1 / 60 && Math.random() < .011) shed.push(i); // this bit turns to ash
        if (age[i] < .06 || age[i] > 1.5) continue;
        const x = i % gw, y = i / gw | 0;
        // flames lick upward, so it climbs faster than it creeps down
        if (y > 0) warm(i - gw, spread * 1.45);
        if (y < gh - 1) warm(i + gw, spread * .85);
        if (x > 0) warm(i - 1, spread);
        if (x < gw - 1) warm(i + 1, spread);
        if (y > 0 && x > 0) warm(i - gw - 1, spread);
        if (y > 0 && x < gw - 1) warm(i - gw + 1, spread);
      }
      dirty = true;
    }
    let w = 0;
    for (const i of lit) if (age[i] < LIFE) lit[w++] = i;
    lit.length = w;
  }
  function warm(j, q) { if (age[j] === 0) { heat[j] += q / tough[j]; if (heat[j] >= 1) catchCell(j); } }

  /* ---------- shaders ---------- */
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    return { p, u: n => n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)) };
  }
  const NOISE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){return .55*noise(p)+.3*noise(p*2.1)+.15*noise(p*4.3);}`;
  const quadV = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0,1);}';

  // the table: dark, warmed by the fire, with the sheet's shadow
  const roomF = NOISE + `varying vec2 uv; uniform vec4 box; uniform float glow,left;
    void main(){
      vec2 q=vec2(uv.x,1.-uv.y);
      vec3 col=vec3(.040,.028,.034)*(1.25-.8*length(q-vec2(.5,.45)));
      col+=vec3(.012)*(fbm(q*vec2(9.,90.))-.5);
      vec2 d=max(abs(q-box.xy-box.zw*.5-vec2(.012,.012))-box.zw*.5,0.);
      col*=1.-.65*left*exp(-length(d*vec2(1.,1.78))*38.);
      col+=vec3(.50,.27,.10)*glow*(.25+exp(-length((q-box.xy-box.zw*.5)*vec2(1.,1.3))*2.2));
      gl_FragColor=vec4(col+(hash(q*913.)-.5)/160.,1.);
    }`;

  const sheetV = `attribute vec2 p; uniform sampler2D burn; uniform vec4 box; uniform vec2 cell; varying vec2 uv; varying float lift; varying vec3 nrm;
    float curl(vec2 at){
      float a=texture2D(burn,at).r*${LIFE.toFixed(1)};
      float g=texture2D(burn,at).g;
      return smoothstep(.0,.9,a)+g*.15;
    }
    void main(){
      uv=p;
      float c=curl(p), dx=curl(p+vec2(cell.x*3.,0.))-curl(p-vec2(cell.x*3.,0.)), dy=curl(p+vec2(0.,cell.y*3.))-curl(p-vec2(0.,cell.y*3.));
      lift=c; nrm=normalize(vec3(-dx*1.3,dy*1.3,1.));
      vec2 q=box.xy+p*box.zw;
      vec2 clip=vec2(q.x*2.-1.,1.-q.y*2.);
      float z=c*.07;
      clip=(clip-vec2(0.,.0))*(1.+z*.35)+vec2(-dx,dy)*.006;
      gl_Position=vec4(clip,0.,1.);
    }`;
  const sheetF = NOISE + `varying vec2 uv; varying float lift; varying vec3 nrm;
    uniform sampler2D burn,face; uniform float time,glow; uniform vec2 aspect;
    void main(){
      vec2 p=uv*aspect;
      vec2 jit=vec2(fbm(p*70.)-.5,fbm(p*70.+19.)-.5)*.022/aspect;
      vec4 b=texture2D(burn,clamp(uv+jit,0.,1.));
      float a=b.r*${LIFE.toFixed(1)}, warm=b.g;
      float frag=fbm(p*120.);
      float gone=.26+.62*fbm(p*48.+7.)+.2*frag;
      if(a>gone) discard;
      vec3 col=texture2D(face,uv).rgb;
      // paper catches the light from the upper left
      vec3 L=normalize(vec3(-.35,.5,.8));
      float lit=.70+.36*max(dot(nrm,L),0.);
      col*=lit*(.93+.06*fbm(p*260.));
      col*=mix(vec3(1.),vec3(1.02,.90,.78),glow);
      // scorch runs ahead of the flame
      float s=clamp(warm*1.25+smoothstep(0.,.06,a),0.,1.);
      col=mix(col,col*vec3(.80,.58,.36),smoothstep(.45,.95,s));
      col=mix(col,vec3(.24,.11,.03),smoothstep(.86,1.,s)*(.7+.3*frag));
      if(a>.001){
        float flick=.75+.25*noise(p*40.+time*9.);
        vec3 char_=vec3(.022,.016,.014)+vec3(.05,.045,.045)*smoothstep(.55,.9,fbm(p*55.));
        col=mix(col,char_,smoothstep(.07,.2,a));
        // a thin white-hot line, orange behind it, a breath of blue at the very front
        float rim=smoothstep(0.,.03,a)*(1.-smoothstep(.07,.17,a));
        col+=vec3(1.7,.72,.14)*rim*flick*(.35+1.2*fbm(p*42.-time*1.1));
        col+=vec3(.10,.07,.55)*smoothstep(0.,.008,a)*(1.-smoothstep(.012,.035,a))*smoothstep(.45,.7,fbm(p*18.));
        // red specks still alive in the black flakes
        float ember=smoothstep(.68,.86,fbm(p*120.+vec2(0.,time*.5)));
        col+=vec3(1.3,.24,.02)*ember*flick*smoothstep(.12,.25,a);
      }
      gl_FragColor=vec4(col,1.);
    }`;

  // flames: each frame the old picture drifts upward, cools and is fed by whatever is alight
  const riseF = NOISE + `varying vec2 uv; uniform sampler2D prev,burn; uniform vec4 box; uniform float time; uniform vec3 finger;
    void main(){
      vec2 q=vec2(uv.x,1.-uv.y);
      float n=fbm(vec2(uv.x*16.,uv.y*11.-time*3.4)), m=fbm(vec2(uv.x*34.+7.,uv.y*26.-time*6.5));
      vec2 from=uv+vec2((n-.5)*.0042+(m-.5)*.0018,-.0028-.0016*n);
      vec4 old=texture2D(prev,from);
      float f=max(old.r-(.050+.085*m*m),0.);
      float smoke=old.g*.984;
      vec2 s=(q-box.xy)/box.zw;
      if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.){
        float a=texture2D(burn,s).r*${LIFE.toFixed(1)};
        float on=step(.004,a)*(1.-smoothstep(.14,.34,a));
        float tongue=smoothstep(.56,.70,fbm(s*vec2(15.,9.)+vec2(sin(time*1.7)*.6,time*.9)));
        // flames flare up here and there, then die back to a bare glowing edge
        float gate=smoothstep(.53,.66,noise(s*vec2(7.,5.)+vec2(time*.9,-time*.7)));
        f=max(f,on*tongue*gate*1.15);
        smoke=max(smoke,on*.22);
      }
      if(finger.z>0.){ // the match under your finger
        vec2 d=(q-finger.xy)*vec2(1.,1.78);
        f=max(f,finger.z*(1.-smoothstep(.006,.022,length(d*vec2(1.3,1.))))*(.7+.5*n));
      }
      gl_FragColor=vec4(f,max(smoke-.002,0.),0.,1.);
    }`;
  const glowF = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
 varying vec2 uv; uniform sampler2D flame;
    void main(){
      vec2 px=vec2(1./360.,1./640.);
      vec4 c=texture2D(flame,uv);
      float f=(c.r*4.+texture2D(flame,uv+px*vec2(1.5,0)).r+texture2D(flame,uv-px*vec2(1.5,0)).r+texture2D(flame,uv+px*vec2(0,1.5)).r+texture2D(flame,uv-px*vec2(0,1.5)).r)/8.;
      float halo=0.;
      for(int i=0;i<8;i++){float a=float(i)*.7854;halo+=texture2D(flame,uv+vec2(cos(a),sin(a))*px*14.).r;}
      halo/=8.;
      // flames cover what is behind them instead of only adding light, so white paper does not burn out
      vec3 hot=mix(vec3(.55,.05,.0),vec3(1.0,.34,.02),smoothstep(.08,.42,f));
      hot=mix(hot,vec3(1.0,.70,.16),smoothstep(.40,.72,f));
      hot=mix(hot,vec3(1.0,.95,.72),smoothstep(.72,.98,f));
      float cover=smoothstep(.03,.55,f)*.82;
      float smoke=c.g*(1.-smoothstep(.02,.2,f));
      vec3 col=hot*cover+vec3(.55,.24,.04)*halo*.7+vec3(.09,.08,.085)*smoke*.6;
      gl_FragColor=vec4(col,clamp(cover+smoke*.45,0.,1.));
    }`;

  let room, sheet, rise, glowP, quad, mesh, meshIdx, meshCount, burnTex, faceTex, flame = [], face = null;
  const texture = (w, h, src, filter = gl.LINEAR) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return t;
  };
  function build() {
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    room = program(quadV, roomF); sheet = program(sheetV, sheetF); rise = program(quadV, riseF); glowP = program(quadV, glowF);
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const nx = 100, ny = 160, pts = [], idx = [];
    for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) pts.push(x / nx, y / ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * (nx + 1) + x; idx.push(i, i + 1, i + nx + 1, i + 1, i + nx + 2, i + nx + 1); }
    mesh = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mesh); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
    meshIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    meshCount = idx.length;
    flame = [0, 1].map(() => { const t = texture(360, 640), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, fb }; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (face) load(face);
  }
  // put a new sheet on the table
  function load(canvas) {
    face = canvas;
    const boxW = 900, boxH = 1400, k = Math.min(boxW / canvas.width, boxH / canvas.height);
    const w = canvas.width * k, h = canvas.height * k;
    rect = { x: (1080 - w) / 2 / 1080, y: (290 + (boxH - h) / 2) / 1920, w: w / 1080, h: h / 1920 };
    gw = 200; gh = Math.round(gw * h / w);
    if (gh > 380) { gh = 380; gw = Math.max(60, Math.round(gh * w / h)); }
    if (gh < 80) gh = 80;
    reset();
    gl.deleteTexture(faceTex); faceTex = texture(0, 0, canvas);
    gl.deleteTexture(burnTex); burnTex = texture(gw, gh);
    for (const f of flame) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  cv.addEventListener('webglcontextlost', e => e.preventDefault());
  cv.addEventListener('webglcontextrestored', build);
  build();

  const bind = (unit, tex, prog, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(prog.u(name), unit); };
  function fill(prog) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const p = gl.getAttribLocation(prog.p, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p);
  }
  function upload() {
    if (!dirty) return; dirty = false;
    for (let i = 0, j = 0; i < age.length; i++, j += 4) { data[j] = Math.min(255, Math.ceil(age[i] / LIFE * 255)); data[j + 1] = Math.min(255, heat[i] * 255); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, burnTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  let flip = 0, owed = 0, glowNow = 0;
  function draw(time, dt, finger) {
    upload();
    const box = [rect.x, rect.y, rect.w, rect.h], t = time % 500;
    glowNow += (Math.min(.75, Math.sqrt(lit.length) / 55) * (.85 + .15 * Math.sin(t * 17) * Math.sin(t * 7)) - glowNow) * .15;
    // flames move at the same speed whatever the frame rate
    owed = Math.min(5, owed + dt * 120);
    gl.disable(gl.BLEND); gl.viewport(0, 0, 360, 640); gl.useProgram(rise.p);
    gl.uniform4fv(rise.u('box'), box); gl.uniform3fv(rise.u('finger'), finger);
    bind(1, burnTex, rise, 'burn');
    while (owed >= 1) {
      owed -= 1; gl.uniform1f(rise.u('time'), t - owed / 120);
      bind(0, flame[flip].t, rise, 'prev'); gl.bindFramebuffer(gl.FRAMEBUFFER, flame[1 - flip].fb); fill(rise); flip = 1 - flip;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.useProgram(room.p); gl.uniform4fv(room.u('box'), box); gl.uniform1f(room.u('glow'), glowNow); gl.uniform1f(room.u('left'), 1 - burnt / age.length); fill(room);

    gl.useProgram(sheet.p);
    gl.uniform4fv(sheet.u('box'), box); gl.uniform2f(sheet.u('cell'), 1 / gw, 1 / gh); gl.uniform1f(sheet.u('time'), t); gl.uniform1f(sheet.u('glow'), glowNow);
    gl.uniform2f(sheet.u('aspect'), rect.w * 1080 / 900, rect.h * 1920 / 900);
    bind(0, burnTex, sheet, 'burn'); bind(1, faceTex, sheet, 'face');
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdx);
    const p = gl.getAttribLocation(sheet.p, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.drawElements(gl.TRIANGLES, meshCount, gl.UNSIGNED_SHORT, 0); gl.disableVertexAttribArray(p);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(glowP.p); bind(0, flame[flip].t, glowP, 'flame'); fill(glowP);
  }
  // random places that are alight now, in 0..1 screen coordinates
  function hotSpots(n) {
    const out = [];
    for (let k = 0; k < n && lit.length; k++) {
      const i = lit[Math.random() * lit.length | 0];
      out.push({ x: rect.x + (i % gw) / gw * rect.w, y: rect.y + (i / gw | 0) / gh * rect.h, age: age[i] });
    }
    return out;
  }
  // fibres that have just turned to ash, in 0..1 screen coordinates
  function ashes() { const out = shed.map(i => ({ x: rect.x + (i % gw) / gw * rect.w, y: rect.y + (i / gw | 0) / gh * rect.h })); shed = []; return out; }
  return {
    canvas: cv, ashes, load, reset: () => load(face), step, touch, draw, hotSpots,
    get rect() { return rect; }, get burning() { return lit.length; }, get progress() { return burnt / age.length; },
    get done() { return burnt / age.length > .995 && !lit.length; }
  };
} catch (err) { console.error(err); window.fireError = String(err.message || err).slice(0, 140); return null; } })();
