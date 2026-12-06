// Camada de plataforma para o navegador.
// No app do computador (Electron) o preload já define window.api; aqui criamos o equivalente web.
(function () {
  window.APP_VERSION = '1.2.0';
  window.IS_DESKTOP = !!window.api;
  if (window.api) return;

  const CACHE = 'fp.cache';
  const stamp = () => new Date().toISOString().slice(0, 10);

  function download(content, name, mime) {
    const blob = new Blob([content], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function pickFile(filters) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      const exts = (filters || []).flatMap((f) => f.extensions || []).filter((e) => e !== '*');
      if (exts.length) input.accept = exts.map((e) => '.' + e).join(',');
      input.addEventListener('change', () => {
        const f = input.files && input.files[0];
        if (!f) return resolve(null);
        const r = new FileReader();
        r.onload = () => resolve({ path: f.name, content: String(r.result) });
        r.onerror = () => resolve(null);
        r.readAsText(f, 'utf-8');
      });
      input.addEventListener('cancel', () => resolve(null));
      input.click();
    });
  }

  function cacheSave(json) {
    try { localStorage.setItem(CACHE, json); } catch (e) { console.warn('Não foi possível guardar a cópia local', e); }
    return true;
  }

  window.api = {
    web: true,
    load: async () => {
      try { const s = localStorage.getItem(CACHE); return s ? JSON.parse(s) : null; } catch (_) { return null; }
    },
    save: async (json) => cacheSave(json),
    saveSync: (json) => cacheSave(json),
    clearCache: () => { try { localStorage.removeItem(CACHE); } catch (_) {} },
    backupNow: async (json) => { download(json, `financas-backup-${stamp()}.json`, 'application/json'); return 'download'; },
    listBackups: async () => (window.Sync && Sync.enabled() ? Sync.listCloudBackups() : []),
    readBackup: async (name) => Sync.readCloudBackup(name),
    exportText: async (content, defaultName) => {
      const csv = defaultName.toLowerCase().endsWith('.csv');
      download(csv ? '﻿' + content : content, defaultName, csv ? 'text/csv;charset=utf-8' : 'application/json');
      return defaultName;
    },
    importText: (filters) => pickFile(filters),
    printPDF: async () => { window.print(); return null; },
    info: async () => ({
      version: window.APP_VERSION,
      dataFile: 'Nuvem (Vercel) — com uma cópia neste navegador para uso offline',
      backupDir: 'Backups diários na nuvem (últimos 30 dias)',
      electron: '',
    }),
    openDataFolder: async () => {},
    showItem: async () => {},
  };
})();
