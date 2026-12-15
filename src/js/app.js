// Aplicação: navegação, tema, atalhos, primeira configuração, dados de demonstração
(function () {
  const { D, M, esc } = U;

  const NAV = [
    { sec: 'Dia a dia' },
    { id: 'dashboard', icon: 'layout-dashboard', label: 'Painel' },
    { id: 'transactions', icon: 'list', label: 'Lançamentos' },
    { id: 'agenda', icon: 'calendar-clock', label: 'Contas a pagar' },
    { sec: 'Dinheiro' },
    { id: 'accounts', icon: 'landmark', label: 'Contas' },
    { id: 'cards', icon: 'credit-card', label: 'Cartões' },
    { id: 'investments', icon: 'trending-up', label: 'Investimentos' },
    { sec: 'Planejamento' },
    { id: 'recurrings', icon: 'repeat', label: 'Fixos e salário' },
    { id: 'budgets', icon: 'target', label: 'Orçamentos' },
    { id: 'goals', icon: 'piggy-bank', label: 'Metas' },
    { sec: 'Análise e ajustes' },
    { id: 'reports', icon: 'bar-chart-3', label: 'Relatórios' },
    { id: 'categories', icon: 'tag', label: 'Categorias' },
    { id: 'settings', icon: 'settings', label: 'Configurações' },
  ];
  const VIEWS = NAV.filter((n) => n.id);
  const shell = () => document.querySelector('.app-shell');
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  const App = {
    current: 'dashboard',
    rendering: false,

    async start() {
      let raw = null;
      try { raw = window.api ? await window.api.load() : null; } catch (e) { console.error(e); }
      const generated = Sync.quiet(() => S.init(raw));
      M.hidden = !!S.data.settings.hideValues;
      App.applyTheme();
      App.buildNav();
      S.on(() => App.render());
      App.bindKeys();
      window.addEventListener('beforeunload', () => S.flushSync());
      // virada do dia com o app aberto: gera recorrências e atualiza
      let lastDay = D.today();
      setInterval(() => {
        if (D.today() !== lastDay) {
          lastDay = D.today();
          S.generateRecurrings();
          App.render();
        }
      }, 60000);
      App.render();
      // nuvem: no navegador é obrigatório entrar; no computador é opcional (Configurações)
      if (!window.IS_DESKTOP && !Sync.enabled()) {
        await Sync.showLogin();
      } else if (Sync.enabled()) {
        await Promise.race([Sync.syncNow(), new Promise((r) => setTimeout(r, 8000))]);
      }
      if (generated) Sync.markDirty();
      Sync.start();
      App.render();
      if (!S.data.settings.onboarded && !S.data.accounts.length && !UI.hasModal()) setTimeout(() => App.onboarding(), 300);
    },

    applyTheme() {
      const t = S.data.settings.theme;
      const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      const theme = dark ? 'dark' : 'light';
      document.documentElement.dataset.theme = theme;
      document.querySelectorAll('[data-tema]').forEach((b) => b.classList.toggle('on', b.dataset.tema === theme));
      const meta = document.querySelector('meta[name=theme-color]');
      if (meta) meta.content = dark ? '#111215' : '#f6f7f9';
    },

    buildNav() {
      const nav = document.querySelector('#nav');
      let n = 0;
      nav.innerHTML = NAV.map((it) => {
        if (it.sec) return `<p class="sb-secao menu-txt">${esc(it.sec)}</p>`;
        n++;
        return `<button class="nav-item" type="button" data-view="${it.id}" title="${it.label}${n < 10 ? ' (Ctrl+' + n + ')' : ''}">
          <span class="nav-item-left">${Icon(it.icon, 17)}<span class="menu-txt">${it.label}</span></span>
          <span class="nav-badge-red" id="badge-${it.id}" hidden></span><span class="nav-badge-dot" id="dot-${it.id}" hidden></span></button>`;
      }).join('');
      nav.addEventListener('click', (e) => {
        const b = e.target.closest('[data-view]');
        if (b) App.go(b.dataset.view);
      });
      UI.iconify(document.querySelector('.app-shell'));
      document.querySelector('#todayPill').textContent = `${D.parse(D.today()).d} de ${D.monthShort[D.parse(D.today()).m - 1]}.`;
      document.querySelector('#quickAdd').addEventListener('click', () => { App.closeMenu(); F.transaction(); });
      document.querySelector('#fab').addEventListener('click', () => F.transaction());
      document.querySelector('#menuBtn').addEventListener('click', () => shell().classList.add('menu-aberto'));
      document.querySelector('#menuFundo').addEventListener('click', App.closeMenu);
      document.querySelector('#sbToggle').addEventListener('click', () => App.setMini(!shell().classList.contains('sidebar-mini')));
      document.querySelector('#syncStatus').addEventListener('click', () => {
        App.closeMenu();
        if (Sync.enabled() && ['conflict', 'error', 'offline'].includes(Sync.status())) Sync.syncNow();
        else App.go('settings');
      });
      document.querySelector('#toggleHide').addEventListener('click', App.toggleHidden);
      document.querySelector('#topSync').addEventListener('click', async () => {
        if (!Sync.enabled()) { App.go('settings'); UI.toast('Conecte a nuvem em Configurações para sincronizar.'); return; }
        await Sync.syncNow();
        UI.toast(Sync.status() === 'ok' ? 'Sincronizado.' : Sync.lastError() || 'Não foi possível sincronizar.', { type: Sync.status() === 'ok' ? 'success' : 'warning' });
      });
      document.querySelector('#topReports').addEventListener('click', () => App.go('reports'));
      document.querySelector('#topSettings').addEventListener('click', () => App.go('settings'));
      document.querySelectorAll('[data-tema]').forEach((b) => b.addEventListener('click', () => {
        S.data.settings.theme = b.dataset.tema;
        App.applyTheme();
        S.commit();
      }));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shell().classList.contains('menu-aberto')) App.closeMenu(); });
      App.setMini(lsGet('menu-mini') === '1');
      // entrada animada do estilo (só no primeiro carregamento)
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        shell().classList.add('entra');
        setTimeout(() => shell().classList.remove('entra'), 1500);
      }
    },

    setMini(mini) {
      shell().classList.toggle('sidebar-mini', mini);
      document.querySelector('.sidebar').classList.toggle('mini', mini);
      const b = document.querySelector('#sbToggle');
      b.classList.toggle('virado', mini);
      b.setAttribute('aria-label', mini ? 'Expandir barra lateral' : 'Recolher barra lateral');
      lsSet('menu-mini', mini ? '1' : '');
      setTimeout(() => window.dispatchEvent(new Event('resize')), 200); // gráficos se ajustam
    },

    toggleHidden() {
      M.hidden = !M.hidden;
      App.render();
    },

    closeMenu() {
      shell().classList.remove('menu-aberto');
    },

    go(view) {
      if (!Views[view]) return;
      App.closeMenu();
      App.current = view;
      window.scrollTo(0, 0);
      App.render();
    },

    async render() {
      if (App.rendering) { App.pending = true; return; }
      App.rendering = true;
      try {
        const v = Views[App.current];
        document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === App.current));
        document.querySelector('#viewTitle').textContent = v.title;
        const hide = document.querySelector('#toggleHide');
        hide.innerHTML = Icon(M.hidden ? 'eye-off' : 'eye', 15);
        hide.title = M.hidden ? 'Mostrar valores (Ctrl+H)' : 'Ocultar valores (Ctrl+H)';
        hide.classList.toggle('on', M.hidden);
        // contador de pendências atrasadas
        const late = S.pendingItems(D.addDays(D.today(), -1)).length;
        for (const id of ['#badge-agenda', '#dot-agenda']) {
          const b = document.querySelector(id);
          b.textContent = late || '';
          b.hidden = !late;
        }
        const dot = document.querySelector('#menuDot');
        dot.textContent = late || '';
        dot.hidden = !late;
        const sb = document.querySelector('#sideBalance');
        sb.innerHTML = S.accounts().length ? `<small>Saldo total</small><b class="${S.totalBalance() < 0 ? 'neg' : ''}">${M.fmt(S.totalBalance())}</b>` : '';
        const el = document.querySelector('#view');
        const scroll = window.scrollY;
        Charts.destroyAll();
        await v.render(el);
        UI.iconify(el);
        window.scrollTo(0, scroll);
      } catch (e) {
        console.error(e);
        document.querySelector('#view').innerHTML = `<div class="empty"><h3>Ops, algo deu errado nesta tela</h3><pre class="err">${esc(e.stack || e.message)}</pre></div>`;
      } finally {
        App.rendering = false;
        if (App.pending) { App.pending = false; App.render(); }
      }
    },

    bindKeys() {
      document.addEventListener('keydown', (e) => {
        const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
        if (e.key === 'Escape' && UI.closeTopModal()) { e.preventDefault(); return; }
        if (!e.ctrlKey) return;
        const k = e.key.toLowerCase();
        if (k === 'n' && !UI.hasModal()) { e.preventDefault(); F.transaction(); }
        else if (k === 'f' && !UI.hasModal()) {
          e.preventDefault();
          if (App.current !== 'transactions') App.go('transactions');
          setTimeout(() => Views.transactions.focusSearch(), 50);
        } else if (k === 'z' && !typing && !UI.hasModal()) {
          e.preventDefault();
          const l = S.undo();
          UI.toast(l ? `Desfeito: ${l}` : 'Nada para desfazer.');
        } else if (k === 'h') { e.preventDefault(); App.toggleHidden(); }
        else if (/^[1-9]$/.test(e.key) && !UI.hasModal()) {
          e.preventDefault();
          const n = VIEWS[Number(e.key) - 1];
          if (n) App.go(n.id);
        }
      });
    },

    // ---------- primeira configuração ----------
    onboarding() {
      UI.modal({
        title: 'Bem-vindo(a) ao Finanças Pessoais 👋', wide: true,
        body: `<form class="form" id="onbForm">
          <p class="muted">Responda só o essencial — tudo pode ser alterado depois. Seus dados ficam apenas neste computador.</p>
          <div class="field"><label>Como você quer ser chamado?</label><input name="userName" placeholder="Seu nome"></div>
          <h4>🏦 Sua conta principal</h4>
          <div class="grid-2">
            <div class="field"><label>Nome da conta</label><input name="accName" value="Conta corrente" placeholder="Ex.: Nubank, Itaú"></div>
            <div class="field"><label>Saldo atual</label>${F.moneyInput('accBal', '')}</div>
          </div>
          <h4>💼 Salário (opcional)</h4>
          <div class="grid-2">
            <div class="field"><label>Valor líquido mensal</label>${F.moneyInput('salary', '')}</div>
            <div class="field"><label>Dia do pagamento</label><input type="number" name="salaryDay" min="1" max="31" value="5"></div>
          </div>
          <h4>💳 Cartão de crédito (opcional)</h4>
          <div class="grid-4">
            <div class="field"><label>Nome</label><input name="cardName" placeholder="Ex.: Nubank"></div>
            <div class="field"><label>Limite</label>${F.moneyInput('cardLimit', '')}</div>
            <div class="field"><label>Fechamento (dia)</label><input type="number" name="closing" min="1" max="31" value="3"></div>
            <div class="field"><label>Vencimento (dia)</label><input type="number" name="due" min="1" max="31" value="10"></div>
          </div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-skip>Pular</button><button class="btn btn-ghost" data-demo>Ver demonstração</button><button class="btn btn-primary" data-ok>Começar</button>`,
        onMount(el, m) {
          const done = () => { S.data.settings.onboarded = true; S.commit(); };
          el.querySelector('[data-skip]').addEventListener('click', () => { done(); m.close(); });
          el.querySelector('[data-demo]').addEventListener('click', () => { m.close(); App.loadDemo(true); });
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(el.querySelector('#onbForm'));
            S.data.settings.userName = d.userName.trim();
            const acc = S.saveAccount({ name: d.accName.trim() || 'Conta corrente', type: 'corrente', initialBalance: M.parse(d.accBal), color: S.PALETTE[0], includeInTotal: true });
            S.saveAccount({ name: 'Carteira', type: 'carteira', initialBalance: 0, color: S.PALETTE[2], includeInTotal: true });
            const sal = M.parse(d.salary);
            if (sal > 0) {
              const day = Number(d.salaryDay) || 5;
              const today = D.today();
              let start = D.make(D.parse(today).y, D.parse(today).m, day);
              if (start < today) start = D.addMonths(start, 1, day);
              S.saveRecurring({ type: 'income', description: 'Salário', amount: sal, categoryId: 'c_i0', accountId: acc.id, cardId: null, frequency: 'monthly', day, startDate: start, endDate: null, autoPaid: true });
            }
            if (d.cardName.trim()) {
              S.saveCard({ name: d.cardName.trim(), limit: M.parse(d.cardLimit), closingDay: d.closing, dueDay: d.due, paymentAccountId: acc.id, color: S.PALETTE[6], brand: 'mastercard' });
            }
            done();
            m.close();
            UI.toast('Tudo pronto! Use o botão "+ Novo lançamento" (Ctrl+N) para registrar entradas e saídas.', { type: 'success', timeout: 6000 });
          });
        },
      });
    },

    async loadDemo(skipConfirm) {
      if (!skipConfirm && (S.data.transactions.length || S.data.accounts.length)) {
        const ok = await UI.confirm({ title: 'Dados de demonstração', danger: true, okLabel: 'Substituir pelos dados de exemplo',
          message: 'Os dados atuais serão substituídos por dados fictícios (um backup é criado antes; você também pode usar Ctrl+Z).' });
        if (!ok) return;
        if (window.api) await window.api.backupNow(JSON.stringify(S.data));
      }
      S.replaceAll(Demo.build());
      App.applyTheme();
      UI.toast('Dados de demonstração carregados. Para recomeçar do zero: Configurações → Apagar todos os dados.', { type: 'success', timeout: 7000 });
    },
  };

  // ---------- gerador de dados de exemplo ----------
  const Demo = {
    build() {
      let seed = 42;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const between = (a, b) => M.round(a + rnd() * (b - a));
      const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
      const today = D.today();
      const cur = D.month(today);
      const startMonth = D.addMonth(cur, -7);

      const prevData = S.data;
      S.silent = true;
      try {
        return Demo._build(prevData, { rnd, between, pick, today, cur, startMonth });
      } finally {
        S.data = prevData;
        S.reindex();
        S.silent = false;
      }
    },
    _build(prevData, { rnd, between, pick, today, cur, startMonth }) {
      S.init(null);
      const s = S.data;
      s.settings.onboarded = true;
      s.settings.userName = prevData.settings.userName || 'Você';
      s.settings.theme = prevData.settings.theme || 'dark';
      const acc = S.saveAccount({ name: 'Nubank', type: 'corrente', initialBalance: 9000, color: S.PALETTE[6], includeInTotal: true });
      const wallet = S.saveAccount({ name: 'Carteira', type: 'carteira', initialBalance: 180, color: S.PALETTE[2], includeInTotal: true });
      const sav = S.saveAccount({ name: 'Reserva (CDB)', type: 'investimento', initialBalance: 12000, color: S.PALETTE[0], includeInTotal: true });
      const c1 = S.saveCard({ name: 'Nubank', limit: 7500, closingDay: 3, dueDay: 10, paymentAccountId: acc.id, color: S.PALETTE[6], brand: 'mastercard' });
      const c2 = S.saveCard({ name: 'Inter', limit: 3000, closingDay: 25, dueDay: 5, paymentAccountId: acc.id, color: S.PALETTE[1], brand: 'visa' });
      const start = D.monthStart(startMonth);
      const rec = (o) => S.saveRecurring(Object.assign({ endDate: null, cardId: null, accountId: acc.id, frequency: 'monthly', startDate: start }, o));
      rec({ type: 'income', description: 'Salário', amount: 6800, categoryId: 'c_i0', day: 5, autoPaid: true });
      rec({ type: 'expense', description: 'Aluguel', amount: 1850, categoryId: 'c_e2', day: 10, autoPaid: false });
      rec({ type: 'expense', description: 'Internet fibra', amount: 119.9, categoryId: 'c_e8', day: 15, autoPaid: false });
      rec({ type: 'expense', description: 'Plano de celular', amount: 59.9, categoryId: 'c_e8', day: 20, autoPaid: false });
      rec({ type: 'expense', description: 'Academia', amount: 99.9, categoryId: 'c_e4', day: 7, autoPaid: false });
      rec({ type: 'expense', description: 'Netflix', amount: 44.9, categoryId: 'c_e9', day: 12, cardId: c1.id, accountId: null });
      rec({ type: 'expense', description: 'Spotify', amount: 21.9, categoryId: 'c_e9', day: 18, cardId: c1.id, accountId: null });

      const add = (o) => {
        const t = Object.assign({ id: U.uid(), toAccountId: null, notes: '', tags: [], createdAt: Date.now(), paid: true, cardId: null, accountId: acc.id }, o);
        if (t.cardId) { t.accountId = null; t.invoice = S.invoiceFor(S.card(t.cardId), t.date); }
        s.transactions.push(t);
      };
      for (let d = start; d <= D.addDays(today, -1); d = D.addDays(d, 1)) {
        const wd = D.weekday(d);
        const day = D.parse(d).d;
        if (wd === 6 || (wd === 3 && rnd() < 0.5)) add({ type: 'expense', description: pick(['Supermercado Pão de Açúcar', 'Assaí Atacadista', 'Carrefour', 'Hortifruti']), amount: between(120, 480), date: d, categoryId: 'c_e1', cardId: rnd() < 0.6 ? c1.id : null });
        if (rnd() < 0.32) add({ type: 'expense', description: pick(['iFood', 'Restaurante', 'Padaria', 'Lanchonete', 'Café']), amount: between(18, 95), date: d, categoryId: 'c_e0', cardId: rnd() < 0.7 ? c1.id : null });
        if (rnd() < 0.22) add({ type: 'expense', description: pick(['Uber', '99', 'Combustível', 'Estacionamento']), amount: between(15, 180), date: d, categoryId: 'c_e3', cardId: rnd() < 0.5 ? c2.id : null });
        if ((wd === 5 || wd === 6) && rnd() < 0.35) add({ type: 'expense', description: pick(['Cinema', 'Bar com amigos', 'Show', 'Passeio']), amount: between(40, 220), date: d, categoryId: 'c_e6', cardId: rnd() < 0.5 ? c1.id : null });
        if (rnd() < 0.06) add({ type: 'expense', description: pick(['Farmácia', 'Consulta', 'Exame']), amount: between(25, 260), date: d, categoryId: 'c_e4', cardId: c2.id });
        if (rnd() < 0.06) add({ type: 'expense', description: pick(['Amazon', 'Mercado Livre', 'Shopee', 'Renner']), amount: between(40, 350), date: d, categoryId: pick(['c_e7', 'c_e10']), cardId: pick([c1.id, c2.id]) });
        if (rnd() < 0.04) add({ type: 'expense', description: pick(['Pet shop', 'Ração']), amount: between(60, 180), date: d, categoryId: 'c_e11', accountId: wallet.id });
        if (day === 22) add({ type: 'expense', description: 'Conta de luz', amount: between(140, 260), date: d, categoryId: 'c_e8' });
        if (day === 23) add({ type: 'expense', description: 'Conta de água', amount: between(60, 110), date: d, categoryId: 'c_e8' });
        if (day === 14 && rnd() < 0.6) add({ type: 'income', description: 'Freelance — site', amount: between(600, 1800), date: d, categoryId: 'c_i1' });
        if (day === 28) add({ type: 'income', description: 'Rendimento CDB', amount: between(95, 130), date: d, categoryId: 'c_i2', accountId: sav.id });
        if (day === 6) add({ type: 'transfer', description: 'Guardar na reserva', amount: 500, date: d, categoryId: null, accountId: acc.id, toAccountId: sav.id });
        if (day === 2 && rnd() < 0.7) add({ type: 'transfer', description: 'Saque', amount: 200, date: d, categoryId: null, accountId: acc.id, toAccountId: wallet.id });
      }
      // compras parceladas
      S.addTransaction({ type: 'expense', description: 'Notebook', amount: 4800, date: D.addDays(D.monthStart(D.addMonth(cur, -4)), 11), categoryId: 'c_e7', cardId: c1.id, installments: 10, installmentMode: 'total' });
      S.addTransaction({ type: 'expense', description: 'Geladeira', amount: 3290, date: D.addDays(D.monthStart(D.addMonth(cur, -2)), 17), categoryId: 'c_e2', cardId: c2.id, installments: 6, installmentMode: 'total' });
      S.addTransaction({ type: 'expense', description: 'Passagens aéreas', amount: 1640, date: D.addDays(D.monthStart(D.addMonth(cur, -1)), 8), categoryId: 'c_e12', cardId: c1.id, installments: 4, installmentMode: 'total', tags: ['viagem'] });
      // marca como pagos os fixos antigos (deixa 1 atrasado)
      let leftLate = false;
      for (const t of s.transactions) {
        if (!t.paid && t.date < today) {
          if (!leftLate && t.description === 'Plano de celular' && D.diffDays(t.date, today) < 30) { leftLate = true; continue; }
          t.paid = true;
        }
      }
      // pagamentos de faturas vencidas
      for (const c of [c1, c2]) {
        for (const inv of S.cardInvoices(c.id)) {
          const info = S.invoiceInfo(c.id, inv);
          if (info.due < today && info.total > 0) S.payInvoice({ cardId: c.id, inv, accountId: acc.id, amount: info.total, date: info.due, paid: true });
        }
      }
      s.budgets = [
        { id: U.uid(), categoryId: 'c_e0', amount: 600 },
        { id: U.uid(), categoryId: 'c_e1', amount: 1400 },
        { id: U.uid(), categoryId: 'c_e3', amount: 450 },
        { id: U.uid(), categoryId: 'c_e6', amount: 350 },
        { id: U.uid(), categoryId: null, amount: 6000 },
      ];
      s.goals = [
        { id: U.uid(), name: 'Reserva de emergência', target: 30000, deadline: D.addMonths(today, 18), icon: '🐷', color: S.PALETTE[0], createdAt: start, deposits: [] },
        { id: U.uid(), name: 'Viagem para o Nordeste', target: 6000, deadline: D.addMonths(today, 7), icon: '🏖️', color: S.PALETTE[1], createdAt: start, deposits: [] },
      ];
      for (let i = 7; i >= 1; i--) {
        s.goals[0].deposits.push({ id: U.uid(), amount: 500, date: D.addMonths(D.make(...cur.split('-').map(Number), 6), -i), note: 'Mensal' });
        if (i <= 4) s.goals[1].deposits.push({ id: U.uid(), amount: between(300, 600), date: D.addMonths(D.make(...cur.split('-').map(Number), 8), -i), note: '' });
      }
      s.goals[0].deposits.unshift({ id: U.uid(), amount: 8500, date: start, note: 'Saldo inicial' });

      // investimentos de exemplo
      const mk = (o) => S.saveInvestment(o);
      const renda = mk({ type: 'tesouro', title: 'Tesouro Renda+ Aposentadoria Extra', year: '2050', name: 'Tesouro Renda+ Aposentadoria Extra 2050', institution: 'Tesouro Direto', rate: 'IPCA + 6,90% a.a.', maturity: '2069-12-15', notes: 'Aposentadoria' });
      const selic = mk({ type: 'tesouro', title: 'Tesouro Selic', year: '2029', name: 'Tesouro Selic 2029', institution: 'Tesouro Direto', rate: 'Selic + 0,07%', maturity: '2029-03-01' });
      const cdb = mk({ type: 'rendafixa', name: 'CDB Liquidez Diária', institution: 'Banco Inter', rate: '100% do CDI' });
      const fii = mk({ type: 'fii', name: 'FII Logística (exemplo)', institution: 'Corretora XP' });
      let pu = 610;
      let val = 0;
      for (let i = 7; i >= 0; i--) {
        const d = D.addMonths(D.make(...cur.split('-').map(Number), 6), -i);
        if (d > today) continue;
        pu = M.round(pu * (1 + (rnd() - 0.35) * 0.03));
        const q = M.round((150 / pu) * 100) / 100;
        S.addMovement(renda.id, { kind: 'buy', date: d, amount: 150, quantity: q, unitPrice: pu, note: 'Aporte mensal' }, acc.id);
        val = S.invStats(renda).qty * pu;
        S.addMovement(renda.id, { kind: 'value', date: d, amount: M.round(val), unitPrice: pu });
      }
      S.addMovement(selic.id, { kind: 'buy', date: start, amount: 5000, quantity: 0.31, unitPrice: 16129, note: 'Posição inicial' });
      S.addMovement(selic.id, { kind: 'value', date: D.addDays(today, -6), amount: 5000 * Math.pow(1.0115, 7) });
      S.addMovement(cdb.id, { kind: 'buy', date: D.addMonths(start, 2), amount: 3000, note: '' }, acc.id);
      S.addMovement(cdb.id, { kind: 'buy', date: D.addMonths(start, 5), amount: 1000, note: '' }, acc.id);
      S.addMovement(cdb.id, { kind: 'value', date: D.addDays(today, -6), amount: 4198.37 });
      S.addMovement(fii.id, { kind: 'buy', date: D.addMonths(start, 1), amount: 1612, quantity: 10, unitPrice: 161.2 });
      for (let i = 2; i <= 6; i++) S.addMovement(fii.id, { kind: 'income', date: D.addMonths(D.make(...D.month(start).split('-').map(Number), 15), i), amount: 11 }, acc.id);
      S.addMovement(fii.id, { kind: 'value', date: D.addDays(today, -50), amount: 1554, unitPrice: 155.4 });
      return JSON.parse(JSON.stringify(s));
    },
  };

  window.App = App;
  window.Demo = Demo;
  document.addEventListener('DOMContentLoaded', App.start);
})();
