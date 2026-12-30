import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = join(ROOT, 'assets');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const PLATES = [
  { name: 'hero', width: 896, height: 288 },
  { name: 'plate-compute', width: 896, height: 156 },
  { name: 'plate-spatial', width: 896, height: 156 },
  { name: 'plate-signal', width: 896, height: 156 },
  { name: 'plate-press', width: 896, height: 164 }
];

const RENDERER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>GitHub Profile Plate Renderer</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --font-display: 'Instrument Serif', Georgia, serif;
      --font-body: 'Inter', system-ui, -apple-system, sans-serif;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      margin: 0;
      padding: 0;
      background: #0d1117;
      font-family: var(--font-body);
      -webkit-font-smoothing: antialiased;
      text-rendering: geometricPrecision;
      overflow: hidden;
    }

    /* High-contrast Optical Darkroom & Cool Gallery Paper Tokens */
    body[data-theme="dark"] {
      --canvas: #0d1117;
      --recess: #090a0c;
      --ink: #f4f4f1;
      --ink-secondary: #a8b1bc;
      --ink-muted: #9099a4;
      --hairline: rgba(244, 244, 241, 0.14);
      --hairline-strong: rgba(244, 244, 241, 0.30);
      --vermilion: #e54b1d;
      --cobalt: #4b84ff;
      --cobalt-deep: #1a4dc4;
      --viridian: #3db885;
      --viridian-deep: #2e7d5b;
      --press-bar: #f4f4f1;
    }

    body[data-theme="light"] {
      --canvas: #ffffff;
      --recess: #f4f4f1;
      --ink: #0f1013;
      --ink-secondary: #3f4751;
      --ink-muted: #505862;
      --hairline: rgba(15, 16, 19, 0.13);
      --hairline-strong: rgba(15, 16, 19, 0.28);
      --vermilion: #d94317;
      --cobalt: #1a4dc4;
      --cobalt-deep: #1a4dc4;
      --viridian: #1f6447;
      --viridian-deep: #246b4d;
      --press-bar: #0f1013;
    }

    .plate {
      position: relative;
      width: 896px;
      background: var(--canvas);
      color: var(--ink);
      display: none;
      overflow: hidden;
    }

    .plate.active {
      display: block;
    }

    /* ==================== HERO PLATE (896 x 288) ==================== */
    #hero {
      height: 288px;
    }

    .hero-grid {
      display: grid;
      grid-template-columns: 540px 24px 332px;
      height: 100%;
      align-items: stretch;
    }

    .hero-left {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 16px 0 18px 0;
    }

    .hero-masthead {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--hairline);
    }

    .brand-mark {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.025em;
      color: var(--ink);
      line-height: 1;
    }

    .brand-mark svg {
      width: 24px;
      height: 19px;
      display: block;
    }

    .masthead-site {
      font-size: 14px;
      font-weight: 500;
      color: var(--ink-muted);
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
    }

    .hero-body {
      padding: 14px 0 6px 0;
    }

    .hero-title {
      font-family: var(--font-display);
      font-weight: 400;
      font-size: 58px;
      line-height: 0.98;
      letter-spacing: -0.02em;
      color: var(--ink);
      margin-bottom: 14px;
    }

    .hero-title .accent {
      color: var(--vermilion);
    }

    .hero-deck {
      font-size: 17px;
      font-weight: 400;
      line-height: 1.46;
      color: var(--ink-secondary);
      max-width: 486px;
    }

    .hero-index {
      display: flex;
      align-items: center;
      gap: 24px;
      padding-top: 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--ink-muted);
      font-variant-numeric: tabular-nums;
    }

    .domain-item {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .swatch {
      width: 7px;
      height: 7px;
      display: inline-block;
      flex-shrink: 0;
    }

    .hero-right {
      padding: 16px 0 18px 0;
      display: flex;
    }

    .bench-canvas {
      width: 100%;
      height: 100%;
      display: block;
    }

    /* ==================== SYSTEM SPECIMEN PLATES ==================== */
    .system-plate {
      height: 156px;
      border-top: 1px solid var(--hairline);
    }

    /* First plate sits directly under divider.svg: no redundant double top rule */
    #plate-compute {
      border-top: 0;
    }

    /* Fourth plate closes the catalogue cleanly with a bottom hairline + breathing room */
    #plate-press {
      height: 164px;
      padding-bottom: 8px;
    }

    #plate-press .plate-grid {
      height: 156px;
      border-bottom: 1px solid var(--hairline);
    }

    .plate-grid {
      display: grid;
      grid-template-columns: 98px 442px 24px 332px;
      height: 100%;
      align-items: stretch;
    }

    .plate-domain {
      padding: 22px 0 20px 0;
      display: flex;
      align-items: stretch;
      gap: 11px;
    }

    .domain-bar {
      width: 3px;
      flex-shrink: 0;
    }

    .domain-label {
      font-size: 14px;
      font-weight: 500;
      color: var(--ink-muted);
      line-height: 1.25;
      padding-top: 4px;
      font-variant-numeric: tabular-nums;
    }

    .plate-copy {
      padding: 20px 0 18px 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .repo-head {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }

    .repo-title {
      font-family: var(--font-display);
      font-weight: 400;
      font-size: 31px;
      line-height: 1.04;
      letter-spacing: -0.015em;
      color: var(--ink);
    }

    .repo-arrow {
      font-family: var(--font-body);
      font-size: 16px;
      font-weight: 500;
      line-height: 1;
    }

    .repo-desc {
      font-size: 15.5px;
      font-weight: 400;
      line-height: 1.42;
      color: var(--ink-secondary);
      max-width: 432px;
      margin-top: 7px;
    }

    .repo-spec {
      font-size: 14px;
      font-weight: 400;
      color: var(--ink-muted);
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.005em;
    }

    .plate-art {
      padding: 15px 0;
      display: flex;
    }
  </style>
</head>
<body data-theme="dark">

  <!-- HERO PLATE -->
  <section id="hero" class="plate active">
    <div class="hero-grid">
      <div class="hero-left">
        <div class="hero-masthead">
          <div class="brand-mark">
            <svg viewBox="0 0 36 28" fill="none" stroke="currentColor" stroke-width="2.1">
              <path d="M2 26 16 2l14 24zm6 0L19 7m-4 19 8-13m-1 13 4-7"/>
            </svg>
            <span>Runze Lan</span>
          </div>
          <span class="masthead-site">wangjin114 / lan1wj.link</span>
        </div>

        <div class="hero-body">
          <h1 class="hero-title">Systems built to <span class="accent">refract.</span></h1>
          <p class="hero-deck">Hybrid GPU orchestration, MCP signal relays, scientific typesetting, and real-time graphics.</p>
        </div>

        <div class="hero-index">
          <span class="domain-item"><span class="swatch" style="background: var(--vermilion);"></span>Compute</span>
          <span class="domain-item"><span class="swatch" style="background: var(--viridian-deep);"></span>Spatial</span>
          <span class="domain-item"><span class="swatch" style="background: var(--cobalt-deep);"></span>Signal</span>
          <span class="domain-item"><span class="swatch" style="background: var(--press-bar);"></span>Press</span>
        </div>
      </div>

      <div></div>

      <div class="hero-right">
        <canvas id="art-hero" class="bench-canvas" width="664" height="508"></canvas>
      </div>
    </div>
  </section>

  <!-- PLATE 1: COMPUTE / colab-pilot -->
  <section id="plate-compute" class="plate system-plate">
    <div class="plate-grid">
      <div class="plate-domain">
        <span class="domain-bar" style="background: var(--vermilion);"></span>
        <span class="domain-label">Compute</span>
      </div>
      <div class="plate-copy">
        <div>
          <div class="repo-head">
            <span class="repo-title">colab-pilot</span>
            <span class="repo-arrow" style="color: var(--vermilion);">↗</span>
          </div>
          <p class="repo-desc">Hybrid local NVIDIA GPU and multi-account Google Colab workbench, MCP server, and Windows app.</p>
        </div>
        <div class="repo-spec">Python · TypeScript · C#  /  MIT</div>
      </div>
      <div></div>
      <div class="plate-art">
        <canvas id="art-compute" class="bench-canvas" width="664" height="252"></canvas>
      </div>
    </div>
  </section>

  <!-- PLATE 2: SPATIAL / yuelu-beacon-fps -->
  <section id="plate-spatial" class="plate system-plate">
    <div class="plate-grid">
      <div class="plate-domain">
        <span class="domain-bar" style="background: var(--viridian-deep);"></span>
        <span class="domain-label">Spatial</span>
      </div>
      <div class="plate-copy">
        <div>
          <div class="repo-head">
            <span class="repo-title">yuelu-beacon-fps</span>
            <span class="repo-arrow" style="color: var(--viridian);">↗</span>
          </div>
          <p class="repo-desc">Call of Yuelu: first-person 3D tactical shooter across Yuelu Mountain and the Xiangjiang River.</p>
        </div>
        <div class="repo-spec">TypeScript · JavaScript  /  Playable on GitHub Pages</div>
      </div>
      <div></div>
      <div class="plate-art">
        <canvas id="art-spatial" class="bench-canvas" width="664" height="252"></canvas>
      </div>
    </div>
  </section>

  <!-- PLATE 3: SIGNAL / gemini-collab -->
  <section id="plate-signal" class="plate system-plate">
    <div class="plate-grid">
      <div class="plate-domain">
        <span class="domain-bar" style="background: var(--cobalt-deep);"></span>
        <span class="domain-label">Signal</span>
      </div>
      <div class="plate-copy">
        <div>
          <div class="repo-head">
            <span class="repo-title">gemini-collab</span>
            <span class="repo-arrow" style="color: var(--cobalt);">↗</span>
          </div>
          <p class="repo-desc">MCP bridge for Chrome and Edge sessions, Gemini Task Mode, async queues, and git diff redaction.</p>
        </div>
        <div class="repo-spec">JavaScript · Playwright  /  18 MCP Tools  /  v4.2.0</div>
      </div>
      <div></div>
      <div class="plate-art">
        <canvas id="art-signal" class="bench-canvas" width="664" height="252"></canvas>
      </div>
    </div>
  </section>

  <!-- PLATE 4: PRESS / Abbas-taste -->
  <section id="plate-press" class="plate system-plate">
    <div class="plate-grid">
      <div class="plate-domain">
        <span class="domain-bar" style="background: var(--press-bar);"></span>
        <span class="domain-label">Press</span>
      </div>
      <div class="plate-copy">
        <div>
          <div class="repo-head">
            <span class="repo-title">Abbas-taste</span>
            <span class="repo-arrow" style="color: var(--vermilion);">↗</span>
          </div>
          <p class="repo-desc">Nature and IEEE inspired academic writing and scientific typesetting skill for coding agents.</p>
        </div>
        <div class="repo-spec">Agent Skill  /  v1.0.0  /  MIT</div>
      </div>
      <div></div>
      <div class="plate-art">
        <canvas id="art-press" class="bench-canvas" width="664" height="252"></canvas>
      </div>
    </div>
  </section>

  <script>
    const SPECTRUM = ['#d6382e', '#e27222', '#e5be32', '#2e9b5b', '#2185c5', '#3e4899'];

    function seeded(seed) {
      let s = seed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }

    function drawPaperBase(ctx, w, h, dark, washColor) {
      ctx.fillStyle = dark ? '#090a0c' : '#f4f4f1';
      ctx.fillRect(0, 0, w, h);

      // Subtle optical darkroom or archival paper tonal wash
      const grad = ctx.createRadialGradient(w * 0.60, h * 0.48, 12, w * 0.56, h * 0.5, w * 0.72);
      grad.addColorStop(0, washColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Fine deterministic silkscreen halftone stipple matrix
      const rand = seeded(dark ? 1973 : 2026);
      ctx.fillStyle = dark ? 'rgba(244, 244, 241, 0.036)' : 'rgba(15, 16, 19, 0.038)';
      for (let y = 3; y < h; y += 6) {
        const shift = (y % 12 === 3) ? 0 : 3;
        for (let x = 3 + shift; x < w; x += 6) {
          if (rand() > 0.34) {
            ctx.fillRect(x, y, 1.35, 1.35);
          }
        }
      }

      // Crisp 1px optical registration corner crop marks (zero box border)
      const ink = dark ? 'rgba(244, 244, 241, 0.28)' : 'rgba(15, 16, 19, 0.26)';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      const m = 12;
      const corners = [
        [0.7, m, 0.7, 0.7, m, 0.7],
        [w - m, 0.7, w - 0.7, 0.7, w - 0.7, m],
        [0.7, h - m, 0.7, h - 0.7, m, h - 0.7],
        [w - m, h - 0.7, w - 0.7, h - 0.7, w - 0.7, h - m]
      ];
      for (const [x1, y1, x2, y2, x3, y3] of corners) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.stroke();
      }
    }

    function drawHeroArt(dark) {
      const c = document.getElementById('art-hero');
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      drawPaperBase(ctx, w, h, dark, dark ? 'rgba(19, 34, 52, 0.56)' : 'rgba(26, 77, 196, 0.065)');

      const hair = dark ? 'rgba(244, 244, 241, 0.16)' : 'rgba(15, 16, 19, 0.16)';
      const hairStrong = dark ? 'rgba(244, 244, 241, 0.34)' : 'rgba(15, 16, 19, 0.32)';
      const beamInk = dark ? '#f4f4f1' : '#0f1013';

      const cx = w * 0.45;
      const cy = h * 0.545;

      // Calibrated semicircular optical bench protractor arcs
      ctx.save();
      ctx.strokeStyle = hair;
      ctx.lineWidth = 1.4;
      for (const r of [146, 196, 232]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }

      // Vernier degree ticks along outer protractor arc
      for (let deg = 195; deg <= 345; deg += 5) {
        const rad = (deg * Math.PI) / 180;
        const major = deg % 15 === 0;
        const r1 = major ? 217 : 225;
        const r2 = 232;
        ctx.strokeStyle = major ? hairStrong : hair;
        ctx.lineWidth = major ? 1.6 : 1.1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
        ctx.lineTo(cx + Math.cos(rad) * r2, cy + Math.sin(rad) * r2);
        ctx.stroke();
      }

      // Horizontal optical datum line & vertical center registration axis
      ctx.strokeStyle = hair;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(18, cy + 78);
      ctx.lineTo(w - 18, cy + 78);
      ctx.moveTo(cx, 24);
      ctx.lineTo(cx, h - 24);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Prism triangle geometry
      const top = [cx, cy - 134];
      const left = [cx - 122, cy + 78];
      const right = [cx + 122, cy + 78];

      // Entry point on left face & exit points on right face
      const entry = [cx - 56, cy - 36];
      const exitTop = [cx + 50, cy - 46];
      const exitBot = [cx + 76, cy - 1];

      // Incident white / obsidian light beam from left edge
      ctx.save();
      ctx.strokeStyle = beamInk;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, cy + 36);
      ctx.lineTo(entry[0], entry[1]);
      ctx.stroke();
      ctx.restore();

      // 6-band archival silkscreen dispersion fan exiting to right edge
      const fanTopY = cy + 6;
      const bandSpan = 162;
      const n = SPECTRUM.length;
      for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        const sx0 = exitTop[0] + (exitBot[0] - exitTop[0]) * t0;
        const sy0 = exitTop[1] + (exitBot[1] - exitTop[1]) * t0;
        const sx1 = exitTop[0] + (exitBot[0] - exitTop[0]) * t1;
        const sy1 = exitTop[1] + (exitBot[1] - exitTop[1]) * t1;
        const ey0 = fanTopY + bandSpan * t0;
        const ey1 = fanTopY + bandSpan * t1;

        ctx.fillStyle = SPECTRUM[i];
        ctx.globalAlpha = dark ? 0.94 : 0.91;
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(w, ey0);
        ctx.lineTo(w, ey1);
        ctx.lineTo(sx1, sy1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Tactile silkscreen halftone & archival grain over the dispersion fan
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(exitTop[0], exitTop[1]);
      ctx.lineTo(w, fanTopY);
      ctx.lineTo(w, fanTopY + bandSpan);
      ctx.lineTo(exitBot[0], exitBot[1]);
      ctx.closePath();
      ctx.clip();
      const randFan = seeded(7319);
      ctx.fillStyle = dark ? 'rgba(9, 10, 12, 0.28)' : 'rgba(244, 244, 241, 0.24)';
      for (let y = 0; y < h; y += 5) {
        const off = (y % 10 === 0) ? 0 : 2.5;
        for (let x = Math.floor(exitTop[0]); x < w; x += 5) {
          const r = 0.85 + randFan() * 0.45;
          ctx.beginPath();
          ctx.arc(x + off, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Engraved glass prism body
      ctx.save();
      ctx.fillStyle = dark ? 'rgba(13, 17, 23, 0.82)' : 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.lineTo(left[0], left[1]);
      ctx.lineTo(right[0], right[1]);
      ctx.closePath();
      ctx.fill();

      // Physical internal dispersion wedge inside the glass prism
      const caustic = ctx.createLinearGradient(entry[0], entry[1], exitBot[0], exitBot[1]);
      caustic.addColorStop(0, dark ? 'rgba(244, 244, 241, 0.56)' : 'rgba(15, 16, 19, 0.26)');
      caustic.addColorStop(0.55, dark ? 'rgba(244, 244, 241, 0.22)' : 'rgba(26, 77, 196, 0.14)');
      caustic.addColorStop(1, dark ? 'rgba(229, 75, 29, 0.24)' : 'rgba(229, 75, 29, 0.18)');
      ctx.fillStyle = caustic;
      ctx.beginPath();
      ctx.moveTo(entry[0], entry[1]);
      ctx.lineTo(exitTop[0], exitTop[1]);
      ctx.lineTo(exitBot[0], exitBot[1]);
      ctx.closePath();
      ctx.fill();

      // Crisp internal refractive boundary rays
      ctx.strokeStyle = dark ? 'rgba(244, 244, 241, 0.36)' : 'rgba(15, 16, 19, 0.26)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(entry[0], entry[1]);
      ctx.lineTo(exitTop[0], exitTop[1]);
      ctx.moveTo(entry[0], entry[1]);
      ctx.lineTo(exitBot[0], exitBot[1]);
      ctx.stroke();

      // Outer and inner precision bevel strokes
      ctx.strokeStyle = beamInk;
      ctx.lineWidth = 3.0;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      ctx.lineTo(left[0], left[1]);
      ctx.lineTo(right[0], right[1]);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = hairStrong;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 112);
      ctx.lineTo(cx - 102, cy + 66);
      ctx.lineTo(cx + 102, cy + 66);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Vermilion focal incidence marker
      ctx.fillStyle = '#e54b1d';
      ctx.beginPath();
      ctx.arc(entry[0], entry[1], 4.4, 0, Math.PI * 2);
      ctx.fill();

      // Bottom optical scale ticks
      ctx.strokeStyle = hairStrong;
      ctx.lineWidth = 1.3;
      for (let x = 28; x <= w - 28; x += 22) {
        const tall = ((x - 28) / 22) % 4 === 0;
        ctx.beginPath();
        ctx.moveTo(x, h - 10);
        ctx.lineTo(x, h - (tall ? 24 : 17));
        ctx.stroke();
      }
    }

    function drawComputeArt(dark) {
      const c = document.getElementById('art-compute');
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      drawPaperBase(ctx, w, h, dark, dark ? 'rgba(19, 34, 52, 0.58)' : 'rgba(229, 75, 29, 0.065)');

      const hair = dark ? 'rgba(244, 244, 241, 0.16)' : 'rgba(15, 16, 19, 0.15)';
      const secondary = dark ? 'rgba(244, 244, 241, 0.44)' : 'rgba(15, 16, 19, 0.46)';
      const ink = dark ? '#f4f4f1' : '#0f1013';
      const vermilion = '#e54b1d';

      // Architectural bus grid lines
      ctx.strokeStyle = hair;
      ctx.lineWidth = 1.2;
      for (let x = 64; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x, h - 16);
        ctx.stroke();
      }

      const localX = 108, localY = h / 2;
      const switchX = 278, switchY = h / 2;
      const targets = [
        { x: 524, y: 58, r: 21, active: false },
        { x: 524, y: 126, r: 29, active: true },
        { x: 524, y: 194, r: 21, active: false }
      ];

      // Spline buses from dispatch switch to 3 multi-account Colab GPU nodes
      for (const t of targets) {
        ctx.strokeStyle = t.active ? vermilion : secondary;
        ctx.lineWidth = t.active ? 2.8 : 1.7;
        ctx.beginPath();
        ctx.moveTo(switchX, switchY);
        ctx.bezierCurveTo(switchX + 102, switchY, t.x - 104, t.y, t.x - t.r - 8, t.y);
        ctx.stroke();

        // Calibrated compute ring node
        ctx.strokeStyle = t.active ? vermilion : secondary;
        ctx.lineWidth = t.active ? 2.3 : 1.6;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = dark ? 'rgba(244, 244, 241, 0.28)' : 'rgba(15, 16, 19, 0.28)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r + 8, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();

        ctx.fillStyle = t.active ? vermilion : ink;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.active ? 5.2 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main trunk from local RTX GPU core to Vermilion router
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(localX + 36, localY);
      ctx.lineTo(switchX - 18, switchY);
      ctx.stroke();

      // Local GPU core square matrix
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(localX - 34, localY - 34, 68, 68);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(localX - 22, localY - 22, 44, 44);
      ctx.fillStyle = dark ? 'rgba(229, 75, 29, 0.24)' : 'rgba(229, 75, 29, 0.18)';
      ctx.fillRect(localX - 14, localY - 14, 28, 28);
      ctx.fillStyle = vermilion;
      ctx.fillRect(localX - 5, localY - 5, 10, 10);

      // Central Vermilion optical routing reticle
      ctx.strokeStyle = vermilion;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.arc(switchX, switchY, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(switchX - 28, switchY);
      ctx.lineTo(switchX + 28, switchY);
      ctx.moveTo(switchX, switchY - 28);
      ctx.lineTo(switchX, switchY + 28);
      ctx.stroke();
      ctx.fillStyle = vermilion;
      ctx.beginPath();
      ctx.arc(switchX, switchY, 5.0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawSpatialArt(dark) {
      const c = document.getElementById('art-spatial');
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      drawPaperBase(ctx, w, h, dark, dark ? 'rgba(11, 38, 47, 0.64)' : 'rgba(30, 92, 69, 0.085)');

      const outerContour = dark ? 'rgba(244, 244, 241, 0.20)' : 'rgba(30, 92, 69, 0.34)';
      const viridian = dark ? '#3db885' : '#1e5c45';
      const ink = dark ? '#f4f4f1' : '#0f1013';
      const vermilion = '#e54b1d';

      // Topographic contour isolines of Yuelu Mountain ridge
      const peakX = w * 0.58;
      const peakY = h * 0.52;
      for (let i = 1; i <= 7; i++) {
        ctx.strokeStyle = i <= 3 ? viridian : outerContour;
        ctx.globalAlpha = i <= 3 ? (dark ? 0.68 - i * 0.11 : 0.72 - i * 0.11) : 1;
        ctx.lineWidth = i === 1 ? 2.2 : 1.45;
        ctx.beginPath();
        const rx = 28 + i * 33;
        const ry = 15 + i * 17;
        for (let a = 0; a <= 72; a++) {
          const t = (a / 72) * Math.PI * 2;
          const warp = 1 + 0.18 * Math.sin(t * 2 + i * 0.4) + 0.09 * Math.cos(t * 3 - 0.7);
          const px = peakX + Math.cos(t) * rx * warp;
          const py = peakY + Math.sin(t) * ry * (1 + 0.11 * Math.cos(t * 2));
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Xiangjiang River dual bathymetric channel sweeping along the western bank
      ctx.strokeStyle = dark ? 'rgba(59, 152, 224, 0.56)' : 'rgba(26, 77, 196, 0.52)';
      ctx.lineWidth = 2.0;
      for (const o of [-11, 0, 11]) {
        ctx.globalAlpha = o === 0 ? 0.88 : 0.48;
        ctx.beginPath();
        ctx.moveTo(86 + o, 0);
        ctx.bezierCurveTo(138 + o, h * 0.34, 70 + o, h * 0.68, 128 + o, h);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Calibrated FPS azimuth sightline cross & dashed diagonal elevation ray
      ctx.strokeStyle = ink;
      ctx.globalAlpha = dark ? 0.48 : 0.42;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(28, peakY);
      ctx.lineTo(w - 28, peakY);
      ctx.moveTo(peakX, 18);
      ctx.lineTo(peakX, h - 18);
      ctx.stroke();

      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(116, h - 22);
      ctx.lineTo(peakX, peakY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Sightline lock reticle at Yuelu beacon
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(peakX, peakY, 35, 0, Math.PI * 2);
      ctx.stroke();

      // Azimuth degree ticks on top edge
      ctx.strokeStyle = dark ? 'rgba(244, 244, 241, 0.24)' : 'rgba(15, 16, 19, 0.26)';
      ctx.lineWidth = 1.4;
      for (let x = 44; x <= w - 44; x += 24) {
        const major = ((x - 44) / 24) % 4 === 0;
        ctx.beginPath();
        ctx.moveTo(x, 12);
        ctx.lineTo(x, major ? 26 : 19);
        ctx.stroke();
      }

      // Vermilion beacon target point
      ctx.fillStyle = vermilion;
      ctx.beginPath();
      ctx.arc(peakX, peakY, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawSignalArt(dark) {
      const c = document.getElementById('art-signal');
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      drawPaperBase(ctx, w, h, dark, dark ? 'rgba(26, 77, 196, 0.26)' : 'rgba(26, 77, 196, 0.08)');

      const arcOuter = dark ? 'rgba(244, 244, 241, 0.26)' : 'rgba(15, 16, 19, 0.22)';
      const cobalt = dark ? '#4b84ff' : '#1a4dc4';
      const ink = dark ? '#f4f4f1' : '#0f1013';
      const slitX = w * 0.56;
      const cy = h * 0.5;

      // Three parallel phase-shifted signal channels converging on the relay slit
      const lanes = [
        { y0: 62, amp: 15, freq: 0.042, phase: 0.0, color: dark ? 'rgba(244,244,241,0.58)' : 'rgba(15,16,19,0.52)', width: 1.7 },
        { y0: 126, amp: 19, freq: 0.052, phase: 1.2, color: cobalt, width: 2.8 },
        { y0: 190, amp: 15, freq: 0.042, phase: 2.5, color: dark ? 'rgba(244,244,241,0.58)' : 'rgba(15,16,19,0.52)', width: 1.7 }
      ];

      for (const lane of lanes) {
        ctx.strokeStyle = lane.color;
        ctx.lineWidth = lane.width;
        ctx.beginPath();
        for (let x = 24; x <= slitX; x += 2) {
          const t = (x - 24) / (slitX - 24);
          const pull = Math.pow(t, 2.2);
          const base = lane.y0 + (cy - lane.y0) * pull;
          const env = 1 - 0.85 * pull;
          const y = base + Math.sin(x * lane.freq + lane.phase) * lane.amp * env;
          if (x === 24) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = lane.color;
        ctx.beginPath();
        ctx.arc(24, lane.y0, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Vertical optical relay aperture slit
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(slitX, 18);
      ctx.lineTo(slitX, cy - 17);
      ctx.moveTo(slitX, cy + 17);
      ctx.lineTo(slitX, h - 18);
      ctx.stroke();

      // Concentric acoustic / optical relay diffraction arcs radiating rightward
      for (let i = 1; i <= 6; i++) {
        ctx.strokeStyle = i <= 2 ? cobalt : arcOuter;
        ctx.globalAlpha = i <= 2 ? 0.94 : (1 - (i - 3) * 0.14);
        ctx.lineWidth = i === 1 ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(slitX, cy, i * 42, -Math.PI * 0.44, Math.PI * 0.44);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Active Ely Cobalt relay aperture core + focal center pip
      ctx.fillStyle = cobalt;
      ctx.beginPath();
      ctx.arc(slitX, cy, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark ? '#f4f4f1' : '#ffffff';
      ctx.beginPath();
      ctx.arc(slitX, cy, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawPressArt(dark) {
      const c = document.getElementById('art-press');
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      drawPaperBase(ctx, w, h, dark, dark ? 'rgba(244, 244, 241, 0.045)' : 'rgba(15, 16, 19, 0.045)');

      const hair = dark ? 'rgba(244, 244, 241, 0.15)' : 'rgba(15, 16, 19, 0.15)';
      const rule = dark ? 'rgba(244, 244, 241, 0.46)' : 'rgba(15, 16, 19, 0.44)';
      const ink = dark ? '#f4f4f1' : '#0f1013';
      const vermilion = '#e54b1d';
      const cobalt = dark ? '#4b84ff' : '#1a4dc4';

      // Open Swiss typographic baseline grid (zero box-in-box rectangle!)
      const gx0 = 36, gx1 = w - 36, gy0 = 26, gy1 = h - 26;
      const colSplit = Math.round(w * 0.47);

      ctx.strokeStyle = hair;
      ctx.lineWidth = 1.0;
      for (let y = gy0; y <= gy1; y += 18) {
        ctx.beginPath();
        ctx.moveTo(gx0, y);
        ctx.lineTo(gx1, y);
        ctx.stroke();
      }

      // Golden-ratio vertical column rule
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(colSplit, gy0 - 6);
      ctx.lineTo(colSplit, gy1 + 6);
      ctx.stroke();

      // Left column: refined editorial serif-weight masthead rules + flowing prose measure
      ctx.fillStyle = ink;
      ctx.fillRect(gx0 + 6, gy0 + 10, 178, 5);
      ctx.fillRect(gx0 + 6, gy0 + 21, 122, 5);

      ctx.fillStyle = vermilion;
      ctx.fillRect(gx0 + 6, gy0 + 36, 48, 2.2);

      ctx.fillStyle = rule;
      const lineWidths = [214, 196, 208, 164, 202, 186, 192, 134];
      lineWidths.forEach((lw, idx) => {
        ctx.fillRect(gx0 + 6, gy0 + 54 + idx * 17, lw, 2.6);
      });

      // Right column: open Nature/IEEE calibrated axes + scientific curves + error bars
      const fx = colSplit + 28, fy = gy0 + 12, fw = gx1 - fx - 18, fh = 126;

      // Crisp L-axes (scientific publication style, no closed box cage)
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy + fh);
      ctx.lineTo(fx + fw, fy + fh);
      ctx.stroke();

      // Axis ticks
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1.2;
      for (let i = 1; i <= 5; i++) {
        const tx = fx + (fw * i) / 5;
        ctx.beginPath();
        ctx.moveTo(tx, fy + fh);
        ctx.lineTo(tx, fy + fh + 6);
        ctx.stroke();
      }
      for (let i = 1; i <= 4; i++) {
        const ty = fy + fh - (fh * i) / 4;
        ctx.beginPath();
        ctx.moveTo(fx - 6, ty);
        ctx.lineTo(fx, ty);
        ctx.stroke();
      }

      // Baseline series (Ely Cobalt)
      ctx.strokeStyle = cobalt;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 44; i++) {
        const t = i / 44;
        const x = fx + 8 + t * (fw - 16);
        const y = fy + fh - 16 - (Math.pow(t, 0.72) * 68 + Math.sin(t * 7) * 5);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Primary series (Vermilion) with clean scientific sample markers
      ctx.strokeStyle = vermilion;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const pts = [];
      for (let i = 0; i <= 44; i++) {
        const t = i / 44;
        const x = fx + 8 + t * (fw - 16);
        const y = fy + fh - 14 - (Math.pow(t, 1.32) * 92);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        if (i > 0 && i % 11 === 0) pts.push([x, y]);
      }
      ctx.stroke();

      for (const [px, py] of pts) {
        ctx.strokeStyle = vermilion;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py - 9);
        ctx.lineTo(px, py + 9);
        ctx.stroke();
        ctx.fillStyle = vermilion;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Two subtle caption measure rules below axes
      ctx.fillStyle = rule;
      ctx.fillRect(fx, fy + fh + 20, fw * 0.86, 2.6);
      ctx.fillRect(fx, fy + fh + 32, fw * 0.58, 2.6);

      // Vermilion printmaker registration crosshair at top-right corner
      const rx = w - 26, ry = 28;
      ctx.strokeStyle = vermilion;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rx, ry, 8, 0, Math.PI * 2);
      ctx.moveTo(rx - 13, ry);
      ctx.lineTo(rx + 13, ry);
      ctx.moveTo(rx, ry - 13);
      ctx.lineTo(rx, ry + 13);
      ctx.stroke();
    }

    window.__renderPlate = function (plateId, theme) {
      document.body.dataset.theme = theme;
      document.documentElement.style.background = theme === 'dark' ? '#0d1117' : '#ffffff';
      document.body.style.background = theme === 'dark' ? '#0d1117' : '#ffffff';
      for (const el of document.querySelectorAll('.plate')) {
        el.classList.toggle('active', el.id === plateId);
      }
      const dark = theme === 'dark';
      if (plateId === 'hero') drawHeroArt(dark);
      if (plateId === 'plate-compute') drawComputeArt(dark);
      if (plateId === 'plate-spatial') drawSpatialArt(dark);
      if (plateId === 'plate-signal') drawSignalArt(dark);
      if (plateId === 'plate-press') drawPressArt(dark);
      return true;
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
  res.end(RENDERER_HTML);
});

await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const profileDir = join(tmpdir(), `gh-plates-${process.pid}-${Date.now()}`);
mkdirSync(profileDir, { recursive: true });

const chrome = spawn(CHROME_PATH, [
  '--headless=new',
  '--remote-debugging-port=0',
  '--user-data-dir=' + profileDir,
  '--window-size=1024,768',
  '--force-device-scale-factor=2',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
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
  if (!tab) throw new Error('No Chrome page target found');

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
  await delay(1200);

  const fontStatus = await send('Runtime.evaluate', {
    expression: `(async () => {
      await document.fonts.ready;
      const loaded = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ':' + f.weight);
      return {
        count: loaded.length,
        hasSerif: document.fonts.check('400 58px "Instrument Serif"'),
        hasInter: document.fonts.check('400 17px "Inter"'),
        loaded: [...new Set(loaded)]
      };
    })()`,
    awaitPromise: true,
    returnByValue: true
  });
  console.log('Fonts status:', JSON.stringify(fontStatus.result.value));
  if (!fontStatus.result.value.hasSerif || !fontStatus.result.value.hasInter) {
    throw new Error('Required Google Fonts did not load cleanly');
  }

  for (const theme of ['dark', 'light']) {
    for (const plate of PLATES) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: plate.width,
        height: plate.height,
        deviceScaleFactor: 2,
        mobile: false
      });
      await send('Runtime.evaluate', {
        expression: `window.__renderPlate(${JSON.stringify(plate.name)}, ${JSON.stringify(theme)})`,
        returnByValue: true
      });
      await delay(120);
      const shot = await send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: plate.width, height: plate.height, scale: 1 }
      });
      const outPath = join(OUT_DIR, `${plate.name}-${theme}.png`);
      writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
      console.log(`Rendered ${plate.name}-${theme}.png (${plate.width * 2}x${plate.height * 2})`);
    }
  }
} finally {
  try { ws?.close(); } catch {}
  try { chrome.kill(); } catch {}
  try { server.close(); } catch {}
  await delay(200);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
