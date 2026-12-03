// NOVA VISUAL — escena 3D de la portada (WebGL con three.js).
// El logo queda encapsulado en una lente de hielo, rodeado de aros de cristal
// iridiscente, cubitos de hielo y gotas de agua. Todo se genera con código:
// las únicas imágenes son el propio logo y el mármol del fondo, que se refractan.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const host = document.getElementById('hero3d');
const canvas = document.getElementById('ice3d');

function start() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return; } // sin WebGL: se queda el logo de CSS
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  camera.position.set(0, 0, 10.5);

  // Reflejos: un estudio fotográfico oscuro con ventanas de luz, generado por código.
  // El contraste entre zonas oscuras y luces es lo que dibuja los bordes del cristal.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio(), 0.02).texture;

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-4, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe6ff, 1.1);
  rim.position.set(5, -2, -3);
  scene.add(rim);

  const loader = new THREE.TextureLoader();

  // ---------- Fondo que se ve a través del hielo ----------
  const backdropTex = new THREE.CanvasTexture(document.createElement('canvas'));
  backdropTex.colorSpace = THREE.SRGBColorSpace;
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshBasicMaterial({ map: backdropTex, toneMapped: false })
  );
  backdrop.position.z = -3;
  scene.add(backdrop);
  let tint = TINTS[document.body.dataset.tint] || TINTS.hielo;
  paintBackdrop(backdropTex, tint.glow);

  // ---------- Materiales ----------
  const ice = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.06,
    transmission: 1, thickness: 0.9, ior: 1.31,
    attenuationColor: new THREE.Color('#d6eefb'), attenuationDistance: 3.2,
    clearcoat: 1, clearcoatRoughness: 0.04,
    iridescence: 0.55, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 620],
    specularIntensity: 1, envMapIntensity: 1.25
  });
  const glassRing = ice.clone();
  glassRing.thickness = 0.5;
  glassRing.iridescence = 0.9;
  glassRing.roughness = 0.03;
  const water = ice.clone();
  water.ior = 1.333;
  water.roughness = 0;
  water.iridescence = 0.25;
  water.attenuationColor = new THREE.Color('#bfe3f5');
  water.attenuationDistance = 1.6;
  const frost = ice.clone();
  frost.roughness = 0.22;
  frost.thickness = 0.6;
  frost.iridescence = 0.3;

  const world = new THREE.Group();
  scene.add(world);

  // ---------- Logo encapsulado en una lente de hielo ----------
  // El logo va fuera de `world`: siempre mira de frente; los aros giran a su alrededor.
  const badge = new THREE.Group();
  scene.add(badge);
  const lensMat = ice.clone();
  lensMat.thickness = 0.2;
  lensMat.roughness = 0.02;
  lensMat.iridescence = 0.35;
  lensMat.attenuationDistance = 40;
  const logoTex = loader.load('assets/img/logo.webp', () => { logoReady = true; });
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // El círculo del logo ocupa ~93,6 % del cuadrado de la imagen.
  logoTex.repeat.set(0.936, 0.936);
  logoTex.offset.set(0.032, 0.032);
  const logo = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 128),
    // color > 1 compensa la luz que absorbe la lente: el blanco del logo sigue siendo blanco.
    new THREE.MeshBasicMaterial({ map: logoTex, toneMapped: false, color: new THREE.Color(1.18, 1.18, 1.18) })
  );
  badge.add(logo);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(1.2, 96, 64), lensMat);
  lens.scale.set(1, 1, 0.26);
  lens.position.z = 0.06;
  badge.add(lens);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.075, 48, 220), glassRing);
  badge.add(bezel);

  // ---------- Aros de cristal ----------
  const rings = [
  // Inclinaciones moderadas: vistos de frente, los aros enmarcan el logo como halos
  // (radio × cos(inclinación) > radio de la lente) y no tapan la palabra NOVA.
    { r: 1.62, t: 0.11, tilt: [0.45, 0.2, 0], speed: 0.22, mat: glassRing },
    { r: 1.92, t: 0.06, tilt: [-0.3, -0.5, 0.4], speed: -0.16, mat: glassRing },
    { r: 2.2, t: 0.15, tilt: [0.7, -0.45, 0.2], speed: 0.11, mat: water }
  ].map((o, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(...o.tilt);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(o.r, o.t, 64, 320), o.mat);
    pivot.add(mesh);
    world.add(pivot);
    return { pivot, mesh, speed: o.speed, base: o.tilt, phase: i * 2.1 };
  });

  // ---------- Cubitos de hielo y gotas en órbita ----------
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const floaters = [];
  const cubeGeo = new RoundedBoxGeometry(0.34, 0.34, 0.34, 5, 0.07);
  const dropGeo = new THREE.SphereGeometry(1, 48, 32);
  for (let i = 0; i < 14; i++) {
    const isCube = i < 5;
    const m = new THREE.Mesh(isCube ? cubeGeo : dropGeo, isCube ? frost : water);
    const s = isCube ? 0.75 + rnd() * 0.6 : 0.05 + rnd() * 0.1;
    m.scale.setScalar(s);
    m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    floaters.push({
      m, isCube,
      radius: 2.45 + rnd() * 0.55,
      angle: rnd() * Math.PI * 2,
      speed: (0.05 + rnd() * 0.08) * (rnd() > 0.5 ? 1 : -1),
      lift: (rnd() - 0.5) * 1.6,
      bob: rnd() * 6,
      spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6)
    });
    world.add(m);
  }

  // ---------- Acabado elegido en la portada (hielo, agua, aurora) ----------
  // Cambia poco a poco el color que tiñe el cristal, el agua y la luz de contra.
  const from = { ice: new THREE.Color(), water: new THREE.Color(), rim: new THREE.Color() };
  let blend = 1;
  function applyTint(k) {
    blend = Math.min(1, k);
    ice.attenuationColor.copy(from.ice).lerp(tint.ice, blend);
    frost.attenuationColor.copy(ice.attenuationColor);
    glassRing.attenuationColor.copy(ice.attenuationColor);
    water.attenuationColor.copy(from.water).lerp(tint.water, blend);
    rim.color.copy(from.rim).lerp(tint.rim, blend);
  }
  from.ice.copy(tint.ice); from.water.copy(tint.water); from.rim.copy(tint.rim);
  applyTint(1);
  addEventListener('nova:tint', e => {
    const next = TINTS[e.detail];
    if (!next || next === tint) return;
    from.ice.copy(ice.attenuationColor); from.water.copy(water.attenuationColor); from.rim.copy(rim.color);
    tint = next;
    blend = 0;
    paintBackdrop(backdropTex, tint.glow);
    if (calm || !running) { applyTint(1); render(); }
  });

  // ---------- Interacción ----------
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => {
    pointer.tx = e.clientX / innerWidth - 0.5;
    pointer.ty = e.clientY / innerHeight - 0.5;
  }, { passive: true });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  let visible = true;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) loop(); });
  io.observe(canvas);

  let logoReady = false, shown = false, running = false;
  const clock = new THREE.Clock();
  let t = 0;

  function frame(dt) {
    t += dt;
    if (blend < 1) applyTint(blend + dt * 1.5);
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    const scroll = Math.min(scrollY, 1200) / 1200;
    world.rotation.y = pointer.x * 0.35 + scroll * 0.9;
    world.rotation.x = pointer.y * 0.25 - scroll * 0.25;
    badge.position.y = Math.sin(t * 0.8) * 0.06;
    badge.rotation.y = pointer.x * 0.18 + Math.sin(t * 0.5) * 0.06;
    badge.rotation.x = pointer.y * 0.12;
    rings.forEach(r => {
      r.mesh.rotation.z += r.speed * dt;
      r.pivot.rotation.z += r.speed * 0.5 * dt;
      r.pivot.rotation.x = r.base[0] + Math.sin(t * 0.35 + r.phase) * 0.12;
      r.pivot.rotation.y = r.base[1] + Math.cos(t * 0.3 + r.phase) * 0.12;
    });
    floaters.forEach(f => {
      f.angle += f.speed * dt;
      f.m.position.set(Math.cos(f.angle) * f.radius, f.lift + Math.sin(t * 0.9 + f.bob) * 0.12, Math.sin(f.angle) * f.radius * 0.55);
      f.m.rotation.x += f.spin.x * dt;
      f.m.rotation.y += f.spin.y * dt;
    });
  }

  function render() {
    renderer.render(scene, camera);
    if (!shown && logoReady) { shown = true; host.classList.add('is-webgl'); }
  }

  function loop() {
    if (running || calm) return;
    running = true;
    clock.getDelta();
    renderer.setAnimationLoop(() => {
      if (!visible || document.hidden) { renderer.setAnimationLoop(null); running = false; return; }
      frame(Math.min(clock.getDelta(), 0.05));
      render();
    });
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  if (calm) {
    // Movimiento reducido: una pose fija, sin animación.
    frame(0);
    const still = () => { render(); if (!shown) requestAnimationFrame(still); };
    still();
  } else {
    loop();
  }
}

