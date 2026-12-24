/* CyberALFA Media Hub — HELIOS-style deep 3D particle background.
   Visual background + isolated controls only: no app data, Firebase, authentication or application logic. */
(() => {
  'use strict';

  if (window.__CYBERALFA_HELIOS_BACKGROUND__) return;
  window.__CYBERALFA_HELIOS_BACKGROUND__ = true;

  const canvas = document.createElement('canvas');
  canvas.id = 'cyberalfa-3d-background';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('role', 'presentation');
  document.body.prepend(canvas);

  const THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  const reducedMotion = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const isMobile = !!(window.matchMedia &&
    window.matchMedia('(max-width: 720px)').matches);
  const PARTICLE_COUNT = 15500;
  const STAR_COUNT = 2600;

  const THEMES = {
    emerald: {
      label: 'Emerald Fusion', accent: '#00ff7f', soft: '#6ee7b7', core: 0x00ff7f,
      inner: '#efffd6', mid: '#86ef3c', outer: '#00ff88', star: '#ffffff'
    },
    cyan: {
      label: 'Deep Cyber Cyan', accent: '#00e5ff', soft: '#7dd3fc', core: 0x00e5ff,
      inner: '#e0f7ff', mid: '#38bdf8', outer: '#0284c7', star: '#ffffff'
    },
    gold: {
      label: 'Solar Plasma', accent: '#facc15', soft: '#fde68a', core: 0xf59e0b,
      inner: '#fffde7', mid: '#fbbf24', outer: '#d97706', star: '#ffffff'
    },
    violet: {
      label: 'Nebula Violet', accent: '#a855f7', soft: '#d8b4fe', core: 0x9333ea,
      inner: '#f5f3ff', mid: '#c084fc', outer: '#6366f1', star: '#ffffff'
    }
  };

  const SETTINGS_KEY = 'cyberalfa-mediahub-bg-controls-v1';
  const DEFAULT_SETTINGS = { mode: 'auto', theme: 'emerald', speed: 1, glow: 1, depth: 1 };
  const state = {
    ...DEFAULT_SETTINGS,
    scrollProgress: 0,
    smoothScroll: 0,
    mouseX: 0,
    mouseY: 0,
    smoothMouseX: 0,
    smoothMouseY: 0
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      if (['auto', 'galaxy', 'sphere', 'terrain'].includes(saved.mode)) state.mode = saved.mode;
      if (Object.prototype.hasOwnProperty.call(THEMES, saved.theme)) state.theme = saved.theme;
      if (Number.isFinite(Number(saved.speed))) state.speed = clamp(Number(saved.speed), 0.2, 2.6);
      if (Number.isFinite(Number(saved.glow))) state.glow = clamp(Number(saved.glow), 0.5, 2);
      if (Number.isFinite(Number(saved.depth))) state.depth = clamp(Number(saved.depth), 0, 2.5);
    } catch (_) { /* Storage may be disabled; defaults remain usable. */ }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        mode: state.mode, theme: state.theme,
        speed: state.speed, glow: state.glow, depth: state.depth
      }));
    } catch (_) { /* Background controls still work for this page. */ }
  }

  let updateSceneTheme = null;
  let cursorGlow = null;

  function applyTheme(themeKey, shouldSave = true) {
    if (!Object.prototype.hasOwnProperty.call(THEMES, themeKey)) return;
    state.theme = themeKey;
    const theme = THEMES[themeKey];
    document.documentElement.style.setProperty('--mediahub-bg-accent', theme.accent);
    document.documentElement.style.setProperty('--mediahub-bg-accent-soft', theme.soft);
    if (cursorGlow) {
      cursorGlow.style.background = `radial-gradient(circle, ${theme.accent}18 0%, ${theme.accent}06 45%, transparent 72%)`;
    }
    if (updateSceneTheme) updateSceneTheme(themeKey);
    document.querySelectorAll('[data-mh-bg-theme]').forEach((button) => {
      const active = button.dataset.mhBgTheme === themeKey;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (shouldSave) saveSettings();
  }

  function setMode(mode, shouldSave = true) {
    if (!['auto', 'galaxy', 'sphere', 'terrain'].includes(mode)) return;
    state.mode = mode;
    document.querySelectorAll('[data-mh-bg-mode]').forEach((button) => {
      const active = button.dataset.mhBgMode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (shouldSave) saveSettings();
  }

  function syncControls() {
    const controls = [
      ['speed', state.speed, '1'],
      ['glow', state.glow, '1'],
      ['depth', state.depth, '1']
    ];
    controls.forEach(([name, value]) => {
      const input = document.getElementById(`mh-bg-${name}`);
      const output = document.getElementById(`mh-bg-${name}-value`);
      if (input) input.value = String(value);
      if (output) output.textContent = `${Number(value).toFixed(1)}x`;
    });
    document.querySelectorAll('[data-mh-bg-theme]').forEach((button) => {
      const active = button.dataset.mhBgTheme === state.theme;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-mh-bg-mode]').forEach((button) => {
      const active = button.dataset.mhBgMode === state.mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function mountControls() {
    if (!document.body || document.getElementById('mh-bg-controls-root')) return;
    const root = document.createElement('div');
    root.id = 'mh-bg-controls-root';
    root.innerHTML = `
      <button class="mh-bg-launcher" id="mh-bg-open" type="button" aria-haspopup="dialog" aria-controls="mh-bg-overlay">
        <span class="mh-bg-launcher-mark" aria-hidden="true">✦</span><span>Background</span>
      </button>
      <div class="mh-bg-overlay" id="mh-bg-overlay" aria-hidden="true">
        <section class="mh-bg-drawer" role="dialog" aria-modal="true" aria-labelledby="mh-bg-title" tabindex="-1">
          <header class="mh-bg-head">
            <div><span class="mh-bg-eyebrow">HELIOS · LIVE VISUALS</span><h2 id="mh-bg-title">Background Controls</h2><p>Customize the animated background across Media Hub pages.</p></div>
            <button class="mh-bg-close" id="mh-bg-close" type="button" aria-label="Close controls">×</button>
          </header>
          <div class="mh-bg-section">
            <div class="mh-bg-section-title">3D Motion Mode</div>
            <div class="mh-bg-mode-grid" role="group" aria-label="3D motion mode">
              <button type="button" class="mh-bg-chip" data-mh-bg-mode="auto">Scroll Sync</button>
              <button type="button" class="mh-bg-chip" data-mh-bg-mode="galaxy">Spiral Galaxy</button>
              <button type="button" class="mh-bg-chip" data-mh-bg-mode="sphere">Core Sphere</button>
              <button type="button" class="mh-bg-chip" data-mh-bg-mode="terrain">Wave Terrain</button>
            </div>
          </div>
          <div class="mh-bg-section">
            <div class="mh-bg-section-title">Energy Palette</div>
            <div class="mh-bg-theme-grid" role="group" aria-label="Energy color theme">
              <button type="button" class="mh-bg-theme" data-mh-bg-theme="emerald" aria-label="Emerald Fusion" title="Emerald Fusion"><span style="background:linear-gradient(135deg,#eaffd0,#00ff7f,#065f46)"></span><small>Emerald</small></button>
              <button type="button" class="mh-bg-theme" data-mh-bg-theme="cyan" aria-label="Deep Cyber Cyan" title="Deep Cyber Cyan"><span style="background:linear-gradient(135deg,#e0f2fe,#00e5ff,#0c4a6e)"></span><small>Cyan</small></button>
              <button type="button" class="mh-bg-theme" data-mh-bg-theme="gold" aria-label="Solar Plasma" title="Solar Plasma"><span style="background:linear-gradient(135deg,#fef9c3,#facc15,#b45309)"></span><small>Gold</small></button>
              <button type="button" class="mh-bg-theme" data-mh-bg-theme="violet" aria-label="Nebula Violet" title="Nebula Violet"><span style="background:linear-gradient(135deg,#f3e8ff,#a855f7,#4c1d95)"></span><small>Violet</small></button>
            </div>
          </div>
          <div class="mh-bg-section mh-bg-sliders">
            <label class="mh-bg-range-label" for="mh-bg-speed"><span>Rotation & Wave Speed</span><output id="mh-bg-speed-value">1.0x</output></label>
            <input id="mh-bg-speed" type="range" min="0.2" max="2.6" step="0.1" value="1.0">
            <label class="mh-bg-range-label" for="mh-bg-glow"><span>Particle Glow Size</span><output id="mh-bg-glow-value">1.0x</output></label>
            <input id="mh-bg-glow" type="range" min="0.5" max="2.0" step="0.1" value="1.0">
            <label class="mh-bg-range-label" for="mh-bg-depth"><span>3D Depth & Parallax</span><output id="mh-bg-depth-value">1.0x</output></label>
            <input id="mh-bg-depth" type="range" min="0" max="2.5" step="0.1" value="1.0">
          </div>
          <footer class="mh-bg-foot">
            <button type="button" class="mh-bg-reset" id="mh-bg-reset">↺ Reset Defaults</button>
            <span>Settings are saved on this device.</span>
          </footer>
        </section>
      </div>`;
    document.body.appendChild(root);

    const overlay = root.querySelector('#mh-bg-overlay');
    const drawer = root.querySelector('.mh-bg-drawer');
    const openButton = root.querySelector('#mh-bg-open');
    const closeButton = root.querySelector('#mh-bg-close');
    let previousFocus = null;

    function openControls() {
      previousFocus = document.activeElement;
      overlay.classList.add('open');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.classList.add('mh-bg-controls-open');
      closeButton.focus();
    }
    function closeControls() {
      overlay.classList.remove('open');
      overlay.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('mh-bg-controls-open');
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    }

    openButton.addEventListener('click', openControls);
    closeButton.addEventListener('click', closeControls);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeControls();
    });
    document.addEventListener('keydown', (event) => {
      if (!overlay.classList.contains('open')) return;
      if (event.key === 'Escape') closeControls();
      if (event.key === 'Tab') {
        const focusable = drawer.querySelectorAll('button:not([disabled]), input:not([disabled])');
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });

    root.querySelectorAll('[data-mh-bg-mode]').forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.mhBgMode));
    });
    root.querySelectorAll('[data-mh-bg-theme]').forEach((button) => {
      button.addEventListener('click', () => applyTheme(button.dataset.mhBgTheme));
    });
    ['speed', 'glow', 'depth'].forEach((name) => {
      const input = root.querySelector(`#mh-bg-${name}`);
      const output = root.querySelector(`#mh-bg-${name}-value`);
      input.addEventListener('input', () => {
        state[name] = Number(input.value);
        output.textContent = `${state[name].toFixed(1)}x`;
        saveSettings();
      });
    });
    root.querySelector('#mh-bg-reset').addEventListener('click', () => {
      state.mode = DEFAULT_SETTINGS.mode;
      state.speed = DEFAULT_SETTINGS.speed;
      state.glow = DEFAULT_SETTINGS.glow;
      state.depth = DEFAULT_SETTINGS.depth;
      applyTheme(DEFAULT_SETTINGS.theme, false);
      setMode(DEFAULT_SETTINGS.mode, false);
      syncControls();
      saveSettings();
    });
    syncControls();
    applyTheme(state.theme, false);
  }

  loadSettings();

  let renderer = null;
  let scene = null;
  let camera = null;
  let frameId = 0;
  let disposed = false;

  function loadThree(onReady) {
    if (window.THREE) {
      onReady();
      return;
    }

    const existing = document.querySelector('script[data-cyberalfa-three]');
    if (existing) {
      existing.addEventListener('load', onReady, { once: true });
      existing.addEventListener('error', startFallback2D, { once: true });
      return;
    }

    const loader = document.createElement('script');
    loader.src = THREE_URL;
    loader.async = true;
    loader.dataset.cyberalfaThree = 'true';
    loader.onload = onReady;
    loader.onerror = startFallback2D;
    document.head.appendChild(loader);
  }

  function startFallback2D() {
    if (disposed || canvas.dataset.fallbackStarted === 'true') return;
    canvas.dataset.fallbackStarted = 'true';
    let ctx;
    try { ctx = canvas.getContext('2d'); } catch (_) { ctx = null; }
    if (!ctx) { canvas.style.display = 'none'; return; }

    const points = [];
    const count = isMobile ? 520 : 900;
    const minSide = Math.min(window.innerWidth, window.innerHeight);
    for (let i = 0; i < count; i++) {
      const radius = Math.pow(Math.random(), 1.45) * minSide * 0.46;
      const angle = Math.random() * Math.PI * 2;
      const sphereAngle = Math.random() * Math.PI * 2;
      const sphereRadius = minSide * (0.18 + Math.random() * 0.17);
      points.push({
        angle, radius,
        gx: Math.cos(angle) * radius, gy: Math.sin(angle) * radius * 0.45,
        sx: Math.cos(sphereAngle) * sphereRadius, sy: Math.sin(sphereAngle) * sphereRadius,
        tx: (Math.random() - 0.5) * window.innerWidth * 1.15,
        ty: (Math.random() - 0.5) * window.innerHeight * 0.7,
        size: 0.45 + Math.random() * 1.45,
        speed: 0.00018 + Math.random() * 0.00042,
        depth: 0.35 + Math.random() * 0.65
      });
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 1.7);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function frame(time) {
      if (disposed || document.hidden) { frameId = 0; return; }
      if (!reducedMotion) frameId = requestAnimationFrame(frame);
      if (time - (frame.last || 0) < (isMobile ? 34 : 18)) return;
      frame.last = time;
      const width = window.innerWidth, height = window.innerHeight;
      ctx.clearRect(0, 0, width, height);
      const theme = THEMES[state.theme];
      const autoProgress = state.mode === 'auto'
        ? clamp(window.scrollY / Math.max(1, document.documentElement.scrollHeight - height), 0, 1)
        : 0;
      const sphereMix = state.mode === 'sphere' || state.mode === 'terrain'
        ? 1 : (state.mode === 'auto' ? clamp((autoProgress - 0.10) / 0.18, 0, 1) : 0);
      const terrainMix = state.mode === 'terrain'
        ? 1 : (state.mode === 'auto' ? clamp((autoProgress - 0.44) / 0.18, 0, 1) : 0);
      for (const point of points) {
        point.angle += point.speed * 16 * state.speed;
        const gx = Math.cos(point.angle) * point.radius;
        const gy = Math.sin(point.angle) * point.radius * 0.45;
        const sx = point.sx, sy = point.sy;
        const tx = point.tx, ty = point.ty + Math.sin(point.tx * 0.018 + time * 0.0005 * state.speed) * 25;
        let x = gx + (sx - gx) * sphereMix;
        let y = gy + (sy - gy) * sphereMix;
        x += (tx - x) * terrainMix;
        y += (ty - y) * terrainMix;
        x = width / 2 + x + state.mouseX * 18 * state.depth;
        y = height / 2 + y + state.mouseY * 12 * state.depth;
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = 0.22 + point.depth * 0.48;
        ctx.beginPath();
        ctx.arc(x, y, point.size * state.glow, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reducedMotion) return;
      state.mouseX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      state.mouseY = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });
    if (!reducedMotion) frameId = requestAnimationFrame(frame);
    else frame(performance.now());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && frameId) { cancelAnimationFrame(frameId); frameId = 0; }
      else if (!document.hidden && !reducedMotion && !frameId) frameId = requestAnimationFrame(frame);
    });
  }

  function startScene() {
    if (disposed || !window.THREE) return startFallback2D();

    const THREE = window.THREE;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isMobile,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.45 : 2));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.setClearColor(0x000000, 0);
    } catch (error) {
      startFallback2D();
      return;
    }

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.011);
    camera = new THREE.PerspectiveCamera(
      window.innerWidth < 640 ? 64 : (window.innerWidth < 1024 ? 61 : 58),
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      260
    );
    camera.position.set(0, 8.5, 27.5);

    function createGlowTexture(innerColor, midColor) {
      const textureCanvas = document.createElement('canvas');
      textureCanvas.width = textureCanvas.height = 128;
      const context = textureCanvas.getContext('2d');
      const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.22, innerColor);
      gradient.addColorStop(0.5, midColor);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
      const texture = new THREE.CanvasTexture(textureCanvas);
      texture.needsUpdate = true;
      return texture;
    }

    const galaxyPos = new Float32Array(PARTICLE_COUNT * 3);
    const spherePos = new Float32Array(PARTICLE_COUNT * 3);
    const terrainPos = new Float32Array(PARTICLE_COUNT * 3);
    const galaxyColors = new Float32Array(PARTICLE_COUNT * 3);
    const neutralColors = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT);
    const sizes = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const t = Math.pow(Math.random(), 1.55);
      const radius = t * 21.5;
      const armIndex = i % 4;
      const branchAngle = (armIndex / 4) * Math.PI * 2;
      const spinAngle = radius * 0.56;
      const scatter = 0.35 + radius * 0.12;
      const rx = (Math.random() - 0.5) * 2;
      const ry = (Math.random() - 0.5) * 2;
      const rz = (Math.random() - 0.5) * 2;

      galaxyPos[i3] = Math.cos(branchAngle + spinAngle) * radius +
        rx * Math.abs(rx) * scatter * 1.65;
      galaxyPos[i3 + 1] = ry * ry * (Math.random() < 0.5 ? 1 : -1) *
        (2.6 * Math.exp(-radius * 0.15) + 0.55) - 2.2;
      galaxyPos[i3 + 2] = Math.sin(branchAngle + spinAngle) * radius +
        rz * Math.abs(rz) * scatter * 1.65;

      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const shellRadius = 9.2 + Math.pow(Math.random(), 2.2) * 5.8 +
        (Math.random() - 0.5) * 1.4;
      spherePos[i3] = shellRadius * Math.sin(phi) * Math.cos(theta);
      spherePos[i3 + 1] = shellRadius * Math.sin(phi) * Math.sin(theta);
      spherePos[i3 + 2] = shellRadius * Math.cos(phi);

      terrainPos[i3] = (Math.random() - 0.5) * 110;
      terrainPos[i3 + 1] = -8.5;
      terrainPos[i3 + 2] = (Math.random() - 0.5) * 88;
      seeds[i] = Math.random() * Math.PI * 2;
      sizes[i] = Math.random() < 0.08
        ? (1.8 + Math.random() * 1.8)
        : (0.55 + Math.random() * 1.15);

    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(galaxyPos, 3));
    geometry.setAttribute('aSphere', new THREE.BufferAttribute(spherePos, 3));
    geometry.setAttribute('aTerrain', new THREE.BufferAttribute(terrainPos, 3));
    geometry.setAttribute('aGalaxyColor', new THREE.BufferAttribute(galaxyColors, 3));
    geometry.setAttribute('aNeutralColor', new THREE.BufferAttribute(neutralColors, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    function computeThemeColors(themeKey) {
      const theme = THEMES[themeKey];
      const inner = new THREE.Color(theme.inner);
      const mid = new THREE.Color(theme.mid);
      const outer = new THREE.Color(theme.outer);
      const star = new THREE.Color(theme.star);
      const color = new THREE.Color();
      const neutral = new THREE.Color();
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const radius = Math.sqrt(galaxyPos[i3] * galaxyPos[i3] + galaxyPos[i3 + 2] * galaxyPos[i3 + 2]) / 21;
        if (radius < 0.22) color.copy(inner).lerp(mid, radius / 0.22);
        else if (radius < 0.65) color.copy(mid).lerp(outer, (radius - 0.22) / 0.43);
        else color.copy(outer).lerp(star, Math.min(1, (radius - 0.65) / 0.45) * 0.55);
        if (i % 7 === 0) color.lerp(star, 0.72);
        galaxyColors[i3] = color.r;
        galaxyColors[i3 + 1] = color.g;
        galaxyColors[i3 + 2] = color.b;
        neutral.setRGB(1, 1, 1);
        if (i % 5 === 0) neutral.lerp(outer, 0.42);
        else neutral.multiplyScalar(0.75 + (i % 10) * 0.025);
        neutralColors[i3] = neutral.r;
        neutralColors[i3 + 1] = neutral.g;
        neutralColors[i3 + 2] = neutral.b;
      }
      geometry.attributes.aGalaxyColor.needsUpdate = true;
      geometry.attributes.aNeutralColor.needsUpdate = true;
    }
    computeThemeColors(state.theme);

    const mainMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uToSphere: { value: 0 },
        uToTerrain: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, isMobile ? 1.45 : 2) },
        uGlowScale: { value: 1 },
        uWarpBoost: { value: 0 }
      },
      vertexShader: `
        attribute vec3 aSphere;
        attribute vec3 aTerrain;
        attribute vec3 aGalaxyColor;
        attribute vec3 aNeutralColor;
        attribute float aSeed;
        attribute float aSize;

        uniform float uTime;
        uniform float uToSphere;
        uniform float uToTerrain;
        uniform float uPixelRatio;
        uniform float uGlowScale;
        uniform float uWarpBoost;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float gAngle = uTime * 0.14;
          mat2 gRot = mat2(cos(gAngle), -sin(gAngle), sin(gAngle), cos(gAngle));
          vec3 gPos = position;
          gPos.xz = gRot * gPos.xz;
          float tilt = 0.24;
          mat2 gTilt = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt));
          gPos.yz = gTilt * gPos.yz;

          float sAngle = uTime * 0.11;
          mat2 sRot = mat2(cos(sAngle), -sin(sAngle), sin(sAngle), cos(sAngle));
          vec3 sPos = aSphere;
          sPos.xz = sRot * sPos.xz;
          float breathe = 1.0 + sin(uTime * 1.15 + aSeed) * 0.045;
          sPos *= breathe;

          vec3 tPos = aTerrain;
          float wave1 = sin(tPos.x * 0.095 + uTime * 0.55) * 3.1;
          float wave2 = cos(tPos.z * 0.11 - uTime * 0.42) * 2.7;
          float wave3 = sin((tPos.x + tPos.z) * 0.055 + uTime * 0.35) * 1.8;
          tPos.y += wave1 + wave2 + wave3;

          vec3 mixedPos = mix(gPos, sPos, uToSphere);
          mixedPos = mix(mixedPos, tPos, uToTerrain);
          mixedPos.y += sin(uTime * 0.9 + aSeed * 2.0) * 0.14;

          float colorMix = clamp(uToSphere * 0.85 + uToTerrain * 0.15, 0.0, 1.0);
          vColor = mix(aGalaxyColor, aNeutralColor, colorMix);

          vec4 mvPosition = modelViewMatrix * vec4(mixedPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float dist = max(-mvPosition.z, 1.0);
          float twinkle = 0.72 + 0.28 * sin(uTime * 2.1 + aSeed * 5.0);
          float warpSize = 1.0 + uWarpBoost * 0.9;
          gl_PointSize = (aSize * 82.0 * uPixelRatio * uGlowScale * warpSize) / dist;
          gl_PointSize = clamp(gl_PointSize, 1.1, 34.0);
          float depthFade = 1.0 - smoothstep(22.0, 135.0, dist);
          vAlpha = (0.35 + 0.65 * twinkle) * depthFade;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float core = 1.0 - smoothstep(0.0, 0.22, d);
          float halo = 1.0 - smoothstep(0.04, 0.5, d);
          float strength = halo * 0.7 + core * 0.9;
          vec3 finalColor = mix(vColor, vec3(1.0), core * 0.55);
          gl_FragColor = vec4(finalColor, strength * vAlpha);
        }
      `
    });

    const mainPoints = new THREE.Points(geometry, mainMaterial);
    scene.add(mainPoints);

    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 180;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 120;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({
      size: 0.42,
      color: new THREE.Color(THEMES[state.theme].star),
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const starPoints = new THREE.Points(starGeometry, starMaterial);
    scene.add(starPoints);

    const coreTexture = createGlowTexture(
      'rgba(255,255,255,0.95)',
      'rgba(255,255,255,0.35)'
    );
    const coreMaterial = new THREE.SpriteMaterial({
      map: coreTexture,
      color: THEMES[state.theme].core,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coreSprite = new THREE.Sprite(coreMaterial);
    coreSprite.position.set(0, -1.6, 0);
    coreSprite.scale.set(14, 14, 1);
    scene.add(coreSprite);

    const ringGeometry1 = new THREE.RingGeometry(2.6, 2.74, 96);
    const ringMaterial1 = new THREE.MeshBasicMaterial({
      color: THEMES[state.theme].core,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringMesh1 = new THREE.Mesh(ringGeometry1, ringMaterial1);
    scene.add(ringMesh1);

    const ringGeometry2 = new THREE.RingGeometry(3.8, 3.9, 96);
    const ringMesh2 = new THREE.Mesh(ringGeometry2, ringMaterial1.clone());
    ringMesh2.rotation.x = Math.PI * 0.36;
    ringMesh2.rotation.y = Math.PI * 0.14;
    scene.add(ringMesh2);

    updateSceneTheme = function (themeKey) {
      const theme = THEMES[themeKey];
      computeThemeColors(themeKey);
      starMaterial.color.set(theme.star);
      coreMaterial.color.setHex(theme.core);
      ringMaterial1.color.setHex(theme.core);
      ringMesh2.material.color.setHex(theme.core);
      if (renderer && scene && camera) renderer.render(scene, camera);
    };
    updateSceneTheme(state.theme);

    let smoothSphere = 0;
    let smoothTerrain = 0;
    let smoothWarp = 0;
    let smoothCamX = 0;
    let smoothCamY = 8.5;
    let smoothCamZ = 27.5;
    let smoothLookY = -1.5;
    let lastRender = 0;
    const clock = new THREE.Clock();
    let simulationTime = 0;

    function clamp01(value) {
      return Math.max(0, Math.min(1, value));
    }

    function easeInOutCubic(value) {
      return value < 0.5
        ? 4 * value * value * value
        : 1 - Math.pow(-2 * value + 2, 3) / 2;
    }

    function updateScrollProgress() {
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      state.scrollProgress = maxScroll > 0
        ? clamp01(window.scrollY / maxScroll)
        : 0;
    }

    function handleResize() {
      const width = window.innerWidth;
      const height = Math.max(window.innerHeight, 1);
      camera.aspect = width / height;
      camera.fov = width < 640 ? 64 : (width < 1024 ? 61 : 58);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.45 : 2);
      renderer.setPixelRatio(pixelRatio);
      mainMaterial.uniforms.uPixelRatio.value = pixelRatio;
      updateScrollProgress();
    }

    function renderFrame() {
      if (disposed || document.hidden) {
        frameId = 0;
        return;
      }

      frameId = requestAnimationFrame(renderFrame);
      const now = performance.now();
      if (now - lastRender < (isMobile ? 33 : 16)) return;
      lastRender = now;

      const dt = Math.min(clock.getDelta(), 0.05);
      simulationTime += dt * state.speed;
      const elapsed = simulationTime;
      const dScroll = 1 - Math.exp(-5.2 * dt);
      const dMouse = 1 - Math.exp(-4.5 * dt);
      const dMorph = 1 - Math.exp(-4.2 * dt);
      const dCamera = 1 - Math.exp(-4.8 * dt);

      state.smoothScroll += (state.scrollProgress - state.smoothScroll) * dScroll;
      state.smoothMouseX += (state.mouseX - state.smoothMouseX) * dMouse;
      state.smoothMouseY += (state.mouseY - state.smoothMouseY) * dMouse;

      const progress = state.smoothScroll;
      let targetSphere = 0;
      let targetTerrain = 0;
      let targetWarp = 0;
      if (state.mode === 'sphere') {
        targetSphere = 1;
      } else if (state.mode === 'terrain') {
        targetSphere = 1;
        targetTerrain = 1;
      } else if (state.mode === 'auto') {
        targetSphere = easeInOutCubic(clamp01((progress - 0.10) / 0.18));
        targetTerrain = easeInOutCubic(clamp01((progress - 0.44) / 0.18));
        const warpIn = clamp01((progress - 0.32) / 0.10);
        const warpOut = 1 - clamp01((progress - 0.42) / 0.10);
        targetWarp = warpIn * warpOut;
      }
      // 'galaxy' intentionally holds all morph targets at zero.

      smoothSphere += (targetSphere - smoothSphere) * dMorph;
      smoothTerrain += (targetTerrain - smoothTerrain) * dMorph;
      smoothWarp += (targetWarp - smoothWarp) * dMorph;

      mainMaterial.uniforms.uTime.value = elapsed;
      mainMaterial.uniforms.uToSphere.value = smoothSphere;
      mainMaterial.uniforms.uToTerrain.value = smoothTerrain;
      mainMaterial.uniforms.uGlowScale.value = state.glow;
      mainMaterial.uniforms.uWarpBoost.value = smoothWarp;

      const px = state.smoothMouseX * 4.2 * state.depth;
      const py = -state.smoothMouseY * 2.6 * state.depth;
      const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      const portraitBoost = aspect < 1
        ? (1 - aspect) * 26
        : (aspect < 1.35 ? (1.35 - aspect) * 10 : 0);

      const galaxyCameraY = 8.5;
      const galaxyCameraZ = 27.5 + portraitBoost;
      const sphereCameraY = 0.5;
      const sphereCameraZ = 25 + portraitBoost * 0.85;
      const terrainCameraY = 5.5;
      const terrainCameraZ = 34 + portraitBoost * 0.45;

      let targetCameraY = THREE.MathUtils.lerp(galaxyCameraY, sphereCameraY, smoothSphere);
      targetCameraY = THREE.MathUtils.lerp(targetCameraY, terrainCameraY, smoothTerrain) + py;
      let targetCameraZ = THREE.MathUtils.lerp(galaxyCameraZ, sphereCameraZ, smoothSphere);
      targetCameraZ = THREE.MathUtils.lerp(targetCameraZ, terrainCameraZ, smoothTerrain);
      targetCameraZ -= smoothWarp * (18.5 + portraitBoost * 0.35);

      smoothCamX += (px - smoothCamX) * dCamera;
      smoothCamY += (targetCameraY - smoothCamY) * dCamera;
      smoothCamZ += (targetCameraZ - smoothCamZ) * dCamera;
      camera.position.set(smoothCamX, smoothCamY, smoothCamZ);

      const lookY = THREE.MathUtils.lerp(-1.5, 0, smoothSphere);
      const targetLookY = THREE.MathUtils.lerp(lookY, -4.2, smoothTerrain);
      smoothLookY += (targetLookY - smoothLookY) * dCamera;
      camera.lookAt(0, smoothLookY, 0);

      starPoints.rotation.y = elapsed * 0.015;
      starPoints.rotation.x = Math.sin(elapsed * 0.02) * 0.04;

      const coreScale = THREE.MathUtils.lerp(13.5, 9.2, smoothSphere) +
        Math.sin(elapsed * 2.1) * 1.1;
      const coreFade = (1 - smoothTerrain) * (1 - smoothWarp * 0.25);
      coreSprite.position.y = THREE.MathUtils.lerp(-1.6, 0, smoothSphere);
      coreSprite.scale.set(
        coreScale + smoothWarp * 9,
        coreScale + smoothWarp * 9,
        1
      );
      coreSprite.material.opacity = clamp01(coreFade * 0.92);

      const ringOpacity = clamp01(
        (smoothSphere * 0.35 + smoothWarp * 0.55) * (1 - smoothTerrain)
      );
      ringMesh1.material.opacity = ringOpacity;
      ringMesh2.material.opacity = ringOpacity * 0.72;
      const ringExpand = 1 + smoothWarp * 2.6 + Math.sin(elapsed * 1.4) * 0.06;
      ringMesh1.scale.set(ringExpand, ringExpand, 1);
      ringMesh2.scale.set(ringExpand * 1.18, ringExpand * 1.18, 1);
      ringMesh1.rotation.z = elapsed * 0.28;
      ringMesh2.rotation.z = -elapsed * 0.22;

      renderer.render(scene, camera);
    }

    function resume() {
      if (!reducedMotion && !frameId && !disposed) {
        lastRender = 0;
        frameId = requestAnimationFrame(renderFrame);
      }
    }

    updateScrollProgress();
    window.addEventListener('scroll', updateScrollProgress, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize, { passive: true });

    window.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reducedMotion) return;
      state.mouseX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      state.mouseY = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      cursorGlow.style.left = event.clientX + 'px';
      cursorGlow.style.top = event.clientY + 'px';
      cursorGlow.classList.add('visible');
    }, { passive: true });

    document.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'touch') cursorGlow.classList.remove('visible');
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
      } else {
        updateScrollProgress();
        if (reducedMotion) renderer.render(scene, camera);
        else resume();
      }
    });

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (frameId) cancelAnimationFrame(frameId);
      frameId = 0;
    }, false);

    window.addEventListener('beforeunload', () => {
      disposed = true;
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', updateScrollProgress);
      window.removeEventListener('resize', handleResize);
      geometry.dispose();
      mainMaterial.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
      coreTexture.dispose();
      coreMaterial.dispose();
      ringGeometry1.dispose();
      ringMesh1.material.dispose();
      ringGeometry2.dispose();
      ringMesh2.material.dispose();
      renderer.dispose();
    }, { once: true });

    handleResize();

    // Render one frame immediately. Respect reduced-motion preferences by staying static.
    renderer.render(scene, camera);
    if (!reducedMotion) resume();
  }

  function initializeBackground() {
    cursorGlow = document.createElement('div');
    cursorGlow.id = 'cyberalfa-bg-cursor-glow';
    cursorGlow.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursorGlow);
    mountControls();
    applyTheme(state.theme, false);
    if (reducedMotion) {
      // Render one restrained static frame; no continuous animation is started.
    }
    loadThree(startScene);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeBackground, { once: true });
  } else {
    initializeBackground();
  }
})();
