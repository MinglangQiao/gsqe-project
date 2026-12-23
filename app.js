// Interactive controllers for FVD-Enhancer Project Page:
//  - Hero teaser play/pause
//  - Module 2: Zero-drift packed split-screen video comparator (QF & QE)
//  - Module 4: Synchronized 2x4 multi-method video gallery (QF & QE)
//  - Module 5: Dynamic error-mask video + interactive 5-scene x 3/6/9-view overlay inspector
//  - Module 7: 3D Geometry Recovery Explorer (RGB + Depth + Front/Top Gaussians)
//  - Module 8: BibTeX clipboard copy
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // =========================================================================
  // 1. HERO TEASER TOGGLE
  // =========================================================================
  const teaserVideo = document.getElementById('teaser-video');
  const teaserToggle = document.getElementById('teaser-toggle');
  if (teaserVideo && teaserToggle) {
    teaserToggle.addEventListener('click', () => {
      if (teaserVideo.paused) {
        teaserVideo.play().catch(() => {});
        teaserToggle.textContent = 'Pause';
      } else {
        teaserVideo.pause();
        teaserToggle.textContent = 'Play';
      }
    });
  }

  // =========================================================================
  // 2. ZERO-DRIFT PACKED SPLIT VIDEO EXPLORER
  // =========================================================================
  const SPLIT_CATALOG = {
    qf: [
      {
        id: 'split_qf_dl3dv_3v',
        title: 'Glass Entrance',
        meta: 'DL3DV-140 · 3 Views',
        aspect: '16-9',
        caption: '<b>DL3DV-140 &middot; 3 Views (QF)</b> &mdash; Glass Entrance. Floaters removed and door frames restored.',
      },
      {
        id: 'split_qf_dl3dv_6v',
        title: 'Barber Chairs',
        meta: 'DL3DV-140 · 6 Views',
        aspect: '16-9',
        caption: '<b>DL3DV-140 &middot; 6 Views (QF)</b> &mdash; Barber Chairs. Sharp silhouettes and clean wall geometry.',
      },
      {
        id: 'split_qf_dl3dv_9v',
        title: 'Courtyard',
        meta: 'DL3DV-140 · 9 Views',
        aspect: '16-9',
        caption: '<b>DL3DV-140 &middot; 9 Views (QF)</b> &mdash; Courtyard. Coherent outdoor rug, seating, and foliage.',
      },
      {
        id: 'split_qf_tnt_3v',
        title: 'Caterpillar',
        meta: 'Tanks & Temples · 3v',
        aspect: '16-9',
        caption: '<b>Tanks &amp; Temples &middot; 3 Views (Zero-Shot QF)</b> &mdash; Caterpillar. Crisp cab and wheel details.',
      },
      {
        id: 'split_qf_re10k_3v',
        title: 'Living Room',
        meta: 'RealEstate10K · 3v',
        aspect: '16-9',
        caption: '<b>RealEstate10K &middot; 3 Views (Zero-Shot QF)</b> &mdash; Living Room. Ghosting removed, clean areas preserved.',
      },
      {
        id: 'split_qf_m360_6v',
        title: 'Kitchen (Lego)',
        meta: 'Mip-NeRF 360 · 6v',
        aspect: '3-2',
        caption: '<b>Mip-NeRF 360 &middot; 6 Views (Zero-Shot QF)</b> &mdash; Kitchen. Streaks cleared around tabletop &amp; Lego.',
      },
    ],
    qe: [
      {
        id: 'split_qe_dl3dv_3v',
        title: 'Glass Entrance (QE)',
        meta: 'DL3DV-140 · 3 Views',
        aspect: '16-9',
        caption: '<b>DL3DV-140 &middot; 3 Views (Direct QE)</b> &mdash; Few-step video enhancement before 3DGS fine-tuning.',
      },
      {
        id: 'split_qe_m360_3v',
        title: 'Bonsai (QE)',
        meta: 'Mip-NeRF 360 · 3v',
        aspect: '3-2',
        caption: '<b>Mip-NeRF 360 &middot; 3 Views (Zero-Shot QE)</b> &mdash; Crisp bonsai foliage and wheel contours.',
      },
    ],
  };

  function initSplitExplorer() {
    const stage = document.getElementById('split-stage');
    const video = document.getElementById('split-video');
    const canvas = document.getElementById('split-canvas');
    const divider = document.getElementById('split-divider');
    const range = document.getElementById('split-range');
    const caption = document.getElementById('split-caption');
    const thumbs = document.getElementById('split-thumbs');
    const stageBtns = [...document.querySelectorAll('[data-split-stage]')];
    const playBtn = document.getElementById('split-play-btn');
    const zoomBtn = document.getElementById('split-zoom-btn');
    const sweepBtn = document.getElementById('split-sweep-btn');
    if (!canvas || !video) return;
    const ctx = canvas.getContext('2d');

    let currentStage = 'qf';
    let currentScene = SPLIT_CATALOG.qf[0];
    let splitPct = 48;
    let zoomed = false;
    let sweepRaf = 0;

    function setSplit(val) {
      splitPct = Math.max(2, Math.min(98, val));
      range.value = String(splitPct);
      stage.style.setProperty('--split', `${splitPct}%`);
    }

    function stopSweep() {
      cancelAnimationFrame(sweepRaf);
      sweepRaf = 0;
      stage.classList.remove('sweeping');
      sweepBtn.textContent = 'Sweep Enhancement ▷';
    }

    function startSweep() {
      stopSweep();
      if (reducedMotion.matches) {
        setSplit(12);
        return;
      }
      stage.classList.add('sweeping');
      sweepBtn.textContent = 'Stop Sweep □';
      const t0 = performance.now();
      function step(now) {
        const u = Math.min(1, (now - t0) / 2600);
        const eased = u * u * (3 - 2 * u);
        setSplit(86 - eased * 74);
        if (u < 1) sweepRaf = requestAnimationFrame(step);
        else stopSweep();
      }
      sweepRaf = requestAnimationFrame(step);
    }

    function loadScene(scene) {
      currentScene = scene;
      stage.classList.toggle('aspect-3-2', scene.aspect === '3-2');
      caption.innerHTML = scene.caption;
      video.src = `assets/videos/${scene.id}.mp4`;
      video.load();
      video.play().catch(() => {});
      playBtn.textContent = 'Pause Video';
      thumbs.querySelectorAll('.thumb-card').forEach(el => {
        el.classList.toggle('active', el.dataset.sceneId === scene.id);
      });
    }

    function renderThumbs() {
      const list = SPLIT_CATALOG[currentStage];
      thumbs.innerHTML = '';
      list.forEach(scene => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `thumb-card ${scene.id === currentScene.id ? 'active' : ''}`;
        btn.dataset.sceneId = scene.id;
        btn.innerHTML = `
          <img src="assets/videos/thumbs/thumb_${scene.id}.webp" alt="${scene.title}" loading="lazy">
          <strong>${scene.title}</strong>
          <span>${scene.meta}</span>
        `;
        btn.addEventListener('click', () => loadScene(scene));
        thumbs.appendChild(btn);
      });
    }

    stageBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        currentStage = btn.dataset.splitStage;
        stageBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        currentScene = SPLIT_CATALOG[currentStage][0];
        renderThumbs();
        loadScene(currentScene);
      });
    });

    range.addEventListener('input', () => {
      stopSweep();
      setSplit(range.valueAsNumber);
    });
    sweepBtn.addEventListener('click', () => (sweepRaf ? stopSweep() : startSweep()));
    playBtn.addEventListener('click', () => {
      if (video.paused) {
        video.play().catch(() => {});
        playBtn.textContent = 'Pause Video';
      } else {
        video.pause();
        playBtn.textContent = 'Play Video';
      }
    });
    zoomBtn.addEventListener('click', () => {
      zoomed = !zoomed;
      zoomBtn.setAttribute('aria-pressed', String(zoomed));
      zoomBtn.textContent = zoomed ? 'Zoom 1.0×' : 'Zoom 1.7×';
    });

    // Continuous 60fps canvas blit from single packed [Left | Right] video stream -> 0 frame drift!
    function drawVideoFrame() {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (vw > 0 && vh > 0) {
        const halfW = vw / 2;
        if (canvas.width !== halfW || canvas.height !== vh) {
          canvas.width = halfW;
          canvas.height = vh;
        }
        const splitX = Math.round((splitPct / 100) * canvas.width);
        const z = zoomed ? 1.7 : 1.0;
        const srcW = halfW / z;
        const srcH = vh / z;
        const ox = (halfW - srcW) / 2;
        const oy = (vh - srcH) / 2;

        // Right side: FVD-Enhancer (Ours)
        ctx.drawImage(video, halfW + ox, oy, srcW, srcH, 0, 0, canvas.width, canvas.height);

        // Left side clipped to splitX: Initial Sparse-View 3DGS
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, canvas.height);
        ctx.clip();
        ctx.drawImage(video, ox, oy, srcW, srcH, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      requestAnimationFrame(drawVideoFrame);
    }

    renderThumbs();
    loadScene(currentScene);
    setSplit(48);
    requestAnimationFrame(drawVideoFrame);
  }

  // =========================================================================
  // 4. MULTI-METHOD 2x4 SYNCHRONIZED VIDEO GALLERY
  // =========================================================================
  const GRID_CATALOG = {
    qf: [
      {
        id: 'grid_qf_dl3dv_3v',
        label: 'DL3DV-140 · 3v (Glass Entrance)',
        caption: '<b>DL3DV-140 &middot; 3 Views (QF)</b> &mdash; Crisp architectural lines with minimal ghosting vs. all baselines.',
      },
      {
        id: 'grid_qf_dl3dv_6v',
        label: 'DL3DV-140 · 6v (Barber Chairs)',
        caption: '<b>DL3DV-140 &middot; 6 Views (QF)</b> &mdash; Clear salon chairs and wall tiles where baselines collapse into floaters.',
      },
      {
        id: 'grid_qf_tnt_3v',
        label: 'Tanks & Temples · 3v (Caterpillar)',
        caption: '<b>Tanks &amp; Temples &middot; 3 Views (Zero-Shot QF)</b> &mdash; Faithful cab, tracks, and rear-wheel structure.',
      },
      {
        id: 'grid_qf_re10k_3v',
        label: 'RealEstate10K · 3v (Living Room)',
        caption: '<b>RealEstate10K &middot; 3 Views (Zero-Shot QF)</b> &mdash; Sharp fireplace details and clean room walls.',
      },
    ],
    qe: [
      {
        id: 'grid_qe_dl3dv_3v',
        label: 'DL3DV-140 · 3v (Glass Entrance)',
        caption: '<b>DL3DV-140 &middot; 3 Views (Direct QE)</b> &mdash; Sharper, temporally consistent novel views.',
      },
      {
        id: 'grid_qe_tnt_6v',
        label: 'Tanks & Temples · 6v (Truck)',
        caption: '<b>Tanks &amp; Temples &middot; 6 Views (Zero-Shot QE)</b> &mdash; Clean outdoor flatbed &amp; wheel arches.',
      },
      {
        id: 'grid_qe_m360_3v',
        label: 'Mip-NeRF 360 · 3v (Bonsai)',
        caption: '<b>Mip-NeRF 360 &middot; 3 Views (Zero-Shot QE)</b> &mdash; Restored bonsai foliage without blurring clean regions.',
      },
    ],
  };

  function initGridGallery() {
    const video = document.getElementById('grid-video');
    const pillsWrap = document.getElementById('grid-scene-pills');
    const caption = document.getElementById('grid-caption');
    const tabBtns = [...document.querySelectorAll('[data-grid-tab]')];
    const playBtn = document.getElementById('grid-play-btn');
    const speedBtn = document.getElementById('grid-speed-btn');
    const scrub = document.getElementById('grid-scrub');
    if (!video || !pillsWrap) return;

    let currentTab = 'qf';
    let currentItem = GRID_CATALOG.qf[0];
    let slowMo = false;
    let scrubbing = false;

    function loadGrid(item) {
      currentItem = item;
      caption.innerHTML = item.caption;
      video.src = `assets/videos/${item.id}.mp4`;
      video.playbackRate = slowMo ? 0.5 : 1.0;
      video.load();
      video.play().catch(() => {});
      playBtn.textContent = 'Pause';
      pillsWrap.querySelectorAll('.scene-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.gridId === item.id);
      });
    }

    function renderPills() {
      pillsWrap.innerHTML = '';
      GRID_CATALOG[currentTab].forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `scene-pill ${item.id === currentItem.id ? 'active' : ''}`;
        b.dataset.gridId = item.id;
        b.textContent = item.label;
        b.addEventListener('click', () => loadGrid(item));
        pillsWrap.appendChild(b);
      });
    }

    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        currentTab = btn.dataset.gridTab;
        tabBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        currentItem = GRID_CATALOG[currentTab][0];
        renderPills();
        loadGrid(currentItem);
      });
    });

    playBtn.addEventListener('click', () => {
      if (video.paused) {
        video.play().catch(() => {});
        playBtn.textContent = 'Pause';
      } else {
        video.pause();
        playBtn.textContent = 'Play';
      }
    });
    speedBtn.addEventListener('click', () => {
      slowMo = !slowMo;
      video.playbackRate = slowMo ? 0.5 : 1.0;
      speedBtn.setAttribute('aria-pressed', String(slowMo));
      speedBtn.textContent = slowMo ? 'Normal 1.0×' : 'Slow-Mo 0.5×';
    });
    scrub.addEventListener('pointerdown', () => { scrubbing = true; });
    scrub.addEventListener('pointerup', () => { scrubbing = false; });
    scrub.addEventListener('input', () => {
      if (video.duration) video.currentTime = (scrub.valueAsNumber / 1000) * video.duration;
    });
    video.addEventListener('timeupdate', () => {
      if (!scrubbing && video.duration) scrub.value = String(Math.round((video.currentTime / video.duration) * 1000));
    });

    renderPills();
    loadGrid(currentItem);
  }

  // =========================================================================
  // 5. ERROR MASK VIDEO + INTERACTIVE 5-SCENE x 3/6/9-VIEW OVERLAY INSPECTOR
  // =========================================================================
  const MASK_SCENES = [
    { slug: 'dl3dv_statue', label: 'DL3DV · Park Statue (Outdoor)' },
    { slug: 'dl3dv_bookstore', label: 'DL3DV · Bookstore (Indoor)' },
    { slug: 'm360_garden', label: 'Mip-NeRF 360 · Garden (Zero-Shot)' },
    { slug: 'tnt_truck', label: 'Tanks & Temples · Truck (Zero-Shot)' },
    { slug: 're10k_staircase', label: 'RealEstate10K · Staircase (Zero-Shot)' },
  ];

  function initMaskInspector() {
    const vid = document.getElementById('mask-video');
    const vidBtn = document.getElementById('mask-vid-btn');
    if (vid && vidBtn) {
      vidBtn.addEventListener('click', () => {
        if (vid.paused) { vid.play().catch(() => {}); vidBtn.textContent = 'Pause'; }
        else { vid.pause(); vidBtn.textContent = 'Play'; }
      });
    }

    const pillsWrap = document.getElementById('mask-scene-pills');
    const viewBtns = [...document.querySelectorAll('[data-mask-view]')];
    const baseImg = document.getElementById('mask-base-img');
    const heatImg = document.getElementById('mask-heat-img');
    const badge = document.getElementById('mask-overlay-badge');
    const opSlider = document.getElementById('mask-opacity-slider');
    const underBtn = document.getElementById('mask-underlay-btn');
    const cmpEnh = document.getElementById('mask-cmp-enhancer');
    const cmpAw = document.getElementById('mask-cmp-aw');
    const cmpOurs = document.getElementById('mask-cmp-ours');
    const cmpGt = document.getElementById('mask-cmp-gt');
    if (!pillsWrap || !baseImg) return;

    let currentScene = MASK_SCENES[0].slug;
    let currentView = '3';
    let showGtUnderlay = false;

    function updateOverlay() {
      const pct = opSlider.valueAsNumber;
      heatImg.style.opacity = String(pct / 100);
      badge.textContent = `${showGtUnderlay ? 'GT Image' : 'Input 3DGS (LQ)'} + Ours Error Map (${pct}%)`;
    }

    function loadMaskCase() {
      const dir = `assets/masks/${currentScene}_v${currentView}`;
      baseImg.src = `${dir}/${showGtUnderlay ? 'gt_image.webp' : 'lq.webp'}`;
      heatImg.src = `${dir}/ours.webp`;
      cmpEnh.src = `${dir}/enhancer.webp`;
      cmpAw.src = `${dir}/artifactworld.webp`;
      cmpOurs.src = `${dir}/ours.webp`;
      cmpGt.src = `${dir}/gt_soft.webp`;
      updateOverlay();
    }

    MASK_SCENES.forEach(s => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `scene-pill ${s.slug === currentScene ? 'active' : ''}`;
      b.textContent = s.label;
      b.addEventListener('click', () => {
        currentScene = s.slug;
        pillsWrap.querySelectorAll('.scene-pill').forEach(p => p.classList.toggle('active', p === b));
        loadMaskCase();
      });
      pillsWrap.appendChild(b);
    });

    viewBtns.forEach(b => {
      b.addEventListener('click', () => {
        currentView = b.dataset.maskView;
        viewBtns.forEach(x => x.classList.toggle('active', x === b));
        loadMaskCase();
      });
    });

    opSlider.addEventListener('input', updateOverlay);
    underBtn.addEventListener('click', () => {
      showGtUnderlay = !showGtUnderlay;
      underBtn.setAttribute('aria-pressed', String(showGtUnderlay));
      underBtn.textContent = showGtUnderlay ? 'Show Input LQ' : 'Show GT Image';
      loadMaskCase();
    });

    loadMaskCase();
  }

  // =========================================================================
  // 7. GRAND FINALE: 3D GEOMETRY RECOVERY EXPLORER
  // =========================================================================
  const GEO_SCENES = [
    {
      id: 'statue',
      label: 'DL3DV-140 · Exhibition Hall Statue (9 Views)',
      methods: [
        { key: '3dgs', name: 'Initial 3DGS' },
        { key: 'difix', name: 'Difix3D+' },
        { key: 'gsfixer', name: 'GSFixer' },
        { key: 'artifactworld', name: 'ArtifactWorld' },
        { key: 'ours', name: 'FVD-Enhancer (Ours · 1.00× Budget)' },
        { key: 'gt', name: 'Full-View Reference (GT)' },
      ],
      caption: '<b>FVD-Enhancer</b> separates foreground statue depth and aligns compact Gaussians to the true 3D surface under the same <b>1.00&times;</b> primitive budget.',
    },
    {
      id: 're10k',
      label: 'RealEstate10K · Staircase (Zero-Shot)',
      methods: [
        { key: '3dgs', name: 'Initial 3DGS' },
        { key: 'difix', name: 'Difix3D+' },
        { key: 'gsfixer', name: 'GSFixer' },
        { key: 'ours', name: 'FVD-Enhancer (Ours · 1.00× Budget)' },
        { key: 'gt', name: 'Full-View Reference (GT)' },
      ],
      caption: 'Crisp stair railings in RGB and depth with clean front/top 3D Gaussian alignment.',
    },
    {
      id: 'm360',
      label: 'Mip-NeRF 360 · Living Room (Zero-Shot)',
      methods: [
        { key: '3dgs', name: 'Initial 3DGS' },
        { key: 'difix', name: 'Difix3D+' },
        { key: 'gsfixer', name: 'GSFixer' },
        { key: 'ours', name: 'FVD-Enhancer (Ours · 1.00× Budget)' },
        { key: 'gt', name: 'Full-View Reference (GT)' },
      ],
      caption: 'Removes floor floaters beside the rug and recovers clean depth planes at <b>1.00&times;</b> budget.',
    },
  ];

  function initGeometryExplorer() {
    const scenePills = document.getElementById('geo-scene-pills');
    const methodPills = document.getElementById('geo-method-pills');
    const rowsWrap = document.getElementById('geo-rows');
    const caption = document.getElementById('geo-caption');
    const compareBtn = document.getElementById('geo-compare-btn');
    if (!scenePills || !rowsWrap) return;

    let currentScene = GEO_SCENES[0];
    let currentMethod = '3dgs';
    let compareWithOurs = true;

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
      if (compareWithOurs && selObj.key !== 'ours' && oursObj) {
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
        b.textContent = m.name;
        b.addEventListener('click', () => {
          currentMethod = m.key;
          renderMethods();
          renderRows();
        });
        methodPills.appendChild(b);
      });
    }

    GEO_SCENES.forEach(sc => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `scene-pill ${sc.id === currentScene.id ? 'active' : ''}`;
      b.textContent = sc.label;
      b.addEventListener('click', () => {
        currentScene = sc;
        scenePills.querySelectorAll('.scene-pill').forEach(p => p.classList.toggle('active', p === b));
        renderMethods();
        renderRows();
      });
      scenePills.appendChild(b);
    });

    compareBtn.addEventListener('click', () => {
      compareWithOurs = !compareWithOurs;
      compareBtn.setAttribute('aria-pressed', String(compareWithOurs));
      renderRows();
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

  initSplitExplorer();
  initGridGallery();
  initMaskInspector();
  initGeometryExplorer();
})();
