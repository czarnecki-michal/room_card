// "Digital twin": the Sweet Home 3D home rebuilt in WebGL (three.js) straight from the .sh3d file —
// floors with their textures, walls with their colours and openings, every model with its materials.
// Built as a separate bundle (dist/floorplan-twin.js) that the card loads only when the twin is opened.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readZipEntry, zipIndex } from './sh3d.js';
import { twinData, floorUv, wallProfiles, objectSize, DEFAULT_MATERIALS } from './twin-data.js';
import { wallOpenings, WALL_LEVELS } from './plan3d.js';

const decoder = new TextDecoder();
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', bmp: 'image/bmp' };

function sniffMime(bytes, name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (MIME[ext]) return MIME[ext];
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  return 'application/octet-stream';
}

// Reads the zip lazily and hands out blob URLs for its entries (textures).
class Archive {
  constructor(buffer) {
    this.buffer = buffer;
    this.urls = new Map();
  }

  has(name) {
    return zipIndex(this.buffer).has(name);
  }

  names() {
    return [...zipIndex(this.buffer).keys()];
  }

  async bytes(name) {
    return readZipEntry(this.buffer, name);
  }

  async text(name) {
    const b = await this.bytes(name);
    return b ? decoder.decode(b) : null;
  }

  async url(name) {
    if (!this.urls.has(name)) {
      const b = await this.bytes(name);
      this.urls.set(name, b ? URL.createObjectURL(new Blob([b], { type: sniffMime(b, name) })) : null);
    }
    return this.urls.get(name);
  }

  dispose() {
    for (const u of this.urls.values()) if (u) URL.revokeObjectURL(u);
    this.urls.clear();
  }
}

const dirOf = (name) => (name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '');

// A loading manager that maps relative file names (textures of a model) to blob URLs.
async function managerFor(archive, dir) {
  const map = new Map();
  if (dir) {
    for (const n of archive.names()) {
      if (n.startsWith(dir) && !/\.(obj|dae|mtl)$/i.test(n)) map.set(n.slice(dir.length), await archive.url(n));
    }
  }
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    const clean = decodeURIComponent(url.replace(/^\.\//, '').replace(/^.*\/\/[^/]*\//, ''));
    return map.get(clean) || map.get(clean.split('/').pop()) || url;
  });
  return manager;
}

// Sweet Home draws only surfaces: edge lines and points some models carry would show as
// unlit white wires (and lie about the model's size).
function withoutLines(root) {
  const drop = [];
  root.traverse((o) => {
    if (o.isLine || o.isLineSegments || o.isPoints) drop.push(o);
  });
  for (const o of drop) {
    if (o.geometry) o.geometry.dispose();
    o.removeFromParent();
  }
  return root;
}

async function loadModel(archive, name) {
  const text = await archive.text(name);
  if (!text) return null;
  const dir = dirOf(name);
  if (/^\s*<\?xml|<COLLADA/i.test(text.slice(0, 400))) {
    const manager = await managerFor(archive, dir);
    const dae = new ColladaLoader(manager).parse(text, '');
    return dae && withoutLines(dae.scene);
  }
  const loader = new OBJLoader();
  const lib = text.match(/^\s*mtllib\s+(.+?)\s*$/m);
  if (lib) {
    const mtl = await archive.text(dir + lib[1]);
    if (mtl) {
      const manager = await managerFor(archive, dir);
      const materials = new MTLLoader(manager).parse(mtl, '');
      materials.preload();
      loader.setMaterials(materials);
    }
  }
  const obj = withoutLines(loader.parse(text));
  // Sweet Home's built-in material names (OBJ files without their .mtl).
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      const known = DEFAULT_MATERIALS[String(m.name || '').toLowerCase().replace(/\.\d+$/, '')];
      if (known && !m.map && !lib) m.color.set(known);
    }
  });
  return obj;
}

const SHADOW_SIZE = 2048;

// The camera's first approach: how long it takes and how far round it turns.
const INTRO_MS = 2600;
const INTRO_TURN = -1.1;

