import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface Ribbon3DProps {
  listening: boolean;
  micRms: number;
}

const VS = `
uniform float uTime, uAmp, uFocus, uScroll, uPhase;
varying vec3 vN, vV;
varying float vX;

vec3 disp(vec3 p) {
  float t = uTime;
  float env = 0.38 + uAmp * exp(-pow((p.x - uFocus) * 0.3, 2.0));
  float w = sin(p.x * 1.15 + t * 0.9 + uPhase) * 0.85
          + sin(p.x * 2.4 - t * 1.4 + uPhase) * 0.3 * (0.5 + uAmp);
  float y = p.y * (1.0 + 0.28 * sin(p.x * 0.8 + t * 0.5))
          + sin(p.x * 0.7 + t * 0.6 + uPhase) * 0.55 * env;
  float z = w * env * (0.45 + 0.55 * p.y);
  float a = (p.x * 0.3 + t * 0.22 + uScroll * 3.0) * 0.65;
  float c = cos(a), s = sin(a);
  return vec3(p.x, y * c - z * s, y * s + z * c);
}

void main() {
  vec3 d = disp(position);
  float e = 0.03;
  vec3 dx = disp(position + vec3(e, 0.0, 0.0)) - d;
  vec3 dy = disp(position + vec3(0.0, e, 0.0)) - d;
  vN = normalize(normalMatrix * normalize(cross(dx, dy)));
  vec4 mv = modelViewMatrix * vec4(d, 1.0);
  vV = -mv.xyz;
  vX = position.x;
  gl_Position = projectionMatrix * mv;
}`;

