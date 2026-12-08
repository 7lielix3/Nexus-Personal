/**
 * Nexus Personal OS — Persistence & Schema Layer
 * Auto-saves all module data to localStorage with versioned JSON backup support.
 */
(function (global) {
  'use strict';

  const Nexus = (global.Nexus = global.Nexus || {});
  const STORAGE_KEY = 'nexus_personal_os_v1';
  const SCHEMA_VERSION = 1;

  function todayKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function uid(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix || 'id'}_${Date.now().toString(36)}_${rand}`;
  }

  function createInitialState() {
    const today = todayKey();
    return {
      ui: {
        activeModule: 'm1',
        sidebarCollapsed: false,
        heroCollapsed: false,
        m1ActiveTab: 'focus'
      },
      m1: {
        pomodoro: {
          workMin: 25,
          shortBreakMin: 5,
          longBreakMin: 15,
          soundEnabled: true,
          sessionsByDate: {
            [today]: 0
          },
          focusMinutesByDate: {
            [today]: 0
          }
        },
        tasks: [
          {
            id: uid('tsk'),
            title: 'Resolver guía de ejercicios del parcial',
            subject: 'Cálculo Diferencial',
            priority: 'high',
            status: 'in_progress',
            createdAt: new Date().toISOString()
          },
          {
            id: uid('tsk'),
            title: 'Repasar apuntes de la semana',
            subject: 'General',
            priority: 'medium',
            status: 'pending',
            createdAt: new Date().toISOString()
          }
        ],
        grades: {
          scaleMax: 10,
          targetAverage: 9.0,
          subjects: [
            {
              id: uid('sub'),
              name: 'Cálculo Diferencial',
              customWeights: false,
              partials: [
                { id: uid('par'), label: 'Parcial 1', score: 8.5, weight: 33.33 },
                { id: uid('par'), label: 'Parcial 2', score: 9.2, weight: 33.33 },
                { id: uid('par'), label: 'Parcial 3', score: null, weight: 33.34 }
              ]
            }
          ]
        },
        workouts: {
          byDate: {}
        },
        nutrition: {
          proteinGoal: 100,
          waterGoal: 8,
          frequentFoods: [
            { id: uid('food'), name: '3 huevos', protein: 18 },
            { id: uid('food'), name: 'Licuado de proteína', protein: 20 },
            { id: uid('food'), name: 'Lata de atún', protein: 24 }
          ],
          logsByDate: {},
          waterByDate: {}
        }
      },
      // Reserved state namespaces for Module 2 & Module 3
      m2: {
        apiKey: '',
        scenario: 'daily',
        messages: [],
        ankiQueue: []
      },
      m3: {
        savedPalettes: [],
        gestureHistory: []
      }
    };
  }

  function deepMergeDefaults(defaults, incoming) {
    if (typeof defaults !== 'object' || defaults === null || Array.isArray(defaults)) {
      return incoming !== undefined ? incoming : defaults;
    }
    const result = {};
    const src = (typeof incoming === 'object' && incoming !== null && !Array.isArray(incoming)) ? incoming : {};
    for (const key of Object.keys(defaults)) {
      result[key] = deepMergeDefaults(defaults[key], src[key]);
    }
    for (const key of Object.keys(src)) {
      if (!(key in result)) {
        result[key] = src[key];
      }
    }
    return result;
  }

  let state = null;
  const listeners = new Set();

  function load() {
    const defaults = createInitialState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state = defaults;
        save(true);
        return state;
      }
      const parsed = JSON.parse(raw);
      state = deepMergeDefaults(defaults, parsed);
    } catch (err) {
      console.warn('[Nexus.Storage] Error reading localStorage, using defaults:', err);
      state = defaults;
    }
    return state;
  }

  function save(silent) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (!silent) {
        listeners.forEach((fn) => {
          try { fn(state); } catch (e) { console.error(e); }
        });
      }
    } catch (err) {
      console.error('[Nexus.Storage] Failed to save to localStorage:', err);
    }
  }

  function getState() {
    if (!state) load();
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function exportBackup() {
    const payload = {
      app: 'NexusPersonalOS',
      version: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: getState()
    };
    return JSON.stringify(payload, null, 2);
  }

  function validateBackup(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      return { ok: false, error: 'El archivo no contiene un JSON válido.' };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Estructura de respaldo inválida.' };
    }
    // Support both wrapped backup format and raw state object
    const data = parsed.app === 'NexusPersonalOS' && parsed.data ? parsed.data : parsed;
    if (!data || typeof data !== 'object' || !data.m1 || typeof data.m1 !== 'object') {
      return { ok: false, error: 'El archivo JSON no corresponde a un respaldo de Nexus Personal OS.' };
    }
    return {
      ok: true,
      exportedAt: parsed.exportedAt || null,
      version: parsed.version || 1,
      data: deepMergeDefaults(createInitialState(), data)
    };
  }

  function replaceState(newData) {
    state = deepMergeDefaults(createInitialState(), newData);
    save(false);
  }

  Nexus.Storage = {
    todayKey,
    uid,
    load,
    save,
    getState,
    subscribe,
    exportBackup,
    validateBackup,
    replaceState
  };
})(window);
