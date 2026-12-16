import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { MeshBVH } from 'three-mesh-bvh';
import { OrganModel, type Pickable } from '../src/viewer/organ';

describe('heart section fragments', () => {
  it('drops a severed end viewed along its length, preserves wide branches and restores the index', () => {
    const model = new OrganModel('heart', new Map());
    const geometry = new THREE.BufferGeometry();
    // The first two triangles are connected only above z=0. The third
    // shares a split seam vertex with the second. The fourth is a small disconnected tip.
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 1, 0, 0, -1, 0.1, 0, -10,
      2, 0, -1, 2, 0.1, -1,
      2, 0.1, -1, 5, 1, -1, 5, 0, -1,
      7, 0, -1, 7, 0.1, -1, 7.1, 0, -1
    ], 3));
    const indices = [0, 1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10];
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry);
    mesh.userData.lw = { clip: 1 };
    const pick: Pickable = {
      id: 'branch', mesh, center: new THREE.Vector3(), radius: 10, samples: new Float32Array(),
      bvh: new MeshBVH(geometry.clone() as ConstructorParameters<typeof MeshBVH>[0])
    };
    model.pickables.set(pick.id, pick);
    const plane = new THREE.Vector4(0, 0, 1, 0);
    for (const slab of [null, new THREE.Vector4(0, 0, -1, -2)]) {
      model.cullFragments(plane, slab, () => 0.5);
      expect(geometry.drawRange.count).toBe(6);
      expect(Array.from(geometry.index!.array.slice(0, 6))).toEqual(indices.slice(3, 9));
      expect(pick.culled?.[1]).toBe(1);
      expect(pick.culled?.[8]).toBe(1);
      model.cullFragments(slab ? null : new THREE.Vector4(0, 0, 1, -2), null, () => 0.5);
      expect(Array.from(geometry.index!.array)).toEqual(indices);
      expect(geometry.drawRange.count).toBe(Infinity);
      expect(pick.culled).toBeUndefined();
    }
  });
});
