// Sincronização com a nuvem (API na Vercel).
// Os dados continuam salvos localmente (arquivo no computador / cópia no navegador) e são
// enviados para a nuvem sempre que mudam. Se outro dispositivo alterou a nuvem, a versão
// mais nova é baixada; se os dois mudaram ao mesmo tempo, o usuário escolhe qual manter.
(function () {
  const { esc, D, M } = U;
  const KEY = 'fp.sync';
  const DEFAULT_URL = 'https://financas-pessoais-ten-ruby.vercel.app';
  const POLL_MS = 60000;

  const loadCfg = () => {
    try { return Object.assign({ url: '', token: null, rev: 0, dirty: false, lastSync: null }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (_) { return { url: '', token: null, rev: 0, dirty: false, lastSync: null }; }
  };
  let cfg = loadCfg();
  if (!window.IS_DESKTOP && /^https?:/.test(location.protocol)) cfg.url = location.origin;
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {} };

  let status = 'off', lastError = '', pushTimer = null, retryTimer = null, applying = false, conflictOpen = false, editSeq = 0, lastCheck = 0;
  let chain = Promise.resolve();
  let started = false;
  const exclusive = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

  const hasContent = (d) => !!d && ['transactions', 'accounts', 'cards', 'investments', 'goals', 'recurrings'].some((k) => (d[k] || []).length);
  const countOf = (d) => `${(d.transactions || []).length} lançamentos, ${(d.accounts || []).length} contas, ${(d.investments || []).length} investimentos`;

  function setStatus(s, err) {
    status = s;
    lastError = err || '';
    Sync.renderIndicator();
  }

  async function api(method, path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    let r;
    try {
      r = await fetch(cfg.url + path, {
        method,
        headers: Object.assign({ 'Content-Type': 'application/json' }, cfg.token ? { Authorization: 'Bearer ' + cfg.token } : {}),
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
        cache: 'no-store',
      });
    } catch (e) {
      const err = new Error('Sem conexão com a nuvem.');
      err.offline = true;
      throw err;
    } finally {
      clearTimeout(timer);
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error(j.error || `Erro ${r.status} na nuvem.`);
      err.status = r.status;
      err.body = j;
      throw err;
    }
    return j;
  }

  function handleError(e) {
    if (e.status === 401) {
      cfg.token = null;
      persist();
      setStatus('auth', e.message);
      if (!window.IS_DESKTOP) Sync.showLogin('Sua sessão expirou. Entre novamente.');
      return;
    }
    if (e.offline) setStatus('offline', e.message);
    else setStatus('error', e.message);
    clearTimeout(retryTimer);
    if (cfg.dirty) retryTimer = setTimeout(() => exclusive(syncNow), 30000);
  }

  function ok() {
    cfg.lastSync = Date.now();
    persist();
    setStatus('ok');
  }

  // Substitui os dados locais pelos da nuvem
  function apply(srv) {
    applying = true;
    let generated = false;
    try {
      generated = S.init(srv.data);
      S.clearUndo();
      S.commit();
    } finally {
      applying = false;
    }
    cfg.rev = srv.rev;
    cfg.dirty = false;
    persist();
    M.hidden = !!S.data.settings.hideValues;
    if (window.App) App.applyTheme();
    if (generated) Sync.markDirty(); // recorrências novas geradas neste dispositivo
  }

  async function push(force) {
    const sentSeq = editSeq;
    setStatus('syncing');
    try {
      const r = await api('PUT', '/api/data', { baseRev: cfg.rev, data: S.data, force: !!force });
      cfg.rev = r.rev;
      if (editSeq === sentSeq) cfg.dirty = false;
      ok();
      if (cfg.dirty) schedulePush();
    } catch (e) {
      if (e.status === 409) {
        const srv = await api('GET', '/api/data');
        return reconcile(srv);
      }
      throw e;
    }
  }

  async function reconcile(srv) {
    const local = S.data;
    if (!srv.data || !srv.rev) {
      // nuvem vazia: envia o que existe aqui
      if (cfg.dirty || hasContent(local)) { cfg.rev = 0; return push(false); }
      return ok();
    }
    if (srv.rev === cfg.rev) {
      if (cfg.dirty) return push(false);
      return ok();
    }
    // a nuvem tem uma versão mais nova
    if (!cfg.dirty || !hasContent(local)) { apply(srv); return ok(); }
    if (JSON.stringify(srv.data) === JSON.stringify(local)) { cfg.rev = srv.rev; cfg.dirty = false; return ok(); }
    conflict(srv); // não bloqueia: a janela de escolha fica aberta e o restante aguarda a decisão
  }

  async function syncNow() {
    if (!Sync.enabled() || conflictOpen) return;
    lastCheck = Date.now();
    setStatus('syncing');
    try {
      const head = await api('GET', '/api/data?since=' + cfg.rev);
      if (head.unchanged) {
        if (cfg.dirty) await push(false);
        else ok();
        return;
      }
      await reconcile(head);
    } catch (e) {
      handleError(e);
    }
  }

  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => exclusive(async () => {
      if (!Sync.enabled() || conflictOpen) return;
      try { await push(false); } catch (e) { handleError(e); }
    }), 1500);
  }

  function conflict(srv) {
    if (conflictOpen) return;
    conflictOpen = true;
    setStatus('conflict', 'Os dados mudaram aqui e em outro dispositivo.');
    return new Promise((resolve) => {
      const when = srv.updatedAt ? new Date(srv.updatedAt).toLocaleString('pt-BR') : '—';
      const m = UI.modal({
        title: `${Icon('alert-triangle', 18)} Conflito de sincronização`,
        body: `<p class="confirm-msg">Você alterou dados <b>neste dispositivo</b> enquanto a <b>nuvem</b> também foi alterada em outro lugar (última alteração na nuvem: ${esc(when)}).</p>
          <p class="confirm-msg">Escolha qual versão manter. A outra é guardada como backup${window.IS_DESKTOP ? ' na pasta de backups' : ' neste navegador'}.</p>
          <div class="conflict-box">
            <div><b>${Icon('cpu', 14)} Este dispositivo</b><small>${esc(countOf(S.data))}</small></div>
            <div><b>${Icon('database', 14)} Nuvem</b><small>${esc(countOf(srv.data))}</small></div>
          </div>`,
        footer: `<button class="btn" data-local>Manter a deste dispositivo</button><button class="btn btn-primary" data-cloud>Usar a da nuvem</button>`,
        onMount(el, modal) {
          const done = async (keepLocal) => {
            modal.close();
            conflictOpen = false;
            const backup = JSON.stringify(keepLocal ? srv.data : S.data);
            if (window.IS_DESKTOP) await window.api.backupNow(backup);
            else { try { localStorage.setItem('fp.conflict-backup', backup); } catch (_) {} }
            try {
              if (keepLocal) await exclusive(() => push(true));
              else { apply(srv); ok(); }
              UI.toast(keepLocal ? 'Versão deste dispositivo enviada para a nuvem.' : 'Dados atualizados com a versão da nuvem.', { type: 'success' });
            } catch (e) { handleError(e); }
            resolve();
          };
          el.querySelector('[data-local]').addEventListener('click', () => done(true));
          el.querySelector('[data-cloud]').addEventListener('click', () => done(false));
        },
        onClose() {
          if (conflictOpen) { conflictOpen = false; setStatus('conflict', 'Conflito pendente: clique para resolver.'); resolve(); }
        },
      });
    });
  }

  const Sync = {
    DEFAULT_URL,
    cfg: () => cfg,
    status: () => status,
    lastError: () => lastError,
    enabled: () => !!(cfg.url && cfg.token),
    isApplying: () => applying,

    // chamado pelo store a cada alteração
    markDirty() {
      if (applying || !Sync.enabled()) return;
      editSeq++;
      cfg.dirty = true;
      persist();
      if (status !== 'conflict') schedulePush();
    },

    syncNow: () => exclusive(syncNow),

    // executa sem marcar alterações (ex.: carregar dados ao abrir o app)
    quiet(fn) {
      const prev = applying;
      applying = true;
      try { return fn(); } finally { applying = prev; }
    },

    async serverStatus(url) {
      const base = (url || cfg.url || '').replace(/\/+$/, '');
      const r = await fetch(base + '/api/status', { cache: 'no-store' });
      if (!r.ok) throw new Error('Endereço não respondeu como o app Finanças Pessoais.');
      return r.json();
    },

    async login(url, password) {
      url = String(url || '').trim().replace(/\/+$/, '');
      if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
      const prev = Object.assign({}, cfg);
      cfg.url = url;
      cfg.token = null;
      try {
        const j = await api('POST', '/api/login', { password });
        cfg.token = j.token;
        cfg.rev = 0;
        cfg.dirty = hasContent(S.data); // primeira conexão: o que já existe aqui conta como alteração
        persist();
      } catch (e) {
        cfg = prev;
        persist();
        throw e;
      }
      await Sync.syncNow();
    },

    logout() {
      cfg.token = null;
      cfg.rev = 0;
      cfg.dirty = false;
      cfg.lastSync = null;
      persist();
      setStatus('off');
    },

    async listCloudBackups() {
      const list = await api('GET', '/api/backups');
      return list.map((b) => ({ name: b.name, size: b.size, mtime: b.mtime, cloud: true }));
    },
    readCloudBackup(name) {
      return api('GET', '/api/backups?date=' + encodeURIComponent(name));
    },

    start() {
      Sync.renderIndicator();
      if (started) return;
      started = true;
      const check = () => {
        if (!Sync.enabled() || conflictOpen || document.hidden) return;
        if (Date.now() - lastCheck < 8000) return;
        Sync.syncNow();
      };
      setInterval(check, POLL_MS);
      window.addEventListener('focus', check);
      document.addEventListener('visibilitychange', check);
      window.addEventListener('online', () => Sync.syncNow());
    },

    // ---------- indicador na barra lateral ----------
    renderIndicator() {
      const el = document.querySelector('#syncStatus');
      if (!el) return;
      const ago = cfg.lastSync ? ` (${relTime(cfg.lastSync)})` : '';
      const map = {
        off: window.IS_DESKTOP ? ['unlink', 'Nuvem desativada', 'muted'] : ['lock', 'Desconectado', 'muted'],
        syncing: ['refresh-cw', 'Sincronizando…', 'muted'],
        ok: ['database', 'Sincronizado' + ago, 'good'],
        offline: ['alert-triangle', cfg.dirty ? 'Offline · alterações guardadas aqui' : 'Offline', 'warn'],
        error: ['alert-triangle', 'Erro ao sincronizar', 'bad'],
        conflict: ['alert-triangle', 'Conflito · clique para resolver', 'bad'],
        auth: ['lock', 'Entre novamente na nuvem', 'bad'],
      };
      const [icon, text, cls] = map[status] || map.off;
      el.className = 'sync-status sync-' + cls;
      el.innerHTML = `<span class="sync-ico ${status === 'syncing' ? 'girando' : ''}">${Icon(icon, 14)}</span><span>${esc(text)}</span>`;
      el.title = lastError || (cfg.url ? 'Nuvem: ' + cfg.url : 'Clique para configurar a sincronização');
    },

    // ---------- tela de login (versão web) ----------
    showLogin(message) {
      return new Promise((resolve) => {
        document.querySelector('#loginScreen')?.remove();
        const wrap = document.createElement('div');
        wrap.id = 'loginScreen';
        wrap.className = 'login-screen';
        wrap.innerHTML = `
          <form class="login-card" autocomplete="on">
            <div class="brand-mark logo-lg">${Icon('wallet', 28)}</div>
            <h1>Finanças Pessoais</h1>
            <p class="muted">Entre com a senha definida na Vercel (APP_PASSWORD).</p>
            ${message ? `<p class="login-msg">${esc(message)}</p>` : ''}
            <input type="text" name="username" autocomplete="username" value="financas" hidden>
            <input type="password" name="password" autocomplete="current-password" placeholder="Senha" required autofocus>
            <button class="btn btn-primary btn-block" type="submit">Entrar</button>
            <p class="login-err" hidden></p>
            <div class="login-setup" hidden></div>
          </form>`;
        document.body.appendChild(wrap);
        const form = wrap.querySelector('form');
        const errEl = wrap.querySelector('.login-err');
        const setup = wrap.querySelector('.login-setup');
        Sync.serverStatus(cfg.url).then((st) => {
          if (st.ready) return;
          setup.hidden = false;
          setup.innerHTML = `<b>Falta configurar a nuvem na Vercel:</b><ul>
            ${st.database ? '' : '<li>Adicione um banco <b>Upstash Redis</b> ao projeto (aba <i>Storage</i>) e faça um novo deploy.</li>'}
            ${st.password ? '' : '<li>Crie a variável de ambiente <b>APP_PASSWORD</b> com a sua senha e faça um novo deploy.</li>'}</ul>`;
        }).catch(() => {});
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = form.querySelector('button');
          btn.disabled = true;
          btn.textContent = 'Entrando…';
          errEl.hidden = true;
          try {
            await Sync.login(cfg.url || location.origin, form.password.value);
            wrap.remove();
            resolve();
          } catch (err) {
            errEl.textContent = err.message;
            errEl.hidden = false;
            btn.disabled = false;
            btn.textContent = 'Entrar';
            form.password.select();
          }
        });
        setTimeout(() => form.password.focus(), 50);
      });
    },
  };

  function relTime(ts) {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return 'agora';
    if (s < 3600) return `há ${Math.round(s / 60)} min`;
    if (s < 86400) return `há ${Math.round(s / 3600)} h`;
    return new Date(ts).toLocaleDateString('pt-BR');
  }
  setInterval(() => status === 'ok' && Sync.renderIndicator(), 30000);

  window.Sync = Sync;
})();
