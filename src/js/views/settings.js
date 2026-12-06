// Configurações, backup, importação/exportação
(function () {
  const { D, M, esc, toCSV } = U;
  window.Views = window.Views || {};

  Views.settings = {
    title: 'Configurações',
    async render(el) {
      const s = S.data.settings;
      const info = window.api ? await window.api.info() : { version: '-', dataFile: '-', backupDir: '-' };
      const backups = window.api ? await window.api.listBackups() : [];
      const n = S.data.transactions.length;
      el.innerHTML = `
        <div class="grid-2-panels">
          <section class="panel">
            <div class="panel-head"><h3>Preferências</h3></div>
            <form class="form" id="prefForm">
              <div class="field"><label>Seu nome</label><input name="userName" value="${esc(s.userName)}" placeholder="Como quer ser chamado"></div>
              <div class="grid-2">
                <div class="field"><label>Tema</label><select name="theme">
                  <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Escuro</option>
                  <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Claro</option>
                  <option value="system" ${s.theme === 'system' ? 'selected' : ''}>Seguir o sistema</option></select></div>
                <div class="field"><label>Semana começa em</label><select name="weekStart">
                  <option value="0" ${s.weekStart == 0 ? 'selected' : ''}>Domingo</option>
                  <option value="1" ${s.weekStart == 1 ? 'selected' : ''}>Segunda-feira</option></select></div>
              </div>
              <div class="field"><label>Avisar sobre vencimentos com antecedência de</label><select name="alertDays">
                ${[3, 5, 7, 10, 15].map((d) => `<option value="${d}" ${s.alertDays == d ? 'selected' : ''}>${d} dias</option>`).join('')}</select></div>
              <label class="check-row"><input type="checkbox" name="hideValues" ${s.hideValues ? 'checked' : ''}> <span>Ocultar valores ao abrir o app (privacidade)</span></label>
            </form>
          </section>

          <section class="panel">
            <div class="panel-head"><h3>Seus dados</h3></div>
            <p class="muted small">Tudo fica salvo apenas neste computador, sem internet. Um backup automático é feito a cada dia (os últimos 30 são mantidos).</p>
            <div class="kv"><span>Arquivo de dados</span><code>${esc(info.dataFile)}</code></div>
            <div class="kv"><span>Pasta de backups</span><code>${esc(info.backupDir)}</code></div>
            <div class="kv"><span>Registros</span><b>${n} lançamentos · ${S.data.accounts.length} contas · ${S.data.cards.length} cartões</b></div>
            <div class="btn-wrap">
              <button class="btn" id="openFolder">📂 Abrir pasta de dados</button>
              <button class="btn" id="backupNow">💾 Fazer backup agora</button>
              <button class="btn" id="exportJson">⬇ Exportar backup (.json)</button>
              <button class="btn" id="importJson">⬆ Restaurar de arquivo (.json)</button>
              <button class="btn" id="exportCsv">⬇ Exportar todos os lançamentos (.csv)</button>
              <button class="btn" id="importCsv">⬆ Importar extrato bancário (.csv)</button>
            </div>
          </section>

          <section class="panel">
            <div class="panel-head"><h3>Backups automáticos</h3></div>
            ${backups.length ? `<ul class="list">${backups.slice(0, 10).map((b) => `<li class="li"><div class="li-main"><b>${esc(b.name)}</b><small>${new Date(b.mtime).toLocaleString('pt-BR')} · ${(b.size / 1024).toFixed(0)} KB</small></div><button class="btn btn-xs" data-restore="${esc(b.name)}">Restaurar</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum backup ainda.</p>'}
          </section>

          <section class="panel">
            <div class="panel-head"><h3>Atalhos de teclado</h3></div>
            <table class="table table-sm"><tbody>
              <tr><td><kbd>Ctrl</kbd>+<kbd>N</kbd></td><td>Novo lançamento</td></tr>
              <tr><td><kbd>Ctrl</kbd>+<kbd>F</kbd></td><td>Buscar lançamentos</td></tr>
              <tr><td><kbd>Ctrl</kbd>+<kbd>Z</kbd></td><td>Desfazer última exclusão/edição</td></tr>
              <tr><td><kbd>Ctrl</kbd>+<kbd>H</kbd></td><td>Mostrar/ocultar valores</td></tr>
              <tr><td><kbd>Ctrl</kbd>+<kbd>1</kbd>…<kbd>9</kbd></td><td>Navegar entre as telas</td></tr>
              <tr><td><kbd>Ctrl</kbd>+<kbd>+</kbd> / <kbd>-</kbd> / <kbd>0</kbd></td><td>Zoom</td></tr>
              <tr><td><kbd>F11</kbd></td><td>Tela cheia</td></tr>
              <tr><td><kbd>Esc</kbd></td><td>Fechar janela aberta</td></tr>
            </tbody></table>
          </section>

          <section class="panel">
            <div class="panel-head"><h3>Zona de perigo</h3></div>
            <div class="btn-wrap">
              <button class="btn" id="demo">🧪 Carregar dados de demonstração</button>
              <button class="btn btn-danger" id="wipe">Apagar todos os dados</button>
            </div>
            <p class="muted small">Antes de apagar ou carregar a demonstração, um backup é criado automaticamente.</p>
          </section>

          <section class="panel">
            <div class="panel-head"><h3>Sobre</h3></div>
            <p><b>Finanças Pessoais</b> versão ${esc(info.version)}</p>
            <p class="muted small">Aplicativo offline de gestão financeira pessoal. Electron ${esc(info.electron || '')}.</p>
          </section>
        </div>`;

      const form = el.querySelector('#prefForm');
      form.addEventListener('change', () => {
        const d = UI.formData(form);
        Object.assign(s, { userName: d.userName.trim(), theme: d.theme, weekStart: Number(d.weekStart), alertDays: Number(d.alertDays), hideValues: d.hideValues });
        App.applyTheme();
        S.commit();
      });
      const backup = async () => window.api.backupNow(JSON.stringify(S.data));
      el.querySelector('#openFolder').addEventListener('click', () => window.api.openDataFolder());
      el.querySelector('#backupNow').addEventListener('click', async () => { const p = await backup(); UI.toast(p ? 'Backup criado.' : 'Falha no backup.', { type: p ? 'success' : 'error' }); App.render(); });
      el.querySelector('#exportJson').addEventListener('click', async () => {
        const p = await window.api.exportText(JSON.stringify(S.data, null, 2), `financas-backup-${D.today()}.json`, [{ name: 'JSON', extensions: ['json'] }]);
        if (p) UI.toast('Backup exportado.', { type: 'success' });
      });
      el.querySelector('#importJson').addEventListener('click', async () => {
        const f = await window.api.importText([{ name: 'JSON', extensions: ['json'] }]);
        if (!f) return;
        let data;
        try { data = JSON.parse(f.content); } catch (e) { UI.toast('Arquivo inválido.', { type: 'error' }); return; }
        if (!data || !Array.isArray(data.transactions)) { UI.toast('Este arquivo não parece ser um backup do app.', { type: 'error' }); return; }
        if (!(await UI.confirm({ title: 'Restaurar backup', danger: true, okLabel: 'Substituir dados', message: `Isso substituirá todos os dados atuais por ${data.transactions.length} lançamentos do arquivo. Um backup dos dados atuais será feito antes.` }))) return;
        await backup();
        S.replaceAll(data);
        App.applyTheme();
        UI.toast('Dados restaurados.', { type: 'success' });
      });
      el.querySelector('#exportCsv').addEventListener('click', () => Views.exportCSV([...S.data.transactions].sort((a, b) => (a.date < b.date ? -1 : 1))));
      el.querySelector('#importCsv').addEventListener('click', () => Views.importCSV());
      el.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await UI.confirm({ title: 'Restaurar backup', danger: true, okLabel: 'Restaurar', message: `Restaurar <b>${esc(b.dataset.restore)}</b>? Os dados atuais serão substituídos (um backup deles é feito antes).` }))) return;
        await backup();
        const data = await window.api.readBackup(b.dataset.restore);
        S.replaceAll(data);
        App.applyTheme();
        UI.toast('Backup restaurado.', { type: 'success', action: () => S.undo() });
      }));
      el.querySelector('#demo').addEventListener('click', () => App.loadDemo());
      el.querySelector('#wipe').addEventListener('click', async () => {
        if (!(await UI.confirm({ title: 'Apagar tudo', danger: true, okLabel: 'Apagar tudo', message: 'Todos os lançamentos, contas, cartões, metas e orçamentos serão apagados. Um backup é criado antes. Continuar?' }))) return;
        await backup();
        S.resetAll();
        UI.toast('Dados apagados.', { action: () => S.undo() });
      });
    },
  };
})();
