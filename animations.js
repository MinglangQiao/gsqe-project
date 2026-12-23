// Interactive HTML5 Canvas & SVG animations for FVD-Enhancer:
//  - Module 3A: Motivation & High-Quality Region Protection Canvas
//  - Module 3B: High-Level 3-Stage Conceptual Pipeline Canvas
//  - Module 6A: Animated Quality vs. Speed vs. Model Size Bubble Chart (SVG)
//  - Module 6B: Live 49-Frame Throughput Speed Race Simulator
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  };

  // =========================================================================
  // MODULE 3A: MOTIVATION INTERACTIVE CANVAS
  // =========================================================================
  function initInsightCanvas() {
    const canvas = document.getElementById('insight-canvas');
    const slider = document.getElementById('pose-slider');
    const autoBtn = document.getElementById('pose-auto-btn');
    const modeBtns = [...document.querySelectorAll('[data-insight-mode]')];
    const drEl = document.getElementById('hq-dr-val');
    const gainEl = document.getElementById('hq-gain-val');
    const descEl = document.getElementById('hq-mode-desc');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let mode = 'uniform'; // 'uniform' | 'ours'
    let pose = 0.5;
    let autoOrbit = !reducedMotion.matches;
    let time = 0;
    let lastTs = performance.now();

    // Deterministic 6x4 patch map: 0 = already crisp HQ, 1 = severely degraded LQ
    const COLS = 6;
    const ROWS = 4;
    const baseSeverity = [
      0.08, 0.12, 0.84, 0.92, 0.25, 0.10,
      0.11, 0.78, 0.95, 0.88, 0.64, 0.14,
      0.09, 0.35, 0.89, 0.76, 0.18, 0.08,
      0.14, 0.12, 0.22, 0.68, 0.15, 0.10,
    ];

    function setMode(next) {
      mode = next;
      modeBtns.forEach(b => b.classList.toggle('active', b.dataset.insightMode === mode));
      if (mode === 'uniform') {
        drEl.textContent = '31% – 36%';
        drEl.className = 'val-warn';
        gainEl.textContent = '+1.6 to +2.5 dB';
        gainEl.className = 'val-muted';
        descEl.textContent =
          'Uniform enhancement blurs 31–36% of already clean regions while fixing artifacts.';
      } else {
        drEl.textContent = '11.8% – 13.0%';
        drEl.className = 'val-ok';
        gainEl.textContent = '+4.7 to +5.4 dB';
        gainEl.className = 'val-ok';
        descEl.textContent =
          'Differential diffusion repairs artifacts strongly while keeping clean regions sharp (nearly 3× less HQ damage).';
      }
    }

    modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.insightMode)));
    slider.addEventListener('input', () => {
      pose = slider.valueAsNumber / 100;
      autoOrbit = false;
      autoBtn.setAttribute('aria-pressed', 'false');
      autoBtn.textContent = 'Auto Orbit: Off';
    });
    autoBtn.addEventListener('click', () => {
      autoOrbit = !autoOrbit;
      autoBtn.setAttribute('aria-pressed', String(autoOrbit));
      autoBtn.textContent = `Auto Orbit: ${autoOrbit ? 'On' : 'Off'}`;
    });
    setMode('uniform');

    // Distance to nearest of 3 reference views at u = 0.0, 0.5, 1.0 -> normalized [0, 1]
    // Wait: let's place 3 reference views at u = 0.05, 0.50, 0.95 so midpoint valleys sit at 0.275 & 0.725!
    const refPos = [0.06, 0.50, 0.94];
    function valleyFactor(u) {
      let minDist = 1;
      for (const r of refPos) minDist = Math.min(minDist, Math.abs(u - r));
      return clamp(minDist / 0.22, 0, 1);
    }

    function drawRounded(x, y, w, h, r) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    }

    function render(now) {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      time += dt;
      if (autoOrbit && !document.hidden) {
        pose = 0.5 + 0.44 * Math.sin(time * 0.55);
        slider.value = Math.round(pose * 100);
      }

      const dpr = Math.min(devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0) {
        const cw = Math.round(rect.width * dpr);
        const ch = Math.round((rect.width * 390 / 760) * dpr);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
      }
      const scale = canvas.width / 760;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      // Background
      ctx.fillStyle = '#f2f5eb';
      ctx.fillRect(0, 0, 760, 390);

      // Divider between left trajectory card & right patch simulator
      ctx.strokeStyle = '#d8dfd0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(356, 18);
      ctx.lineTo(356, 372);
      ctx.stroke();

      // ---- LEFT HALF: Camera Trajectory + Quality Wave ----
      ctx.fillStyle = '#25352b';
      ctx.font = '700 13.5px Inter, system-ui, sans-serif';
      ctx.fillText('Cross-View Quality Along Camera Path', 22, 34);
      ctx.fillStyle = '#5c6957';
      ctx.font = '500 11.5px Inter, system-ui, sans-serif';
      ctx.fillText('High near reference poses, degraded in intermediate views', 22, 52);

      // Draw gentle camera trajectory arc (x: 34..332, y: 125..88)
      const arcX = u => 36 + u * 294;
      const arcY = u => 136 - Math.sin(u * Math.PI) * 44;

      ctx.strokeStyle = '#c0ccb6';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        if (i === 0) ctx.moveTo(arcX(u), arcY(u));
        else ctx.lineTo(arcX(u), arcY(u));
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw scene centerpiece silhouette under arc
      ctx.fillStyle = '#dce4d4';
      drawRounded(148, 128, 70, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#536350';
      ctx.font = '600 10.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('3D Scene', 183, 149);

      // Draw 3 reference view pins
      refPos.forEach((ru, i) => {
        const rx = arcX(ru);
        const ry = arcY(ru);
        ctx.fillStyle = '#2f6b4b';
        ctx.beginPath();
        ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f6f7f0';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#264734';
        ctx.font = '700 10.5px Inter, system-ui, sans-serif';
        ctx.fillText(`Ref ${i + 1}`, rx, ry - 12);
      });

      // Active moving camera orb & frustum cone
      const cx = arcX(pose);
      const cy = arcY(pose);
      const val = valleyFactor(pose);
      const angle = Math.atan2(142 - cy, 183 - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = val > 0.45 ? 'rgba(200, 100, 70, 0.20)' : 'rgba(63, 107, 82, 0.20)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(36, -15);
      ctx.lineTo(36, 15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = val > 0.45 ? '#c86446' : '#2d5c42';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Quality wave graph below (y: 196..345)
      const gx0 = 42, gx1 = 330, gy0 = 204, gy1 = 338;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f9faf5';
      drawRounded(gx0, gy0, gx1 - gx0, gy1 - gy0, 8);
      ctx.fill();
      ctx.strokeStyle = '#d8dfd0';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Grid lines
      [26, 20, 14].forEach(db => {
        const y = gy1 - ((db - 11) / 21) * (gy1 - gy0);
        ctx.strokeStyle = '#e7ece0';
        ctx.beginPath();
        ctx.moveTo(gx0, y);
        ctx.lineTo(gx1, y);
        ctx.stroke();
        ctx.fillStyle = '#73806e';
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.fillText(`${db} dB`, 8, y + 3.5);
      });

      // Plot Initial 3DGS quality wave vs FVD-Enhancer curve
      const waveY = (u, boosted) => {
        const v = valleyFactor(u);
        const psnr = boosted
          ? 29.6 - 7.8 * Math.pow(v, 1.35)
          : 28.4 - 14.8 * Math.pow(v, 1.25);
        return gy1 - ((psnr - 11) / 21) * (gy1 - gy0);
      };

      // Shaded gain region when Ours mode is active
      if (mode === 'ours') {
        ctx.fillStyle = 'rgba(63, 107, 82, 0.14)';
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          const x = gx0 + u * (gx1 - gx0);
          if (i === 0) ctx.moveTo(x, waveY(u, true));
          else ctx.lineTo(x, waveY(u, true));
        }
        for (let i = 60; i >= 0; i--) {
          const u = i / 60;
          ctx.lineTo(gx0 + u * (gx1 - gx0), waveY(u, false));
        }
        ctx.closePath();
        ctx.fill();
      }

      // Initial 3DGS curve
      ctx.strokeStyle = '#c86446';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const x = gx0 + u * (gx1 - gx0);
        const y = waveY(u, false);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Enhanced curve
      ctx.strokeStyle = mode === 'ours' ? '#2f6b4b' : '#7b8d9a';
      ctx.lineWidth = mode === 'ours' ? 2.6 : 2.0;
      ctx.setLineDash(mode === 'ours' ? [] : [5, 4]);
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const x = gx0 + u * (gx1 - gx0);
        const v = valleyFactor(u);
        const y = mode === 'ours'
          ? waveY(u, true)
          : gy1 - (((25.2 - 8.6 * Math.pow(v, 1.25)) - 11) / 21) * (gy1 - gy0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Vertical pose cursor
      const px = gx0 + pose * (gx1 - gx0);
      ctx.strokeStyle = '#25352b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px, gy0);
      ctx.lineTo(px, gy1);
      ctx.stroke();

      // Legend under chart
      ctx.font = '600 10.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#c86446';
      ctx.fillText('● Initial 3DGS', gx0, 360);
      ctx.fillStyle = mode === 'ours' ? '#2f6b4b' : '#5e707d';
      ctx.fillText(mode === 'ours' ? '● FVD-Enhancer (Ours)' : '╌ Uniform Baseline (dips at HQ peaks)', gx0 + 96, 360);

      // ---- RIGHT HALF: Within-View Patch Enhancement Simulator ----
      ctx.fillStyle = '#25352b';
      ctx.font = '700 13.5px Inter, system-ui, sans-serif';
      ctx.fillText(
        mode === 'ours'
          ? 'Differential Diffusion: Selective Repair + HQ Lock'
          : 'Uniform Diffusion: Blind Full-Frame Update',
        378, 34
      );
      ctx.fillStyle = '#5c6957';
      ctx.font = '500 11.5px Inter, system-ui, sans-serif';
      ctx.fillText(
        mode === 'ours'
          ? 'Error mask directs strong repair to artifacts; clean patches stay crisp'
          : 'Uniform update leaks distortion into clean high-quality patches',
        378, 52
      );

      const gridX = 378, gridY = 72, cellW = 58, cellH = 56, gap = 4;
      const sweepPhase = (time * 0.45) % 1.0;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const idx = r * COLS + c;
          const x = gridX + c * (cellW + gap);
          const y = gridY + r * (cellH + gap);
          // Effective patch degradation scales with camera valley factor
          const sev = clamp(baseSeverity[idx] * (0.38 + 0.72 * val), 0.05, 0.98);
          const isArtifact = sev > 0.42;

          // Base card
          let bg, stroke, badgeText, badgeCol;
          if (mode === 'uniform') {
            if (isArtifact) {
              bg = '#e4ece3';
              stroke = '#7da68b';
              badgeText = '+4.8 dB';
              badgeCol = '#2d5c42';
            } else {
              // Clean patch gets damaged by uniform diffusion!
              const hurt = ((idx * 7 + 3) % 10) < 4; // ~40% visually degraded
              bg = hurt ? '#f7e4de' : '#edf2ea';
              stroke = hurt ? '#cf694b' : '#b7c6b1';
              badgeText = hurt ? '-3.4 dB' : 'Clean';
              badgeCol = hurt ? '#b54426' : '#516350';
            }
          } else {
            if (isArtifact) {
              bg = '#dbece2';
              stroke = '#2f724e';
              badgeText = '+7.4 dB';
              badgeCol = '#1e5237';
            } else {
              bg = '#eef5ee';
              stroke = '#67a682';
              badgeText = 'Locked';
              badgeCol = '#2b6144';
            }
          }

          ctx.fillStyle = bg;
          drawRounded(x, y, cellW, cellH, 7);
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = isArtifact && mode === 'ours' ? 2 : 1.2;
          ctx.stroke();

          // Visual micro-texture inside each patch
          if (isArtifact) {
            // Show artifact splat blobs shrinking under repair
            const pulse = 0.5 + 0.5 * Math.sin(time * 2.5 + idx);
            if (mode === 'ours') {
              // Soft blue error mask tint + sharp repaired geometric strokes
              ctx.fillStyle = `rgba(33, 113, 181, ${0.14 + sev * 0.16})`;
              drawRounded(x + 3, y + 3, cellW - 6, cellH - 22, 4);
              ctx.fill();
              ctx.strokeStyle = 'rgba(35, 84, 58, 0.65)';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(x + 10, y + 24);
              ctx.lineTo(x + cellW - 10, y + 12);
              ctx.moveTo(x + 12, y + 30);
              ctx.lineTo(x + cellW - 14, y + 20);
              ctx.stroke();
            } else {
              ctx.fillStyle = `rgba(170, 128, 102, ${0.28 + 0.1 * pulse})`;
              ctx.beginPath();
              ctx.ellipse(x + cellW * 0.45, y + 20, 12, 7, 0.3, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            // Crisp clean grid lines — slightly smudged if uniform-hurt
            const hurt = mode === 'uniform' && ((idx * 7 + 3) % 10) < 4;
            ctx.strokeStyle = hurt ? 'rgba(200, 95, 65, 0.45)' : 'rgba(54, 92, 68, 0.45)';
            ctx.lineWidth = hurt ? 2.4 : 1.1;
            const jitter = hurt ? Math.sin(time * 3 + idx) * 2.2 : 0;
            ctx.beginPath();
            ctx.moveTo(x + 10, y + 14 + jitter);
            ctx.lineTo(x + cellW - 10, y + 14 - jitter);
            ctx.moveTo(x + 10, y + 24 - jitter);
            ctx.lineTo(x + cellW - 10, y + 24 + jitter);
            ctx.stroke();
          }

          ctx.fillStyle = badgeCol;
          ctx.font = '700 10px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(badgeText, x + cellW / 2, y + cellH - 7);
        }
      }

      // Subtle animated scan beam across patch grid
      const beamX = gridX + sweepPhase * (COLS * (cellW + gap));
      const grad = ctx.createLinearGradient(beamX - 24, 0, beamX + 24, 0);
      const beamCol = mode === 'ours' ? '63, 145, 98' : '208, 112, 78';
      grad.addColorStop(0, `rgba(${beamCol}, 0)`);
      grad.addColorStop(0.5, `rgba(${beamCol}, 0.22)`);
      grad.addColorStop(1, `rgba(${beamCol}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(gridX, gridY, COLS * (cellW + gap) - gap, ROWS * (cellH + gap) - gap);

      // Summary bar at bottom right
      ctx.textAlign = 'left';
      ctx.fillStyle = mode === 'ours' ? '#e1efe4' : '#f5e4de';
      drawRounded(378, 326, 362, 42, 9);
      ctx.fill();
      ctx.fillStyle = mode === 'ours' ? '#1f4d35' : '#8f3920';
      ctx.font = '700 11.2px Inter, system-ui, sans-serif';
      ctx.fillText(
        mode === 'ours'
          ? '✓ Strong repair on degraded zones; clean regions stay intact'
          : '⚠ Uniform update degrades 31–36% of clean HQ patches',
        390, 351
      );

      requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
  }

  // =========================================================================
  // MODULE 3B: HIGH-LEVEL 3-STAGE CONCEPTUAL PIPELINE CANVAS
  // =========================================================================
  function initPipelineCanvas() {
    const canvas = document.getElementById('pipeline-canvas');
    const cards = [...document.querySelectorAll('#pipeline-steps .stage-card')];
    const autoBtn = document.getElementById('pipe-auto-btn');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let activeStage = 0;
    let autoCycle = !reducedMotion.matches;
    let stageClock = 0;
    let totalTime = 0;
    let lastTs = performance.now();

    function selectStage(idx) {
      activeStage = idx;
      stageClock = 0;
      cards.forEach((c, i) => c.classList.toggle('active', i === idx));
    }

    cards.forEach((c, i) => {
      c.addEventListener('click', () => {
        selectStage(i);
        autoCycle = false;
        autoBtn.setAttribute('aria-pressed', 'false');
        autoBtn.textContent = 'Auto Cycle: Off';
      });
    });
    autoBtn.addEventListener('click', () => {
      autoCycle = !autoCycle;
      autoBtn.setAttribute('aria-pressed', String(autoCycle));
      autoBtn.textContent = `Auto Cycle: ${autoCycle ? 'On' : 'Off'}`;
    });

    // Deterministic synthetic Gaussians for Stage 3 reallocation visualization
    const gaussians = [];
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2;
      const isRedundant = i < 16;
      const tx = 890 + Math.cos(angle) * 56 + (Math.sin(i * 17) * 8);
      const ty = 152 + Math.sin(angle) * 44 + (Math.cos(i * 11) * 6);
      // Initially clustered heavily on left side, leaving right gap empty
      const sx = isRedundant
        ? 846 + Math.sin(i * 23) * 20
        : 850 + Math.cos(angle * 0.65) * 44;
      const sy = isRedundant
        ? 148 + Math.cos(i * 19) * 24
        : 152 + Math.sin(angle * 0.8) * 38;
      gaussians.push({
        sx, sy, tx, ty,
        isRedundant,
        rx: 7 + (i % 5) * 2.2,
        ry: 4 + (i % 3) * 1.4,
        rot: (i * 0.7) % Math.PI,
      });
    }

    function drawBox(x, y, w, h, title, subtitle, isActive) {
      ctx.save();
      ctx.fillStyle = isActive ? '#223128' : '#1c2620';
      ctx.strokeStyle = isActive ? '#6cc494' : '#314237';
      ctx.lineWidth = isActive ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isActive ? '#eef7ef' : '#a8b7aa';
      ctx.font = '700 13.5px Inter, system-ui, sans-serif';
      ctx.fillText(title, x + 16, y + 26);
      ctx.fillStyle = isActive ? '#9fd3b4' : '#748577';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillText(subtitle, x + 16, y + 43);
      ctx.restore();
    }

    function drawConnector(x1, x2, y, isFlowing) {
      ctx.save();
      ctx.strokeStyle = isFlowing ? '#6cc494' : '#394b3f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2 - 8, y);
      ctx.stroke();
      ctx.fillStyle = isFlowing ? '#6cc494' : '#394b3f';
      ctx.beginPath();
      ctx.moveTo(x2, y);
      ctx.lineTo(x2 - 9, y - 5);
      ctx.lineTo(x2 - 9, y + 5);
      ctx.closePath();
      ctx.fill();
      if (isFlowing) {
        const px = x1 + ((totalTime * 65) % (x2 - x1 - 8));
        ctx.fillStyle = '#d4f5df';
        ctx.beginPath();
        ctx.arc(px, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function render(now) {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      totalTime += dt;
      stageClock += dt;
      if (autoCycle && !document.hidden && stageClock > 4.2) {
        selectStage((activeStage + 1) % 3);
      }

      const dpr = Math.min(devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0) {
        const cw = Math.round(rect.width * dpr);
        const ch = Math.round((rect.width * 300 / 1080) * dpr);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
      }
      ctx.setTransform(canvas.width / 1080, 0, 0, canvas.width / 1080, 0, 0);

      // Background
      ctx.fillStyle = '#17201a';
      ctx.fillRect(0, 0, 1080, 300);

      // Subtle architectural dot grid
      ctx.fillStyle = 'rgba(140, 175, 148, 0.09)';
      for (let gx = 20; gx < 1080; gx += 28) {
        for (let gy = 20; gy < 300; gy += 28) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // Three stage panels
      drawBox(20, 20, 316, 260, '01 · Error Localization', 'Pinpoint floaters & blur along path', activeStage === 0);
      drawBox(382, 20, 316, 260, '02 · Differential Video Diffusion', 'Few-step selective restore · no distillation', activeStage === 1);
      drawBox(744, 20, 316, 260, '03 · 3DGS Reallocation', 'Cleaner 3D scene · same 1.00× budget', activeStage === 2);

      drawConnector(338, 380, 152, activeStage === 0 || activeStage === 1);
      drawConnector(700, 742, 152, activeStage === 1 || activeStage === 2);

      // ---- STAGE 1 VISUAL: Frame stack + scanning error heatmap ----
      const s1Prog = activeStage === 0 ? ease((stageClock % 3.6) / 2.2) : 0.78;
      // 3 stacked trajectory frames
      for (let f = 2; f >= 0; f--) {
        const fx = 52 + f * 18;
        const fy = 92 + f * 12;
        ctx.fillStyle = f === 0 ? '#2b3b32' : '#223027';
        ctx.strokeStyle = f === 0 ? '#577c66' : '#3a4e41';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(fx, fy, 176, 108, 8);
        ctx.fill();
        ctx.stroke();
      }
      // Inside front frame: clean arch on left, noisy floaters on right
      const f0x = 52, f0y = 92;
      ctx.strokeStyle = '#89b99c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(f0x + 16, f0y + 24, 52, 66, 20);
      ctx.stroke();
      // Degraded floater cluster on right half
      const pulse = 0.5 + 0.5 * Math.sin(totalTime * 3.5);
      for (let k = 0; k < 7; k++) {
        const bx = f0x + 114 + Math.cos(k * 1.9 + totalTime) * 20;
        const by = f0y + 56 + Math.sin(k * 2.3) * 22;
        ctx.fillStyle = `rgba(218, 128, 96, ${0.42 + 0.15 * pulse})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, 13, 7, k, 0, Math.PI * 2);
        ctx.fill();
      }
      // Predicted Blues error mask sweeping over degraded zone
      const scanX = f0x + 176 * s1Prog;
      if (scanX > f0x + 88) {
        const maskGrad = ctx.createRadialGradient(f0x + 124, f0y + 58, 6, f0x + 124, f0y + 58, 44);
        maskGrad.addColorStop(0, 'rgba(38, 132, 214, 0.72)');
        maskGrad.addColorStop(0.6, 'rgba(84, 165, 228, 0.35)');
        maskGrad.addColorStop(1, 'rgba(84, 165, 228, 0)');
        ctx.fillStyle = maskGrad;
        ctx.beginPath();
        ctx.roundRect(f0x + 2, f0y + 2, Math.min(172, scanX - f0x), 104, 6);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(122, 198, 255, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(scanX, f0y);
      ctx.lineTo(scanX, f0y + 108);
      ctx.stroke();

      ctx.fillStyle = '#97c7e8';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText('Error Mask: High (Repair) vs Low (Keep)', 44, 252);

      // ---- STAGE 2 VISUAL: Few-step bridge (Degraded -> Step 1 -> Step 2 -> Step 3) ----
      const s2Prog = activeStage === 1 ? (stageClock % 3.6) / 3.6 : 0.72;
      const stepLabels = ['Input', 'Step 1', 'Step 2', 'Clean'];
      for (let s = 0; s < 4; s++) {
        const sx = 404 + s * 71;
        const sy = 114;
        const done = s2Prog * 3.4 >= s;
        ctx.fillStyle = done ? '#284535' : '#202b24';
        ctx.strokeStyle = done ? '#6cc494' : '#3a4b40';
        ctx.lineWidth = done ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.roundRect(sx, sy, 58, 76, 9);
        ctx.fill();
        ctx.stroke();

        // Left half of mini card stays clean; right half clears up step by step!
        ctx.strokeStyle = '#8ad3a8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx + 10, sy + 20);
        ctx.lineTo(sx + 24, sy + 20);
        ctx.moveTo(sx + 10, sy + 32);
        ctx.lineTo(sx + 24, sy + 32);
        ctx.moveTo(sx + 10, sy + 44);
        ctx.lineTo(sx + 24, sy + 44);
        ctx.stroke();

        // Right half artifacts shrink from s=0 -> s=3
        const noiseAmt = 1 - s / 3;
        if (noiseAmt > 0.05) {
          ctx.fillStyle = `rgba(218, 126, 92, ${0.55 * noiseAmt})`;
          ctx.beginPath();
          ctx.arc(sx + 40, sy + 34, 12 * noiseAmt + 2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (s >= 2) {
          ctx.strokeStyle = `rgba(116, 210, 155, ${s === 3 ? 0.95 : 0.55})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(sx + 31, sy + 20, 18, 28, 4);
          ctx.stroke();
        }

        ctx.fillStyle = done ? '#dff4e5' : '#7f9284';
        ctx.font = '600 10.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(stepLabels[s], sx + 29, sy + 68);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9fd3b4';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText('Starts from degraded clip · few-step bridge', 404, 252);

      // ---- STAGE 3 VISUAL: Reallocating 3D Gaussians at 1.00x budget ----
      const s3T = activeStage === 2 ? ease(Math.sin((stageClock % 4.0) / 4.0 * Math.PI)) : 0.85;
      // Target coherent 3D silhouette contour
      ctx.strokeStyle = 'rgba(114, 206, 152, 0.25)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(890, 152, 62, 48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const g of gaussians) {
        const gx = lerp(g.sx, g.tx, s3T);
        const gy = lerp(g.sy, g.ty, s3T);
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(g.rot);
        ctx.fillStyle = g.isRedundant
          ? `rgba(${Math.round(lerp(218, 108, s3T))}, ${Math.round(lerp(154, 206, s3T))}, ${Math.round(lerp(96, 152, s3T))}, 0.72)`
          : 'rgba(116, 198, 162, 0.62)';
        ctx.beginPath();
        ctx.ellipse(0, 0, g.rx, g.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Budget badge
      ctx.fillStyle = '#284535';
      ctx.strokeStyle = '#6cc494';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(758, 232, 288, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e8f5eb';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Fixed 1.00× Gaussian Budget · Coherent 3D', 902, 251);
      ctx.textAlign = 'left';

      requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
  }

  // =========================================================================
  // MODULE 6: VERIFIED 12/23 EXCLUSIVE BENCHMARK DATA (DL3DV-140, RTX PRO 6000)
  // =========================================================================
  const BENCHMARK_METHODS = [
    { id: 'ours-flash', name: 'Ours-Flash', params: 5.03, fps: 6.69, psnr: 20.79, ssim: 0.6552, lpips: 0.3429, role: 'ours-flash', tag: '#1 Speed' },
    { id: 'ours-full', name: 'Ours-Full', params: 5.72, fps: 1.98, psnr: 21.02, ssim: 0.6663, lpips: 0.3395, role: 'ours-full', tag: '#1 Quality' },
    { id: 'difix', name: 'Difix3D+', params: 1.29, fps: 2.44, psnr: 17.73, ssim: 0.5817, lpips: 0.4003, role: 'base' },
    { id: 'enhancer', name: '3DGS-Enhancer (+STD)', params: 2.28, fps: 2.05, psnr: 17.94, ssim: 0.5680, lpips: 0.4151, role: 'base' },
    { id: 'geoquery', name: 'GeoQuery', params: 16.44, fps: 1.47, psnr: 17.76, ssim: 0.5554, lpips: 0.3814, role: 'base' },
    { id: 'artifactworld', name: 'ArtifactWorld', params: 19.53, fps: 1.01, psnr: 18.81, ssim: 0.5892, lpips: 0.4535, role: 'base' },
    { id: 'genfusion', name: 'GenFusion', params: 2.26, fps: 0.47, psnr: 16.93, ssim: 0.5432, lpips: 0.4637, role: 'base' },
    { id: 'gsfixer', name: 'GSFixer', params: 17.45, fps: 0.23, psnr: 18.58, ssim: 0.5952, lpips: 0.3951, role: 'base' },
  ];

  // =========================================================================
  // MODULE 6A: ANIMATED INTERACTIVE QUALITY-SPEED-SIZE BUBBLE CHART (SVG)
  // =========================================================================
  function initBubbleChart() {
    const svg = document.getElementById('bubble-svg');
    const tooltip = document.getElementById('chart-tooltip');
    const stage = document.getElementById('bubble-stage');
    const metricBtns = [...document.querySelectorAll('#chart-metric-group .seg-btn')];
    const scaleBtn = document.getElementById('chart-scale-btn');
    if (!svg) return;

    const W = 760, H = 440;
    const M = { left: 68, right: 34, top: 32, bottom: 56 };
    const PW = W - M.left - M.right;
    const PH = H - M.top - M.bottom;

    let currentMetric = 'psnr';
    let logScale = false;
    let revealed = false;

    const metricConfig = {
      psnr: { label: 'Enhancement PSNR (dB) ↑', min: 16.0, max: 22.0, ticks: [16, 17, 18, 19, 20, 21, 22], fmt: v => v.toFixed(0), invert: false },
      ssim: { label: 'Structural Similarity (SSIM) ↑', min: 0.52, max: 0.70, ticks: [0.54, 0.58, 0.62, 0.66, 0.70], fmt: v => v.toFixed(2), invert: false },
      lpips: { label: 'Perceptual Distance (LPIPS) ↓  (Higher = Better)', min: 0.30, max: 0.50, ticks: [0.32, 0.36, 0.40, 0.44, 0.48], fmt: v => v.toFixed(2), invert: true },
    };

    const xOf = fps => {
      if (logScale) {
        const lo = Math.log10(0.18), hi = Math.log10(8.5);
        return M.left + ((Math.log10(fps) - lo) / (hi - lo)) * PW;
      }
      return M.left + (fps / 7.4) * PW;
    };
    const yOf = (val, cfg) => {
      const t = (val - cfg.min) / (cfg.max - cfg.min);
      return cfg.invert ? M.top + t * PH : M.top + (1 - t) * PH;
    };
    const rOf = params => 10 + Math.sqrt(params) * 7.4;

    const svgNS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}, parent = null) => {
      const node = document.createElementNS(svgNS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      if (parent) parent.appendChild(node);
      return node;
    };

    const gridGroup = el('g', {}, svg);
    const calloutGroup = el('g', {}, svg);
    const bubblesGroup = el('g', {}, svg);

    // Pre-create animated bubble groups
    const nodes = BENCHMARK_METHODS.map(m => {
      const g = el('g', { class: 'bubble-node', style: 'cursor:pointer; transition: transform 620ms cubic-bezier(.22,1,.36,1), opacity 500ms ease;' }, bubblesGroup);
      const fill = m.role === 'ours-flash' ? '#2f7d58' : m.role === 'ours-full' ? '#c85a44' : '#7b97aa';
      const stroke = m.role === 'ours-flash' ? '#194a33' : m.role === 'ours-full' ? '#8c3120' : '#4a6475';
      const r = rOf(m.params);
      const circle = el('circle', {
        r: 0, fill, 'fill-opacity': m.role === 'base' ? '0.68' : '0.88',
        stroke, 'stroke-width': m.role === 'base' ? '1.6' : '2.6',
        style: 'transition: r 650ms cubic-bezier(.34,1.35,.64,1), fill-opacity .16s;'
      }, g);
      const paramTxt = el('text', {
        'text-anchor': 'middle', 'dominant-baseline': 'central',
        fill: '#ffffff', 'font-size': r > 28 ? '12' : '10.5', 'font-weight': '700',
        'pointer-events': 'none', opacity: r >= 22 ? '1' : '0'
      }, g);
      paramTxt.textContent = `${m.params.toFixed(2)}B`;

      const labelTxt = el('text', {
        'text-anchor': 'middle',
        fill: m.role === 'base' ? '#36443a' : (m.role === 'ours-flash' ? '#1b4f35' : '#963220'),
        'font-size': m.role === 'base' ? '11.5' : '13',
        'font-weight': m.role === 'base' ? '640' : '760',
        'pointer-events': 'none'
      }, g);
      const shortName = m.id === 'enhancer' ? '3DGS-Enhancer' : m.name;
      labelTxt.textContent = r >= 22 ? shortName : `${shortName} (${m.params.toFixed(2)}B)`;

      g.addEventListener('pointerenter', ev => {
        circle.setAttribute('fill-opacity', '0.98');
        showTooltip(m, ev);
      });
      g.addEventListener('pointermove', ev => positionTooltip(ev));
      g.addEventListener('pointerleave', () => {
        circle.setAttribute('fill-opacity', m.role === 'base' ? '0.68' : '0.88');
        tooltip.hidden = true;
      });
      return { m, g, circle, labelTxt, r };
    });

    function showTooltip(m, ev) {
      const spFlash = (6.69 / m.fps).toFixed(1);
      tooltip.innerHTML = `
        <strong>${m.name}</strong>
        <div>Throughput: <b>${m.fps.toFixed(2)} FPS</b> ${m.id !== 'ours-flash' ? `(${spFlash}&times; slower than Flash)` : '(Fastest)'}</div>
        <div>PSNR: <b>${m.psnr.toFixed(2)} dB</b> &middot; SSIM: <b>${m.ssim.toFixed(4)}</b></div>
        <div>LPIPS: <b>${m.lpips.toFixed(4)}</b> &middot; Params: <b>${m.params.toFixed(2)}B</b></div>
      `;
      tooltip.hidden = false;
      positionTooltip(ev);
    }

    function positionTooltip(ev) {
      const box = stage.getBoundingClientRect();
      let left = ev.clientX - box.left + 14;
      let top = ev.clientY - box.top - 12;
      if (left + 225 > box.width) left = ev.clientX - box.left - 225;
      if (top + 100 > box.height) top = box.height - 108;
      tooltip.style.left = `${Math.max(8, left)}px`;
      tooltip.style.top = `${Math.max(8, top)}px`;
    }

    function labelOffset(m, r) {
      // Hand-tuned non-overlapping label positions across PSNR, SSIM, LPIPS
      if (m.id === 'ours-flash') return { dx: 0, dy: -(r + 11), anchor: 'middle' };
      if (m.id === 'ours-full') return { dx: 0, dy: -(r + 11), anchor: 'middle' };
      if (m.id === 'artifactworld') return { dx: 12, dy: -(r + 9), anchor: 'start' };
      if (m.id === 'gsfixer') return { dx: -2, dy: -(r + 10), anchor: 'middle' };
      if (m.id === 'geoquery') return { dx: 12, dy: r + 15, anchor: 'middle' };
      if (m.id === 'enhancer') return { dx: r + 10, dy: -8, anchor: 'start' };
      if (m.id === 'difix') return { dx: r + 10, dy: 12, anchor: 'start' };
      if (m.id === 'genfusion') return { dx: 0, dy: r + 15, anchor: 'middle' };
      return { dx: 0, dy: -(r + 10), anchor: 'middle' };
    }

    function drawChart() {
      const cfg = metricConfig[currentMetric];
      gridGroup.innerHTML = '';
      calloutGroup.innerHTML = '';

      // Background subtle better-direction corner tint (top-right = better)
      const defs = el('defs', {}, gridGroup);
      const rg = el('radialGradient', { id: 'betterGlow', cx: '92%', cy: '10%', r: '55%' }, defs);
      el('stop', { offset: '0%', 'stop-color': '#52a376', 'stop-opacity': '0.16' }, rg);
      el('stop', { offset: '100%', 'stop-color': '#52a376', 'stop-opacity': '0' }, rg);
      el('rect', { x: M.left, y: M.top, width: PW, height: PH, rx: '8', fill: '#fbfcf7', stroke: '#dce2d3' }, gridGroup);
      el('rect', { x: M.left, y: M.top, width: PW, height: PH, rx: '8', fill: 'url(#betterGlow)' }, gridGroup);

      // "Better (Faster + Higher Quality)" watermark
      const better = el('text', { x: W - M.right - 10, y: M.top + 20, 'text-anchor': 'end', fill: '#356a4c', 'font-size': '11', 'font-weight': '700', opacity: '0.78' }, gridGroup);
      better.textContent = '↗ Higher Quality & Faster';

      // Y ticks
      cfg.ticks.forEach(t => {
        const y = yOf(t, cfg);
        el('line', { x1: M.left, y1: y, x2: W - M.right, y2: y, stroke: '#e8ede1', 'stroke-dasharray': '3,3' }, gridGroup);
        const lbl = el('text', { x: M.left - 10, y: y + 4, 'text-anchor': 'end', fill: '#5b6756', 'font-size': '11.5', 'font-weight': '600' }, gridGroup);
        lbl.textContent = cfg.fmt(t);
      });

      // X ticks
      const xTicks = logScale ? [0.25, 0.5, 1, 2, 4, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
      xTicks.forEach(t => {
        const x = xOf(t);
        el('line', { x1: x, y1: M.top, x2: x, y2: M.top + PH, stroke: '#e8ede1', 'stroke-dasharray': '3,3' }, gridGroup);
        const lbl = el('text', { x, y: M.top + PH + 18, 'text-anchor': 'middle', fill: '#5b6756', 'font-size': '11.5', 'font-weight': '600' }, gridGroup);
        lbl.textContent = t === 0 ? '0' : String(t);
      });

      // Axis titles
      const xTitle = el('text', { x: M.left + PW / 2, y: H - 14, 'text-anchor': 'middle', fill: '#253329', 'font-size': '12.5', 'font-weight': '700' }, gridGroup);
      xTitle.textContent = `End-to-End Inference Throughput (FPS) ↑${logScale ? '  [Log Scale]' : ''}`;
      const yTitle = el('text', { x: 18, y: M.top + PH / 2, 'text-anchor': 'middle', fill: '#253329', 'font-size': '12.5', 'font-weight': '700', transform: `rotate(-90 18 ${M.top + PH / 2})` }, gridGroup);
      yTitle.textContent = cfg.label;

      // Speedup callout arrow placed in the clean upper-middle corridor (zero bubble/label collision!)
      const aw = BENCHMARK_METHODS.find(m => m.id === 'artifactworld');
      const fl = BENCHMARK_METHODS.find(m => m.id === 'ours-flash');
      const xAw = xOf(aw.fps), xFl = xOf(fl.fps);
      const yAw = yOf(aw[currentMetric], cfg), yFl = yOf(fl[currentMetric], cfg);
      const xStart = Math.max(xAw + rOf(aw.params) + 12, xOf(2.45));
      const yArrow = yFl + rOf(fl.params) + 46;

      // Dashed vertical guide from Ours-Flash bottom edge down to arrow tip
      el('line', { x1: xFl, y1: yFl + rOf(fl.params) + 4, x2: xFl, y2: yArrow, stroke: '#2f7d58', 'stroke-width': '1.6', 'stroke-dasharray': '5,4' }, calloutGroup);
      // Subtle horizontal guide connecting from ArtifactWorld right edge -> arrow
      el('line', { x1: xAw + rOf(aw.params) + 4, y1: yAw, x2: xStart, y2: yArrow, stroke: '#2f7d58', 'stroke-width': '1.2', 'stroke-dasharray': '3,3', opacity: '0.55' }, calloutGroup);
      // Clean horizontal speedup arrow across empty right-side corridor
      el('line', { x1: xStart, y1: yArrow, x2: xFl - 9, y2: yArrow, stroke: '#2f7d58', 'stroke-width': '2' }, calloutGroup);
      el('polygon', { points: `${xFl},${yArrow} ${xFl - 9},${yArrow - 4.5} ${xFl - 9},${yArrow + 4.5}`, fill: '#2f7d58' }, calloutGroup);
      const spTxt = el('text', { x: (xStart + xFl) / 2, y: yArrow - 9, 'text-anchor': 'middle', fill: '#1f5e3e', 'font-size': '11.5', 'font-weight': '760' }, calloutGroup);
      spTxt.textContent = '~6.6× faster vs ArtifactWorld · ~29× vs GSFixer';

      // Position bubbles
      nodes.forEach(({ m, g, circle, labelTxt, r }) => {
        const cx = xOf(m.fps);
        const cy = yOf(m[currentMetric], cfg);
        g.style.transform = `translate(${cx}px, ${cy}px)`;
        circle.setAttribute('r', revealed ? String(r) : '0');
        const off = labelOffset(m, r);
        labelTxt.setAttribute('x', String(off.dx));
        labelTxt.setAttribute('y', String(off.dy));
        labelTxt.setAttribute('text-anchor', off.anchor || 'middle');
      });
    }

    metricBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        currentMetric = btn.dataset.metric;
        metricBtns.forEach(b => b.classList.toggle('active', b === btn));
        drawChart();
      });
    });
    scaleBtn.addEventListener('click', () => {
      logScale = !logScale;
      scaleBtn.setAttribute('aria-pressed', String(logScale));
      drawChart();
    });

    drawChart();
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting) && !revealed) {
        revealed = true;
        requestAnimationFrame(drawChart);
        io.disconnect();
      }
    }, { threshold: 0.25 });
    io.observe(stage);
  }

  // =========================================================================
  // MODULE 6B: LIVE 49-FRAME THROUGHPUT SPEED RACE SIMULATOR
  // =========================================================================
  function initSpeedRace() {
    const container = document.getElementById('race-tracks');
    const startBtn = document.getElementById('race-start-btn');
    const speedBtn = document.getElementById('race-speed-btn');
    const resetBtn = document.getElementById('race-reset-btn');
    const clockEl = document.getElementById('race-clock');
    if (!container) return;

    const CLIP_FRAMES = 49;
    const sorted = [...BENCHMARK_METHODS].sort((a, b) => b.fps - a.fps);
    let running = false;
    let fastMode = true; // 3x fast-forward default so visitors see full drama quickly
    let simElapsed = 0; // equivalent real-time GPU seconds
    let lastTs = 0;
    let raf = 0;
    let autoStarted = false;

    const rows = sorted.map(m => {
      const row = document.createElement('div');
      row.className = `race-row ${m.role === 'ours-flash' ? 'is-ours-flash' : m.role === 'ours-full' ? 'is-ours-full' : ''}`;
      const badge = m.role === 'ours-flash'
        ? '<span class="race-badge badge-fast">6.69 FPS &middot; Fastest</span>'
        : m.role === 'ours-full'
          ? '<span class="race-badge badge-hq">21.02 dB &middot; #1 PSNR</span>'
          : '';
      row.innerHTML = `
        <div class="race-row-head">
          <span class="race-name">${m.name} ${badge}</span>
          <span class="race-stats">0 / ${CLIP_FRAMES} frames &middot; ${m.fps.toFixed(2)} FPS</span>
        </div>
        <div class="race-bar-bg"><div class="race-bar-fill"></div></div>
      `;
      container.appendChild(row);
      return {
        m,
        row,
        stats: row.querySelector('.race-stats'),
        fill: row.querySelector('.race-bar-fill'),
        finishTime: CLIP_FRAMES / m.fps,
      };
    });

    function paint() {
      clockEl.textContent = `${simElapsed.toFixed(1)}s`;
      let allDone = true;
      for (const item of rows) {
        const done = simElapsed >= item.finishTime;
        const frames = Math.min(CLIP_FRAMES, Math.floor(simElapsed * item.m.fps));
        const pct = Math.min(100, (simElapsed / item.finishTime) * 100);
        item.fill.style.width = `${pct.toFixed(1)}%`;
        item.row.classList.toggle('finished', done);
        if (done) {
          item.stats.textContent = `Done in ${item.finishTime.toFixed(1)}s · ${item.m.psnr.toFixed(2)} dB`;
        } else {
          allDone = false;
          item.stats.textContent = `${frames} / ${CLIP_FRAMES} frames · ${item.m.fps.toFixed(2)} FPS`;
        }
      }
      if (allDone && running) {
        running = false;
        startBtn.textContent = '▶ Replay Race';
      }
    }

    function tick(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      simElapsed += dt * (fastMode ? 3.5 : 1.0);
      paint();
      if (running) raf = requestAnimationFrame(tick);
    }

    function startRace() {
      if (simElapsed >= rows[rows.length - 1].finishTime) simElapsed = 0;
      running = true;
      lastTs = performance.now();
      startBtn.textContent = 'Pause Race';
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    }

    function pauseRace() {
      running = false;
      cancelAnimationFrame(raf);
      startBtn.textContent = '▶ Resume Race';
    }

    startBtn.addEventListener('click', () => (running ? pauseRace() : startRace()));
    resetBtn.addEventListener('click', () => {
      running = false;
      cancelAnimationFrame(raf);
      simElapsed = 0;
      startBtn.textContent = '▶ Start Speed Race';
      paint();
    });
    speedBtn.addEventListener('click', () => {
      fastMode = !fastMode;
      speedBtn.setAttribute('aria-pressed', String(fastMode));
      speedBtn.textContent = fastMode ? '3× Fast-Forward' : '1× Real-Time';
    });

    paint();
    if (!reducedMotion.matches) {
      const io = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting) && !autoStarted) {
          autoStarted = true;
          startRace();
          io.disconnect();
        }
      }, { threshold: 0.35 });
      io.observe(container);
    }
  }

  initInsightCanvas();
  initPipelineCanvas();
  initBubbleChart();
  initSpeedRace();
})();
