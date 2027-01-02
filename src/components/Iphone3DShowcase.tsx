import { useEffect, useRef, useState } from 'react';
import { Box, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const MODEL_URL = '/models/iphone17pro/iphone_17_pro.obj.obj';
const TEXTURE_URL = '/models/iphone17pro/iphone_17_pro.obj_basecolor.jpg';

const INITIAL_CAMERA_POS = new THREE.Vector3(1.42, 0.36, 4.1);
const INITIAL_TARGET = new THREE.Vector3(0, -0.02, 0);
const INITIAL_MODEL_ROT_X = 0.06;
const INITIAL_MODEL_ROT_Y = -0.36;

export interface Iphone3DShowcaseProps {
  /** Compact mode suits smaller hero frames above forms. */
  compact?: boolean;
  /** Minimal mode hides corner captions/buttons for embedded thumbnails/widgets. */
  minimal?: boolean;
  /** Optional small caption displayed discreetly in the top-left corner. */
  label?: string;
  /** Extra Tailwind classes applied to the root wrapper. */
  className?: string;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(0.75, 'rgba(0, 0, 0, 0.06)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPedestalRingTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.44;

    const glow = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    glow.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
    glow.addColorStop(0.65, 'rgba(212, 175, 55, 0.05)');
    glow.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectMeshes(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m?.dispose());
    }
  });
}

