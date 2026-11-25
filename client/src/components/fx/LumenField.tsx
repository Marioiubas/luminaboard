import React, { useEffect, useMemo, useRef, useState } from 'react';
import './fx.css';

/**
 * LumenField — animated WebGL mesh-gradient background.
 *
 * After the AnimatedWebs "Lumen Field" (`lumen-field`): four drifting light
 * pools blended through fbm domain-warping, grain, and a field that leans
 * toward the cursor. Re-toned for a light UI: pastel pools lifted toward a
 * paper-white ground so slate-900 text stays readable on top.
 *
 * Cheap by design for school laptops: one fullscreen triangle, 3-octave fbm
 * (3 calls), DPR capped at 1.5 and rendered at half resolution (the field is
 * pure low-frequency, so bilinear upscaling is invisible), ~30fps cap, paused
 * offscreen / in hidden tabs. Grain is a static CSS overlay at full res.
 * Without WebGL the CSS gradient underlay is all that shows.
 */

export interface LumenFieldProps {
  /** Caller positions it, usually 'absolute inset-0'. */
  className?: string;
  /** Hex colours; default soft indigo / violet / sky / emerald pastels. */
  colors?: [string, string, string, string];
  /** Default 1. */
  speed?: number;
  /** Pointer-reactive, default true. */
  interactive?: boolean;
}

const DEFAULT_COLORS: [string, string, string, string] = ['#c7d2fe', '#ddd6fe', '#bae6fd', '#a7f3d0'];
const MAX_DPR = 1.5;
const RENDER_SCALE = 0.5;
const MAX_PIXELS = 900_000;
const FRAME_MS = 1000 / 30;
const STATIC_TIME = 7.5;

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_hover;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

float pool(vec2 p, vec2 c, float k) {
  vec2 d = p - c;
  return exp(-dot(d, d) * k);
}

