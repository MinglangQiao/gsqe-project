// Keep the paper title as native text. Only three small stroke segments change.
(() => {
  const title = document.querySelector('.reconstruction-title');
  const term = title?.querySelector('.gaussian-word');
  const baseline = term?.querySelector('.title-baseline');
  const canvas = title?.querySelector('.reconstruction-canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx || !baseline || !CSS.supports('mask-composite', 'intersect')) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 1600;
  const palette = ['147,129,58', '76,122,73', '57,118,98', '55,135,149', '56,110,105'];
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(from, to, time) {
    const t = Math.min(1, Math.max(0, (time - from) / (to - from)));
    return t * t * (3 - 2 * t);
  }
  function random(seed) {
    const n = Math.sin(seed * 127.31 + 689.77) * 48271.27;
    return n - Math.floor(n);
  }

  function sprite(rgb) {
    const image = document.createElement('canvas');
    image.width = image.height = 96;
    const brush = image.getContext('2d');
    const gradient = brush.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (let k = 0; k <= 16; k++) {
      const opacity = k === 16 ? 0 : Math.exp(-4.15 * (k / 16) ** 2);
      gradient.addColorStop(k / 16, `rgba(${rgb},${opacity})`);
    }
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 96, 96);
    return image;
  }

  // Five near the stroke and five farther away, all converging along its tangent.
  function patch(key, dx, dy, rx, ry, tilt, direction, index) {
    const cos = Math.cos(tilt), sin = Math.sin(tilt);
    const pieces = Array.from({length: 10}, (_, j) => {
      const seed = index * 113 + j * 7, a = (j % 5 - 2) / 2;
      const phase = random(seed + 3), color = index + Math.floor(random(seed + 5) * 2);
      if (j >= 5) {
        const radius = .30 + .15 * random(seed + 4);
        const angle = direction + a * 1.36 + (random(seed + 1) - .5) * .45;
        const length = .125 + .082 * random(seed + 4);
        return {
          sx: Math.cos(angle) * radius * (index === 0 ? .97 : 1.36),
          sy: Math.sin(angle) * radius * (index === 2 ? .59 : .79),
          ax: a * rx * .8 * cos, ay: a * ry * .8 * sin,
          rotation: 3 * (random(seed + 2) - .5), length,
          thickness: length * (.39 + .33 * random(seed + 6)), phase, color
        };
      }
      const offset = .119 + .196 * random(seed + 1);
      const angle = tilt + Math.PI * .5 + (random(seed) - .5) * 1.25 + (j === 1 || j === 4 ? Math.PI : 0);
      const along = a * Math.max(rx, ry) * .83;
      return {
        sx: a * rx * cos + offset * Math.cos(angle),
        sy: a * ry * sin + offset * Math.sin(angle),
        ax: along * cos, ay: along * sin,
        rotation: (random(seed + 2) - .5) * 1.95, length: .138 + .148 * random(seed + 4),
        thickness: .069 + .041 * random(seed + 6), phase, color
      };
    });
    return {key, dx, dy, rx, ry, tilt, pieces, begin: 255 + index * 155};
  }

  const patches = [
    patch('G', .201, -.14, .166, .137, .78, 2.08, 0),
    patch('p', .236, .005, .11, .16, 1.56, 1.6, 1),
    patch('tt', .462, -.433, .215, .085, 0, -1.88, 2)
  ];
  let sprites, size, frame = 0, start = -Infinity;

  // Measure the rendered glyphs so the same coordinates work at every breakpoint.
  function layout() {
    const box = term.getBoundingClientRect(), parent = title.getBoundingClientRect();
    const text = term.firstChild, range = new Range();
    size = parseFloat(getComputedStyle(term).fontSize);
    const base = baseline.getBoundingClientRect().top - box.top;
    for (const point of patches) {
      const i = text.data.indexOf(point.key);
      if (i < 0) return false;
      range.setStart(text, i);
      range.setEnd(text, i + point.key.length);
      const glyph = range.getBoundingClientRect();
      point.x = (glyph.left - box.left + glyph.width * point.dx) / size;
      point.y = base / size + point.dy;
    }
    const pad = size * .55, dpr = Math.min(devicePixelRatio || 1, 3);
    const width = box.width + 2 * pad, height = box.height + 2 * pad;
    Object.assign(canvas.style, {
      left: box.left - parent.left - pad + 'px', top: box.top - parent.top - pad + 'px',
      width: width + 'px', height: height + 'px'
    });
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
    ctx.setTransform(size * dpr, 0, 0, size * dpr, pad * dpr, pad * dpr);
    return true;
  }

  function drawPatch({x, y, rx, ry, pieces, begin, tilt}, t) {
    const gap = 1 - smooth(begin + 345, begin + 845, t);
    const fade = 1 - smooth(begin + 590, begin + 885, t);
    for (const p of pieces) {
      const s = smooth(begin + 170 * p.phase, begin + 700 + 110 * p.phase, t);
      const m = (1 - s) * (1 + .025 * Math.sin(t / 164 + p.rotation));
      const arc = Math.sin(s * Math.PI);
      const w = mix(p.length, .117, s), h = mix(p.thickness, .074, s);
      ctx.save();
      ctx.translate(x + mix(p.ax, p.sx, m) + p.sy * .16 * arc, y + mix(p.ay, p.sy, m) - p.sx * .26 * arc);
      ctx.rotate(mix(p.rotation, tilt, s));
      ctx.globalAlpha = (.62 + .22 * p.phase) * .925 * fade;
      ctx.drawImage(sprites[p.color], -w, -h, 2 * w, 2 * h);
      if (s < 1) {
        ctx.beginPath();
        ctx.ellipse(0, 0, w * .71, h * .71, 0, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(.014, .68 / size);
        ctx.strokeStyle = `rgba(${palette[p.color]},${(1 - s) * .73})`;
        ctx.stroke();
      }
      ctx.restore();
    }
    return `radial-gradient(ellipse ${rx * size}px ${ry * size}px at ${x * size}px ${y * size}px, rgba(0,0,0,${1 - gap * .78}) 36%, black 100%)`;
  }

  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
    term.style.removeProperty('mask-image');
    term.style.removeProperty('mask-composite');
  }
  function draw(now) {
    const t = now - start;
    if (t >= duration) return finish();
    ctx.clearRect(-1, -1, canvas.width, canvas.height);
    term.style.maskImage = patches.map(point => drawPatch(point, t)).join(',');
    frame = requestAnimationFrame(draw);
  }
  function play() {
    if (frame || motion.matches || document.hidden || !layout()) return;
    sprites ??= palette.map(sprite);
    canvas.hidden = false;
    term.style.maskComposite = 'intersect';
    start = performance.now();
    draw(start);
  }
  term.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && performance.now() - start > 3200) play();
  });
  term.addEventListener('click', play);
  motion.addEventListener('change', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  window.addEventListener('resize', () => { if (frame && !layout()) finish(); });
  document.fonts.ready.then(play);
})();