// Estudio para los reflejos: sala oscura + softboxes blancas, una fría y una cálida.
function studio() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16),
    new THREE.MeshBasicMaterial({ color: 0x15171b, side: THREE.BackSide })
  );
  s.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x9a9a98 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -8;
  s.add(floor);
  const box = (w, h, color, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...look);
    s.add(m);
  };
  box(10, 4, new THREE.Color(4, 4, 4), [0, 9, 4], [0, 0, 0]);         // cenital
  box(3, 12, new THREE.Color(3, 3, 3), [-11, 1, 3], [0, 0, 0]);       // lateral izquierda
  box(2, 10, new THREE.Color(1.6, 2.4, 3.2), [11, 0, -2], [0, 0, 0]); // contra fría
  box(6, 1.2, new THREE.Color(3, 2.4, 1.8), [3, -5, 8], [0, 0, 0]);   // rebote cálido
  box(14, 2, new THREE.Color(2.2, 2.2, 2.2), [0, 2, -12], [0, 0, 0]); // fondo
  return s;
}

// Tonos de cada acabado: absorción del hielo, del agua, luz de contra y brillo del fondo.
const TINTS = {
  hielo: { ice: new THREE.Color('#d6eefb'), water: new THREE.Color('#bfe3f5'), rim: new THREE.Color('#bfe6ff'), glow: '143,220,255' },
  agua: { ice: new THREE.Color('#bfe0ff'), water: new THREE.Color('#5fb0ff'), rim: new THREE.Color('#6fb8ff'), glow: '74,168,255' },
  aurora: { ice: new THREE.Color('#e4dcff'), water: new THREE.Color('#c4b0ff'), rim: new THREE.Color('#c9b4ff'), glow: '185,160,255' }
};

// Pinta el fondo que se refracta: estudio oscuro (el de la página) con un halo de luz
// y vetas brillantes; la refracción del hielo las curva y así se lee el volumen.
function paintBackdrop(tex, glow) {
  const c = tex.image;
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#050608';
  g.fillRect(0, 0, 1024, 1024);
  const rg = g.createRadialGradient(512, 512, 40, 512, 512, 560);
  rg.addColorStop(0, `rgba(${glow},.55)`);
  rg.addColorStop(0.45, `rgba(${glow},.16)`);
  rg.addColorStop(1, 'rgba(5,6,8,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 1024, 1024);
  g.lineWidth = 2.5;
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = `rgba(${i % 3 ? '255,255,255' : glow},${i % 2 ? 0.12 : 0.22})`;
    g.beginPath();
    const y = 60 + i * 115;
    g.moveTo(-20, y);
    g.bezierCurveTo(300, y - 90, 640, y + 120, 1044, y - 30);
    g.stroke();
  }
  tex.needsUpdate = true;
}

if (host && canvas) start();
