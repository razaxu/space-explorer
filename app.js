/* ==========================================================================
   SPACE EXPLORER — Main Application Controller (Photorealistic Edition)
   RAZA STUDIOS · Raza Ansari — Founder & Developer
   ========================================================================== */

(function () {
  const DATA = window.SPACE_DATA;
  const DB = window.SpaceDB;
  const Scene3D = window.SpaceScene3D;

  let appState = null;
  let activeView = 'home';
  let selectedDestId = 'earth';
  let destFilter = 'All';
  let destSearch = '';
  let sceneMode = 'inspect';
  let missionFilter = 'All';
  let galleryFilter = 'All';

  // Quiz runtime state
  let quizDifficulty = 'All';
  let quizQuestions = [];
  let quizIndex = 0;
  let quizScore = 0;
  let quizAnswered = false;

  // Black hole welcome animation loop ID
  let introAnimId = null;

  // ---------- Toast Utility ----------
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
  }

  // ---------- Cinematic Photorealistic Black Hole Welcome Animation ----------
  function startBlackHoleIntro() {
    const screen = document.getElementById('welcome-screen');
    const canvas = document.getElementById('blackhole-canvas');
    if (!screen || !canvas) return;
    screen.classList.remove('hidden');
    const ctx = canvas.getContext('2d');

    const stars = [];
    for (let i = 0; i < 160; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.4,
        a: 0.25 + Math.random() * 0.75,
        tint: i % 5 === 0 ? '200,222,255' : i % 7 === 0 ? '255,228,196' : '255,255,255'
      });
    }

    const particles = [];
    for (let i = 0; i < 320; i++) {
      const norm = Math.random();
      particles.push({
        angle: Math.random() * Math.PI * 2,
        radius: 66 + Math.pow(norm, 1.35) * 240,
        norm,
        speed: 0.005 + (1 - norm) * 0.02,
        size: 0.8 + Math.random() * 2.1,
        tilt: 0.23 + Math.random() * 0.05
      });
    }

    function fitCanvas() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    fitCanvas();
    window.addEventListener('resize', fitCanvas);

    if (introAnimId) cancelAnimationFrame(introAnimId);

    function renderFrame() {
      if (screen.classList.contains('hidden')) {
        cancelAnimationFrame(introAnimId);
        return;
      }
      introAnimId = requestAnimationFrame(renderFrame);
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const scale = Math.max(Math.min(w, h) / 720, 0.52);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(0, 0, w, h);

      // Deep-space starfield
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        ctx.fillStyle = `rgba(${s.tint}, ${s.a * 0.7})`;
        ctx.fillRect(s.x * w, s.y * h, s.r, s.r);
      }

      // Gravitational lensing warm outer corona
      const haloR = 138 * scale;
      const outerGlow = ctx.createRadialGradient(cx, cy, haloR * 0.35, cx, cy, haloR * 2.4);
      outerGlow.addColorStop(0, 'rgba(0, 0, 0, 1)');
      outerGlow.addColorStop(0.28, 'rgba(255, 198, 120, 0.36)');
      outerGlow.addColorStop(0.5, 'rgba(225, 108, 36, 0.14)');
      outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Gravitationally lensed upper & lower bent accretion light arc
      const coreR = 58 * scale;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.38, 0, Math.PI * 2);
      ctx.lineWidth = 10 * scale;
      const arcGrad = ctx.createLinearGradient(cx - coreR * 1.5, cy, cx + coreR * 1.5, cy);
      arcGrad.addColorStop(0, 'rgba(255, 240, 210, 0.72)');
      arcGrad.addColorStop(0.5, 'rgba(255, 152, 58, 0.38)');
      arcGrad.addColorStop(1, 'rgba(180, 62, 18, 0.22)');
      ctx.strokeStyle = arcGrad;
      ctx.stroke();
      ctx.restore();

      // Back half of swirling relativistic accretion disk
      particles.forEach((p) => {
        p.angle += p.speed;
        const r = p.radius * scale;
        const x = cx + Math.cos(p.angle) * r;
        const y = cy + Math.sin(p.angle) * r * p.tilt;
        if (Math.sin(p.angle) < 0) {
          const doppler = 0.65 + 0.35 * (-Math.cos(p.angle));
          const g = Math.round(130 + (1 - p.norm) * 115);
          const b = Math.round(40 + (1 - p.norm) * 180);
          ctx.fillStyle = `rgba(255, ${g}, ${b}, ${Math.min(1, (0.35 + (1 - p.norm) * 0.6) * doppler)})`;
          ctx.beginPath();
          ctx.arc(x, y, p.size * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Pure matte-black Event Horizon singularity + razor photon ring
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(255, 232, 188, 0.92)';
      ctx.stroke();

      // Front half of swirling accretion disk crossing in front of black hole
      particles.forEach((p) => {
        const r = p.radius * scale;
        const x = cx + Math.cos(p.angle) * r;
        const y = cy + Math.sin(p.angle) * r * p.tilt;
        if (Math.sin(p.angle) >= 0) {
          const doppler = 0.72 + 0.38 * (-Math.cos(p.angle));
          const g = Math.round(145 + (1 - p.norm) * 110);
          const b = Math.round(55 + (1 - p.norm) * 190);
          ctx.fillStyle = `rgba(255, ${g}, ${b}, ${Math.min(1, (0.45 + (1 - p.norm) * 0.55) * doppler)})`;
          ctx.beginPath();
          ctx.arc(x, y, p.size * scale * 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    renderFrame();
  }

  async function dismissIntro() {
    const screen = document.getElementById('welcome-screen');
    if (screen) screen.classList.add('hidden');
    if (introAnimId) cancelAnimationFrame(introAnimId);
    if (appState && !appState.profile.seenIntro) {
      appState.profile.seenIntro = true;
      appState = await DB.saveState(appState);
    }
    setTimeout(() => Scene3D.resize(), 120);
  }

  // ---------- Navigation ----------
  function switchView(viewId) {
    activeView = viewId;
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewId}`);
    });
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === viewId);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (viewId === 'solar') {
      const slot = document.getElementById('solar-stage-slot');
      if (slot) Scene3D.mountTo(slot);
      setTimeout(() => Scene3D.resize(), 60);
    }
    if (viewId === 'gallery') {
      renderGallery();
    }
    if (viewId === 'profile') {
      renderProfile();
    }
    if (viewId === 'home') {
      renderHome();
    }
  }

  function jumpToDestination(destId) {
    const found = DATA.destinations.find((d) => d.id === destId);
    if (!found) return;
    selectedDestId = found.id;
    sceneMode = 'inspect';
    updateModeButtons();
    Scene3D.setMode('inspect');
    Scene3D.loadDestination(found, true);
    renderSolarSystem();
    switchView('solar');
  }


  // ---------- Dedicated Planet & World Information Page (12 Worlds) ----------
  function openWorldPage(destId) {
    const dest = DATA.destinations.find((d) => d.id === destId);
    if (!dest) return;
    if (!dest.page) {
      jumpToDestination(destId);
      return;
    }

    selectedDestId = dest.id;
    sceneMode = 'inspect';
    const order = DATA.worldOrder;
    const idx = order.indexOf(dest.id);
    const prevId = order[(idx - 1 + order.length) % order.length];
    const nextId = order[(idx + 1) % order.length];
    const prevDest = DATA.destinations.find((d) => d.id === prevId);
    const nextDest = DATA.destinations.find((d) => d.id === nextId);

    const isBookmarked = appState.bookmarks.includes(dest.id);
    const isExplored = appState.explored.includes(dest.id);
    const p = dest.page;

    const root = document.getElementById('planet-detail-root');
    if (!root) return;

    // Safely detach WebGL container before rewriting innerHTML so it is never destroyed
    const solarSlot = document.getElementById('solar-stage-slot');
    if (solarSlot) Scene3D.mountTo(solarSlot);

    root.innerHTML = `
      <div class="world-topbar">
        <button type="button" class="btn btn-sm btn-ghost" id="btn-world-back">← Back to Solar System</button>
        <div class="world-topbar-actions">
          <select id="world-quick-jump" aria-label="Jump to another planet or moon" class="filter-pill" style="background:#0a0a0a;color:#f5f5f7;cursor:pointer;">
            ${order.map((id) => {
              const item = DATA.destinations.find((d) => d.id === id);
              return `<option value="${id}" ${id === dest.id ? 'selected' : ''}>${item ? item.name : id}</option>`;
            }).join('')}
          </select>
          <button type="button" class="btn btn-sm ${isExplored ? 'btn-primary' : 'btn-secondary'}" id="btn-world-explored">
            ${isExplored ? 'Explored ✓' : 'Mark Explored'}
          </button>
          <button type="button" class="btn btn-sm ${isBookmarked ? 'btn-primary' : 'btn-ghost'}" id="btn-world-bookmark">
            ${isBookmarked ? 'Bookmarked ★' : 'Bookmark'}
          </button>
        </div>
      </div>

      <article class="world-hero">
        <div>
          <div class="section-kicker">${dest.orderLabel || dest.type}</div>
          <h1 class="world-title-xl">${dest.name}</h1>
          <p class="world-intro-text">${p.intro}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <span class="tag tag-solid">${dest.type}</span>
            <span class="tag">SOURCE: NASA FACT SHEET &amp; ESA</span>
          </div>
        </div>
        <div class="world-portrait-frame">
          <canvas id="world-portrait-canvas" width="720" height="540"></canvas>
          <div class="world-portrait-caption">
            <span class="tag" style="background:rgba(0,0,0,0.75);">${dest.name.toUpperCase()} · SURFACE PLATE</span>
            <span class="tag" style="background:rgba(0,0,0,0.75);">${dest.diameter}</span>
          </div>
        </div>
      </article>

      <div class="world-block">
        <div class="section-head">
          <div>
            <div class="section-kicker">Live Three.js WebGL Model</div>
            <h2 class="section-title">Interactive 3D ${dest.name}</h2>
          </div>
        </div>
        <div class="viewer-stage" style="height:clamp(280px, 42vh, 420px);">
          <div id="detail-3d-slot" style="width:100%;height:100%;"></div>
          <div class="viewer-hud-bottom">
            <span class="viewer-hint">DRAG TO ROTATE · PINCH / SCROLL ZOOM</span>
            <div class="viewer-controls">
              <button type="button" class="icon-btn" id="btn-d3d-zin" title="Zoom In" aria-label="Zoom In">
                <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
              </button>
              <button type="button" class="icon-btn" id="btn-d3d-zout" title="Zoom Out" aria-label="Zoom Out">
                <svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>
              </button>
              <button type="button" class="icon-btn ${appState.profile.autoRotate ? 'active' : ''}" id="btn-d3d-rot" title="Toggle Auto-Rotate" aria-label="Toggle Auto-Rotate">
                <svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
              </button>
              <button type="button" class="icon-btn" id="btn-d3d-rst" title="Reset Camera" aria-label="Reset Camera">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="world-block">
        <div class="section-head">
          <div>
            <div class="section-kicker">Verified Telemetry</div>
            <h2 class="section-title">Key Planetary Facts</h2>
          </div>
        </div>
        <div class="world-facts-grid">
          ${p.facts.map((f) => `
            <div class="world-fact-card">
              <div class="world-fact-top">
                <span class="world-fact-label">${f.label}</span>
                <span class="sci-badge ${f.tag === 'Estimate' ? 'estimate' : ''}">${f.tag}</span>
              </div>
              <div class="world-fact-value">${f.value}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="world-block">
        <div class="card world-special-card">
          <div class="section-kicker">Distinguishing Characteristics</div>
          <h2 class="section-title" style="margin:4px 0 10px;">What Makes ${dest.name} Special?</h2>
          <p style="color:var(--silver-soft);font-size:14.5px;line-height:1.65;">${p.special}</p>
        </div>
      </div>

      <div class="world-block">
        <div class="section-head">
          <div>
            <div class="section-kicker">Confirmed Science &amp; Active Research</div>
            <h2 class="section-title">Interesting Facts &amp; Unique Discoveries</h2>
          </div>
        </div>
        <div class="world-discovery-list">
          ${p.discoveries.map((disc, i) => `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="world-fact-label">DISCOVERY 0${i + 1}</span>
                <span class="sci-badge ${disc.tag === 'Estimate' ? 'estimate' : ''}">${disc.tag}</span>
              </div>
              <p style="color:var(--text-secondary);font-size:13.8px;line-height:1.6;">${disc.text}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="world-block">
        <div class="section-head">
          <div>
            <div class="section-kicker">Robotic &amp; Orbital Heritage</div>
            <h2 class="section-title">Exploration Missions &amp; Spacecraft</h2>
          </div>
        </div>
        <div class="world-mission-grid">
          ${p.missions.map((ms) => `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="tag">${ms.agency}</span>
                <span class="dest-card-meta">${ms.year}</span>
              </div>
              <h3 style="font-size:15.5px;font-weight:600;margin-bottom:6px;">${ms.name}</h3>
              <p style="color:var(--text-secondary);font-size:13.5px;">${ms.detail}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="world-block">
        <div class="did-you-know-card">
          <div class="section-kicker">Did You Know?</div>
          <p style="font-size:15.5px;color:var(--text-primary);margin-top:8px;line-height:1.65;">${p.didYouKnow}</p>
        </div>
      </div>

      <nav class="world-prev-next" aria-label="Previous and Next Planet Navigation">
        <button type="button" class="world-nav-tile" data-open-world="${prevDest.id}">
          <span>← Previous World</span>
          <strong>${prevDest.name}</strong>
        </button>
        <button type="button" class="world-nav-tile next" data-open-world="${nextDest.id}">
          <span>Next World →</span>
          <strong>${nextDest.name}</strong>
        </button>
      </nav>
    `;

    // Activate view first so containers have real dimensions
    activeView = 'planet-detail';
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === 'view-planet-detail');
    });
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === 'solar');
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Render photorealistic hero portrait & mount live 3D model into the page
    const portraitCanvas = document.getElementById('world-portrait-canvas');
    Scene3D.renderPortraitToCanvas(portraitCanvas, dest.id);

    const detailSlot = document.getElementById('detail-3d-slot');
    Scene3D.mountTo(detailSlot);
    Scene3D.setMode('inspect');
    Scene3D.loadDestination(dest, true);

    // Wire page-local controls
    document.getElementById('btn-world-back').addEventListener('click', () => {
      renderSolarSystem();
      switchView('solar');
    });

    document.getElementById('world-quick-jump').addEventListener('change', (e) => {
      openWorldPage(e.target.value);
    });

    document.getElementById('btn-world-explored').addEventListener('click', async () => {
      if (appState.explored.includes(dest.id)) {
        appState.explored = appState.explored.filter((x) => x !== dest.id);
        showToast(`${dest.name} unmarked`);
      } else {
        appState.explored.push(dest.id);
        showToast(`${dest.name} logged as explored`);
      }
      appState = await DB.saveState(appState);
      renderHome();
      openWorldPage(dest.id);
    });

    document.getElementById('btn-world-bookmark').addEventListener('click', async () => {
      if (appState.bookmarks.includes(dest.id)) {
        appState.bookmarks = appState.bookmarks.filter((x) => x !== dest.id);
        showToast(`Removed ${dest.name} from bookmarks`);
      } else {
        appState.bookmarks.push(dest.id);
        showToast(`Bookmarked ${dest.name}`);
      }
      appState = await DB.saveState(appState);
      renderHome();
      openWorldPage(dest.id);
    });

    document.getElementById('btn-d3d-zin').addEventListener('click', () => Scene3D.zoomIn());
    document.getElementById('btn-d3d-zout').addEventListener('click', () => Scene3D.zoomOut());
    document.getElementById('btn-d3d-rst').addEventListener('click', () => Scene3D.resetView());
    document.getElementById('btn-d3d-rot').addEventListener('click', async (e) => {
      appState.profile.autoRotate = !appState.profile.autoRotate;
      Scene3D.setAutoRotate(appState.profile.autoRotate);
      e.currentTarget.classList.toggle('active', appState.profile.autoRotate);
      const mainRot = document.getElementById('btn-autorotate');
      if (mainRot) mainRot.classList.toggle('active', appState.profile.autoRotate);
      appState = await DB.saveState(appState);
      showToast(appState.profile.autoRotate ? '3D Auto-Rotation On' : '3D Auto-Rotation Paused');
    });
  }

  // ---------- Graphics Quality Sync ----------
  function updateQualityUI(info) {
    const qInfo = info || Scene3D.getQualityInfo();
    const labelText = qInfo.preference === 'auto'
      ? `AUTO · ${qInfo.resolved.toUpperCase()}`
      : qInfo.resolved.toUpperCase();

    const hudSel = document.getElementById('hud-quality-select');
    if (hudSel) hudSel.value = qInfo.preference;

    const profSel = document.getElementById('profile-quality-select');
    if (profSel) profSel.value = qInfo.preference;

    const badge = document.getElementById('quality-resolved-badge');
    if (badge) badge.textContent = labelText;

    if (qInfo.autoScaled) {
      showToast(`Graphics auto-scaled to ${qInfo.resolved.toUpperCase()} for smooth Android performance`);
    }
  }

  // ---------- Home Section ----------
  function renderHome() {
    const exploredCount = appState.explored.length;
    const totalDest = DATA.destinations.length;
    const bestQuiz = appState.quizHistory.length
      ? Math.max(...appState.quizHistory.map((q) => Math.round((q.score / q.total) * 100))) + '%'
      : '—';

    const elCallsign = document.getElementById('home-callsign');
    if (elCallsign) elCallsign.textContent = `COMMANDER ${appState.profile.callsign.toUpperCase()}`;

    const elExplored = document.getElementById('stat-explored');
    const elBookmarks = document.getElementById('stat-bookmarks');
    const elMissions = document.getElementById('stat-missions');
    const elQuizBest = document.getElementById('stat-quiz-best');

    if (elExplored) elExplored.textContent = `${exploredCount} / ${totalDest}`;
    if (elBookmarks) elBookmarks.textContent = String(appState.bookmarks.length);
    if (elMissions) elMissions.textContent = String(appState.savedMissions.length);
    if (elQuizBest) elQuizBest.textContent = bestQuiz;

    const featuredIds = ['earth', 'saturn', 'jupiter', 'mars', 'europa', 'titan'];
    const wrap = document.getElementById('home-featured-grid');
    if (!wrap) return;
    wrap.innerHTML = featuredIds.map((id) => {
      const d = DATA.destinations.find((item) => item.id === id);
      if (!d) return '';
      return `
        <button type="button" class="card card-interactive dest-mini-card" data-open-world="${d.id}">
          <div class="dest-mini-top">
            <span class="tag">${d.category}</span>
            <span class="dest-card-meta">${d.distance}</span>
          </div>
          <div class="dest-card-name">${d.name}</div>
          <div style="font-size:12.5px;color:var(--text-secondary);text-align:left;">${d.type}</div>
        </button>
      `;
    }).join('');
  }

  // ---------- Solar System & 3D Section ----------
  function updateModeButtons() {
    document.querySelectorAll('[data-scene-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-scene-mode') === sceneMode);
    });
  }

  function renderSolarSystem() {
    const dest = DATA.destinations.find((d) => d.id === selectedDestId) || DATA.destinations[0];
    const isBookmarked = appState.bookmarks.includes(dest.id);
    const isExplored = appState.explored.includes(dest.id);

    const hudTitle = document.getElementById('viewer-title');
    const hudSub = document.getElementById('viewer-sub');
    if (hudTitle) hudTitle.textContent = sceneMode === 'orrery' ? 'SOLAR SYSTEM ORRERY' : dest.name;
    if (hudSub) hudSub.textContent = sceneMode === 'orrery' ? '8 TEXTURED PLANETS · LIVE 3D' : `${dest.type} · ${dest.distance}`;

    const inspector = document.getElementById('dest-inspector');
    if (inspector) {
      inspector.innerHTML = `
        <div class="inspector-header">
          <div>
            <span class="tag">${dest.category}</span>
            <h3 style="font-size:1.35rem;font-weight:700;margin-top:8px;letter-spacing:0.05em;">${dest.name}</h3>
            <p style="font-size:13px;color:var(--text-muted);">${dest.type}</p>
          </div>
          <div class="inspector-actions">
            ${dest.page ? `<button type="button" class="btn btn-sm btn-primary" data-open-world="${dest.id}">Open Full Guide →</button>` : ''}
            <button type="button" class="btn btn-sm ${isExplored ? 'btn-primary' : 'btn-secondary'}" id="btn-mark-explored">
              ${isExplored ? 'Explored ✓' : 'Mark Explored'}
            </button>
            <button type="button" class="btn btn-sm ${isBookmarked ? 'btn-primary' : 'btn-ghost'}" id="btn-toggle-bookmark">
              ${isBookmarked ? 'Bookmarked ★' : 'Bookmark'}
            </button>
          </div>
        </div>
        <p style="color:var(--text-secondary);font-size:14px;">${dest.summary}</p>
        <div class="telemetry-grid">
          <div class="telemetry-item"><span>Distance</span><strong>${dest.distance}</strong></div>
          <div class="telemetry-item"><span>Diameter</span><strong>${dest.diameter}</strong></div>
          <div class="telemetry-item"><span>Orbit / Cycle</span><strong>${dest.orbit}</strong></div>
          <div class="telemetry-item"><span>Temperature</span><strong>${dest.temp}</strong></div>
          <div class="telemetry-item"><span>Gravity</span><strong>${dest.gravity}</strong></div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          ${dest.highlights.map((h) => `<span class="tag" style="text-transform:none;letter-spacing:0.02em;font-family:var(--font-sans);font-size:12px;">• ${h}</span>`).join('')}
        </div>
      `;

      document.getElementById('btn-mark-explored').addEventListener('click', async () => {
        if (appState.explored.includes(dest.id)) {
          appState.explored = appState.explored.filter((x) => x !== dest.id);
          showToast(`${dest.name} unmarked`);
        } else {
          appState.explored.push(dest.id);
          showToast(`${dest.name} logged as explored`);
        }
        appState = await DB.saveState(appState);
        renderSolarSystem();
        renderHome();
      });

      document.getElementById('btn-toggle-bookmark').addEventListener('click', async () => {
        if (appState.bookmarks.includes(dest.id)) {
          appState.bookmarks = appState.bookmarks.filter((x) => x !== dest.id);
          showToast(`Removed ${dest.name} from bookmarks`);
        } else {
          appState.bookmarks.push(dest.id);
          showToast(`Bookmarked ${dest.name}`);
        }
        appState = await DB.saveState(appState);
        renderSolarSystem();
        renderHome();
      });
    }

    const grid = document.getElementById('destinations-grid');
    if (!grid) return;
    const q = destSearch.trim().toLowerCase();
    const list = DATA.destinations.filter((d) => {
      const catOk = destFilter === 'All' || d.category === destFilter;
      const qOk = !q || d.name.toLowerCase().includes(q) || d.type.toLowerCase().includes(q);
      return catOk && qOk;
    });

    if (!list.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:var(--text-muted);">No destinations match "${destSearch}".</div>`;
      return;
    }

    grid.innerHTML = list.map((d) => {
      const selected = d.id === selectedDestId;
      const explored = appState.explored.includes(d.id);
      return `
        <button type="button" class="dest-card ${selected ? 'selected' : ''}" data-select-dest="${d.id}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span class="dest-card-meta">${d.category}</span>
            ${explored ? '<span class="tag" style="padding:1px 6px;font-size:9px;">LOGGED</span>' : ''}
          </div>
          <div class="dest-card-name">${d.name}</div>
          <div class="dest-card-meta">${d.type}</div>
          ${d.page ? `<span data-open-world="${d.id}" style="margin-top:6px;display:inline-block;padding:3px 9px;border-radius:999px;border:1px solid var(--border-strong);font-family:var(--font-mono);font-size:10px;letter-spacing:0.1em;color:var(--silver-bright);">OPEN GUIDE →</span>` : ''}
        </button>
      `;
    }).join('');
  }

  // ---------- Space Missions Section ----------
  function renderMissions() {
    const wrap = document.getElementById('missions-list');
    if (!wrap) return;
    const list = DATA.missions.filter((m) => missionFilter === 'All' || m.status === missionFilter);

    wrap.innerHTML = list.map((m) => {
      const saved = appState.savedMissions.includes(m.id);
      return `
        <article class="card card-interactive mission-card">
          <div class="mission-meta-row">
            <span class="tag ${m.status === 'Active' ? 'tag-solid' : ''}">${m.status}</span>
            <span class="dest-card-meta">${m.agency} · ${m.year}</span>
          </div>
          <h3 class="mission-title">${m.name}</h3>
          <p class="mission-desc">${m.summary}</p>
          <div class="mission-footer">
            <button type="button" class="btn btn-sm btn-secondary" data-open-mission="${m.id}">Briefing</button>
            <button type="button" class="btn btn-sm ${saved ? 'btn-primary' : 'btn-ghost'}" data-save-mission="${m.id}">
              ${saved ? 'Saved ✓' : 'Save Log'}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function openMissionModal(missionId) {
    const m = DATA.missions.find((item) => item.id === missionId);
    if (!m) return;
    const dest = DATA.destinations.find((d) => d.id === m.destinationId);
    const modal = document.getElementById('app-modal');
    const body = document.getElementById('modal-body');
    const title = document.getElementById('modal-title');

    title.textContent = m.name;
    body.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <span class="tag tag-solid">${m.status}</span>
        <span class="tag">${m.agency}</span>
        <span class="tag">${m.year}</span>
      </div>
      <p style="color:var(--text-secondary);font-size:14px;">${m.summary}</p>
      <div>
        <div class="section-kicker" style="margin-bottom:8px;">Mission Objectives</div>
        <ul style="padding-left:18px;display:flex;flex-direction:column;gap:6px;color:var(--silver-soft);font-size:13.5px;">
          ${m.objectives.map((obj) => `<li>${obj}</li>`).join('')}
        </ul>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
        ${dest ? `<button type="button" class="btn btn-primary btn-sm" id="modal-jump-3d">Inspect ${dest.name} in 3D</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" id="modal-dismiss">Close</button>
      </div>
    `;
    modal.classList.add('open');

    const jumpBtn = document.getElementById('modal-jump-3d');
    if (jumpBtn && dest) {
      jumpBtn.addEventListener('click', () => {
        modal.classList.remove('open');
        jumpToDestination(dest.id);
      });
    }
    document.getElementById('modal-dismiss').addEventListener('click', () => modal.classList.remove('open'));
  }

  // ---------- Photorealistic NASA-Style Astrophotography Gallery ----------
  function drawGalleryPlate(canvas, renderType) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const sc = w / 480;
    ctx.fillStyle = '#020307';
    ctx.fillRect(0, 0, w, h);

    // Rich multi-temperature deep-space starfield
    for (let i = 0; i < 160; i++) {
      const sx = ((i * 197 + 31) % w);
      const sy = ((i * 113 + 47) % h);
      const sz = (i % 7 === 0) ? 2.1 * sc : 1.1 * sc;
      const tint = i % 5 === 0 ? '186,216,255' : i % 6 === 0 ? '255,226,184' : '255,255,255';
      ctx.fillStyle = `rgba(${tint},${0.22 + (i % 8) * 0.095})`;
      ctx.fillRect(sx, sy, sz, sz);
    }

    const cx = w / 2;
    const cy = h / 2;

    if (renderType === 'blackhole') {
      const glow = ctx.createRadialGradient(cx, cy, 26 * sc, cx, cy, 175 * sc);
      glow.addColorStop(0, '#000000');
      glow.addColorStop(0.28, 'rgba(255,204,126,0.75)');
      glow.addColorStop(0.55, 'rgba(218,92,28,0.22)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Lensed upper & lower photon halo
      ctx.beginPath();
      ctx.arc(cx, cy, 56 * sc, 0, Math.PI * 2);
      ctx.lineWidth = 9 * sc;
      ctx.strokeStyle = 'rgba(255,196,112,0.58)';
      ctx.stroke();

      // Relativistic glowing accretion disk
      const diskGrad = ctx.createLinearGradient(cx - 175 * sc, cy, cx + 175 * sc, cy);
      diskGrad.addColorStop(0, 'rgba(255,244,218,0.95)');
      diskGrad.addColorStop(0.45, 'rgba(255,156,56,0.85)');
      diskGrad.addColorStop(1, 'rgba(156,42,14,0.45)');
      ctx.strokeStyle = diskGrad;
      ctx.lineWidth = 14 * sc;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 165 * sc, 32 * sc, -0.1, 0, Math.PI * 2);
      ctx.stroke();

      // Event horizon shadow
      ctx.beginPath();
      ctx.arc(cx, cy, 42 * sc, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();
      ctx.lineWidth = 2.2 * sc;
      ctx.strokeStyle = '#ffebc2';
      ctx.stroke();
    } else if (renderType === 'saturn') {
      // Back rings
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.26);
      const ringBands = [
        [152, 34, 10, 'rgba(226,208,172,0.68)'],
        [124, 28, 16, 'rgba(242,228,196,0.82)'],
        [96, 21, 7, 'rgba(176,158,132,0.34)']
      ];
      ringBands.forEach(([rx, ry, lw, col]) => {
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * sc, ry * sc, 0, Math.PI, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * sc;
        ctx.stroke();
      });

      // Banded golden Saturn globe with solar terminator shadow
      const pGrad = ctx.createRadialGradient(-24 * sc, -22 * sc, 10 * sc, 0, 0, 62 * sc);
      pGrad.addColorStop(0, '#f5e4bc');
      pGrad.addColorStop(0.48, '#c9a976');
      pGrad.addColorStop(0.82, '#5a472e');
      pGrad.addColorStop(1, '#090705');
      ctx.beginPath();
      ctx.arc(0, 0, 60 * sc, 0, Math.PI * 2);
      ctx.fillStyle = pGrad;
      ctx.fill();

      // Front rings passing over planet
      ringBands.forEach(([rx, ry, lw, col]) => {
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * sc, ry * sc, 0, 0, Math.PI);
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * sc;
        ctx.stroke();
      });
      ctx.restore();
    } else if (renderType === 'galaxy') {
      for (let arm = 0; arm < 4; arm++) {
        for (let i = 0; i < 240; i++) {
          const t = i / 240;
          const r = t * 170 * sc;
          const a = (arm * Math.PI * 2) / 4 + t * 5.2;
          const x = cx + Math.cos(a) * r * 1.2;
          const y = cy + Math.sin(a) * r * 0.48;
          const cr = Math.round(255 - t * 135);
          const cg = Math.round(218 - t * 42);
          const cb = Math.round(152 + t * 103);
          ctx.fillStyle = `rgba(${cr},${cg},${cb},${Math.max(0.15, 0.9 - t * 0.72)})`;
          ctx.fillRect(x, y, 2.2 * sc, 2.2 * sc);
        }
      }
      const core = ctx.createRadialGradient(cx, cy, 4 * sc, cx, cy, 62 * sc);
      core.addColorStop(0, 'rgba(255,244,218,0.98)');
      core.addColorStop(0.35, 'rgba(255,196,118,0.52)');
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, 62 * sc, 0, Math.PI * 2);
      ctx.fill();
    } else if (renderType === 'nebula') {
      const puffs = [
        [cx - 85 * sc, cy + 8 * sc, 120 * sc, 'rgba(235,72,148,0.42)'],
        [cx + 52 * sc, cy - 22 * sc, 130 * sc, 'rgba(54,186,248,0.38)'],
        [cx + 6 * sc, cy + 28 * sc, 100 * sc, 'rgba(248,176,72,0.35)'],
        [cx - 12 * sc, cy - 34 * sc, 110 * sc, 'rgba(136,84,236,0.32)']
      ];
      puffs.forEach(([px, py, pr, col]) => {
        const g = ctx.createRadialGradient(px, py, 8 * sc, px, py, pr);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (renderType === 'europa') {
      const g = ctx.createRadialGradient(cx - 28 * sc, cy - 26 * sc, 10 * sc, cx, cy, 86 * sc);
      g.addColorStop(0, '#f4f0e8');
      g.addColorStop(0.6, '#b8a996');
      g.addColorStop(0.88, '#3b2e26');
      g.addColorStop(1, '#080605');
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, 82 * sc, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = g;
      ctx.fillRect(cx - 90 * sc, cy - 90 * sc, 180 * sc, 180 * sc);
      ctx.strokeStyle = 'rgba(142,74,48,0.58)';
      ctx.lineWidth = 1.6 * sc;
      for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - 90 * sc, cy - 75 * sc + i * 10 * sc);
        ctx.lineTo(cx + 90 * sc, cy + 62 * sc - i * 8 * sc);
        ctx.stroke();
      }
      ctx.restore();
    } else if (renderType === 'station') {
      // Glowing Earth blue atmospheric curvature along bottom horizon
      const earthGrad = ctx.createRadialGradient(cx, h + 165 * sc, 190 * sc, cx, h + 165 * sc, 255 * sc);
      earthGrad.addColorStop(0, '#0c3b7a');
      earthGrad.addColorStop(0.76, '#3898ff');
      earthGrad.addColorStop(0.86, 'rgba(116,196,255,0.6)');
      earthGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = earthGrad;
      ctx.fillRect(0, 0, w, h);

      // Detailed metallic ISS silhouette with photovoltaic blue solar wings
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(cx - 104 * sc, cy - 20 * sc, 208 * sc, 7 * sc);
      ctx.fillRect(cx - 12 * sc, cy - 42 * sc, 24 * sc, 52 * sc);
      ctx.fillStyle = '#d4a44a';
      ctx.fillRect(cx - 26 * sc, cy - 23 * sc, 12 * sc, 13 * sc);
      [-86, -54, 54, 86].forEach((ox) => {
        ctx.fillStyle = '#1b3b6f';
        ctx.fillRect(cx + (ox - 10) * sc, cy - 72 * sc, 20 * sc, 48 * sc);
        ctx.fillRect(cx + (ox - 10) * sc, cy - 8 * sc, 20 * sc, 48 * sc);
        ctx.strokeStyle = 'rgba(180,214,255,0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + (ox - 10) * sc, cy - 72 * sc, 20 * sc, 48 * sc);
        ctx.strokeRect(cx + (ox - 10) * sc, cy - 8 * sc, 20 * sc, 48 * sc);
      });
    }
  }

  function renderGallery() {
    const grid = document.getElementById('gallery-grid');
    if (!grid) return;
    const list = DATA.gallery.filter((g) => galleryFilter === 'All' || g.category === galleryFilter);

    grid.innerHTML = list.map((item) => {
      const fav = appState.favoritePlates.includes(item.id);
      return `
        <article class="card card-interactive gallery-card" data-open-plate="${item.id}">
          <div class="gallery-canvas-box">
            <canvas width="480" height="300" data-plate-canvas="${item.id}"></canvas>
          </div>
          <div class="gallery-info">
            <div>
              <h4>${item.title}</h4>
              <p>${item.catalog}</p>
            </div>
            <span class="tag">${fav ? '★' : item.category}</span>
          </div>
        </article>
      `;
    }).join('');

    list.forEach((item) => {
      const cv = grid.querySelector(`[data-plate-canvas="${item.id}"]`);
      if (cv) drawGalleryPlate(cv, item.renderType);
    });
  }

  function openGalleryLightbox(plateId) {
    const item = DATA.gallery.find((g) => g.id === plateId);
    if (!item) return;
    const isFav = appState.favoritePlates.includes(item.id);
    const modal = document.getElementById('app-modal');
    const title = document.getElementById('modal-title');
    const body = document.getElementById('modal-body');

    title.textContent = item.title;
    body.innerHTML = `
      <div class="lightbox-canvas-wrap">
        <canvas id="lightbox-canvas" width="960" height="600"></canvas>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="tag">${item.catalog}</span>
        <span class="tag">${item.category}</span>
      </div>
      <p style="color:var(--text-secondary);font-size:13.5px;">${item.desc}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-download-plate">Download PNG</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-fav-plate">${isFav ? 'Favorited ★' : 'Add to Favorites'}</button>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-close-lightbox">Close</button>
      </div>
    `;
    modal.classList.add('open');

    const lbCanvas = document.getElementById('lightbox-canvas');
    drawGalleryPlate(lbCanvas, item.renderType);

    document.getElementById('btn-download-plate').addEventListener('click', () => {
      try {
        const link = document.createElement('a');
        link.download = `${item.id}.png`;
        link.href = lbCanvas.toDataURL('image/png');
        link.click();
        showToast(`Exported ${item.id}.png`);
      } catch (_) {
        showToast('Export unavailable in this environment');
      }
    });

    document.getElementById('btn-fav-plate').addEventListener('click', async () => {
      if (appState.favoritePlates.includes(item.id)) {
        appState.favoritePlates = appState.favoritePlates.filter((x) => x !== item.id);
        showToast('Removed from favorites');
      } else {
        appState.favoritePlates.push(item.id);
        showToast('Saved plate to favorites');
      }
      appState = await DB.saveState(appState);
      renderGallery();
      openGalleryLightbox(item.id);
    });

    document.getElementById('btn-close-lightbox').addEventListener('click', () => modal.classList.remove('open'));
  }

  // ---------- Quiz Section ----------
  function startQuiz(difficulty) {
    quizDifficulty = difficulty || quizDifficulty;
    const pool = DATA.quiz.filter((q) => quizDifficulty === 'All' || q.difficulty === quizDifficulty);
    quizQuestions = pool.slice();
    quizIndex = 0;
    quizScore = 0;
    quizAnswered = false;
    renderQuiz();
  }

  function renderQuiz() {
    const box = document.getElementById('quiz-stage');
    if (!box) return;

    if (!quizQuestions.length) {
      startQuiz('All');
      return;
    }

    if (quizIndex >= quizQuestions.length) {
      const pct = Math.round((quizScore / quizQuestions.length) * 100);
      const rank = pct >= 90 ? 'Astrophysicist' : pct >= 70 ? 'Flight Commander' : pct >= 50 ? 'Orbital Specialist' : 'Space Cadet';
      box.innerHTML = `
        <div class="card" style="text-align:center;padding:28px 20px;">
          <div class="section-kicker">Mission Debrief</div>
          <h3 style="font-size:2rem;font-weight:700;margin:8px 0;">${quizScore} / ${quizQuestions.length} (${pct}%)</h3>
          <p style="color:var(--text-secondary);margin-bottom:18px;">Assigned Rank: <strong style="color:var(--silver-bright);">${rank}</strong> · Saved to offline log.</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="btn-retake-quiz">Retake Assessment</button>
            <button type="button" class="btn btn-secondary" id="btn-quiz-solar">Return to 3D Space</button>
          </div>
        </div>
      `;
      document.getElementById('btn-retake-quiz').addEventListener('click', () => startQuiz(quizDifficulty));
      document.getElementById('btn-quiz-solar').addEventListener('click', () => switchView('solar'));
      return;
    }

    const q = quizQuestions[quizIndex];
    const progressPct = Math.round((quizIndex / quizQuestions.length) * 100);

    box.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span class="tag">Question ${quizIndex + 1} / ${quizQuestions.length}</span>
          <span class="dest-card-meta">${q.difficulty} · Score ${quizScore}</span>
        </div>
        <div class="quiz-progress-bar"><div class="quiz-progress-fill" style="width:${progressPct}%"></div></div>
        <div class="quiz-question">${q.question}</div>
        <div class="quiz-options" id="quiz-options-list">
          ${q.options.map((opt, idx) => `
            <button type="button" class="quiz-option" data-quiz-opt="${idx}">
              <span>${opt}</span>
              <span class="dest-card-meta">${String.fromCharCode(65 + idx)}</span>
            </button>
          `).join('')}
        </div>
        <div id="quiz-feedback-slot"></div>
      </div>
    `;

    box.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (quizAnswered) return;
        quizAnswered = true;
        const chosen = Number(btn.getAttribute('data-quiz-opt'));
        const correct = chosen === q.answer;
        if (correct) quizScore += 1;

        box.querySelectorAll('[data-quiz-opt]').forEach((b) => {
          const i = Number(b.getAttribute('data-quiz-opt'));
          b.disabled = true;
          if (i === q.answer) b.classList.add('correct');
          else if (i === chosen && !correct) b.classList.add('wrong');
        });

        const slot = document.getElementById('quiz-feedback-slot');
        slot.innerHTML = `
          <div class="quiz-feedback">
            <strong style="color:var(--silver-bright);">${correct ? 'Correct.' : 'Incorrect.'}</strong> ${q.explanation}
          </div>
          <button type="button" class="btn btn-primary" id="btn-next-question">
            ${quizIndex + 1 === quizQuestions.length ? 'Finish Assessment' : 'Next Question'}
          </button>
        `;

        document.getElementById('btn-next-question').addEventListener('click', async () => {
          quizIndex += 1;
          quizAnswered = false;
          if (quizIndex >= quizQuestions.length) {
            appState.quizHistory.unshift({
              score: quizScore,
              total: quizQuestions.length,
              difficulty: quizDifficulty,
              date: new Date().toISOString().slice(0, 10)
            });
            appState.quizHistory = appState.quizHistory.slice(0, 12);
            appState = await DB.saveState(appState);
            renderHome();
          }
          renderQuiz();
        });
      });
    });
  }

  // ---------- Profile & Settings Section ----------
  function renderProfile() {
    const input = document.getElementById('input-callsign');
    if (input) input.value = appState.profile.callsign;

    const autoBtn = document.getElementById('btn-toggle-autorotate-pref');
    if (autoBtn) {
      autoBtn.textContent = appState.profile.autoRotate ? 'Enabled' : 'Paused';
      autoBtn.className = `btn btn-sm ${appState.profile.autoRotate ? 'btn-primary' : 'btn-ghost'}`;
    }

    const storageStatus = document.getElementById('storage-engine-status');
    if (storageStatus) storageStatus.textContent = DB.getEngineStatus();

    updateQualityUI();

    const bmWrap = document.getElementById('profile-bookmarks-list');
    if (bmWrap) {
      if (!appState.bookmarks.length) {
        bmWrap.innerHTML = `<p style="font-size:13px;color:var(--text-muted);margin-top:8px;">No bookmarked destinations yet. Bookmark any world in Solar System.</p>`;
      } else {
        bmWrap.innerHTML = appState.bookmarks.map((id) => {
          const d = DATA.destinations.find((item) => item.id === id);
          if (!d) return '';
          return `
            <div class="bookmark-item">
              <div>
                <div style="font-size:14px;font-weight:600;">${d.name}</div>
                <div class="dest-card-meta">${d.type}</div>
              </div>
              <div style="display:flex;gap:6px;">${d.page ? `<button type="button" class="btn btn-sm btn-primary" data-open-world="${d.id}">Guide</button>` : ""}<button type="button" class="btn btn-sm btn-secondary" data-jump-dest="${d.id}">3D</button></div>
            </div>
          `;
        }).join('');
      }
    }

    const histWrap = document.getElementById('profile-quiz-history');
    if (histWrap) {
      if (!appState.quizHistory.length) {
        histWrap.innerHTML = `<p style="font-size:13px;color:var(--text-muted);margin-top:8px;">No quiz attempts recorded yet.</p>`;
      } else {
        histWrap.innerHTML = appState.quizHistory.slice(0, 5).map((h) => `
          <div class="bookmark-item">
            <div>
              <div style="font-size:13.5px;font-weight:600;">${h.score} / ${h.total} (${Math.round((h.score / h.total) * 100)}%)</div>
              <div class="dest-card-meta">${h.difficulty} · ${h.date}</div>
            </div>
            <span class="tag">RECORDED</span>
          </div>
        `).join('');
      }
    }
  }

  function openResetConfirmModal() {
    const modal = document.getElementById('app-modal');
    const title = document.getElementById('modal-title');
    const body = document.getElementById('modal-body');
    title.textContent = 'Reset Offline Data';
    body.innerHTML = `
      <p style="color:var(--text-secondary);font-size:14px;">This clears your explored progress, bookmarks, saved missions, and quiz history from IndexedDB.</p>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-reset">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-confirm-reset">Confirm Reset</button>
      </div>
    `;
    modal.classList.add('open');

    document.getElementById('btn-cancel-reset').addEventListener('click', () => modal.classList.remove('open'));
    document.getElementById('btn-confirm-reset').addEventListener('click', async () => {
      appState = await DB.clearAll();
      modal.classList.remove('open');
      renderHome();
      renderSolarSystem();
      renderMissions();
      renderGallery();
      renderProfile();
      showToast('Offline database reset');
    });
  }

  // ---------- Connectivity & Service Worker ----------
  function updateConnectionStatus() {
    const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    document.querySelectorAll('[data-conn-pill]').forEach((pill) => {
      pill.classList.toggle('offline', !online);
      const label = pill.querySelector('[data-conn-label]');
      if (label) label.textContent = online ? 'ONLINE · SYNC READY' : 'OFFLINE · INDEXEDDB';
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // ---------- Global Event Delegation & Wiring ----------
  function bindEvents() {
    const enterBtn = document.getElementById('btn-enter-universe');
    if (enterBtn) enterBtn.addEventListener('click', dismissIntro);

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-nav')));
    });

    const launchSolar = document.getElementById('btn-launch-solar');
    const launchQuiz = document.getElementById('btn-launch-quiz');
    if (launchSolar) launchSolar.addEventListener('click', () => switchView('solar'));
    if (launchQuiz) launchQuiz.addEventListener('click', () => switchView('quiz'));

    document.addEventListener('click', async (e) => {
      const openWorldBtn = e.target.closest('[data-open-world]');
      if (openWorldBtn) {
        openWorldPage(openWorldBtn.getAttribute('data-open-world'));
        return;
      }

      const jumpBtn = e.target.closest('[data-jump-dest]');
      if (jumpBtn) {
        jumpToDestination(jumpBtn.getAttribute('data-jump-dest'));
        return;
      }

      const selectDest = e.target.closest('[data-select-dest]');
      if (selectDest) {
        selectedDestId = selectDest.getAttribute('data-select-dest');
        sceneMode = 'inspect';
        updateModeButtons();
        const found = DATA.destinations.find((d) => d.id === selectedDestId);
        if (found) {
          Scene3D.setMode('inspect');
          Scene3D.loadDestination(found, true);
          renderSolarSystem();
        }
        return;
      }

      const openMission = e.target.closest('[data-open-mission]');
      if (openMission) {
        openMissionModal(openMission.getAttribute('data-open-mission'));
        return;
      }

      const saveMission = e.target.closest('[data-save-mission]');
      if (saveMission) {
        const mId = saveMission.getAttribute('data-save-mission');
        if (appState.savedMissions.includes(mId)) {
          appState.savedMissions = appState.savedMissions.filter((x) => x !== mId);
          showToast('Removed mission from log');
        } else {
          appState.savedMissions.push(mId);
          showToast('Saved mission to offline log');
        }
        appState = await DB.saveState(appState);
        renderMissions();
        renderHome();
        return;
      }

      const openPlate = e.target.closest('[data-open-plate]');
      if (openPlate) {
        openGalleryLightbox(openPlate.getAttribute('data-open-plate'));
      }
    });

    // 3D Mode Switch & Controls
    document.querySelectorAll('[data-scene-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sceneMode = btn.getAttribute('data-scene-mode');
        updateModeButtons();
        Scene3D.setMode(sceneMode);
        renderSolarSystem();
      });
    });

    // Graphics Quality Selectors (3D HUD + Profile)
    async function handleQualityChange(val) {
      appState.profile.graphicsQuality = val;
      Scene3D.setQuality(val);
      appState = await DB.saveState(appState);
      updateQualityUI();
      showToast(`3D Graphics set to ${val.toUpperCase()}`);
    }

    const hudQ = document.getElementById('hud-quality-select');
    if (hudQ) hudQ.addEventListener('change', (e) => handleQualityChange(e.target.value));
    const profQ = document.getElementById('profile-quality-select');
    if (profQ) profQ.addEventListener('change', (e) => handleQualityChange(e.target.value));

    document.getElementById('btn-zoom-in').addEventListener('click', () => Scene3D.zoomIn());
    document.getElementById('btn-zoom-out').addEventListener('click', () => Scene3D.zoomOut());
    document.getElementById('btn-reset-view').addEventListener('click', () => Scene3D.resetView());

    const autoRotBtn = document.getElementById('btn-autorotate');
    autoRotBtn.addEventListener('click', async () => {
      appState.profile.autoRotate = !appState.profile.autoRotate;
      Scene3D.setAutoRotate(appState.profile.autoRotate);
      autoRotBtn.classList.toggle('active', appState.profile.autoRotate);
      appState = await DB.saveState(appState);
      showToast(appState.profile.autoRotate ? '3D Auto-Rotation On' : '3D Auto-Rotation Paused');
    });

    // Destination Filters & Search
    document.querySelectorAll('[data-dest-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        destFilter = btn.getAttribute('data-dest-filter');
        document.querySelectorAll('[data-dest-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderSolarSystem();
      });
    });

    document.getElementById('dest-search-input').addEventListener('input', (e) => {
      destSearch = e.target.value;
      renderSolarSystem();
    });

    // Mission Filters
    document.querySelectorAll('[data-mission-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        missionFilter = btn.getAttribute('data-mission-filter');
        document.querySelectorAll('[data-mission-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderMissions();
      });
    });

    // Gallery Filters
    document.querySelectorAll('[data-gallery-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        galleryFilter = btn.getAttribute('data-gallery-filter');
        document.querySelectorAll('[data-gallery-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderGallery();
      });
    });

    // Quiz Difficulty Pills
    document.querySelectorAll('[data-quiz-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const diff = btn.getAttribute('data-quiz-diff');
        document.querySelectorAll('[data-quiz-diff]').forEach((b) => b.classList.toggle('active', b === btn));
        startQuiz(diff);
      });
    });

    // Profile Controls
    document.getElementById('btn-save-callsign').addEventListener('click', async () => {
      const val = document.getElementById('input-callsign').value.trim();
      if (!val) {
        showToast('Enter a valid callsign');
        return;
      }
      appState.profile.callsign = val.slice(0, 24);
      appState = await DB.saveState(appState);
      renderHome();
      showToast(`Callsign updated to ${appState.profile.callsign}`);
    });

    document.getElementById('btn-replay-intro').addEventListener('click', () => {
      startBlackHoleIntro();
    });

    document.getElementById('btn-toggle-autorotate-pref').addEventListener('click', async () => {
      appState.profile.autoRotate = !appState.profile.autoRotate;
      Scene3D.setAutoRotate(appState.profile.autoRotate);
      autoRotBtn.classList.toggle('active', appState.profile.autoRotate);
      appState = await DB.saveState(appState);
      renderProfile();
      showToast(appState.profile.autoRotate ? 'Auto-Rotation Enabled' : 'Auto-Rotation Paused');
    });

    document.getElementById('btn-export-data').addEventListener('click', () => {
      try {
        const blob = new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'space-explorer-backup.json';
        a.click();
        URL.revokeObjectURL(url);
        showToast('Exported offline backup JSON');
      } catch (_) {
        showToast('Backup export unavailable');
      }
    });

    document.getElementById('btn-reset-data').addEventListener('click', openResetConfirmModal);

    // Modal backdrop close
    const modal = document.getElementById('app-modal');
    document.getElementById('modal-close-x').addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });

    window.addEventListener('online', updateConnectionStatus);
    window.addEventListener('offline', updateConnectionStatus);
  }

  // ---------- Bootstrap ----------
  async function boot() {
    appState = await DB.init();
    bindEvents();
    updateConnectionStatus();
    registerServiceWorker();

    const initialDest = DATA.destinations.find((d) => d.id === selectedDestId) || DATA.destinations[0];
    const autoRotBtn = document.getElementById('btn-autorotate');
    if (autoRotBtn) autoRotBtn.classList.toggle('active', appState.profile.autoRotate);

    Scene3D.init(document.getElementById('space-canvas-wrap'), initialDest, {
      autoRotate: appState.profile.autoRotate,
      graphicsQuality: appState.profile.graphicsQuality,
      onQualityChange: updateQualityUI
    });

    renderHome();
    renderSolarSystem();
    renderMissions();
    renderGallery();
    startQuiz('All');
    renderProfile();
    updateQualityUI();

    startBlackHoleIntro();
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
