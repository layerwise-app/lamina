/**
 * Studio lighting environment: a dim, warm room (as if inside the chest) with
 * three softboxes (a large warm key upper left, a soft fill to the right, a
 * narrow rim strip behind) and a faint overhead bounce. It is pre-filtered into a
 * PMREM so wet and glossy tissue picks up soft, believable highlights, the
 * way an anatomy photograph is lit.
 */
import * as THREE from 'three/webgpu';

function softbox(scene: THREE.Scene, w: number, h: number, pos: [number, number, number], color: string, intensity: number) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
  const box = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  box.position.set(...pos);
  box.lookAt(0, 0, 0);
  scene.add(box);
}

export function studioScene(): THREE.Scene {
  const scene = new THREE.Scene();
  // room: darker below, a soft grey band at the horizon, dim above
  const room = new THREE.SphereGeometry(20, 48, 24);
  const pos = room.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const below = new THREE.Color('#120806');
  const band = new THREE.Color('#4a2c25');
  const above = new THREE.Color('#231512');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 20;
    if (y < 0) c.copy(band).lerp(below, Math.min(1, -y * 1.6));
    else c.copy(band).lerp(above, Math.min(1, y * 1.4));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  room.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(room, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  softbox(scene, 9, 7, [-8, 9, 10], '#ffe9d8', 7); // key
  softbox(scene, 8, 9, [12, 1.5, 6], '#f3dcd4', 2.0); // fill
  softbox(scene, 14, 1.6, [1, 6, -12], '#fff0e6', 6); // rim strip
  softbox(scene, 10, 10, [0, 16, 0], '#f2e4dc', 1.0); // overhead bounce
  softbox(scene, 12, 4, [0, -10, 6], '#5a2a20', 1.1); // warm floor bounce
  return scene;
}