void main() {
  float asp = u_res.x / max(u_res.y, 1.0);
  vec2 sc = vec2(max(asp, 1.0), max(1.0 / asp, 1.0));
  vec2 p = (v_uv - 0.5) * sc;
  vec2 m = (u_mouse - 0.5) * sc;
  float t = u_time;

  // the field leans toward the cursor
  vec2 dm = p - m;
  float pull = exp(-dot(dm, dm) * 3.0) * u_hover;
  p -= dm * pull * 0.28;

  // domain warp
  vec2 q = vec2(fbm(p * 1.15 + vec2(0.0, t * 0.11)), fbm(p * 1.15 + vec2(5.2, -t * 0.09)));
  vec2 w = p + (q - 0.45) * 0.85;

  // four drifting light pools
  vec2 b0 = vec2(-0.32 * sc.x + 0.10 * sin(t * 0.23), 0.22 * sc.y + 0.08 * cos(t * 0.19));
  vec2 b1 = vec2( 0.30 * sc.x + 0.09 * cos(t * 0.17), 0.24 * sc.y + 0.07 * sin(t * 0.21));
  vec2 b2 = vec2( 0.26 * sc.x + 0.11 * sin(t * 0.15 + 1.3), -0.24 * sc.y + 0.08 * cos(t * 0.2));
  vec2 b3 = vec2(-0.28 * sc.x + 0.09 * cos(t * 0.22 + 2.1), -0.26 * sc.y + 0.07 * sin(t * 0.16));
  float w0 = pool(w, b0, 3.2);
  float w1 = pool(w, b1, 3.4);
  float w2 = pool(w, b2, 3.0);
  float w3 = pool(w, b3, 3.3);
  float sum = w0 + w1 + w2 + w3 + 1e-4;
  vec3 col = (u_c0 * w0 + u_c1 * w1 + u_c2 * w2 + u_c3 * w3) / sum;

  // paper ground where no pool reaches, soft luminance drift inside them
  float cover = clamp(sum * 1.35, 0.0, 1.0);
  vec3 paper = vec3(0.976, 0.98, 0.992);
  col = mix(paper, col, 0.35 + 0.65 * cover);
  float n = fbm(w * 1.7 - vec2(t * 0.05, -t * 0.04));
  col = mix(col, vec3(1.0), 0.06 + 0.16 * smoothstep(0.3, 0.75, n));

  // light that listens: a gentle lift under the cursor
  col = mix(col, vec3(1.0), pull * 0.32);

  // tiny ordered dither against banding in pastel ramps
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

function hexToRgb(hex: string, fallback: string): [number, number, number] {
  const parse = (value: string) => {
    let h = value.trim().replace(/^#/, '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    const v = parseInt(h, 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255] as [number, number, number];
  };
  return parse(hex) ?? parse(fallback) ?? [1, 1, 1];
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

interface Engine {
  setColors: (c: [number, number, number][]) => void;
  redraw: () => void;
}

export const LumenField: React.FC<LumenFieldProps> = ({ className, colors, speed = 1, interactive = true }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const reduced = useReducedMotion();

  const palette = colors ?? DEFAULT_COLORS;
  const colorKey = palette.join(',');
  const rgb = useMemo(
    () => palette.map((c, i) => hexToRgb(c, DEFAULT_COLORS[i] ?? '#ffffff')),
    [colorKey],
  );

  const live = useRef({ rgb, speed, interactive });
  live.current = { rgb, speed, interactive };

  /* CSS underlay: what shows before the first frame and whenever WebGL is unavailable */
  const fallback = useMemo(() => {
    const [a, b, c, d] = palette;
    return [
      `radial-gradient(60% 70% at 18% 24%, ${a} 0%, transparent 70%)`,
      `radial-gradient(55% 65% at 84% 20%, ${b} 0%, transparent 70%)`,
      `radial-gradient(60% 70% at 80% 84%, ${c} 0%, transparent 70%)`,
      `radial-gradient(55% 65% at 16% 86%, ${d} 0%, transparent 70%)`,
      '#f8fafc',
    ].join(', ');
  }, [colorKey]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    // a fresh canvas per effect run: a lost context can never be re-acquired from the same element
    const canvas = document.createElement('canvas');
    canvas.className = 'awfx-lumen__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.insertBefore(canvas, root.firstChild);

    const gl = (canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    }) ?? canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;

    if (!gl) {
      canvas.remove();
      return undefined;
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    const buf = gl.createBuffer();
    const cleanupGl = () => {
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
    if (!vs || !fs || !prog || !buf) {
      cleanupGl();
      canvas.remove();
      return undefined;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      cleanupGl();
      canvas.remove();
      return undefined;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');
    const uHover = gl.getUniformLocation(prog, 'u_hover');
    const uCols = [0, 1, 2, 3].map((i) => gl.getUniformLocation(prog, `u_c${i}`));

    const setColors = (cols: [number, number, number][]) => {
      cols.forEach((c, i) => {
        const loc = uCols[i];
        if (loc) gl.uniform3f(loc, c[0], c[1], c[2]);
      });
    };
    setColors(live.current.rgb);

    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, hover: 0, th: 0 };
    let time = STATIC_TIME;
    let lost = false;
    let raf = 0;
    let visible = true;
    let lastNow = 0;
    let lastDraw = 0;
    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastNow = 0;
    };

    const resize = () => {
      const w = root.clientWidth;
      const h = root.clientHeight;
      if (!w || !h) return false;
      let scale = Math.min(MAX_DPR, window.devicePixelRatio || 1) * RENDER_SCALE;
      const px = w * h * scale * scale;
      if (px > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / px);
      const cw = Math.max(1, Math.round(w * scale));
      const ch = Math.max(1, Math.round(h * scale));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);
      gl.uniform2f(uRes, cw, ch);
      return true;
    };

    const draw = () => {
      if (lost) return;
      gl.uniform1f(uTime, time);
      gl.uniform2f(uMouse, pointer.x, pointer.y);
      gl.uniform1f(uHover, pointer.hover);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!canvas.hasAttribute('data-ready')) canvas.setAttribute('data-ready', '');
    };

    engineRef.current = {
      setColors: (c) => {
        if (lost) return;
        setColors(c);
      },
      redraw: () => {
        if (reduced && resize()) draw();
      },
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      if (resize() && reduced) draw();
    }) : null;
    ro?.observe(root);
    resize();

    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      stop();
      canvas.removeAttribute('data-ready'); // CSS underlay takes over
    };
    canvas.addEventListener('webglcontextlost', onLost);

    if (reduced) {
      time = STATIC_TIME;
      draw();
      return () => {
        ro?.disconnect();
        canvas.removeEventListener('webglcontextlost', onLost);
        engineRef.current = null;
        if (!lost) cleanupGl();
        canvas.remove();
      };
    }

    /* animated path */
    const loop = (now: number) => {
      raf = 0;
      const dt = lastNow ? Math.min(100, now - lastNow) : 16.67;
      lastNow = now;
      const { speed: sp, interactive: inter } = live.current;
      time += (dt / 1000) * Math.max(0, sp);
      const k = 1 - Math.pow(1 - 0.08, dt / 16.67);
      if (!inter) pointer.th = 0;
      pointer.x += (pointer.tx - pointer.x) * k;
      pointer.y += (pointer.ty - pointer.y) * k;
      pointer.hover += (pointer.th - pointer.hover) * k * 0.7;
      if (now - lastDraw >= FRAME_MS - 1) {
        lastDraw = now;
        draw();
      }
      schedule();
    };
    const schedule = () => {
      if (!raf && visible && !document.hidden && !lost) raf = requestAnimationFrame(loop);
    };

    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      visible = entry ? entry.isIntersecting : true;
      if (visible) schedule();
      else stop();
    }) : null;
    io?.observe(root);

    const onVisibility = () => (document.hidden ? stop() : schedule());
    document.addEventListener('visibilitychange', onVisibility);

    const onPointerMove = (e: PointerEvent) => {
      if (!live.current.interactive || e.pointerType === 'touch') return;
      const r = root.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      pointer.th = inside ? 1 : 0;
      if (inside) {
        pointer.tx = x;
        pointer.ty = 1 - y;
      }
    };
    const onPointerOut = () => {
      pointer.th = 0;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerOut);
    window.addEventListener('blur', onPointerOut);

    draw();
    schedule();

    return () => {
      stop();
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onPointerOut);
      window.removeEventListener('blur', onPointerOut);
      canvas.removeEventListener('webglcontextlost', onLost);
      engineRef.current = null;
      if (!lost) cleanupGl();
      canvas.remove();
    };
  }, [reduced]);

  /* colour changes update uniforms in place (and repaint the static frame) */
  useEffect(() => {
    engineRef.current?.setColors(rgb);
    engineRef.current?.redraw();
  }, [rgb]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={['awfx-lumen', className].filter(Boolean).join(' ')}
      style={{ background: fallback }}
    >
      <div className="awfx-lumen__grain" />
    </div>
  );
};
