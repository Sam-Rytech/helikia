// The hero's background: liquid gold drawn live on the GPU, not a video.
// A domain-warped noise field flows forever without repeating; every visit
// starts from a random seed, the pace drifts, and the pointer bends the flow a
// little. Rims of light run along the field's contours, like light on the edge
// of a liquid sheet. Reduced motion draws one still frame. No WebGL: a static
// gradient in the same colours.
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/scroll-engine";

const VERT = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uSeed;
uniform vec2 uPointer;

vec2 hash(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dot(hash(i), f), dot(hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
             mix(dot(hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.46; }
  return v;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime;
  vec2 p = uv * 0.72 + uSeed + uPointer * 0.08;

  // Two layers of warping: the field folds over itself as time runs forward.
  vec2 q = vec2(fbm(p + vec2(0.0, 0.11 * t)), fbm(p + vec2(5.2, 1.3) - 0.083 * t));
  vec2 r = vec2(fbm(p + 3.2 * q + vec2(1.7, 9.2) + 0.067 * t), fbm(p + 3.2 * q + vec2(8.3, 2.8) - 0.059 * t));
  float f = fbm(p + 2.6 * r);
  float s = f + 0.45 * r.x - 0.2 * q.y;

  // Rims of light on two contours of the field, a thin hot one and a wide soft one.
  float thin = exp(-pow((s - 0.12) / 0.014, 2.0));
  float soft = exp(-pow((s - 0.08) / 0.09, 2.0));
  float body = smoothstep(-0.25, 0.35, s);

  vec3 night  = vec3(0.043, 0.031, 0.0);
  vec3 umber  = vec3(0.169, 0.114, 0.0);
  vec3 bronze = vec3(0.290, 0.196, 0.0);
  vec3 gold   = vec3(0.718, 0.518, 0.0);
  vec3 bright = vec3(0.961, 0.843, 0.416);
  vec3 cream  = vec3(1.0, 0.953, 0.761);

  vec3 col = mix(night, umber, body * 0.4);
  col += bronze * soft * 0.75;
  col += mix(gold, bright, thin) * thin * 0.95;
  col = mix(col, cream, pow(thin, 8.0) * 0.55);

  // Darker at the edges and under the nav, so the type always has a dark ground nearby.
  float vig = smoothstep(1.3, 0.2, length(uv * vec2(0.85, 1.15)));
  float yN = gl_FragCoord.y / uRes.y;
  float top = smoothstep(1.0, 0.84, yN);
  col *= (0.45 + 0.55 * vig) * (0.35 + 0.65 * top);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
  return sh;
}

/** Render scale: the field is soft, so drawing below CSS resolution costs nothing visible. */
const SCALE = 0.5;

export function GoldFlow({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    } catch {
      gl = null;
    }
    if (!gl) {
      canvas.dataset.fallback = "1";
      return;
    }

    let prog: WebGLProgram;
    try {
      prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
    } catch {
      canvas.dataset.fallback = "1";
      return;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uSeed = gl.getUniformLocation(prog, "uSeed");
    const uPointer = gl.getUniformLocation(prog, "uPointer");

    // A different starting point every visit.
    gl.uniform2f(uSeed, Math.random() * 100, Math.random() * 100);

    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
      const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl!.viewport(0, 0, w, h);
      }
      gl!.uniform2f(uRes, w, h);
    };
    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    // Pointer, eased so the flow leans rather than jumps.
    const target = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    // Field time runs forward at a pace that itself wanders (two slow,
    // incommensurate waves), so the motion never settles into a rhythm.
    let fieldTime = Math.random() * 1000;
    let last = performance.now();
    let raf = 0;
    let visible = true;

    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const pace = 0.8 + 0.35 * Math.sin(now * 0.00013) + 0.25 * Math.sin(now * 0.000071 + 1.7);
      fieldTime += dt * pace * 0.4;
      pointer.x += (target.x - pointer.x) * 0.03;
      pointer.y += (target.y - pointer.y) * 0.03;
      gl!.uniform1f(uTime, fieldTime);
      gl!.uniform2f(uPointer, pointer.x, pointer.y);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    };

    if (prefersReducedMotion()) {
      draw(performance.now());
    } else {
      const loop = (now: number) => {
        if (visible && !document.hidden) draw(now);
        else last = now;
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    // Stop drawing while the hero is off screen.
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([e]) => {
            visible = Boolean(e?.isIntersecting);
          })
        : null;
    io?.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener("pointermove", onMove);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return <canvas ref={ref} className={`gold-flow ${className}`} aria-hidden />;
}
