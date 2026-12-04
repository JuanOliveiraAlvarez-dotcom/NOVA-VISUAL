// NOVA VISUAL — núcleo de cristal líquido (WebGL).
//
// Un único objeto 3D representa la marca: un núcleo líquido que respira,
// rodeado por los tres aros del símbolo NOVA. Detrás, la palabra NOVA.
// El cristal no usa los materiales «transmission» de three.js (que exigen
// un segundo render de la escena): un shader propio calcula la refracción
// contra el plano del fondo de forma analítica, con aberración cromática,
// reflejos de estudio, fresnel e iridiscencia de película fina. Así es
// barato incluso en móviles.
//
// API: createNova({ canvas, quality, reduced }) → { layout, setScroll, setTint, pulse, setActive, dispose }

import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Points,
  IcosahedronGeometry, TorusGeometry, PlaneGeometry, BufferGeometry, BufferAttribute,
  ShaderMaterial, CanvasTexture, Vector2, Vector3, Color, Quaternion, AdditiveBlending, NoColorSpace
} from '../vendor/three.custom.min.js?v=20261204b';

const CAM_Z = 10, FOV = 30, PLANE_Z = -4.5;
const TINTS = {
  hielo: ['#8fdcff', '#c3a8ff'],
  agua: ['#58b2ff', '#7fe7ff'],
  aurora: ['#b9a0ff', '#ff9ad5']
};

// ---------------------------------------------------------------- GLSL
const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

// Fondo común (plano y refracción): palabra NOVA, vetas de luz y halo del material.
const BACKDROP = /* glsl */`
uniform sampler2D uTex;
uniform vec2 uPlane;
uniform vec3 uTint;
uniform vec3 uTint2;
uniform vec2 uGlowPos;
uniform float uGlow;
uniform float uText;
uniform float uGlowK;
vec3 backdrop(vec2 p, float gain, float gk, float blur){
  vec2 uv=p/uPlane+.5;
  vec4 t=texture2D(uTex,uv,blur);
  vec2 d=p-uGlowPos;
  float g=exp(-dot(d,d)*.16*uGlowK);
  float g2=exp(-dot(d-vec2(1.2,-.8),d-vec2(1.2,-.8))*.35*uGlowK);
  vec3 c=vec3(.0196,.0235,.0314);
  c+=(uTint*g*.55+uTint2*g2*.12)*uGlow*gk;
  c+=mix(vec3(.16,.18,.21),vec3(.05,.06,.075),1.-uv.y)*t.r*uText*gain;
  c+=uTint*t.g*.22*gain*(.4+uText*.6);
  return c;
}`;

const BACK_VERT = /* glsl */`
varying vec2 vP;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xy;gl_Position=projectionMatrix*viewMatrix*w;}`;
const BACK_FRAG = /* glsl */`
precision highp float;
${BACKDROP}
varying vec2 vP;
void main(){gl_FragColor=vec4(backdrop(vP,1.,1.,0.),1.);}`;

const BLOB_VERT = /* glsl */`
uniform float uTime;
uniform float uAmp;
uniform float uFreq;
uniform vec3 uPtr;
uniform float uPtrAmt;
uniform float uPulse;
varying vec3 vPos;
varying vec3 vNrm;
varying float vN;
${NOISE}
float field(vec3 n){
  float t=uTime*.22;
  float a=snoise(n*uFreq+vec3(t,t*.7,-t*.4));
  float b=snoise(n*uFreq*1.9-vec3(t*.8,-t,t*.5))*.22;
  float bulge=pow(max(dot(n,uPtr),0.),6.)*uPtrAmt*.22;
  float wave=sin(dot(n,uPtr)*9.-uTime*7.)*uPulse*.05;
  return (a+b)*uAmp+bulge+wave;
}
vec3 disp(vec3 n){return n*(1.+field(n));}
void main(){
  vec3 n=normalize(position);
  vec3 p=disp(n);
  vec3 tt=normalize(cross(n,abs(n.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.)));
  vec3 bb=normalize(cross(n,tt));
  float e=.012;
  vec3 p1=disp(normalize(n+tt*e));
  vec3 p2=disp(normalize(n+bb*e));
  vec3 nn=normalize(cross(p1-p,p2-p));
  if(dot(nn,n)<0.)nn=-nn;
  vN=field(n);
  vec4 w=modelMatrix*vec4(p,1.);
  vPos=w.xyz;
  vNrm=normalize(mat3(modelMatrix)*nn);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const RING_VERT = /* glsl */`
