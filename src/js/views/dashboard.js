// Painel inicial
(function () {
  const { D, M, esc } = U;
  const state = { month: null };

  function greeting() {
    const h = new Date().getHours();
    const name = S.data.settings.userName ? ', ' + esc(S.data.settings.userName.split(' ')[0]) : '';
    return (h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') + name;
  }

  function delta(cur, prev, goodWhenUp) {
    if (!prev) return '';
    const r = (cur - prev) / Math.abs(prev);
    if (!isFinite(r) || Math.abs(r) < 0.0005) return `<span class="delta">= mês anterior</span>`;
    const up = r > 0;
    const good = goodWhenUp ? up : !up;
    return `<span class="delta ${good ? 'delta-good' : 'delta-bad'}">${up ? '▲' : '▼'} ${M.pct(Math.abs(r))} vs mês anterior</span>`;
  }

  window.Views = window.Views || {};
  Views.dashboard = {
    title: 'Painel',
    render(el) {
      const today = D.today();
      const ym = state.month || D.month(today);
      const isCurrent = ym === D.month(today);
      const start = D.monthStart(ym), end = D.monthEnd(ym);
      const sm = S.summary(start, end);
      const prev = S.summary(D.monthStart(D.addMonth(ym, -1)), D.monthEnd(D.addMonth(ym, -1)));
      const balance = S.totalBalance();
      const proj = S.balanceProjection(ym);
      const projEnd = proj[proj.length - 1]?.balance ?? balance;
      const cards = S.cards();
      const invTotal = M.round(cards.reduce((s, c) => s + S.invoiceInfo(c.id, S.currentInvoice(c)).total, 0));
      const alerts = S.alerts();
      const pending = S.pendingItems(D.addDays(today, 30)).slice(0, 7);
      const recent = [...S.data.transactions].filter((t) => t.date <= today).sort((a, b) => (b.date + b.createdAt > a.date + a.createdAt ? 1 : -1)).slice(0, 8);
      const folded = Charts.foldCategories(sm.byCatE, 6);
      const budgets = S.budgetStatus(ym).slice(0, 5);
      const goals = S.data.goals.slice(0, 3);
      const pf = S.investments().length ? S.portfolio() : null;

      if (!S.accounts().length && !S.data.transactions.length) {
        el.innerHTML = `<div class="welcome-hero">
          <h2>${greeting()} 👋</h2>
          <p>Vamos começar? Cadastre sua primeira conta, seu salário e seus cartões. Tudo fica salvo apenas no seu computador.</p>
          <div class="row-inline">
            <button class="btn btn-primary" id="startOnb">Configurar agora</button>
            <button class="btn btn-ghost" id="loadDemo">Ver com dados de exemplo</button>
          </div></div>`;
        el.querySelector('#startOnb').addEventListener('click', () => App.onboarding());
        el.querySelector('#loadDemo').addEventListener('click', () => App.loadDemo());
        return;
      }

      el.innerHTML = `
        <div class="page-head">
          <div><h2 class="hello">${greeting()}</h2><p class="muted">${esc(D.fmtLong(today))}</p></div>
          ${UI.monthNav(ym)}
        </div>

        ${alerts.length ? `<div class="alerts">${alerts.map((a) => `<button class="alert alert-${a.level}" data-go="${a.view}"><span>${a.icon}</span>${esc(a.text)}</button>`).join('')}</div>` : ''}

        <div class="kpis">
          <div class="kpi kpi-hero">
            <div class="kpi-label">Saldo em contas</div>
            <div class="kpi-value ${balance < 0 ? 'neg' : ''}">${M.fmt(balance)}</div>
            <div class="kpi-sub">Previsto p/ fim de ${D.monthShort[Number(ym.slice(5)) - 1]}: <b class="${projEnd < 0 ? 'neg' : ''}">${M.fmt(projEnd)}</b></div>
          </div>
          <div class="kpi">
            <div class="kpi-label"><span class="dot" style="--c:var(--c-income)"></span>Receitas do mês</div>
            <div class="kpi-value">${M.fmt(sm.income)}</div>
            <div class="kpi-sub">Recebido ${M.fmt(sm.incomePaid)}${sm.incomePending > 0 ? ` · a receber ${M.fmt(sm.incomePending)}` : ''}</div>
            ${delta(sm.income, prev.income, true)}
          </div>
          <div class="kpi">
            <div class="kpi-label"><span class="dot" style="--c:var(--c-expense)"></span>Despesas do mês</div>
            <div class="kpi-value">${M.fmt(sm.expense)}</div>
            <div class="kpi-sub">Pago ${M.fmt(sm.expensePaid)}${sm.expensePending > 0 ? ` · a pagar ${M.fmt(sm.expensePending)}` : ''}</div>
            ${delta(sm.expense, prev.expense, false)}
          </div>
          <div class="kpi">
            <div class="kpi-label">Resultado do mês</div>
            <div class="kpi-value ${sm.net < 0 ? 'neg' : 'pos'}">${M.fmt(sm.net, { sign: true })}</div>
            <div class="kpi-sub">${sm.income > 0 ? `Você ${sm.net >= 0 ? 'poupou' : 'gastou além de'} ${M.pct(Math.abs(sm.net) / sm.income)} da renda` : 'Sem receitas no mês'}</div>
          </div>
          ${pf ? `<div class="kpi kpi-click" data-go="investments">
            <div class="kpi-label">📈 Investimentos</div>
            <div class="kpi-value">${M.fmt(pf.total)}</div>
            <div class="kpi-sub">Rendimento <b class="${pf.gain < 0 ? 'neg' : 'pos'}">${M.fmt(pf.gain, { sign: true })}</b>${pf.invested > 0 ? ` (${M.pct(pf.gainPct)})` : ''}</div>
            <div class="kpi-sub">Patrimônio total: <b>${M.fmt(balance + pf.total)}</b></div>
          </div>` : ''}
          ${cards.length ? `<div class="kpi kpi-click" data-go="cards">
            <div class="kpi-label">💳 Faturas atuais</div>
            <div class="kpi-value">${M.fmt(invTotal)}</div>
            <div class="kpi-sub">${cards.length} ${cards.length > 1 ? 'cartões' : 'cartão'} · limite livre ${M.fmt(cards.reduce((s, c) => s + Math.max(0, c.limit - S.cardUsed(c.id)), 0))}</div>
          </div>` : ''}
        </div>

        <div class="grid-dash">
          <section class="panel span-2 panel-fill">
            <div class="panel-head"><h3>Receitas × despesas · últimos 12 meses</h3><button class="link" data-go="reports">Relatórios →</button></div>
            <div class="chart-box h-260"><canvas id="chFlow"></canvas></div>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>Despesas por categoria</h3><span class="muted small">${esc(D.fmtMonth(ym))}</span></div>
            ${folded.length ? `<div class="donut-wrap"><div class="chart-box h-180"><canvas id="chCat"></canvas>
              <div class="donut-center"><small>Total</small><b>${M.fmt(sm.expense)}</b></div></div>
              <ul class="legend-list">${folded.map((f) => `<li><span class="sw" style="--c:${f.color}"></span><span class="ll-name">${esc(f.icon)} ${esc(f.label)}</span><span class="ll-val">${M.fmt(f.value)}</span><span class="ll-pct">${M.pct(sm.expense ? f.value / sm.expense : 0)}</span></li>`).join('')}</ul></div>`
              : UI.empty('🧾', 'Sem despesas no mês', '')}
          </section>

          <section class="panel span-2 panel-fill">
            <div class="panel-head"><h3>Saldo ${isCurrent ? 'realizado e previsto' : ''} · ${esc(D.fmtMonth(ym))}</h3><span class="muted small">${isCurrent ? 'tracejado = previsão com contas pendentes e faturas' : ''}</span></div>
            <div class="chart-box h-220"><canvas id="chProj"></canvas></div>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>Próximos vencimentos</h3><button class="link" data-go="agenda">Ver todos →</button></div>
            ${pending.length ? `<ul class="list">${pending.map((p) => itemPending(p, today)).join('')}</ul>` : UI.empty('✅', 'Nada pendente', 'Nenhuma conta nos próximos 30 dias.')}
          </section>

          <section class="panel">
            <div class="panel-head"><h3>Contas</h3><button class="link" data-go="accounts">Gerenciar →</button></div>
            <ul class="list">${S.accounts().map((a) => `<li class="li"><span class="sw-lg" style="--c:${a.color}"></span><div class="li-main"><b>${esc(a.name)}</b><small>${esc(S.ACCOUNT_TYPES[a.type] || '')}</small></div>${UI.money(S.accountBalance(a.id), S.accountBalance(a.id) < 0 ? 'neg' : '')}</li>`).join('')}</ul>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>Últimos lançamentos</h3><button class="link" data-go="transactions">Ver todos →</button></div>
            ${recent.length ? `<ul class="list">${recent.map((t) => `<li class="li li-click" data-edit="${t.id}">${t.investmentId && t.type === 'transfer' ? '<span class="cat-dot" style="--c:#2a78d6">📈</span>' : t.type === 'transfer' || t.type === 'cardpay' ? '<span class="cat-dot" style="--c:#898781">⇄</span>' : UI.catBadge(t.categoryId)}<div class="li-main"><b>${esc(t.description)}</b><small>${D.fmtShort(t.date)} · ${esc(S.sourceLabel(t))}</small></div>${UI.signed(t)}</li>`).join('')}</ul>` : UI.empty('📝', 'Sem lançamentos', '')}
          </section>
          <section class="panel">
            ${cards.length ? `<div class="panel-head"><h3>Cartões</h3><button class="link" data-go="cards">Faturas →</button></div>
            <ul class="list">${cards.map((c) => {
              const inv = S.invoiceInfo(c.id, S.currentInvoice(c));
              const used = S.cardUsed(c.id);
              return `<li class="li li-col"><div class="li-row"><span class="sw-lg" style="--c:${c.color}"></span><div class="li-main"><b>${esc(c.name)}</b><small>Fatura ${D.fmtMonth(inv.inv, true)} · fecha ${D.fmtShort(inv.closing)} · vence ${D.fmtShort(inv.due)}</small></div>${UI.money(inv.total)}</div>
                ${c.limit ? `${UI.progress(used / c.limit)}<small class="muted">${M.fmt(used)} de ${M.fmt(c.limit)} usados</small>` : ''}</li>`;
            }).join('')}</ul>` : ''}
            ${budgets.length ? `<div class="panel-head ${cards.length ? 'mt' : ''}"><h3>Orçamentos</h3><button class="link" data-go="budgets">Ver →</button></div>
            <ul class="list">${budgets.map((b) => `<li class="li li-col"><div class="li-row"><div class="li-main"><b>${b.cat ? esc(b.cat.icon + ' ' + b.cat.name) : '🧮 Geral'}</b></div><small>${M.fmt(b.spent)} / ${M.fmt(b.amount)}</small></div>${UI.progress(b.ratio)}</li>`).join('')}</ul>` : ''}
            ${!cards.length && !budgets.length ? `<div class="panel-head"><h3>Metas</h3><button class="link" data-go="goals">Ver →</button></div>
              ${goals.length ? `<ul class="list">${goals.map((g) => { const s = S.goalSaved(g); return `<li class="li li-col"><div class="li-row"><div class="li-main"><b>${esc(g.icon + ' ' + g.name)}</b></div><small>${M.fmt(s)} / ${M.fmt(g.target)}</small></div>${UI.progress(s / g.target, { status: 'good' })}</li>`; }).join('')}</ul>` : UI.empty('🐷', 'Sem metas', 'Crie metas de economia na aba Metas.')}` : ''}
          </section>
        </div>`;

      UI.bindMonthNav(el, () => ym, (v) => { state.month = v; App.render(); });
      el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => App.go(b.dataset.go)));
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.transaction({ id: b.dataset.edit })));
      el.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); F.payTx(b.dataset.pay); }));
      el.querySelectorAll('[data-payinv]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const [c, i] = b.dataset.payinv.split('|'); F.payInvoice(c, i); }));

      // gráficos
      const series = S.monthlySeries(ym, 12);
      Charts.bars(el.querySelector('#chFlow'), {
        labels: series.map((s) => D.fmtMonth(s.month, true)),
        series: [
          { label: 'Receitas', data: series.map((s) => s.income), color: Charts.theme().income },
          { label: 'Despesas', data: series.map((s) => s.expense), color: Charts.theme().expense },
        ],
        onClick: (i) => { state.month = series[i].month; App.render(); },
      });
      if (folded.length) {
        Charts.donut(el.querySelector('#chCat'), { labels: folded.map((f) => f.label), data: folded.map((f) => f.value), colors: folded.map((f) => f.color) });
      }
      const futIdx = proj.findIndex((p) => p.future);
      Charts.lines(el.querySelector('#chProj'), {
        labels: proj.map((p) => D.fmtShort(p.date)),
        series: [{ label: 'Saldo', data: proj.map((p) => p.balance), color: Charts.theme().net }],
        fill: true,
        futureFrom: futIdx > 0 ? futIdx - 1 : futIdx === 0 ? 0 : null,
      });
    },
  };

  function itemPending(p, today) {
    if (p.kind === 'invoice') {
      const i = p.info;
      const late = i.due < today;
      return `<li class="li"><span class="cat-dot" style="--c:${i.card.color}">💳</span><div class="li-main"><b>Fatura ${esc(i.card.name)}</b><small class="${late ? 'neg' : ''}">${D.fmtShort(i.due)} · ${D.relative(i.due)}</small></div>
        <div class="li-end">${UI.money(i.remaining, 'neg')}<button class="btn btn-xs" data-payinv="${i.card.id}|${i.inv}">Pagar</button></div></li>`;
    }
    const t = p.t;
    const late = t.date < today;
    return `<li class="li li-click" data-edit="${t.id}">${UI.catBadge(t.categoryId)}<div class="li-main"><b>${esc(t.description)}</b><small class="${late ? 'neg' : ''}">${D.fmtShort(t.date)} · ${D.relative(t.date)}</small></div>
      <div class="li-end">${UI.signed(t)}<button class="btn btn-xs" data-pay="${t.id}">${t.type === 'income' ? 'Receber' : 'Pagar'}</button></div></li>`;
  }
  Views._itemPending = itemPending;
})();
