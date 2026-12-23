// Procedural 3D Gaussian Splatting title reconstruction animation.
// Upgraded from v1 to support the full paper title:
// "FVD-Enhancer: Quality Enhancement for 3D Gaussian Splatting via Few-Step Video Differential Diffusion Model"
(() => {
  const heading = document.querySelector('.reconstruction-title');
  const canvas = heading?.querySelector('canvas');
  const context = canvas?.getContext('2d');
  if (!context) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const palette = [[34, 54, 47], [48, 76, 64], [70, 114, 92], [138, 138, 82], [62, 128, 122], [72, 140, 150]];
  const sprites = palette.map(color => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 48;
    const brush = sprite.getContext('2d');
    const gradient = brush.createRadialGradient(24, 24, 0, 24, 24, 24);
    for (let i = 0; i <= 12; i++) {
      const r = i / 12;
      gradient.addColorStop(r, `rgba(${color},${i === 12 ? 0 : Math.exp(-5.5 * r * r)})`);
    }
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 48, 48);
    return sprite;
  });

  // Matte anisotropic Gaussian splats in sage, mineral teal, olive, and warm gold.
  const splatPalette = [[102, 148, 122], [74, 142, 152], [150, 173, 122], [190, 156, 98]];
  const volumeSprites = splatPalette.map(color => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const brush = sprite.getContext('2d');
    const tint = color.map(channel => Math.round(channel * 0.83 + 247 * 0.17));
    const surface = brush.createRadialGradient(27, 27, 0, 32, 32, 31);
    surface.addColorStop(0, `rgba(${tint},.86)`);
    surface.addColorStop(0.24, `rgba(${color},.82)`);
    surface.addColorStop(0.5, `rgba(${color},.58)`);
    surface.addColorStop(0.74, `rgba(${color},.20)`);
    surface.addColorStop(1, `rgba(${color},0)`);
    brush.fillStyle = surface;
    brush.fillRect(0, 0, 64, 64);
    return sprite;
  });

  let particles = [];
  let floaters = [];
  let healthyText = null;
  let width = 0;
  let height = 0;
  let frame = 0;
  let started = null;
  let lastFrame = 0;
  let progress = 0;
  let initialized = false;
  let hiddenAt = 0;
  let hoverRegions = [];
  let hovering = false;
  let loopTimer = 0;
  const duration = 2500;
  const pointer = { x: 0, y: 0 };

  const random = seed => {
    const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const smooth = (from, to, value) => {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };

  // Spatially coherent confidence field: clean regions stay crisp while damaged patches repair.
  const damageAt = (x, y) => {
    const cellX = x / (width < 600 ? 35 : 57);
    const cellY = y / (width < 600 ? 23 : 31);
    const ix = Math.floor(cellX);
    const iy = Math.floor(cellY);
    const tx = smooth(0, 1, cellX - ix);
    const ty = smooth(0, 1, cellY - iy);
    const mix = (a, b, t) => a + (b - a) * t;
    const a = mix(random(ix + iy * 79 + 27), random(ix + 1 + iy * 79 + 27), tx);
    const b = mix(random(ix + (iy + 1) * 79 + 27), random(ix + 1 + (iy + 1) * 79 + 27), tx);
    return smooth(0.42, 0.64, mix(a, b, ty));
  };

  function splat(x, y, radius, ratio, angle, color, opacity, volume = false) {
    if (opacity < 0.012) return;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.globalAlpha = opacity;
    context.drawImage(
      (volume ? volumeSprites : sprites)[color],
      -radius,
      -radius * ratio,
      radius * 2,
      radius * 2 * ratio
    );
    context.restore();
  }

  function draw(now) {
    frame = 0;
    if (document.hidden) return;
    if (started === null) started = now;
    if (now - lastFrame < 28 && progress < 1 && !motion.matches) {
      requestDraw();
      return;
    }
    lastFrame = now;
    progress = motion.matches ? 1 : Math.min(1, (now - started) / duration);
    const repair = smooth(0.08, 0.96, progress);
    const damage = 1 - repair;
    const precision = smooth(0.58, 1, repair);
    const textOpacity = smooth(0.72, 1, repair) * 0.92;
    const opacity = 1 - precision * 0.58;
    heading.style.setProperty('--type-opacity', motion.matches ? 1 : textOpacity);
    heading.dataset.reconstruction =
      progress >= 1 ? 'restored' : repair < 0.08 ? 'partial' : repair < 0.72 ? 'repairing' : 'refining';

    context.clearRect(0, 0, width, height);
    if (healthyText) {
      context.globalAlpha = Math.max(0, 0.92 - textOpacity);
      context.drawImage(healthyText, 0, 0, width, height);
      context.globalAlpha = 1;
    }

    for (const p of particles) {
      const presence = p.birth === 0 ? 1 : smooth(p.birth, Math.min(1, p.birth + 0.18), repair);
      if (presence < 0.01) continue;
      const localDamage = damage * p.damage;
      const displacement = damage * damage * p.damage;
      const depthShift = p.depth * (motion.matches ? 0 : 0.4 + localDamage);
      const x = p.x + (p.fragmentX + p.jitterX) * displacement + pointer.x * depthShift;
      const y = p.y + (p.fragmentY + p.jitterY) * displacement + pointer.y * depthShift * 0.6;
      const radius = p.radius * (1 + localDamage * 0.72);
      const angle = p.angle * localDamage + p.tangent * (1 - localDamage);
      const texture = 1 - damage * 0.85 * (1 - p.damage);
      splat(
        x, y, radius, 0.72 - localDamage * 0.08, angle, p.color,
        presence * opacity * texture * (0.69 + p.depth * 0.24) * (1 - localDamage * 0.83)
      );
      if (p.coarse && localDamage > 0.015) {
        splat(
          x, y,
          p.radius * (1 + localDamage * (2.85 + p.depth * 1.2)),
          0.38 + p.depth * 0.18,
          angle,
          p.splatColor,
          Math.pow(localDamage, 0.85) * (0.74 + p.depth * 0.15),
          true
        );
      }
    }

    for (const p of floaters) {
      splat(
        p.x + p.dx * damage,
        p.y + p.dy * damage,
        p.radius * (1 + damage),
        0.34 + p.depth * 0.18,
        p.angle,
        p.splatColor,
        damage * damage * 0.42,
        true
      );
    }

    if (progress < 1) requestDraw();
    else queueReplay();
  }

  function requestDraw() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function restart() {
    if (!initialized || motion.matches || progress < 1) return;
    started = null;
    lastFrame = 0;
    progress = 0;
    pointer.x = pointer.y = 0;
    heading.style.setProperty('--type-opacity', 0);
    requestDraw();
  }

  function clearReplay() {
    clearTimeout(loopTimer);
    loopTimer = 0;
  }

  function queueReplay() {
    if (!hovering || motion.matches || document.hidden || loopTimer) return;
    loopTimer = setTimeout(() => {
      loopTimer = 0;
      if (hovering && !document.hidden) restart();
    }, 450);
  }

  function rebuild() {
    const bounds = canvas.getBoundingClientRect();
    const headingBounds = heading.getBoundingClientRect();
    hoverRegions = [];
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mask = document.createElement('canvas');
    mask.width = Math.ceil(width);
    mask.height = Math.ceil(height);
    const brush = mask.getContext('2d', { willReadFrequently: true });
    brush.textBaseline = 'alphabetic';

    for (const label of heading.querySelectorAll('[data-splat-text]')) {
      const style = getComputedStyle(label);
      brush.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      brush.letterSpacing = style.letterSpacing;
      const box = label.getBoundingClientRect();
      const gradient = brush.createLinearGradient(box.left - bounds.left, 0, box.right - bounds.left, 0);
      if (label.classList.contains('gaussian-word')) {
        gradient.addColorStop(0, '#8e8954');
        gradient.addColorStop(0.5, '#51856c');
        gradient.addColorStop(1, '#478f96');
      } else if (label.classList.contains('title-brand')) {
        gradient.addColorStop(0, '#223b32');
        gradient.addColorStop(0.55, '#3b6a52');
        gradient.addColorStop(1, '#3d7d85');
      } else {
        gradient.addColorStop(0, '#263b37');
        gradient.addColorStop(1, label.classList.contains('title-phrase') ? '#52786a' : '#344b41');
      }
      brush.fillStyle = gradient;
      const text = label.firstChild;
      if (!text || text.nodeType !== Node.TEXT_NODE) continue;
      const range = document.createRange();
      const lines = [];
      for (let i = 0; i < text.length; i++) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const rect = range.getBoundingClientRect();
        let line = lines.at(-1);
        if (!line || Math.abs(line.top - rect.top) > 2) {
          line = { text: '', left: rect.left, right: rect.right, top: rect.top, height: rect.height };
          lines.push(line);
        }
        line.text += text.textContent[i];
        line.right = rect.right;
      }
      for (const line of lines) {
        hoverRegions.push({
          left: line.left - headingBounds.left,
          right: line.right - headingBounds.left,
          top: line.top - headingBounds.top,
          bottom: line.top + line.height - headingBounds.top
        });
        const metrics = brush.measureText(line.text);
        const ascent = metrics.fontBoundingBoxAscent ?? parseFloat(style.fontSize) * 0.9;
        const descent = metrics.fontBoundingBoxDescent ?? parseFloat(style.fontSize) * 0.24;
        const baseline = line.top - bounds.top + (line.height - ascent - descent) / 2 + ascent;
        brush.fillText(line.text, line.left - bounds.left, baseline);
      }
    }

    const maskData = brush.getImageData(0, 0, mask.width, mask.height);
    const pixels = maskData.data;
    healthyText = document.createElement('canvas');
    healthyText.width = mask.width;
    healthyText.height = mask.height;
    const healthyBrush = healthyText.getContext('2d');
    const healthyData = healthyBrush.createImageData(mask.width, mask.height);
    healthyData.data.set(pixels);
    for (let y = 0; y < mask.height; y++) {
      for (let x = 0; x < mask.width; x++) {
        const alpha = (y * mask.width + x) * 4 + 3;
        if (pixels[alpha]) healthyData.data[alpha] *= 1 - damageAt(x, y);
      }
    }
    healthyBrush.putImageData(healthyData, 0, 0);

    const spacing = width < 600 ? 1.55 : 2.1;
    particles = [];
    floaters = [];
    let seed = 0;
    for (let y = 0; y < mask.height; y += spacing) {
      for (let x = 0; x < mask.width; x += spacing) {
        const pixel = (Math.floor(y) * mask.width + Math.floor(x)) * 4;
        if (pixels[pixel + 3] < 85) continue;
        const i = seed++;
        const tile = Math.floor(x / 19) + Math.floor(y / 13) * 79;
        const localDamage = damageAt(x, y);
        const initiallyVisible = localDamage < 0.12 || random(i + 8) < 0.78 - localDamage * 0.23;
        let color = 0;
        let distance = Infinity;
        palette.forEach((rgb, index) => {
          const d = rgb.reduce((sum, channel, c) => sum + (channel - pixels[pixel + c]) ** 2, 0);
          if (d < distance) { color = index; distance = d; }
        });
        const p = {
          x, y, color, damage: localDamage, coarse: random(i + 103) < 0.12,
          splatColor: random(tile + 117) < 0.15 ? 3 : Math.floor(random(tile + 119) * 3),
          birth: initiallyVisible ? 0 : 0.04 + random(tile + 19) * 0.36 + random(i + 14) * 0.24 + localDamage * 0.12,
          radius: spacing * (1.1 + random(i + 2) * 0.3),
          depth: random(i + 5),
          angle: (random(tile + 3) - 0.5) * Math.PI,
          tangent: random(i + 4) * 0.5,
          fragmentX: (random(tile + 7) - 0.5) * 10,
          fragmentY: (random(tile + 11) - 0.5) * 7,
          jitterX: (random(i + 17) - 0.5) * 4,
          jitterY: (random(i + 23) - 0.5) * 4
        };
        particles.push(p);
        if (localDamage > 0.6 && random(i + 80) < 0.012) {
          floaters.push({
            ...p,
            dx: (random(i + 90) - 0.5) * 45,
            dy: (random(i + 91) - 0.5) * 30,
            radius: 2.5 + random(i + 92) * 2
          });
        }
      }
    }
    particles.sort((a, b) => a.depth - b.depth);
    if (!initialized) {
      initialized = true;
      started = null;
      progress = motion.matches ? 1 : 0;
      heading.style.setProperty('--type-opacity', motion.matches ? 1 : 0);
      heading.classList.add('splats-ready');
    }
    requestDraw();
  }

  function trackPointer(event) {
    if (motion.matches || event.pointerType === 'touch') return;
    const box = heading.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const overText = hoverRegions.some(
      region => x >= region.left && x <= region.right && y >= region.top && y <= region.bottom
    );
    if (overText !== hovering) {
      hovering = overText;
      if (hovering) restart();
      else clearReplay();
    }
    pointer.x = (x / box.width) * 2 - 1;
    pointer.y = (y / box.height) * 2 - 1;
    requestDraw();
  }

  heading.addEventListener('pointerenter', trackPointer);
  heading.addEventListener('pointermove', trackPointer);
  heading.addEventListener('pointerleave', () => {
    hovering = false;
    clearReplay();
    pointer.x = pointer.y = 0;
    requestDraw();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) {
      hovering = false;
      clearReplay();
      progress = 1;
      started = performance.now() - duration;
    }
    requestDraw();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = performance.now();
      clearReplay();
    } else {
      if (started !== null && hiddenAt) started += performance.now() - hiddenAt;
      hiddenAt = 0;
      requestDraw();
    }
  });
  document.fonts.ready.then(() => {
    rebuild();
    new ResizeObserver(rebuild).observe(heading);
  });
})();