export function Iphone3DShowcase({
  compact = false,
  minimal = false,
  label = 'iPhone 17 Pro',
  className = '',
}: Iphone3DShowcaseProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const resetHandlerRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let idleTimer = 0;
    let userDragging = false;
    let pausedByInteraction = false;
    let renderPending = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let modelTexture: THREE.Texture | null = null;
    let shadowTexture: THREE.CanvasTexture | null = null;
    let pedestalTexture: THREE.CanvasTexture | null = null;
    let isSoftwareGl = false;
    let modelLoaded = false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      console.error('[Iphone3DShowcase] Falha ao criar WebGLRenderer:', err);
      setStatus('error');
      return;
    }

    const gl = renderer.getContext();
    isSoftwareGl = detectSoftwareWebGL(gl);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = minimal ? 1.48 : 1.24;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('aria-label', 'Modelo 3D interativo do iPhone 17 Pro');

    container.replaceChildren(renderer.domElement);

    const getContainerSize = () => {
      const rect = container.getBoundingClientRect();
      return {
        width: Math.max(Math.round(rect.width || container.clientWidth), 1),
        height: Math.max(Math.round(rect.height || container.clientHeight), 1),
      };
    };

    const initialSize = getContainerSize();
    renderer.setSize(initialSize.width, initialSize.height, false);

    const scene = new THREE.Scene();

    // Local procedural studio environment (wrapped in try/catch so lights still render if unavailable)
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
    } catch (err) {
      console.warn('[Iphone3DShowcase] RoomEnvironment indisponível, usando luz direta:', err);
    }

    const camera = new THREE.PerspectiveCamera(
      34,
      initialSize.width / initialSize.height,
      0.1,
      40
    );
    camera.position.copy(INITIAL_CAMERA_POS);

    // Calibrated studio lighting so the dark Midnight/Deep Blue titanium iPhone 17 Pro stands out crisply against #09090B
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x3b3528, minimal ? 1.6 : 1.2);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, minimal ? 3.2 : 2.7);
    keyLight.position.set(3.2, 4.4, 4.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe6efff, minimal ? 1.85 : 1.15);
    fillLight.position.set(-2.2, 1.0, 4.0);
    scene.add(fillLight);

    const rimLeftLight = new THREE.DirectionalLight(0xdbeafe, minimal ? 3.5 : 2.4);
    rimLeftLight.position.set(-4.0, 2.2, -2.5);
    scene.add(rimLeftLight);

    const rimGoldLight = new THREE.DirectionalLight(0xf3d478, minimal ? 2.6 : 1.65);
    rimGoldLight.position.set(3.6, -1.0, -2.4);
    scene.add(rimGoldLight);

    if (!minimal) {
      pedestalTexture = createPedestalRingTexture();
      const pedestalGeo = new THREE.PlaneGeometry(3.15, 3.15);
      const pedestalMat = new THREE.MeshBasicMaterial({
        map: pedestalTexture,
        transparent: true,
        depthWrite: false,
      });
      const pedestalMesh = new THREE.Mesh(pedestalGeo, pedestalMat);
      pedestalMesh.rotation.x = -Math.PI / 2;
      pedestalMesh.position.y = -1.28;
      scene.add(pedestalMesh);

      shadowTexture = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(1.9, 1.15);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = -1.27;
      scene.add(shadowMesh);
    }

    const pivot = new THREE.Group();
    pivot.rotation.set(INITIAL_MODEL_ROT_X, INITIAL_MODEL_ROT_Y, 0);
    scene.add(pivot);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(INITIAL_TARGET);
    controls.enablePan = false;
    controls.enableZoom = !minimal;
    controls.enableRotate = true;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 2.3;
    controls.maxDistance = 6.0;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI - 0.28;
    controls.update();

    const shouldAutoSpin = () =>
      modelLoaded &&
      !disposed &&
      !isSoftwareGl &&
      !prefersReducedMotion &&
      !document.hidden &&
      !userDragging &&
      !pausedByInteraction;

    const drawFrame = () => {
      renderPending = false;
      if (disposed || !renderer) return;
      renderer.render(scene, camera);
    };

    const requestRender = () => {
      if (disposed || renderPending || document.hidden) return;
      renderPending = true;
      rafId = window.requestAnimationFrame(drawFrame);
    };

    let lastTime = performance.now();
    const animate = (now: number) => {
      if (disposed || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      let needsNext = false;
      if (controls?.enableDamping) {
        const changed = controls.update();
        if (changed) needsNext = true;
      }

      if (shouldAutoSpin()) {
        pivot.rotation.y += dt * 0.32;
        pivot.position.y = Math.sin(now * 0.0014) * 0.032;
        needsNext = true;
      }

      drawFrame();

      if (needsNext) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const kickLoop = () => {
      if (disposed || document.hidden) return;
      if (isSoftwareGl || prefersReducedMotion) {
        requestRender();
        return;
      }
      if (!rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const onControlStart = () => {
      userDragging = true;
      pausedByInteraction = true;
      if (idleTimer) {
        window.clearTimeout(idleTimer);
        idleTimer = 0;
      }
      kickLoop();
    };

    const onControlChange = () => {
      if (isSoftwareGl || prefersReducedMotion) {
        requestRender();
      } else {
        kickLoop();
      }
    };

    const onControlEnd = () => {
      userDragging = false;
      if (idleTimer) window.clearTimeout(idleTimer);
      if (!isSoftwareGl && !prefersReducedMotion) {
        idleTimer = window.setTimeout(() => {
          pausedByInteraction = false;
          kickLoop();
        }, 3000);
      }
      kickLoop();
    };

    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('end', onControlEnd);

    resetHandlerRef.current = () => {
      if (!controls) return;
      if (idleTimer) {
        window.clearTimeout(idleTimer);
        idleTimer = 0;
      }
      pausedByInteraction = false;
      pivot.rotation.set(INITIAL_MODEL_ROT_X, INITIAL_MODEL_ROT_Y, 0);
      pivot.position.set(0, 0, 0);
      camera.position.copy(INITIAL_CAMERA_POS);
      controls.target.copy(INITIAL_TARGET);
      controls.update();
      kickLoop();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const onContextRestored = () => {
      setContextLost(false);
      kickLoop();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderPending = false;
      } else {
        kickLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    resizeObserver = new ResizeObserver((entries) => {
      if (disposed || !renderer) return;
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 2 || rect.height < 2) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height, false);
      kickLoop();
    });
    resizeObserver.observe(container);

    // Load OBJ first and texture resiliently so the geometry still displays even if texture fails
    const objLoader = new OBJLoader();
    const textureLoader = new THREE.TextureLoader();
    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy() || 1, 8);

    const loadModel = async () => {
      try {
        const [loadedObj, loadedTexture] = await Promise.all([
          objLoader.loadAsync(MODEL_URL),
          textureLoader.loadAsync(TEXTURE_URL).catch((texErr) => {
            console.warn('[Iphone3DShowcase] Textura não carregou, usando material metálico:', texErr);
            return null;
          }),
        ]);

        if (disposed) {
          loadedTexture?.dispose();
          disposeObjectMeshes(loadedObj);
          return;
        }

        if (loadedTexture) {
          loadedTexture.colorSpace = THREE.SRGBColorSpace;
          loadedTexture.anisotropy = maxAnisotropy;
          modelTexture = loadedTexture;
        }

        const upgradedMaterial = new THREE.MeshPhysicalMaterial({
          map: loadedTexture || undefined,
          color: loadedTexture ? 0xffffff : 0x3b485e,
          metalness: loadedTexture ? 0.24 : 0.72,
          roughness: loadedTexture ? 0.26 : 0.28,
          clearcoat: minimal ? 0.55 : 0.42,
          clearcoatRoughness: 0.18,
          envMapIntensity: minimal ? 1.65 : 1.35,
          side: THREE.DoubleSide,
        });

        loadedObj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const oldMat = child.material;
            if (Array.isArray(oldMat)) {
              oldMat.forEach((m) => m.dispose());
            } else if (oldMat) {
              oldMat.dispose();
            }
            child.material = upgradedMaterial;
          }
        });

        // Compute bounds and center FIRST in unscaled child space, then scale the parent wrapper
        const box = new THREE.Box3().setFromObject(loadedObj);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const targetHeight = minimal ? 2.48 : 2.38;
        const scale = targetHeight / maxDim;

        loadedObj.position.sub(center);

        const normalizedGroup = new THREE.Group();
        normalizedGroup.scale.setScalar(scale);
        normalizedGroup.add(loadedObj);
        pivot.add(normalizedGroup);

        // Make sure camera matches final laid-out container dimensions before first draw
        const finalSize = getContainerSize();
        camera.aspect = finalSize.width / finalSize.height;
        camera.updateProjectionMatrix();
        renderer?.setSize(finalSize.width, finalSize.height, false);

        modelLoaded = true;
        setStatus('ready');
        kickLoop();
      } catch (err) {
        console.error('[Iphone3DShowcase] Falha ao carregar modelo 3D:', err);
        if (!disposed) {
          setStatus('error');
        }
      }
    };

    requestRender();
    void loadModel();

    return () => {
      disposed = true;
      resetHandlerRef.current = null;
      if (idleTimer) window.clearTimeout(idleTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver?.disconnect();

      if (controls) {
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        controls.removeEventListener('end', onControlEnd);
        controls.dispose();
      }

      disposeObjectMeshes(scene);

      modelTexture?.dispose();
      shadowTexture?.dispose();
      pedestalTexture?.dispose();
      envRT?.dispose();
      pmrem?.dispose();

      if (renderer) {
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [minimal]);

  return (
    <div
      className={`relative overflow-hidden select-none ${
        minimal
          ? ''
          : 'rounded-3xl border border-[#26262E] bg-[#0D0E14] bg-[radial-gradient(68%_58%_at_50%_44%,rgba(212,175,55,0.16)_0%,rgba(68,86,118,0.14)_36%,rgba(13,14,20,0.96)_100%)]'
      } ${className}`}
    >
      {/* Isolated WebGL canvas host anchored explicitly to card bounds */}
      <div
        ref={mountRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
      />

      {/* Top-left subtle model title */}
      {!minimal && label && (
        <div className="pointer-events-none absolute top-4 left-4">
          <p className="font-display text-sm font-semibold tracking-tight text-white">
            {label}
          </p>
        </div>
      )}

      {/* Static loading state (no pulsating dots) */}
      {status === 'loading' && !contextLost && (
        <div
          className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 ${
            minimal ? '' : 'bg-[#09090B]/45'
          }`}
        >
          <div className={`${minimal ? 'w-12' : 'w-28'} h-1 rounded-full overflow-hidden bg-white/[0.08]`}>
            <div className="h-full w-full skeleton-shimmer" />
          </div>
          {!minimal && <span className="text-xs text-zinc-400">Carregando modelo 3D...</span>}
        </div>
      )}

      {/* WebGL unavailable / context lost / load failure fallback */}
      {(status === 'error' || contextLost) && (
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center ${
            minimal ? '' : 'bg-[#0D0E14]'
          }`}
        >
          <div className="w-10 h-10 rounded-2xl bg-[#16161C] border border-[#26262E] flex items-center justify-center text-[#D4AF37]">
            <Box className="w-5 h-5" />
          </div>
          {!minimal && (
            <>
              <p className="text-sm font-medium text-zinc-200">
                {contextLost ? 'Visualização 3D pausada' : 'Prévia 3D indisponível'}
              </p>
              <p className="text-xs text-zinc-500 max-w-[240px]">
                {contextLost
                  ? 'O navegador liberou o contexto gráfico temporariamente.'
                  : 'Não foi possível carregar o modelo 3D neste navegador.'}
              </p>
            </>
          )}
        </div>
      )}

      {/* Bottom quiet controls (no backdrop-filter over WebGL) */}
      {!minimal && status === 'ready' && !contextLost && (
        <div className="pointer-events-none absolute inset-x-4 bottom-3.5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-300/85">
            {compact ? 'Arraste para girar' : 'Arraste para girar · Role para zoom'}
          </span>
          <button
            type="button"
            onClick={() => resetHandlerRef.current?.()}
            aria-label="Resetar visualização 3D"
            title="Resetar ângulo"
            className="pointer-events-auto inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#16161C] hover:bg-[#1F1F27] border border-[#2D2D37] text-[11px] font-medium text-zinc-200 hover:text-white transition-colors whitespace-nowrap active:scale-[0.97]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Resetar</span>
          </button>
        </div>
      )}
    </div>
  );
}
