import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = join(ROOT, 'assets');
const CHROME_PATH = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// 2x supersampled WebGL capture -> Lanczos-3 downsample to 896x280 seamless looping Animated WebP
const OUT_W = 896;
const OUT_H = 280;
const SUPER_W = OUT_W * 2;
const SUPER_H = OUT_H * 2;
const FPS = 20;
const FRAMES = 120; // Exact 6.0s loop (u = frame / 120)
const KEYS_ONLY = process.argv.includes('--keys-only');
const KEY_DIR = process.env.KEY_DIR || join(ROOT, 'tmp-keys');

const WEBGL_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Parametric Minimal-Surface WebGL Hero Renderer</title>
  <style>
    html, body { margin: 0; padding: 0; width: ${SUPER_W}px; height: ${SUPER_H}px; overflow: hidden; background: transparent; }
    canvas { display: block; width: ${SUPER_W}px; height: ${SUPER_H}px; }
  </style>
</head>
<body>
  <canvas id="gl" width="${SUPER_W}" height="${SUPER_H}"></canvas>
  <script>
    const canvas = document.getElementById('gl');
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true
    });
    if (!gl) throw new Error('WebGL unavailable');

    const W = ${SUPER_W}, H = ${SUPER_H};

    // Cubic Bezier solver for Disney asymmetric morph easing (C2-smooth holds)
    function cubicBezierY(p1x, p1y, p2x, p2y, x) {
      let t = x;
      for (let i = 0; i < 6; i++) {
        const mt = 1 - t;
        const bx = 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t;
        const dx = 3 * mt * mt * p1x + 6 * mt * t * (p2x - p1x) + 3 * t * t * (1 - p2x);
        t -= (bx - x) / Math.max(1e-5, dx);
        t = Math.max(0, Math.min(1, t));
      }
      const mt = 1 - t;
      return 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t;
    }

    // Two-state architectural morph envelope m(u) with deliberate holds
    function morphCurve(u) {
      if (u < 0.18) return 0;
      if (u < 0.44) return cubicBezierY(0.65, 0.0, 0.20, 1.0, (u - 0.18) / 0.26);
      if (u < 0.68) return 1;
      if (u < 0.94) return 1 - cubicBezierY(0.70, 0.0, 0.25, 1.0, (u - 0.68) / 0.26);
      return 0;
    }

    // Exact 2*pi periodic heightfield: State A (Laminar Horizon) <-> State B (Sculpted Hyperbolic Saddle)
    function surfaceY(x, z, theta, m) {
      // State A: serene flowing laminar parametric ripples
      const ha = 0.20 * Math.sin(2.1 * x - theta + 0.55 * z) * Math.cos(1.25 * z)
               + 0.07 * Math.sin(4.2 * x + theta - 0.8 * z)
               + 0.05 * Math.cos(1.4 * x - theta * 2.0 + 1.1 * z) * Math.exp(-0.4 * z * z);

      // State B: sculptural hyperbolic saddle & central nodal wave resonance
      const env = Math.exp(-0.22 * x * x - 0.35 * z * z);
      const hb = 0.34 * (x * x * 0.24 - z * z * 0.52) * Math.cos(1.25 * x - theta)
               + 0.22 * Math.sin(2.9 * x + 1.9 * z - theta) * (0.45 + 0.55 * env)
               + 0.09 * Math.cos(4.6 * x - 2.4 * z + theta) * env;

      return ha + (hb - ha) * m;
    }

    // Perspective camera projection (FOV 26 deg, architectural 16.5 deg elevation looking at origin)
    const FOV = (26 * Math.PI) / 180;
    const f = 1 / Math.tan(FOV / 2);
    const aspect = W / H;
    const camY = 1.08, camZ = 3.65;
    const pitch = 0.292; // Positive pitch rotates world into camera space when looking down at origin
    const cp = Math.cos(pitch), sp = Math.sin(pitch);

    function project(x, y, z) {
      const dx = x;
      const dy = y - camY;
      const dz = z - camZ;
      const ry = dy * cp - dz * sp;
      const rz = dy * sp + dz * cp;
      const depth = -rz;
      const ndcX = (dx * f) / (aspect * depth);
      const ndcY = (ry * f) / depth + 0.04;
      return [ndcX, ndcY, depth];
    }

    // Shader 1: Sculpted Occlusion Curtain Skirts (smooth architectural volume + fog + perimeter melt)
    const skirtVS = \`
      attribute vec2 aPos;
      attribute vec3 aColor;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        gl_Position = vec4(aPos, 0.0, 1.0);
        vColor = aColor;
        vAlpha = aAlpha;
        vUv = aPos * 0.5 + 0.5;
      }
    \`;
    const skirtFS = \`
      precision highp float;
      uniform vec3 uBg;
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        float meltX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float meltY = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float m = meltX * meltY;
        // Blend skirt color smoothly into exact canvas background so occlusion never creates edge halos
        vec3 col = mix(uBg, vColor, m);
        gl_FragColor = vec4(col, vAlpha);
      }
    \`;

    // Shader 2: Camera-Facing SDF Anti-Aliased Luminous Crest Ribbons (zero gl.LINES aliasing)
    const ribbonVS = \`
      attribute vec2 aPos;
      attribute float aSide;
      attribute vec3 aColor;
      attribute float aAlpha;
      varying float vSide;
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        gl_Position = vec4(aPos, 0.0, 1.0);
        vSide = aSide;
        vColor = aColor;
        vAlpha = aAlpha;
        vUv = aPos * 0.5 + 0.5;
      }
    \`;
    const ribbonFS = \`
      precision highp float;
      varying float vSide;
      varying vec3 vColor;
      varying float vAlpha;
      varying vec2 vUv;
      void main() {
        float d = abs(vSide);
        // Smooth Gaussian-like analytic SDF edge falloff
        float core = 1.0 - smoothstep(0.32, 1.0, d);
        float meltX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float meltY = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        gl_FragColor = vec4(vColor, vAlpha * core * meltX * meltY);
      }
    \`;

    function compile(vsSrc, fsSrc) {
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, vsSrc); gl.compileShader(vs);
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(vs));
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, fsSrc); gl.compileShader(fs);
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(fs));
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    }

    const progSkirt = compile(skirtVS, skirtFS);
    const progRibbon = compile(ribbonVS, ribbonFS);

    const skirtBuf = gl.createBuffer();
    const ribbonBuf = gl.createBuffer();

    const RIBBONS = 62;
    const SEGS = 240;

    // Pre-allocate vertex arrays for fast zero-GC rendering across all 144 frames
    const skirtVerts = new Float32Array((SEGS + 1) * 2 * 6);   // x, y, r, g, b, a
    const ribbonVerts = new Float32Array((SEGS + 1) * 2 * 7);  // x, y, side, r, g, b, a

    const THEMES = {
      dark: {
        bg: [13 / 255, 17 / 255, 23 / 255],
        skirtTop: [17 / 255, 23 / 255, 33 / 255],
        skirtSheen: [24 / 255, 34 / 255, 48 / 255],
        coreFg: [232 / 255, 238 / 255, 245 / 255],
        coreMid: [110 / 255, 126 / 255, 146 / 255],
        vermilion: [240 / 255, 82 / 255, 44 / 255],
        cobalt: [74 / 255, 144 / 255, 255 / 255],
        vermMix: 0.66,
        cobMix: 0.58,
        baseAlpha: 0.90
      },
      light: {
        bg: [1.0, 1.0, 1.0],
        skirtTop: [246 / 255, 248 / 255, 251 / 255],
        skirtSheen: [236 / 255, 240 / 255, 246 / 255],
        coreFg: [17 / 255, 22 / 255, 31 / 255],
        coreMid: [86 / 255, 98 / 255, 114 / 255],
        vermilion: [217 / 255, 56 / 255, 30 / 255],
        cobalt: [29 / 255, 78 / 255, 216 / 255],
        vermMix: 0.60,
        cobMix: 0.52,
        baseAlpha: 0.88
      }
    };

    function mix3(a, b, t) {
      return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t
      ];
    }
    function smoothstep(e0, e1, x) {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    }

    const ptsX = new Float32Array(SEGS + 1);
    const ptsY = new Float32Array(SEGS + 1);
    const ptsDepth = new Float32Array(SEGS + 1);
    const ptsSlope = new Float32Array(SEGS + 1);
    const ptsCurv = new Float32Array(SEGS + 1);

    window.__renderFrame = function (frameIndex, themeName) {
      const th = THEMES[themeName];
      const u = (frameIndex % ${FRAMES}) / ${FRAMES};
      const theta = Math.PI * 2 * u;
      const m = morphCurve(u);

      gl.viewport(0, 0, W, H);
      gl.clearColor(th.bg[0], th.bg[1], th.bg[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const xMin = -3.1, xMax = 3.1;
      const dxSample = (xMax - xMin) / SEGS;

      // Render strictly back-to-front (z = -1.28 -> +1.18) for physical painter's-algorithm occlusion
      for (let r = 0; r < RIBBONS; r++) {
        const zFrac = r / (RIBBONS - 1); // 0 = far fog, 1 = foreground
        const z = -1.28 + zFrac * 2.46;
        const isMajor = (r % 6 === 0);

        for (let i = 0; i <= SEGS; i++) {
          const x = xMin + i * dxSample;
          const y = surfaceY(x, z, theta, m);
          const yL = surfaceY(x - 0.04, z, theta, m);
          const yR = surfaceY(x + 0.04, z, theta, m);
          const dyDx = (yR - yL) / 0.08;
          const d2y = (yR - 2 * y + yL) / (0.04 * 0.04);

          const [nx, ny, depth] = project(x, y, z);
          ptsX[i] = nx;
          ptsY[i] = ny;
          ptsDepth[i] = depth;
          ptsSlope[i] = dyDx;
          ptsCurv[i] = Math.tanh(-d2y * 0.62); // +1 on convex crests, -1 on concave troughs
        }

        // Exponential architectural depth fog & foreground emphasis
        const fog = Math.exp(-Math.pow(1 - zFrac, 1.55) * 1.85);
        const frontFade = 1.0 - smoothstep(0.90, 1.0, zFrac) * 0.25;
        const depthVis = fog * frontFade;

        // 1. Build sculpted occluding silk curtain skirt directly beneath this ribbon
        let sv = 0;
        for (let i = 0; i <= SEGS; i++) {
          const nx = ptsX[i], ny = ptsY[i];
          const slopeLit = smoothstep(-0.85, 0.85, -ptsSlope[i]); // Upper-left key light grazing
          const cSkirt = mix3(th.bg, mix3(th.skirtTop, th.skirtSheen, slopeLit), depthVis * 0.92);

          // Top vertex along wave crest
          skirtVerts[sv++] = nx;
          skirtVerts[sv++] = ny;
          skirtVerts[sv++] = cSkirt[0];
          skirtVerts[sv++] = cSkirt[1];
          skirtVerts[sv++] = cSkirt[2];
          skirtVerts[sv++] = 0.96 * depthVis;

          // Bottom vertex descending cleanly to occlude rear waves and dissolve invisibly into exact canvas background
          skirtVerts[sv++] = nx;
          skirtVerts[sv++] = ny - (0.38 + 0.16 * zFrac);
          skirtVerts[sv++] = th.bg[0];
          skirtVerts[sv++] = th.bg[1];
          skirtVerts[sv++] = th.bg[2];
          skirtVerts[sv++] = 1.0;
        }

        gl.useProgram(progSkirt);
        gl.uniform3f(gl.getUniformLocation(progSkirt, 'uBg'), th.bg[0], th.bg[1], th.bg[2]);
        gl.bindBuffer(gl.ARRAY_BUFFER, skirtBuf);
        gl.bufferData(gl.ARRAY_BUFFER, skirtVerts, gl.STREAM_DRAW);
        const locSP = gl.getAttribLocation(progSkirt, 'aPos');
        const locSC = gl.getAttribLocation(progSkirt, 'aColor');
        const locSA = gl.getAttribLocation(progSkirt, 'aAlpha');
        gl.enableVertexAttribArray(locSP);
        gl.enableVertexAttribArray(locSC);
        gl.enableVertexAttribArray(locSA);
        gl.vertexAttribPointer(locSP, 2, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(locSC, 3, gl.FLOAT, false, 24, 8);
        gl.vertexAttribPointer(locSA, 1, gl.FLOAT, false, 24, 20);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2);

        // 2. Build camera-facing SDF anti-aliased specular crest ribbon
        const halfPx = (isMajor ? 2.45 : 1.75) * (0.58 + 0.54 * zFrac); // In 2x supersampled px
        const pxToNdcX = 2 / W;
        const pxToNdcY = 2 / H;

        let rv = 0;
        for (let i = 0; i <= SEGS; i++) {
          const i0 = Math.max(0, i - 1);
          const i1 = Math.min(SEGS, i + 1);
          // Tangent in pixel space for uniform screen-space thickness
          const tx = (ptsX[i1] - ptsX[i0]) * (W * 0.5);
          const ty = (ptsY[i1] - ptsY[i0]) * (H * 0.5);
          const tLen = Math.hypot(tx, ty) || 1;
          const nxOff = (-ty / tLen) * halfPx * pxToNdcX;
          const nyOff = (tx / tLen) * halfPx * pxToNdcY;

          // Base alabaster/graphite ink graded by depth + curvature refraction accents
          let col = mix3(th.coreMid, th.coreFg, Math.pow(zFrac, 0.72) * (isMajor ? 1.0 : 0.86));
          const k = ptsCurv[i];
          const crestW = smoothstep(0.36, 0.88, k);
          const troughW = smoothstep(0.36, 0.88, -k);
          if (crestW > 0) col = mix3(col, th.vermilion, crestW * th.vermMix * (0.65 + 0.35 * m));
          if (troughW > 0) col = mix3(col, th.cobalt, troughW * th.cobMix * (0.65 + 0.35 * m));

          const alpha = th.baseAlpha * depthVis * (isMajor ? 1.0 : 0.62 + 0.25 * Math.max(crestW, troughW));

          ribbonVerts[rv++] = ptsX[i] + nxOff;
          ribbonVerts[rv++] = ptsY[i] + nyOff;
          ribbonVerts[rv++] = 1.0;
          ribbonVerts[rv++] = col[0];
          ribbonVerts[rv++] = col[1];
          ribbonVerts[rv++] = col[2];
          ribbonVerts[rv++] = alpha;

          ribbonVerts[rv++] = ptsX[i] - nxOff;
          ribbonVerts[rv++] = ptsY[i] - nyOff;
          ribbonVerts[rv++] = -1.0;
          ribbonVerts[rv++] = col[0];
          ribbonVerts[rv++] = col[1];
          ribbonVerts[rv++] = col[2];
          ribbonVerts[rv++] = alpha;
        }

        gl.useProgram(progRibbon);
        gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuf);
        gl.bufferData(gl.ARRAY_BUFFER, ribbonVerts, gl.STREAM_DRAW);
        const locRP = gl.getAttribLocation(progRibbon, 'aPos');
        const locRS = gl.getAttribLocation(progRibbon, 'aSide');
        const locRC = gl.getAttribLocation(progRibbon, 'aColor');
        const locRA = gl.getAttribLocation(progRibbon, 'aAlpha');
        gl.enableVertexAttribArray(locRP);
        gl.enableVertexAttribArray(locRS);
        gl.enableVertexAttribArray(locRC);
        gl.enableVertexAttribArray(locRA);
        gl.vertexAttribPointer(locRP, 2, gl.FLOAT, false, 28, 0);
        gl.vertexAttribPointer(locRS, 1, gl.FLOAT, false, 28, 8);
        gl.vertexAttribPointer(locRC, 3, gl.FLOAT, false, 28, 12);
        gl.vertexAttribPointer(locRA, 1, gl.FLOAT, false, 28, 24);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEGS + 1) * 2);
      }
      gl.finish();
      return canvas.toDataURL('image/png').slice('data:image/png;base64,'.length);
    };
  </script>
</body>
</html>`;

