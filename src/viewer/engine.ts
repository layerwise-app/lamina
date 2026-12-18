/**
 * Renderer, scene, camera, controls and the frame loop.
 *
 * WebGPURenderer falls back to WebGL 2 on its own when WebGPU is missing;
 * `?renderer=webgl` forces the fallback. Rendering pauses while the tab is
 * hidden, and the pixel ratio adapts to keep the frame rate up.
 */
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LIGHTS, U } from './materials';
import { createPostChain, type PostChain } from './post';
import { studioScene } from './studio';

export type Backend = 'webgpu' | 'webgl';
export type FrameCallback = (dt: number, t: number) => void;

export interface EngineOptions {
  forceWebGL?: boolean;
  reducedMotion?: boolean;
  /** screen-space ambient occlusion (default on) */
  ao?: boolean;
}

export class Engine {
  renderer!: THREE.WebGPURenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.002, 20);
  controls!: OrbitControls;
  backend: Backend = 'webgl';
  reducedMotion: boolean;
  /** frame time statistics (ms), for the adaptive resolution and for tests */
  stats = { frameMs: 16.7, dpr: 1, frames: 0 };
  private callbacks = new Set<FrameCallback>();
  private resizeObserver?: ResizeObserver;
  private last = 0;
  private running = false;
  private baseDpr = 1;
  private dprScale = 1;
  private slowFor = 0;
  private fastFor = 0;
  private disposed = false;
  post: PostChain | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly opts: EngineOptions = {}
  ) {
    this.reducedMotion = !!opts.reducedMotion;
  }

  async init() {
    const renderer = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: true, alpha: true, stencil: true, forceWebGL: !!this.opts.forceWebGL });
    await renderer.init();
    this.renderer = renderer;
    const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean };
    this.backend = backend.isWebGPUBackend ? 'webgpu' : 'webgl';
    renderer.setClearColor(0x000000, 0);
    // ACES filmic: deep, saturated tissue reds with a soft shoulder on the wet highlights
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    this.baseDpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 2 : 1.75);
    renderer.setPixelRatio(this.baseDpr);
    this.stats.dpr = this.baseDpr;

    // a warm, dim environment (pre-filtered softboxes) for wet reflections and ambient light
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(studioScene(), 0.035).texture;
    this.scene.environmentIntensity = 0.26;
    pmrem.dispose();

    // camera-relative warm key, soft fill and rim, so the organ reads well from every side
    const light = (l: (typeof LIGHTS)[keyof typeof LIGHTS]) => {
      const d = new THREE.DirectionalLight(l.color, l.intensity);
      d.position.set(l.dir[0], l.dir[1], l.dir[2]);
      return d;
    };
    this.camera.add(light(LIGHTS.key), light(LIGHTS.fill), light(LIGHTS.rim));
    this.scene.add(new THREE.HemisphereLight('#f4e2d8', '#3a1c16', 0.18), this.camera);

    // screen-space ambient occlusion (GTAO on WebGPU, SSAO on WebGL 2)
    if (this.opts.ao !== false) {
      try {
        this.post = createPostChain(renderer, this.scene, this.camera, this.backend);
      } catch {
        this.post = null;
      }
    }

    const controls = new OrbitControls(this.camera, this.canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.rotateSpeed = 0.7;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.8;
    controls.screenSpacePanning = true;
    controls.zoomToCursor = true;
    controls.minDistance = 0.02;
    controls.maxDistance = 2;
    this.controls = controls;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.start();
  }

  onFrame(cb: FrameCallback) {
    this.callbacks.add(cb);
    return () => this.callbacks.delete(cb);
  }

  /** Screen space covered by side panels (CSS px); the view centres on what is left. */
  private insets = { left: 0, right: 0, bottom: 0, top: 0 };

  setInsets(left: number, right: number, bottom = 0, top = 0) {
    const i = this.insets;
    if (i.left === left && i.right === right && i.bottom === bottom && i.top === top) return;
    this.insets = { left, right, bottom, top };
    this.resize();
  }

  /** Aspect ratio of the uncovered part of the canvas, for framing. */
  fitAspect() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    return Math.max(0.3, (w - this.insets.left - this.insets.right) / Math.max(1, h - this.insets.bottom - this.insets.top));
  }

  /** Fractions of the canvas width and height left uncovered by the panels. */
  freeFraction() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    return { x: Math.max(0.2, (w - this.insets.left - this.insets.right) / w), y: Math.max(0.2, (h - this.insets.bottom - this.insets.top) / h) };
  }

  /** The uncovered part of the canvas in normalised device coordinates. */
  freeNdc() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    return { x0: -1 + (2 * this.insets.left) / w, x1: 1 - (2 * this.insets.right) / w, y0: -1 + (2 * this.insets.bottom) / h, y1: 1 - (2 * this.insets.top) / h };
  }

  resize() {
    if (!this.renderer) return;
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const dx = (this.insets.left - this.insets.right) / 2;
    const dy = (this.insets.bottom - this.insets.top) / 2;
    if (dx || dy) this.camera.setViewOffset(w, h, -dx, dy, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop(this.tick);
  }

  stop() {
    this.running = false;
    this.renderer?.setAnimationLoop(null);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    U.time.value = now / 1000;
    this.controls.update(dt);
    for (const cb of this.callbacks) cb(dt, now / 1000);
    if (this.post) this.post.render();
    else this.renderer.render(this.scene, this.camera);
    this.adapt(dt * 1000);
  };

  /** Lower the pixel ratio when frames are slow; restore it when there is headroom. */
  private adapt(ms: number) {
    this.stats.frames++;
    this.stats.frameMs = this.stats.frameMs * 0.93 + ms * 0.07;
    if (this.stats.frames < 30) return;
    if (this.stats.frameMs > 22) {
      this.slowFor += ms;
      this.fastFor = 0;
    } else if (this.stats.frameMs < 17.6) {
      this.fastFor += ms;
      this.slowFor = 0;
    }
    let next = this.dprScale;
    if (this.slowFor > 700 && this.dprScale > 0.5) next = Math.max(0.5, this.dprScale * 0.85);
    else if (this.fastFor > 3000 && this.dprScale < 1) next = Math.min(1, this.dprScale * 1.12);
    if (next !== this.dprScale) {
      this.dprScale = next;
      this.slowFor = this.fastFor = 0;
      this.renderer.setPixelRatio(this.baseDpr * next);
      this.stats.dpr = this.baseDpr * next;
      this.resize();
    }
  }

  dispose() {
    this.disposed = true;
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.post?.dispose();
    this.renderer?.dispose();
  }
}