export function createTwin(host, { url, buffer: given, level = 'medium', shadows = true, intro = true, tilt = 18, rotation = 0, onFrame, onStatus, onPick, onMove, onLost } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Shadows do not depend on the camera: redraw them only when the scene or its lights change,
  // not on every frame of orbiting (each lamp's shadow is six extra renders).
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.className = 'twin-canvas';
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  // A narrow lens from further away: a flat, map-like view with little perspective.
  const camera = new THREE.PerspectiveCamera(24, 1, 5, 20000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  // A map: one finger (left button) moves it, two fingers zoom and turn (right button turns).
  // It leans only a little, so the home never ends up on its side.
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.maxPolarAngle = THREE.MathUtils.degToRad(Math.min(80, Math.max(35, (Number(tilt) || 0) + 10)));
  controls.minDistance = 120;
  controls.screenSpacePanning = false; // along the floor
  controls.zoomToCursor = true;

  const hemi = new THREE.HemisphereLight(0xf4f6ff, 0x6a6058, 1.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3e0, 1.9);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 1.5;
  scene.add(sun, sun.target);

  const wallsGroup = new THREE.Group();
  const homeGroup = new THREE.Group();
  const extraGroup = new THREE.Group(); // objects added in the card (not in the Sweet Home file)
  scene.add(homeGroup, wallsGroup, extraGroup);
  const lampLights = [];

  let data = null;
  let archive = null;
  let center = new THREE.Vector3();
  // Doors and windows stop where the walls are cut; so does everything hanging above the cut.
  const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
  const openingObjects = [];
  const highObjects = [];
  let disposed = false;
  let raf = 0;
  let rotTween = null;
  const textures = new Map();
  const wallMaterials = new Map();

  const state = { level };
  const status = (s) => onStatus && onStatus(s);

  function render() {
    raf = 0;
    if (disposed) return;
    let more = controls.update();
    keepNear();
    if (introTween && homeView) {
      // The first look: the camera comes in from far and high on an arc, turning, and settles on the home view.
      // The clock starts on the third frame: the first ones compile shaders and can take a second.
      if (++introTween.frames <= 2) introTween.start = performance.now();
      const x = Math.min(1, (performance.now() - introTween.start) / INTRO_MS);
      const e = 1 - Math.pow(1 - x, 3);
      const off = homeView.pos.clone().sub(homeView.target);
      const len = off.length();
      const flat = Math.hypot(off.x, off.z) || 1;
      const elev = Math.atan2(off.y, flat);
      const yaw = Math.atan2(off.x, off.z) + INTRO_TURN * (1 - e);
      const pitch = elev + (Math.PI / 2 - 0.12 - elev) * 0.55 * (1 - e);
      const dist = len * (1 + 1.6 * (1 - e));
      controls.target.copy(homeView.target);
      camera.position.set(
        homeView.target.x + dist * Math.cos(pitch) * Math.sin(yaw),
        homeView.target.y + dist * Math.sin(pitch),
        homeView.target.z + dist * Math.cos(pitch) * Math.cos(yaw));
      camera.lookAt(controls.target);
      if (x >= 1) {
        introTween = null;
        shown = true;
      }
      more = true;
    }
    if (camTween) {
      const x = Math.min(1, (performance.now() - camTween.start) / 750);
      const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, e);
      camera.position.lerpVectors(camTween.fromPos, camTween.toPos, e);
      camera.lookAt(controls.target);
      if (x >= 1) camTween = null;
      more = true;
    }
    if (rotTween) {
      const now = performance.now();
      const x = Math.min(1, (now - rotTween.start) / 450);
      const e = 1 - Math.pow(1 - x, 3);
      const a = rotTween.from + (rotTween.to - rotTween.from) * e;
      const off = rotTween.offset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      camera.position.copy(controls.target).add(off);
      camera.lookAt(controls.target);
      if (x >= 1) rotTween = null;
      more = true;
    }
    renderer.render(scene, camera);
    if (onFrame) onFrame();
    if (more) request();
  }

  // Moving the map stops at the home's edge: it cannot be pushed off the screen.
  function keepNear() {
    if (!data || !userMoved || camTween || introTween) return;
    const b = data.bounds;
    const t = controls.target;
    const x = Math.min(b.maxX, Math.max(b.minX, t.x)) - t.x;
    const z = Math.min(b.maxY, Math.max(b.minY, t.z)) - t.z;
    if (!x && !z) return;
    t.x += x;
    t.z += z;
    camera.position.x += x;
    camera.position.z += z;
  }

  // The system may take the graphics away (a phone in the background). three.js sets itself up again
  // when it comes back; the shadows must be drawn anew, or the sun and lamps stay dark.
  canvas.addEventListener('webglcontextlost', () => { if (!disposed && onLost) onLost(); });
  canvas.addEventListener('webglcontextrestored', () => { if (!disposed) refreshShadows(); });

  function refreshShadows() {
    renderer.shadowMap.needsUpdate = true;
    request();
  }

  function request() {
    if (!raf && !disposed) raf = requestAnimationFrame(render);
  }

  let userMoved = false;
  let grabbed = null;
  let camTween = null;
  let introTween = null;
  let shown = false; // the home is built and the intro is over: icons may show
  function flyTo(pos, target) {
    rotTween = null;
    grabbed = null; // from here on the camera moves by itself
    if (introTween) shown = true;
    introTween = null;
    // What is left of a swing of the finger must not push the camera on.
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    camTween = { fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos: pos, toTarget: target, start: performance.now() };
    request();
  }

  // Closest distance along `dir` from `target` at which all `corners` fit the frame.
  function fitDistance(target, dir, corners, margin = 0.92) {
    const cam = camera.clone();
    cam.far = 1e6; // the far plane must not make far-away distances fail
    cam.updateProjectionMatrix();
    const fits = (dist) => {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld(true);
      return corners.every((c) => {
        const v = c.clone().project(cam);
        return v.z < 1 && Math.abs(v.x) < margin && Math.abs(v.y) < margin - 0.04;
      });
    };
    let lo = 1;
    let hi = 20000;
    for (let i = 0; i < 32; i++) {
      const m = (lo + hi) / 2;
      if (fits(m)) hi = m;
      else lo = m;
    }
    return hi;
  }

  // The floor point (plan cm) under a pointer position, or null.
  function floorAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return hit ? { x: hit.x, y: hit.z } : null;
  }

  // A tap (not a drag) on the canvas picks the floor point under it.
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  canvas.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    const tap = d && d.id === e.pointerId && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= (e.pointerType === 'touch' ? 15 : 6) && performance.now() - d.t <= 600;
    if (tap && onPick) onPick(floorAt(e.clientX, e.clientY));
  });
  controls.addEventListener('change', request);
  // A plain tap starts the controls too: only a changed camera counts as moved.
  const place3 = () => [...camera.position.toArray(), ...controls.target.toArray()];
  controls.addEventListener('start', () => {
    if (introTween) shown = true;
    introTween = null;
    camTween = null;
    grabbed = place3();
  });
  controls.addEventListener('change', () => {
    if (!grabbed || userMoved) return;
    if (place3().every((v, i) => Math.abs(v - grabbed[i]) < 3)) return;
    userMoved = true;
    if (onMove) onMove();
  });

  function resize() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Until the user moves the camera, keep the whole home framed.
    if (data && !userMoved) frameCamera();
    request();
  }

  async function textureFor(t) {
    const key = t.image;
    if (!textures.has(key)) {
      textures.set(key, (async () => {
        const u = await archive.url(t.image);
        if (!u) return null;
        const tex = await new THREE.TextureLoader().loadAsync(u);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        return tex;
      })().catch(() => null));
    }
    return textures.get(key);
  }

  async function buildFloors() {
    for (const room of data.rooms) {
      if (!room.floor) continue;
      const shape = new THREE.Shape(room.points.map(([x, y]) => new THREE.Vector2(x, -y)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2); // (x, -y, 0) -> (x, 0, y), facing up
      const mat = new THREE.MeshStandardMaterial({ color: room.floorColor || '#b9b2a6', roughness: 0.78, metalness: 0 });
      if (room.floorTexture) {
        const tex = await textureFor(room.floorTexture);
        if (tex) {
          const pos = geo.attributes.position;
          const uv = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) {
            const [u, v] = floorUv(pos.getX(i), pos.getZ(i), room.floorTexture);
            uv[i * 2] = u;
            uv[i * 2 + 1] = v;
          }
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          mat.map = tex;
          mat.color.set('#ffffff');
        }
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.2;
      mesh.receiveShadow = true;
      mesh.name = `floor:${room.id}`;
      mesh.userData.room = room.id;
      homeGroup.add(mesh);
    }
  }

  function wallMaterial(color) {
    const key = color || 'default';
    if (!wallMaterials.has(key)) {
      wallMaterials.set(key, new THREE.MeshStandardMaterial({ color: color || '#e8e3da', roughness: 0.92, metalness: 0 }));
    }
    return wallMaterials.get(key);
  }

  function applyCut() {
    const cut = data.wallHeight * (WALL_LEVELS[state.level] || 1);
    const full = state.level === 'high';
    cutPlane.constant = full ? 1e6 : cut + 0.5;
    for (const o of highObjects) o.obj.visible = full || o.elevation < cut;
  }

  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

  function buildWalls() {
    applyCut();
    for (const m of wallsGroup.children) m.geometry.dispose();
    wallsGroup.clear();
    const cut = data.wallHeight * (WALL_LEVELS[state.level] || 1);
    const cap = wallMaterial('#4a4f57');
    for (const w of data.walls) {
      if (w.arc) continue; // curved walls are not rebuilt
      const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const h = Math.min(w.height || data.wallHeight, cut);
      if (len < 1 || h < 1) continue;
      const ops = wallOpenings(w, data.openings, w.height || data.wallHeight);
      // Close the corners: joined ends reach (almost) half a thickness into the other wall,
      // stopping just short of its face so the two never fight over the same plane.
      const t = w.thickness || 10;
      const ext = Math.max(0, t / 2 - 0.4);
      for (const prof of wallProfiles(len, h, ops, w.joinStart ? -ext : 0, w.joinEnd ? len + ext : len)) {
        const shape = new THREE.Shape(prof.outline.map(([x, y]) => new THREE.Vector2(x, y)));
        shape.holes = prof.holes.map((hole) => new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
        const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, steps: 1 });
        geo.translate(0, 0, -t / 2);
        // Group 0 holds both faces (first the back, -z = left side, then the front, +z = right side).
        const g0 = geo.groups[0];
        const half = g0.count / 2;
        geo.clearGroups();
        geo.addGroup(g0.start, half, 1);
        geo.addGroup(g0.start + half, half, 2);
        geo.addGroup(g0.count, geo.attributes.position.count - g0.count, 0);
        const mesh = new THREE.Mesh(geo, [cap, wallMaterial(w.left), wallMaterial(w.right)]);
        mesh.position.set(w.x1, 0, w.y1);
        mesh.rotation.y = -Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        wallsGroup.add(mesh);
      }
      // Cut walls still stop light: an invisible full-height copy casts the shadows, so a lamp
      // (or the sun) does not shine over a low wall into the next room.
      const full = w.height || data.wallHeight;
      if (h < full - 1) {
        for (const prof of wallProfiles(len, full, ops, w.joinStart ? -ext : 0, w.joinEnd ? len + ext : len)) {
          const shape = new THREE.Shape(prof.outline.map(([x, y]) => new THREE.Vector2(x, y)));
          shape.holes = prof.holes.map((hole) => new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
          const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, steps: 1 });
          geo.translate(0, 0, -t / 2);
          const ghost = new THREE.Mesh(geo, shadowOnly);
          ghost.position.set(w.x1, 0, w.y1);
          ghost.rotation.y = -Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
          ghost.castShadow = true;
          wallsGroup.add(ghost);
        }
      }
    }
  }

  async function applyOverrides(obj, p) {
    const overrides = new Map(p.materials.filter((m) => m.color || m.texture).map((m) => [m.name, m]));
    if (!p.color && !p.texture && !overrides.size) return;
    const pieceTex = p.texture ? await textureFor(p.texture) : null;
    const cache = new Map();
    const swap = async (m) => {
      if (cache.has(m)) return cache.get(m);
      let o = overrides.get(m.name);
      if (!o && m.name) {
        // Collada material ids often carry suffixes ("Wood-material").
        for (const [k, v] of overrides) if (m.name.startsWith(k) || k.startsWith(m.name)) o = v;
      }
      let out = m;
      if (p.color || p.texture || o) {
        out = m.clone();
        const tex = o && o.texture ? await textureFor(o.texture) : pieceTex;
        const color = (o && o.color) || p.color;
        if (tex) {
          out.map = tex;
          if (out.color) out.color.set('#ffffff');
        } else if (color) {
          out.map = null;
          if (out.color) out.color.set(color);
        }
        out.needsUpdate = true;
      }
      cache.set(m, out);
      return out;
    };
    const meshes = [];
    obj.traverse((o) => o.isMesh && meshes.push(o));
    for (const mesh of meshes) {
      mesh.material = Array.isArray(mesh.material) ? await Promise.all(mesh.material.map(swap)) : await swap(mesh.material);
    }
  }

  // ---- objects added in the card: a model file from Home Assistant's www folder ----
  const external = new Map(); // url -> Promise<{ root, unit }> (unit: cm per model unit)
  let objectsKey = '';
  let objectsRun = 0;
  let objectErrors = [];

  function loadExternal(url) {
    if (!external.has(url)) {
      external.set(url, (async () => {
        const ext = (url.split('?')[0].split('.').pop() || '').toLowerCase();
        if (ext === 'glb' || ext === 'gltf') {
          const g = await new GLTFLoader().loadAsync(url);
          return { root: withoutLines(g.scene), unit: 100 }; // glTF is in metres
        }
        if (ext === 'dae') {
          const d = await new ColladaLoader().loadAsync(url);
          return { root: withoutLines(d.scene), unit: 100 }; // the loader applies the file's unit: metres
        }
        if (ext === 'obj') {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          const loader = new OBJLoader();
          const lib = text.match(/^\s*mtllib\s+(.+?)\s*$/m);
          if (lib) {
            const dir = url.slice(0, url.lastIndexOf('/') + 1);
            try {
              const materials = await new MTLLoader().setResourcePath(dir).loadAsync(dir + lib[1]);
              materials.preload();
              loader.setMaterials(materials);
            } catch (e) {
              /* no .mtl next to it: plain grey */
            }
          }
          return { root: withoutLines(loader.parse(text)), unit: 1 }; // Sweet Home style: centimetres
        }
        throw new Error(`nieobsługiwany format .${ext} (GLB, glTF, OBJ albo DAE)`);
      })());
    }
    return external.get(url);
  }

  async function buildObjects(list) {
    const run = ++objectsRun;
    const built = [];
    objectErrors = [];
    for (const o of list) {
      if (!o.url) continue;
      try {
        const { root, unit } = await loadExternal(o.url);
        if (run !== objectsRun) return;
        const box = new THREE.Box3().setFromObject(root, true);
        const size = box.getSize(new THREE.Vector3()).multiplyScalar(unit);
        const dims = objectSize({ w: size.x, d: size.z, h: size.y }, o);
        const obj = place(root, {
          x: Number(o.x) || 0, y: Number(o.y) || 0, elevation: Number(o.elevation) || 0,
          ...dims, angle: ((Number(o.angle) || 0) * Math.PI) / 180, rotation: null, mirrored: false, name: o.name || o.url,
        });
        if (obj) {
          obj.name = `object:${o.id || o.name || o.url}`;
          built.push(obj);
        }
      } catch (err) {
        external.delete(o.url); // try again after the file is fixed
        objectErrors.push(`${o.name || o.url}: ${err.message}`);
      }
    }
    if (run !== objectsRun) return;
    extraGroup.clear();
    for (const obj of built) extraGroup.add(obj);
    if (objectErrors.length) status({ phase: 'objects', errors: objectErrors });
    refreshShadows();
  }

  function clipToCut(obj) {
    const done = new Map();
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const one = (m) => {
        if (!done.has(m)) {
          const c = m.clone();
          c.clippingPlanes = [cutPlane];
          c.clipShadows = true;
          c.side = THREE.DoubleSide;
          done.set(m, c);
        }
        return done.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
  }

  // Sweet Home sizes every model to the piece's box: width (x) × height (y) × depth (z),
  // after its model rotation, then turns it by the piece angle around the vertical.
  function place(template, p) {
    const inner = template.clone(true);
    if (p.rotation && p.rotation.length === 9) {
      const r = p.rotation;
      const m = new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1);
      inner.applyMatrix4(m);
    }
    const mid = new THREE.Group();
    mid.add(inner);
    mid.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mid, true);
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    inner.position.sub(c);
    const outer = new THREE.Group();
    outer.add(mid);
    const sx = size.x > 1e-6 ? p.width / size.x : 1;
    const sy = size.y > 1e-6 ? p.height / size.y : 1;
    const sz = size.z > 1e-6 ? p.depth / size.z : 1;
    outer.scale.set(p.mirrored ? -sx : sx, sy, sz);
    outer.rotation.y = -p.angle;
    outer.position.set(p.x, p.elevation + p.height / 2, p.y);
    outer.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    outer.name = `piece:${p.name}`;
    return outer;
  }

  async function buildPieces() {
    const templates = new Map();
    const todo = data.pieces.filter((p) => p.model && p.width > 0 && p.height > 0 && p.depth > 0);
    let done = 0;
    for (const p of todo) {
      if (disposed) return;
      if (!templates.has(p.model)) {
        templates.set(p.model, await loadModel(archive, p.model).catch(() => null));
      }
      const template = templates.get(p.model);
      if (template) {
        const obj = place(template, p);
        if (obj) {
          await applyOverrides(obj, p);
          if (p.tag === 'doorOrWindow') clipToCut(obj);
          // Furniture stays whole at every wall level; only lamps hanging above the cut go.
          else if (p.tag === 'light' && p.elevation > 60) highObjects.push({ obj, elevation: p.elevation });
          homeGroup.add(obj);
          applyCut();
        }
      }
      done++;
      status({ phase: 'models', done, total: todo.length });
      if (done % 4 === 0) {
        refreshShadows();
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }

  let homeView = null;
  let lightsKey = '';
  let homeRadius = 500;
  // Daylight: level 0 (night) .. 1 (day); the sun where Home Assistant's sun.sun says it is.
  const daylight = { level: 1, azimuth: null, elevation: null };
  const DAY_SKY = new THREE.Color(0xf4f6ff);
  const NIGHT_SKY = new THREE.Color(0x7484b8);
  const DAY_GROUND = new THREE.Color(0x6a6058);
  const NIGHT_GROUND = new THREE.Color(0x2e3040);

  function placeSun() {
    const r = homeRadius;
    let dir = new THREE.Vector3(-0.8, 2.2, -0.6).normalize(); // upper left of the plan
    const { azimuth, elevation } = daylight;
    if (typeof azimuth === 'number' && typeof elevation === 'number' && elevation > 0) {
      // Azimuth from north, clockwise; Sweet Home's compass turns north on the plan.
      const th = (data ? data.north || 0 : 0) + (azimuth * Math.PI) / 180;
      const el = (Math.max(elevation, 4) * Math.PI) / 180;
      dir = new THREE.Vector3(Math.sin(th) * Math.cos(el), Math.sin(el), -Math.cos(th) * Math.cos(el));
    }
    sun.position.copy(center).addScaledVector(dir, r * 2.5);
    sun.target.position.copy(center);
  }

  function applyDaylight() {
    const l = Math.min(1, Math.max(0, daylight.level));
    // Night keeps a soft fill light: rooms stay readable, lamps that are on still stand out.
    hemi.intensity = 0.45 + 1.45 * l;
    hemi.color.copy(NIGHT_SKY).lerp(DAY_SKY, l);
    hemi.groundColor.copy(NIGHT_GROUND).lerp(DAY_GROUND, l);
    const up = typeof daylight.elevation !== 'number' || daylight.elevation > 0;
    sun.intensity = up ? 1.9 * l : 0;
    sun.visible = sun.intensity > 0.01;
    renderer.toneMappingExposure = 0.88 + 0.17 * l;
    placeSun();
    refreshShadows();
  }
  let focused = null;
  const view = { tilt, rotation };
  function frameCamera() {
    const keep = focused ? { pos: camera.position.clone(), target: controls.target.clone() } : null;
    const b = data.bounds;
    center = new THREE.Vector3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
    const radius = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 || 500;
    // The view: almost straight down, tilted a little towards the bottom of the plan, the same on every
    // screen (only the distance changes, to fit the home). tilt: degrees from vertical; rotation: degrees
    // round the vertical axis (0 = the plan's top at the top of the screen, as in 2D).
    const t = THREE.MathUtils.degToRad(Math.min(80, Math.max(3, Number(view.tilt) || 0)));
    const yaw = THREE.MathUtils.degToRad(Number(view.rotation) || 0);
    const dir = new THREE.Vector3(Math.sin(t) * Math.sin(yaw), Math.cos(t), Math.sin(t) * Math.cos(yaw)).normalize();
    // Closest distance at which the whole home fits the frame: its real outline (room floors and wall
    // ends, at the floor and at the walls' cut height), not the box around it, which on a turned or
    // L-shaped home has empty corners.
    const cut = data.wallHeight * (WALL_LEVELS[state.level] || 1);
    const flat = [];
    for (const r of data.rooms) for (const [x, y] of r.points) flat.push([x, y]);
    for (const w of data.walls) flat.push([w.x1, w.y1], [w.x2, w.y2]);
    if (!flat.length) for (const x of [b.minX, b.maxX]) for (const y of [b.minY, b.maxY]) flat.push([x, y]);
    const pts = [];
    for (const [x, y] of flat) pts.push(new THREE.Vector3(x - center.x, 0, y - center.z), new THREE.Vector3(x - center.x, cut, y - center.z));
    camera.far = 1e6; // set for real below
    camera.updateProjectionMatrix();
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * camera.aspect;
    const up = new THREE.Vector3(0, 1, 0);
    // A point q (from the centre) is in frame when |q·right| <= m·tanH·depth and |q·up| <= m·tanV·depth,
    // depth = dist + q·forward: the smallest dist that holds for every point.
    const distFor = (d) => {
      const f = d.clone().negate();
      const r = new THREE.Vector3().crossVectors(f, up).normalize();
      const u = new THREE.Vector3().crossVectors(r, f);
      let need = radius * 0.3;
      for (const q of pts) {
        const qf = q.dot(f);
        need = Math.max(need, Math.abs(q.dot(r)) / (0.94 * tanH) - qf, Math.abs(q.dot(u)) / (0.9 * tanV) - qf);
      }
      return need;
    };
    const dist = distFor(dir);
    if (keep) focused = keep;
    homeView = { pos: center.clone().addScaledVector(dir, dist), target: center.clone() };
    if (focused) {
      camera.position.copy(focused.pos);
      controls.target.copy(focused.target);
      camera.lookAt(focused.target);
    } else {
      controls.target.copy(center);
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.lookAt(center);
    }
    controls.maxDistance = dist * 3;
    camera.far = dist * 6;
    camera.updateProjectionMatrix();
    homeRadius = radius;
    placeSun();
    renderer.shadowMap.needsUpdate = true;
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -radius * 1.2;
    sc.right = sc.top = radius * 1.2;
    sc.near = 10;
    sc.far = radius * 6;
    sc.updateProjectionMatrix();
  }

  const ready = (async () => {
    status({ phase: 'download' });
    // The card hands over the bytes it already downloaded for the 2D plan.
    let buffer = given;
    if (!buffer) {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      buffer = await res.arrayBuffer();
    }
    archive = new Archive(buffer);
    const xml = await archive.text('Home.xml');
    if (!xml) throw new Error('To nie jest plik Sweet Home 3D (brak Home.xml)');
    data = twinData(xml);
    resize();
    frameCamera();
    await buildFloors();
    buildWalls();
    refreshShadows();
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (intro && !still && !userMoved && !focused) {
      introTween = { start: performance.now(), frames: 0 };
    } else shown = true;
    request();
    await buildPieces();
    status({ phase: 'done' });
    refreshShadows();
  })();
  ready.catch(() => {});

  return {
    ready,
    canvas,
    resize,
    // Plan point (cm) at a height (cm) -> pixels in the host, or null when behind the camera.
    project(x, y, z = 0) {
      const v = new THREE.Vector3(x, z, y).project(camera);
      if (v.z > 1 || v.z < -1) return null;
      return { x: ((v.x + 1) / 2) * host.clientWidth, y: ((1 - v.y) / 2) * host.clientHeight };
    },
    // What got built (tests, debugging).
    // Objects added in the card: [{ id, name, url, x, y, angle (deg), width, depth, height, elevation }].
    setObjects(list) {
      const key = JSON.stringify(list || []);
      if (key === objectsKey) return Promise.resolve();
      objectsKey = key;
      return buildObjects(list || []);
    },
    info() {
      let pieces = 0;
      homeGroup.children.forEach((o) => { if (o.name.startsWith('piece:')) pieces++; });
      return {
        walls: wallsGroup.children.filter((m) => m.material !== shadowOnly).length,
        floors: data ? data.rooms.length : 0,
        pieces,
        objects: extraGroup.children.length,
        objectErrors,
        lights: lampLights.filter((l) => l.visible).length,
        intro: !!introTween,
        daylight: daylight.level,
        sun: sun.visible ? sun.intensity : 0,
      };
    },
    setLevel(l) {
      if (!WALL_LEVELS[l] || l === state.level) return;
      state.level = l;
      if (data) {
        buildWalls();
        if (!userMoved) frameCamera();
      }
      refreshShadows();
    },
    // Fly into a room (its floor polygon in plan cm), keeping the viewing direction but steeper.
    focusRoom(points) {
      if (!data || !points || points.length < 3) return;
      let cx = 0;
      let cz = 0;
      points.forEach(([x, y]) => {
        cx += x;
        cz += y;
      });
      const target = new THREE.Vector3(cx / points.length, 0, cz / points.length);
      const dir = camera.position.clone().sub(controls.target).normalize();
      if (dir.y < 0.75) {
        const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
        dir.copy(flat.multiplyScalar(Math.sqrt(1 - 0.75 * 0.75))).setY(0.75);
      }
      const cut = data.wallHeight * (WALL_LEVELS[state.level] || 1);
      const corners = [];
      for (const [x, y] of points) corners.push(new THREE.Vector3(x, 0, y), new THREE.Vector3(x, cut, y));
      const dist = Math.max(controls.minDistance, fitDistance(target, dir, corners, 0.86));
      const pos = target.clone().addScaledVector(dir, dist);
      focused = { pos, target };
      flyTo(pos.clone(), target.clone());
    },
    // Rooms picked in a popup (the vacuum): their floors in the given colour.
    highlight(ids, color = '#5465e8') {
      const set = new Set(ids);
      for (const o of homeGroup.children) {
        if (!o.userData.room) continue;
        const on = set.has(o.userData.room);
        o.material.emissive.set(on ? color : '#000000');
        o.material.emissiveIntensity = on ? 0.75 : 1;
      }
      request();
    },
    lost() {
      return renderer.getContext().isContextLost();
    },
    // Built and done flying in: the card shows its icons then.
    shown() {
      return shown;
    },
    cameraState() {
      return { distance: camera.position.distanceTo(controls.target), target: controls.target.toArray(), polar: THREE.MathUtils.radToDeg(controls.getPolarAngle()) };
    },
    focusHome() {
      focused = null;
      userMoved = false;
      if (homeView) flyTo(homeView.pos.clone(), homeView.target.clone());
    },
    rotate(deg) {
      userMoved = true;
      if (onMove) onMove();
      if (introTween) shown = true;
      introTween = null;
      const offset = camera.position.clone().sub(controls.target);
      const cur = rotTween ? rotTween : null;
      rotTween = { start: performance.now(), from: 0, to: (deg * Math.PI) / 180, offset: cur ? cur.offset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), cur.to) : offset };
      request();
    },
    // Top (cm above the floor) of an object added in the card, or null while it is not built.
    objectTop(id) {
      const obj = extraGroup.getObjectByName(`object:${id}`);
      if (!obj) return null;
      if (obj.userData.top === undefined) obj.userData.top = new THREE.Box3().setFromObject(obj).max.y;
      return obj.userData.top;
    },
    // Outdoor light: { level 0..1, azimuth, elevation } (degrees, from sun.sun; may be absent).
    setDaylight(d) {
      Object.assign(daylight, d);
      applyDaylight();
    },
    // Lamps that are on in Home Assistant: [{ x, y, z, color: '#rrggbb', level: 0..1 }].
    // They light their room (walls stop them, even cut ones), most noticeably at night.
    setLights(list) {
      const key = JSON.stringify(list);
      if (key === lightsKey) return;
      lightsKey = key;
      while (lampLights.length < list.length && lampLights.length < 8) {
        const l = new THREE.PointLight(0xffffff, 0, 650, 0);
        if (shadows && lampLights.length < 6) {
          l.castShadow = true;
          l.shadow.mapSize.set(512, 512);
          l.shadow.bias = -0.003;
          l.shadow.camera.near = 5;
          l.shadow.camera.far = 700;
        }
        lampLights.push(l);
        scene.add(l);
      }
      lampLights.forEach((l, i) => {
        const s = list[i];
        l.visible = !!s;
        if (!s) return;
        l.position.set(s.x, s.z ?? 200, s.y);
        l.color.set(s.color || '#ffd9a0');
        l.intensity = 2.2 * (s.level ?? 1);
      });
      refreshShadows();
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      controls.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      for (const t of textures.values()) t.then((x) => x && x.dispose());
      renderer.dispose();
      renderer.forceContextLoss(); // give the graphics memory back at once
      if (archive) archive.dispose();
      canvas.remove();
    },
  };
}
