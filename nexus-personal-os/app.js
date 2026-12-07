/**
 * Nexus Personal OS — Core Application Orchestrator
 * Handles module routing, sidebar state, toasts, confirmation modal, and JSON Export/Import.
 */
(function (global) {
  'use strict';

  const Nexus = (global.Nexus = global.Nexus || {});

  // =========================================================================
  // UI Utilities (Toast & Confirm Modal)
  // =========================================================================

  function toast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type || 'info'}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity 180ms ease, transform 180ms ease';
      setTimeout(() => el.remove(), 200);
    }, 3200);
  }

  function confirmDialog(title, message, okLabel) {
    return new Promise((resolve) => {
      const modal = document.getElementById('confirm-modal');
      const titleEl = document.getElementById('confirm-modal-title');
      const msgEl = document.getElementById('confirm-modal-message');
      const okBtn = document.getElementById('confirm-modal-ok');
      const cancelBtn = document.getElementById('confirm-modal-cancel');

      titleEl.textContent = title || 'Confirmar acción';
      msgEl.textContent = message || '';
      okBtn.textContent = okLabel || 'Confirmar';
      modal.classList.remove('hidden');

      function cleanup(result) {
        modal.classList.add('hidden');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(result);
      }

      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }
      function onBackdrop(e) { if (e.target === modal) cleanup(false); }
      function onKey(e) { if (e.key === 'Escape') cleanup(false); }

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
    });
  }

  Nexus.UI = {
    toast,
    confirmDialog
  };

  // =========================================================================
  // Navigation & Rendering
  // =========================================================================

  function renderActiveModule(moduleKey) {
    const state = Nexus.Storage.getState();
    const targetKey = Nexus.Modules[moduleKey] ? moduleKey : 'm1';
    state.ui.activeModule = targetKey;
    Nexus.Storage.save(true);

    // Update desktop & mobile nav states
    document.querySelectorAll('.nav-item[data-module], .mobile-nav-item[data-module]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.module === targetKey);
    });

    // Toggle module views
    document.querySelectorAll('.module-view[data-module]').forEach((sec) => {
      sec.classList.toggle('active', sec.dataset.module === targetKey);
    });

    const mod = Nexus.Modules[targetKey];
    const titleEl = document.getElementById('topbar-title');
    if (titleEl && mod) {
      titleEl.textContent = mod.title;
    }

    const viewEl = document.getElementById(`view-${targetKey}`);
    if (viewEl && mod && typeof mod.render === 'function') {
      mod.render(viewEl);
    }
  }

  function updateTopbarDate() {
    const el = document.getElementById('topbar-date');
    if (!el) return;
    const formatted = new Date().toLocaleDateString('es-ES', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    el.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  // =========================================================================
  // JSON Backup Export & Import
  // =========================================================================

  function handleExportJson() {
    const jsonStr = Nexus.Storage.exportBackup();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-personal-os-backup-${Nexus.Storage.todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('Respaldo JSON exportado correctamente.', 'success');
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const check = Nexus.Storage.validateBackup(String(reader.result || ''));
      if (!check.ok) {
        toast(check.error, 'error');
        return;
      }

      const when = check.exportedAt
        ? new Date(check.exportedAt).toLocaleString('es-ES')
        : 'fecha desconocida';

      const confirmed = await confirmDialog(
        'Importar respaldo JSON',
        `Se encontró un respaldo válido de Nexus Personal OS (${when}). Esta acción reemplazará todos los datos guardados actualmente en este navegador. ¿Deseas continuar?`,
        'Sí, reemplazar datos'
      );

      if (!confirmed) return;

      Nexus.Storage.replaceState(check.data);
      const activeMod = Nexus.Storage.getState().ui.activeModule || 'm1';
      renderActiveModule(activeMod);
      toast('Respaldo JSON restaurado correctamente.', 'success');
    };
    reader.onerror = () => {
      toast('No se pudo leer el archivo seleccionado.', 'error');
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // Bootstrap
  // =========================================================================

  function init() {
    const state = Nexus.Storage.load();
    updateTopbarDate();

    // Restore sidebar collapsed preference
    const shell = document.getElementById('app-shell');
    if (shell && state.ui.sidebarCollapsed) {
      shell.classList.add('sidebar-collapsed');
    }

    // Sidebar toggle
    const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    if (btnToggleSidebar && shell) {
      btnToggleSidebar.addEventListener('click', () => {
        shell.classList.toggle('sidebar-collapsed');
        Nexus.Storage.getState().ui.sidebarCollapsed = shell.classList.contains('sidebar-collapsed');
        Nexus.Storage.save(true);
      });
    }

    // Navigation clicks
    document.querySelectorAll('.nav-item[data-module], .mobile-nav-item[data-module]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderActiveModule(btn.dataset.module);
      });
    });

    // Topbar mini-timer button
    const miniToggle = document.getElementById('mini-timer-toggle');
    if (miniToggle && Nexus.Modules.m1) {
      miniToggle.addEventListener('click', () => {
        Nexus.Modules.m1.togglePomodoro();
      });
    }

    // Export / Import JSON
    const btnExport = document.getElementById('btn-export-json');
    const btnImport = document.getElementById('btn-import-json');
    const inputImport = document.getElementById('input-import-json');

    if (btnExport) btnExport.addEventListener('click', handleExportJson);
    if (btnImport && inputImport) {
      btnImport.addEventListener('click', () => {
        inputImport.value = '';
        inputImport.click();
      });
      inputImport.addEventListener('change', () => {
        if (inputImport.files && inputImport.files[0]) {
          handleImportFile(inputImport.files[0]);
        }
      });
    }

    // PWA Service Worker & Install Prompt
    setupPWA();

    // Initial render
    renderActiveModule(state.ui.activeModule || 'm1');
  }

  function setupPWA() {
    const isHttp = global.location.protocol === 'http:' || global.location.protocol === 'https:';
    if (isHttp && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('[Nexus PWA] Service Worker registration skipped:', err);
      });
    }

    let deferredPrompt = null;
    const installBtn = document.getElementById('btn-install-pwa');

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn) installBtn.classList.remove('hidden');
    });

    global.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      if (installBtn) installBtn.classList.add('hidden');
      toast('Nexus Personal OS instalada correctamente.', 'success');
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') {
          installBtn.classList.add('hidden');
        }
        deferredPrompt = null;
      });
    }
  }

  Nexus.App = {
    init,
    renderActiveModule
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
