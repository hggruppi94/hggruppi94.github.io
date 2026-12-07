/* Sensory Rooms in VR (Meta Quest browser and other WebXR headsets).
   The room keeps drawing into its own canvas; here that canvas is wrapped all the way round a seated
   viewer as a soft cylinder of light. Controller or hand rays touch the room exactly like a finger does.
   Pinch or trigger = touch. Grip (or thumbstick left/right) = next room. Everything stays slow and calm. */
import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';

const X = window.Room && window.Room.xr;
const btns = [document.getElementById('bVR'), document.getElementById('startVR')].filter(Boolean);

// Room canvas size while in VR: wide enough to wrap 360 degrees without looking blurry, small enough to draw every frame.
const PW = 3072, PH = 960, R = 1.7, HEIGHT = (2 * Math.PI * R) * PH / PW;

let renderer, scene3, camera, tex, wall, floor, ceil, label, labelTex, labelT = 0, session = null;
const ctrls = [];

async function supported() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch (e) { return false; }
}
supported().then(ok => { if (ok && X) btns.forEach(b => { b.hidden = false; b.addEventListener('click', enter); }); });

function build() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFoveation(0.5);
  renderer.domElement.style.display = 'none'; document.body.appendChild(renderer.domElement);
  scene3 = new THREE.Scene(); scene3.background = new THREE.Color('#05060f');
  camera = new THREE.PerspectiveCamera(70, 1, 0.05, 50);

  tex = new THREE.CanvasTexture(X.canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; // seen from inside, so flip
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HEIGHT, 128, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
  wall.position.y = HEIGHT / 2 - 0.25; // the room's lower edge sits just below the floor, its middle near a seated child's eyes
  scene3.add(wall);
  // floor and ceiling take on the room's own colours so the space feels closed and soft
  floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshBasicMaterial({ color: '#0b0b1c' }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.001; scene3.add(floor);
  ceil = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshBasicMaterial({ color: '#0b0b1c' }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = wall.position.y + HEIGHT / 2 - 0.001; scene3.add(ceil);

  // room name card that floats in front for a few seconds, then fades
  const lc = document.createElement('canvas'); lc.width = 1024; lc.height = 192; labelTex = new THREE.CanvasTexture(lc); labelTex.colorSpace = THREE.SRGBColorSpace;
  label = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.225), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, opacity: 0, depthTest: false }));
  label.renderOrder = 10; scene3.add(label);

  const cmf = new XRControllerModelFactory(), hmf = new XRHandModelFactory();
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 1, 6).translate(0, 0.5, 0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#dfe6ff', transparent: true, opacity: 0.35 }));
    c.add(ray);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0.85 }));
    dot.visible = false; scene3.add(dot);
    const st = { c, ray, dot, id: 'xr' + i, down: false, hit: null, flick: 0 };
    c.addEventListener('selectstart', () => { if (st.hit) { st.down = true; X.down(st.id, st.hit.x, st.hit.y, 'xr'); } });
    c.addEventListener('selectend', () => { if (st.down) { st.down = false; X.up(st.id); } });
    c.addEventListener('squeezestart', () => nextRoom(1));
    c.addEventListener('connected', e => { st.src = e.data; });
    c.addEventListener('disconnected', () => { st.src = null; if (st.down) { st.down = false; X.up(st.id); } });
    scene3.add(c);
    const g = renderer.xr.getControllerGrip(i); g.add(cmf.createControllerModel(g)); scene3.add(g);
    const h = renderer.xr.getHand(i); h.add(hmf.createHandModel(h, 'mesh')); scene3.add(h);
    ctrls.push(st);
  }
}

function showLabel(text) {
  const lc = labelTex.image, g = lc.getContext('2d');
  g.clearRect(0, 0, lc.width, lc.height);
  g.fillStyle = 'rgba(16,16,40,.72)'; g.beginPath(); g.roundRect(8, 8, lc.width - 16, lc.height - 16, 80); g.fill();
  g.fillStyle = '#eef0ff'; g.font = '700 84px ui-rounded, "Nunito", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, lc.width / 2, lc.height / 2 + 4);
  labelTex.needsUpdate = true; labelT = 4.5;
  // place it a little below eye level, in the direction the child is facing
  const cam = session ? renderer.xr.getCamera() : camera, dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); dir.y = 0;
  if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
  const p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
  label.position.set(p.x + dir.x * 1.1, (p.y || 1.1) - 0.25, p.z + dir.z * 1.1); label.lookAt(p.x, label.position.y, p.z);
}
let switching = 0;
function nextRoom(by) { if (switching > 0) return; switching = 1.2; showLabel(X.go(by)); }

