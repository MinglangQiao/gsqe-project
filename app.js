// Keep the high-bitrate streams idle until their section is on screen.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const compactScreen = matchMedia('(max-width: 760px)');

  // Pick one rendition when a clip enters the viewport. Rotation should not
  // restart an active video or download it again.
  function videoPath(path) {
    return compactScreen.matches ? path.replace('assets/', 'assets/mobile/') : path;
  }

  // A smooth jump to Method crosses several large demos. Let the page
  // settle before starting a new download, then recheck actual visibility.
  let lastScroll = -Infinity;
  window.addEventListener('scroll', () => { lastScroll = performance.now(); }, {passive: true});
  function deferDuringScroll(recheck) {
    const remaining = 140 - (performance.now() - lastScroll);
    if (remaining <= 0) return false;
    setTimeout(recheck, remaining + 10);
    return true;
  }

  // Start an explicitly requested demo while navigating. For a normal scroll,
  // fetch its preview on approach but skip video for sections we pass through.
  function prepareDemo(id, area, preview, warm) {
    byId('page-outline').querySelector('a[href="#' + id + '"]').addEventListener('click', warm);
    if (location.hash === '#' + id) warm();
    let nearby = false;
    function settled() {
      if (nearby && !deferDuringScroll(settled)) warm();
    }
    new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      if (!nearby) return;
      preview();
      settled();
    }, {rootMargin: navigator.connection?.saveData ? '0px' : '0px 0px 380px'}).observe(area);
  }

  function initNavigation() {
    const outline = byId('page-outline');
    const toggle = document.querySelector('.outline-toggle');
    const desktop = matchMedia('(min-width: 960px)');
    const entries = [...outline.querySelectorAll('a')].map(link => ({
      link, section: byId(link.hash.slice(1))
    }));
    let current, queued = false;

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open);
      outline.classList.toggle('is-open', open);
      if (open) {
        current?.link.focus({preventScroll: true});
        revealCurrent();
      }
    }
    toggle.addEventListener('click', () => setOpen(!outline.classList.contains('is-open')));
    outline.addEventListener('click', e => {
      if (e.target.closest('a')) setOpen(false);
    });
    function dismiss(e) {
      if (outline.classList.contains('is-open') && !outline.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !outline.classList.contains('is-open')) return;
      setOpen(false);
      toggle.focus({preventScroll: true});
    });
    desktop.addEventListener('change', () => setOpen(false));

    function revealCurrent() {
      if (!current || outline.scrollHeight <= outline.clientHeight) return;
      const link = current.link.getBoundingClientRect();
      const box = outline.getBoundingClientRect();
      if (link.top < box.top || link.bottom > box.bottom) {
        outline.scrollTop += link.top - box.top - (box.height - link.height) / 2;
      }
    }

    function update() {
      queued = false;
      const atEnd = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 1;
      const threshold = Math.max(80, Math.min(150, innerHeight * .2));
      let index = entries.length - 1;
      while (index > 0 && !atEnd && entries[index].section.getBoundingClientRect().top > threshold) index--;
      if (entries[index] === current) return;
      current?.link.removeAttribute('aria-current');
      current = entries[index];
      current.link.setAttribute('aria-current', 'location');
      revealCurrent();
    }
    function queueUpdate() {
      if (!queued) requestAnimationFrame(update);
      queued = true;
    }
    window.addEventListener('scroll', queueUpdate, {passive: true});
    window.addEventListener('resize', () => {
      queueUpdate();
      revealCurrent();
    });
    update();
  }

  function mediaControls(video, button, area = video, preview) {
    let paused = reducedMotion.matches;
    let visible = false;
    function source(path) {
      const network = navigator.connection;
      const light = preview && (network?.saveData || ['slow-2g', '2g', '3g'].includes(network?.effectiveType));
      return light ? path.replace('assets/', 'assets/mobile/') : videoPath(path);
    }
    function warm() {
      if (document.hidden || !video.dataset.src || video.hasAttribute('src')) return;
      preview?.();
      video.preload = 'auto';
      video.src = source(video.dataset.src);
    }
    function sync() {
      if (visible && !document.hidden && video.dataset.src && !video.hasAttribute('src')) {
        if (deferDuringScroll(sync)) return;
        warm();
      }
      if (button) button.textContent = paused ? 'Play' : 'Pause';
      else video.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' ' + (video.dataset.label || 'method comparison video'));
      if (!visible || paused || document.hidden) return video.pause();
      video.play().catch(err => {
        if (err.name === 'NotAllowedError') { paused = true; sync(); }
      });
    }
    function toggle(value = !paused) { paused = value; sync(); }
    button?.addEventListener('click', () => toggle());
    document.addEventListener('visibilitychange', sync);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(area);
    return { toggle, sync, warm, source, get paused() { return paused; } };
  }

  // Each pair of renders lives in one stream. Paint on decoded frames, not on a timer.
  function onFrames(video, paint) {
    let pending = false;
    function next() {
      if (pending || video.paused) return;
      pending = true;
      const tick = (_, meta) => { pending = false; paint(meta?.mediaTime); next(); };
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(tick);
      else requestAnimationFrame(tick);
    }
    video.addEventListener('play', next);
    for (const event of ['loadeddata', 'seeked', 'pause']) video.addEventListener(event, () => paint());
  }

  function bindVideoGestures(video, player, step) {
    let start;
    video.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      start = event.clientX;
      video.setPointerCapture(event.pointerId);
    });
    video.addEventListener('pointerup', event => {
      if (start == null || !event.isPrimary) return;
      const delta = start - event.clientX;
      start = null;
      if (Math.abs(delta) < 8) player.toggle();
      if (Math.abs(delta) < 45) return;
      step(Math.sign(delta));
    });
    video.addEventListener('pointercancel', () => { start = null; });
    video.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'ArrowRight') step(1);
      else player.toggle();
    });
  }

  const SCENES = {
    qf: [
      ['dl3dv_3v', 'Glass entrance', 'DL3DV-140 · 3 views'],
      ['tnt_3v', 'Caterpillar', 'Tanks & Temples · 3 views'],
      ['dl3dv_6v', 'Barber chairs', 'DL3DV-140 · 6 views'],
      ['re10k_3v', 'Living room', 'RealEstate10K · 3 views'],
      ['dl3dv_9v', 'Courtyard', 'DL3DV-140 · 9 views'],
      ['m360_6v', 'Kitchen', 'Mip-NeRF 360 · 6 views'],
    ],
    qe: [
      ['dl3dv_3v', 'Glass entrance', 'DL3DV-140 · 3 views'],
      ['m360_3v', 'Bonsai', 'Mip-NeRF 360 · 3 views'],
      ['dl3dv_6v', 'Barber chairs', 'DL3DV-140 · 6 views'],
      ['tnt_6v', 'Truck', 'Tanks & Temples · 6 views'],
    ],
  };

  // Native snapping handles touch and trackpads. Mouse drags use the same scene positions.
  function createSceneReel(root, count, onChange) {
    const rail = root.querySelector('.reel-window');
    const dots = root.querySelector('.reel-dots, .reel-thumbs');
    const thumbnails = dots.classList.contains('reel-thumbs');
    let items = [], index = 0, drag = null;
    const last = () => items.length - count();
    const stride = () => (rail.scrollWidth - rail.clientWidth) / Math.max(1, last());

    function mark(i) {
      index = Math.min(last(), Math.max(0, i));
      items.forEach((item, j) => { item.node.inert = j < index || j >= index + count(); });
      [...dots.children].forEach((dot, j) => {
        if (thumbnails) dot.setAttribute('aria-pressed', !items[j].node.inert);
        else dot.setAttribute('aria-current', j === index);
      });
      onChange(index, items.slice(index, index + count()).map(item => item.name).join(', '));
    }
    function go(i, animate = true) {
      const target = i < 0 ? last() : i > last() ? 0 : i;
      const smooth = animate && !reducedMotion.matches && Math.abs(target - index) === 1;
      const left = stride() * target;
      rail.scrollTo({left, behavior: smooth ? 'smooth' : 'instant'});
      // During a slide the scroll listener updates the maps once the new scene is centered.
      if (!smooth || Math.abs(rail.scrollLeft - left) < 1) mark(target);
    }
    function layout(nextItems = items, current = index) {
      items = nextItems;
      dots.replaceChildren();
      // Each scene gets a thumbnail, while a dot represents a whole spread.
      const choices = thumbnails ? items : items.slice(0, last() + 1);
      choices.forEach((item, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.title = thumbnails ? item.name : items.slice(i, i + count()).map(x => x.name).join(' and ');
        dot.setAttribute('aria-label', 'Show ' + dot.title);
        if (item.thumb) {
          const img = new Image();
          img.alt = '';
          img.draggable = false;
          img.loading = 'lazy';
          img.src = item.thumb;
          dot.append(img);
        }
        dot.addEventListener('click', () => go(Math.min(i, last())));
        dots.append(dot);
      });
      go(Math.min(last(), current), false);
    }

    root.querySelector('.reel-arrow.prev').addEventListener('click', () => go(index - 1));
    root.querySelector('.reel-arrow.next').addEventListener('click', () => go(index + 1));
    rail.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); go(index + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    rail.addEventListener('scroll', () => {
      const i = Math.round(rail.scrollLeft / stride());
      if (!drag && i !== index) mark(i);
    }, { passive: true });
    // A viewport resize can reset the scroll offset even when the slide count is unchanged.
    window.addEventListener('resize', () => {
      if (!drag && items.length) rail.scrollTo({left: stride() * index, behavior: 'instant'});
    });
    rail.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { start: e.clientX, scroll: rail.scrollLeft, index };
      rail.setPointerCapture(e.pointerId);
      rail.classList.add('dragging');
    });
    rail.addEventListener('pointermove', e => {
      if (drag) rail.scrollLeft = drag.scroll + drag.start - e.clientX;
    });
    rail.addEventListener('pointerup', e => {
      if (!drag) return;
      const delta = drag.start - e.clientX;
      const i = drag.index + (Math.abs(delta) > 40 ? Math.sign(delta) : 0);
      drag = null; rail.classList.remove('dragging'); go(i);
    });
    rail.addEventListener('lostpointercapture', () => { drag = null; rail.classList.remove('dragging'); });
    return { layout, go, get index() { return index; } };
  }

  // The thumbnail picker and the reel share frame-accurate comparison
  // rendering, but have independent playback and gesture state.
  function createSplitPlayer(track, {go, teaser = false}) {
    const surface = teaser ? track : track.parentElement;
    let items = [], group = [], paused = reducedMotion.matches;
    let sweepFrame = 0;

    function togglePlayback() {
      paused = !paused;
      updatePlayback();
    }

    function load(video) {
      if (video.hasAttribute('src')) return;
      video.preload = 'auto';
      video.src = videoPath(video.dataset.src);
    }

    // The hero advances one scene at a time, the reel by a full spread.
    function showGroup(index, count) {
      if (group[0] === items[index] && group.length === count) return;
      group = items.slice(index, index + count);
      for (const {video, resetSweep} of group) {
        if (video.currentTime) video.currentTime = 0;
        resetSweep();
      }
      updatePlayback();
    }
    function nextIndex() {
      const end = items.indexOf(group[0]) + group.length;
      return end >= items.length ? 0 : Math.min(end, items.length - group.length);
    }
    function advance() {
      if (paused || document.hidden || !group.some(item => item.visible)) return;
      if (!group.every(({video}) => video.ended || video.error)) return;
      if (!group.some(({video}) => video.ended) || surface.matches(':active, .dragging')) return;
      go(nextIndex(), false);
    }
    track.addEventListener('ended', advance, true);
    track.addEventListener('error', advance, true);
    surface.addEventListener('lostpointercapture', advance);
    // Warm just the next scene or spread once playback is well underway.
    track.addEventListener('timeupdate', ({target: video}) => {
      if (video !== group[0]?.video || paused || document.hidden || !group[0].visible) return;
      const network = navigator.connection;
      if (video.paused || video.currentTime < 1.25 || network?.saveData || ['slow-2g', '2g'].includes(network?.effectiveType)) return;
      // Once the hero has fully buffered, the next clip won't compete with it.
      // On slower connections, only preload under that condition.
      const buffered = video.buffered;
      const ready = teaser && buffered.length && buffered.end(buffered.length - 1) >= video.duration - .1;
      if (!ready && (network?.effectiveType === '3g' || video.duration - video.currentTime > 2.5)) return;
      const next = nextIndex();
      for (const item of items.slice(next, next + group.length)) load(item.video);
    }, true);

    function sync(item) {
      const v = item.video;
      if (!item.visible || item.node.hidden || item.node.inert || document.hidden || v.ended) { v.pause(); return; }
      if (!v.hasAttribute('src')) {
        if (!teaser && (!v.isConnected || deferDuringScroll(() => sync(item)))) return;
        load(v);
      }
      if (paused) v.pause();
      else v.play().catch(err => {
        if (v.isConnected && err.name === 'NotAllowedError') { paused = true; updatePlayback(); }
      });
    }
    const observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const item = items.find(x => x.stage === e.target);
        if (item) {
          item.visible = e.intersectionRatio > 0.24;
        }
      }
      updatePlayback();
    }, { threshold: [0, 0.24, 0.5] });

    // One round trip per clip. Show the right endpoint for the last few frames
    // before the ended event switches scenes.
    function sweepPosition(progress) {
      const cycle = Math.min(1, progress / 0.98);
      return 50 + 42 * Math.cos(2 * Math.PI * cycle);
    }
    function sweep(now) {
      for (const item of group) {
        if (!item.visible) continue;
        const {currentTime, duration} = item.video;
        item.follow(now, sweepPosition(duration > 0 ? currentTime / duration : 0));
      }
      sweepFrame = requestAnimationFrame(sweep);
    }
    function updatePlayback() {
      advance();
      items.forEach(sync);
      if (teaser) {
        track.classList.toggle('paused', paused);
        byId('teaser-status').textContent = group[0].name + (paused ? ', paused' : ', playing');
      }
      const active = !paused && !document.hidden && !reducedMotion.matches && items.some(item => item.visible);
      if (active && !sweepFrame) {
        sweepFrame = requestAnimationFrame(sweep);
      } else if (!active && sweepFrame) {
        cancelAnimationFrame(sweepFrame);
        sweepFrame = 0;
      }
    }

    // Leave horizontal swipes to the carousel below. In the teaser a drag
    // anywhere moves the divider, while a tap toggles playback just once.
    function bindTeaser(stage, bar, pointer, freeze, release) {
      let gesture;
      stage.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        stage.setPointerCapture(e.pointerId);
        freeze();
      });
      stage.addEventListener('pointermove', e => {
        if (gesture?.id !== e.pointerId) return;
        const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
        if (!gesture.moved && Math.hypot(dx, dy) < 5) return;
        gesture.moved = true;
        stage.classList.add('dragging');
        pointer(e);
      });
      stage.addEventListener('pointerup', e => {
        if (gesture?.id !== e.pointerId) return;
        if (gesture.moved || Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) >= 5) {
          pointer(e);
        } else {
          togglePlayback();
        }
      });
      stage.addEventListener('lostpointercapture', e => {
        if (gesture?.id !== e.pointerId) return;
        release(gesture.moved ? 4000 : 0);
        stage.classList.remove('dragging');
        gesture = null;
      });
      bar.setAttribute('aria-describedby', 'teaser-help');
    }

    function makeScene(mode, [key, name, meta]) {
      const node = byId('scene-template').content.firstElementChild.cloneNode(true);
      const stage = node.querySelector('.split-stage');
      const video = node.querySelector('video');
      const bar = node.querySelector('.split-divider');
      const layers = [...node.querySelectorAll('canvas')].map(c => c.getContext('2d', {alpha: false}));
      const id = 'split_' + mode + '_' + key;
      let position = 50, fit = 1;
      let resumeAt = 0, heldPosition = 50;
      const leftTag = stage.querySelector('.clip-tag.left');
      const rightTag = stage.querySelector('.clip-tag.right');
      if (teaser) rightTag.textContent = 'FVD-Enhancer';

      // Measure only on layout or font changes, never during the sweep.
      let stageWidth = 0, leftEnd = 0, rightStart = 0;
      const tagObserver = new ResizeObserver(() => {
        const bounds = stage.getBoundingClientRect();
        if (!bounds.width) return;
        stageWidth = bounds.width;
        leftEnd = leftTag.getBoundingClientRect().right - bounds.left;
        rightStart = rightTag.getBoundingClientRect().left - bounds.left;
        split(position);
      });
      for (const element of [stage, leftTag, rightTag]) tagObserver.observe(element, {box: 'border-box'});

      video.dataset.src = 'assets/videos/' + id + '.mp4?v=2';
      video.muted = true;
      stage.style.backgroundImage = 'url(assets/videos/thumbs/thumb_' + id + '.webp)';
      node.querySelector('strong').textContent = name;
      node.querySelector('figcaption span').textContent = meta;
      bar.setAttribute('aria-label', name + ', percentage of initial 3DGS');
      function paint() {
        if (video.readyState < 2 || !video.videoWidth || !node.isConnected) return;
        const w = video.videoWidth / 2, h = video.videoHeight;
        if (layers[0].canvas.width !== w || layers[0].canvas.height !== h) {
          for (const {canvas} of layers) {
            canvas.width = w; canvas.height = h;
          }
          // Keep the cut on the actual image for 3:2 scenes with side bars.
          fit = Math.min(1, (w / h) / (16 / 9));
          split(position);
        }
        layers.forEach((ctx, i) => ctx.drawImage(video, i * w, 0, w, h, 0, 0, w, h));
        stage.classList.add('ready');
      }
      // Fade over the last 12px and leave 5px clear even during fast drags.
      function tagOpacity(gap) {
        return Math.max(0, Math.min(1, (gap - 5) / 12));
      }
      function split(pct) {
        position = Math.min(100, Math.max(0, pct));
        bar.setAttribute('aria-valuenow', Math.round(position));
        const cut = 50 + (position - 50) * fit;
        stage.style.setProperty('--split', cut + '%');
        const x = stageWidth * cut / 100;
        leftTag.style.opacity = tagOpacity(x - leftEnd);
        rightTag.style.opacity = tagOpacity(rightStart - x);
      }
      function hold(delay = 4000) {
        heldPosition = position;
        resumeAt = performance.now() + delay;
      }
      function resetSweep() {
        resumeAt = 0;
        heldPosition = reducedMotion.matches ? 50 : sweepPosition(0);
        split(heldPosition);
      }
      function follow(now, pct) {
        if (now < resumeAt) return;
        // Ease back into sync from the user's last position without a jump.
        const t = Math.min(1, (now - resumeAt) / 1600);
        split(heldPosition + (pct - heldPosition) * t * t * (3 - 2 * t));
      }
      function pointer(e) {
        const rect = stage.getBoundingClientRect();
        split(50 + 100 * ((e.clientX - rect.left) / rect.width - 0.5) / fit);
      }
      if (teaser) {
        bindTeaser(stage, bar, pointer, () => { resumeAt = Infinity; }, hold);
      } else {
        bar.addEventListener('pointerdown', e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.stopPropagation();
          resumeAt = Infinity;
          bar.setPointerCapture(e.pointerId);
          pointer(e);
        });
        bar.addEventListener('pointermove', e => {
          if (bar.hasPointerCapture(e.pointerId)) pointer(e);
        });
        bar.addEventListener('lostpointercapture', () => hold());
      }
      bar.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) togglePlayback();
          return;
        }
        const step = e.shiftKey ? 10 : 2;
        const values = {ArrowLeft: position - step, ArrowRight: position + step, Home: 0, End: 100};
        if (!(e.key in values)) return;
        e.preventDefault(); e.stopPropagation();
        split(values[e.key]);
        hold();
      });
      onFrames(video, paint);
      track.append(node);
      observer.observe(stage);
      return { node, stage, video, name, follow, resetSweep, tagObserver, visible: false };
    }

    function setScenes(mode, scenes) {
      observer.disconnect();
      for (const {video, tagObserver} of items) {
        tagObserver.disconnect();
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
      track.replaceChildren();
      items = scenes.map(scene => makeScene(mode, scene));
      return items;
    }
    document.addEventListener('visibilitychange', updatePlayback);
    reducedMotion.addEventListener('change', () => {
      paused = reducedMotion.matches;
      updatePlayback();
    });
    return {setScenes, showGroup};
  }

  function initTeaser() {
    const track = byId('teaser-track');
    const {setScenes, showGroup} = createSplitPlayer(track, {go: choose, teaser: true});
    // Keep the thumbnail order independent of the two-up comparison reel.
    const lastScenes = ['tnt_3v', 're10k_3v'];
    const scenes = SCENES.qf.slice().sort(([a], [b]) => lastScenes.indexOf(a) - lastScenes.indexOf(b));
    const items = setScenes('qf', scenes);
    const strip = document.querySelector('.teaser-thumbs');
    let current = -1;
    function choose(i) {
      if (current === i) return;
      const previous = items[current];
      const keepFocus = previous?.node.contains(document.activeElement);
      if (previous) {
        previous.video.removeAttribute('id');
        previous.video.pause();
        previous.video.currentTime = 0;
      }
      current = i;
      items.forEach(({node}, j) => {
        node.hidden = i !== j;
        buttons[j].setAttribute('aria-pressed', i === j);
      });
      items[i].video.id = 'teaser-video';
      showGroup(i, 1);
      if (keepFocus) items[i].node.querySelector('.split-divider').focus({preventScroll: true});
    }
    const buttons = scenes.map(([key, name, meta], i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = name + ' · ' + meta;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-controls', 'teaser-track');
      const thumb = new Image();
      thumb.alt = '';
      thumb.src = 'assets/videos/thumbs/thumb_split_qf_' + key + '.webp';
      thumb.draggable = false;
      button.append(thumb);
      button.addEventListener('click', () => choose(i));
      strip.append(button);
      return button;
    });
    choose(0);
  }

  function initSplitExplorer() {
    const track = byId('reel-track');
    const tabs = [...document.querySelectorAll('[data-split-stage]')];
    const count = () => compactScreen.matches ? 1 : 2;
    const reel = createSceneReel(track.closest('.reel'), count, (index, label) => {
      byId('reel-current').textContent = label;
      showGroup(index, count());
    });
    const {setScenes, showGroup} = createSplitPlayer(track, reel);
    function select(mode) {
      tabs.forEach(tab => {
        const active = tab.dataset.splitStage === mode;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-pressed', active);
      });
      const items = setScenes(mode, SCENES[mode]);
      track.style.setProperty('--prev-scene', items.at(-1).stage.style.backgroundImage);
      track.style.setProperty('--next-scene', items[0].stage.style.backgroundImage);
      reel.layout(items, 0);
    }
    tabs.forEach(tab => tab.addEventListener('click', () => select(tab.dataset.splitStage)));
    compactScreen.addEventListener('change', () => reel.layout());
    select(tabs[0].dataset.splitStage);
  }

  // Each entry stores the two scanline origins and shared width (% of the
  // center view), then clip-level MEt3R × 100 for the three baselines and ours.
  // The paper reports initial 3DGS scores for the two DL3DV clips only.
  const epiScenes = [
    ['seminar', 'DL3DV-140 · Seminar room', 'Follow the chair backs in the blue strip.',
      [20.83, 46.39, 22.92, 65.83, 37.5], [3.83, 4.23, 4.31, 1.68, 5.51]],
    ['fountain', 'DL3DV-140 · Fountain', 'The blue strip traces the curved railing around the fountain.',
      [27.08, 39.91, 27.08, 65.83, 37.5], [3.78, 3.85, 3.82, 2.18, 4.50]],
    ['dining', 'Tanks & Temples · Banquet room', 'Compare the bright chair edges in the blue strip.',
      [18.75, 42.69, 22.92, 63.98, 39.58], [4.63, 4.84, 4.80, 3.16]],
    ['ignatius', 'Tanks & Temples · Ignatius', 'Both edges of the stone pedestal stay visible in the blue strip.',
      [30.21, 34.35, 28.13, 62.13, 33.33], [4.70, 4.51, 4.57, 1.73]],
    ['hallway', 'RealEstate10K · Hallway', 'Look for bright streaks crossing the wall beside the doorway.',
      [21.88, 42.36, 25.00, 67.36, 46.87], [8.46, 6.34, 6.25, 2.02]],
    ['driveway', 'RealEstate10K · Driveway', 'Follow the boundary between the house and the trees.',
      [32.81, 37.64, 32.81, 62.64, 46.88], [5.33, 5.66, 5.93, 1.28]],
    ['kitchen', 'Mip-NeRF 360 · Kitchen', 'The yellow bucket of the toy loader traces a curve in the blue strip.',
      [28.24, 37.60, 25.67, 60.67, 41.08], [3.86, 4.08, 4.13, 2.57], 481],
    ['bicycle', 'Mip-NeRF 360 · Bicycle', 'Compare the curved outlines of the bicycle in the two strips.',
      [30.72, 57.24, 30.72, 75.49, 38.80], [6.81, 6.79, 7.07, 5.10], 478],
  ];

  // The preview, video and lossless strip sheet use the same method order.
  const epiSlots = {initial: 0, difix: 1, gsfixer: 2, artifactworld: 3, ours: 4, gt: 5};
  const epiViews = 47;

  // Each method has two consecutive 47-row strips. Only paint newly visited
  // rows, even when the slider skips a large interval in one event.
  function createEpiTrace(canvas) {
    const ctx = canvas.getContext('2d');
    let source, offset, target = 0, painted = 0;

    function render(rows) {
      target = rows;
      if (!source || rows === painted) return;
      if (rows < painted) {
        ctx.clearRect(0, rows, canvas.width, painted - rows);
      } else {
        const delta = rows - painted;
        ctx.drawImage(source, 0, offset + painted, canvas.width, delta, 0, painted, canvas.width, delta);
      }
      painted = rows;
    }

    function bind(sheet, slot) {
      const start = (slot * 2 + (canvas.dataset.kind === 'blue' ? 1 : 0)) * epiViews;
      if (sheet === source && offset === start) return;
      source = sheet;
      offset = start;
      canvas.width = sheet.naturalWidth;
      canvas.height = epiViews;
      painted = 0;
      render(target);
    }

    return {bind, render};
  }

  // A single 3 × 2 clip holds the six fine-tuned 3DGS renders at identical camera poses.
  // Hold the completed EPIs after view 47, then advance the scene carousel.
  function createEpiPlayer(root, load, items, reel) {
    const fps = 12, views = epiViews;
    const slider = byId('epi-seek'), button = byId('epi-play');
    const count = byId('epi-position');
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = video.playsInline = true;
    video.className = 'epi-source';
    video.setAttribute('aria-hidden', 'true');
    root.append(video);
    let active = null, nearby = false, visible = false, paused = reducedMotion.matches;
    let pending = null, position = 0, holdTimer = 0, scrubPointer = null;
    let download = null, objectUrl = null, requested = null;
    const contexts = [];

    function indicate(i) {
      position = i;
      slider.value = i;
      const number = String(i + 1).padStart(2, '0');
      const seconds = (i / fps).toFixed(2);
      slider.setAttribute('aria-valuetext', 'Frame ' + (i + 1) + ' of ' + views + ', ' + seconds + ' seconds');
      count.textContent = 'Frame ' + number + ' / ' + views + ' · ' + seconds + ' s';
      for (const label of active.axisLabels) label.textContent = number + '/' + views;
      active.node.style.setProperty('--epi-progress', ((i + 1) / views * 100) + '%');
      for (const trace of active.traces) trace.render(i + 1);
    }

    function holdLastView() {
      if (paused || scrubPointer !== null || !visible || document.hidden || holdTimer) return;
      stop();
      const nextIndex = (reel.index + 1) % items.length;
      // Prepare the next preview and traces during the hold, without starting its video.
      if (!navigator.connection?.saveData) load(items[nextIndex]);
      holdTimer = setTimeout(() => {
        holdTimer = 0;
        reel.go(nextIndex);
      }, 1400);
    }

    function draw(seconds = video.currentTime) {
      if (!active?.node.firstElementChild.dataset.method || video.seeking || video.readyState < 2) return;
      if (requested !== null) return;
      const frame = Math.min(views - 1, Math.floor(seconds * fps + .001));
      const w = video.videoWidth / 3, h = video.videoHeight / 2;
      for (const {ctx, figure} of contexts) {
        const {canvas} = ctx;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const slot = epiSlots[figure.dataset.method];
        ctx.drawImage(video, slot % 3 * w, Math.floor(slot / 3) * h, w, h, 0, 0, w, h);
      }
      indicate(frame);
      active.node.classList.add('epi-playing');
      if (frame === views - 1) holdLastView();
    }

    function next() {
      if (pending !== null || video.paused || !visible) return;
      const paint = (_, info) => {
        pending = null;
        // The animation-frame fallback may run much faster than 12 fps.
        const time = info?.mediaTime ?? video.currentTime;
        if (Math.floor(time * fps + .001) !== position) draw(time);
        next();
      };
      pending = video.requestVideoFrameCallback
        ? video.requestVideoFrameCallback(paint) : requestAnimationFrame(paint);
    }

    function stop() {
      clearTimeout(holdTimer);
      holdTimer = 0;
      video.pause();
      if (pending === null) return;
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(pending);
      else cancelAnimationFrame(pending);
      pending = null;
    }

    function sync() {
      button.setAttribute('aria-label', paused ? 'Play camera path' : 'Pause camera path');
      button.classList.toggle('paused', paused);
      if (!active || document.hidden || (!nearby && !visible)) return stop();
      if (!video.hasAttribute('src')) {
        load(active);
        const connection = navigator.connection;
        const light = compactScreen.matches || connection?.saveData ||
          (connection?.downlink > 0 && connection.downlink < 6);
        video.src = (light ? 'assets/mobile/' : 'assets/') + 'epi/' + active.id + '/views.mp4?v=47';
      }
      if (!visible || download) return stop();
      if (paused || scrubPointer !== null || requested !== null || video.seeking) return stop();
      if (position === views - 1) return holdLastView();
      video.play().catch(error => {
        if (error.name !== 'NotAllowedError') return;
        paused = true;
        sync();
      });
    }

    function select(item) {
      if (active === item) return;
      stop();
      download?.abort();
      download = null;
      requested = null;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
      if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
      if (active) {
        active.node.classList.remove('epi-playing');
        for (const trace of active.traces) trace.render(0);
      }
      for (const {ctx} of contexts) ctx.canvas.remove();
      active = item;
      contexts.length = 0;
      for (const box of active.node.querySelectorAll('.epi-center')) {
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        box.prepend(canvas);
        contexts.push({ctx: canvas.getContext('2d', {alpha: false}), figure: box.closest('figure')});
      }
      root.classList.remove('epi-unavailable');
      indicate(0);
      sync();
    }

    function seek() {
      if (requested === null || download) return;
      if (!video.readyState) return;
      const seconds = (requested + .01) / fps;
      if (objectUrl || (video.seekable.length && video.seekable.end(0) >= seconds)) {
        requested = null;
        video.currentTime = seconds;
        return;
      }
      // Some static servers stream MP4 without byte ranges. A local Blob lets
      // the same slider seek exactly, without interrupting normal streaming.
      const controller = download = new AbortController();
      fetch(video.src, {signal: controller.signal})
        .then(response => {
          if (!response.ok) throw new Error(response.status);
          return response.blob();
        })
        .then(blob => {
          if (controller.signal.aborted) return;
          download = null;
          objectUrl = URL.createObjectURL(blob);
          video.src = objectUrl;
          sync();
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          download = null;
          requested = null;
          sync();
        });
    }
    video.addEventListener('loadedmetadata', seek);
    video.addEventListener('loadeddata', () => draw());
    video.addEventListener('seeked', () => {
      draw();
      if (!paused && !holdTimer) sync();
    });
    video.addEventListener('playing', next);
    // A busy decoder can miss the final frame callback. Always finish the
    // 47th row and hold it before changing scenes.
    video.addEventListener('ended', () => draw());
    video.addEventListener('error', () => {
      stop();
      active.node.classList.remove('epi-playing');
      root.classList.add('epi-unavailable');
    });
    // Scrubbing suspends the loop only while the pointer is down.
    // Keep an explicit pause independent of seeking or changing scenes.
    slider.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      scrubPointer = event.pointerId;
      stop();
    });
    function endScrub(event) {
      if (scrubPointer === null || (event.type !== 'blur' && event.pointerId !== scrubPointer)) return;
      scrubPointer = null;
      sync();
    }
    window.addEventListener('pointerup', endScrub);
    window.addEventListener('pointercancel', endScrub);
    window.addEventListener('blur', endScrub);
    slider.addEventListener('input', () => {
      requested = slider.valueAsNumber;
      sync();
      seek();
    });
    button.addEventListener('click', () => { paused = !paused; sync(); });
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', () => { paused = reducedMotion.matches; sync(); });
    // Warm only the selected scene shortly before it scrolls into view.
    // The playback clock still runs only when the reel is visible.
    const rail = root.querySelector('.reel-window');
    if (!navigator.connection?.saveData) {
      new IntersectionObserver(([entry]) => {
        nearby = entry.isIntersecting;
        sync();
      }, {rootMargin: '420px 0px'}).observe(rail);
    }
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(rail);
    return {select, draw};
  }


  function initConsistency() {
    const root = document.querySelector('.epi-reel');
    const rail = root.querySelector('.reel-window');
    const buttons = [...root.querySelectorAll('[data-epi]')];
    let baseline = buttons.findIndex(b => b.classList.contains('active'));

    function updateColumn(item, column, key, label, score) {
      const fig = item.node.children[column];
      if (fig.dataset.method === key) return;
      fig.dataset.method = key;
      const caption = fig.querySelector('figcaption');
      caption.textContent = label;
      if (score != null) {
        const value = document.createElement('span');
        value.textContent = '(' + score.toFixed(2) + ')';
        caption.append(value);
      }
      const slot = epiSlots[key];
      fig.style.setProperty('--tile-x', (slot % 3) * 50 + '%');
      fig.style.setProperty('--tile-y', Math.floor(slot / 3) * 100 + '%');
    }

    function bindTraces(item) {
      for (const [i, fig] of Array.from(item.node.children).entries()) {
        const slot = epiSlots[fig.dataset.method];
        item.traces[2 * i].bind(item.sheet, slot);
        item.traces[2 * i + 1].bind(item.sheet, slot);
      }
    }

    function load(item) {
      updateColumn(item, 0, 'initial', 'Initial 3DGS', item.scores[4]);
      updateColumn(item, 1, buttons[baseline].dataset.epi, buttons[baseline].textContent, item.scores[baseline]);
      updateColumn(item, 2, 'ours', 'Ours', item.scores[3]);
      updateColumn(item, 3, 'gt', 'Ground truth');
      if (!item.sheet) {
        const base = 'assets/epi/' + item.id;
        item.node.style.setProperty('--epi-preview', 'url(' + base + '/preview.webp)');
        item.sheet = new Image();
        item.sheet.onload = () => bindTraces(item);
        item.sheet.src = base + '/traces.webp';
      } else if (item.sheet.complete && item.sheet.naturalWidth) {
        bindTraces(item);
      }
    }

    const items = epiScenes.map(([id, name, hint, markers, scores, height]) => {
      const node = document.createElement('div');
      node.className = 'epi-slide';
      node.setAttribute('role', 'group');
      node.setAttribute('aria-label', name);
      ['orange-x', 'orange-y', 'blue-x', 'blue-y', 'scan-width'].forEach((prop, i) => {
        node.style.setProperty('--' + prop, markers[i] + '%');
      });
      node.style.setProperty('--frame-width', height ? 100 * 405 / height + '%' : '100%');
      for (let i = 0; i < 4; i++) {
        const figure = document.createElement('figure');
        if (i === 2) figure.className = 'epi-ours';
        figure.innerHTML = `
          <figcaption></figcaption>
          <div class="epi-frame"><div class="epi-center" role="img" aria-label="Camera view with orange and blue scanlines">
            <i class="epi-line epi-orange"></i><i class="epi-line epi-blue"></i>
          </div></div>
          <div class="epi-trace epi-orange"><canvas data-kind="orange" role="img" aria-label="Orange scanline accumulated across views"></canvas></div>
          <div class="epi-trace epi-blue"><canvas data-kind="blue" role="img" aria-label="Blue scanline accumulated across views"></canvas></div>`;
        // On small screens the third figure starts a second row of methods.
        if (i === 0 || i === 2) {
          for (const trace of figure.querySelectorAll('.epi-trace')) {
            const axis = document.createElement('span');
            axis.className = 'epi-time-axis';
            axis.setAttribute('aria-hidden', 'true');
            axis.innerHTML = '<i>t</i><span></span><b></b>';
            trace.append(axis);
          }
        }
        node.append(figure);
      }
      rail.append(node);
      const traces = [...node.querySelectorAll('.epi-trace canvas')].map(createEpiTrace);
      const axisLabels = node.querySelectorAll('.epi-time-axis span');
      return { node, name, id, hint, scores, traces, axisLabels };
    });
    const reel = createSceneReel(root, () => 1, index => {
      byId('epi-scene').textContent = items[index].name;
      byId('epi-caption').textContent = items[index].hint;
      player.select(items[index]);
    });
    const player = createEpiPlayer(root, load, items, reel);
    const scene = new URLSearchParams(location.search).get('epi');
    reel.layout(items, Math.max(0, items.findIndex(item => item.id === scene)));
    buttons.forEach((button, i) => button.addEventListener('click', () => {
      baseline = i;
      buttons.forEach((b, j) => {
        b.classList.toggle('active', j === i);
        b.setAttribute('aria-pressed', j === i);
      });
      load(items.find(item => !item.node.inert));
      player.draw();
    }));
  }


  // A row is [source frame, mean3, sd3, mean6, sd6, mean9, sd9] in dB.
  // Computed from lossless RGB before encoding. The color scale alone clips to 5–35 dB.
  const qualityFrames = {
    'bus-stop': [
      [2,24.96,7.73,27.33,8.37,27.82,8.08],[3,21.61,7.02,23.97,8.3,24.61,8.03],[4,19.76,6.54,22.21,7.98,22.89,7.73],[5,18.69,6.0,21.24,7.56,21.99,7.39],
      [6,18.44,5.9,20.86,7.3,21.68,7.08],[7,18.17,5.94,20.67,7.24,21.45,6.96],[8,17.75,5.77,20.3,7.09,21.05,6.71],[9,17.14,5.6,19.82,6.97,20.61,6.57],
      [10,16.81,5.6,19.32,6.82,20.3,6.48],[11,16.82,5.58,19.11,6.85,20.29,6.5],[12,16.83,5.59,19.01,7.0,20.32,6.52],[13,16.81,5.46,18.94,6.97,20.38,6.48],
      [14,16.47,5.55,18.68,6.92,20.5,6.3],[15,16.07,5.29,18.35,6.96,20.4,6.31],[16,15.81,5.12,18.15,7.01,20.49,6.32],[17,15.62,4.96,17.97,7.01,20.59,6.29],
      [18,15.54,5.07,17.89,7.0,20.87,6.23],[19,15.39,5.14,17.78,6.9,21.25,6.35],[20,15.47,5.25,17.69,6.92,21.71,6.44],[21,15.37,5.26,17.65,6.92,22.32,6.34],
      [22,15.24,5.3,17.65,6.85,22.99,6.59],[23,15.13,5.29,17.56,6.72,23.9,7.06],[24,15.2,5.24,17.58,6.65,26.15,7.62],[26,15.25,5.14,17.66,6.44,26.14,7.59],
      [27,15.25,5.09,17.65,6.35,24.2,7.39],[28,15.28,5.06,17.76,6.28,22.89,7.08],[29,15.26,4.98,17.92,6.19,22.22,7.14],[30,15.29,4.94,17.98,6.22,21.55,6.95],
      [31,15.3,4.91,18.14,6.27,20.94,6.84],[32,15.43,4.93,18.34,6.32,20.53,6.68],[33,15.49,4.98,18.47,6.44,20.31,6.63],[34,15.59,4.96,18.64,6.46,20.09,6.59],
      [35,15.77,5.02,18.82,6.52,19.84,6.53],[36,15.73,5.0,18.82,6.49,19.6,6.43],[37,15.69,4.98,18.89,6.53,19.49,6.46],[38,15.87,4.98,19.15,6.6,19.57,6.44],
      [39,16.0,5.0,19.32,6.69,19.56,6.35],[40,16.3,5.15,19.64,6.78,19.81,6.4],[41,16.64,5.45,20.1,7.04,20.11,6.46],[42,16.62,5.51,20.43,7.32,20.33,6.36],
      [43,16.71,5.62,20.59,7.68,20.28,6.42],[44,16.93,5.91,20.92,8.05,20.49,6.9],[45,17.45,6.14,21.44,8.17,20.88,7.07],[46,18.25,6.46,22.24,8.21,21.52,7.39],
      [47,19.41,6.49,23.49,8.12,22.64,7.68],[48,21.35,6.62,25.22,8.08,24.38,7.86],[50,21.67,6.81,25.27,8.01,23.88,7.74],[51,20.5,7.02,23.78,8.23,22.26,7.58],
      [52,19.4,6.23,22.95,7.97,21.49,7.23],[53,18.49,6.07,22.01,7.63,20.99,6.91],[54,17.62,6.03,21.17,7.23,20.8,6.56],[55,16.99,6.12,20.41,6.83,20.3,6.57],
      [56,16.5,6.16,19.58,6.59,19.78,6.16],[57,16.02,6.18,19.09,6.45,19.4,5.88],[58,15.76,6.04,18.75,6.1,19.27,5.62],[59,15.6,6.05,18.41,5.95,19.25,5.63],
      [60,15.48,6.12,18.2,5.94,19.15,5.73],[61,15.34,6.2,18.15,5.9,19.35,5.9],[62,15.43,6.4,18.25,5.85,19.78,6.05],[63,15.28,6.38,18.2,5.8,19.9,6.1],
      [64,15.09,6.21,17.86,5.54,19.83,5.88],[65,15.0,6.18,17.82,5.45,19.78,5.7],[66,14.94,6.09,17.94,5.53,19.89,5.68],[67,14.84,6.04,18.0,5.67,20.06,5.79],
      [68,14.94,6.2,18.18,5.78,20.47,6.02],[69,15.15,6.32,18.54,5.73,20.89,6.45],[70,14.98,6.44,18.47,5.97,21.86,7.15],[71,14.94,6.39,18.38,6.0,22.29,7.35],
      [72,15.11,6.44,18.69,6.04,24.26,8.14],[74,15.11,6.4,18.94,5.92,24.89,8.37],[75,15.25,6.42,19.17,6.11,22.81,7.68],[76,15.36,6.52,19.2,6.2,22.05,7.42],
      [77,15.47,6.59,19.21,6.34,21.35,7.32],[78,15.57,6.75,19.44,6.51,21.0,7.13],[79,15.61,6.89,19.62,6.56,20.58,6.7],[80,15.68,6.95,19.69,6.6,20.31,6.39],
      [81,15.85,7.05,19.85,6.6,20.14,6.2],[82,16.04,7.11,20.01,6.51,20.12,5.92],[83,16.18,7.12,20.03,6.35,20.08,5.72],[84,16.47,7.12,20.14,6.18,20.03,5.55],
      [85,16.74,6.99,20.34,6.08,20.16,5.49],[86,17.0,7.04,20.6,6.1,20.23,5.49],[87,17.41,7.22,20.92,6.13,20.29,5.45],[88,17.38,6.96,20.81,5.94,20.27,5.46],
      [89,17.62,6.87,20.97,6.04,20.56,5.6],[90,18.19,7.17,21.43,6.32,21.12,5.73],[91,18.71,7.58,21.98,6.66,21.76,6.18],[92,19.24,7.84,22.58,7.01,22.45,6.79],
      [93,19.83,7.65,23.08,6.98,23.13,7.23],[94,20.26,7.63,23.39,6.95,23.57,7.38],[95,20.5,7.27,23.76,6.83,24.26,7.49],[96,22.84,7.99,26.11,7.3,26.42,7.78],
    ],
    'classroom': [
      [2,39.72,6.24,40.22,5.71,40.29,5.84],[3,36.17,7.59,37.16,7.09,37.82,7.22],[4,32.29,8.18,33.87,7.9,35.19,8.21],[5,30.16,8.47,31.66,8.27,33.44,8.71],
      [6,28.98,8.73,30.3,8.75,32.35,9.3],[7,27.59,8.81,29.14,9.1,31.53,9.85],[8,26.17,8.76,27.46,9.02,30.23,10.1],[9,24.71,8.16,26.03,8.5,28.67,9.65],
      [10,23.74,7.94,25.14,8.28,27.84,9.62],[11,23.28,7.84,24.55,8.18,27.41,9.73],[12,22.67,7.71,23.9,8.06,26.77,9.56],[13,22.19,7.69,23.37,8.01,26.25,9.43],
      [14,21.58,7.68,22.78,7.81,25.67,9.21],[15,21.18,7.63,22.33,7.67,25.27,9.1],[16,20.82,7.51,21.97,7.6,25.07,9.12],[17,20.61,7.49,21.59,7.44,25.04,9.08],
      [18,20.27,7.32,21.37,7.41,24.92,9.0],[19,19.86,7.03,21.02,7.16,24.88,9.04],[20,19.72,7.2,20.7,7.2,25.1,9.31],[21,19.62,7.55,20.19,7.07,25.85,9.6],
      [22,19.37,7.3,19.86,6.99,27.24,9.88],[23,19.24,6.98,19.71,6.96,29.95,10.14],[24,19.12,6.88,19.58,6.98,33.69,9.64],[26,18.89,6.77,19.35,7.0,33.5,9.72],
      [27,18.63,6.61,19.29,7.12,30.02,9.99],[28,18.41,6.52,19.25,7.22,27.31,9.93],[29,18.26,6.54,19.21,7.19,26.01,9.81],[30,18.21,6.45,19.23,7.18,25.17,9.64],
      [31,18.18,6.4,19.26,7.28,24.5,9.44],[32,18.03,6.46,19.44,7.55,23.81,9.38],[33,17.86,6.29,19.43,7.42,23.38,9.12],[34,17.86,6.32,19.43,7.32,23.1,9.09],
      [35,17.79,6.1,19.61,7.54,23.03,9.24],[36,17.91,6.1,19.81,7.7,23.02,9.23],[37,17.93,6.1,19.9,7.78,23.03,9.31],[38,18.12,6.48,20.02,7.84,23.13,9.31],
      [39,18.37,6.72,20.23,7.91,23.13,9.23],[40,18.56,6.94,20.31,7.94,22.96,8.99],[41,18.66,6.89,20.57,8.03,23.07,8.99],[42,18.8,6.83,20.94,8.19,23.32,9.17],
      [43,19.18,7.08,21.56,8.37,24.09,9.47],[44,19.88,7.24,22.4,8.48,25.17,9.46],[45,21.19,7.75,23.52,8.52,25.79,9.16],[46,22.76,8.15,24.99,8.68,27.15,9.31],
      [47,24.83,8.41,26.91,8.79,29.21,9.37],[48,27.58,8.6,29.77,8.91,31.92,9.2],[50,26.92,8.99,29.03,9.24,31.61,9.53],[51,23.71,8.9,25.87,9.33,28.71,9.9],
      [52,22.08,8.49,24.25,9.13,27.24,9.86],[53,21.0,8.07,23.24,8.85,26.29,9.72],[54,20.28,7.92,22.37,8.6,25.39,9.64],[55,19.55,7.54,21.48,8.38,24.62,9.49],
      [56,18.95,7.02,20.68,8.07,23.85,9.24],[57,18.43,6.51,20.35,8.08,23.38,8.87],[58,18.13,6.4,20.24,7.99,23.2,8.72],[59,17.89,6.36,20.11,7.9,22.95,8.54],
      [60,17.7,6.3,20.03,7.9,22.89,8.61],[61,17.52,6.21,19.98,7.97,22.83,8.56],[62,17.34,6.17,19.92,7.83,22.72,8.39],[63,17.11,6.11,19.9,7.82,22.55,8.27],
      [64,16.98,5.99,20.19,7.98,22.5,8.11],[65,16.81,5.78,19.99,7.7,22.56,7.93],[66,16.79,5.78,19.8,7.49,22.89,7.88],[67,16.82,5.79,19.5,7.75,23.7,8.06],
      [68,17.05,5.94,19.23,7.76,24.98,8.61],[69,17.2,6.04,19.3,8.06,26.56,9.06],[70,17.29,6.21,19.37,8.37,28.41,9.6],[71,17.29,6.26,19.37,8.53,30.89,9.63],
      [72,17.27,6.25,19.46,8.55,34.49,9.01],[74,17.42,6.46,19.86,8.73,33.66,8.93],[75,17.37,6.4,19.97,8.7,31.02,9.54],[76,17.27,6.35,19.92,8.58,29.7,9.44],
      [77,17.35,6.42,20.0,8.59,27.64,8.58],[78,17.23,6.16,20.11,8.55,26.32,8.36],[79,17.41,6.39,20.57,9.02,25.14,8.42],[80,17.46,6.42,20.42,9.17,24.06,8.22],
      [81,17.38,6.14,20.26,8.82,23.41,7.92],[82,17.43,6.18,19.88,8.36,23.04,7.45],[83,17.66,6.19,19.83,8.0,23.02,7.0],[84,18.1,6.18,20.21,8.03,23.03,6.87],
      [85,18.69,6.26,20.61,8.08,23.13,6.92],[86,19.18,6.32,20.93,8.1,23.07,6.94],[87,19.66,6.34,21.41,7.91,23.17,6.86],[88,20.1,6.57,22.0,8.1,23.53,7.12],
      [89,20.76,6.9,22.86,8.59,24.13,7.49],[90,21.74,7.42,24.08,9.1,24.93,8.03],[91,22.16,7.5,24.48,9.07,25.1,8.02],[92,22.67,7.48,25.11,9.0,25.61,8.13],
      [93,23.3,7.48,26.01,9.05,26.37,8.23],[94,24.28,7.19,27.04,8.49,27.17,7.7],[95,26.28,7.41,28.9,8.43,28.96,7.73],[96,31.29,8.43,33.58,8.61,33.69,7.84],
    ],
    'garden': [
      [2,23.07,9.15,22.73,8.86,22.74,8.36],[3,21.48,9.13,21.01,8.96,21.12,8.41],[4,18.57,8.28,18.55,8.47,18.51,7.64],[5,17.4,8.01,17.37,7.75,17.25,6.95],
      [6,16.89,7.96,16.87,7.51,16.77,6.74],[7,16.39,7.58,16.35,6.89,16.34,6.35],[8,16.05,7.89,16.1,7.01,16.05,6.24],[9,15.62,7.51,15.76,6.98,15.78,6.12],
      [10,15.2,7.42,15.25,6.2,15.48,5.68],[11,14.73,6.89,14.83,5.86,15.23,5.41],[12,14.33,6.78,14.5,5.8,15.05,5.27],[13,13.96,6.52,14.06,5.4,14.82,4.88],
      [14,13.65,6.22,13.76,5.15,14.71,4.7],[15,13.48,6.16,13.7,5.21,14.75,4.65],[16,13.45,6.32,13.73,5.37,14.93,4.53],[17,13.29,6.17,13.55,5.13,15.07,4.45],
      [18,13.04,5.54,13.28,4.74,15.17,4.45],[19,12.99,5.53,13.22,4.65,15.32,4.38],[20,12.68,5.18,13.04,4.47,15.71,4.5],[21,12.43,4.63,12.94,4.35,16.51,4.78],
      [22,12.3,4.26,12.85,4.11,17.43,4.85],[23,12.24,4.09,12.73,3.95,18.36,5.13],[24,12.19,4.01,12.6,3.92,20.37,5.55],[26,12.05,3.84,12.51,3.92,19.77,5.59],
      [27,12.05,3.88,12.49,4.02,17.71,5.16],[28,12.07,3.9,12.44,3.98,16.46,4.87],[29,12.01,3.88,12.45,3.96,15.85,4.72],[30,11.97,3.86,12.35,3.94,15.67,4.53],
      [31,12.03,3.94,12.49,3.89,15.46,4.31],[32,12.01,3.86,12.69,3.89,15.22,4.12],[33,12.03,3.78,12.84,3.89,14.97,3.61],[34,11.99,3.69,12.91,3.86,14.97,3.72],
      [35,11.91,3.71,12.9,3.78,14.97,3.68],[36,11.76,3.64,12.75,3.74,14.8,3.59],[37,11.7,3.62,12.6,3.7,14.82,3.54],[38,11.74,3.63,12.62,3.6,14.7,3.4],
      [39,12.05,3.55,12.91,3.53,14.82,3.46],[40,12.31,3.59,13.06,3.56,14.94,3.43],[41,12.52,3.46,13.28,3.43,15.14,3.36],[42,12.76,3.41,13.37,3.47,15.27,3.35],
      [43,12.85,3.43,13.44,3.53,15.58,3.35],[44,13.26,3.35,13.72,3.73,15.98,3.48],[45,14.19,3.68,14.47,4.26,16.35,3.93],[46,15.46,4.5,15.75,4.83,17.09,4.63],
      [47,16.94,6.2,16.88,5.68,18.05,5.72],[48,18.82,7.38,18.72,6.52,19.76,6.87],[50,18.56,6.35,18.63,6.12,19.92,6.07],[51,16.73,6.24,16.61,6.03,18.22,6.09],
      [52,15.84,5.55,15.98,5.88,17.86,6.01],[53,15.38,5.98,15.48,5.66,18.05,6.18],[54,14.56,5.31,14.73,5.31,18.15,6.36],[55,14.59,6.04,14.45,5.3,17.42,5.81],
      [56,14.38,6.03,14.03,5.3,16.57,5.77],[57,13.68,5.26,13.38,4.88,15.53,5.66],[58,13.26,4.85,13.16,4.69,15.07,5.11],[59,12.8,4.74,12.88,4.5,15.2,5.05],
      [60,12.45,4.48,12.68,4.33,15.3,4.85],[61,12.19,4.13,12.4,4.16,15.62,4.99],[62,12.3,4.09,12.35,4.09,15.66,5.25],[63,12.27,4.18,12.46,3.97,15.82,5.39],
      [64,12.28,4.26,12.58,3.99,15.81,5.53],[65,12.26,4.25,12.71,3.96,16.23,5.49],[66,12.23,4.37,12.75,3.82,16.61,5.61],[67,12.16,4.57,12.77,3.84,17.1,5.9],
      [68,12.15,4.68,12.77,3.79,17.49,6.47],[69,12.15,4.75,12.78,3.81,17.97,6.98],[70,12.17,4.86,12.8,3.86,18.5,6.93],[71,12.2,4.88,12.89,3.89,19.52,7.09],
      [72,12.21,4.9,12.97,3.87,22.16,7.8],[74,12.3,4.86,13.09,3.97,23.09,8.31],[75,12.35,4.77,13.14,4.06,20.44,7.86],[76,12.44,4.61,13.28,4.26,19.1,7.44],
      [77,12.62,4.74,13.46,4.29,18.03,6.96],[78,12.84,4.71,13.71,4.29,17.33,6.69],[79,12.96,4.58,13.89,4.28,16.82,6.35],[80,13.07,4.44,13.98,4.31,16.18,5.97],
      [81,13.1,4.38,14.09,4.4,15.67,5.74],[82,13.16,4.34,13.95,4.57,15.09,5.48],[83,13.15,4.15,13.57,4.32,14.53,5.1],[84,13.26,4.13,13.33,4.1,14.23,5.02],
      [85,13.48,4.47,13.5,4.19,14.19,5.01],[86,13.58,4.55,13.6,4.28,14.15,4.87],[87,13.77,4.7,13.79,4.45,14.31,5.06],[88,13.92,4.56,14.01,4.61,14.54,5.16],
      [89,13.91,4.48,14.09,4.54,14.51,5.02],[90,13.85,4.43,14.16,4.48,14.57,4.94],[91,13.72,4.29,14.14,4.41,14.42,4.62],[92,13.73,4.26,14.23,4.41,14.32,4.49],
      [93,13.93,4.29,14.55,4.53,14.66,4.67],[94,14.68,4.51,15.13,4.83,15.26,5.0],[95,15.54,4.91,16.02,5.17,16.18,5.4],[96,17.16,5.65,17.58,5.88,17.88,6.07],
    ],
  };

  function svgPart(parent, tag, attrs, label) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (label !== undefined) el.textContent = label;
    parent.append(el);
    return el;
  }

  // Use each clip's measured patch scores. Reference frames skipped by the
  // video keep their original positions along the horizontal axis.
  function drawTrajectory(frames) {
    const svg = byId('quality-graph');
    svg.replaceChildren();
    const x = frame => 26 + (frame - frames[0][0]) * 286 / (frames.at(-1)[0] - frames[0][0]);
    const y = score => 126 - (score - 10) * 3.8;
    for (const tick of [10, 20, 30, 40]) {
      svgPart(svg, 'line', { x1: 26, x2: 312, y1: y(tick), y2: y(tick), class: 'study-grid' });
      svgPart(svg, 'text', { x: 19, y: y(tick) + 4, 'text-anchor': 'end' }, tick);
    }
    const clip = svgPart(svg, 'clipPath', { id: 'trajectory-past' });
    const past = svgPart(clip, 'rect', { x: 0, y: 0, height: 134 });
    const paths = svgPart(svg, 'g', { fill: 'none', 'stroke-width': 2, 'stroke-linejoin': 'round' });
    const cursor = svgPart(svg, 'line', { y1: 7, y2: 126, stroke: '#495947', 'stroke-width': 1.2 });
    const points = [1, 3, 5].map((column, k) => {
      const color = 'var(--view-' + k + ')';
      const points = frames.map(row => x(row[0]).toFixed(2) + ',' + y(row[column]).toFixed(2)).join(' ');
      svgPart(paths, 'polyline', { stroke: color, points, opacity: 0.28 });
      svgPart(paths, 'polyline', { stroke: color, points, 'clip-path': 'url(#trajectory-past)' });
      return svgPart(svg, 'circle', { r: 3.7, fill: color, stroke: 'white', 'stroke-width': 1.3 });
    });
    return row => {
      const px = x(row[0]);
      past.setAttribute('width', px);
      cursor.setAttribute('x1', px);
      cursor.setAttribute('x2', px);
      points.forEach((dot, j) => {
        dot.setAttribute('cx', px);
        dot.setAttribute('cy', y(row[1 + j * 2]));
      });
    };
  }

  // Fig. 4(a,b), digitized from the vector paths at 5 dB bin centers.
  const patchStudy = {
    GSFixer: {
      gain: [12.68, 6.82, 3.89, 3.14, 2.37, 1.05, -0.59, -2.63, -5.15, -7.94],
      rate: [3.77, 11.15, 21.8, 25.98, 31.92, 43.36, 54.17, 65.02, 79.8, 93.50],
    },
    GeoQuery: {
      gain: [7.57, 5.63, 3.54, 2.67, 1.97, 0.95, -0.34, -1.77, -3.71, -6.33],
      rate: [2.87, 7.98, 15.43, 22, 31.70, 44.37, 55.35, 65.41, 77.98, 92.32],
    },
    ArtifactWorld: {
      gain: [13.17, 7.78, 4.93, 3.77, 2.50, 0.82, -0.98, -2.82, -5.31, -8.14],
      rate: [1.37, 4.16, 9.06, 15.89, 29.42, 44.9, 57.13, 67.98, 83.88, 96.84],
    },
    GenFusion: {
      gain: [10.46, 5.12, 2.47, 1.29, -0.01, -1.98, -4.48, -7.50, -10.93, -14.38],
      rate: [3.95, 13.09, 26.57, 37.04, 50.98, 67.98, 81.31, 90.39, 96.14, 98.98],
    },
  };

  // Supplementary Table hq_lq_degradation_all. The 50-scene evaluation is
  // distinct from the PSNR bins above. Each pair is [HQ DR (%), HQ gain (dB)].
  const hqResults = [
    // Stable order across settings, sorted by 9-view loss rate.
    { name: 'GenFusion',     3: [43.56, 0.38], 6: [44.91, 0.21], 9: [46.22, 0.11] },
    { name: 'GeoQuery',      3: [29.61, 2.29], 6: [34.79, 1.62], 9: [40.41, 0.99] },
    { name: 'ArtifactWorld', 3: [29.31, 2.50], 6: [33.98, 1.74], 9: [36.03, 1.58] },
    { name: 'Difix3D',       3: [32.01, 1.63], 6: [31.25, 1.63], 9: [31.88, 1.50] },
    { name: 'GSFixer',       3: [31.01, 2.21], 6: [35.35, 1.57], 9: [29.61, 2.48] },
    { name: '3DGS-Enhancer', 3: [19.03, 2.45], 6: [21.01, 2.14], 9: [18.41, 2.29] },
    { name: 'FVD-Enhancer',  3: [11.82, 5.39], 6: [12.84, 4.72], 9: [13.04, 4.97] },
  ];

  function initHqSummary() {
    const controls = [...document.querySelectorAll('[data-hq-views]')];
    const table = byId('hq-results');
    const rows = hqResults.map(method => {
      const row = table.insertRow();
      row.classList.toggle('hq-ours', method.name === 'FVD-Enhancer');
      row.innerHTML = `
        <th scope="row">${method.name}</th>
        <td><div class="hq-loss"><span class="hq-track" aria-hidden="true"></span><strong></strong></div></td>
        <td></td>`;
      return row;
    });
    function showViews(button) {
      const views = button.dataset.hqViews;
      for (const control of controls) {
        control.classList.toggle('active', control === button);
        control.setAttribute('aria-pressed', control === button);
      }
      rows.forEach((row, i) => {
        const [rate, gain] = hqResults[i][views];
        row.style.setProperty('--fraction', rate / 50);
        row.querySelector('strong').textContent = rate.toFixed(2) + '%';
        row.cells[2].textContent = '+' + gain.toFixed(2) + ' dB';
      });
      byId('hq-setting').textContent = 'High-quality patches on DL3DV-140, ' + views + ' input views';
    }
    controls.forEach(button => button.addEventListener('click', () => showViews(button)));
    showViews(controls.find(button => button.classList.contains('active')));
  }

  function initPatchStudy() {
    const panel = document.querySelector('.patch-study');
    const methods = [...panel.querySelectorAll('.patch-methods button')];
    const slider = byId('patch-bin');
    const plots = [byId('gain-plot'), byId('rate-plot')];
    let data, highlights, timer, visible = false, inspecting = false;
    const x = bin => 38 + 39 * bin;

    function draw(svg, isRate) {
      svg.replaceChildren();
      const y = v => isRate ? 134 - 1.2 * v : 74 - 4 * v;
      const ticks = isRate ? [0, 25, 50, 75, 100] : [-15, -10, -5, 0, 5, 10, 15];
      const band = svgPart(svg, 'rect', { x: x(0), y: 5, width: 39, height: 135, rx: 5, fill: '#e5ebdf' });
      for (const v of ticks) {
        const threshold = v === (isRate ? 50 : 0);
        svgPart(svg, 'line', { x1: x(0), x2: x(10), y1: y(v), y2: y(v), class: threshold ? 'study-threshold' : 'study-grid' });
        svgPart(svg, 'text', { x: 31, y: y(v) + 4, 'text-anchor': 'end' }, v + (isRate ? '%' : ''));
      }
      for (let i = 0; i <= 10; i += 2) {
        svgPart(svg, 'text', { x: x(i), y: 156, 'text-anchor': 'middle' }, i * 5);
      }
      const series = svgPart(svg, 'g', { class: 'study-series' });
      if (isRate) {
        const points = data.rate.map((v, i) => x(i + .5) + ',' + y(v)).join(' ');
        svgPart(series, 'polyline', { points, fill: 'none', stroke: '#be593d', 'stroke-width': 2.6 });
      }
      const marks = data.gain.map((v, i) => {
        const cx = x(i + .5);
        if (isRate) return svgPart(series, 'circle', { cx, cy: y(data.rate[i]), r: 4, fill: '#be593d', stroke: 'white', 'stroke-width': 1.4 });
        return svgPart(series, 'rect', {
          x: cx - 12, width: 24, y: Math.min(y(0), y(v)), height: Math.abs(v) * 4,
          rx: 2, fill: v < 0 ? '#be593d' : '#367754',
        });
      });
      return index => {
        band.setAttribute('x', x(index));
        marks.forEach((mark, j) => {
          if (isRate) mark.setAttribute('r', j === index ? 6 : 3.7);
          else mark.setAttribute('opacity', j === index ? 1 : .55);
        });
      };
    }

    function show(index) {
      slider.value = index;
      const bin = (index * 5) + '–' + (index * 5 + 5) + ' dB';
      const delta = data.gain[index];
      const gain = (delta > 0 ? '+' : '−') + Math.abs(delta).toFixed(2) + ' dB';
      const rate = data.rate[index].toFixed(1) + '%';
      byId('bin-value').textContent = bin;
      byId('patch-gain').textContent = gain;
      byId('patch-gain').classList.toggle('loss', delta < 0);
      byId('patch-rate').textContent = rate;
      slider.setAttribute('aria-valuetext', bin + ' input, mean change ' + gain + ', ' + rate + ' of patches lose PSNR');
      highlights.forEach(highlight => highlight(index));
    }

    function schedule(delay = 1550) {
      clearTimeout(timer);
      if (!visible || inspecting || reducedMotion.matches || document.hidden) return;
      timer = setTimeout(() => {
        show((slider.valueAsNumber + 1) % 10);
        schedule();
      }, delay);
    }

    function select(button) {
      const name = button.textContent;
      data = patchStudy[name];
      for (const b of methods) {
        b.classList.toggle('active', b === button);
        b.setAttribute('aria-pressed', b === button);
      }
      highlights = plots.map((svg, i) => draw(svg, i === 1));
      show(slider.valueAsNumber);
      schedule(3500);
    }
    methods.forEach(button => button.addEventListener('click', () => select(button)));
    slider.addEventListener('input', () => { show(slider.valueAsNumber); schedule(4500); });
    slider.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      slider.setPointerCapture(e.pointerId);
      inspecting = true;
      clearTimeout(timer);
    });
    function release() { inspecting = false; schedule(4500); }
    slider.addEventListener('pointerup', release);
    slider.addEventListener('pointercancel', release);
    slider.addEventListener('lostpointercapture', release);
    for (const svg of plots) {
      function inspect(e) {
        const rect = svg.getBoundingClientRect();
        const px = 438 * (e.clientX - rect.left) / rect.width;
        show(Math.max(0, Math.min(9, Math.floor((px - x(0)) / 39))));
      }
      svg.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        svg.setPointerCapture(e.pointerId);
        inspecting = true;
        clearTimeout(timer);
        inspect(e);
      });
      svg.addEventListener('pointermove', e => {
        if (svg.hasPointerCapture(e.pointerId)) inspect(e);
      });
      svg.addEventListener('lostpointercapture', release);
    }
    select(methods[0]);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) panel.classList.add('revealed');
      schedule();
    }).observe(panel);
    document.addEventListener('visibilitychange', () => schedule());
    reducedMotion.addEventListener('change', () => schedule());
  }


  function initQualityDemo() {
    const video = byId('quality-video');
    const area = byId('quality-player');
    const views = [...area.querySelectorAll('figure')].map(figure => ({
      ctx: figure.querySelector('canvas').getContext('2d'),
      value: figure.querySelector('figcaption span'),
    }));
    const scale = area.querySelector('.quality-scale canvas').getContext('2d');
    const seek = byId('quality-seek');
    const buttons = [...document.querySelectorAll('[data-quality-scene]')];
    const hints = {
      'bus-stop': 'The roofline stays sharp while the lettering on the signs breaks up.',
      classroom: 'The green tables lose their edges even where the back wall stays clear.',
      garden: 'The pond rim looks continuous from some angles and breaks apart from others.',
    };
    const player = mediaControls(video, null, area);
    const fps = 10;
    let scene, frames, trackFrame;

    // Buffer the selected clip early, but keep playback, manual pause and
    // reduced motion under the same visibility controller as other demos.
    const connection = navigator.connection;
    function warm() {
      if (document.hidden || video.hasAttribute('src')) return;
      const light = connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType);
      video.preload = 'auto';
      video.src = light ? video.dataset.src.replace('assets/', 'assets/mobile/') : videoPath(video.dataset.src);
      player.sync();
    }

    // The packed frames use the original 1944 × 1264 coordinates. Round the
    // canvas size independently of the source crop for each rendition.
    function drawViews(row) {
      const sx = video.videoWidth / 1944, sy = video.videoHeight / 1264;
      const w = Math.round(960 * sx), h = Math.round(512 * sy);
      views.forEach(({ ctx, value }, j) => {
        const x = (j % 2) * 984;
        const y = 64 + Math.floor(j / 2) * 592;
        if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
          ctx.canvas.width = w;
          ctx.canvas.height = h;
        }
        ctx.drawImage(video, x * sx, y * sy, 960 * sx, 512 * sy, 0, 0, w, h);
        value.textContent = j
          ? row[j * 2 - 1].toFixed(2) + ' ± ' + row[j * 2].toFixed(2)
          : 'Frame ' + String(row[0]).padStart(3, '0');
      });
    }

    function paint(time) {
      if (video.readyState < 2 || !frames) return;
      const i = Math.min(frames.length - 1, Math.floor((time ?? video.currentTime) * fps + 0.001));
      const row = frames[i];
      drawViews(row);
      trackFrame(row);
      seek.value = i;
      const label = 'Frame ' + row[0];
      byId('quality-position').textContent = label;
      seek.setAttribute('aria-valuetext', label + ', mean patch PSNR ' + [row[1], row[3], row[5]].join(', ') + ' dB for 3, 6 and 9 views');
    }

    function select(i) {
      const next = (i + buttons.length) % buttons.length;
      if (next === scene) return;
      const switching = scene !== undefined;
      scene = next;
      const id = buttons[scene].dataset.qualityScene;
      buttons.forEach((btn, j) => {
        btn.classList.toggle('active', j === scene);
        btn.setAttribute('aria-pressed', j === scene);
      });
      byId('quality-hint').textContent = hints[id];
      frames = qualityFrames[id];
      trackFrame = drawTrajectory(frames);
      trackFrame(frames[0]);
      seek.max = frames.length - 1;
      seek.value = 0;
      byId('quality-position').textContent = 'Frame ' + frames[0][0];
      area.classList.remove('is-paused');
      video.dataset.label = buttons[scene].textContent + ' patch quality video';
      video.dataset.src = 'assets/videos/quality/web/' + id + '.mp4';
      if (switching) {
        video.removeAttribute('src');
        warm();
      }
    }

    onFrames(video, paint);
    video.addEventListener('loadeddata', () => {
      const sx = video.videoWidth / 1944, sy = video.videoHeight / 1264;
      scale.drawImage(video, 342 * sx, 1194 * sy, 1549 * sx, 18 * sy, 0, 0, 1549, 20);
    });
    video.addEventListener('error', () => {
      // Fall back once to the original clip if a web rendition is unavailable.
      if (!video.dataset.src.includes('/quality/web/')) return;
      video.dataset.src = video.dataset.src.replace('/quality/web/', '/quality/') + '?v=2';
      video.removeAttribute('src');
      warm();
    });
    video.addEventListener('ended', () => select(scene + 1));
    video.addEventListener('play', () => area.classList.remove('is-paused'));
    video.addEventListener('pause', () => area.classList.toggle('is-paused', video.paused && !video.ended));
    video.addEventListener('loadeddata', () => area.classList.toggle('is-paused', video.paused));
    buttons.forEach((btn, i) => btn.addEventListener('click', () => select(i)));
    bindVideoGestures(video, player, delta => select(scene + delta));
    seek.addEventListener('input', () => {
      if (video.readyState < 1) return;
      player.toggle(true);
      video.currentTime = (seek.valueAsNumber + 0.1) / fps;
    });
    select(0);

    // A direct jump can buffer immediately. On ordinary scroll, allow a
    // short pass-through window so jumping to later sections stays cheap.
    const targets = 'a[href="#observations"], a[href="#insights"]';
    document.querySelectorAll(targets).forEach(link => link.addEventListener('click', warm));
    if (['#observations', '#insights'].includes(location.hash)) warm();
    let pending;
    const approach = new IntersectionObserver(([entry]) => {
      clearTimeout(pending);
      if (!entry.isIntersecting || video.hasAttribute('src')) return;
      if (connection?.saveData) return warm();
      pending = setTimeout(() => {
        const distance = Math.abs(area.getBoundingClientRect().top - entry.boundingClientRect.top);
        if (distance < innerHeight / 2) warm();
      }, 150);
    }, {rootMargin: connection?.saveData ? '0px' : '960px 0px'});
    approach.observe(area);
    video.addEventListener('loadstart', () => {
      clearTimeout(pending);
      approach.disconnect();
    }, {once: true});
  }


  function initStory() {
    const video = byId('story-video');
    const seek = byId('story-seek');
    const input = byId('story-input');
    const stages = document.querySelector('.stages');
    const contexts = [...stages.querySelectorAll('canvas')].map(c => c.getContext('2d'));
    const counter = byId('story-frame');
    const preview = new Image();
    let original = false, lastSource, lastFrame, lastMode;

    function paint(time) {
      const source = video.readyState >= 2 ? video : preview;
      const w = (source === video ? video.videoWidth : preview.naturalWidth) / 2;
      const h = (source === video ? video.videoHeight : preview.naturalHeight) / 2;
      if (!w || !h || video.seeking) return;
      const frame = source === preview ? 0 : Math.min(46, Math.floor((time ?? video.currentTime) * 10 + .001));
      if (source === lastSource && frame === lastFrame && original === lastMode) return;
      lastSource = source;
      lastFrame = frame;
      lastMode = original;
      // The preview and both MP4 sizes have the same 2 × 2 layout.
      contexts.forEach((ctx, i) => {
        const tile = original ? 3 : i;
        const {canvas} = ctx;
        if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
        ctx.drawImage(source, tile % 2 * w, Math.floor(tile / 2) * h, w, h, 0, 0, w, h);
      });
      seek.value = frame;
      counter.value = String(frame + 1).padStart(2, '0') + ' / 47';
    }

    // Fetch one small first frame and prime the decoder. Playback itself
    // remains controlled by visibility, the pause button and reduced motion.
    preview.onload = () => paint();
    function warmPreview() {
      if (!preview.src) preview.src = 'assets/videos/glass-stages.webp';
    }
    onFrames(video, paint);
    const player = mediaControls(video, byId('story-toggle'), stages, warmPreview);
    prepareDemo('method', stages, warmPreview, player.warm);
    input.addEventListener('click', () => {
      original = !original;
      input.textContent = original ? 'Show stages' : 'Show input';
      input.setAttribute('aria-pressed', original);
      stages.classList.toggle('original', original);
      paint();
    });
    seek.addEventListener('input', () => {
      player.toggle(true);
      video.currentTime = (seek.valueAsNumber + 0.1) / 10;
    });
  }


  const GRID_CATALOG = {
    qf: [
      {
        id: 'grid_qf_dl3dv_3v',
        scene: 'Entrance', label: 'DL3DV-140 · 3v (Glass Entrance)',
        caption: '<b>DL3DV-140 &middot; 3 Views</b> &mdash; Compare the glass doors and ceiling beams.',
      },
      {
        id: 'grid_qf_dl3dv_6v',
        scene: 'Salon', label: 'DL3DV-140 · 6v (Barber Chairs)',
        caption: '<b>DL3DV-140 &middot; 6 Views</b> &mdash; Follow the edges of the barber chairs and wall tiles.',
      },
      {
        id: 'grid_qf_tnt_3v',
        scene: 'Loader', label: 'Tanks & Temples · 3v (Caterpillar)',
        caption: '<b>Tanks &amp; Temples &middot; 3 Views (Zero-Shot)</b> &mdash; Compare the cab and rear tire of the Caterpillar loader.',
      },
      {
        id: 'grid_qf_re10k_3v',
        scene: 'Living room', label: 'RealEstate10K · 3v (Living Room)',
        caption: '<b>RealEstate10K &middot; 3 Views (Zero-Shot)</b> &mdash; Look at the fireplace and the adjoining wall.',
      },
    ],
    qe: [
      {
        id: 'grid_qe_dl3dv_3v',
        scene: 'Entrance', label: 'DL3DV-140 · 3v (Glass Entrance)',
        caption: '<b>DL3DV-140 &middot; 3 Views</b> &mdash; Follow the door frames as the camera moves.',
      },
      {
        id: 'grid_qe_tnt_6v',
        scene: 'Truck', label: 'Tanks & Temples · 6v (Truck)',
        caption: '<b>Tanks &amp; Temples &middot; 6 Views (Zero-Shot)</b> &mdash; Compare the truck bed and wheel arches.',
      },
      {
        id: 'grid_qe_m360_3v',
        scene: 'Bonsai', label: 'Mip-NeRF 360 · 3v (Bonsai)',
        caption: '<b>Mip-NeRF 360 &middot; 3 Views (Zero-Shot)</b> &mdash; Compare the fine leaves on the bonsai.',
      },
      {
        id: 'grid_qe_re10k_3v',
        scene: 'Patio', label: 'RealEstate10K · 3v (Patio)',
        caption: '<b>RealEstate10K &middot; 3 Views (Zero-Shot)</b> &mdash; Follow the gazebo post and the paving stones as the camera moves.',
      },
    ],
  };

  // Sample all eight methods from a single decoded frame. Captions stay
  // legible on phones and the video remains the one gesture / keyboard target.
  function initGridTiles(video, preview) {
    const grid = document.querySelector('.grid-tiles');
    const methods = ['Initial 3DGS', 'Difix3D', 'GeoQuery', 'GenFusion',
      'GSFixer', 'ArtifactWorld', 'FVD-Enhancer (Ours)', 'Ground truth'];
    const tiles = [6, 7, 0, 1, 2, 3, 4, 5].map(slot => {
      const figure = document.createElement('figure');
      const title = document.createElement('figcaption');
      title.textContent = methods[slot];
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      figure.append(title, canvas);
      grid.append(figure);
      return {slot, ctx: canvas.getContext('2d', {alpha: false})};
    });

    function paint() {
      // Both layouts can show the same small first frame until the video decodes.
      const ready = video.readyState >= 2 && video.videoWidth > 0;
      if (!ready && !preview.naturalWidth) return;
      if (preview.hidden !== ready) preview.hidden = ready;
      if (!compactScreen.matches) return;
      const source = ready ? video : preview;
      const width = ready ? video.videoWidth : preview.naturalWidth;
      const height = ready ? video.videoHeight : preview.naturalHeight;
      // Layout of the packed source: 8 px padding, 36 px labels, 6 px gaps.
      const wide = width / height > 3;
      const w = wide ? 512 : 504, h = wide ? 288 : 336;
      const sx = width / (4 * w + 34), sy = height / (2 * h + 94);
      for (const {slot, ctx} of tiles) {
        const x = 8 + (slot % 4) * (w + 6), y = 44 + Math.floor(slot / 4) * (h + 42);
        // Trim two pixels of padding from the highlighted tile's outline.
        const dw = Math.round(w * sx), dh = Math.round(h * sy);
        if (ctx.canvas.width !== dw || ctx.canvas.height !== dh) {
          ctx.canvas.width = dw;
          ctx.canvas.height = dh;
        }
        ctx.drawImage(source, (x + 2) * sx, (y + 2) * sy,
          (w - 4) * sx, (h - 4) * sy, 0, 0, dw, dh);
      }
    }
    onFrames(video, paint);
    compactScreen.addEventListener('change', paint);
    preview.addEventListener('load', paint);
    video.addEventListener('emptied', () => {
      if (preview.naturalWidth) return paint();
      for (const {ctx} of tiles) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    });
  }

  function initGridGallery() {
    const video = document.getElementById('grid-video');
    const pillsWrap = document.getElementById('grid-scene-pills');
    const caption = document.getElementById('grid-caption');
    const tabBtns = [...document.querySelectorAll('[data-grid-tab]')];
    const scrub = document.getElementById('grid-scrub');
    if (!video || !pillsWrap) return;

    let currentTab = tabBtns[0].dataset.gridTab;
    let currentItem;
    let scrubbing = false;
    const wrap = video.parentElement;
    const preview = wrap.querySelector('.grid-preview');

    initGridTiles(video, preview);
    const player = mediaControls(video, null, wrap, warmPreview);

    function relativeItem(delta) {
      const list = GRID_CATALOG[currentTab];
      return list[(list.indexOf(currentItem) + delta + list.length) % list.length];
    }
    const clipPath = item => 'assets/videos/' + item.id + '.mp4?v=4';
    const stillPath = item => 'assets/videos/grid-previews/' + item.id + '.webp';
    function warmPreview() {
      if (!preview.hasAttribute('src')) preview.src = stillPath(currentItem);
    }

    // Keep one scene ahead, without competing with the current comparison.
    const nextPreview = new Image();
    const nextClip = document.createElement('video');
    nextClip.preload = 'auto';
    function warmNext() {
      if (video.paused || video.seeking || document.hidden || video.currentTime < 1.25) return;
      const network = navigator.connection;
      if (network?.saveData || ['slow-2g', '2g'].includes(network?.effectiveType)) return;
      const next = relativeItem(1);
      if (nextPreview.getAttribute('src') !== stillPath(next)) nextPreview.src = stillPath(next);
      const ranges = video.buffered;
      if (!ranges.length || ranges.end(ranges.length - 1) < video.duration - .1) return;
      const path = player.source(clipPath(next));
      if (nextClip.getAttribute('src') !== path) nextClip.src = path;
    }

    function loadGrid(item) {
      if (currentItem === item) return;
      const switching = !!currentItem;
      currentItem = item;
      const bonsai = item.id.includes('_m360_');
      wrap.style.setProperty('--tile-ratio', bonsai ? '3 / 2' : '16 / 9');
      wrap.style.setProperty('--grid-ratio', bonsai ? '2050 / 766' : '2082 / 670');
      caption.innerHTML = item.caption;
      video.dataset.src = clipPath(item);
      if (switching) {
        preview.hidden = true;
        preview.removeAttribute('src');
        video.removeAttribute('src');
        video.load();
        player.warm();
      }
      scrub.value = '0';
      player.sync();
      pillsWrap.querySelectorAll('.scene-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.gridId === item.id);
        p.setAttribute('aria-pressed', p.dataset.gridId === item.id);
      });
    }

    function renderPills() {
      pillsWrap.innerHTML = '';
      GRID_CATALOG[currentTab].forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'scene-pill';
        b.dataset.gridId = item.id;
        b.title = item.label;
        b.setAttribute('aria-label', item.label);
        const scene = document.createElement('span');
        scene.textContent = item.scene;
        const detail = document.createElement('span');
        detail.textContent = item.label;
        b.append(scene, detail);
        b.addEventListener('click', () => loadGrid(item));
        pillsWrap.appendChild(b);
      });
    }

    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (currentTab === btn.dataset.gridTab) return;
        currentTab = btn.dataset.gridTab;
        tabBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', active);
        });
        renderPills();
        loadGrid(GRID_CATALOG[currentTab][0]);
      });
    });

    function advance() {
      if (video.ended && !player.paused && !scrubbing && !video.matches(':active')) {
        loadGrid(relativeItem(1));
      }
    }
    bindVideoGestures(video, player, delta => loadGrid(relativeItem(delta)));
    video.addEventListener('ended', advance);
    video.addEventListener('lostpointercapture', advance);
    video.addEventListener('timeupdate', warmNext);
    scrub.addEventListener('pointerdown', () => { scrubbing = true; });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      scrub.addEventListener(event, () => { scrubbing = false; advance(); });
    }
    scrub.addEventListener('input', () => {
      if (video.duration) video.currentTime = (scrub.valueAsNumber / 1000) * video.duration;
    });
    video.addEventListener('timeupdate', () => {
      if (!scrubbing && video.duration) scrub.value = String(Math.round((video.currentTime / video.duration) * 1000));
    });

    renderPills();
    loadGrid(GRID_CATALOG[currentTab][0]);

    prepareDemo('comparisons', wrap, warmPreview, player.warm);
  }

  // =========================================================================
  // 5. DISTORTION MAP VIDEO + INTERACTIVE 5-SCENE x 3/6/9-VIEW OVERLAY INSPECTOR
  // =========================================================================
  const MASK_SCENES = [
    { slug: 'dl3dv_statue', title: 'Park statue', meta: 'DL3DV-140 · Outdoor' },
    { slug: 'dl3dv_bookstore', title: 'Bookstore', meta: 'DL3DV-140 · Indoor' },
    { slug: 'm360_garden', title: 'Garden', meta: 'Mip-NeRF 360 · Zero-shot' },
    { slug: 'tnt_truck', title: 'Truck', meta: 'Tanks & Temples · Zero-shot' },
    { slug: 're10k_staircase', title: 'Staircase', meta: 'RealEstate10K · Zero-shot' },
  ];

  function initMaskVideos() {
    const video = byId('mask-video');
    const clips = [...document.querySelectorAll('[data-mask-clip]')];
    const player = mediaControls(video, byId('mask-vid-btn'), video.parentElement);
    const canvas = byId('mask-compact');
    const compact = matchMedia('(max-width: 720px)');
    let current = -1;
    const saveData = navigator.connection?.saveData;
    const previews = clips.map((_, i) => {
      const frame = new Image();
      frame.onload = () => { if (current === i && video.readyState < 2) paint(); };
      return frame;
    });

    function preview(i) {
      const frame = previews[i];
      if (!frame.src) frame.src = 'assets/videos/mask-previews/' + clips[i].dataset.maskClip + '.webp';
      return frame;
    }

    // Prime only the selected stream. The visibility controller still owns playback.
    function loadClip() {
      video.poster = preview(current).src;
      video.preload = 'auto';
      video.src = videoPath(video.dataset.src);
      video.load();
      paint();
    }
    function warm() {
      if (!document.hidden && !video.hasAttribute('src')) loadClip();
    }

    // Play the scenes in sequence until the viewer picks one to inspect.
    function select(index, loop = true) {
      video.loop = loop || reducedMotion.matches;
      const next = (index + clips.length) % clips.length;
      if (next === current) return;
      const initial = current < 0;
      current = next;
      clips.forEach((button, i) => button.setAttribute('aria-pressed', i === current));
      const button = clips[current];
      byId('mask-clip-name').textContent = button.title;
      video.setAttribute('aria-label', button.title + ' · 3DGS input, predicted and ground-truth distortion maps');
      video.dataset.src = 'assets/videos/mask_trajectory_' + button.dataset.maskClip + '_v3.mp4?v=2';
      if (!initial) loadClip();
      player.sync();
    }

    // Repack the five 384 × 216 panels from the same decoded frame on phones.
    const labels = [...document.querySelectorAll('.mask-methods span')].map(el => el.textContent);
    const gradient = byId('mask-gradient');
    let scaleReady = false;
    function paint() {
      if (!compact.matches && scaleReady) return;
      const source = video.readyState >= 2 ? video : previews[current];
      if (source !== video && !source?.naturalWidth) return;
      // All four clips share the same scale. Sample it once without the embedded captions.
      if (!scaleReady) {
        gradient.getContext('2d').drawImage(source, 812, 273, 340, 8, 0, 0, 340, 8);
        scaleReady = true;
      }
      if (!compact.matches) return;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f6f7f0';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px system-ui';
      labels.forEach((name, i) => {
        const slot = i === 0 ? 0 : i + 1;
        const x = 8 + (slot % 2) * 392, y = 8 + Math.floor(slot / 2) * 268;
        ctx.fillStyle = i === 3 ? '#305c44' : '#e7ece0';
        ctx.fillRect(x, y, 384, 44);
        ctx.fillStyle = i === 3 ? 'white' : '#222c24';
        ctx.fillText(name, x + 192, y + 32);
        ctx.drawImage(source, 10 + 390 * i, 46, 384, 216, x, y + 44, 384, 216);
      });
      ctx.fillText('Distortion', 592, 102);
      ctx.drawImage(gradient, 422, 128, 340, 22);
      ctx.font = '26px system-ui';
      ctx.fillText('Low (0.0)', 482, 192);
      ctx.fillText('High (1.0)', 696, 192);
    }
    onFrames(video, paint);
    compact.addEventListener('change', paint);
    clips.forEach((button, i) => button.addEventListener('click', () => select(i)));
    bindVideoGestures(video, player, delta => select(current + delta));
    video.addEventListener('ended', () => select(current + 1, false));
    select(0, false);

    // Prepare the stills for instant scene changes, without fetching four MP4s.
    if (!saveData) video.addEventListener('playing', () => {
      clips.forEach((_, i) => preview(i));
    }, {once: true});

    document.querySelectorAll('nav a[href="#mask-demo"]').forEach(link => link.addEventListener('click', warm));
    if (location.hash === '#mask-demo') warm();
    let nearby = false;
    function onApproach() {
      if (nearby && !video.hasAttribute('src') && !deferDuringScroll(onApproach)) warm();
    }
    const approach = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      if (!nearby || video.hasAttribute('src')) return;
      video.poster = preview(current).src;
      onApproach();
    }, {rootMargin: saveData ? '0px' : '420px 0px'});
    approach.observe(video.parentElement);
    video.addEventListener('loadstart', () => approach.disconnect(), {once: true});
  }

  function initMaskInspector() {
    initMaskVideos();
    const track = byId('mask-track');
    const viewBtns = [...document.querySelectorAll('[data-mask-view]')];
    const opSlider = byId('mask-opacity-slider');
    const baseBtns = [...document.querySelectorAll('[data-mask-base]')];
    let currentView = '3';
    let currentBase = 'lq';

    const slides = MASK_SCENES.map(({slug, title, meta}) => {
      const node = document.createElement('figure');
      node.className = 'reel-item';
      const stage = document.createElement('div');
      stage.className = 'mask-overlay-stage';
      const base = new Image();
      const heat = new Image();
      base.loading = heat.loading = 'lazy';
      base.draggable = heat.draggable = false;
      heat.className = 'mask-heat';
      heat.alt = 'Predicted distortion map';
      stage.append(base, heat);
      const caption = document.createElement('figcaption');
      const heading = document.createElement('strong');
      heading.textContent = title;
      caption.append(heading, meta);
      node.append(stage, caption);
      track.append(node);
      const thumb = 'assets/masks/' + slug + '_v3/gt_image.webp';
      return { node, base, heat, slug, name: title + ' · ' + meta, thumb };
    });
    const reel = createSceneReel(byId('mask-reel'), () => compactScreen.matches ? 1 : 2, (_, label) => {
      byId('mask-current').textContent = label;
    });

    function directory(slide) {
      return 'assets/masks/' + slide.slug + '_v' + currentView + '/';
    }
    function updateOverlay() {
      const pct = opSlider.valueAsNumber;
      track.style.setProperty('--overlay-opacity', pct / 100);
      byId('mask-opacity-value').textContent = pct + '%';
    }
    function updateInputs() {
      slides.forEach(slide => {
        slide.base.src = directory(slide) + currentBase + '.webp';
        slide.base.alt = slide.name + (currentBase === 'gt_image' ? ', ground truth' : ', initial 3DGS render');
      });
      track.style.setProperty('--prev-scene', 'url("' + slides.at(-1).base.src + '")');
      track.style.setProperty('--next-scene', 'url("' + slides[0].base.src + '")');
    }
    function setViews(view) {
      currentView = view;
      viewBtns.forEach(btn => {
        const active = btn.dataset.maskView === view;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active);
      });
      slides.forEach(slide => { slide.heat.src = directory(slide) + 'ours.webp'; });
      updateInputs();
    }

    viewBtns.forEach(btn => btn.addEventListener('click', () => setViews(btn.dataset.maskView)));

    // Match the eight-second comparison sweep, resuming from the user's last opacity.
    let visible = false, rising = true, pointer = null;
    let frame = 0, idleTimer = 0;
    function syncSweep() {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden || reducedMotion.matches || pointer !== null || idleTimer) return;

      const start = performance.now();
      const phase = (rising ? 1 : -1) * Math.acos(1 - opSlider.valueAsNumber / 50);
      function sweep(now) {
        const angle = phase + Math.max(0, now - start) * Math.PI / 4000;
        const pct = Math.round(50 - 50 * Math.cos(angle));
        rising = Math.sin(angle) >= 0;
        if (pct !== opSlider.valueAsNumber) {
          opSlider.valueAsNumber = pct;
          updateOverlay();
        }
        frame = requestAnimationFrame(sweep);
      }
      frame = requestAnimationFrame(sweep);
    }
    function waitForIdle() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimer = 0;
        syncSweep();
      }, 4000);
      cancelAnimationFrame(frame);
    }
    opSlider.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      cancelAnimationFrame(frame);
    });
    function release(e) {
      if (pointer === null || (e.type !== 'blur' && e.pointerId !== pointer)) return;
      pointer = null;
      waitForIdle();
    }
    for (const event of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(event, release);
    opSlider.addEventListener('input', () => {
      updateOverlay();
      if (pointer === null) waitForIdle();
    });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncSweep();
    }).observe(track.parentElement);
    document.addEventListener('visibilitychange', syncSweep);
    reducedMotion.addEventListener('change', syncSweep);

    baseBtns.forEach(button => button.addEventListener('click', () => {
      currentBase = button.dataset.maskBase;
      baseBtns.forEach(btn => {
        btn.classList.toggle('active', btn === button);
        btn.setAttribute('aria-pressed', btn === button);
      });
      updateInputs();
    }));
    updateOverlay();
    compactScreen.addEventListener('change', () => reel.layout());
    reel.layout(slides);
    setViews(currentView);
  }

  // =========================================================================
  // 7. GRAND FINALE: 3D GEOMETRY RECOVERY EXPLORER
  // =========================================================================
  const GEO_METHODS = [
    { key: '3dgs', name: 'Initial 3DGS' },
    { key: 'difix', name: 'Difix3D' },
    { key: 'gsfixer', name: 'GSFixer' },
    { key: 'artifactworld', name: 'ArtifactWorld' },
    { key: 'ours', name: 'FVD-Enhancer (Ours · 1.00× Budget)', short: 'Ours' },
    { key: 'gt', name: 'Full-View Reference (GT)', short: 'GT' },
  ];
  const GEO_ZERO_SHOT_METHODS = GEO_METHODS.filter(m => m.key !== 'artifactworld');
  const GEO_SCENES = [
    {
      id: 'statue', label: 'DL3DV-140', short: 'DL3DV',
      methods: GEO_METHODS,
      caption: '<b>Exhibition hall statue · 9 views.</b> Compare the outline of the statue against the background in the depth map.',
    },
    {
      id: 'tnt', label: 'Tanks & Temples', short: 'TnT',
      methods: GEO_ZERO_SHOT_METHODS,
      caption: '<b>Caterpillar · Zero-shot.</b> Look at the tread on the loader’s front tire and the gap between the tire and the lifting arm.',
    },
    {
      id: 're10k', label: 'RealEstate10K', short: 'RE10K',
      methods: GEO_ZERO_SHOT_METHODS,
      caption: '<b>Staircase · Zero-shot.</b> Follow the stair railing in the RGB image and see how it separates from the wall in the depth map.',
    },
    {
      id: 'm360', label: 'Mip-NeRF 360', short: 'M360',
      methods: GEO_ZERO_SHOT_METHODS,
      caption: '<b>Living room · Zero-shot.</b> Look for the narrow strip of wood flooring beside the rug.',
    },
  ];

  function initGeometryExplorer() {
    const scenePills = document.getElementById('geo-scene-pills');
    const methodPills = document.getElementById('geo-method-pills');
    const rowsWrap = document.getElementById('geo-rows');
    const caption = document.getElementById('geo-caption');
    if (!scenePills || !rowsWrap) return;

    let currentScene = GEO_SCENES[0];
    let currentMethod = '3dgs';

    function buildGeoRow(sceneId, methodObj) {
      const dir = `assets/geometry/${sceneId}`;
      const isOurs = methodObj.key === 'ours';
      const row = document.createElement('div');
      row.className = `geo-row ${isOurs ? 'is-ours' : ''}`;
      row.innerHTML = `
        <div class="geo-row-label">${isOurs ? '★ ' : ''}${methodObj.name}</div>
        <div class="geo-grid">
          <div class="geo-rgb-pair">
            <img src="${dir}/${methodObj.key}_rgb.webp" alt="${methodObj.name} rendered RGB" loading="lazy">
            <img src="${dir}/${methodObj.key}_inset.webp" alt="${methodObj.name} zoomed inset" loading="lazy">
          </div>
          <img src="${dir}/${methodObj.key}_depth.webp" alt="${methodObj.name} rendered depth" loading="lazy">
          <img src="${dir}/${methodObj.key}_front.webp" alt="${methodObj.name} 3D Gaussians front view" loading="lazy">
          <img src="${dir}/${methodObj.key}_top.webp" alt="${methodObj.name} 3D Gaussians top view" loading="lazy">
          <span>Depth</span><span>Front</span><span>Top</span>
        </div>
      `;
      return row;
    }

    function renderRows() {
      rowsWrap.innerHTML = '';
      caption.innerHTML = currentScene.caption;
      const selObj = currentScene.methods.find(m => m.key === currentMethod) || currentScene.methods[0];
      const oursObj = currentScene.methods.find(m => m.key === 'ours');
      rowsWrap.appendChild(buildGeoRow(currentScene.id, selObj));
      if (selObj.key !== 'ours' && oursObj) {
        rowsWrap.appendChild(buildGeoRow(currentScene.id, oursObj));
      }
    }

    function renderMethods() {
      methodPills.innerHTML = '';
      if (!currentScene.methods.some(m => m.key === currentMethod)) currentMethod = '3dgs';
      currentScene.methods.forEach(m => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pill-btn ${m.key === currentMethod ? 'pill-btn-primary' : ''}`;
        b.textContent = m.short || m.name;
        b.title = m.name;
        b.setAttribute('aria-label', m.name);
        b.setAttribute('aria-pressed', m.key === currentMethod);
        b.addEventListener('click', () => {
          currentMethod = m.key;
          for (const option of methodPills.children) {
            option.setAttribute('aria-pressed', option === b);
            option.classList.toggle('pill-btn-primary', option === b);
          }
          renderRows();
        });
        methodPills.appendChild(b);
      });
    }

    GEO_SCENES.forEach(sc => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `scene-pill ${sc.id === currentScene.id ? 'active' : ''}`;
      b.title = sc.label;
      b.setAttribute('aria-label', sc.label + ' (' + sc.short + ')');
      b.setAttribute('aria-pressed', sc.id === currentScene.id);
      const full = document.createElement('span');
      full.textContent = sc.label;
      const compact = document.createElement('span');
      compact.className = 'geo-short';
      compact.textContent = sc.short;
      b.append(full, compact);
      b.addEventListener('click', () => {
        currentScene = sc;
        scenePills.querySelectorAll('.scene-pill').forEach(p => {
          p.classList.toggle('active', p === b);
          p.setAttribute('aria-pressed', p === b);
        });
        renderMethods();
        renderRows();
      });
      scenePills.appendChild(b);
    });

    renderMethods();
    renderRows();
  }

  // =========================================================================
  // 8. COPY BIBTEX
  // =========================================================================
  const copyBtn = document.getElementById('copy-bibtex-btn');
  const bibEl = document.getElementById('bibtex-code');
  if (copyBtn && bibEl) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(bibEl.textContent).then(() => {
        copyBtn.textContent = 'Copied ✓';
        setTimeout(() => { copyBtn.textContent = 'Copy BibTeX'; }, 1800);
      }).catch(() => {});
    });
  }

  initNavigation();
  initTeaser();
  initSplitExplorer();
  initQualityDemo();
  initPatchStudy();
  initHqSummary();
  initStory();
  initGridGallery();
  initConsistency();
  initMaskInspector();
  initGeometryExplorer();
})();
