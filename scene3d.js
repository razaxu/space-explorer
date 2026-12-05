/* ==========================================================================
   SPACE EXPLORER — Photorealistic NASA-Grade Three.js 3D Engine
   Features:
   - Procedural equirectangular diffuse, bump & roughness/specular maps
   - Multi-layer Earth (oceans, continents, rotating cloud deck, Fresnel atmosphere, Moon)
   - Jupiter turbulent fBm bands + Great Red Spot anticyclone
   - Saturn banded gas giant + multi-zone alpha-mapped rings (Cassini Division)
   - Gargantua-style Black Hole (GLSL accretion disk, Doppler glow, lensing arcs)
   - Volumetric Nebula, Barred Spiral Galaxy, PBR Space Station, & Textured Orrery
   - Automatic Android hardware/FPS adaptive graphics tier (High / Medium / Low)
   RAZA STUDIOS · Raza Ansari
   ========================================================================== */

window.SpaceScene3D = (function () {
  let container = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let starField = null;
  let activeGroup = null;
  let orreryGroup = null;
  let animId = null;

  let mode = 'inspect'; // 'inspect' | 'orrery'
  let currentDest = null;
  let autoRotate = true;
  let useFallback2D = false;

  // Adaptive graphics quality ('auto' | 'high' | 'medium' | 'low')
  let qualityPreference = 'auto';
  let resolvedQuality = 'high';
  let qualityChangeCb = null;

  // Live FPS auto-downgrade monitor for weaker Android GPUs
  let fpsFrames = 0;
  let fpsLastCheck = performance.now();
  let lowFpsStrikes = 0;

  // Spherical orbit camera with cinematic easing
  let targetTheta = 0.55;
  let targetPhi = 1.24;
  let targetRadius = 5.2;
  let currentTheta = 0.55;
  let currentPhi = 1.24;
  let currentRadius = 5.2;
  let clockTime = 0;

  // Pointer & touch gesture tracking
  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let pinchStartDist = 0;
  let pinchStartRadius = 5.2;
  let lastTapTime = 0;

  // Texture cache keyed by `${id}_${resolvedQuality}`
  const textureCache = new Map();
  let softSpriteTex = null;

  // 2D fallback state
  let fbCanvas = null;
  let fbCtx = null;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // ---------- Hardware Quality Detection for Android Phones ----------
  function detectHardwareTier() {
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
    let maxTex = 4096;
    try {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
      if (gl) {
        maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      }
    } catch (_) {}

    if (cores <= 2 || mem <= 2 || maxTex < 2048) return 'low';
    if (isMobile && (cores <= 4 || mem <= 4)) return 'medium';
    return 'high';
  }

  function getQualitySpec() {
    if (resolvedQuality === 'low') {
    
  return { texW: 512, texH: 256, segs: 32, dpr: 1.0, stars: 900, particles: 1100 };
    }
    if (resolvedQuality === 'medium') {
      return { texW: 768, texH: 384, segs: 48, dpr: Math.min(window.devicePixelRatio || 1, 1.5), stars: 1600, particles: 2000 };
    }
    return { texW: 1024, texH: 512, segs: 64, dpr: Math.min(window.devicePixelRatio || 1, 2.0), stars: 2600, particles: 3400 };
  }

  function applyQuality(pref, rebuild) {
    qualityPreference = pref || 'auto';
    const nextTier = qualityPreference === 'auto' ? detectHardwareTier() : qualityPreference;
    const changed = nextTier !== resolvedQuality;
    resolvedQuality = nextTier;
    if (renderer) {
      renderer.setPixelRatio(getQualitySpec().dpr);
    }
    if (typeof qualityChangeCb === 'function') {
      qualityChangeCb({ preference: qualityPreference, resolved: resolvedQuality });
    }
    if (rebuild && changed && scene && currentDest) {
      if (starField) {
        scene.remove(starField);
        starField = buildStarfield();
        scene.add(starField);
      }
      loadDestination(currentDest, false);
    }
  }

  // ---------- Fast Deterministic Value Noise & fBm for Photorealistic Surfaces ----------
  function hash2(ix, iy, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smoothNoise2D(x, y, periodX, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % periodX) + periodX) % periodX;
    const x1 = (x0 + 1) % periodX;
    const a = hash2(x0, iy, seed);
    const b = hash2(x1, iy, seed);
    const c = hash2(x0, iy + 1, seed);
    const d = hash2(x1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(u, v, baseFreqX, baseFreqY, octaves, seed) {
    let val = 0;
    let amp = 0.5;
    let freqX = baseFreqX;
    let freqY = baseFreqY;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      val += amp * smoothNoise2D(u * freqX, v * freqY, Math.max(2, Math.round(freqX)), seed + o * 31);
      norm += amp;
      amp *= 0.5;
      freqX *= 2;
      freqY *= 2;
    }
    return val / norm;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRGB(c1, c2, t) {
    const k = clamp(t, 0, 1);
    return [
      Math.round(lerp(c1[0], c2[0], k)),
      Math.round(lerp(c1[1], c2[1], k)),
      Math.round(lerp(c1[2], c2[2], k))
    ];
  }

  function getSoftSpriteTexture() {
    if (softSpriteTex) return softSpriteTex;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.68)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    softSpriteTex = new THREE.CanvasTexture(c);
    return softSpriteTex;
  }

  // ---------- Photorealistic Equirectangular Planet Texture Synthesizer ----------
  function getPlanetTextures(destId) {
    const cacheKey = `${destId}_${resolvedQuality}`;
    if (textureCache.has(cacheKey)) return textureCache.get(cacheKey);

    const spec = getQualitySpec();
    const w = spec.texW;
    const h = spec.texH;

    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = w;
    diffCanvas.height = h;
    const dCtx = diffCanvas.getContext('2d');
    const dImg = dCtx.createImageData(w, h);
    const dData = dImg.data;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = w;
    bumpCanvas.height = h;
    const bCtx = bumpCanvas.getContext('2d');
    const bImg = bCtx.createImageData(w, h);
    const bData = bImg.data;

    let roughCanvas = null;
    let rCtx = null;
    let rImg = null;
    let rData = null;
    if (destId === 'earth') {
      roughCanvas = document.createElement('canvas');
      roughCanvas.width = w;
      roughCanvas.height = h;
      rCtx = roughCanvas.getContext('2d');
      rImg = rCtx.createImageData(w, h);
      rData = rImg.data;
    }

    const oct = resolvedQuality === 'low' ? 3 : 4;

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const lat = (v - 0.5) * Math.PI; // -pi/2 to pi/2
      const absLat = Math.abs(v - 0.5) * 2; // 0 equator -> 1 pole

      for (let x = 0; x < w; x++) {
        const u = x / w;
        const idx = (y * w + x) * 4;
        let rgb = [150, 150, 150];
        let bumpVal = 128;
        let roughVal = 210;

        if (destId === 'earth') {
          const warp = fbm(u, v, 4, 2, 2, 11) * 0.14;
          const elev = fbm(u + warp, v, 6, 3, oct, 17);
          const detail = fbm(u, v, 18, 9, 2, 43);
          const poleIce = absLat + (detail - 0.5) * 0.16;

          if (poleIce > 0.87) {
            // Polar ice sheets
            rgb = lerpRGB([226, 236, 245], [250, 253, 255], detail);
            bumpVal = 175;
            roughVal = 185;
          } else if (elev < 0.51) {
            // Deep to shallow coastal oceans
            const depth = clamp(elev / 0.51, 0, 1);
            rgb = depth > 0.88
              ? lerpRGB([16, 78, 134], [38, 128, 168], (depth - 0.88) / 0.12)
              : lerpRGB([6, 24, 58], [16, 68, 122], depth);
            bumpVal = 90;
            roughVal = 52; // Glossy reflective ocean water
          } else {
            // Continents: lush forests, arid savannas, deserts, alpine peaks
            const hNorm = clamp((elev - 0.51) / 0.49, 0, 1);
            const moisture = fbm(u, v, 8, 4, 3, 91);
            if (hNorm > 0.62) {
              rgb = lerpRGB([112, 102, 92], [238, 242, 246], clamp((hNorm - 0.62) / 0.34, 0, 1));
            } else if (moisture < 0.43 && absLat < 0.48) {
              rgb = lerpRGB([184, 152, 104], [148, 118, 76], detail);
            } else {
              rgb = lerpRGB([34, 78, 44], [74, 112, 58], detail);
            }
            bumpVal = Math.round(132 + hNorm * 120);
            roughVal = 225;
          }
        } else if (destId === 'mars') {
          const n1 = fbm(u, v, 6, 3, oct, 101);
          const n2 = fbm(u, v, 18, 9, 2, 131);
          const pole = absLat + (n2 - 0.5) * 0.12;
          if (pole > 0.91) {
            rgb = [235, 232, 228];
            bumpVal = 180;
          } else {
            // Iron-oxide highlands, dark basaltic plains, & Valles Marineris canyon hint
            const canyon = Math.exp(-Math.pow((v - 0.54) * 24, 2)) * Math.exp(-Math.pow((u - 0.35) * 9, 2));
            const t = clamp(n1 * 0.78 + n2 * 0.22 - canyon * 0.45, 0, 1);
            rgb = t < 0.45
              ? lerpRGB([86, 42, 28], [162, 76, 44], t / 0.45)
              : lerpRGB([162, 76, 44], [218, 134, 86], (t - 0.45) / 0.55);
            bumpVal = Math.round(clamp(70 + t * 170 - canyon * 95, 0, 255));
          }
        } else if (destId === 'jupiter') {
          // Turbulent zonal wind bands + domain-warped eddies + Great Red Spot
          const turb = (fbm(u, v, 10, 8, 3, 211) - 0.5) * 0.055;
          const fine = fbm(u + turb * 2.2, v + turb * 0.6, 16, 20, oct, 223);
          const bv = v + turb;
          const bandWave = Math.sin(bv * Math.PI * 13) * 0.5 + 0.5;
          const subBand = Math.cos(bv * Math.PI * 27 + fine * 2.4) * 0.5 + 0.5;

          const cream = [232, 220, 198];
          const ochre = [196, 146, 98];
          const rust = [152, 86, 56];
          const slate = [118, 104, 92];

          let base = lerpRGB(ochre, cream, bandWave);
          base = lerpRGB(base, rust, subBand * 0.42);
          base = lerpRGB(base, slate, Math.pow(absLat, 2.2) * 0.7);
          base = lerpRGB(base, cream, (fine - 0.5) * 0.35 + 0.12);

          // Great Red Spot (southern hemisphere anticyclone at u=0.58, v=0.63)
          const dx = (u - 0.58) / 0.072;
          const dy = (v - 0.63) / 0.044;
          const grsDist = Math.sqrt(dx * dx + dy * dy);
          if (grsDist < 1.25) {
            const swirl = Math.sin(grsDist * 9 + Math.atan2(dy, dx) * 2) * 0.5 + 0.5;
            const grsCol = lerpRGB([188, 66, 42], [228, 128, 84], swirl * 0.65);
            const blend = clamp(1 - (grsDist - 0.55) / 0.7, 0, 1);
            base = lerpRGB(base, grsCol, blend * 0.92);
          }

          rgb = base;
          bumpVal = Math.round(118 + fine * 35);
        } else if (destId === 'saturn') {
          const turb = (fbm(u, v, 8, 6, 2, 307) - 0.5) * 0.025;
          const bv = v + turb;
          const b1 = Math.sin(bv * Math.PI * 16) * 0.5 + 0.5;
          const b2 = Math.cos(bv * Math.PI * 30) * 0.5 + 0.5;
          let base = lerpRGB([194, 172, 130], [234, 218, 182], b1);
          base = lerpRGB(base, [164, 142, 106], b2 * 0.35);
          // Subtle blue-slate north polar hexagon tone
          if (absLat > 0.76) {
            base = lerpRGB(base, [126, 136, 142], clamp((absLat - 0.76) / 0.24, 0, 1) * 0.65);
          }
          rgb = base;
          bumpVal = 128;
        } else if (destId === 'uranus') {
          const band = Math.sin(v * Math.PI * 10) * 0.5 + 0.5;
          const haze = fbm(u, v, 6, 4, 2, 401);
          rgb = lerpRGB([132, 206, 218], [186, 235, 240], band * 0.55 + haze * 0.25);
          if (absLat > 0.7) rgb = lerpRGB(rgb, [210, 244, 248], (absLat - 0.7) / 0.3 * 0.45);
          bumpVal = 128;
        } else if (destId === 'neptune') {
          const turb = (fbm(u, v, 8, 6, 3, 503) - 0.5) * 0.04;
          const band = Math.sin((v + turb) * Math.PI * 12) * 0.5 + 0.5;
          const streak = fbm(u * 2.5, v, 14, 10, 3, 521);
          let base = lerpRGB([24, 52, 146], [56, 106, 212], band * 0.7 + streak * 0.25);
          // High-altitude white methane cirrus streaks
          if (streak > 0.72 && Math.abs(v - 0.42) < 0.24) {
            base = lerpRGB(base, [215, 232, 255], clamp((streak - 0.72) / 0.2, 0, 1) * 0.75);
          }
          // Great Dark Spot
          const dx = (u - 0.44) / 0.068;
          const dy = (v - 0.58) / 0.042;
          const dSpot = Math.sqrt(dx * dx + dy * dy);
          if (dSpot < 1.1) {
            base = lerpRGB(base, [14, 26, 86], clamp(1 - dSpot, 0, 1) * 0.78);
          }
          rgb = base;
          bumpVal = 128;
        } else if (destId === 'mercury') {
          const n1 = fbm(u, v, 8, 4, oct, 601);
          const n2 = fbm(u, v, 24, 12, 2, 617);
          const ridge = Math.abs(n2 - 0.5) * 2;
          const t = clamp(n1 * 0.72 + (1 - ridge) * 0.28, 0, 1);
          rgb = lerpRGB([74, 72, 70], [182, 178, 172], t);
          bumpVal = Math.round(45 + t * 200);
        } else if (destId === 'venus') {
          const swirl = fbm(u + Math.sin(v * Math.PI * 4) * 0.08, v, 6, 4, oct, 701);
          const streak = fbm(u + swirl * 0.35, v, 10, 8, 3, 733);
          rgb = lerpRGB([176, 134, 76], [242, 218, 166], streak);
          bumpVal = Math.round(112 + streak * 32);
        } else if (destId === 'pluto') {
          const n1 = fbm(u, v, 6, 3, oct, 809);
          let base = lerpRGB([124, 82, 68], [208, 184, 158], n1);
          // Bright heart-shaped Sputnik Planitia nitrogen plain
          const dx = (u - 0.52) / 0.14;
          const dy = (v - 0.50) / 0.16;
          const heart = Math.sqrt(dx * dx + Math.pow(dy - Math.sqrt(Math.abs(dx)) * 0.35, 2));
          if (heart < 1.0) {
            base = lerpRGB(base, [238, 232, 222], clamp((1 - heart) * 1.4, 0, 1));
          }
          rgb = base;
          bumpVal = Math.round(80 + n1 * 140);
        } else if (destId === 'europa') {
          const ice = fbm(u, v, 6, 3, 3, 907);
          const crack1 = Math.abs(fbm(u, v, 12, 8, 3, 919) - 0.5);
          const crack2 = Math.abs(fbm(u + 0.3, v + 0.2, 16, 10, 2, 937) - 0.5);
          const lineae = (crack1 < 0.022 || crack2 < 0.018) ? 1 : 0;
          let base = lerpRGB([204, 198, 186], [242, 240, 236], ice);
          if (lineae) base = lerpRGB(base, [138, 86, 62], 0.72);
          rgb = base;
          bumpVal = lineae ? 90 : Math.round(140 + ice * 40);
        } else if (destId === 'titan') {
          const haze = fbm(u, v, 6, 4, 3, 1009);
          const band = Math.sin(v * Math.PI * 6) * 0.5 + 0.5;
          rgb = lerpRGB([188, 126, 52], [232, 178, 96], haze * 0.65 + band * 0.35);
          bumpVal = 128;
        } else if (destId === 'enceladus') {
          const ice = fbm(u, v, 8, 4, 3, 1103);
          let base = lerpRGB([212, 224, 236], [250, 253, 255], ice);
          // South-polar icy blue tiger-stripe fractures
          if (v > 0.76) {
            const stripe = Math.abs(Math.sin(u * Math.PI * 16 + v * 12));
            if (stripe < 0.14) base = lerpRGB(base, [118, 182, 232], 0.75);
          }
          rgb = base;
          bumpVal = Math.round(110 + ice * 80);
        }

        dData[idx] = rgb[0];
        dData[idx + 1] = rgb[1];
        dData[idx + 2] = rgb[2];
        dData[idx + 3] = 255;

        bData[idx] = bumpVal;
        bData[idx + 1] = bumpVal;
        bData[idx + 2] = bumpVal;
        bData[idx + 3] = 255;

        if (rData) {
          rData[idx] = roughVal;
          rData[idx + 1] = roughVal;
          rData[idx + 2] = roughVal;
          rData[idx + 3] = 255;
        }
      }
    }

    dCtx.putImageData(dImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    if (rCtx && rImg) rCtx.putImageData(rImg, 0, 0);

    // Add realistic impact craters overlay for Mercury, Mars, and Pluto
    if (destId === 'mercury' || destId === 'mars' || destId === 'pluto') {
      const count = destId === 'mercury' ? 120 : 55;
      for (let i = 0; i < count; i++) {
        const cx = hash2(i, 3, 77) * w;
        const cy = (0.1 + hash2(i, 7, 77) * 0.8) * h;
        const cr = 2 + Math.pow(hash2(i, 11, 77), 2) * (destId === 'mercury' ? 24 : 14);
        dCtx.beginPath();
        dCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        dCtx.fillStyle = destId === 'mars' ? 'rgba(92,40,22,0.22)' : 'rgba(42,40,38,0.28)';
        dCtx.fill();
        dCtx.strokeStyle = 'rgba(240,235,228,0.22)';
        dCtx.lineWidth = 1.2;
        dCtx.stroke();

        bCtx.beginPath();
        bCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        bCtx.fillStyle = 'rgba(40,40,40,0.45)';
        bCtx.fill();
        bCtx.strokeStyle = 'rgba(235,235,235,0.45)';
        bCtx.lineWidth = 1.5;
        bCtx.stroke();
      }
    }

    const map = new THREE.CanvasTexture(diffCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    if (renderer) map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;

    const roughnessMap = roughCanvas ? new THREE.CanvasTexture(roughCanvas) : null;
    if (roughnessMap) {
      roughnessMap.wrapS = THREE.RepeatWrapping;
      roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
    }

    // Separate rotating translucent cloud layer for Earth
    let cloudMap = null;
    if (destId === 'earth') {
      const cCanvas = document.createElement('canvas');
      cCanvas.width = w;
      cCanvas.height = h;
      const cCtx = cCanvas.getContext('2d');
      const cImg = cCtx.createImageData(w, h);
      const cData = cImg.data;
      for (let y = 0; y < h; y++) {
        const v = y / (h - 1);
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = (y * w + x) * 4;
          const n = fbm(u + Math.sin(v * 6) * 0.04, v, 8, 4, 3, 149);
          const alpha = clamp((n - 0.50) * 3.1, 0, 0.88);
          cData[idx] = 250;
          cData[idx + 1] = 252;
          cData[idx + 2] = 255;
          cData[idx + 3] = Math.round(alpha * 255);
        }
      }
      cCtx.putImageData(cImg, 0, 0);
      cloudMap = new THREE.CanvasTexture(cCanvas);
      cloudMap.wrapS = THREE.RepeatWrapping;
    }

    const bundle = { map, bumpMap, roughnessMap, cloudMap };
    textureCache.set(cacheKey, bundle);
    return bundle;
  }

  // ---------- Saturn & Uranus Detailed Multi-Band Ring Texture ----------
  function createRingTexture(isSaturn) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 32;
    const ctx = c.getContext('2d');

    for (let x = 0; x < 512; x++) {
      const t = x / 511; // 0 inner edge -> 1 outer edge
      let alpha = 0;
      let col = [225, 208, 175];

      if (isSaturn) {
        if (t < 0.12) {
          // Faint inner C ring
          alpha = t / 0.12 * 0.28;
          col = [165, 150, 128];
        } else if (t < 0.56) {
          // Bright dense B ring with fine ringlets
          const ringlets = Math.sin(t * 140) * 0.12 + Math.cos(t * 320) * 0.08;
          alpha = clamp(0.76 + ringlets, 0.4, 0.94);
          col = lerpRGB([205, 186, 150], [242, 232, 206], (Math.sin(t * 70) + 1) * 0.5);
        } else if (t < 0.635) {
          // Cassini Division dark gap
          alpha = 0.04;
          col = [40, 36, 30];
        } else if (t < 0.92) {
          // Outer A ring + Encke Gap
          const encke = (t > 0.82 && t < 0.84) ? 0.05 : 1;
          alpha = (0.58 + Math.sin(t * 180) * 0.1) * encke;
          col = [212, 198, 172];
        } else {
          // Soft outer F ring taper
          alpha = Math.max(0, (1 - t) / 0.08 * 0.22);
        }
      } else {
        // Uranus delicate translucent ice rings
        const ringBand = Math.sin(t * 55) > 0.45 ? 0.34 : 0.06;
        alpha = ringBand * (1 - Math.abs(t - 0.5) * 1.4);
        col = [180, 224, 236];
      }

      ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${clamp(alpha, 0, 1)})`;
      ctx.fillRect(x, 0, 1, 32);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // ---------- Custom GLSL Fresnel Atmospheric Glow Shell ----------
  function createAtmosphereMesh(radius, hexColor, intensity, power) {
    const segs = Math.max(24, getQualitySpec().segs - 12);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        glowColor: { value: new THREE.Color(hexColor) },
        intensity: { value: intensity || 0.72 },
        power: { value: power || 3.4 }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        uniform float intensity;
        uniform float power;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float rim = 1.0 - max(dot(vNormal, vViewDir), 0.0);
          float alpha = pow(rim, power) * intensity;
          gl_FragColor = vec4(glowColor, alpha);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: false
    });
    return new THREE.Mesh(new THREE.SphereGeometry(radius, segs, segs), mat);
  }

  // ---------- Deep-Space Multi-Temperature Starfield ----------
  function buildStarfield() {
    const count = getQualitySpec().stars;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      [0.82, 0.90, 1.00], // Blue-white O/B star
      [1.00, 1.00, 1.00], // Pure white A/F star
      [1.00, 0.94, 0.84], // Warm yellow G star
      [1.00, 0.84, 0.70]  // Orange-gold K star
    ];

    for (let i = 0; i < count; i++) {
      const r = 55 + hash2(i, 1, 991) * 110;
      const theta = hash2(i, 2, 991) * Math.PI * 2;
      const phi = Math.acos(2 * hash2(i, 3, 991) - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      const bright = 0.55 + hash2(i, 4, 991) * 0.45;
      colors[i * 3] = c[0] * bright;
      colors[i * 3 + 1] = c[1] * bright;
      colors[i * 3 + 2] = c[2] * bright;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: getSoftSpriteTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Points(geo, mat);
  }

  // ---------- Planet Model Builder ----------
  function buildPlanetModel(dest) {
    const group = new THREE.Group();
    const m = dest.model || {};
    const radius = m.radius || 1.35;
    const segs = getQualitySpec().segs;
    const tex = getPlanetTextures(dest.id);

    const matOpts = {
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: dest.id === 'mercury' || dest.id === 'mars' ? 0.045 : 0.018,
      roughness: dest.id === 'earth' ? 0.85 : dest.id === 'europa' || dest.id === 'enceladus' ? 0.35 : 0.82,
      metalness: 0.05
    };
    if (tex.roughnessMap) matOpts.roughnessMap = tex.roughnessMap;

    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(radius, segs, segs),
      new THREE.MeshStandardMaterial(matOpts)
    );
    group.add(sphere);

    // Earth rotating clouds + vibrant blue Fresnel atmosphere + cratered Moon
    if (dest.id === 'earth') {
      if (tex.cloudMap) {
        const clouds = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 1.016, segs, segs),
          new THREE.MeshStandardMaterial({
            map: tex.cloudMap,
            transparent: true,
            opacity: 0.92,
            roughness: 0.9,
            depthWrite: false
          })
        );
        group.userData.cloudMesh = clouds;
        group.add(clouds);
      }
      group.add(createAtmosphereMesh(radius * 1.065, 0x5aaeff, 0.95, 3.0));

      // Orbiting textured Moon
      const moonOrbit = new THREE.Group();
      const moonTex = getPlanetTextures('mercury');
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 32, 32),
        new THREE.MeshStandardMaterial({ map: moonTex.map, bumpMap: moonTex.bumpMap, bumpScale: 0.025, roughness: 0.92 })
      );
      moon.position.set(radius * 2.25, 0.32, 0);
      moonOrbit.add(moon);
      group.userData.moonOrbit = moonOrbit;
      group.add(moonOrbit);
    } else if (dest.id === 'venus') {
      group.add(createAtmosphereMesh(radius * 1.05, 0xffd28a, 0.62, 3.2));
    } else if (dest.id === 'mars') {
      group.add(createAtmosphereMesh(radius * 1.04, 0xe87b4a, 0.42, 3.8));
    } else if (dest.id === 'jupiter') {
      group.add(createAtmosphereMesh(radius * 1.035, 0xf2c99b, 0.36, 4.0));
    } else if (dest.id === 'saturn') {
      group.add(createAtmosphereMesh(radius * 1.035, 0xebd4a7, 0.35, 4.0));
    } else if (dest.id === 'uranus') {
      group.add(createAtmosphereMesh(radius * 1.05, 0x8be2ec, 0.58, 3.2));
    } else if (dest.id === 'neptune') {
      group.add(createAtmosphereMesh(radius * 1.055, 0x457dff, 0.72, 3.0));
    } else if (dest.id === 'titan') {
      group.add(createAtmosphereMesh(radius * 1.08, 0xf0a642, 0.85, 2.6));
    } else if (dest.id === 'enceladus') {
      // Cryovolcanic south-polar ice plume particles
      const pCount = 260;
      const pos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const spread = hash2(i, 1, 777) * 0.42;
        const ang = hash2(i, 2, 777) * Math.PI * 2;
        const drop = hash2(i, 3, 777) * 1.25;
        pos[i * 3] = Math.cos(ang) * spread * (0.3 + drop);
        pos[i * 3 + 1] = -radius - drop;
        pos[i * 3 + 2] = Math.sin(ang) * spread * (0.3 + drop);
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const plumes = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
          color: 0xbfe8ff,
          size: 0.14,
          map: getSoftSpriteTexture(),
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      group.add(plumes);
    }

    // Photorealistic radial-UV ring geometry for Saturn & Uranus
    if (m.ring) {
      const innerR = radius * 1.28;
      const outerR = radius * (dest.id === 'saturn' ? 2.42 : 1.95);
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 1);
      // Remap RingGeometry UVs radially so our 1D ring band texture wraps smoothly around 360°
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const rDist = Math.sqrt(vx * vx + vy * vy);
        const uCoord = (rDist - innerR) / (outerR - innerR);
        uvAttr.setXY(i, clamp(uCoord, 0, 1), 0.5);
      }
      const ringMat = new THREE.MeshBasicMaterial({
        map: createRingTexture(dest.id === 'saturn'),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: dest.id === 'saturn' ? 0.96 : 0.62,
        depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2 - (m.ringTilt || 0.46);
      group.add(ring);
    }

    // Axial tilt for realism
    if (dest.id === 'earth') group.rotation.z = 0.41;
    if (dest.id === 'saturn') group.rotation.z = 0.22;
    if (dest.id === 'uranus') group.rotation.z = 1.35;

    group.userData.spinTarget = sphere;
    return group;
  }

  // ---------- Gargantua-Style Photorealistic Black Hole ----------
  function buildBlackHoleModel() {
    const group = new THREE.Group();
    const segs = getQualitySpec().segs;

    // Pure obsidian Event Horizon
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, segs, segs),
      new THREE.MeshBasicMaterial({ color: 0x000000 })
    );
    group.add(core);

    // Relativistic Fresnel Photon Sphere Glow
    group.add(createAtmosphereMesh(1.22, 0xffd79a, 1.35, 4.2));

    // Animated GLSL Relativistic Accretion Disk Shader
    const diskMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          float r = length(vPos.xy);
          float normR = clamp((r - 1.24) / 2.65, 0.0, 1.0);
          float angle = atan(vPos.y, vPos.x);

          // Keplerian differential swirl
          float swirl = angle + (3.2 / (normR + 0.32)) - uTime * (1.8 / (normR + 0.45));
          float bands = noise(vec2(normR * 14.0, swirl * 2.2)) * 0.65 + noise(vec2(normR * 28.0, swirl * 4.5)) * 0.35;

          // Relativistic Doppler beaming (one side hotter/brighter)
          float doppler = 0.72 + 0.42 * cos(angle - 0.6);

          vec3 innerHot = vec3(1.0, 0.96, 0.88);
          vec3 midGold = vec3(1.0, 0.64, 0.24);
          vec3 outerRust = vec3(0.72, 0.22, 0.06);

          vec3 col = mix(innerHot, midGold, smoothstep(0.0, 0.45, normR));
          col = mix(col, outerRust, smoothstep(0.42, 0.95, normR));
          col *= (0.75 + bands * 0.85) * doppler;

          float innerFade = smoothstep(0.0, 0.08, normR);
          float outerFade = 1.0 - smoothstep(0.68, 1.0, normR);
          float alpha = innerFade * outerFade * (0.55 + bands * 0.45);

          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const mainDisk = new THREE.Mesh(new THREE.RingGeometry(1.24, 3.9, 128, 8), diskMat);
    mainDisk.rotation.x = Math.PI / 2 - 0.16;
    group.add(mainDisk);

    // Gravitational Lensing Bent Upper/Lower Halo Arc
    const lensArc = new THREE.Mesh(new THREE.RingGeometry(1.18, 2.25, 128, 4), diskMat);
    lensArc.rotation.y = 0.12;
    group.add(lensArc);

    // Relativistic orbiting plasma sparks
    const pCount = Math.floor(getQualitySpec().particles * 0.6);
    const pos = new Float32Array(pCount * 3);
    const cols = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const r = 1.4 + Math.pow(hash2(i, 1, 88), 1.4) * 2.7;
      const a = hash2(i, 2, 88) * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = (hash2(i, 3, 88) - 0.5) * 0.18 * (r / 2.2);
      pos[i * 3 + 2] = Math.sin(a) * r;
      const hot = 1 - (r - 1.4) / 2.7;
      cols[i * 3] = 1.0;
      cols[i * 3 + 1] = 0.48 + hot * 0.48;
      cols[i * 3 + 2] = 0.16 + hot * 0.72;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const sparks = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        size: 0.14,
        map: getSoftSpriteTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sparks.rotation.x = 0.16;
    group.add(sparks);

    group.userData.shaderMat = diskMat;
    group.userData.spinTarget = sparks;
    return group;
  }

  // ---------- Photorealistic Volumetric Nebula ----------
  function buildNebulaModel() {
    const group = new THREE.Group();
    const pCount = getQualitySpec().particles;
    const pos = new Float32Array(pCount * 3);
    const cols = new Float32Array(pCount * 3);
    const nebulaColors = [
      [0.95, 0.34, 0.58], // H-alpha ionized rose-magenta
      [0.24, 0.72, 0.98], // O-III cosmic cyan
      [0.98, 0.72, 0.34], // S-II warm gold dust
      [0.54, 0.34, 0.92]  // Deep violet filament
    ];

    for (let i = 0; i < pCount; i++) {
      const lobe = i % 5;
      const cx = (lobe - 2) * 0.65;
      const cy = Math.sin(lobe * 1.7) * 0.55;
      const cz = Math.cos(lobe * 1.3) * 0.65;
      const spread = Math.pow(hash2(i, 1, 512), 0.75) * 1.75;
      const th = hash2(i, 2, 512) * Math.PI * 2;
      const ph = Math.acos(2 * hash2(i, 3, 512) - 1);

      pos[i * 3] = cx + Math.sin(ph) * Math.cos(th) * spread;
      pos[i * 3 + 1] = cy + Math.cos(ph) * spread * 0.78;
      pos[i * 3 + 2] = cz + Math.sin(ph) * Math.sin(th) * spread;

      const c = nebulaColors[lobe % nebulaColors.length];
      const lum = 0.35 + (1 - spread / 1.8) * 0.65;
      cols[i * 3] = c[0] * lum;
      cols[i * 3 + 1] = c[1] * lum;
      cols[i * 3 + 2] = c[2] * lum;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    const cloud = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.42,
        map: getSoftSpriteTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    group.add(cloud);

    // Embedded luminous newborn O-type star cluster
    const starCount = 120;
    const sPos = new Float32Array(starCount * 3);
    for (let s = 0; s < starCount; s++) {
      sPos[s * 3] = (hash2(s, 1, 611) - 0.5) * 3.4;
      sPos[s * 3 + 1] = (hash2(s, 2, 611) - 0.5) * 2.2;
      sPos[s * 3 + 2] = (hash2(s, 3, 611) - 0.5) * 2.8;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    group.add(new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.16,
        map: getSoftSpriteTexture(),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    ));

    group.userData.spinTarget = group;
    return group;
  }

  // ---------- Photorealistic Barred Spiral Galaxy ----------
  function buildGalaxyModel() {
    const group = new THREE.Group();
    const count = getQualitySpec().particles;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const arms = 4;

    for (let i = 0; i < count; i++) {
      const r = Math.pow(hash2(i, 1, 314), 1.55) * 3.8;
      const armAngle = ((i % arms) / arms) * Math.PI * 2;
      const spinAngle = r * 1.55;
      const scatter = (hash2(i, 2, 314) - 0.5) * (0.24 + r * 0.17);
      const scatterZ = (hash2(i, 3, 314) - 0.5) * (0.24 + r * 0.17);

      pos[i * 3] = Math.cos(armAngle + spinAngle) * r + scatter;
      pos[i * 3 + 1] = (hash2(i, 4, 314) - 0.5) * (0.42 / (1 + r * 0.75));
      pos[i * 3 + 2] = Math.sin(armAngle + spinAngle) * r + scatterZ;

      const t = clamp(r / 3.8, 0, 1);
      // Warm golden galactic core transitioning to blue-white young spiral arms
      const c = lerpRGB([255, 218, 152], [116, 174, 255], t);
      cols[i * 3] = c[0] / 255;
      cols[i * 3 + 1] = c[1] / 255;
      cols[i * 3 + 2] = c[2] / 255;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    group.add(new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.16,
        map: getSoftSpriteTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    ));

    // Luminous warm galactic core bulge
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 28, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0.92 })
    );
    group.add(core);
    group.add(createAtmosphereMesh(0.82, 0xffc878, 0.85, 2.5));

    group.rotation.x = 0.48;
    group.userData.spinTarget = group;
    return group;
  }

  // ---------- PBR Orbital Space Station ----------
  function buildStationModel() {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, metalness: 0.62, roughness: 0.32 });
    const foilMat = new THREE.MeshStandardMaterial({ color: 0xd4a44a, metalness: 0.78, roughness: 0.28 });
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x162b52, emissive: 0x08142b, metalness: 0.72, roughness: 0.22 });
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.55, roughness: 0.45 });

    // Pressurized laboratory spine
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.35, 28), hullMat);
    spine.rotation.z = Math.PI / 2;
    group.add(spine);

    // Docking hub & gold thermal collar
    const node = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.45, 24), hullMat);
    group.add(node);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.22, 24), foilMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = 0.55;
    group.add(collar);

    // Integrated backbone truss
    const truss = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.11, 0.11), trussMat);
    group.add(truss);

    // 4 pairs of realistic photovoltaic solar wings
    [-1.72, -1.16, 1.16, 1.72].forEach((x) => {
      const topWing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.42, 0.025), solarMat);
      topWing.position.set(x, 0.8, 0);
      group.add(topWing);

      const botWing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.42, 0.025), solarMat);
      botWing.position.set(x, -0.8, 0);
      group.add(botWing);
    });

    // Observation cupola & high-gain antenna dish
    const cupola = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), hullMat);
    cupola.position.set(0, 0.72, 0);
    group.add(cupola);

    group.rotation.set(0.32, 0.42, 0.16);
    group.userData.spinTarget = group;
    return group;
  }

  // ---------- Photorealistic Textured Solar System Orrery ----------
  function buildOrreryGroup() {
    const group = new THREE.Group();

    // Glowing Sun with solar plasma corona
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 36, 36),
      new THREE.MeshBasicMaterial({ color: 0xfff0c2 })
    );
    group.add(sun);
    group.add(createAtmosphereMesh(2.05, 0xff9b26, 1.25, 2.4));

    // Point light radiating from the Sun onto all orbiting planets
    const sunLight = new THREE.PointLight(0xfff4df, 2.2, 90, 1.1);
    group.add(sunLight);

    const planets = window.SPACE_DATA.destinations.filter((d) => d.category === 'Planets');
    const orbitItems = [];

    planets.forEach((p, idx) => {
      const orbitR = p.model.orbitRadius;
      const track = new THREE.Mesh(
        new THREE.RingGeometry(orbitR - 0.028, orbitR + 0.028, 96),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
      );
      track.rotation.x = Math.PI / 2;
      group.add(track);

      const pivot = new THREE.Group();
      pivot.rotation.y = idx * 0.95;

      const tex = getPlanetTextures(p.id);
      const r = Math.max(0.26, p.model.radius * 0.36);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(r, 28, 28),
        new THREE.MeshStandardMaterial({ map: tex.map, roughness: 0.75, metalness: 0.05 })
      );
      mesh.position.x = orbitR;
      pivot.add(mesh);

      if (p.model.ring) {
        const innerR = r * 1.3;
        const outerR = r * 2.25;
        const rGeo = new THREE.RingGeometry(innerR, outerR, 48, 1);
        const pAttr = rGeo.attributes.position;
        const uAttr = rGeo.attributes.uv;
        for (let i = 0; i < pAttr.count; i++) {
          const dist = Math.hypot(pAttr.getX(i), pAttr.getY(i));
          uAttr.setXY(i, clamp((dist - innerR) / (outerR - innerR), 0, 1), 0.5);
        }
        const miniRing = new THREE.Mesh(
          rGeo,
          new THREE.MeshBasicMaterial({
            map: createRingTexture(p.id === 'saturn'),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
          })
        );
        miniRing.position.x = orbitR;
        miniRing.rotation.x = Math.PI / 2 - (p.model.ringTilt || 0.45);
        pivot.add(miniRing);
      }

      group.add(pivot);
      orbitItems.push({ pivot, mesh, speed: p.model.orbitSpeed });
    });

    group.userData.orbitItems = orbitItems;
    return group;
  }

  function clearActiveObject() {
    if (activeGroup && scene) {
      scene.remove(activeGroup);
      activeGroup = null;
    }
    if (orreryGroup && scene) {
      scene.remove(orreryGroup);
      orreryGroup = null;
    }
  }

  function loadDestination(dest, smoothZoom) {
    currentDest = dest;
    if (useFallback2D || !scene) return;
    clearActiveObject();

    if (mode === 'orrery') {
      orreryGroup = buildOrreryGroup();
      scene.add(orreryGroup);
      targetRadius = 25;
      targetPhi = 1.02;
      return;
    }

    const kind = (dest.model && dest.model.kind) || 'planet';
    if (kind === 'blackhole') activeGroup = buildBlackHoleModel();
    else if (kind === 'galaxy') activeGroup = buildGalaxyModel();
    else if (kind === 'nebula') activeGroup = buildNebulaModel();
    else if (kind === 'station') activeGroup = buildStationModel();
    else activeGroup = buildPlanetModel(dest);

    scene.add(activeGroup);
    if (smoothZoom !== false) {
      currentRadius = 8.4; // Subtle cinematic zoom-in transition
    }
    targetRadius = kind === 'blackhole' || kind === 'galaxy' ? 6.8 : dest.id === 'saturn' ? 6.2 : 5.0;
    targetPhi = 1.24;
  }

  function setMode(nextMode) {
    mode = nextMode === 'orrery' ? 'orrery' : 'inspect';
    if (currentDest) loadDestination(currentDest, true);
  }

  function setAutoRotate(val) {
    autoRotate = Boolean(val);
  }

  function zoomIn() {
    const minR = mode === 'orrery' ? 8.5 : 2.6;
    targetRadius = clamp(targetRadius * 0.82, minR, 44);
  }

  function zoomOut() {
    const maxR = mode === 'orrery' ? 44 : 13;
    targetRadius = clamp(targetRadius * 1.22, 2.6, maxR);
  }

  function resetView() {
    targetTheta = 0.55;
    targetPhi = mode === 'orrery' ? 1.02 : 1.24;
    targetRadius = mode === 'orrery' ? 25 : 5.0;
  }

  function bindPointerEvents(el) {
    el.addEventListener('pointerdown', (e) => {
      const now = Date.now();
      if (now - lastTapTime < 280) {
        resetView();
      }
      lastTapTime = now;
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetTheta -= dx * 0.0075;
      targetPhi = clamp(targetPhi - dy * 0.0075, 0.22, Math.PI - 0.22);
    });

    window.addEventListener('pointerup', () => {
      isDragging = false;
    });

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const minR = mode === 'orrery' ? 8.5 : 2.6;
      const maxR = mode === 'orrery' ? 44 : 13;
      targetRadius = clamp(targetRadius + e.deltaY * 0.006, minR, maxR);
    }, { passive: false });

    el.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        isDragging = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartRadius = targetRadius;
      }
    }, { passive: true });

    el.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const scale = pinchStartDist / Math.max(dist, 10);
        const minR = mode === 'orrery' ? 8.5 : 2.6;
        const maxR = mode === 'orrery' ? 44 : 13;
        targetRadius = clamp(pinchStartRadius * scale, minR, maxR);
      }
    }, { passive: true });
  }

  function initFallback2D(el) {
    useFallback2D = true;
    fbCanvas = document.createElement('canvas');
    el.innerHTML = '';
    el.appendChild(fbCanvas);
    fbCtx = fbCanvas.getContext('2d');
    bindPointerEvents(fbCanvas);
    resize();
    animateFallback();
  }

  function animateFallback() {
    if (animId) cancelAnimationFrame(animId);
    const draw = () => {
      animId = requestAnimationFrame(draw);
      if (!fbCanvas || !fbCtx) return;
      const w = fbCanvas.width;
      const h = fbCanvas.height;
      if (autoRotate && !isDragging) targetTheta += 0.008;
      currentTheta += (targetTheta - currentTheta) * 0.1;
      currentRadius += (targetRadius - currentRadius) * 0.1;

      fbCtx.fillStyle = '#000000';
      fbCtx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const r = clamp((Math.min(w, h) * 0.29) * (5.2 / currentRadius), 38, Math.min(w, h) * 0.42);
      const grad = fbCtx.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.08, cx, cy, r);
      grad.addColorStop(0, '#6db6ff');
      grad.addColorStop(0.55, '#194a8d');
      grad.addColorStop(1, '#040914');

      fbCtx.beginPath();
      fbCtx.arc(cx, cy, r, 0, Math.PI * 2);
      fbCtx.fillStyle = grad;
      fbCtx.fill();

      fbCtx.fillStyle = '#a1a1aa';
      fbCtx.font = '11px monospace';
      fbCtx.textAlign = 'center';
      fbCtx.fillText('2D FALLBACK MODE · WEBGL UNAVAILABLE', cx, h - 14);
    };
    draw();
  }

  function resize() {
    if (!container) return;
    const w = container.clientWidth || 320;
    const h = container.clientHeight || 300;
    if (useFallback2D && fbCanvas) {
      fbCanvas.width = w;
      fbCanvas.height = h;
      return;
    }
    if (renderer && camera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  }

  function monitorPerformance() {
    if (qualityPreference !== 'auto' || resolvedQuality === 'low') return;
    fpsFrames += 1;
    const now = performance.now();
    if (now - fpsLastCheck >= 2200) {
      const fps = (fpsFrames * 1000) / (now - fpsLastCheck);
      fpsFrames = 0;
      fpsLastCheck = now;
      if (fps < 24) {
        lowFpsStrikes += 1;
        if (lowFpsStrikes >= 2) {
          lowFpsStrikes = 0;
          const next = resolvedQuality === 'high' ? 'medium' : 'low';
          resolvedQuality = next;
          if (renderer) renderer.setPixelRatio(getQualitySpec().dpr);
          if (typeof qualityChangeCb === 'function') {
            qualityChangeCb({ preference: qualityPreference, resolved: resolvedQuality, autoScaled: true });
          }
        }
      } else {
        lowFpsStrikes = 0;
      }
    }
  }

  function animate() {
    if (animId) cancelAnimationFrame(animId);
    const loop = () => {
      animId = requestAnimationFrame(loop);
      if (!renderer || !scene || !camera) return;

      clockTime += 0.016;
      monitorPerformance();

      if (autoRotate && !isDragging) {
        targetTheta += mode === 'orrery' ? 0.0022 : 0.0034;
      }

      currentTheta += (targetTheta - currentTheta) * 0.085;
      currentPhi += (targetPhi - currentPhi) * 0.085;
      currentRadius += (targetRadius - currentRadius) * 0.085;

      camera.position.x = currentRadius * Math.sin(currentPhi) * Math.cos(currentTheta);
      camera.position.y = currentRadius * Math.cos(currentPhi);
      camera.position.z = currentRadius * Math.sin(currentPhi) * Math.sin(currentTheta);
      camera.lookAt(0, 0, 0);

      if (activeGroup) {
        if (activeGroup.userData.spinTarget) {
          activeGroup.userData.spinTarget.rotation.y += 0.0036;
        }
        if (activeGroup.userData.cloudMesh) {
          activeGroup.userData.cloudMesh.rotation.y += 0.0048;
        }
        if (activeGroup.userData.moonOrbit) {
          activeGroup.userData.moonOrbit.rotation.y += 0.011;
        }
        if (activeGroup.userData.shaderMat) {
          activeGroup.userData.shaderMat.uniforms.uTime.value = clockTime;
        }
      }

      if (orreryGroup && orreryGroup.userData.orbitItems) {
        orreryGroup.userData.orbitItems.forEach((item) => {
          item.pivot.rotation.y += item.speed;
          item.mesh.rotation.y += 0.01;
        });
      }

      if (starField) {
        starField.rotation.y += 0.00018;
      }

      renderer.render(scene, camera);
    };
    loop();
  }

  function init(el, initialDest, opts) {
    container = el;
    const options = opts || {};
    autoRotate = options.autoRotate !== false;
    qualityChangeCb = options.onQualityChange || null;
    currentDest = initialDest;
    applyQuality(options.graphicsQuality || 'auto', false);

    if (typeof window.THREE === 'undefined') {
      initFallback2D(el);
      return false;
    }

    try {
      const w = el.clientWidth || 320;
      const h = el.clientHeight || 300;
      renderer = new THREE.WebGLRenderer({ antialias: resolvedQuality !== 'low', powerPreference: 'high-performance' });
      renderer.setPixelRatio(getQualitySpec().dpr);
      renderer.setSize(w, h);
      renderer.setClearColor(0x000000, 1);
      if (THREE.ACESFilmicToneMapping) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
      }

      el.innerHTML = '';
      el.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 260);

      // Realistic solar lighting: crisp warm key light, subtle cool space fill, deep terminator contrast
      const hemi = new THREE.HemisphereLight(0x9ec5ff, 0x05070c, 0.24);
      const sunKey = new THREE.DirectionalLight(0xfff6e8, 2.05);
      sunKey.position.set(10, 5, 9);
      const rimFill = new THREE.DirectionalLight(0x6b8cc7, 0.26);
      rimFill.position.set(-10, -4, -8);

      scene.add(hemi, sunKey, rimFill);
      starField = buildStarfield();
      scene.add(starField);

      bindPointerEvents(renderer.domElement);
      window.addEventListener('resize', resize);

      loadDestination(initialDest, false);
      animate();
      return true;
    } catch (_) {
      initFallback2D(el);
      return false;
    }
  }

  // ---------- Seamlessly Move Single WebGL Context Between Views ----------
  function mountTo(targetEl) {
    if (!targetEl || !container) return;
    if (container.parentElement !== targetEl) {
      targetEl.appendChild(container);
    }
    setTimeout(resize, 30);
  }

  // ---------- High-DPI Photorealistic Planetary Hero Portrait ----------
  function renderPortraitToCanvas(targetCanvas, destId) {
    if (!targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // Multi-temperature deep-space starfield
    for (let i = 0; i < 180; i++) {
      const sx = hash2(i, 1, 409) * w;
      const sy = hash2(i, 2, 409) * h;
      const sz = hash2(i, 3, 409) > 0.85 ? 2.1 : 1.15;
      const tint = i % 5 === 0 ? '186,216,255' : i % 7 === 0 ? '255,226,184' : '255,255,255';
      ctx.fillStyle = `rgba(${tint},${0.25 + hash2(i, 4, 409) * 0.7})`;
      ctx.fillRect(sx, sy, sz, sz);
    }

    const cx = w / 2;
    const cy = h / 2;
    const isRinged = destId === 'saturn' || destId === 'uranus';
    const R = Math.min(w, h) * (isRinged ? 0.30 : 0.38);

    // Subtle atmospheric ambient halo behind sphere
    const haloColors = {
      earth: 'rgba(90, 174, 255, 0.32)',
      venus: 'rgba(255, 210, 138, 0.25)',
      mars: 'rgba(232, 123, 74, 0.24)',
      jupiter: 'rgba(242, 201, 155, 0.20)',
      saturn: 'rgba(235, 212, 167, 0.22)',
      uranus: 'rgba(139, 226, 236, 0.28)',
      neptune: 'rgba(69, 125, 255, 0.30)',
      titan: 'rgba(240, 166, 66, 0.32)',
      europa: 'rgba(210, 226, 240, 0.20)',
      enceladus: 'rgba(190, 232, 255, 0.26)',
      pluto: 'rgba(205, 185, 168, 0.16)',
      mercury: 'rgba(195, 192, 188, 0.14)'
    };
    const halo = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.2, R * 0.75, cx, cy, R * 1.48);
    halo.addColorStop(0, haloColors[destId] || 'rgba(255,255,255,0.16)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // Draw back half of rings for Saturn / Uranus
    function drawRings(frontHalf) {
      if (!isRinged) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(destId === 'saturn' ? -0.28 : 1.25);
      const bands = destId === 'saturn'
        ? [
            [2.32, 0.56, 13, 'rgba(222,204,170,0.68)'],
            [1.98, 0.48, 22, 'rgba(242,228,198,0.88)'],
            [1.56, 0.38, 10, 'rgba(176,158,132,0.34)']
          ]
        : [
            [1.82, 0.38, 4, 'rgba(180,224,236,0.44)'],
            [1.55, 0.32, 3, 'rgba(180,224,236,0.28)']
          ];
      bands.forEach(([rxM, ryM, lw, col]) => {
        ctx.beginPath();
        ctx.ellipse(0, 0, R * rxM, R * ryM, 0, frontHalf ? 0 : Math.PI, frontHalf ? Math.PI : Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * (R / 110);
        ctx.stroke();
      });
      ctx.restore();
    }

    drawRings(false);

    // Ray-cast textured 3D sphere projection using our NASA-grade procedural texture
    const texBundle = getPlanetTextures(destId);
    const diffImgEl = texBundle && texBundle.map ? texBundle.map.image : null;
    const cloudImgEl = texBundle && texBundle.cloudMap ? texBundle.cloudMap.image : null;

    if (diffImgEl) {
      const tw = diffImgEl.width;
      const th = diffImgEl.height;
      const tData = diffImgEl.getContext('2d').getImageData(0, 0, tw, th).data;
      const cData = cloudImgEl ? cloudImgEl.getContext('2d').getImageData(0, 0, tw, th).data : null;

      const x0 = Math.max(0, Math.floor(cx - R - 2));
      const y0 = Math.max(0, Math.floor(cy - R - 2));
      const bw = Math.min(w - x0, Math.ceil(R * 2 + 4));
      const bh = Math.min(h - y0, Math.ceil(R * 2 + 4));
      const outImg = ctx.getImageData(x0, y0, bw, bh);
      const oData = outImg.data;

      // Solar directional light vector (upper-left-front)
      const lx = -0.58;
      const ly = -0.32;
      const lz = 0.75;
      const rotOffset = destId === 'jupiter' ? 0.08 : destId === 'pluto' ? 0.02 : 0.18;

      for (let py = 0; py < bh; py++) {
        const ny = (y0 + py - cy) / R;
        for (let px = 0; px < bw; px++) {
          const nx = (x0 + px - cx) / R;
          const r2 = nx * nx + ny * ny;
          if (r2 > 1.0) continue;
          const nz = Math.sqrt(1.0 - r2);

          // Spherical UV mapping
          const u = ((Math.atan2(nx, nz) / (Math.PI * 2)) + 0.5 + rotOffset) % 1.0;
          const v = clamp(Math.asin(clamp(ny, -1, 1)) / Math.PI + 0.5, 0, 0.999);
          const tx = Math.floor(u * tw);
          const ty = Math.floor(v * th);
          const tIdx = (ty * tw + tx) * 4;

          let rCol = tData[tIdx];
          let gCol = tData[tIdx + 1];
          let bCol = tData[tIdx + 2];

          if (cData) {
            const ca = cData[tIdx + 3] / 255;
            if (ca > 0.02) {
              rCol = lerp(rCol, 250, ca * 0.88);
              gCol = lerp(gCol, 252, ca * 0.88);
              bCol = lerp(bCol, 255, ca * 0.88);
            }
          }

          // Lambertian diffuse + soft terminator + subtle Fresnel limb scatter
          const ndotl = nx * lx + ny * ly + nz * lz;
          const diffuse = clamp(ndotl * 1.18, 0.025, 1.08);
          const rim = Math.pow(1.0 - nz, 3.2) * clamp(ndotl + 0.35, 0, 1);

          let rr = rCol * diffuse;
          let gg = gCol * diffuse;
          let bb = bCol * diffuse;

          if (destId === 'earth') {
            rr += rim * 70;
            gg += rim * 155;
            bb += rim * 255;
          } else if (destId === 'neptune' || destId === 'uranus') {
            rr += rim * 65;
            gg += rim * 140;
            bb += rim * 230;
          } else if (destId === 'titan' || destId === 'venus') {
            rr += rim * 220;
            gg += rim * 150;
            bb += rim * 60;
          } else {
            rr += rim * 45;
            gg += rim * 45;
            bb += rim * 48;
          }

          const oIdx = (py * bw + px) * 4;
          oData[oIdx] = clamp(Math.round(rr), 0, 255);
          oData[oIdx + 1] = clamp(Math.round(gg), 0, 255);
          oData[oIdx + 2] = clamp(Math.round(bb), 0, 255);
          oData[oIdx + 3] = 255;
        }
      }
      ctx.putImageData(outImg, x0, y0);
    }

    drawRings(true);
  }

  return {
    init,
    loadDestination,
    setMode,
    setAutoRotate,
    setQuality: (pref) => applyQuality(pref, true),
    getQualityInfo: () => ({ preference: qualityPreference, resolved: resolvedQuality }),
    zoomIn,
    zoomOut,
    resetView,
    resize,
    mountTo,
    renderPortraitToCanvas
  };
})();