varying vec3 vPos;
varying vec3 vNrm;
varying float vN;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vPos=w.xyz;vNrm=normalize(mat3(modelMatrix)*normal);vN=uv.x*2.;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const GLASS_FRAG = /* glsl */`
precision highp float;
${BACKDROP}
uniform float uTime;
uniform vec3 uLight;
uniform float uIor;
uniform float uBend;
uniform float uIrid;
uniform float uGain;
uniform float uBlur;
varying vec3 vPos;
varying vec3 vNrm;
varying float vN;
vec3 env(vec3 r){
  float top=smoothstep(.3,.95,r.y)*smoothstep(1.,.2,abs(r.x));
  float key=pow(max(dot(r,uLight),0.),48.)*3.2+pow(max(dot(r,uLight),0.),6.)*.25;
  float sl=smoothstep(.55,.98,-r.x)*smoothstep(.75,0.,abs(r.y-.1));
  float sr=smoothstep(.6,.98,r.x)*smoothstep(.8,0.,abs(r.y+.15));
  float fl=smoothstep(.1,.9,-r.y);
  return vec3(.92,.96,1.)*top*.85+vec3(1.)*key+vec3(.8,.86,.95)*sl*.7+uTint*sr*1.5+uTint2*fl*.18;
}
vec2 hitPlane(vec3 dir){float t=(${PLANE_Z.toFixed(2)}-vPos.z)/min(dir.z,-.05);return vPos.xy+dir.xy*t;}
void main(){
  vec3 V=normalize(vPos-cameraPosition);
  vec3 N=normalize(vNrm);
  if(!gl_FrontFacing)N=-N;
  float c=clamp(dot(-V,N),0.,1.);
  vec3 rr=refract(V,N,1./(uIor-.02));
  vec3 rg=refract(V,N,1./uIor);
  vec3 rb=refract(V,N,1./(uIor+.025));
  vec3 refr;
  refr.r=backdrop(hitPlane(normalize(mix(V,rr,uBend))),uGain,.32,uBlur).r;
  refr.g=backdrop(hitPlane(normalize(mix(V,rg,uBend))),uGain,.32,uBlur).g;
  refr.b=backdrop(hitPlane(normalize(mix(V,rb,uBend))),uGain,.32,uBlur).b;
  float F=mix(.04,1.,pow(1.-c,3.2));
  vec3 refl=env(reflect(V,N));
  vec3 film=.5+.5*cos(6.2832*(vN*1.4+c*1.6+uTime*.05+vec3(0.,.33,.67)));
  vec3 body=refr*mix(vec3(1.),uTint,.14)*(1.-F*.85);
  body+=uTint*pow(c,3.)*.05;
  vec3 col=body+refl*F+film*pow(1.-c,2.)*uIrid*.42;
  col+=pow(1.-c,7.)*uTint*.6;
  gl_FragColor=vec4(col,1.);
}`;

const DUST_VERT = /* glsl */`
uniform float uTime;
uniform float uSize;
attribute vec4 aSeed;
varying float vA;
void main(){
  vec3 p=position;
  p.x+=sin(uTime*aSeed.x+aSeed.y)*.18;
  p.y+=cos(uTime*aSeed.z+aSeed.w)*.18+mod(uTime*.04*aSeed.x+aSeed.y,2.)*.25;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_PointSize=uSize*(1.+aSeed.w*.15)*(8./-mv.z);
  vA=.25+.75*fract(aSeed.y*7.13);
  vA*=.6+.4*sin(uTime*1.3*aSeed.z+aSeed.w*6.);
  gl_Position=projectionMatrix*mv;
}`;
const DUST_FRAG = /* glsl */`
precision highp float;
uniform vec3 uTint;
uniform float uO;
varying float vA;
void main(){
  float d=length(gl_PointCoord-.5);
  float a=smoothstep(.5,0.,d);
  gl_FragColor=vec4(mix(vec3(1.),uTint,.5)*a*vA*uO,1.);
}`;

