/**
 * Post-processing: screen-space ambient occlusion over the scene pass.
 *
 * WebGPU runs ground-truth AO (GTAO, horizon search) at half resolution with
 * a depth-aware denoise; WebGL 2 runs the cheaper single-tap SSAO with its
 * built-in blur. Both reconstruct normals from depth, so the scene is drawn
 * once. The scene pass keeps a stencil buffer for the section caps.
 */
import * as THREE from 'three/webgpu';
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as TSLTyped from 'three/tsl';
import { ao as aoTyped } from 'three/addons/tsl/display/GTAONode.js';
import { ssao as ssaoTyped } from 'three/addons/tsl/display/SSAONode.js';
import { denoise as denoiseTyped } from 'three/addons/tsl/display/DenoiseNode.js';

const TSL = TSLTyped as any;
const { pass, vec4, mix, uniform, mrt, output, normalView } = TSL;
// the addon typings require a normal node; passing null makes them reconstruct normals from depth
const ao = aoTyped as any;
const ssao = ssaoTyped as any;
const denoise = denoiseTyped as any;

export interface PostChain {
  pipeline: THREE.RenderPipeline;
  /** 0 = AO off, 1 = full strength */
  strength: { value: number };
  /** Scale the AO radius to the organ (bounding radius in metres). */
  setScale(radius: number): void;
  render(): void;
  dispose(): void;
}

export function createPostChain(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, backend: 'webgpu' | 'webgl'): PostChain {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera, { stencilBuffer: true });
  const depth = scenePass.getTextureNode('depth');
  const strength = uniform(1);
  let occlusion: any;
  let setScale: (r: number) => void;
  if (backend === 'webgpu') {
    const g = ao(depth, null, camera) as any;
    g.resolutionScale = 0.5;
    g.samples.value = 12;
    g.distanceExponent.value = 1.6;
    g.scale.value = 1.1;
    setScale = (r) => {
      g.radius.value = 0.16 * r;
      g.thickness.value = 0.12 * r;
    };
    occlusion = denoise(g.getTextureNode(), depth, null, camera) as any;
    occlusion.radius.value = 6;
  } else {
    // SSAO needs a normal buffer: write view-space normals as a second target
    scenePass.setMRT(mrt({ output, normal: normalView }));
    const s = ssao(depth, scenePass.getTextureNode('normal'), camera) as any;
    s.resolutionScale = 0.5;
    s.samples.value = 8;
    s.intensity.value = 1.1;
    setScale = (r) => {
      s.radius.value = 0.14 * r;
    };
    occlusion = s.getTextureNode();
  }
  setScale(0.07);
  const color = scenePass.getTextureNode('output');
  const aoValue = mix(1, occlusion.r, strength);
  pipeline.outputNode = vec4(color.rgb.mul(aoValue), color.a);
  return {
    pipeline,
    strength,
    setScale,
    render: () => pipeline.render(),
    dispose: () => pipeline.dispose()
  };
}
