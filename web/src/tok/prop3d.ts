// Interactive 3D GLB prop inspector for the NotE phone (powered by Three.js).
// Supports smooth pointer drag orbit rotation, wheel zoom, gentle auto-turntable when idle,
// and clean WebGL disposal when closing the inspection modal.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface Prop3DViewerOptions {
  modelUrl: string;
  onFail: () => void;
}

export class Prop3DViewer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pivot: THREE.Group;
  private rafId = 0;
  private disposed = false;

  private rotX = 0.24;
  private rotY = 0.45;
  private velX = 0;
  private velY = 0;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private zoom = 2.6;
  private resizeObserver: ResizeObserver;

  constructor(private container: HTMLElement, opts: Prop3DViewerOptions) {
    const w = Math.max(180, container.clientWidth || 240);
    const h = Math.max(180, container.clientHeight || 220);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.05, 50);
    this.camera.position.set(0, 0.12, this.zoom);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    this.renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;cursor:grab;touch-action:none;';
    container.appendChild(this.renderer.domElement);

    // Soft sky-blue studio 3-point lighting matching the pale sky-blue desktop mood
    const hemi = new THREE.HemisphereLight(0xeef8ff, 0x3b5870, 1.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ea, 1.85);
    key.position.set(2.4, 3.2, 2.8);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x88cfff, 1.1);
    rim.position.set(-2.6, 1.6, -2.2);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xcfe8f8, 0.65);
    fill.position.set(0, -2.0, 2.0);
    this.scene.add(fill);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    // Subtle pedestal wireframe ring so depth & rotation read immediately
    const ringGeo = new THREE.RingGeometry(0.68, 0.71, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7ebce6,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.62;
    this.scene.add(ring);

    this.bindControls();
    this.loadModel(opts);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      const cw = Math.max(120, container.clientWidth);
      const ch = Math.max(120, container.clientHeight);
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(cw, ch, false);
    });
    this.resizeObserver.observe(container);

    this.animate();
  }

  private release(group: THREE.Object3D) {
    group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const materials: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of materials) {
        for (const texture of Object.values(m)) if (texture instanceof THREE.Texture) texture.dispose();
        m.dispose();
      }
    });
  }

  private loadModel({ modelUrl: url, onFail }: Prop3DViewerOptions) {
    const loader = new GLTFLoader();
    loader.load(
      url,
      gltf => {
        if (this.disposed) return this.release(gltf.scene);
        const obj = gltf.scene;
        // Center and normalize bounding box to ~1.25 units
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 1.28 / maxDim;
        obj.scale.setScalar(scale);
        obj.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        this.pivot.add(obj);
      },
      undefined,
      () => {
        if (this.disposed) return;
        this.dispose();
        onFail();
      }
    );
  }

  private bindControls() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', e => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.velX = 0;
      this.velY = 0;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture(e.pointerId);
    });

    dom.addEventListener('pointermove', e => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.velY = dx * 0.011;
      this.velX = dy * 0.011;
      this.rotY += this.velY;
      this.rotX = Math.max(-1.25, Math.min(1.25, this.rotX + this.velX));
    });

    const endDrag = () => {
      this.dragging = false;
      dom.style.cursor = 'grab';
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);

    dom.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        this.zoom = Math.max(1.5, Math.min(4.2, this.zoom + e.deltaY * 0.002));
        this.camera.position.z = this.zoom;
      },
      { passive: false }
    );
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (!this.dragging) {
      this.rotY += this.velY + 0.0045;
      this.rotX = Math.max(-1.25, Math.min(1.25, this.rotX + this.velX));
      this.velX *= 0.9;
      this.velY *= 0.9;
    }
    this.pivot.rotation.set(this.rotX, this.rotY, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.release(this.scene);
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
