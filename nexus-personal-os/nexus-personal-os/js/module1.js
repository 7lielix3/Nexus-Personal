/**
 * Nexus Personal OS — Módulo 1: Tablero "Todo en Uno"
 * 1. Estudio y Enfoque (Pomodoro Web Audio + Tareas por materia)
 * 2. Calculadora de Promedio Semestral (0–10 / 0–100, pesos iguales o %)
 * 3. Registro de Entrenamiento Físico (historial por fecha + duplicar día)
 * 4. Contador Rápido de Proteína y Nutrición (1-clic frecuentes + agua)
 */
(function (global) {
  'use strict';

  const Nexus = (global.Nexus = global.Nexus || {});
  Nexus.Modules = Nexus.Modules || {};

  const RING_RADIUS = 92;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMMSS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function shiftDate(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    return Nexus.Storage.todayKey(dt);
  }

  function formatFriendlyDate(dateStr) {
    const today = Nexus.Storage.todayKey();
    if (dateStr === today) return 'Hoy';
    if (dateStr === shiftDate(today, -1)) return 'Ayer';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  }

  // Runtime state (non-persisted UI selections & active timer)
  const runtime = {
    container: null,
    pomoMode: 'work', // 'work' | 'short' | 'long'
    pomoRunning: false,
    pomoRemainingSec: 25 * 60,
    pomoTotalSec: 25 * 60,
    pomoInterval: null,
    taskFilterSubject: 'all',
    taskFilterStatus: 'all',
    workoutDate: Nexus.Storage.todayKey(),
    nutritionDate: Nexus.Storage.todayKey()
  };

  function getM1() {
    return Nexus.Storage.getState().m1;
  }

  function getModeDurationSec(mode) {
    const p = getM1().pomodoro;
    if (mode === 'short') return Math.max(1, Number(p.shortBreakMin) || 5) * 60;
    if (mode === 'long') return Math.max(1, Number(p.longBreakMin) || 15) * 60;
    return Math.max(1, Number(p.workMin) || 25) * 60;
  }

  function getModeLabel(mode) {
    if (mode === 'short') return 'Descanso';
    if (mode === 'long') return 'Descanso largo';
    return 'Estudio';
  }

  // =========================================================================
  // Pomodoro Engine
  // =========================================================================

  function syncPomodoroUI() {
    const timeStr = formatMMSS(runtime.pomoRemainingSec);
    const ratio = runtime.pomoTotalSec > 0 ? runtime.pomoRemainingSec / runtime.pomoTotalSec : 0;
    const dashOffset = RING_CIRCUMFERENCE * (1 - ratio);

    // Main Pomodoro display
    const displayEl = document.getElementById('pomo-time-display');
    const ringEl = document.getElementById('pomo-progress-ring');
    const stateEl = document.getElementById('pomo-state-label');
    const toggleBtn = document.getElementById('pomo-btn-toggle');

    if (displayEl) displayEl.textContent = timeStr;
    if (ringEl) {
      ringEl.style.strokeDashoffset = String(dashOffset);
      ringEl.classList.toggle('break-mode', runtime.pomoMode !== 'work');
    }
    const ringWrap = document.querySelector('.pomo-ring-wrap');
    if (ringWrap) ringWrap.classList.toggle('is-running', runtime.pomoRunning);
    const orbitMarker = document.getElementById('pomo-orbit-marker');
    if (orbitMarker) {
      const deg = 360 * ratio;
      orbitMarker.style.transform = `rotate(${deg.toFixed(2)}deg)`;
    }
    if (stateEl) {
      stateEl.textContent = runtime.pomoRunning
        ? `${getModeLabel(runtime.pomoMode)} en curso`
        : `${getModeLabel(runtime.pomoMode)} · En pausa`;
    }
    if (toggleBtn) {
      toggleBtn.textContent = runtime.pomoRunning ? 'Pausar' : 'Iniciar';
    }

    // Topbar Orbital Pomodoro Island (always visible)
    const miniWrap = document.getElementById('mini-timer');
    const miniMode = document.getElementById('mini-timer-mode');
    const miniTime = document.getElementById('mini-timer-display');
    const miniToggle = document.getElementById('mini-timer-toggle');
    const miniRing = document.getElementById('mini-timer-ring');

    if (miniWrap && miniMode && miniTime && miniToggle) {
      miniWrap.classList.remove('hidden');
      miniWrap.classList.toggle('is-running', runtime.pomoRunning);
      miniWrap.classList.toggle('break-mode', runtime.pomoMode !== 'work');
      miniMode.textContent = getModeLabel(runtime.pomoMode);
      miniTime.textContent = timeStr;
      if (miniRing) {
        const miniCirc = 65.97;
        miniRing.style.strokeDashoffset = String(miniCirc * (1 - ratio));
      }
      miniToggle.innerHTML = runtime.pomoRunning
        ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>'
        : '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    }

    // Document title feedback when running
    if (runtime.pomoRunning) {
      document.title = `${timeStr} · ${getModeLabel(runtime.pomoMode)} — Nexus OS`;
    } else {
      document.title = 'Nexus Personal OS';
    }
  }

  function stopPomodoroInterval() {
    if (runtime.pomoInterval) {
      clearInterval(runtime.pomoInterval);
      runtime.pomoInterval = null;
    }
    runtime.pomoRunning = false;
  }

  function completePomodoroSession(wasSkipped) {
    stopPomodoroInterval();
    const m1 = getM1();
    const today = Nexus.Storage.todayKey();

    if (!wasSkipped && m1.pomodoro.soundEnabled) {
      Nexus.Audio.playPomodoroChime();
    }

    if (runtime.pomoMode === 'work' && !wasSkipped) {
      m1.pomodoro.sessionsByDate[today] = (m1.pomodoro.sessionsByDate[today] || 0) + 1;
      m1.pomodoro.focusMinutesByDate[today] =
        (m1.pomodoro.focusMinutesByDate[today] || 0) + (Number(m1.pomodoro.workMin) || 25);
      Nexus.Storage.save();
      Nexus.UI.toast('¡Sesión Pomodoro completada! Tómate un descanso.', 'success');
      const count = m1.pomodoro.sessionsByDate[today];
      setPomodoroMode(count % 4 === 0 ? 'long' : 'short');
      updateKPIs();
      const countEl = document.getElementById('pomo-today-count');
      const minsEl = document.getElementById('pomo-today-mins');
      if (countEl) countEl.textContent = String(m1.pomodoro.sessionsByDate[today]);
      if (minsEl) minsEl.textContent = `${m1.pomodoro.focusMinutesByDate[today]} min`;
    } else {
      if (!wasSkipped) {
        Nexus.UI.toast('Descanso terminado. ¡Listo para volver al enfoque!', 'info');
      }
      setPomodoroMode(runtime.pomoMode === 'work' ? 'short' : 'work');
    }
  }

  function togglePomodoro() {
    if (runtime.pomoRunning) {
      stopPomodoroInterval();
      syncPomodoroUI();
      return;
    }
    runtime.pomoRunning = true;
    runtime.pomoInterval = setInterval(() => {
      runtime.pomoRemainingSec -= 1;
      if (runtime.pomoRemainingSec <= 0) {
        runtime.pomoRemainingSec = 0;
        syncPomodoroUI();
        completePomodoroSession(false);
        return;
      }
      syncPomodoroUI();
    }, 1000);
    syncPomodoroUI();
  }

  function resetPomodoro() {
    stopPomodoroInterval();
    runtime.pomoTotalSec = getModeDurationSec(runtime.pomoMode);
    runtime.pomoRemainingSec = runtime.pomoTotalSec;
    syncPomodoroUI();
  }

  function setPomodoroMode(mode) {
    stopPomodoroInterval();
    runtime.pomoMode = mode;
    runtime.pomoTotalSec = getModeDurationSec(mode);
    runtime.pomoRemainingSec = runtime.pomoTotalSec;

    document.querySelectorAll('.pomo-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pomoMode === mode);
    });
    syncPomodoroUI();
  }

  // =========================================================================
  // Grade Calculations
  // =========================================================================

  function evaluateSubject(subject, scaleMax, targetAverage) {
    const partials = subject.partials || [];
    const n = partials.length;
    if (n === 0) {
      return {
        currentAvg: null,
        gradedCount: 0,
        remainingCount: 0,
        weightSum: 0,
        weightWarning: false,
        statusType: 'neutral',
        statusText: 'Agrega parciales para calcular'
      };
    }

    const equalWeight = 100 / n;
    let totalWeight = 0;
    let gradedWeight = 0;
    let gradedWeightedSum = 0;
    let gradedCount = 0;
    let remainingCount = 0;

    partials.forEach((p) => {
      const w = subject.customWeights ? Math.max(0, Number(p.weight) || 0) : equalWeight;
      totalWeight += w;
      const hasScore = p.score !== null && p.score !== '' && !Number.isNaN(Number(p.score));
      if (hasScore) {
        gradedCount += 1;
        gradedWeight += w;
        gradedWeightedSum += Number(p.score) * w;
      } else {
        remainingCount += 1;
      }
    });

    const weightWarning = subject.customWeights && Math.abs(totalWeight - 100) > 0.25;
    const currentAvg = gradedWeight > 0 ? gradedWeightedSum / gradedWeight : null;
    const remWeight = totalWeight - gradedWeight;

    let statusType = 'neutral';
    let statusText = 'Ingresa al menos una calificación';

    if (totalWeight <= 0) {
      statusType = 'warning';
      statusText = 'Asigna porcentajes mayores a 0%';
    } else if (remainingCount === 0) {
      const finalScore = gradedWeightedSum / totalWeight;
      if (finalScore >= targetAverage) {
        statusType = 'success';
        statusText = `Materia cerrada: ${finalScore.toFixed(2)} (Meta cumplida)`;
      } else {
        statusType = 'warning';
        statusText = `Materia cerrada: ${finalScore.toFixed(2)} (Meta: ${targetAverage})`;
      }
    } else if (remWeight <= 0) {
      statusType = 'warning';
      statusText = 'Los parciales pendientes tienen 0% de peso';
    } else {
      const needed = (targetAverage * totalWeight - gradedWeightedSum) / remWeight;
      const maxPossible = (gradedWeightedSum + scaleMax * remWeight) / totalWeight;
      const targetNoun = remainingCount === 1
        ? 'el último parcial'
        : `los ${remainingCount} parciales restantes`;

      if (needed <= 0) {
        statusType = 'success';
        statusText = `Meta asegurada (ya superas ${targetAverage} incluso con 0)`;
      } else if (needed > scaleMax) {
        statusType = 'danger';
        statusText = `Meta inalcanzable: requerirías ${needed.toFixed(2)} (máx posible: ${maxPossible.toFixed(2)})`;
      } else {
        statusType = 'cyan';
        statusText = `Necesitas ${needed.toFixed(2)} en ${targetNoun} para llegar a ${targetAverage}`;
      }
    }

    return {
      currentAvg,
      gradedCount,
      remainingCount,
      weightSum: totalWeight,
      weightWarning,
      statusType,
      statusText
    };
  }

  function computeOverallAverage() {
    const g = getM1().grades;
    let sum = 0;
    let count = 0;
    g.subjects.forEach((sub) => {
      const ev = evaluateSubject(sub, g.scaleMax, g.targetAverage);
      if (ev.currentAvg !== null) {
        sum += ev.currentAvg;
        count += 1;
      }
    });
    return count > 0 ? sum / count : null;
  }

  // =========================================================================
  // KPI Calculations
  // =========================================================================

  function computeKPIs() {
    const m1 = getM1();
    const today = Nexus.Storage.todayKey();

    const pomosToday = m1.pomodoro.sessionsByDate[today] || 0;
    const focusMinsToday = m1.pomodoro.focusMinutesByDate[today] || 0;
    const pendingTasks = m1.tasks.filter((t) => t.status !== 'completed').length;

    const overallAvg = computeOverallAverage();
    const scaleMax = m1.grades.scaleMax;

    const todayWorkouts = m1.workouts.byDate[today] || [];
    const doneWorkouts = todayWorkouts.filter((w) => w.done).length;

    const todayMeals = m1.nutrition.logsByDate[today] || [];
    const proteinToday = todayMeals.reduce((acc, item) => acc + (Number(item.protein) || 0), 0);
    const proteinGoal = Math.max(1, Number(m1.nutrition.proteinGoal) || 100);
    const proteinPct = Math.min(100, Math.round((proteinToday / proteinGoal) * 100));

    return {
      pomosToday,
      focusMinsToday,
      pendingTasks,
      overallAvg,
      scaleMax,
      targetAvg: m1.grades.targetAverage,
      todayWorkoutCount: todayWorkouts.length,
      doneWorkouts,
      proteinToday,
      proteinGoal,
      proteinPct
    };
  }

  function updateKPIs() {
    const kpiStrip = document.getElementById('m1-kpi-strip');
    if (!kpiStrip) return;
    kpiStrip.innerHTML = renderKPICards();
  }

  function renderKPICards() {
    const k = computeKPIs();
    return `
      <div class="kpi-card" data-jump-tab="focus">
        <div class="kpi-label">
          <span>Enfoque hoy</span>
          <span class="badge badge-cyan">${k.pendingTasks} pendientes</span>
        </div>
        <div class="kpi-value tabular-nums">${k.pomosToday} <span style="font-size:13px;font-weight:500;color:var(--text-secondary)">pomodoros</span></div>
        <div class="kpi-meta">${k.focusMinsToday} min de estudio acumulados</div>
      </div>

      <div class="kpi-card" data-jump-tab="grades">
        <div class="kpi-label">
          <span>Promedio Semestral</span>
          <span class="badge badge-indigo">Meta ${k.targetAvg}</span>
        </div>
        <div class="kpi-value tabular-nums">${k.overallAvg !== null ? k.overallAvg.toFixed(2) : '—'} <span style="font-size:13px;font-weight:500;color:var(--text-secondary)">/ ${k.scaleMax}</span></div>
        <div class="kpi-meta">${getM1().grades.subjects.length} materia(s) registradas</div>
      </div>

      <div class="kpi-card" data-jump-tab="workout">
        <div class="kpi-label">
          <span>Entrenamiento hoy</span>
          <span class="badge ${k.todayWorkoutCount > 0 ? 'badge-success' : 'badge-neutral'}">${k.todayWorkoutCount > 0 ? `${k.doneWorkouts}/${k.todayWorkoutCount}` : 'Sin registro'}</span>
        </div>
        <div class="kpi-value tabular-nums">${k.todayWorkoutCount} <span style="font-size:13px;font-weight:500;color:var(--text-secondary)">ejercicios</span></div>
        <div class="kpi-meta">Fuerza, calistenia e isométricos</div>
      </div>

      <div class="kpi-card" data-jump-tab="nutrition">
        <div class="kpi-label">
          <span>Proteína hoy</span>
          <span class="badge ${k.proteinToday >= k.proteinGoal ? 'badge-success' : 'badge-cyan'}">${k.proteinPct}%</span>
        </div>
        <div class="kpi-value tabular-nums">${k.proteinToday}g <span style="font-size:13px;font-weight:500;color:var(--text-secondary)">/ ${k.proteinGoal}g</span></div>
        <div class="kpi-meta">${Math.max(0, k.proteinGoal - k.proteinToday)}g restantes para tu meta</div>
      </div>
    `;
  }

  // =========================================================================
  // Render Subpanels
  // =========================================================================

  function renderFocusPanel() {
    const m1 = getM1();
    const today = Nexus.Storage.todayKey();
    const sessionsToday = m1.pomodoro.sessionsByDate[today] || 0;
    const minsToday = m1.pomodoro.focusMinutesByDate[today] || 0;

    // Collect unique subjects for datalist & filter
    const subjectSet = new Set(['General']);
    m1.grades.subjects.forEach((s) => { if (s.name.trim()) subjectSet.add(s.name.trim()); });
    m1.tasks.forEach((t) => { if (t.subject && t.subject.trim()) subjectSet.add(t.subject.trim()); });
    const subjects = Array.from(subjectSet);

    const filteredTasks = m1.tasks.filter((t) => {
      if (runtime.taskFilterSubject !== 'all' && t.subject !== runtime.taskFilterSubject) return false;
      if (runtime.taskFilterStatus !== 'all' && t.status !== runtime.taskFilterStatus) return false;
      return true;
    });

    const priorityMap = {
      high: { label: 'Alta', cls: 'badge-danger' },
      medium: { label: 'Media', cls: 'badge-warning' },
      low: { label: 'Baja', cls: 'badge-neutral' }
    };

    const tasksHtml = filteredTasks.length === 0
      ? '<div class="empty-state">No hay tareas que coincidan con este filtro. Agrega una arriba para empezar.</div>'
      : filteredTasks.map((t) => {
          const pr = priorityMap[t.priority] || priorityMap.medium;
          const isDone = t.status === 'completed';
          return `
            <div class="task-item ${isDone ? 'done' : ''}" data-task-id="${t.id}">
              <input type="checkbox" class="task-check" data-action="toggle-task" ${isDone ? 'checked' : ''} aria-label="Marcar tarea completada">
              <div class="task-main">
                <div class="task-title">${escapeHtml(t.title)}</div>
                <div class="task-meta">
                  <span class="badge badge-indigo">${escapeHtml(t.subject || 'General')}</span>
                  <span class="badge ${pr.cls}">${pr.label}</span>
                </div>
              </div>
              <select class="select select-sm" data-action="task-status" style="width:auto;min-width:118px" aria-label="Estado de la tarea">
                <option value="pending" ${t.status === 'pending' ? 'selected' : ''}>Pendiente</option>
                <option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>En progreso</option>
                <option value="completed" ${t.status === 'completed' ? 'selected' : ''}>Completada</option>
              </select>
              <button class="btn btn-xs btn-danger-ghost" data-action="delete-task" type="button" title="Eliminar tarea">✕</button>
            </div>
          `;
        }).join('');

    return `
      <div class="grid-2-asym">
        <!-- Pomodoro Card -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Temporizador Pomodoro</h2>
              <p class="card-subtitle">Alerta sonora generada con Web Audio API</p>
            </div>
          </div>

          <div class="pomo-modes">
            <button class="pomo-mode-btn ${runtime.pomoMode === 'work' ? 'active' : ''}" data-pomo-mode="work" type="button">Estudio</button>
            <button class="pomo-mode-btn ${runtime.pomoMode === 'short' ? 'active' : ''}" data-pomo-mode="short" type="button">Descanso</button>
            <button class="pomo-mode-btn ${runtime.pomoMode === 'long' ? 'active' : ''}" data-pomo-mode="long" type="button">Largo</button>
          </div>

          <div class="pomo-ring-wrap ${runtime.pomoRunning ? 'is-running' : ''}">
            <div class="pomo-hud-outer" aria-hidden="true"></div>
            <div class="pomo-hud-dashed" aria-hidden="true"></div>
            <svg class="pomo-svg" viewBox="0 0 210 210" aria-hidden="true">
              <defs>
                <linearGradient id="pomo-cosmic-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#ffb347"></stop>
                  <stop offset="55%" stop-color="#ff8c00"></stop>
                  <stop offset="100%" stop-color="#8a2be2"></stop>
                </linearGradient>
                <linearGradient id="pomo-break-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#38bdf8"></stop>
                  <stop offset="100%" stop-color="#34d399"></stop>
                </linearGradient>
              </defs>
              <circle class="pomo-hud-inner" cx="105" cy="105" r="78"></circle>
              <circle class="pomo-track" cx="105" cy="105" r="${RING_RADIUS}"></circle>
              <circle
                class="pomo-progress ${runtime.pomoMode !== 'work' ? 'break-mode' : ''}"
                id="pomo-progress-ring"
                cx="105" cy="105" r="${RING_RADIUS}"
                stroke-dasharray="${RING_CIRCUMFERENCE}"
                stroke-dashoffset="0"
              ></circle>
              <g id="pomo-orbit-marker" style="transform-origin:105px 105px">
                <circle cx="197" cy="105" r="4.2" fill="#ffe4b5" stroke="#8a2be2" stroke-width="1.5"></circle>
              </g>
            </svg>
            <div class="pomo-center">
              <div class="pomo-time tabular-nums" id="pomo-time-display">${formatMMSS(runtime.pomoRemainingSec)}</div>
              <div class="pomo-state-label" id="pomo-state-label">Estudio · En pausa</div>
            </div>
          </div>

          <div class="pomo-controls">
            <button class="btn btn-primary" id="pomo-btn-toggle" type="button">${runtime.pomoRunning ? 'Pausar' : 'Iniciar'}</button>
            <button class="btn btn-secondary" id="pomo-btn-reset" type="button">Reiniciar</button>
            <button class="btn btn-ghost" id="pomo-btn-skip" type="button" title="Saltar al siguiente bloque">Saltar</button>
          </div>

          <div class="pomo-stats-row">
            <span>Completadas hoy: <strong id="pomo-today-count" class="tabular-nums">${sessionsToday}</strong></span>
            <span>Enfoque: <strong id="pomo-today-mins" class="tabular-nums">${minsToday} min</strong></span>
          </div>

          <div class="pomo-settings">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
              <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--text-secondary);cursor:pointer">
                <input type="checkbox" id="pomo-sound-toggle" ${m1.pomodoro.soundEnabled ? 'checked' : ''} style="accent-color:var(--accent-primary)">
                Alerta sonora suave
              </label>
              <button class="btn btn-xs btn-ghost" id="pomo-test-sound" type="button">Probar sonido</button>
            </div>
            <div class="pomo-settings-grid">
              <div>
                <label class="field-label" for="pomo-work-min">Estudio (m)</label>
                <input class="input input-sm tabular-nums" id="pomo-work-min" type="number" min="1" max="120" value="${m1.pomodoro.workMin}">
              </div>
              <div>
                <label class="field-label" for="pomo-short-min">Descanso (m)</label>
                <input class="input input-sm tabular-nums" id="pomo-short-min" type="number" min="1" max="60" value="${m1.pomodoro.shortBreakMin}">
              </div>
              <div>
                <label class="field-label" for="pomo-long-min">Largo (m)</label>
                <input class="input input-sm tabular-nums" id="pomo-long-min" type="number" min="1" max="90" value="${m1.pomodoro.longBreakMin}">
              </div>
            </div>
          </div>
        </div>

        <!-- Tasks Card -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Tareas por Materia</h2>
              <p class="card-subtitle">Organiza entregables por prioridad y estado</p>
            </div>
            <span class="badge badge-neutral">${m1.tasks.filter((t) => t.status === 'completed').length}/${m1.tasks.length} completadas</span>
          </div>

          <form class="task-form" id="form-add-task">
            <input class="input" id="task-input-title" type="text" placeholder="Nueva tarea o tema a estudiar..." required>
            <input class="input" id="task-input-subject" list="nexus-subjects-datalist" type="text" placeholder="Materia (ej. Cálculo)">
            <datalist id="nexus-subjects-datalist">
              ${subjects.map((s) => `<option value="${escapeHtml(s)}"></option>`).join('')}
            </datalist>
            <select class="select" id="task-input-priority" aria-label="Prioridad">
              <option value="high">Alta</option>
              <option value="medium" selected>Media</option>
              <option value="low">Baja</option>
            </select>
            <button class="btn btn-primary" type="submit">Agregar</button>
          </form>

          <div class="filter-bar">
            <select class="select select-sm" id="task-filter-subject" style="width:auto;min-width:150px" aria-label="Filtrar por materia">
              <option value="all" ${runtime.taskFilterSubject === 'all' ? 'selected' : ''}>Todas las materias</option>
              ${subjects.map((s) => `<option value="${escapeHtml(s)}" ${runtime.taskFilterSubject === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
            </select>
            <select class="select select-sm" id="task-filter-status" style="width:auto;min-width:140px" aria-label="Filtrar por estado">
              <option value="all" ${runtime.taskFilterStatus === 'all' ? 'selected' : ''}>Todos los estados</option>
              <option value="pending" ${runtime.taskFilterStatus === 'pending' ? 'selected' : ''}>Pendientes</option>
              <option value="in_progress" ${runtime.taskFilterStatus === 'in_progress' ? 'selected' : ''}>En progreso</option>
              <option value="completed" ${runtime.taskFilterStatus === 'completed' ? 'selected' : ''}>Completadas</option>
            </select>
          </div>

          <div class="task-list" id="task-list">${tasksHtml}</div>
        </div>
      </div>
    `;
  }

  function renderGradesPanel() {
    const g = getM1().grades;
    const overallAvg = computeOverallAverage();

    const subjectsHtml = g.subjects.length === 0
      ? '<div class="empty-state">Agrega tus materias del semestre arriba para calcular tu promedio y saber cuánto necesitas en el último parcial.</div>'
      : g.subjects.map((sub) => {
          const ev = evaluateSubject(sub, g.scaleMax, g.targetAverage);
          const equalPct = sub.partials.length > 0 ? (100 / sub.partials.length).toFixed(1) : '0';

          const partialsHtml = sub.partials.map((p, idx) => `
            <div class="partial-box" data-partial-id="${p.id}">
              <div class="partial-box-head">
                <span>Parcial ${idx + 1}</span>
                ${sub.partials.length > 1
                  ? `<button class="btn btn-xs btn-danger-ghost" data-action="remove-partial" type="button" title="Quitar parcial" style="padding:1px 5px">✕</button>`
                  : ''}
              </div>
              <div class="partial-inputs">
                <input
                  class="input tabular-nums"
                  type="number"
                  step="0.01"
                  min="0"
                  max="${g.scaleMax}"
                  placeholder="Pendiente"
                  value="${p.score === null || p.score === '' ? '' : p.score}"
                  data-action="partial-score"
                  aria-label="Calificación Parcial ${idx + 1}"
                >
                ${sub.customWeights ? `
                  <input
                    class="input tabular-nums"
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    style="width:66px;flex-shrink:0"
                    value="${p.weight}"
                    data-action="partial-weight"
                    title="Peso %"
                    aria-label="Peso porcentual"
                  >
                ` : `<span class="badge badge-neutral" title="Peso equitativo">${equalPct}%</span>`}
              </div>
            </div>
          `).join('');

          return `
            <div class="subject-card" data-subject-id="${sub.id}">
              <div class="subject-head">
                <input class="subject-name-input" type="text" value="${escapeHtml(sub.name)}" data-action="subject-name" aria-label="Nombre de la materia">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <button class="btn btn-xs ${sub.customWeights ? 'btn-secondary' : 'btn-ghost'}" data-action="toggle-weights" type="button">
                    ${sub.customWeights ? 'Pesos: % Personalizado' : 'Pesos: Iguales'}
                  </button>
                  <button class="btn btn-xs btn-secondary" data-action="add-partial" type="button">+ Parcial</button>
                  <button class="btn btn-xs btn-danger-ghost" data-action="delete-subject" type="button" title="Eliminar materia">Eliminar</button>
                </div>
              </div>

              <div class="partials-grid">${partialsHtml}</div>

              <div class="subject-foot">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                  <span>Promedio actual: <strong class="tabular-nums">${ev.currentAvg !== null ? ev.currentAvg.toFixed(2) : '—'}</strong> / ${g.scaleMax}</span>
                  ${ev.weightWarning ? `<span class="badge badge-warning">Pesos suman ${ev.weightSum.toFixed(1)}% (debe ser 100%)</span>` : ''}
                </div>
                <span class="badge badge-${ev.statusType}">${escapeHtml(ev.statusText)}</span>
              </div>
            </div>
          `;
        }).join('');

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Calculadora de Promedio Semestral</h2>
            <p class="card-subtitle">Deja un parcial vacío para calcular exactamente cuánto necesitas sacar para tu meta</p>
          </div>
        </div>

        <div class="grades-summary-bar">
          <div class="grade-stat-box">
            <div class="grade-stat-label">Promedio General Actual</div>
            <div class="grade-stat-val tabular-nums" style="color:var(--accent-primary)">
              ${overallAvg !== null ? overallAvg.toFixed(2) : '—'} <span style="font-size:14px;color:var(--text-secondary)">/ ${g.scaleMax}</span>
            </div>
          </div>
          <div class="grade-stat-box">
            <div class="grade-stat-label">Meta Semestral</div>
            <div class="grade-stat-val tabular-nums">${g.targetAverage} <span style="font-size:14px;color:var(--text-secondary)">/ ${g.scaleMax}</span></div>
          </div>
          <div class="grade-stat-box">
            <div class="grade-stat-label">Estado vs Meta</div>
            <div class="grade-stat-val" style="font-size:16px;margin-top:8px">
              ${overallAvg === null
                ? '<span class="badge badge-neutral">Sin calificaciones aún</span>'
                : overallAvg >= g.targetAverage
                  ? '<span class="badge badge-success">En meta o superior ✓</span>'
                  : `<span class="badge badge-warning">A ${(g.targetAverage - overallAvg).toFixed(2)} pts de tu meta</span>`}
            </div>
          </div>
        </div>

        <div class="grades-toolbar">
          <div class="inline-fields">
            <div>
              <label class="field-label" for="grades-scale">Escala</label>
              <select class="select select-sm" id="grades-scale" style="width:110px">
                <option value="10" ${g.scaleMax === 10 ? 'selected' : ''}>0 – 10</option>
                <option value="100" ${g.scaleMax === 100 ? 'selected' : ''}>0 – 100</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="grades-target">Meta deseada</label>
              <input class="input input-sm tabular-nums" id="grades-target" type="number" step="0.1" min="0" max="${g.scaleMax}" value="${g.targetAverage}" style="width:110px">
            </div>
          </div>

          <form id="form-add-subject" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
            <div>
              <label class="field-label" for="input-new-subject">Nueva materia</label>
              <input class="input input-sm" id="input-new-subject" type="text" placeholder="Ej. Programación II" style="min-width:210px" required>
            </div>
            <button class="btn btn-primary btn-sm" type="submit">+ Agregar materia</button>
          </form>
        </div>

        <div class="subject-list" id="grades-subject-list">${subjectsHtml}</div>
      </div>
    `;
  }

  function renderWorkoutPanel() {
    const w = getM1().workouts;
    const dateKey = runtime.workoutDate;
    const exercises = w.byDate[dateKey] || [];

    // All logged dates sorted descending
    const loggedDates = Object.keys(w.byDate)
      .filter((d) => Array.isArray(w.byDate[d]) && w.byDate[d].length > 0)
      .sort((a, b) => b.localeCompare(a));

    const otherLoggedDates = loggedDates.filter((d) => d !== dateKey);

    const chipsHtml = loggedDates.slice(0, 7).map((d) => `
      <button class="chip-btn ${d === dateKey ? 'active' : ''}" data-workout-date="${d}" type="button">
        ${escapeHtml(formatFriendlyDate(d))} (${w.byDate[d].length})
      </button>
    `).join('');

    const listHtml = exercises.length === 0
      ? '<div class="empty-state">No hay ejercicios registrados para esta fecha. Registra uno arriba o duplica una rutina anterior.</div>'
      : exercises.map((ex) => {
          const metricLabel = ex.mode === 'seconds'
            ? `${ex.sets} × ${ex.value}s isométrico`
            : `${ex.sets} × ${ex.value} reps`;
          return `
            <div class="exercise-item ${ex.done ? 'done' : ''}" data-exercise-id="${ex.id}">
              <div class="exercise-left">
                <input type="checkbox" class="task-check" data-action="toggle-exercise" ${ex.done ? 'checked' : ''} style="margin-top:2px" aria-label="Marcar ejercicio completado">
                <div>
                  <div class="exercise-title">${escapeHtml(ex.name)}</div>
                  <div class="exercise-metrics">
                    <span class="badge badge-cyan tabular-nums">${escapeHtml(metricLabel)}</span>
                    ${ex.weight ? `<span class="badge badge-indigo tabular-nums">${escapeHtml(ex.weight)} kg</span>` : '<span class="badge badge-neutral">Peso corporal</span>'}
                  </div>
                  ${ex.notes ? `<div class="exercise-note">${escapeHtml(ex.notes)}</div>` : ''}
                </div>
              </div>
              <button class="btn btn-xs btn-danger-ghost" data-action="delete-exercise" type="button" title="Eliminar ejercicio">✕</button>
            </div>
          `;
        }).join('');

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Bitácora de Entrenamiento Físico</h2>
            <p class="card-subtitle">Fuerza, calistenia, isométricos y deporte · Historial por fecha</p>
          </div>

          <div class="date-nav">
            <button class="icon-btn" id="workout-prev-day" type="button" title="Día anterior">‹</button>
            <input class="input input-sm tabular-nums" id="workout-date-picker" type="date" value="${dateKey}" style="width:148px">
            <button class="icon-btn" id="workout-next-day" type="button" title="Día siguiente">›</button>
            <button class="btn btn-xs btn-ghost" id="workout-today-btn" type="button">Hoy</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px">
          <div class="date-chips" style="margin:0">
            ${chipsHtml || '<span style="font-size:12px;color:var(--text-muted)">Aún no hay días en el historial</span>'}
          </div>

          ${otherLoggedDates.length > 0 ? `
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <select class="select select-sm" id="workout-clone-source" style="width:auto">
                ${otherLoggedDates.map((d) => `<option value="${d}">${d} (${w.byDate[d].length} ej.)</option>`).join('')}
              </select>
              <button class="btn btn-sm btn-secondary" id="workout-clone-btn" type="button">Duplicar rutina aquí</button>
            </div>
          ` : ''}
        </div>

        <form id="form-add-exercise">
          <div class="workout-form-grid">
            <div>
              <label class="field-label" for="ex-name">Ejercicio</label>
              <input class="input input-sm" id="ex-name" type="text" placeholder="Ej. Dominadas, Plancha, Fondos" required>
            </div>
            <div>
              <label class="field-label" for="ex-sets">Series</label>
              <input class="input input-sm tabular-nums" id="ex-sets" type="number" min="1" max="50" value="3" required>
            </div>
            <div>
              <label class="field-label" for="ex-mode">Tipo</label>
              <select class="select select-sm" id="ex-mode">
                <option value="reps">Repeticiones</option>
                <option value="seconds">Isométrico (seg)</option>
              </select>
            </div>
            <div>
              <label class="field-label" for="ex-value" id="ex-value-label">Reps</label>
              <input class="input input-sm tabular-nums" id="ex-value" type="number" min="1" max="9999" value="10" required>
            </div>
            <div>
              <label class="field-label" for="ex-weight">Peso (kg)</label>
              <input class="input input-sm tabular-nums" id="ex-weight" type="number" step="0.5" min="0" placeholder="Opcional">
            </div>
          </div>
          <div class="workout-notes-row">
            <input class="input input-sm" id="ex-notes" type="text" placeholder="Notas de progreso (ej. buena técnica, subir 2 reps próxima sesión)...">
            <button class="btn btn-primary btn-sm" type="submit">+ Registrar</button>
          </div>
        </form>

        <div class="exercise-list" id="workout-exercise-list">${listHtml}</div>
      </div>
    `;
  }

  function renderNutritionPanel() {
    const n = getM1().nutrition;
    const dateKey = runtime.nutritionDate;
    const logs = n.logsByDate[dateKey] || [];
    const totalProtein = logs.reduce((acc, item) => acc + (Number(item.protein) || 0), 0);
    const goal = Math.max(1, Number(n.proteinGoal) || 100);
    const pct = Math.min(100, Math.round((totalProtein / goal) * 100));
    const remaining = Math.max(0, goal - totalProtein);
    const goalMet = totalProtein >= goal;

    const waterCount = n.waterByDate[dateKey] || 0;
    const waterGoal = Math.max(1, Number(n.waterGoal) || 8);

    const presetsHtml = n.frequentFoods.length === 0
      ? '<div class="empty-state">Guarda tus comidas frecuentes abajo para sumarlas con 1 clic.</div>'
      : n.frequentFoods.map((f) => `
          <div class="preset-card" data-preset-id="${f.id}" role="button" tabindex="0" title="Clic para sumar +${f.protein}g">
            <span class="preset-name">${escapeHtml(f.name)}</span>
            <span class="preset-grams">+${f.protein}g proteína</span>
            <button class="preset-del" data-action="delete-preset" type="button" title="Eliminar comida frecuente">×</button>
          </div>
        `).join('');

    const logsHtml = logs.length === 0
      ? '<div class="empty-state">Aún no has sumado proteína en esta fecha. Usa un botón de 1 clic o el registro rápido.</div>'
      : logs.slice().reverse().map((item) => `
          <div class="log-row" data-log-id="${item.id}">
            <div>
              <strong style="font-size:13.5px">${escapeHtml(item.name)}</strong>
              <span style="font-size:11.5px;color:var(--text-muted);margin-left:8px" class="tabular-nums">${escapeHtml(item.time || '')}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <span class="badge badge-cyan tabular-nums">+${item.protein}g</span>
              <button class="btn btn-xs btn-danger-ghost" data-action="delete-log" type="button" title="Quitar registro">✕</button>
            </div>
          </div>
        `).join('');

    const waterDotsHtml = Array.from({ length: waterGoal }, (_, i) =>
      `<span class="water-dot ${i < waterCount ? 'filled' : ''}"></span>`
    ).join('');

    return `
      <div class="grid-2-equal">
        <!-- Left: Progress & 1-Click Frequent Foods -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Contador de Proteína</h2>
              <p class="card-subtitle">Suma tus comidas habituales en 1 clic</p>
            </div>
            <div class="date-nav">
              <button class="icon-btn" id="nutri-prev-day" type="button" title="Día anterior">‹</button>
              <input class="input input-sm tabular-nums" id="nutri-date-picker" type="date" value="${dateKey}" style="width:142px">
              <button class="icon-btn" id="nutri-next-day" type="button" title="Día siguiente">›</button>
            </div>
          </div>

          <div class="progress-header">
            <div class="protein-big tabular-nums">
              ${totalProtein}g <span>/ ${goal}g</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <label for="nutri-goal-input" style="font-size:12px;color:var(--text-secondary)">Meta (g):</label>
              <input class="input input-sm tabular-nums" id="nutri-goal-input" type="number" min="10" max="500" value="${goal}" style="width:76px">
            </div>
          </div>

          <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill ${goalMet ? 'goal-met' : ''}" style="width:${pct}%"></div>
          </div>

          <div style="display:flex;justify-content:space-between;font-size:12.5px;color:var(--text-secondary);margin-bottom:16px">
            <span>${goalMet ? '¡Meta diaria cumplida! ✓' : `Faltan ${remaining}g para tu meta`}</span>
            <strong class="tabular-nums">${pct}%</strong>
          </div>

          <h3 style="margin:0 0 6px;font-size:13px;font-weight:650;color:var(--text-secondary)">Comidas Frecuentes (1 clic)</h3>
          <div class="preset-grid" id="nutri-preset-grid">${presetsHtml}</div>

          <form id="form-add-preset" style="display:grid;grid-template-columns:1.5fr 90px auto;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border-subtle)">
            <input class="input input-sm" id="preset-name-input" type="text" placeholder="Nueva comida frecuente (ej. Pechuga 150g)" required>
            <input class="input input-sm tabular-nums" id="preset-grams-input" type="number" min="1" max="300" placeholder="g prot." required>
            <button class="btn btn-secondary btn-sm" type="submit">Guardar</button>
          </form>

          <!-- Optional Water Tracker -->
          <div class="water-bar">
            <div>
              <div style="font-size:12.5px;font-weight:600;margin-bottom:5px">Hidratación · <span class="tabular-nums">${waterCount}/${waterGoal} vasos</span></div>
              <div class="water-dots">${waterDotsHtml}</div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-xs btn-ghost" id="water-dec" type="button">−1</button>
              <button class="btn btn-xs btn-primary" id="water-inc" type="button">+1 vaso</button>
            </div>
          </div>
        </div>

        <!-- Right: Manual Add & Day Log -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Registro del Día (${escapeHtml(formatFriendlyDate(dateKey))})</h2>
              <p class="card-subtitle">Agrega una comida puntual o elimina registros</p>
            </div>
            <span class="badge badge-neutral tabular-nums">${logs.length} entradas</span>
          </div>

          <form id="form-add-manual-meal" style="display:grid;grid-template-columns:1.5fr 92px auto;gap:8px;margin-bottom:14px">
            <input class="input input-sm" id="meal-name-input" type="text" placeholder="Comida puntual (ej. Yogur griego)" required>
            <input class="input input-sm tabular-nums" id="meal-grams-input" type="number" min="1" max="300" placeholder="g prot." required>
            <button class="btn btn-primary btn-sm" type="submit">+ Sumar</button>
          </form>

          <div class="log-list" id="nutri-log-list">${logsHtml}</div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // Master Render & Event Wiring
  // =========================================================================

  function renderSubpanel(tab) {
    const slot = document.getElementById('m1-subpanel-slot');
    if (!slot) return;
    if (tab === 'grades') slot.innerHTML = renderGradesPanel();
    else if (tab === 'workout') slot.innerHTML = renderWorkoutPanel();
    else if (tab === 'nutrition') slot.innerHTML = renderNutritionPanel();
    else slot.innerHTML = renderFocusPanel();

    if (tab === 'focus') {
      syncPomodoroUI();
    }
    bindSubpanelEvents(tab);
  }

  function switchTab(tab) {
    const state = Nexus.Storage.getState();
    state.ui.m1ActiveTab = tab;
    Nexus.Storage.save(true);

    document.querySelectorAll('#m1-subtabs .subtab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    renderSubpanel(tab);
  }

  function render(container) {
    runtime.container = container;
    const activeTab = Nexus.Storage.getState().ui.m1ActiveTab || 'focus';

    // Initialize Pomodoro duration if idle and untouched
    if (!runtime.pomoRunning && runtime.pomoRemainingSec === runtime.pomoTotalSec) {
      runtime.pomoTotalSec = getModeDurationSec(runtime.pomoMode);
      runtime.pomoRemainingSec = runtime.pomoTotalSec;
    }

    container.innerHTML = `
      <div class="kpi-grid" id="m1-kpi-strip">${renderKPICards()}</div>

      <div class="subtabs" id="m1-subtabs" role="tablist">
        <button class="subtab-btn ${activeTab === 'focus' ? 'active' : ''}" data-tab="focus" type="button" role="tab">Estudio y Enfoque</button>
        <button class="subtab-btn ${activeTab === 'grades' ? 'active' : ''}" data-tab="grades" type="button" role="tab">Promedio Semestral</button>
        <button class="subtab-btn ${activeTab === 'workout' ? 'active' : ''}" data-tab="workout" type="button" role="tab">Entrenamiento</button>
        <button class="subtab-btn ${activeTab === 'nutrition' ? 'active' : ''}" data-tab="nutrition" type="button" role="tab">Proteína y Nutrición</button>
      </div>

      <div id="m1-subpanel-slot"></div>
    `;

    // Wire KPI jump & subtabs
    container.querySelector('#m1-kpi-strip').addEventListener('click', (e) => {
      const card = e.target.closest('.kpi-card[data-jump-tab]');
      if (card) switchTab(card.dataset.jumpTab);
    });

    container.querySelector('#m1-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.subtab-btn[data-tab]');
      if (btn) switchTab(btn.dataset.tab);
    });

    renderSubpanel(activeTab);
    syncPomodoroUI();
  }

  // =========================================================================
  // Subpanel Event Bindings
  // =========================================================================

  function bindSubpanelEvents(tab) {
    if (tab === 'focus') bindFocusEvents();
    else if (tab === 'grades') bindGradesEvents();
    else if (tab === 'workout') bindWorkoutEvents();
    else if (tab === 'nutrition') bindNutritionEvents();
  }

  function bindFocusEvents() {
    const m1 = getM1();

    document.querySelectorAll('.pomo-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => setPomodoroMode(btn.dataset.pomoMode));
    });

    const btnToggle = document.getElementById('pomo-btn-toggle');
    const btnReset = document.getElementById('pomo-btn-reset');
    const btnSkip = document.getElementById('pomo-btn-skip');
    const soundToggle = document.getElementById('pomo-sound-toggle');
    const testSoundBtn = document.getElementById('pomo-test-sound');

    if (btnToggle) btnToggle.addEventListener('click', togglePomodoro);
    if (btnReset) btnReset.addEventListener('click', resetPomodoro);
    if (btnSkip) btnSkip.addEventListener('click', () => completePomodoroSession(true));

    if (soundToggle) {
      soundToggle.addEventListener('change', () => {
        m1.pomodoro.soundEnabled = soundToggle.checked;
        Nexus.Storage.save();
      });
    }
    if (testSoundBtn) {
      testSoundBtn.addEventListener('click', () => Nexus.Audio.playPomodoroChime());
    }

    const bindMinInput = (id, key, mode) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        const val = Math.max(1, Math.min(120, parseInt(el.value, 10) || 1));
        el.value = val;
        m1.pomodoro[key] = val;
        Nexus.Storage.save();
        if (!runtime.pomoRunning && runtime.pomoMode === mode) {
          resetPomodoro();
        }
      });
    };
    bindMinInput('pomo-work-min', 'workMin', 'work');
    bindMinInput('pomo-short-min', 'shortBreakMin', 'short');
    bindMinInput('pomo-long-min', 'longBreakMin', 'long');

    // Tasks form
    const taskForm = document.getElementById('form-add-task');
    if (taskForm) {
      taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const titleEl = document.getElementById('task-input-title');
        const subjEl = document.getElementById('task-input-subject');
        const prioEl = document.getElementById('task-input-priority');
        const title = titleEl.value.trim();
        if (!title) return;

        m1.tasks.unshift({
          id: Nexus.Storage.uid('tsk'),
          title,
          subject: subjEl.value.trim() || 'General',
          priority: prioEl.value || 'medium',
          status: 'pending',
          createdAt: new Date().toISOString()
        });
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('focus');
      });
    }

    const filterSub = document.getElementById('task-filter-subject');
    const filterStat = document.getElementById('task-filter-status');
    if (filterSub) {
      filterSub.addEventListener('change', () => {
        runtime.taskFilterSubject = filterSub.value;
        renderSubpanel('focus');
      });
    }
    if (filterStat) {
      filterStat.addEventListener('change', () => {
        runtime.taskFilterStatus = filterStat.value;
        renderSubpanel('focus');
      });
    }

    const taskList = document.getElementById('task-list');
    if (taskList) {
      taskList.addEventListener('change', (e) => {
        const item = e.target.closest('.task-item');
        if (!item) return;
        const task = m1.tasks.find((t) => t.id === item.dataset.taskId);
        if (!task) return;

        if (e.target.dataset.action === 'toggle-task') {
          task.status = e.target.checked ? 'completed' : 'pending';
        } else if (e.target.dataset.action === 'task-status') {
          task.status = e.target.value;
        }
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('focus');
      });

      taskList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-action="delete-task"]');
        if (!delBtn) return;
        const item = delBtn.closest('.task-item');
        m1.tasks = m1.tasks.filter((t) => t.id !== item.dataset.taskId);
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('focus');
      });
    }
  }

  function bindGradesEvents() {
    const g = getM1().grades;

    const scaleEl = document.getElementById('grades-scale');
    const targetEl = document.getElementById('grades-target');
    const addForm = document.getElementById('form-add-subject');
    const listEl = document.getElementById('grades-subject-list');

    if (scaleEl) {
      scaleEl.addEventListener('change', () => {
        const nextScale = Number(scaleEl.value);
        if (nextScale === g.scaleMax) return;
        const factor = nextScale / g.scaleMax;
        g.scaleMax = nextScale;
        g.targetAverage = Number((g.targetAverage * factor).toFixed(1));
        g.subjects.forEach((sub) => {
          sub.partials.forEach((p) => {
            if (p.score !== null && p.score !== '') {
              p.score = Number((Number(p.score) * factor).toFixed(2));
            }
          });
        });
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('grades');
      });
    }

    if (targetEl) {
      targetEl.addEventListener('input', () => {
        const val = parseFloat(targetEl.value);
        if (Number.isNaN(val)) return;
        g.targetAverage = Math.max(0, Math.min(g.scaleMax, val));
        Nexus.Storage.save();
        updateKPIs();
        // Re-render only on change/blur or debounce to keep focus smooth
      });
      targetEl.addEventListener('change', () => {
        renderSubpanel('grades');
      });
    }

    if (addForm) {
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('input-new-subject');
        const name = input.value.trim();
        if (!name) return;
        g.subjects.push({
          id: Nexus.Storage.uid('sub'),
          name,
          customWeights: false,
          partials: [
            { id: Nexus.Storage.uid('par'), label: 'Parcial 1', score: null, weight: 33.33 },
            { id: Nexus.Storage.uid('par'), label: 'Parcial 2', score: null, weight: 33.33 },
            { id: Nexus.Storage.uid('par'), label: 'Parcial 3', score: null, weight: 33.34 }
          ]
        });
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('grades');
      });
    }

    if (listEl) {
      listEl.addEventListener('click', (e) => {
        const card = e.target.closest('.subject-card');
        if (!card) return;
        const sub = g.subjects.find((s) => s.id === card.dataset.subjectId);
        if (!sub) return;

        const actionBtn = e.target.closest('[data-action]');
        if (!actionBtn) return;
        const action = actionBtn.dataset.action;

        if (action === 'toggle-weights') {
          sub.customWeights = !sub.customWeights;
          if (sub.customWeights && sub.partials.length > 0) {
            const equal = Math.floor(100 / sub.partials.length);
            sub.partials.forEach((p, idx) => {
              p.weight = idx === sub.partials.length - 1 ? 100 - equal * (sub.partials.length - 1) : equal;
            });
          }
          Nexus.Storage.save();
          renderSubpanel('grades');
        } else if (action === 'add-partial') {
          sub.partials.push({
            id: Nexus.Storage.uid('par'),
            label: `Parcial ${sub.partials.length + 1}`,
            score: null,
            weight: 0
          });
          Nexus.Storage.save();
          renderSubpanel('grades');
        } else if (action === 'remove-partial') {
          const pBox = actionBtn.closest('.partial-box');
          if (sub.partials.length > 1) {
            sub.partials = sub.partials.filter((p) => p.id !== pBox.dataset.partialId);
            Nexus.Storage.save();
            updateKPIs();
            renderSubpanel('grades');
          }
        } else if (action === 'delete-subject') {
          g.subjects = g.subjects.filter((s) => s.id !== sub.id);
          Nexus.Storage.save();
          updateKPIs();
          renderSubpanel('grades');
        }
      });

      listEl.addEventListener('change', (e) => {
        const card = e.target.closest('.subject-card');
        if (!card) return;
        const sub = g.subjects.find((s) => s.id === card.dataset.subjectId);
        if (!sub) return;

        const action = e.target.dataset.action;
        if (action === 'subject-name') {
          sub.name = e.target.value.trim() || 'Materia sin nombre';
          Nexus.Storage.save();
          return;
        }

        const pBox = e.target.closest('.partial-box');
        if (!pBox) return;
        const partial = sub.partials.find((p) => p.id === pBox.dataset.partialId);
        if (!partial) return;

        if (action === 'partial-score') {
          const raw = e.target.value.trim();
          if (raw === '') {
            partial.score = null;
          } else {
            const num = parseFloat(raw);
            partial.score = Number.isNaN(num) ? null : Math.max(0, Math.min(g.scaleMax, num));
          }
          Nexus.Storage.save();
          updateKPIs();
          renderSubpanel('grades');
        } else if (action === 'partial-weight') {
          const num = parseFloat(e.target.value);
          partial.weight = Number.isNaN(num) ? 0 : Math.max(0, Math.min(100, num));
          Nexus.Storage.save();
          updateKPIs();
          renderSubpanel('grades');
        }
      });
    }
  }

  function bindWorkoutEvents() {
    const w = getM1().workouts;

    const prevBtn = document.getElementById('workout-prev-day');
    const nextBtn = document.getElementById('workout-next-day');
    const todayBtn = document.getElementById('workout-today-btn');
    const datePicker = document.getElementById('workout-date-picker');
    const cloneBtn = document.getElementById('workout-clone-btn');
    const modeSelect = document.getElementById('ex-mode');
    const valueLabel = document.getElementById('ex-value-label');
    const form = document.getElementById('form-add-exercise');
    const listEl = document.getElementById('workout-exercise-list');

    if (prevBtn) prevBtn.addEventListener('click', () => { runtime.workoutDate = shiftDate(runtime.workoutDate, -1); renderSubpanel('workout'); });
    if (nextBtn) nextBtn.addEventListener('click', () => { runtime.workoutDate = shiftDate(runtime.workoutDate, 1); renderSubpanel('workout'); });
    if (todayBtn) todayBtn.addEventListener('click', () => { runtime.workoutDate = Nexus.Storage.todayKey(); renderSubpanel('workout'); });
    if (datePicker) {
      datePicker.addEventListener('change', () => {
        if (datePicker.value) {
          runtime.workoutDate = datePicker.value;
          renderSubpanel('workout');
        }
      });
    }

    document.querySelectorAll('.chip-btn[data-workout-date]').forEach((chip) => {
      chip.addEventListener('click', () => {
        runtime.workoutDate = chip.dataset.workoutDate;
        renderSubpanel('workout');
      });
    });

    if (cloneBtn) {
      cloneBtn.addEventListener('click', () => {
        const srcSelect = document.getElementById('workout-clone-source');
        const srcDate = srcSelect ? srcSelect.value : null;
        if (!srcDate || !w.byDate[srcDate]) return;
        const cloned = w.byDate[srcDate].map((ex) => ({
          ...ex,
          id: Nexus.Storage.uid('ex'),
          done: false
        }));
        w.byDate[runtime.workoutDate] = (w.byDate[runtime.workoutDate] || []).concat(cloned);
        Nexus.Storage.save();
        updateKPIs();
        Nexus.UI.toast(`Rutina del ${srcDate} duplicada (${cloned.length} ejercicios).`, 'success');
        renderSubpanel('workout');
      });
    }

    if (modeSelect && valueLabel) {
      modeSelect.addEventListener('change', () => {
        valueLabel.textContent = modeSelect.value === 'seconds' ? 'Segundos' : 'Reps';
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('ex-name').value.trim();
        const sets = Math.max(1, parseInt(document.getElementById('ex-sets').value, 10) || 1);
        const mode = document.getElementById('ex-mode').value;
        const value = Math.max(1, parseInt(document.getElementById('ex-value').value, 10) || 1);
        const weightRaw = document.getElementById('ex-weight').value.trim();
        const notes = document.getElementById('ex-notes').value.trim();
        if (!name) return;

        if (!w.byDate[runtime.workoutDate]) w.byDate[runtime.workoutDate] = [];
        w.byDate[runtime.workoutDate].push({
          id: Nexus.Storage.uid('ex'),
          name,
          sets,
          mode,
          value,
          weight: weightRaw !== '' ? Number(weightRaw) : null,
          notes,
          done: false
        });
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('workout');
      });
    }

    if (listEl) {
      listEl.addEventListener('change', (e) => {
        if (e.target.dataset.action !== 'toggle-exercise') return;
        const item = e.target.closest('.exercise-item');
        const list = w.byDate[runtime.workoutDate] || [];
        const ex = list.find((x) => x.id === item.dataset.exerciseId);
        if (!ex) return;
        ex.done = e.target.checked;
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('workout');
      });

      listEl.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-action="delete-exercise"]');
        if (!delBtn) return;
        const item = delBtn.closest('.exercise-item');
        w.byDate[runtime.workoutDate] = (w.byDate[runtime.workoutDate] || []).filter(
          (x) => x.id !== item.dataset.exerciseId
        );
        if (w.byDate[runtime.workoutDate].length === 0) {
          delete w.byDate[runtime.workoutDate];
        }
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('workout');
      });
    }
  }

  function bindNutritionEvents() {
    const n = getM1().nutrition;
    const dateKey = runtime.nutritionDate;

    function addProteinEntry(name, grams) {
      if (!n.logsByDate[dateKey]) n.logsByDate[dateKey] = [];
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      n.logsByDate[dateKey].push({
        id: Nexus.Storage.uid('meal'),
        name,
        protein: Number(grams),
        time
      });
      Nexus.Storage.save();
      updateKPIs();
      renderSubpanel('nutrition');
    }

    const prevBtn = document.getElementById('nutri-prev-day');
    const nextBtn = document.getElementById('nutri-next-day');
    const datePicker = document.getElementById('nutri-date-picker');
    const goalInput = document.getElementById('nutri-goal-input');
    const presetGrid = document.getElementById('nutri-preset-grid');
    const presetForm = document.getElementById('form-add-preset');
    const manualForm = document.getElementById('form-add-manual-meal');
    const logList = document.getElementById('nutri-log-list');
    const waterInc = document.getElementById('water-inc');
    const waterDec = document.getElementById('water-dec');

    if (prevBtn) prevBtn.addEventListener('click', () => { runtime.nutritionDate = shiftDate(dateKey, -1); renderSubpanel('nutrition'); });
    if (nextBtn) nextBtn.addEventListener('click', () => { runtime.nutritionDate = shiftDate(dateKey, 1); renderSubpanel('nutrition'); });
    if (datePicker) {
      datePicker.addEventListener('change', () => {
        if (datePicker.value) {
          runtime.nutritionDate = datePicker.value;
          renderSubpanel('nutrition');
        }
      });
    }

    if (goalInput) {
      goalInput.addEventListener('change', () => {
        n.proteinGoal = Math.max(10, Math.min(500, parseInt(goalInput.value, 10) || 100));
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('nutrition');
      });
    }

    if (presetGrid) {
      presetGrid.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-action="delete-preset"]');
        const card = e.target.closest('.preset-card');
        if (!card) return;
        const id = card.dataset.presetId;

        if (delBtn) {
          e.stopPropagation();
          n.frequentFoods = n.frequentFoods.filter((f) => f.id !== id);
          Nexus.Storage.save();
          renderSubpanel('nutrition');
          return;
        }

        const food = n.frequentFoods.find((f) => f.id === id);
        if (food) {
          addProteinEntry(food.name, food.protein);
          Nexus.UI.toast(`+${food.protein}g (${food.name})`, 'success');
        }
      });
    }

    if (presetForm) {
      presetForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('preset-name-input').value.trim();
        const grams = parseInt(document.getElementById('preset-grams-input').value, 10);
        if (!name || !grams || grams <= 0) return;
        n.frequentFoods.push({ id: Nexus.Storage.uid('food'), name, protein: grams });
        Nexus.Storage.save();
        Nexus.UI.toast(`Comida frecuente "${name}" guardada.`, 'info');
        renderSubpanel('nutrition');
      });
    }

    if (manualForm) {
      manualForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('meal-name-input').value.trim();
        const grams = parseInt(document.getElementById('meal-grams-input').value, 10);
        if (!name || !grams || grams <= 0) return;
        addProteinEntry(name, grams);
      });
    }

    if (logList) {
      logList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('[data-action="delete-log"]');
        if (!delBtn) return;
        const row = delBtn.closest('.log-row');
        n.logsByDate[dateKey] = (n.logsByDate[dateKey] || []).filter((x) => x.id !== row.dataset.logId);
        Nexus.Storage.save();
        updateKPIs();
        renderSubpanel('nutrition');
      });
    }

    if (waterInc) {
      waterInc.addEventListener('click', () => {
        n.waterByDate[dateKey] = Math.min(30, (n.waterByDate[dateKey] || 0) + 1);
        Nexus.Storage.save();
        renderSubpanel('nutrition');
      });
    }
    if (waterDec) {
      waterDec.addEventListener('click', () => {
        n.waterByDate[dateKey] = Math.max(0, (n.waterByDate[dateKey] || 0) - 1);
        Nexus.Storage.save();
        renderSubpanel('nutrition');
      });
    }
  }

  // Expose topbar mini-timer hook & module interface
  Nexus.Modules.m1 = {
    title: 'Tablero Todo en Uno',
    render,
    togglePomodoro,
    syncPomodoroUI
  };
})(window);
