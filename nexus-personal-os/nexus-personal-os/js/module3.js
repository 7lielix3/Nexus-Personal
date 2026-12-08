/**
 * Nexus Personal OS — Módulo 3: Mini Asistente de Dibujo y Referencias
 * - Visor de referencias HTML5 Canvas (carga local, escala de grises, alto contraste, cuadrículas, espejo H/V, zoom/paneo)
 * - Extractor de paletas (Cuentagotas HEX/RGB + guardado persistente + copia al portapapeles)
 * - Temporizador de gestos (30s, 1m, 2m, 5m) con alerta sonora Web Audio API
 * - Generador aleatorio de retos (pose/acción + ángulo/escorzo + iluminación)
 */
(function (global) {
  'use strict';

  const Nexus = (global.Nexus = global.Nexus || {});
  Nexus.Modules = Nexus.Modules || {};

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  // =========================================================================
  // Challenge Generator Data
  // =========================================================================

  const POSES = [
    'Salto dinámico impulsándose con una pierna',
    'Figura sentada descansando los codos sobre las rodillas',
    'Giro de torso mirando por encima del hombro',
    'Postura de combate / guardia baja con peso adelantado',
    'Estiramiento de brazos hacia arriba en contrapposto',
    'Corriendo en plena zancada (escorzo frontal)',
    'Apoyado contra una pared con una pierna cruzada',
    'Agachado recogiendo un objeto del suelo',
    'Busto expresivo con mano cerca del rostro',
    'Equilibrio sobre un pie con brazos abiertos'
  ];

  const ANGLES = [
    'Contrapicado extremo (cámara desde abajo)',
    'Picado pronunciado (vista desde arriba)',
    'Tres cuartos frontal con escorzo en el brazo',
    'Perfil puro con silueta marcada',
    'Vista dorsal en tres cuartos',
    'Nivel de ojos · Plano medio',
    'Gran angular cercano (perspectiva dramática)'
  ];

  const LIGHTINGS = [
    'Luz cenital dura (sombras marcadas hacia abajo)',
    'Contraluz intenso con luz de borde (Rim Light)',
    'Iluminación Rembrandt (triángulo de luz en la mejilla)',
    'Luz lateral dividida a 90° (Split Lighting)',
    'Luz suave difusa de día nublado',
    'Luz dramática desde abajo (estilo terror/misterio)',
    'Doble fuente: luz cálida principal + relleno frío'
  ];

  // Runtime state
  const runtime = {
    container: null,
    image: null,
    imageName: '',
    grayscale: false,
    highContrast: false,
    gridMode: 'none', // 'none' | 'thirds' | '4x4' | '8x8'
    centerGuides: false,
    flipH: false,
    flipV: false,
    zoom: 1,
    panX: 0,
    panY: 0,
    eyedropper: false,
    isPanning: false,
    lastPointerX: 0,
    lastPointerY: 0,
    pickedColor: { hex: '#38BDF8', rgb: 'rgb(56, 189, 248)' },
    // Gesture timer
    gestureDurationSec: 60,
    gestureRemainingSec: 60,
    gestureRunning: false,
    gestureInterval: null,
    posesCompletedToday: 0,
    // Challenge
    challenge: {
      pose: POSES[0],
      angle: ANGLES[0],
      lighting: LIGHTINGS[0]
    },
    resizeObserver: null
  };

  function getM3() {
    return Nexus.Storage.getState().m3;
  }

  // =========================================================================
  // Canvas Rendering Engine
  // =========================================================================

  function fitImageToCanvas(canvas) {
    if (!runtime.image || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cw = rect.width || canvas.width;
    const ch = rect.height || canvas.height;
    const scaleX = (cw * 0.9) / runtime.image.width;
    const scaleY = (ch * 0.9) / runtime.image.height;
    runtime.zoom = Math.min(scaleX, scaleY, 2);
    runtime.panX = 0;
    runtime.panY = 0;
  }

  function drawReferenceCanvas() {
    const canvas = document.getElementById('m3-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    if (runtime.image) {
      ctx.save();
      ctx.translate(width / 2 + runtime.panX, height / 2 + runtime.panY);
      ctx.scale(
        runtime.zoom * (runtime.flipH ? -1 : 1),
        runtime.zoom * (runtime.flipV ? -1 : 1)
      );

      const filters = [];
      if (runtime.grayscale) filters.push('grayscale(100%)');
      if (runtime.highContrast) filters.push('contrast(165%) brightness(105%)');
      ctx.filter = filters.length > 0 ? filters.join(' ') : 'none';

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        runtime.image,
        -runtime.image.width / 2,
        -runtime.image.height / 2
      );
      ctx.restore();
    }

    // Proportion Grid & Center Guides (drawn over viewport)
    if (runtime.gridMode !== 'none') {
      const divisions = runtime.gridMode === 'thirds' ? 3 : runtime.gridMode === '4x4' ? 4 : 8;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < divisions; i += 1) {
        const x = (width / divisions) * i;
        const y = (height / divisions) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (runtime.centerGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Update Zoom HUD
    const zoomHud = document.getElementById('m3-zoom-hud');
    if (zoomHud) {
      zoomHud.textContent = `${Math.round(runtime.zoom * 100)}%`;
    }
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      Nexus.UI.toast('Selecciona un archivo de imagen válido (PNG, JPG, WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        runtime.image = img;
        runtime.imageName = file.name;
        const overlay = document.getElementById('m3-drop-overlay');
        if (overlay) overlay.classList.add('hidden');
        const canvas = document.getElementById('m3-canvas');
        fitImageToCanvas(canvas);
        drawReferenceCanvas();
        const fileHud = document.getElementById('m3-file-hud');
        if (fileHud) {
          fileHud.textContent = `${file.name} (${img.width}×${img.height})`;
          fileHud.classList.remove('hidden');
        }
        Nexus.UI.toast('Imagen de referencia cargada localmente.', 'success');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function pickColorAtCanvasEvent(clientX, clientY) {
    const canvas = document.getElementById('m3-canvas');
    if (!canvas || !runtime.image) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const x = Math.floor((clientX - rect.left) * dpr);
    const y = Math.floor((clientY - rect.top) * dpr);

    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pixel = ctx.getImageData(x, y, 1, 1).data;
    if (pixel[3] === 0) {
      Nexus.UI.toast('Haz clic sobre la imagen para capturar un color.', 'info');
      return;
    }

    const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
    const rgb = `rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`;
    runtime.pickedColor = { hex, rgb };
    updatePickedColorUI();
  }

  function updatePickedColorUI() {
    const swatch = document.getElementById('m3-picked-swatch');
    const hexEl = document.getElementById('m3-picked-hex');
    const rgbEl = document.getElementById('m3-picked-rgb');
    if (swatch) swatch.style.background = runtime.pickedColor.hex;
    if (hexEl) hexEl.textContent = runtime.pickedColor.hex;
    if (rgbEl) rgbEl.textContent = runtime.pickedColor.rgb;
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => Nexus.UI.toast(`Copiado: ${text}`, 'success'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      Nexus.UI.toast(`Copiado: ${text}`, 'success');
    } catch (_) {
      Nexus.UI.toast('No se pudo copiar al portapapeles.', 'error');
    }
    ta.remove();
  }

  // =========================================================================
  // Gesture Timer & Challenge Generator
  // =========================================================================

  function syncGestureUI() {
    const disp = document.getElementById('m3-gesture-display');
    const fill = document.getElementById('m3-gesture-fill');
    const btn = document.getElementById('m3-gesture-toggle');
    const countEl = document.getElementById('m3-poses-count');

    if (disp) disp.textContent = formatMMSS(runtime.gestureRemainingSec);
    if (fill) {
      const pct = runtime.gestureDurationSec > 0
        ? (runtime.gestureRemainingSec / runtime.gestureDurationSec) * 100
        : 0;
      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }
    if (btn) btn.textContent = runtime.gestureRunning ? 'Pausar' : 'Iniciar';
    if (countEl) countEl.textContent = String(runtime.posesCompletedToday);
  }

  function stopGestureTimer() {
    if (runtime.gestureInterval) {
      clearInterval(runtime.gestureInterval);
      runtime.gestureInterval = null;
    }
    runtime.gestureRunning = false;
  }

  function toggleGestureTimer() {
    if (runtime.gestureRunning) {
      stopGestureTimer();
      syncGestureUI();
      return;
    }
    runtime.gestureRunning = true;
    runtime.gestureInterval = setInterval(() => {
      runtime.gestureRemainingSec -= 1;
      if (runtime.gestureRemainingSec <= 0) {
        runtime.posesCompletedToday += 1;
        Nexus.Audio.playPomodoroChime();
        Nexus.UI.toast('¡Tiempo de pose completado! Siguiente gesto.', 'success');
        runtime.gestureRemainingSec = runtime.gestureDurationSec;
      }
      syncGestureUI();
    }, 1000);
    syncGestureUI();
  }

  function setGesturePreset(sec) {
    stopGestureTimer();
    runtime.gestureDurationSec = sec;
    runtime.gestureRemainingSec = sec;
    document.querySelectorAll('.m3-gesture-preset').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.sec) === sec);
    });
    syncGestureUI();
  }

  function generateNewChallenge() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    runtime.challenge = {
      pose: pick(POSES),
      angle: pick(ANGLES),
      lighting: pick(LIGHTINGS)
    };
    const poseEl = document.getElementById('m3-ch-pose');
    const angleEl = document.getElementById('m3-ch-angle');
    const lightEl = document.getElementById('m3-ch-light');
    if (poseEl) poseEl.textContent = runtime.challenge.pose;
    if (angleEl) angleEl.textContent = runtime.challenge.angle;
    if (lightEl) lightEl.textContent = runtime.challenge.lighting;
  }

  // =========================================================================
  // Palette Rendering
  // =========================================================================

  function renderPaletteGridHtml() {
    const palettes = getM3().savedPalettes;
    if (palettes.length === 0) {
      return '<div class="empty-state" style="padding:14px">Usa el cuentagotas sobre la imagen y guarda tus colores favoritos aquí.</div>';
    }
    return `
      <div class="m3-palette-grid">
        ${palettes.map((c) => `
          <div class="m3-swatch-item" data-swatch-id="${c.id}" data-hex="${escapeHtml(c.hex)}" title="Clic para copiar ${escapeHtml(c.hex)}">
            <div class="m3-swatch-color" style="background:${escapeHtml(c.hex)}"></div>
            <div class="m3-swatch-hex">${escapeHtml(c.hex)}</div>
            <button class="m3-swatch-del" data-action="delete-swatch" type="button" title="Eliminar color">×</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  function updatePaletteUI() {
    const slot = document.getElementById('m3-palette-slot');
    if (slot) slot.innerHTML = renderPaletteGridHtml();
  }

  // =========================================================================
  // Main Render & Event Wiring
  // =========================================================================

  function render(container) {
    runtime.container = container;

    container.innerHTML = `
      <div class="m3-layout">
        <!-- Left: Reference Viewer (HTML5 Canvas) -->
        <div class="card m3-studio-card">
          <div class="card-header" style="margin-bottom:0">
            <div>
              <h2 class="card-title">Visor de Referencias (HTML5 Canvas)</h2>
              <p class="card-subtitle">100% local · Arrastra una imagen o selecciónala desde tu equipo</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn btn-sm btn-primary" id="m3-btn-upload" type="button">Cargar imagen</button>
              <input type="file" id="m3-file-input" accept="image/*" hidden>
            </div>
          </div>

          <div class="m3-toolbar">
            <div class="m3-tool-group">
              <button class="btn btn-xs btn-ghost m3-btn-toggle ${runtime.grayscale ? 'active' : ''}" id="m3-toggle-gray" type="button">Escala de Grises</button>
              <button class="btn btn-xs btn-ghost m3-btn-toggle ${runtime.highContrast ? 'active' : ''}" id="m3-toggle-contrast" type="button">Alto Contraste</button>
              <button class="btn btn-xs btn-ghost m3-btn-toggle ${runtime.flipH ? 'active' : ''}" id="m3-toggle-fliph" type="button">Espejo H</button>
              <button class="btn btn-xs btn-ghost m3-btn-toggle ${runtime.flipV ? 'active' : ''}" id="m3-toggle-flipv" type="button">Espejo V</button>
              <button class="btn btn-xs btn-ghost m3-btn-toggle ${runtime.centerGuides ? 'active' : ''}" id="m3-toggle-guides" type="button">Ejes Centro</button>
            </div>

            <div class="m3-tool-group">
              <select class="select select-sm" id="m3-grid-select" style="width:auto" aria-label="Cuadrícula de proporción">
                <option value="none" ${runtime.gridMode === 'none' ? 'selected' : ''}>Cuadrícula: No</option>
                <option value="thirds" ${runtime.gridMode === 'thirds' ? 'selected' : ''}>Tercios (3×3)</option>
                <option value="4x4" ${runtime.gridMode === '4x4' ? 'selected' : ''}>Cuadrícula 4×4</option>
                <option value="8x8" ${runtime.gridMode === '8x8' ? 'selected' : ''}>Cuadrícula 8×8</option>
              </select>

              <button class="btn btn-xs btn-ghost m3-btn-toggle ${runtime.eyedropper ? 'active' : ''}" id="m3-toggle-eyedropper" type="button" title="Capturar color al hacer clic">Cuentagotas</button>
              <button class="btn btn-xs btn-ghost" id="m3-zoom-out" type="button" title="Alejar">−</button>
              <button class="btn btn-xs btn-ghost" id="m3-zoom-in" type="button" title="Acercar">+</button>
              <button class="btn btn-xs btn-ghost" id="m3-zoom-reset" type="button" title="Centrar imagen">Centrar</button>
            </div>
          </div>

          <div class="m3-canvas-stage" id="m3-canvas-stage">
            <canvas class="m3-canvas ${runtime.eyedropper ? 'eyedropper-active' : ''}" id="m3-canvas"></canvas>

            <div class="m3-drop-overlay ${runtime.image ? 'hidden' : ''}" id="m3-drop-overlay">
              <div style="font-size:15px;font-weight:650;color:var(--text-primary)">Suelta aquí tu imagen de referencia</div>
              <div style="font-size:12.5px;max-width:340px">
                Estudia valores en escala de grises, proporciones con cuadrícula, espejeo y extrae paletas de color sin subir nada a internet.
              </div>
              <button class="btn btn-sm btn-secondary" id="m3-overlay-upload" type="button">Elegir archivo local</button>
            </div>

            <div class="m3-canvas-hud">
              <span class="m3-hud-pill" id="m3-zoom-hud">100%</span>
              <span class="m3-hud-pill ${runtime.imageName ? '' : 'hidden'}" id="m3-file-hud">${escapeHtml(runtime.imageName)}</span>
            </div>
          </div>
        </div>

        <!-- Right: Palette Extractor + Gesture Timer + Challenge Generator -->
        <div class="m3-side-stack">
          <!-- Eyedropper & Saved Palette -->
          <div class="card">
            <div class="card-header" style="margin-bottom:10px">
              <div>
                <h2 class="card-title">Extractor de Paleta</h2>
                <p class="card-subtitle">Activa "Cuentagotas" y haz clic en el lienzo</p>
              </div>
            </div>

            <div class="m3-picked-row">
              <div class="m3-swatch-large" id="m3-picked-swatch" style="background:${escapeHtml(runtime.pickedColor.hex)}"></div>
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
                  <strong class="tabular-nums" id="m3-picked-hex" style="font-family:var(--font-mono);font-size:14px">${escapeHtml(runtime.pickedColor.hex)}</strong>
                  <button class="btn btn-xs btn-ghost" id="m3-copy-hex" type="button">Copiar HEX</button>
                </div>
                <div style="display:flex;align-items:center;gap:6px">
                  <span id="m3-picked-rgb" style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-secondary)">${escapeHtml(runtime.pickedColor.rgb)}</span>
                  <button class="btn btn-xs btn-ghost" id="m3-copy-rgb" type="button">RGB</button>
                </div>
              </div>
              <button class="btn btn-xs btn-primary" id="m3-save-swatch" type="button">Guardar</button>
            </div>

            <div id="m3-palette-slot">${renderPaletteGridHtml()}</div>
          </div>

          <!-- Gesture Drawing Timer -->
          <div class="card">
            <div class="card-header" style="margin-bottom:10px">
              <div>
                <h2 class="card-title">Temporizador de Gestos</h2>
                <p class="card-subtitle">Sesiones rápidas de pose</p>
              </div>
              <span class="badge badge-cyan tabular-nums">Poses: <strong id="m3-poses-count">${runtime.posesCompletedToday}</strong></span>
            </div>

            <div class="m3-gesture-presets">
              <button class="pomo-mode-btn m3-gesture-preset ${runtime.gestureDurationSec === 30 ? 'active' : ''}" data-sec="30" type="button">30s</button>
              <button class="pomo-mode-btn m3-gesture-preset ${runtime.gestureDurationSec === 60 ? 'active' : ''}" data-sec="60" type="button">1m</button>
              <button class="pomo-mode-btn m3-gesture-preset ${runtime.gestureDurationSec === 120 ? 'active' : ''}" data-sec="120" type="button">2m</button>
              <button class="pomo-mode-btn m3-gesture-preset ${runtime.gestureDurationSec === 300 ? 'active' : ''}" data-sec="300" type="button">5m</button>
            </div>

            <div class="m3-gesture-display tabular-nums" id="m3-gesture-display">${formatMMSS(runtime.gestureRemainingSec)}</div>
            <div class="m3-gesture-progress">
              <div class="m3-gesture-fill" id="m3-gesture-fill" style="width:100%"></div>
            </div>

            <div style="display:flex;justify-content:center;gap:8px">
              <button class="btn btn-sm btn-primary" id="m3-gesture-toggle" type="button">${runtime.gestureRunning ? 'Pausar' : 'Iniciar'}</button>
              <button class="btn btn-sm btn-secondary" id="m3-gesture-reset" type="button">Reiniciar</button>
            </div>
          </div>

          <!-- Practice Challenge Generator -->
          <div class="card">
            <div class="card-header" style="margin-bottom:10px">
              <div>
                <h2 class="card-title">Generador de Retos</h2>
                <p class="card-subtitle">Entrena cuando no sepas qué dibujar</p>
              </div>
            </div>

            <div class="m3-challenge-box">
              <div class="m3-challenge-row">
                <span class="m3-challenge-k">Pose / Acción</span>
                <span class="m3-challenge-v" id="m3-ch-pose">${escapeHtml(runtime.challenge.pose)}</span>
              </div>
              <div class="m3-challenge-row">
                <span class="m3-challenge-k">Ángulo / Escorzo</span>
                <span class="m3-challenge-v" id="m3-ch-angle">${escapeHtml(runtime.challenge.angle)}</span>
              </div>
              <div class="m3-challenge-row">
                <span class="m3-challenge-k">Iluminación</span>
                <span class="m3-challenge-v" id="m3-ch-light">${escapeHtml(runtime.challenge.lighting)}</span>
              </div>
            </div>

            <button class="btn btn-sm btn-secondary" id="m3-new-challenge" type="button" style="width:100%">Generar nuevo reto aleatorio</button>
          </div>
        </div>
      </div>
    `;

    bindEvents(container);
    drawReferenceCanvas();
    syncGestureUI();
  }

  function bindEvents(container) {
    const fileInput = container.querySelector('#m3-file-input');
    const stage = container.querySelector('#m3-canvas-stage');
    const canvas = container.querySelector('#m3-canvas');

    const triggerUpload = () => {
      fileInput.value = '';
      fileInput.click();
    };

    container.querySelector('#m3-btn-upload').addEventListener('click', triggerUpload);
    container.querySelector('#m3-overlay-upload').addEventListener('click', triggerUpload);
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) loadImageFile(fileInput.files[0]);
    });

    // Drag and Drop
    stage.addEventListener('dragover', (e) => {
      e.preventDefault();
      stage.classList.add('drag-over');
    });
    stage.addEventListener('dragleave', () => stage.classList.remove('drag-over'));
    stage.addEventListener('drop', (e) => {
      e.preventDefault();
      stage.classList.remove('drag-over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        loadImageFile(e.dataTransfer.files[0]);
      }
    });

    // Study Toggles
    const wireToggle = (id, prop) => {
      const btn = container.querySelector(id);
      btn.addEventListener('click', () => {
        runtime[prop] = !runtime[prop];
        btn.classList.toggle('active', runtime[prop]);
        drawReferenceCanvas();
      });
    };
    wireToggle('#m3-toggle-gray', 'grayscale');
    wireToggle('#m3-toggle-contrast', 'highContrast');
    wireToggle('#m3-toggle-fliph', 'flipH');
    wireToggle('#m3-toggle-flipv', 'flipV');
    wireToggle('#m3-toggle-guides', 'centerGuides');

    container.querySelector('#m3-grid-select').addEventListener('change', (e) => {
      runtime.gridMode = e.target.value;
      drawReferenceCanvas();
    });

    const eyeBtn = container.querySelector('#m3-toggle-eyedropper');
    eyeBtn.addEventListener('click', () => {
      runtime.eyedropper = !runtime.eyedropper;
      eyeBtn.classList.toggle('active', runtime.eyedropper);
      canvas.classList.toggle('eyedropper-active', runtime.eyedropper);
    });

    // Zoom Controls
    container.querySelector('#m3-zoom-in').addEventListener('click', () => {
      runtime.zoom = Math.min(8, runtime.zoom * 1.2);
      drawReferenceCanvas();
    });
    container.querySelector('#m3-zoom-out').addEventListener('click', () => {
      runtime.zoom = Math.max(0.15, runtime.zoom / 1.2);
      drawReferenceCanvas();
    });
    container.querySelector('#m3-zoom-reset').addEventListener('click', () => {
      fitImageToCanvas(canvas);
      drawReferenceCanvas();
    });

    // Wheel Zoom
    canvas.addEventListener('wheel', (e) => {
      if (!runtime.image) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      runtime.zoom = Math.max(0.15, Math.min(8, runtime.zoom * factor));
      drawReferenceCanvas();
    }, { passive: false });

    // Pointer Pan & Eyedropper
    canvas.addEventListener('pointerdown', (e) => {
      if (!runtime.image) return;
      if (runtime.eyedropper) {
        pickColorAtCanvasEvent(e.clientX, e.clientY);
        return;
      }
      runtime.isPanning = true;
      runtime.lastPointerX = e.clientX;
      runtime.lastPointerY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!runtime.isPanning) return;
      runtime.panX += e.clientX - runtime.lastPointerX;
      runtime.panY += e.clientY - runtime.lastPointerY;
      runtime.lastPointerX = e.clientX;
      runtime.lastPointerY = e.clientY;
      drawReferenceCanvas();
    });

    const endPan = () => { runtime.isPanning = false; };
    canvas.addEventListener('pointerup', endPan);
    canvas.addEventListener('pointercancel', endPan);

    // ResizeObserver for crisp HiDPI canvas on window/sidebar resize
    if (runtime.resizeObserver) runtime.resizeObserver.disconnect();
    if ('ResizeObserver' in global) {
      runtime.resizeObserver = new ResizeObserver(() => drawReferenceCanvas());
      runtime.resizeObserver.observe(stage);
    }

    // Palette Actions
    container.querySelector('#m3-copy-hex').addEventListener('click', () => copyToClipboard(runtime.pickedColor.hex));
    container.querySelector('#m3-copy-rgb').addEventListener('click', () => copyToClipboard(runtime.pickedColor.rgb));

    container.querySelector('#m3-save-swatch').addEventListener('click', () => {
      const m3 = getM3();
      const hex = runtime.pickedColor.hex;
      if (m3.savedPalettes.some((c) => c.hex === hex)) {
        Nexus.UI.toast(`El color ${hex} ya está en tu paleta.`, 'info');
        return;
      }
      m3.savedPalettes.unshift({
        id: Nexus.Storage.uid('clr'),
        hex,
        rgb: runtime.pickedColor.rgb
      });
      Nexus.Storage.save();
      updatePaletteUI();
      Nexus.UI.toast(`Color ${hex} guardado en tu paleta.`, 'success');
    });

    container.querySelector('#m3-palette-slot').addEventListener('click', (e) => {
      const del = e.target.closest('[data-action="delete-swatch"]');
      const item = e.target.closest('.m3-swatch-item');
      if (!item) return;
      if (del) {
        e.stopPropagation();
        const m3 = getM3();
        m3.savedPalettes = m3.savedPalettes.filter((c) => c.id !== item.dataset.swatchId);
        Nexus.Storage.save();
        updatePaletteUI();
        return;
      }
      copyToClipboard(item.dataset.hex);
    });

    // Gesture Timer
    container.querySelectorAll('.m3-gesture-preset').forEach((btn) => {
      btn.addEventListener('click', () => setGesturePreset(Number(btn.dataset.sec)));
    });
    container.querySelector('#m3-gesture-toggle').addEventListener('click', toggleGestureTimer);
    container.querySelector('#m3-gesture-reset').addEventListener('click', () => {
      stopGestureTimer();
      runtime.gestureRemainingSec = runtime.gestureDurationSec;
      syncGestureUI();
    });

    // Challenge Generator
    container.querySelector('#m3-new-challenge').addEventListener('click', generateNewChallenge);
  }

  Nexus.Modules.m3 = {
    title: 'Asistente de Dibujo',
    render
  };
})(window);
