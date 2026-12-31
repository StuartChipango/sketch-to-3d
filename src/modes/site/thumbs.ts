import * as THREE from 'three';
import { itemModel } from './models3d';
import type { CatalogEntry } from './catalog';

/** Picker pictures are rendered from the same 3D models the scene uses, so they always match. */
let renderer: THREE.WebGLRenderer | null = null;
const cache = new Map<string, string>();

export function thumb(e: CatalogEntry): string {
  try { return draw(e); } catch (err) { console.error('Picture could not be drawn', err); return ''; }
}
function draw(e: CatalogEntry): string {
  if (cache.has(e.kind)) return cache.get(e.kind)!;
  renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(320, 240, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c7a8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-20, 40, 25);
  scene.add(sun);
  const w = e.kind === 'gate' ? 4 : e.w, d = e.kind === 'gate' ? 2 : e.d;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.4, d + 2), new THREE.MeshLambertMaterial({ color: 0x9ad98f }));
  base.position.y = -0.2;
  scene.add(base);
  scene.add(itemModel({ id: 't', kind: e.kind, x: 0, y: 0, w: e.w, d: e.d, rot: 0 }));
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3()).length();
  const c = box.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 500);
  cam.position.set(c.x + size * 0.95, c.y + size * 0.85, c.z + size * 1.15);
  cam.lookAt(c);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  cache.set(e.kind, url);
  return url;
}