const FS = `
uniform vec3 uA, uB, uC;
uniform float uFadeOn, uOp;
varying vec3 vN, vV;
varying float vX;

void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vV);
  float f = pow(1.0 - abs(dot(n, v)), 2.0);
  vec3 L = normalize(vec3(0.4, 0.75, 0.6));
  float spec = pow(max(dot(reflect(-L, n), v), 0.0), 28.0);
  float l = n.y * 0.5 + 0.5;
  vec3 col = mix(uA, uB, l);
  col = mix(col, uC, f * 0.85);
  col += spec * vec3(1.0, 0.93, 0.92) * 0.7;
  float fade = smoothstep(-6.5, -1.5, vX) * smoothstep(6.6, 5.2, vX);
  gl_FragColor = vec4(col, clamp(0.7 + 0.3 * f + 0.2 * spec, 0.0, 1.0) * uOp * mix(1.0, fade, uFadeOn));
}`;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function Ribbon3D({ listening, micRms }: Ribbon3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ listening, micRms });
  propsRef.current = { listening, micRms };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      canvas.style.display = 'none';
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    cam.position.set(0, 0, 10);

    const group = new THREE.Group();
    scene.add(group);

    const makeRibbon = (
      w: number,
      h: number,
      a: string,
      b: string,
      c: string,
      op: number,
      phase: number,
    ) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uAmp: { value: 0.3 },
          uFocus: { value: 0 },
          uScroll: { value: 0 },
          uPhase: { value: phase },
          uA: { value: new THREE.Color(a) },
          uB: { value: new THREE.Color(b) },
          uC: { value: new THREE.Color(c) },
          uOp: { value: op },
          uFadeOn: { value: 1 },
        },
      });
      const geo = new THREE.PlaneGeometry(w, h, 240, 44);
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);
      return { mat, geo };
    };

    const r1 = makeRibbon(13, 2.7, '#4A1629', '#9A3F5A', '#F4D3CF', 1, 0);
    const r2 = makeRibbon(13, 1.5, '#80505D', '#E9C4C0', '#FFFFFF', 0.8, 2.1);

    const barCount = 84;
    const barGeo = new THREE.BoxGeometry(0.032, 1, 0.032);
    const barMat = new THREE.MeshBasicMaterial({ vertexColors: false });
    const bars = new THREE.InstancedMesh(barGeo, barMat, barCount);
    bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(barCount * 3), 3);
    bars.position.z = 0.5;
    bars.frustumCulled = false;
    group.add(bars);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const dirLight = new THREE.DirectionalLight(0xfff0e8, 1.1);
    dirLight.position.set(3, 5, 6);
    scene.add(dirLight);

    const pearlSpecs: [number, number, number, number][] = [
      [-4.6, 2, 0.5, 0.17],
      [4.4, 2.1, -0.3, 0.22],
      [3.1, -1.9, 0.8, 0.14],
      [-2.6, -2.1, 0.2, 0.1],
      [0.6, 2.6, -1, 0.09],
    ];
    const pearlMat = new THREE.MeshStandardMaterial({
      color: '#EBCBC6',
      roughness: 0.22,
      metalness: 0.25,
    });
    const pearlMeshes = pearlSpecs.map((spec, idx) => {
      const geo = new THREE.SphereGeometry(spec[3], 32, 24);
      const mesh = new THREE.Mesh(geo, pearlMat);
      mesh.userData = { x: spec[0], y: spec[1], z: spec[2], ph: idx * 1.7 };
      group.add(mesh);
      return { mesh, geo };
    });

    const dummy = new THREE.Object3D();
    const cLo = new THREE.Color('#581B32');
    const cHi = new THREE.Color('#FFEFEA');
    const tmpCol = new THREE.Color();

    const state = { mx: 0, my: 0, tx: 0, ty: 0, p: 0 };
    let amp = 0.3;
    let tm = 0;
    let last = performance.now();
    let frameId = 0;
    let disposed = false;

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    resize();

    const onPointerMove = (e: PointerEvent) => {
      state.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      state.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      if (reducedMotion && !document.hidden) scheduleOnce();
    };

    const onScroll = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      state.p = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      document.documentElement.style.setProperty(
        '--cv',
        String(Math.max(0.5, 1 - state.p * 3).toFixed(2)),
      );
      if (reducedMotion && !document.hidden) scheduleOnce();
    };
    onScroll();

    const speechWave = (t: number) => {
      const g = Math.min(1, Math.max(0, Math.sin(t * 0.9 + 0.4)) * 2.2);
      return (
        g *
        Math.abs(Math.sin(t * 3.1)) *
        (0.55 + 0.45 * Math.abs(Math.sin(t * 1.3 + 1))) *
        (0.7 + 0.3 * Math.sin(t * 0.37))
      );
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const renderScene = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reducedMotion) tm += dt;

      state.mx += (state.tx - state.mx) * 0.06;
      state.my += (state.ty - state.my) * 0.06;

      const narrow = cam.aspect < 0.85;
      const base = narrow ? 0.5 : Math.max(0.55, Math.min(1, cam.aspect / 1.7));
      const p = state.p;
      const { listening: isListening, micRms: rms } = propsRef.current;

      const targetAmp =
        rms > 0.01
          ? 0.4 + Math.min(1.1, rms * 1.15)
          : isListening
            ? 0.55 + 0.45 * speechWave(tm)
            : 0.3 + Math.min(0.25, Math.hypot(state.mx, state.my) * 0.2);

      amp += (targetAmp - amp) * 0.08;

      group.scale.setScalar(base * 0.86);
      group.position.x = narrow ? 0 : 2.3 * base * Math.cos(p * 7) + 0.2 * state.mx;
      group.position.y = (narrow ? -1.9 : 0.2) - p * 1.4 - 0.1 * state.my;
      group.rotation.y = state.mx * 0.28 + p * 1.1;
      group.rotation.x = -state.my * 0.16;
      group.rotation.z = Math.sin(p * 5) * 0.12;
      cam.position.z = 10 - p * 1.8;

      [r1.mat, r2.mat].forEach((m) => {
        m.uniforms.uTime.value = tm;
        m.uniforms.uAmp.value = amp;
        m.uniforms.uFocus.value = state.mx * 5;
        m.uniforms.uScroll.value = p;
      });

      for (let i = 0; i < barCount; i++) {
        const x = (i / (barCount - 1) - 0.5) * 9;
        const g = Math.exp(-Math.pow((x - state.mx * 3) * 0.34, 2));
        const h =
          0.06 +
          (0.15 + amp * 1.9) *
            g *
            (Math.abs(Math.sin(i * 0.73 + tm * 3.1)) * 0.6 +
              Math.abs(Math.sin(i * 0.29 - tm * 2.2)) * 0.4);
        dummy.position.set(x, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        bars.setMatrixAt(i, dummy.matrix);
        tmpCol.copy(cLo).lerp(cHi, Math.min(1, h * 0.95));
        bars.instanceColor!.setXYZ(i, tmpCol.r, tmpCol.g, tmpCol.b);
      }
      bars.instanceMatrix.needsUpdate = true;
      bars.instanceColor!.needsUpdate = true;

      for (const { mesh } of pearlMeshes) {
        const u = mesh.userData as { x: number; y: number; z: number; ph: number };
        mesh.position.set(
          u.x,
          u.y + Math.sin(tm * 0.6 + u.ph) * 0.25,
          u.z + Math.cos(tm * 0.4 + u.ph) * 0.2,
        );
      }

      renderer.render(scene, cam);
    };

    const tick = () => {
      if (disposed || document.hidden) return;
      renderScene(performance.now());
      if (reducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const scheduleOnce = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        if (!disposed && !document.hidden) renderScene(performance.now());
      });
    };

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
      } else {
        last = performance.now();
        tick();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onContextLost);

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      r1.geo.dispose();
      r1.mat.dispose();
      r2.geo.dispose();
      r2.mat.dispose();
      barGeo.dispose();
      barMat.dispose();
      pearlMat.dispose();
      pearlMeshes.forEach(({ geo }) => geo.dispose());
      renderer.dispose();
    };
  }, []);

  return <canvas id="stage" ref={canvasRef} data-testid="ribbon-3d-canvas" aria-hidden="true" />;
}
