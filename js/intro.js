/* ==================================================================
   NOVA VISUAL — Intro de entrada
   La insignia oficial (assets/img/logo-1024.webp) nace como una lente
   de cristal líquido: se condensa desde la profundidad, la recorre la
   luz y se abre como un portal hacia la portada.
   WebGL puro (un único shader a pantalla completa, sin three.js) para
   que esté lista en cuanto llega el logo. Si algo falla, hay una
   versión CSS y, en último caso, la intro simplemente desaparece.
   ================================================================== */

const T_PORTAL = 3.6;           // empieza a abrirse el portal
const T_END = T_PORTAL + 1.25;  // la intro ha terminado
const TINTS = {
  hielo: [[.56, .86, 1], [.76, .66, 1]],
  agua: [[.35, .7, 1], [.5, .9, 1]],
  aurora: [[.73, .63, 1], [1, .6, .84]]
};

const VERT = `attribute vec2 aP;void main(){gl_Position=vec4(aP,0.,1.);}`;
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uT;
uniform float uFit;
uniform vec2 uPtr;
uniform vec3 uTint;
uniform vec3 uTint2;
uniform sampler2D uTex;

float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
float eo(float x){x=clamp(x,0.,1.);return x>=1.?1.:1.-pow(2.,-10.*x);}
float ec(float x){x=clamp(x,0.,1.);return 1.-pow(1.-x,3.);}
mat3 rX(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 rY(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rZ(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}

void main(){
  vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  float t=uT;
  float appear=eo((t-.35)/2.1);
  float settle=ec((t-.35)/2.6);
  float portal=clamp((t-${T_PORTAL.toFixed(2)})/${(T_END - T_PORTAL).toFixed(2)},0.,1.);
  float pe=portal*portal*(3.-2.*portal);
  float live=1.-pe;

  // ---------------------------------------------------------- fondo
  vec3 bg=vec3(.0196,.0235,.0314);
  float vign=1.-smoothstep(.2,1.25,length(p*vec2(.8,1.)));
  // Polvo de luz que viaja hacia la cámara (profundidad)
  float travel=t*.05+(1.-exp(-t*1.6))*.7+pe*pe*1.4;
  vec3 stars=vec3(0.);
  for(int i=0;i<3;i++){
    float fi=float(i);
    float z=fract(travel+fi/3.);
    vec2 q=p*mix(26.,1.4,z)+fi*13.7;
    vec2 c=floor(q),f=fract(q)-.5;
    float h=h21(c+fi*7.1);
    vec2 o=(vec2(h21(c+3.1),h21(c+9.7))-.5)*.7;
    float d=length(f-o);
    float s=step(.86,h)*(1.-smoothstep(0.,.09,d))*smoothstep(0.,.25,z)*(1.-smoothstep(.7,1.,z));
    stars+=mix(uTint,vec3(1.),h)*s;
  }
  bg+=stars*.55*smoothstep(0.,.6,t);
  // Destello anamórfico: se enciende, se calma y vuelve a estallar al abrir el portal
  float flareGrow=eo(t/.9);
  float flareI=smoothstep(0.,.35,t)*(1.1-.8*smoothstep(.5,1.8,t))+pe*(1.-pe)*3.;
  float streak=exp(-abs(p.y)*mix(160.,70.,flareGrow))*exp(-abs(p.x)*mix(14.,1.7,flareGrow));
  float core=exp(-dot(p,p)*mix(400.,40.,flareGrow))*.6;
  bg+=mix(vec3(1.),uTint,.45)*(streak+core)*flareI;

  // ---------------------------------------------------------- la lente (insignia)
  float rx=mix(1.2,0.,appear)+(.09*sin(t*.7)+uPtr.y*.2)*settle*live;
  float ry=mix(-1.05,0.,appear)+(.11*sin(t*.53+1.)+uPtr.x*.28)*settle*live;
  float rz=mix(.55,0.,settle);
  mat3 R=rZ(rz)*rY(ry)*rX(rx);
  float radius=.335*uFit*mix(.35,1.,appear)*(1.+pe*pe*pe*16.);
  vec3 ro=vec3(0.,0.,-2.2), rd=normalize(vec3(p,1.6));
  vec3 n=R*vec3(0.,0.,-1.);
  float dn=dot(rd,n);
  float th=abs(dn)>1e-4?-dot(ro,n)/dn:-1.;
  vec3 hit=ro+rd*max(th,0.);
  vec2 lp=vec2(dot(hit,R[0]),dot(hit,R[1]))/radius;
  if(th<0.)lp=vec2(9.);
  float r=length(lp);
  float facing=abs(dn);
  float fres=pow(1.-facing,2.5);
  // Grosor de la lente: el canto se ve mientras gira
  vec3 bc=R*vec3(0.,0.,radius*.075);
  float t2=abs(dn)>1e-4?dot(bc-ro,n)/dn:-1.;
  vec2 lp2=vec2(dot(ro+rd*max(t2,0.)-bc,R[0]),dot(ro+rd*max(t2,0.)-bc,R[1]))/radius;
  float r2=length(lp2);
  float edge=smoothstep(.975,1.,r)*(1.-smoothstep(.975,1.,r2))*step(0.,t2)*step(0.,th);
  vec3 edgeC=vec3(.05,.06,.075)+mix(uTint,uTint2,.5+.5*sin(atan(lp2.y,lp2.x)*2.+t*1.5))*(.35+.9*pow(.5+.5*sin(atan(lp2.y,lp2.x)-1.),6.));

  // Líquido: el logo se condensa desde un fluido y una onda lo recorre al asentarse
  float melt=1.-ec((t-.3)/2.3);
  vec2 flow=vec2(fbm(lp*2.1+vec2(t*.55,0.)),fbm(lp*2.1+vec2(0.,t*.45)+5.2))-.5;
  float wpos=(t-1.75)*1.25;
  float wave=exp(-pow((r-wpos)*6.,2.))*(1.-smoothstep(1.75,3.,t))*step(1.75,t);
  float hm=0.;
  float holeR=pe*1.45;
  vec2 dir=r>1e-3?lp/r:vec2(0.);
  // al abrirse, el cristal se curva hacia el borde del portal (lente)
  float lens=(1.-smoothstep(holeR,holeR+.35,r))*step(.001,portal)*.12;
  vec2 dist=flow*(melt*.42+.012*live)+dir*(wave*.035-lens);
  float ca=.0035+melt*.035+wave*.02+pe*.025+fres*.02;
  vec2 uv=vec2(.5+lp.x*.5,.5-lp.y*.5);
  vec2 dv=vec2(dist.x,-dist.y), cv=vec2(dir.x,-dir.y)*ca;
  vec4 tg=texture2D(uTex,uv+dv);
  vec3 lc=vec3(texture2D(uTex,uv+dv+cv).r,tg.g,texture2D(uTex,uv+dv-cv).b);
  float la=tg.a*step(r,1.15);
  // aparece desde el centro con borde líquido
  float grow=appear*1.5;
  float vis=1.-smoothstep(grow-.22,grow,r+(fbm(lp*3.+t*.4)-.5)*.5*melt);
  la*=vis;

  // Luz: barrido especular + iridiscencia + borde de cristal
  vec2 sd=normalize(vec2(1.,.62));
  float sw=mix(-1.7,1.8,ec((t-1.55)/1.7));
  float x=dot(lp+dist*2.,sd)-sw;
  float band=exp(-x*x*9.)*smoothstep(1.55,1.8,t);
  vec3 irid=.5+.5*cos(6.2832*(dot(lp,sd)*1.3+t*.08+vec3(0.,.33,.67)));
  lc=lc*mix(.86,1.,facing)*(1.-.22*smoothstep(.35,1.,r));
  lc+=vec3(1.)*band*.42+irid*band*.18;
  lc+=mix(uTint,uTint2,.5+.5*lp.y)*smoothstep(.84,1.,r)*(.35+fres*1.4)*vis;
  lc+=irid*fres*.25*vis;

  // Portal: el centro se vuelve transparente con un borde de luz líquido
  float edgeN=(fbm(lp*2.6+t*.8)-.5)*.32;
  float hr=r+edgeN*smoothstep(0.,.2,portal);
  hm=step(.0001,portal)*(1.-smoothstep(holeR-.06,holeR,hr));
  float grow2=1.+pe*pe*pe*16.;
  float ringD=(hr-holeR)*grow2;
  float ringK=sin(3.1416*portal);
  vec3 ringC=(mix(uTint,vec3(1.),.5)*exp(-ringD*ringD*260.)*1.1+mix(uTint2,uTint,.5)*exp(-abs(ringD)*14.)*.12)*ringK;

  // Halo de la lente sobre el fondo
  float sr=radius*1.6/2.2;
  bg+=mix(uTint,uTint2,.4)*exp(-dot(p,p)/(sr*sr*2.6))*.22*appear*live;
  bg*=mix(.55,1.,vign);

  vec3 col=mix(mix(bg,edgeC,edge*smoothstep(.1,.4,appear)*live),lc,la);
  float a=1.-hm;
  // grano para evitar bandas
  col+=(h21(gl_FragCoord.xy+fract(t)*91.)-.5)/255.;
  float fade=1.-smoothstep(.72,1.,portal);
  gl_FragColor=vec4((col*a+ringC*(1.-a*.5))*fade,a*fade);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}

export function runIntro({ el, tint = 'hielo', onReveal, onDone }) {
  const canvas = el.querySelector('canvas');
  const skipBtn = el.querySelector('.intro-skip');
  const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  let t = 0, speed = 1, raf = 0, last = 0, revealed = false, done = false, mode = 'wait';
  let gl = null, prog = null, U = {}, dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75), frames = [];
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  const timers = [];
  // ?introt=2.5 congela la intro en ese instante (solo para revisar fotogramas)
  const freeze = parseFloat(new URLSearchParams(location.search).get('introt') ?? '-1');

  el.classList.add('go');

  function reveal() { if (!revealed) { revealed = true; el.classList.add('is-portal'); onReveal && onReveal(); } }
  function finish() {
    if (done) return;
    done = true;
    reveal();
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    off();
    el.classList.add('is-done');
    setTimeout(() => {
      if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); ext && ext.loseContext(); }
      el.remove();
      onDone && onDone();
    }, 450);
  }

  // ---------------------------------------------------------- saltar
  function skip() {
    if (done) return;
    if (mode === 'gl') { if (t < T_PORTAL) t = T_PORTAL; speed = 1.5; }
    else if (mode === 'css') openCss(true);
    else finish();
  }
  const onKey = e => { if (['Escape', 'Enter', ' ', 'ArrowDown', 'PageDown', 'End'].includes(e.key)) { if (e.key === ' ' || e.key.startsWith('Arrow') || e.key.startsWith('Page')) e.preventDefault(); skip(); } };
  const onWheel = () => skip();
  const onPtr = e => {
    if (e.pointerType === 'touch') return;
    ptr.tx = e.clientX / innerWidth * 2 - 1;
    ptr.ty = e.clientY / innerHeight * 2 - 1;
  };
  skipBtn && skipBtn.addEventListener('click', e => { e.stopPropagation(); skip(); });
  el.addEventListener('click', skip);
  addEventListener('keydown', onKey);
  addEventListener('wheel', onWheel, { passive: true });
  addEventListener('touchmove', onWheel, { passive: true });
  addEventListener('pointermove', onPtr, { passive: true });
  addEventListener('resize', resize);
  function off() {
    removeEventListener('keydown', onKey);
    removeEventListener('wheel', onWheel);
    removeEventListener('touchmove', onWheel);
    removeEventListener('pointermove', onPtr);
    removeEventListener('resize', resize);
  }

  // ---------------------------------------------------------- versión CSS
  let cssOpened = false;
  function startCss() {
    if (done || mode !== 'wait') return;
    mode = 'css';
    el.classList.add('css');
    timers.push(setTimeout(() => openCss(false), 2600));
  }
  function openCss(fast) {
    if (cssOpened || done) return;
    cssOpened = true;
    el.classList.add('open');
    if (fast) el.classList.add('fast');
    timers.push(setTimeout(reveal, 120));
    timers.push(setTimeout(finish, fast ? 700 : 1150));
  }

  // ---------------------------------------------------------- WebGL
  function resize() {
    if (!gl) return;
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(U.uRes, w, h);
    gl.uniform1f(U.uFit, Math.min(1, innerWidth / innerHeight * 1.6));
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - (last || now)) / 1000, speed > 1 ? 1 / 10 : 1 / 20);
    last = now;
    t = freeze >= 0 ? freeze : t + dt * speed;
    if (!revealed && t >= T_PORTAL + .12) reveal();
    if (t >= T_END) { finish(); return; }
    ptr.x += (ptr.tx - ptr.x) * Math.min(1, dt * 3);
    ptr.y += (ptr.ty - ptr.y) * Math.min(1, dt * 3);
    gl.uniform1f(U.uT, t);
    gl.uniform2f(U.uPtr, ptr.x, ptr.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Calidad adaptativa: si el equipo no llega, se dibuja a menos resolución
    if (frames.length < 30) {
      frames.push(dt);
      if (frames.length === 30) {
        const avg = frames.slice(8).reduce((a, b) => a + b, 0) / 22;
        if (avg > 1 / 42 && dpr > .6) { dpr = Math.max(.6, dpr * .66); resize(); frames = []; }
      }
    }
  }

  async function startGl() {
    gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl');
    // WebGL por software (sin aceleración): mejor la versión CSS
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '');
    if (/swiftshader|basic render|llvmpipe|softpipe|software/i.test(gpu) && !/[?&]gl=1/.test(location.search)) throw new Error('software gl');
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    ['uRes', 'uT', 'uFit', 'uPtr', 'uTint', 'uTint2', 'uTex'].forEach(k => (U[k] = gl.getUniformLocation(prog, k)));
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aP');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const img = new Image();
    img.decoding = 'async';
    img.src = el.dataset.logo;
    await img.decode();
    if (done || mode !== 'wait') return;

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.uTex, 0);
    const c = TINTS[tint] || TINTS.hielo;
    gl.uniform3fv(U.uTint, c[0]);
    gl.uniform3fv(U.uTint2, c[1]);
    gl.clearColor(0, 0, 0, 0);
    resize();
    // Primer fotograma antes de mostrar el lienzo, para que no haya parpadeo
    gl.uniform1f(U.uT, 0);
    gl.uniform2f(U.uPtr, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    mode = 'gl';
    el.classList.add('gl');
    raf = requestAnimationFrame(frame);
  }

  // Si WebGL o el logo no llegan a tiempo, se usa la versión CSS
  timers.push(setTimeout(startCss, 1800));
  startGl().catch(err => { console.warn('NOVA intro:', err && err.message); startCss(); });

  return { skip };
}
