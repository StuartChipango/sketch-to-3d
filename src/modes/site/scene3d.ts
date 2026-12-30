import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SiteDoc } from './model';
import { siteModel } from './models3d';
import { bounds, centroid } from '../../core/geometry';

export class Scene3D {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  controls: OrbitControls;
  root = new THREE.Group();
  sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private ro: ResizeObserver;
  private raf = 0;
  private dirty = true;
  walking = false;
  private yaw = 0;
  private pitch = 0;
  private move = 0;
  private lastFit = '';

  constructor(public host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('aria-label', '3D view of the site');
    host.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(0xe3ecf1);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c7a8, 1.6));
    this.sun.position.set(-30, 50, 25);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target, this.root);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.addEventListener('change', () => (this.dirty = true));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.bindWalk();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.walking) this.stepWalk();
      else this.controls.update();
      if (this.dirty) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
    };
    loop();
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  update(doc: SiteDoc) {
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    this.root.clear();
    this.root.add(siteModel(doc));
    const key = JSON.stringify(doc.plot);
    if (key !== this.lastFit) { this.lastFit = key; this.fit(doc); }
    this.dirty = true;
  }

  /** Corner view that frames the whole plot. */
  fit(doc: SiteDoc) {
    const pts = doc.plot.length ? doc.plot : [{ x: -10, y: -10 }, { x: 10, y: 10 }];
    const b = bounds(pts), c = centroid(pts);
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 10);
    this.controls.target.set(c.x, 0, c.y);
    this.camera.position.set(c.x + size * 0.95, size * 0.85, c.y + size * 1.05);
    this.sun.target.position.set(c.x, 0, c.y);
    this.sun.position.set(c.x - size, size * 1.6, c.y + size * 0.6);
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = sc.bottom = -size; sc.right = sc.top = size; sc.far = size * 6;
    sc.updateProjectionMatrix();
    this.controls.update();
    this.dirty = true;
  }

  /** Set the camera to a named view and return a PNG of it. */
  snapshot(doc: SiteDoc, view: 'front' | 'side' | 'top' | 'corner', w = 1600, h = 1000): string {
    const pts = doc.plot.length ? doc.plot : [{ x: -10, y: -10 }, { x: 10, y: 10 }];
    const b = bounds(pts), c = centroid(pts);
    const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 10);
    const cam = new THREE.PerspectiveCamera(35, w / h, 0.1, 2000);
    const pos: Record<string, [number, number, number]> = {
      front: [c.x, size * 0.35, b.maxY + size * 1.5],
      side: [b.maxX + size * 1.5, size * 0.35, c.y],
      top: [c.x, size * 2.1, c.y + 0.001],
      corner: [c.x + size * 1.0, size * 0.8, c.y + size * 1.1],
    };
    cam.position.set(...pos[view]);
    cam.lookAt(c.x, 0, c.y);
    const prevSize = this.renderer.getSize(new THREE.Vector2());
    const prevRatio = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, cam);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.renderer.setPixelRatio(prevRatio);
    this.renderer.setSize(prevSize.x, prevSize.y, false);
    this.dirty = true;
    return url;
  }

  /* ---- Walk around: drag to look, hold the arrows to walk. ---- */
  startWalk(doc: SiteDoc) {
    const gate = doc.items.find((i) => i.kind === 'gate');
    const c = centroid(doc.plot.length ? doc.plot : [{ x: 0, y: 0 }]);
    const start = gate ? { x: gate.x, y: gate.y } : { x: c.x, y: bounds(doc.plot.length ? doc.plot : [c]).maxY + 2 };
    this.camera.position.set(start.x, 1.7, start.y + 1);
    this.yaw = Math.atan2(c.x - start.x, -(c.y - start.y)) ;
    this.pitch = 0;
    this.walking = true;
    this.controls.enabled = false;
    this.applyLook();
  }
  stopWalk(doc: SiteDoc) {
    this.walking = false;
    this.move = 0;
    this.controls.enabled = true;
    this.lastFit = '';
    this.fit(doc);
  }
  setMove(v: number) { this.move = v; }
  private applyLook() {
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    this.camera.lookAt(this.camera.position.clone().add(dir));
    this.dirty = true;
  }
  private stepWalk() {
    if (!this.move) return;
    this.camera.position.x += Math.sin(this.yaw) * this.move * 0.12;
    this.camera.position.z += -Math.cos(this.yaw) * this.move * 0.12;
    this.applyLook();
  }
  private bindWalk() {
    let last: { x: number; y: number } | null = null;
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => { if (this.walking) { last = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); } });
    el.addEventListener('pointermove', (e) => {
      if (!this.walking || !last) return;
      this.yaw += (e.clientX - last.x) * 0.005;
      this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - (e.clientY - last.y) * 0.005));
      last = { x: e.clientX, y: e.clientY };
      this.applyLook();
    });
    el.addEventListener('pointerup', () => (last = null));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