if (!existsSync(CHROME_PATH)) {
  console.error(`Chrome executable not found: ${CHROME_PATH}`);
  process.exit(1);
}
mkdirSync(OUT_DIR, { recursive: true });

const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(WEBGL_HTML);
});

await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const workTmp = join(tmpdir(), `gh-v5-hero-${process.pid}-${Date.now()}`);
const profileDir = join(workTmp, 'chrome-profile');
mkdirSync(profileDir, { recursive: true });

const chrome = spawn(CHROME_PATH, [
  '--headless=new',
  '--remote-debugging-port=0',
  '--user-data-dir=' + profileDir,
  `--window-size=${SUPER_W},${SUPER_H}`,
  '--force-device-scale-factor=1',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--enable-webgl',
  '--hide-scrollbars',
  '--noerrdialogs',
  'about:blank'
], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, TMP: profileDir, TEMP: profileDir } });

let ws;
try {
  const port = await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('Chrome did not start')), 20000);
    let buf = '';
    chrome.on('error', fail);
    chrome.stderr.on('data', d => {
      buf = (buf + d).slice(-4096);
      const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(timer); ok(m[1]); }
    });
  });

  let tab;
  for (let i = 0; i < 60 && !tab; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json());
      tab = list.find(t => t.type === 'page');
    } catch {}
    if (!tab) await delay(100);
  }
  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', fail, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, fail } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message));
      else ok(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((ok, fail) => {
    const id = ++seq;
    pending.set(id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url });
  await delay(600);

  if (KEYS_ONLY) {
    mkdirSync(KEY_DIR, { recursive: true });
    for (const theme of ['dark', 'light']) {
      for (const [label, fIdx] of [['holdA', 10], ['holdB', 66]]) {
        const res = await send('Runtime.evaluate', {
          expression: `window.__renderFrame(${fIdx}, ${JSON.stringify(theme)})`,
          returnByValue: true
        });
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
        const rawPng = join(workTmp, `${theme}-${label}.png`);
        const outPng = join(KEY_DIR, `${theme}-${label}.png`);
        writeFileSync(rawPng, Buffer.from(res.result.value, 'base64'));
        execFileSync('ffmpeg', ['-y', '-i', rawPng, '-vf', `scale=${OUT_W}:${OUT_H}:flags=lanczos`, outPng], { stdio: 'pipe' });
        console.log(`Saved keyframe ${outPng}`);
      }
    }
  } else {
    for (const theme of ['dark', 'light']) {
      const framesDir = join(workTmp, `frames-${theme}`);
      mkdirSync(framesDir, { recursive: true });
      console.log(`Rendering ${FRAMES} 2x supersampled WebGL frames (${theme})...`);

      for (let fIdx = 0; fIdx < FRAMES; fIdx++) {
        const res = await send('Runtime.evaluate', {
          expression: `window.__renderFrame(${fIdx}, ${JSON.stringify(theme)})`,
          returnByValue: true
        });
        if (res.exceptionDetails) {
          throw new Error(`WebGL frame error (${theme} #${fIdx}): ${res.exceptionDetails.text}`);
        }
        const framePath = join(framesDir, `frame_${String(fIdx).padStart(4, '0')}.png`);
        writeFileSync(framePath, Buffer.from(res.result.value, 'base64'));
      }

      const outWebp = join(OUT_DIR, `hero-${theme}.webp`);
      // Lanczos-3 downsample 1792x560 -> 896x280, opaque YUV420p lossy WebP targeting <= 1.8 MB
      execFileSync('ffmpeg', [
        '-y',
        '-framerate', String(FPS),
        '-i', join(framesDir, 'frame_%04d.png'),
        '-vf', `scale=${OUT_W}:${OUT_H}:flags=lanczos,format=yuv420p`,
        '-c:v', 'libwebp_anim',
        '-lossless', '0',
        '-q:v', '74',
        '-compression_level', '4',
        '-preset', 'picture',
        '-loop', '0',
        outWebp
      ], { stdio: 'pipe' });

      const bytes = statSync(outWebp).size;
      const kb = (bytes / 1024).toFixed(1);
      console.log(`Encoded ${outWebp} (${kb} KB, ${OUT_W}x${OUT_H} @ ${FPS}fps, ${FRAMES} frames)`);
      if (bytes < 40 * 1024) throw new Error(`Encoded WebP suspiciously small (${kb} KB): camera likely missed scene`);
    }
  }
} finally {
  try { ws?.close(); } catch {}
  try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
  await delay(200);
  try { rmSync(workTmp, { recursive: true, force: true }); } catch {}
}
