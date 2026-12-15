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
          <h2>${greeting()}</h2>
          <p>Vamos começar? Cadastre sua primeira conta, seu salário e seus cartões. Seus dados ficam guardados com segurança e sincronizados entre seus aparelhos.</p>
          <div class="row-inline">
            <button class="btn btn-primary" id="startOnb">Configurar agora</button>
            <button class="btn" id="loadDemo">Ver com dados de exemplo</button>
          </div></div>`;
        el.querySelector('#startOnb').addEventListener('click', () => App.onboarding());
        el.querySelector('#loadDemo').addEventListener('click', () => App.loadDemo());
        return;
      }

      // ---- números para as peças do estilo ----
      const late = S.pendingItems(D.addDays(today, -1));
      const week = S.pendingItems(D.addDays(today, 7)).filter((p) => p.date >= today);
      const amt = (p) => (p.kind === 'invoice' ? p.info.remaining : p.t.type === 'income' ? 0 : p.t.amount);
      const weekPay = week.reduce((x, p) => x + amt(p), 0);
      const latePay = late.reduce((x, p) => x + amt(p), 0);
      const bills = S.data.transactions.filter((t) => t.date >= start && t.date <= end && !t.cardId && (t.type === 'expense' || t.type === 'cardpay'));
      const billsPaid = bills.filter((t) => t.paid).length;
      const billsOk = bills.length ? billsPaid / bills.length : 1;
      const billsLate = bills.filter((t) => !t.paid && t.date < today).length;
      const toPay = M.round(bills.filter((t) => !t.paid).reduce((x, t) => x + t.amount, 0));
      const budAll = S.budgetStatus(ym);
      const budGeral = budAll.find((x) => !x.categoryId);
      const budCats = budAll.filter((x) => x.categoryId);
      const budLimit = budGeral ? budGeral.amount : budCats.reduce((x, y) => x + y.amount, 0);
      const budSpent = budGeral ? budGeral.spent : budCats.reduce((x, y) => x + y.spent, 0);
      const gauge = budLimit > 0 ? { ratio: budSpent / budLimit, label: 'Do orçamento', title: 'Orçamento do mês', of: `de ${M.fmt(budLimit)} orçados` }
        : sm.income > 0 ? { ratio: sm.expense / sm.income, label: 'Da renda gasta', title: 'Gasto × renda', of: `de ${M.fmt(sm.income)} de renda` } : null;
      const months12 = S.monthlySeries(ym, 12);
      const maxExp = Math.max(1, ...months12.map((x) => x.expense));
      const yearExp = months12.reduce((x, y) => x + y.expense, 0);
      const savings = sm.income > 0 ? sm.net / sm.income : null;
      const incBlocks = sm.income > 0 ? Math.round((sm.incomePaid / sm.income) * 5) : 0;
      const expRatio = sm.income > 0 ? Math.min(1, sm.expense / sm.income) : 0;
      const C = 2 * Math.PI * 22;
      const arrow = (go) => `<button class="bento-arrow" type="button" data-go="${go}" aria-label="Abrir">${Icon('arrow-up-right', 15)}</button>`;
      const dl = (d) => (d ? `${M.fmt(Math.abs(d))}` : '');
      const deltaTxt = (cur, prv, goodUp) => {
        if (!prv) return '';
        const r = (cur - prv) / Math.abs(prv);
        const good = goodUp ? r >= 0 : r <= 0;
        return `<b class="${good ? 'is-sobe' : 'is-desce'}">${r >= 0 ? '+' : '−'}${M.pct(Math.abs(r))}</b> / mês passado`;
      };
      const headline = late.length
        ? `<b>${late.length} ${late.length > 1 ? 'itens atrasados' : 'item atrasado'}</b> ${late.length > 1 ? 'pedem' : 'pede'} atenção.`
        : week.length ? `<b>${week.length} ${week.length > 1 ? 'contas vencem' : 'conta vence'}</b> nos próximos 7 dias.` : 'Tudo em dia por aqui.';

      el.innerHTML = `
        <div class="dash-top">
          <div>
            <p class="hello-sub">${esc(D.fmtLong(today).replace(/^./, (c) => c.toUpperCase()))}</p>
            <h2 class="hello">${greeting()}</h2>
            <p class="hello-sub">${headline}</p>
          </div>
          ${UI.monthNav(ym)}
        </div>

        ${alerts.length ? `<div class="alerts dash-alerts">${alerts.map((a) => `<button class="alert alert-${a.level}" data-go="${a.view}">${Icon.any(a.icon, 15)}${esc(a.text)}</button>`).join('')}</div>` : ''}

        <div class="bento-grid-4">
          <article class="bento-card is-clic" data-go="accounts">
            <div class="bento-head"><div><div class="bento-title">Saldo em contas</div><div class="bento-sub">Previsto p/ fim de ${D.monthShort[Number(ym.slice(5)) - 1]}: ${M.fmt(projEnd)}</div></div>${arrow('accounts')}</div>
            <div class="bento-big num ${balance < 0 ? 'neg' : ''}">${M.fmt(balance)}</div>
            <div class="bento-meta-row">
              <div><span class="bento-meta-k">Contas</span><span class="bento-meta-v">${S.accounts().length}</span></div>
              <div><span class="bento-meta-k">${pf ? 'Patrimônio' : 'Cartões'}</span><span class="bento-meta-v">${pf ? M.fmt(balance + pf.total) : cards.length}</span></div>
            </div>
          </article>
          <article class="bento-card is-clic" data-go="transactions">
            <div class="bento-head"><div><div class="bento-title">Receitas do mês</div><div class="bento-sub">Recebido ${M.fmt(sm.incomePaid)}${sm.incomePending > 0 ? ` · falta ${M.fmt(sm.incomePending)}` : ''}</div></div>${arrow('transactions')}</div>
            <div class="bento-big num">${M.fmt(sm.income)}</div>
            <div class="bento-blocks" title="Quanto da receita prevista já entrou">${[0, 1, 2, 3, 4].map((i) => `<div class="bento-block-slot"><div class="bento-block-fill ${i < incBlocks ? 'is-on' : ''}" style="height:100%"></div></div>`).join('')}</div>
          </article>
          <article class="bento-card is-clic" data-go="transactions">
            <div class="bento-head"><div><div class="bento-title">Despesas do mês</div><div class="bento-sub">Pago ${M.fmt(sm.expensePaid)}</div></div>${arrow('transactions')}</div>
            <div class="bento-main-row"><div class="bento-big num">${M.fmt(sm.expense)}</div>
              ${sm.income > 0 ? `<div class="bento-ring" title="Parte da receita já gasta"><svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" fill="none" stroke="var(--rebaixo)" stroke-width="5.5"/><circle cx="28" cy="28" r="22" fill="none" stroke="var(--ci-acento,#f2553d)" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - expRatio)).toFixed(1)}" transform="rotate(-90 28 28)"/></svg><span class="bento-ring-txt">${Math.round(expRatio * 100)}%</span></div>` : ''}</div>
            <div class="bento-meta-row">
              <div><span class="bento-meta-k">A pagar</span><span class="bento-meta-v">${M.fmt(sm.expensePending)}</span></div>
              <div><span class="bento-meta-k">Mês passado</span><span class="bento-meta-v">${M.fmt(prev.expense)}</span></div>
            </div>
          </article>
          <article class="bento-card is-clic" data-go="reports">
            <div class="bento-head"><div><div class="bento-title">Resultado do mês</div><div class="bento-sub">${savings == null ? 'Sem receitas no mês' : savings >= 0 ? `Você poupou ${M.pct(savings)} da renda` : `Gastou ${M.pct(-savings)} além da renda`}</div></div>${arrow('reports')}</div>
            <div class="bento-big num ${sm.net < 0 ? 'neg' : ''}">${M.fmt(sm.net, { sign: true })}</div>
            <div class="bento-energy" title="Parte da renda que sobrou">
              <div class="bento-energy-scale"><span>0</span><span>50</span><span>100%</span></div>
              <div class="bento-energy-track"><div class="bento-energy-fill" style="width:${Math.max(2, Math.min(100, (savings || 0) * 100)).toFixed(0)}%"><span class="bento-energy-notch"></span></div></div>
            </div>
          </article>
        </div>

        <div class="k-kpis" style="--k-cols:4">
          ${pf ? `<div class="k-kpi tom-neutro is-clic" data-go="investments"><span class="k-kpi-topo"><span class="k-ico tom-neutro">${Icon('trending-up', 16)}</span><span class="k-kpi-rot">Investimentos</span></span><span class="k-kpi-valor">${M.fmt(pf.total)}</span><span class="k-kpi-sub">Rendimento ${M.fmt(pf.gain, { sign: true })}${pf.invested > 0 ? ` (${M.pct(pf.gainPct)})` : ''}</span></div>` : ''}
          ${cards.length ? `<div class="k-kpi tom-neutro is-clic" data-go="cards"><span class="k-kpi-topo"><span class="k-ico tom-neutro">${Icon('credit-card', 16)}</span><span class="k-kpi-rot">Faturas atuais</span></span><span class="k-kpi-valor">${M.fmt(invTotal)}</span><span class="k-kpi-sub">Limite livre ${M.fmt(cards.reduce((x, c) => x + Math.max(0, c.limit - S.cardUsed(c.id)), 0))}</span></div>` : ''}
          <div class="k-kpi tom-alerta is-clic" data-go="agenda"><span class="k-kpi-topo"><span class="k-ico tom-alerta">${Icon('calendar-clock', 16)}</span><span class="k-kpi-rot">Vence em 7 dias</span></span><span class="k-kpi-valor">${M.fmt(weekPay)}</span><span class="k-kpi-sub">${week.length} ${week.length === 1 ? 'conta' : 'contas'}</span></div>
          <div class="k-kpi ${late.length ? 'tom-erro' : 'tom-ok'} is-clic" data-go="agenda"><span class="k-kpi-topo"><span class="k-ico ${late.length ? 'tom-erro' : 'tom-ok'}">${Icon(late.length ? 'alert-triangle' : 'check-circle-2', 16)}</span><span class="k-kpi-rot">Atrasado</span></span><span class="k-kpi-valor">${M.fmt(latePay)}</span><span class="k-kpi-sub">${late.length ? `${late.length} ${late.length === 1 ? 'item' : 'itens'}` : 'nada atrasado'}</span></div>
        </div>

        <div class="ci"><section class="ci-cartoes" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          <article class="ci-cartao">
            <header><span class="ci-redondo ci-redondo-claro">${Icon('target', 15)}</span><h3>${gauge ? gauge.title : 'Orçamento do mês'}</h3></header>
            ${gauge ? `<p class="ci-numero"><strong class="num">${M.fmt(gauge === null ? 0 : budLimit > 0 ? budSpent : sm.expense)}</strong><span>${esc(gauge.of)}</span></p>
            <div class="ci-semi"><svg viewBox="0 0 240 132"><defs><linearGradient id="gSemi"><stop offset="0%" stop-color="var(--ci-acento)"/><stop offset="100%" stop-color="var(--ci-acento-claro)"/></linearGradient></defs><path d="M 20 122 A 100 100 0 0 1 220 122" pathLength="100" class="ci-trilho"/><path d="M 20 122 A 100 100 0 0 1 220 122" pathLength="100" class="ci-arco" stroke="url(#gSemi)" stroke-dasharray="${Math.max(0.5, Math.min(100, gauge.ratio * 100)).toFixed(1)} 100"/></svg><div class="ci-semi-centro"><small>${gauge.label}</small><strong class="num">${Math.round(gauge.ratio * 100)}%</strong></div></div>`
            : `<div class="ci-vazio">Crie um orçamento para acompanhar aqui.</div>`}
          </article>
          <article class="ci-cartao">
            <header><span class="ci-redondo ci-redondo-claro">${Icon('bar-chart-3', 15)}</span><h3>Despesas por mês</h3></header>
            <p class="ci-numero"><strong class="num">${M.compact(yearExp)}</strong><span>em 12 meses</span></p>
            <div class="ci-barras"><div class="ci-barras-col">${months12.map((x) => `<div class="ci-barra ${x.month === ym ? 'is-pico' : ''}" title="${esc(D.fmtMonth(x.month, true))}: ${M.fmt(x.expense)}"><i class="ci-barra-ponta"></i><span class="ci-barra-trilho"><span class="ci-barra-cheia" style="height:${Math.max(3, (x.expense / maxExp) * 100).toFixed(0)}%"></span></span><i class="ci-barra-ponta"></i></div>`).join('')}</div>
            <div class="ci-barras-eixo"><span>${D.fmtMonth(months12[0].month, true)}</span><span>${D.fmtMonth(months12[6].month, true)}</span><span>${D.fmtMonth(months12[11].month, true)}</span></div></div>
          </article>
          <article class="ci-cartao">
            <header><span class="ci-redondo ci-redondo-claro">${Icon('list-checks', 15)}</span><h3>Contas em dia</h3></header>
            <p class="ci-numero"><strong class="num">${Math.round(billsOk * 100)}%</strong><span>${billsLate ? `<b class="is-desce">${billsLate}</b> atrasadas de ${bills.length}` : `${billsPaid} pagas de ${bills.length}`}</span></p>
            <div class="ci-pilula"><svg viewBox="0 0 260 96"><defs><linearGradient id="gPil"><stop offset="0%" stop-color="var(--ci-acento)"/><stop offset="100%" stop-color="var(--ci-acento-claro)"/></linearGradient></defs><rect x="7" y="7" width="246" height="82" rx="41" pathLength="100" class="ci-trilho"/><rect x="7" y="7" width="246" height="82" rx="41" pathLength="100" class="ci-arco" stroke="url(#gPil)" stroke-dasharray="${Math.max(0.5, billsOk * 100).toFixed(1)} 100"/></svg><div class="ci-pilula-centro"><small>Falta pagar no mês</small><strong class="num">${M.fmt(toPay)}</strong></div></div>
          </article>
        </section></div>

        <div class="grid-dash">
          <section class="panel span-2 panel-fill">
            ${UI.head('chart-line', 'Receitas × despesas', 'Últimos 12 meses', '<button class="link" data-go="reports">Relatórios ' + Icon('arrow-up-right', 14) + '</button>')}
            <div class="chart-box h-260"><canvas id="chFlow"></canvas></div>
          </section>
          <section class="panel">
            ${UI.head('layout-grid', 'Despesas por categoria', esc(D.fmtMonthCap(ym)))}
            ${folded.length ? `<div class="donut-wrap"><div class="chart-box h-180"><canvas id="chCat"></canvas>
              <div class="donut-center"><small>Total</small><b>${M.fmt(sm.expense)}</b></div></div>
              <ul class="legend-list">${folded.map((f) => `<li><span class="sw" style="--c:${f.color}"></span><span class="ll-name">${esc(f.label)}</span><span class="ll-val">${M.fmt(f.value)}</span><span class="ll-pct">${M.pct(sm.expense ? f.value / sm.expense : 0)}</span></li>`).join('')}</ul></div>`
              : UI.empty('🧾', 'Sem despesas no mês', '')}
          </section>

          <section class="panel span-2 panel-fill">
            ${UI.head('activity', 'Saldo ' + (isCurrent ? 'realizado e previsto' : 'do mês'), isCurrent ? 'Tracejado = previsão com contas pendentes e faturas' : esc(D.fmtMonthCap(ym)))}
            <div class="chart-box h-220"><canvas id="chProj"></canvas></div>
          </section>
          <section class="panel">
            ${UI.head('calendar-clock', 'Próximos vencimentos', 'Próximos 30 dias', '<button class="link" data-go="agenda">Ver todos ' + Icon('arrow-up-right', 14) + '</button>')}
            ${pending.length ? `<ul class="list">${pending.map((p) => itemPending(p, today)).join('')}</ul>` : UI.empty('✅', 'Nada pendente', 'Nenhuma conta nos próximos 30 dias.')}
          </section>

          <section class="panel">
            ${UI.head('landmark', 'Contas', 'Saldos de hoje', '<button class="link" data-go="accounts">Gerenciar ' + Icon('arrow-up-right', 14) + '</button>')}
            <ul class="list">${S.accounts().map((a) => `<li class="li"><span class="sw-lg" style="--c:${a.color}"></span><div class="li-main"><b>${esc(a.name)}</b><small>${esc(S.ACCOUNT_TYPES[a.type] || '')}</small></div>${UI.money(S.accountBalance(a.id), S.accountBalance(a.id) < 0 ? 'neg' : '')}</li>`).join('')}</ul>
          </section>
          <section class="panel">
            ${UI.head('history', 'Últimos lançamentos', '', '<button class="link" data-go="transactions">Ver todos ' + Icon('arrow-up-right', 14) + '</button>')}
            ${recent.length ? `<ul class="list">${recent.map((t) => `<li class="li li-click" data-edit="${t.id}">${t.investmentId && t.type === 'transfer' ? '<span class="cat-dot" style="--c:var(--tinta-1)">' + Icon('trending-up', 15) + '</span>' : t.type === 'transfer' || t.type === 'cardpay' ? '<span class="cat-dot" style="--c:var(--tinta-2)">' + Icon('arrow-left-right', 15) + '</span>' : UI.catBadge(t.categoryId)}<div class="li-main"><b>${esc(t.description)}</b><small>${D.fmtShort(t.date)} · ${esc(S.sourceLabel(t))}</small></div>${UI.signed(t)}</li>`).join('')}</ul>` : UI.empty('📝', 'Sem lançamentos', '')}
          </section>
          <section class="panel">
            ${cards.length ? `${UI.head('credit-card', 'Cartões', 'Fatura atual e limite', '<button class="link" data-go="cards">Faturas ' + Icon('arrow-up-right', 14) + '</button>')}
            <ul class="list">${cards.map((c) => {
              const inv = S.invoiceInfo(c.id, S.currentInvoice(c));
              const used = S.cardUsed(c.id);
              return `<li class="li li-col"><div class="li-row"><span class="sw-lg" style="--c:${c.color}"></span><div class="li-main"><b>${esc(c.name)}</b><small>Fatura ${D.fmtMonth(inv.inv, true)} · fecha ${D.fmtShort(inv.closing)} · vence ${D.fmtShort(inv.due)}</small></div>${UI.money(inv.total)}</div>
                ${c.limit ? `${UI.progress(used / c.limit)}<small class="muted">${M.fmt(used)} de ${M.fmt(c.limit)} usados</small>` : ''}</li>`;
            }).join('')}</ul>` : ''}
            ${budgets.length ? `<div class="${cards.length ? 'mt' : ''}">${UI.head('target', 'Orçamentos', '', '<button class="link" data-go="budgets">Ver ' + Icon('arrow-up-right', 14) + '</button>')}</div>
            <ul class="list">${budgets.map((b) => `<li class="li li-col"><div class="li-row"><div class="li-main"><b>${b.cat ? esc(b.cat.name) : 'Geral'}</b></div><small>${M.fmt(b.spent)} / ${M.fmt(b.amount)}</small></div>${UI.progress(b.ratio)}</li>`).join('')}</ul>` : ''}
            ${!cards.length && !budgets.length ? `${UI.head('piggy-bank', 'Metas', '', '<button class="link" data-go="goals">Ver ' + Icon('arrow-up-right', 14) + '</button>')}
              ${goals.length ? `<ul class="list">${goals.map((g) => { const s = S.goalSaved(g); return `<li class="li li-col"><div class="li-row"><div class="li-main"><b>${esc(g.name)}</b></div><small>${M.fmt(s)} / ${M.fmt(g.target)}</small></div>${UI.progress(s / g.target, { status: 'good' })}</li>`; }).join('')}</ul>` : UI.empty('🐷', 'Sem metas', 'Crie metas de economia na aba Metas.')}` : ''}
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
      return `<li class="li"><span class="cat-dot" style="--c:${i.card.color}">${Icon('credit-card', 15)}</span><div class="li-main"><b>Fatura ${esc(i.card.name)}</b><small class="${late ? 'neg' : ''}">${D.fmtShort(i.due)} · ${D.relative(i.due)}</small></div>
        <div class="li-end">${UI.money(i.remaining, 'neg')}<button class="btn btn-xs" data-payinv="${i.card.id}|${i.inv}">Pagar</button></div></li>`;
    }
    const t = p.t;
    const late = t.date < today;
    return `<li class="li li-click" data-edit="${t.id}">${UI.catBadge(t.categoryId)}<div class="li-main"><b>${esc(t.description)}</b><small class="${late ? 'neg' : ''}">${D.fmtShort(t.date)} · ${D.relative(t.date)}</small></div>
      <div class="li-end">${UI.signed(t)}<button class="btn btn-xs" data-pay="${t.id}">${t.type === 'income' ? 'Receber' : 'Pagar'}</button></div></li>`;
  }
  Views._itemPending = itemPending;
})();