// ---------------------------------------------------------------- helpers
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export function createNova({ canvas, quality = 'high', reduced = false, hold = false }) {
  const low = quality === 'low';
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
  } catch (e) { return null; }
  const maxDpr = low ? 1.25 : 1.75;
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, .1, 40);
  camera.position.set(0, 0, CAM_Z);

  // Fondo
  const texCanvas = document.createElement('canvas');
  const tex = new CanvasTexture(texCanvas);
  tex.colorSpace = NoColorSpace;
  const tint = new Color(TINTS.hielo[0]), tint2 = new Color(TINTS.hielo[1]);
  const tintTo = tint.clone(), tint2To = tint2.clone();
  const shared = {
    uTex: { value: tex }, uPlane: { value: new Vector2(10, 6) },
    uTint: { value: tint }, uTint2: { value: tint2 },
    uGlowPos: { value: new Vector2() }, uGlow: { value: 1 }, uGlowK: { value: 1 }, uText: { value: 1 },
    uTime: { value: 0 }
  };
  const back = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: shared, vertexShader: BACK_VERT, fragmentShader: BACK_FRAG, depthWrite: false }));
  back.position.z = PLANE_Z;
  back.renderOrder = -1;
  scene.add(back);

  // Grupo del objeto (se mueve con el scroll y el puntero)
  const rig = new Group();
  scene.add(rig);
  const core = new Group();
  rig.add(core);

  const light = new Vector3(-.4, .7, .6).normalize();
  const glassUniforms = extra => ({ ...shared, uLight: { value: light }, uIor: { value: 1.33 }, uBend: { value: 1.0 }, uIrid: { value: .7 }, uGain: { value: 3.2 }, uBlur: { value: 2.2 }, ...extra });

  const blobU = glassUniforms({
    ...(low ? { uGain: { value: 2.5 } } : {}),
    uAmp: { value: .13 }, uFreq: { value: .82 }, uPtr: { value: new Vector3(0, 0, 1) },
    uPtrAmt: { value: 0 }, uPulse: { value: 0 }
  });
  const blob = new Mesh(new IcosahedronGeometry(1, low ? 26 : 54), new ShaderMaterial({ uniforms: blobU, vertexShader: BLOB_VERT, fragmentShader: GLASS_FRAG }));
  blob.scale.setScalar(1.12);
  core.add(blob);

  // Los tres aros del símbolo
  const ringU = glassUniforms({ uBend: { value: 1.1 }, uIrid: { value: 1.2 }, uGain: { value: 2.2 }, uIor: { value: 1.45 } });
  const ringMat = new ShaderMaterial({ uniforms: ringU, vertexShader: RING_VERT, fragmentShader: GLASS_FRAG });
  const ringDefs = [
    { r: 1.72, t: .055, rot: [1.18, 0, -.52], spin: .16 },
    { r: 1.92, t: .042, rot: [1.18, 0, .52], spin: -.12 },
    { r: 2.14, t: .07, rot: [1.18, 0, 1.5708], spin: .09 }
  ];
  const rings = ringDefs.map(d => {
    const pivot = new Group();
    pivot.rotation.order = 'ZXY'; // primero se inclina, luego gira alrededor del eje de la cámara
    const m = new Mesh(new TorusGeometry(d.r, d.t, low ? 20 : 32, low ? 120 : 220), ringMat);
    pivot.add(m);
    core.add(pivot);
    return { pivot, m, d };
  });

  // Polvo de luz
  const N = low ? 160 : 420;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const r = 2.4 + Math.random() * 4.5, a = Math.random() * Math.PI * 2, y = (Math.random() - .5) * 6;
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r * .6 - 1], i * 3);
    seed.set([.2 + Math.random() * .6, Math.random() * 6.28, .2 + Math.random() * .6, Math.random() * 6.28], i * 4);
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute('position', new BufferAttribute(pos, 3));
  dustGeo.setAttribute('aSeed', new BufferAttribute(seed, 4));
  const dustU = { uTime: shared.uTime, uSize: { value: 3 * dpr }, uTint: shared.uTint, uO: { value: .55 } };
  const dust = new Points(dustGeo, new ShaderMaterial({ uniforms: dustU, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  scene.add(dust);

  // ---------------------------------------------------------------- estado
  const view = { w: 1, h: 1, halfH: 1, halfW: 1, pxPerUnit: 1 };
  const anchor = { x: 0, y: 0, s: 1 };       // posición de la portada (calculada desde el DOM)
  const scrollS = { hero: 0, story: 0 };
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, amt: 0, lastX: 0, lastY: 0 };
  let pulse = 0, introT = reduced ? 1 : 0, time = 0, active = true, raf = 0, last = 0;
  let textCx = 0, textCy = 0;
  const frameTimes = [];

  function paintBackdrop() {
    const aspect = view.w / view.h;
    const W = aspect >= 1 ? 2048 : Math.round(2048 * aspect);
    const H = aspect >= 1 ? Math.round(2048 / aspect) : 2048;
    // Se libera la textura en cada repintado (solo ocurre al recolocar la escena):
    // WebGL la vuelve a reservar con el tamaño nuevo y regenera sus mipmaps.
    tex.dispose();
    texCanvas.width = W; texCanvas.height = H;
    const g = texCanvas.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    const pw = shared.uPlane.value.x, ph = shared.uPlane.value.y;
    // Centro del objeto proyectado sobre el plano del fondo
    const k = (CAM_Z - PLANE_Z) / CAM_Z;
    const cx = (anchor.x * k / pw + .5) * W, cy = (.5 - anchor.y * k / ph) * H;
    textCx = cx; textCy = cy;
    // Vetas de luz (canal verde)
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = Math.max(2, W / 700);
    for (let i = 0; i < 11; i++) {
      g.strokeStyle = `rgba(0,255,0,${i % 2 ? .35 : .7})`;
      g.beginPath();
      const y = H * (.04 + i * .093);
      g.moveTo(-20, y);
      g.bezierCurveTo(W * .3, y - H * .1, W * .62, y + H * .12, W + 20, y - H * .03);
      g.stroke();
    }
    // Palabra NOVA (canal rojo)
    g.fillStyle = '#f00';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = H * .62;
    g.font = `800 ${size}px "Inter Tight", Inter, system-ui, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${-size * .065}px`;
    const target = W * (aspect >= 1 ? .86 : .96);
    const mw = g.measureText('NOVA').width;
    size *= target / mw;
    g.font = `800 ${size}px "Inter Tight", Inter, system-ui, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${-size * .065}px`;
    g.fillText('NOVA', cx, cy + size * .04);
    g.globalCompositeOperation = 'source-over';
    tex.needsUpdate = true;
  }

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    view.w = w; view.h = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    view.halfH = Math.tan(FOV * Math.PI / 360) * CAM_Z;
    view.halfW = view.halfH * camera.aspect;
    view.pxPerUnit = h / (view.halfH * 2);
    const ph = Math.tan(FOV * Math.PI / 360) * (CAM_Z - PLANE_Z) * 2 * 1.04;
    shared.uPlane.value.set(ph * camera.aspect, ph);
    back.scale.set(ph * camera.aspect, ph, 1);
    dustU.uSize.value = (low ? 2.6 : 3) * dpr;
  }

  // Zona libre de la portada en píxeles (la calcula main.js a partir del DOM)
  function layout(box) {
    resize();
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    anchor.x = (cx / view.w * 2 - 1) * view.halfW;
    anchor.y = (1 - cy / view.h * 2) * view.halfH;
    const fit = Math.min(box.h * 1.02 / 3.7, box.w * .84 / 4.4) / view.pxPerUnit;
    anchor.s = clamp(fit, .36, 1.05);
    shared.uGlowK.value = 1 / Math.max(.3, anchor.s * anchor.s);
    paintBackdrop();
    if (!raf) { update(0); render(); }
  }

  function setScroll(hero, story) { scrollS.hero = hero; scrollS.story = story; if (reduced && active) { update(0); render(); } }
  function setTint(name) {
    const t = TINTS[name] || TINTS.hielo;
    tintTo.set(t[0]); tint2To.set(t[1]);
    if (reduced) { tint.copy(tintTo); tint2.copy(tint2To); update(0); render(); }
  }
  function onPointer(e) {
    if (e.pointerType === 'touch') return;
    ptr.tx = e.clientX / view.w * 2 - 1;
    ptr.ty = e.clientY / view.h * 2 - 1;
    const dx = e.clientX - ptr.lastX, dy = e.clientY - ptr.lastY;
    ptr.lastX = e.clientX; ptr.lastY = e.clientY;
    ptr.amt = clamp(ptr.amt + Math.hypot(dx, dy) * .004, 0, 1);
  }
  addEventListener('pointermove', onPointer, { passive: true });

  const tmpV = new Vector3(), tmpQ = new Quaternion();
  function update(dt) {
    time += dt;
    shared.uTime.value = time;
    if (introT < 1 && !hold) introT = clamp(introT + dt / 2.6);
    const intro = easeOutExpo(introT);

    tint.lerp(tintTo, clamp(dt * 2.5));
    tint2.lerp(tint2To, clamp(dt * 2.5));

    ptr.x += (ptr.tx - ptr.x) * clamp(dt * 3);
    ptr.y += (ptr.ty - ptr.y) * clamp(dt * 3);
    ptr.amt *= Math.pow(.25, dt);
    pulse *= Math.pow(.18, dt);

    // Narrativa del scroll: portada → manifiesto
    const h = smooth(clamp(scrollS.hero));
    const s = smooth(clamp(scrollS.story));
    const portrait = view.w < view.h * .9;
    const storyX = portrait ? 0 : view.halfW * .52;
    const storyY = portrait ? view.halfH * .42 : -view.halfH * .05;
    const storyS = portrait ? anchor.s * .62 : Math.min(1, anchor.s * .9);
    let x = lerp(anchor.x, storyX, s);
    let y = lerp(anchor.y + h * view.halfH * .12, storyY, s);
    let sc = lerp(anchor.s * (1 - h * .08), storyS, s) * (.35 + .65 * intro);
    rig.position.set(x, y, 0);
    rig.scale.setScalar(sc);
    shared.uGlowPos.value.set(x * (CAM_Z - PLANE_Z) / CAM_Z, y * (CAM_Z - PLANE_Z) / CAM_Z);
    shared.uText.value = (1 - smooth(clamp(h * 1.6))) * smooth(clamp(introT * 1.6 - .2));
    shared.uGlow.value = lerp(1, .7, s);

    rig.rotation.y = ptr.x * .32 + s * .6;
    rig.rotation.x = ptr.y * .2 - h * .2;
    core.rotation.z = Math.sin(time * .2) * .05;
    blob.rotation.y = time * .12;
    blob.rotation.x = Math.sin(time * .17) * .3;

    blobU.uAmp.value = lerp(.45, .12, intro) + s * .05 + pulse * .08;
    blobU.uPulse.value = pulse;
    blobU.uPtrAmt.value = ptr.amt;
    tmpV.set(ptr.x * 1.1, -ptr.y * 1.1, .9).normalize();
    blob.updateWorldMatrix(true, false);
    tmpV.applyQuaternion(blob.getWorldQuaternion(tmpQ).invert());
    blobU.uPtr.value.copy(tmpV);

    // Los aros se abren poco a poco: de símbolo a halo
    rings.forEach((r, i) => {
      const open = s;
      r.m.rotation.z += r.d.spin * dt * (1 + pulse * 3);
      r.pivot.rotation.set(
        lerp(r.d.rot[0], 1.45, open) + Math.sin(time * .3 + i * 2) * .05,
        r.d.rot[1] + Math.cos(time * .25 + i) * .05,
        lerp(r.d.rot[2], r.d.rot[2] * .25 + i * .4, open)
      );
      const ri = clamp(intro * 1.15 - i * .07);
      r.pivot.scale.setScalar(lerp(2.6, 1, easeOutExpo(ri)) * (1 + open * (.12 + i * .1)));
    });

    light.set(-.45 + ptr.x * .7, .75 - ptr.y * .5, .55).normalize();
    dust.rotation.y = time * .015 + ptr.x * .05;
  }

  function render() { renderer.render(scene, camera); }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min((now - (last || now)) / 1000, 1 / 20);
    last = now;
    update(dt);
    render();
    // Calidad adaptativa: si el equipo no llega, se baja la resolución interna.
    if (frameTimes.length < 120) {
      frameTimes.push(dt);
      if (frameTimes.length === 120) {
        const avg = frameTimes.slice(30).reduce((a, b) => a + b, 0) / 90;
        if (avg > 1 / 40 && dpr > .8) {
          dpr = Math.max(.8, dpr * .7);
          renderer.setPixelRatio(dpr);
          resize();
          frameTimes.length = 0;
        }
      }
    }
  }

  function setActive(on) {
    active = on;
    if (reduced) { if (on) render(); return; }
    if (on && !raf && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  function onVis() { setActive(active && !document.hidden ? true : active); if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; } }
  document.addEventListener('visibilitychange', onVis);

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setActive(false); canvas.dispatchEvent(new CustomEvent('nova:lost', { bubbles: true })); });

  function dispose() {
    setActive(false);
    removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', onVis);
    scene.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
    tex.dispose();
    renderer.dispose();
  }

  // Primer fotograma
  resize();
  paintBackdrop();
  if (reduced) { update(0); }
  setActive(true);

  return {
    layout, setScroll, setTint, setActive, dispose,
    pulse() { if (!reduced) pulse = 1; },
    reveal() { hold = false; },
    get ready() { return true; },
    firstFrame() { update(0); render(); }
  };
}