// a tiny copy of the room picture, read now and then, gives the floor and ceiling their colours
const tiny = document.createElement('canvas'); tiny.width = 1; tiny.height = 8; const tg = tiny.getContext('2d', { willReadFrequently: true });
let tintT = 0;
function tint() {
  tg.drawImage(X.canvas, 0, 0, 1, 8); const d = tg.getImageData(0, 0, 1, 8).data;
  const top = new THREE.Color(d[0] / 255, d[1] / 255, d[2] / 255), bot = new THREE.Color(d[28] / 255, d[29] / 255, d[30] / 255);
  ceil.material.color.lerp(top.convertSRGBToLinear().multiplyScalar(0.8), 0.3);
  floor.material.color.lerp(bot.convertSRGBToLinear().multiplyScalar(0.55), 0.3);
}

const ray = new THREE.Raycaster(), m4 = new THREE.Matrix4();
let last = 0;
function frame(time) {
  const dt = last ? Math.min(0.05, (time - last) / 1000) : 0.016; last = time;
  for (const st of ctrls) {
    // thumbstick flick left/right also changes room
    const gp = st.src && st.src.gamepad;
    if (gp && gp.axes.length >= 4) { const ax = gp.axes[2]; if (Math.abs(ax) > 0.8 && !st.flick) { st.flick = 1; nextRoom(ax > 0 ? 1 : -1); } else if (Math.abs(ax) < 0.3) st.flick = 0; }
    m4.identity().extractRotation(st.c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(st.c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(m4);
    const hit = st.src ? ray.intersectObject(wall, false)[0] : null;
    if (hit && hit.uv) {
      st.hit = { x: (1 - hit.uv.x) * PW, y: (1 - hit.uv.y) * PH };
      st.dot.visible = true; st.dot.position.copy(hit.point); st.ray.scale.z = hit.distance;
      if (st.down) X.move(st.id, st.hit.x, st.hit.y);
    } else { st.hit = null; st.dot.visible = false; st.ray.scale.z = 0.4; }
  }
  X.step(performance.now()); tex.needsUpdate = true;
  if ((tintT -= dt) <= 0) { tintT = 0.5; tint(); }
  if (switching > 0) switching -= dt;
  if (labelT > 0) { labelT -= dt; label.material.opacity = Math.min(1, labelT / 1.2, (4.5 - labelT) / 0.6); }
  renderer.render(scene3, camera);
}

async function enter() {
  if (session) return;
  if (!renderer) build();
  try {
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
  } catch (e) { session = null; return; }
  X.enter(PW, PH); tex.needsUpdate = true;
  session.addEventListener('end', () => {
    session = null; renderer.setAnimationLoop(null);
    for (const st of ctrls) if (st.down) { st.down = false; X.up(st.id); }
    X.exit();
  });
  await renderer.xr.setSession(session);
  last = 0; renderer.setAnimationLoop(frame);
  setTimeout(() => showLabel(X.name), 400);
}

/* Desktop look-around preview for checking a room without a headset: add ?vrtest=1 to the address.
   Drag to look around, click to touch. */
if (X && new URLSearchParams(location.search).has('vrtest')) {
  build(); X.enter(PW, PH);
  const el = renderer.domElement; el.style.cssText = 'display:block;position:fixed;inset:0;z-index:50;width:100%;height:100%;cursor:grab';
  const fit = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', fit); fit();
  camera.position.set(0, 1.1, 0); camera.rotation.order = 'YXZ';
  let yaw = 0, pitch = 0, drag = null;
  const touchAt = e => { const v = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(v, camera); const h = ray.intersectObject(wall, false)[0]; return h && h.uv ? { x: (1 - h.uv.x) * PW, y: (1 - h.uv.y) * PH } : null; };
  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; const h = touchAt(e); if (h && e.shiftKey === false) { X.down('test', h.x, h.y, 'xr'); drag.touch = true; } });
  el.addEventListener('pointermove', e => { if (!drag) return; if (e.buttons === 2 || e.altKey) { yaw += (e.clientX - drag.x) * 0.005; pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - drag.y) * 0.005)); drag.x = e.clientX; drag.y = e.clientY; } else if (drag.touch) { const h = touchAt(e); if (h) X.move('test', h.x, h.y); } });
  el.addEventListener('pointerup', () => { if (drag && drag.touch) X.up('test'); drag = null; });
  el.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { if (e.key === 'ArrowRight') yaw -= 0.3; if (e.key === 'ArrowLeft') yaw += 0.3; if (e.key === 'n') nextRoom(1); });
  window.vrTest = { look(y, p) { yaw = y; pitch = p || 0; }, next: () => nextRoom(1) };
  renderer.setAnimationLoop(t => { camera.rotation.set(pitch, yaw, 0); frame(t); });
  setTimeout(() => showLabel(X.name), 400);
}
