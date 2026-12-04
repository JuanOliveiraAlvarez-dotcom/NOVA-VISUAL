// NOVA VISUAL — cinta de cristal líquido (WebGL).
//
// La cinta de cristal líquido del logo, en 3D: fluye en S atravesando la
// palabra NOVA del fondo, que se ve refractada a través del cristal.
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
  ShaderMaterial, CanvasTexture, Vector2, Vector3, Color, Quaternion, AdditiveBlending, NoColorSpace, DoubleSide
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

const RIBBON_VERT = /* glsl */`
uniform float uTime;
uniform float uSeed;
uniform float uW;
uniform float uTh;
uniform float uDraw;
uniform float uOpen;
uniform float uPulse;
uniform vec2 uPtr;
varying vec3 vPos;
varying vec3 vNrm;
varying float vN;
${NOISE}
// Eje de la cinta: un anillo cerrado alrededor del medallón (como los anillos de un planeta).
// Su radio es mayor que el del medallón, así que nunca lo atraviesa: por delante lo tapa
// y por detrás queda oculto por él (prueba de profundidad real).
uniform float uR;
uniform float uIncl;
uniform float uRoll;
vec3 centre(float u){
  float t=uTime*.22+uSeed*7.;
  float a=u*6.2832;
  float r=uR*(1.+.035*sin(a*3.+t*1.3)+uOpen*.08);
  vec3 p=vec3(cos(a)*r,.045*sin(a*2.+t),sin(a)*r);
  // inclinación hacia la cámara (la mitad delantera queda abajo) y giro en el plano de la pantalla
  float ci=cos(uIncl),si=sin(uIncl);
  p=vec3(p.x,p.y*ci-p.z*si,p.y*si+p.z*ci);
  float cr=cos(uRoll),sr=sin(uRoll);
  p=vec3(p.x*cr-p.y*sr,p.x*sr+p.y*cr,p.z);
  p.xy+=uPtr*.06;
  return p;
}
void main(){
  float u=uv.x, v=uv.y*6.2832;
  vec3 c=centre(u);
  vec3 T=normalize(centre(u+.002)-centre(u-.002));
  vec3 C=normalize(c);
  vec3 N0=normalize(cross(T,cross(C,T))+vec3(0.,0.,1e-4));
  vec3 B0=cross(T,N0);
  // giro de la cinta sobre sí misma: número entero de vueltas para que el anillo cierre sin costura
  float a=u*6.2832*2.+uTime*.35+uSeed*4.;
  float tw=.35*sin(a);
  vec3 N=N0*cos(tw)+B0*sin(tw);
  vec3 B=cross(T,N);
  c+=B0*sin(u*6.2832*6.-uTime*6.)*uPulse*.05;
  // al aparecer, el anillo se dibuja alrededor del medallón
  float grow=1.-smoothstep(uDraw-.08,uDraw,u);
  float w=max(uW*grow*(.85+.15*sin(u*6.2832*3.+uTime*.8+uSeed*3.)),.002);
  float th=max(uTh*(.3+.7*grow),.002);
  vec3 p=c+N*(cos(v)*w)+B*(sin(v)*th);
  vec3 nn=normalize(N*(cos(v)/w)+B*(sin(v)/th));
  vN=u*2.+uSeed;
  vec4 wp=modelMatrix*vec4(p,1.);
  vPos=wp.xyz;
  vNrm=normalize(mat3(modelMatrix)*nn);
  gl_Position=projectionMatrix*viewMatrix*wp;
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

// Medallón: la insignia oficial como una moneda de cristal (dos caras + bisel)
const COIN_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNrm;
void main(){
  vUv=uv;
  vec4 w=modelMatrix*vec4(position,1.);
  vPos=w.xyz;
  vNrm=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
const COIN_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uLogo;
uniform vec3 uLight;
uniform vec3 uTint;
uniform vec3 uTint2;
uniform float uTime;
uniform float uSweep;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNrm;
vec3 env(vec3 r){
  float top=smoothstep(.3,.95,r.y)*(1.-smoothstep(.2,1.,abs(r.x)));
  float key=pow(max(dot(r,uLight),0.),48.)*3.;
  float sr=smoothstep(.6,.98,r.x)*(1.-smoothstep(0.,.8,abs(r.y+.15)));
  return vec3(.92,.96,1.)*top*.8+vec3(1.)*key+uTint*sr*1.4;
}
void main(){
  vec2 uv=vUv;
  if(!gl_FrontFacing)uv.x=1.-uv.x;
  vec2 c=uv-.5;
  float r=length(c)*2.;
  if(r>.985)discard;
  vec3 V=normalize(vPos-cameraPosition);
  vec3 N=normalize(vNrm);
  if(!gl_FrontFacing)N=-N;
  // capa de cristal abombada sobre la insignia
  vec3 Nd=normalize(N+(vec3(c.x,c.y,0.)*.55));
  float cs=clamp(dot(-V,Nd),0.,1.);
  vec2 ruv=uv+c*(1.-cs)*.04;
  vec3 col=vec3(texture2D(uLogo,ruv+c*.006).r,texture2D(uLogo,ruv).g,texture2D(uLogo,ruv-c*.006).b);
  col*=.86*mix(.7,1.,cs);
  float F=mix(.05,1.,pow(1.-cs,4.));
  col=mix(col,env(reflect(V,Nd)),F*.65);
  // barrido de luz que cruza el medallón
  vec2 d=normalize(vec2(1.,.62));
  float x=dot(c*2.,d)-uSweep;
  col+=vec3(1.)*exp(-x*x*10.)*.32;
  col+=(.5+.5*cos(6.2832*(dot(c,d)*1.4+uTime*.05+vec3(0.,.33,.67))))*exp(-x*x*10.)*.12;
  col+=mix(uTint,uTint2,.5+c.y)*smoothstep(.8,.985,r)*.18;
  gl_FragColor=vec4(col,1.);
}`;
const BEZEL_VERT = /* glsl */`
varying vec3 vPos;
varying vec3 vNrm;
varying float vN;
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vPos=w.xyz;vNrm=normalize(mat3(modelMatrix)*normal);vN=uv.x*2.;
  gl_Position=projectionMatrix*viewMatrix*w;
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
    renderer = new WebGLRenderer({ canvas, antialias: !low && (window.devicePixelRatio || 1) < 1.5, alpha: false, powerPreference: 'high-performance', stencil: false });
  } catch (e) { return null; }
  const maxDpr = low ? 1.25 : 1.5;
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

  // Dos cintas de cristal líquido (la principal y una hebra fina que la acompaña)
  // Anillo principal: coincide con la órbita de los iconos de redes (main.js)
  const RING_R = 1.82, RING_INCL = Math.asin(.3), RING_ROLL = .21;
  const ribGeo = new PlaneGeometry(1, 1, low ? 220 : 400, low ? 12 : 18);
  const ribbons = [
    { seed: 0, w: .2, th: .028, gain: low ? 2.6 : 3.1, r: RING_R, incl: RING_INCL, roll: RING_ROLL },
    { seed: .37, w: .06, th: .022, gain: 2.4, r: RING_R * 1.1, incl: -.62, roll: -.42 }
  ].map(d => {
    const u = glassUniforms({
      uGain: { value: d.gain }, uIor: { value: 1.4 }, uBend: { value: 1.05 }, uIrid: { value: .55 },
      uSeed: { value: d.seed }, uW: { value: d.w }, uTh: { value: d.th }, uDraw: { value: reduced ? 1.12 : 0 },
      uOpen: { value: 0 }, uPulse: { value: 0 }, uPtr: { value: new Vector2() },
      uR: { value: d.r }, uIncl: { value: d.incl }, uRoll: { value: d.roll }
    });
    const m = new Mesh(ribGeo, new ShaderMaterial({ uniforms: u, vertexShader: RIBBON_VERT, fragmentShader: GLASS_FRAG }));
    m.frustumCulled = false;
    core.add(m);
    return { m, u, d };
  });

  // El planeta: la insignia oficial como medallón de cristal, atravesado por la cinta
  const COIN_R = 1.18, COIN_T = .1;
  const coin = new Group();
  core.add(coin);
  const logoImg = new Image();
  const logoTex = new CanvasTexture(logoImg);
  logoTex.colorSpace = NoColorSpace;
  logoTex.needsUpdate = false;
  logoImg.onload = () => { logoTex.needsUpdate = true; coin.visible = true; if (!raf) { update(0); render(); } };
  logoImg.src = new URL('../assets/img/logo-1024.webp', import.meta.url).href;
  coin.visible = false;
  const coinU = { uLogo: { value: logoTex }, uLight: { value: light }, uTint: shared.uTint, uTint2: shared.uTint2, uTime: shared.uTime, uSweep: { value: -2 } };
  const coinMat = new ShaderMaterial({ uniforms: coinU, vertexShader: COIN_VERT, fragmentShader: COIN_FRAG, side: DoubleSide });
  const faceGeo = new PlaneGeometry(COIN_R * 2, COIN_R * 2, 1, 1);
  [COIN_T, -COIN_T].forEach(z => { const f = new Mesh(faceGeo, coinMat); f.position.z = z; coin.add(f); });
  const bezelU = glassUniforms({ uBend: { value: 1.1 }, uIrid: { value: 1.3 }, uGain: { value: 3.4 }, uIor: { value: 1.45 } });
  const bezel = new Mesh(new TorusGeometry(COIN_R * .99, COIN_T * 1.02, low ? 16 : 24, low ? 96 : 160), new ShaderMaterial({ uniforms: bezelU, vertexShader: BEZEL_VERT, fragmentShader: GLASS_FRAG }));
  coin.add(bezel);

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
    const fit = Math.min(box.h / 3.5, box.w * .84 / 4.3) / view.pxPerUnit;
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
    let sc = lerp(anchor.s * (1 - h * .08), storyS, s) * (.8 + .2 * intro);
    rig.position.set(x, y, 0);
    rig.scale.setScalar(sc);
    shared.uGlowPos.value.set(x * (CAM_Z - PLANE_Z) / CAM_Z, y * (CAM_Z - PLANE_Z) / CAM_Z);
    shared.uText.value = (1 - smooth(clamp(h * 1.6))) * smooth(clamp(introT * 1.6 - .2));
    shared.uGlow.value = lerp(1, .7, s);

    rig.rotation.y = ptr.x * .32 + s * .6;
    rig.rotation.x = ptr.y * .2 - h * .2;
    core.rotation.z = Math.sin(time * .2) * .05;
    ribbons.forEach((r, i) => {
      const k = clamp(intro * 1.25 - i * .18);
      r.u.uDraw.value = reduced ? 1.12 : lerp(0, 1.12, easeOutExpo(k));
      r.u.uOpen.value = s;
      r.u.uPulse.value = pulse;
      r.u.uPtr.value.set(ptr.x, -ptr.y);
    });
    core.rotation.y = s * .35;
    // Medallón: entra girando, flota y se orienta hacia el puntero
    coin.rotation.y = Math.sin(time * .3) * .3 + ptr.x * .3 + (1 - intro) * .9 - s * .4;
    coin.rotation.x = Math.sin(time * .23) * .06 + ptr.y * .14;
    coin.position.y = Math.sin(time * .5) * .05;
    coin.scale.setScalar(lerp(.82, 1, easeOutExpo(clamp(introT * 1.2))));
    coinU.uSweep.value = ((time * .22) % 2.2) * 2.6 - 2.2;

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
    // Calidad adaptativa continua: si el equipo no llega a ~45 fps, se baja la resolución interna
    frameTimes.push(dt);
    if (frameTimes.length >= 90) {
      const avg = frameTimes.slice(20).reduce((a, b) => a + b, 0) / (frameTimes.length - 20);
      frameTimes.length = 0;
      if (avg > 1 / 45 && dpr > .6) {
        dpr = Math.max(.6, dpr * .78);
        renderer.setPixelRatio(dpr);
        resize();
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
    logoTex.dispose();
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
    // Anillo y medallón en píxeles CSS (para que los iconos de redes viajen sobre el anillo)
    orbitPx() { const k = anchor.s * view.pxPerUnit; return { r: RING_R * k, coin: COIN_R * k, incl: RING_INCL, roll: RING_ROLL }; },
    get ready() { return true; },
    firstFrame() { update(0); render(); }
  };
}
