// Quality chart and 49-frame simulation. Values follow the supplementary efficiency table.
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const BENCHMARK_METHODS = [
    { id: 'ours-flash', name: 'Ours-Flash', params: 5.03, fps: 6.6935, psnr: 20.79, ssim: 0.6552, lpips: 0.3429, role: 'ours-flash', tag: '#1 Speed' },
    { id: 'ours-full', name: 'Ours-Full', params: 5.72, fps: 1.9792, psnr: 21.02, ssim: 0.6663, lpips: 0.3395, role: 'ours-full', tag: '#1 Quality' },
    { id: 'difix', name: 'Difix3D', params: 1.29, fps: 2.4371, psnr: 17.73, ssim: 0.5817, lpips: 0.4003, role: 'base' },
    { id: 'enhancer', name: '3DGS-Enhancer', params: 2.28, fps: 2.05, psnr: 17.94, ssim: 0.5680, lpips: 0.4151, role: 'base' },
    { id: 'geoquery', name: 'GeoQuery', params: 16.44, fps: 1.47, psnr: 17.76, ssim: 0.5554, lpips: 0.3814, role: 'base' },
    { id: 'artifactworld', name: 'ArtifactWorld', params: 19.53, fps: 1.0111, psnr: 18.81, ssim: 0.5892, lpips: 0.4535, role: 'base' },
    { id: 'genfusion', name: 'GenFusion', params: 2.26, fps: 0.47, psnr: 16.93, ssim: 0.5432, lpips: 0.4637, role: 'base' },
    { id: 'gsfixer', name: 'GSFixer', params: 17.45, fps: 0.2308, psnr: 18.58, ssim: 0.5952, lpips: 0.3951, role: 'base' },
  ];

  // =========================================================================
  // MODULE 6A: ANIMATED INTERACTIVE QUALITY-SPEED-SIZE BUBBLE CHART (SVG)
  // =========================================================================
  function initBubbleChart() {
    const svg = document.getElementById('bubble-svg');
    const tooltip = document.getElementById('chart-tooltip');
    const stage = document.getElementById('bubble-stage');
    const metricBtns = [...document.querySelectorAll('#chart-metric-group .seg-btn')];
    if (!svg) return;

    const W = 760, H = 510;
    const M = { left: 66, right: 32, top: 26, bottom: 54 };
    const PW = W - M.left - M.right;
    const PH = H - M.top - M.bottom;

    let currentMetric = 'psnr';
    let revealed = false;

    const metricConfig = {
      psnr: { label: 'Enhancement PSNR (dB) ↑', min: 16.0, max: 22.0, ticks: [16, 17, 18, 19, 20, 21, 22], fmt: v => v.toFixed(0), invert: false },
      ssim: { label: 'Structural Similarity (SSIM) ↑', min: 0.52, max: 0.70, ticks: [0.54, 0.58, 0.62, 0.66, 0.70], fmt: v => v.toFixed(2), invert: false },
      lpips: { label: 'Perceptual distance (LPIPS) ↓', min: 0.30, max: 0.50, ticks: [0.32, 0.36, 0.40, 0.44, 0.48], fmt: v => v.toFixed(2), invert: true },
    };

    const xOf = fps => M.left + ((fps + 0.38) / 7.78) * PW;
    const yOf = (val, cfg) => {
      const t = (val - cfg.min) / (cfg.max - cfg.min);
      return cfg.invert ? M.top + t * PH : M.top + (1 - t) * PH;
    };
    const rOf = params => Math.sqrt(params) * 9.3;

    const svgNS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}, parent = null) => {
      const node = document.createElementNS(svgNS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      if (parent) parent.appendChild(node);
      return node;
    };

    const gridGroup = el('g', {}, svg);
    const bubblesGroup = el('g', {}, svg);

    const flash = BENCHMARK_METHODS.find(m => m.id === 'ours-flash');
    const artifactWorld = BENCHMARK_METHODS.find(m => m.id === 'artifactworld');
    const speedup = (flash.fps / artifactWorld.fps).toFixed(1);
    svg.setAttribute('aria-label', svg.getAttribute('aria-label') +
      '. Ours-Flash achieves ' + speedup + ' times the throughput of ArtifactWorld.');

    // Project both bubbles onto the FPS axis so the arrow represents speed alone.
    function drawSpeedup(cfg) {
      const x1 = xOf(artifactWorld.fps), x2 = xOf(flash.fps);
      const y1 = yOf(artifactWorld[currentMetric], cfg) - rOf(artifactWorld.params);
      const y2 = yOf(flash[currentMetric], cfg) + rOf(flash.params);
      const y = currentMetric === 'lpips' ? y2 + 14 : (y1 + y2) / 2;
      const mid = (x1 + x2) / 2;
      const green = '#276447';
      const group = el('g', { class: 'speedup', 'pointer-events': 'none', 'aria-hidden': 'true' }, gridGroup);
      el('path', {
        d: `M${x1} ${y1} V${y} M${x2} ${y2} V${y}`,
        fill: 'none', stroke: green, 'stroke-width': 1.6, 'stroke-dasharray': '4 4', opacity: .7
      }, group);
      el('line', { x1, x2: x2 - 4, y1: y, y2: y, stroke: green, 'stroke-width': 2.5 }, group);
      el('circle', { cx: x1, cy: y, r: 3.6, fill: green }, group);
      el('path', { d: `M${x2} ${y} l-13 -6.5 v13 Z`, fill: green }, group);
      el('rect', { x: mid - 81, y: y - 17, width: 162, height: 34, rx: 17, fill: '#e3f2e7', stroke: '#79ac89' }, group);
      const text = el('text', {
        x: mid, y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
        fill: '#194a33', 'font-size': 20, 'font-weight': 740
      }, group);
      text.textContent = speedup + '× speedup';
      if (!reducedMotion.matches) {
        group.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 430, duration: 180, fill: 'backwards' });
      }
    }

    // Pre-create animated bubble groups
    stage.addEventListener('pointerdown', event => {
      if (!event.target.closest('.bubble-node')) tooltip.hidden = true;
    });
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
        fill: '#ffffff', 'font-size': r > 28 ? '13' : '10.5', 'font-weight': '700',
        'pointer-events': 'none', opacity: r >= 20 ? '1' : '0'
      }, g);
      paramTxt.textContent = `${m.params.toFixed(2)}B`;

      const labelTxt = el('text', {
        'text-anchor': 'middle',
        fill: m.role === 'base' ? '#36443a' : (m.role === 'ours-flash' ? '#1b4f35' : '#963220'),
        'font-size': m.role === 'base' ? '13' : '15',
        'font-weight': m.role === 'base' ? '640' : '760',
        'pointer-events': 'none'
      }, g);
      const shortName = m.id === 'enhancer' ? '3DGS-Enhancer' : m.name;
      labelTxt.textContent = shortName;

      g.setAttribute('tabindex', '0');
      g.setAttribute('aria-label', m.name + ', ' + m.fps.toFixed(2) + ' FPS, ' + m.psnr.toFixed(2) + ' dB');
      g.addEventListener('focus', () => {
        const box = circle.getBoundingClientRect();
        showTooltip(m, {clientX: box.right, clientY: box.top});
      });
      g.addEventListener('blur', () => { tooltip.hidden = true; });
      g.addEventListener('keydown', ev => { if (ev.key === 'Escape') tooltip.hidden = true; });
      g.addEventListener('click', ev => showTooltip(m, ev));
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
      const spFlash = (flash.fps / m.fps).toFixed(1);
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
      if (left + tooltip.offsetWidth > box.width) left = ev.clientX - box.left - tooltip.offsetWidth - 10;
      if (top + 100 > box.height) top = box.height - 108;
      tooltip.style.left = `${Math.max(8, left)}px`;
      tooltip.style.top = `${Math.max(8, top)}px`;
    }

    function labelOffset(m, r) {
      // Label offsets depend on the selected metric.
      if (m.id === 'ours-flash') return { dx: 0, dy: -(r + 11), anchor: 'middle' };
      if (m.id === 'ours-full') return { dx: 0, dy: -(r + 11), anchor: 'middle' };
      if (m.id === 'artifactworld' && currentMetric === 'lpips') return { dx: 10, dy: r + 14, anchor: 'start' };
      if (m.id === 'artifactworld') return { dx: 12, dy: -(r + 9), anchor: 'start' };
      if (m.id === 'gsfixer') return { dx: -2, dy: -(r + 10), anchor: 'middle' };
      if (m.id === 'geoquery' && currentMetric === 'lpips') return { dx: r + 8, dy: -5, anchor: 'start' };
      if (m.id === 'geoquery') return { dx: 12, dy: r + 15, anchor: 'middle' };
      if (m.id === 'enhancer') return { dx: r + 10, dy: currentMetric === 'psnr' ? -15 : 12, anchor: 'start' };
      if (m.id === 'difix') return { dx: r + 10, dy: currentMetric === 'psnr' ? 12 : -5, anchor: 'start' };
      if (m.id === 'genfusion') return { dx: 0, dy: r + 15, anchor: 'middle' };
      return { dx: 0, dy: -(r + 10), anchor: 'middle' };
    }

    function drawChart() {
      const cfg = metricConfig[currentMetric];
      gridGroup.innerHTML = '';

      // Background subtle better-direction corner tint (top-right = better)
      const defs = el('defs', {}, gridGroup);
      const rg = el('radialGradient', { id: 'betterGlow', cx: '92%', cy: '10%', r: '55%' }, defs);
      el('stop', { offset: '0%', 'stop-color': '#52a376', 'stop-opacity': '0.16' }, rg);
      el('stop', { offset: '100%', 'stop-color': '#52a376', 'stop-opacity': '0' }, rg);
      el('rect', { x: M.left, y: M.top, width: PW, height: PH, rx: '8', fill: '#fbfcf7', stroke: '#dce2d3' }, gridGroup);
      el('rect', { x: M.left, y: M.top, width: PW, height: PH, rx: '8', fill: 'url(#betterGlow)' }, gridGroup);

      // Y ticks
      cfg.ticks.forEach(t => {
        const y = yOf(t, cfg);
        el('line', { x1: M.left, y1: y, x2: W - M.right, y2: y, stroke: '#e8ede1', 'stroke-dasharray': '3,3' }, gridGroup);
        const lbl = el('text', { x: M.left - 10, y: y + 4, 'text-anchor': 'end', fill: '#5b6756', 'font-size': '11.5', 'font-weight': '600' }, gridGroup);
        lbl.textContent = cfg.fmt(t);
      });

      // X ticks
      const xTicks = [0, 1, 2, 3, 4, 5, 6, 7];
      xTicks.forEach(t => {
        const x = xOf(t);
        el('line', { x1: x, y1: M.top, x2: x, y2: M.top + PH, stroke: '#e8ede1', 'stroke-dasharray': '3,3' }, gridGroup);
        const lbl = el('text', { x, y: M.top + PH + 18, 'text-anchor': 'middle', fill: '#5b6756', 'font-size': '11.5', 'font-weight': '600' }, gridGroup);
        lbl.textContent = t === 0 ? '0' : String(t);
      });

      // Axis titles
      const xTitle = el('text', { x: M.left + PW / 2, y: H - 14, 'text-anchor': 'middle', fill: '#253329', 'font-size': '12.5', 'font-weight': '700' }, gridGroup);
      xTitle.textContent = 'End-to-End Inference Throughput (FPS) ↑';
      const yTitle = el('text', { x: 18, y: M.top + PH / 2, 'text-anchor': 'middle', fill: '#253329', 'font-size': '12.5', 'font-weight': '700', transform: `rotate(-90 18 ${M.top + PH / 2})` }, gridGroup);
      yTitle.textContent = cfg.label;

      if (revealed) drawSpeedup(cfg);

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
      btn.setAttribute('aria-pressed', btn.dataset.metric === currentMetric);
      btn.addEventListener('click', () => {
        currentMetric = btn.dataset.metric;
        metricBtns.forEach(b => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-pressed', b === btn);
        });
        drawChart();
      });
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
    const clockEl = document.getElementById('race-clock');
    if (!container || !clockEl) return;

    const CLIP_FRAMES = 49;
    const PLAYBACK_RATE = 3;
    const HOLD_SECONDS = 1.5;
    const sorted = [...BENCHMARK_METHODS].sort((a, b) => b.fps - a.fps);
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

    const finish = rows.at(-1).finishTime;
    const cycle = finish / PLAYBACK_RATE + HOLD_SECONDS;
    let elapsed = 0;
    let lastTime = null;
    let visible = false;
    let raf = 0;

    function paint(seconds) {
      const time = seconds.toFixed(1) + 's';
      if (clockEl.textContent !== time) clockEl.textContent = time;
      for (const item of rows) {
        const done = seconds >= item.finishTime;
        const frames = done ? CLIP_FRAMES : Math.floor(seconds * item.m.fps);
        if (done && item.frames === CLIP_FRAMES) continue;
        item.fill.style.width = done ? '100%' : (seconds / item.finishTime * 100).toFixed(2) + '%';
        if (frames === item.frames) continue;
        item.frames = frames;
        item.row.classList.toggle('finished', done);
        item.stats.textContent = done
          ? `Done in ${item.finishTime.toFixed(1)}s · ${item.m.psnr.toFixed(2)} dB`
          : `${frames} / ${CLIP_FRAMES} frames · ${item.m.fps.toFixed(2)} FPS`;
      }
    }

    function tick(now) {
      if (lastTime !== null) elapsed = (elapsed + (now - lastTime) / 1000) % cycle;
      lastTime = now;
      paint(Math.min(finish, elapsed * PLAYBACK_RATE));
      raf = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(raf);
      lastTime = null;
      if (reducedMotion.matches) {
        paint(finish);
      } else if (visible && !document.hidden) {
        raf = requestAnimationFrame(tick);
      }
    }

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(container);
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', sync);
  }

  initBubbleChart();
  initSpeedRace();
})();
