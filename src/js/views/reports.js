// Relatórios: semanal, mensal, anual e personalizado
(function () {
  const { D, M, esc, toCSV } = U;
  const state = { tab: 'month', anchor: null, month: null, year: null, start: null, end: null };

  function period() {
    const today = D.today();
    const ws = S.data.settings.weekStart || 0;
    if (state.tab === 'week') {
      const a = state.anchor || today;
      const start = D.weekStart(a, ws);
      const end = D.addDays(start, 6);
      return { start, end, prevStart: D.addDays(start, -7), prevEnd: D.addDays(start, -1),
        label: `Semana de ${D.fmtShort(start)} a ${D.fmt(end)}`, prevLabel: 'semana anterior', gran: 'day' };
    }
    if (state.tab === 'year') {
      const y = state.year || D.parse(today).y;
      return { start: `${y}-01-01`, end: `${y}-12-31`, prevStart: `${y - 1}-01-01`, prevEnd: `${y - 1}-12-31`, label: `Ano de ${y}`, prevLabel: String(y - 1), gran: 'month', year: y };
    }
    if (state.tab === 'custom') {
      const s = state.start || D.monthStart(D.month(today));
      const e = state.end || today;
      const len = D.diffDays(s, e) + 1;
      return { start: s, end: e, prevStart: D.addDays(s, -len), prevEnd: D.addDays(s, -1), label: `${D.fmt(s)} a ${D.fmt(e)}`, prevLabel: 'período anterior', gran: len > 62 ? 'month' : 'day' };
    }
    const ym = state.month || D.month(today);
    const pm = D.addMonth(ym, -1);
    return { start: D.monthStart(ym), end: D.monthEnd(ym), prevStart: D.monthStart(pm), prevEnd: D.monthEnd(pm), label: D.fmtMonthCap(ym), prevLabel: D.fmtMonth(pm), gran: 'day', ym };
  }

  function txIn(start, end) {
    return S.data.transactions.filter((t) => t.date >= start && t.date <= end && (t.type === 'expense' || t.type === 'income'));
  }

  function deltaHtml(cur, prev, goodUp) {
    if (!prev) return `<span class="delta">sem dados no período anterior</span>`;
    const r = (cur - prev) / Math.abs(prev);
    if (Math.abs(r) < 0.0005) return `<span class="delta">igual ao período anterior</span>`;
    const good = goodUp ? r > 0 : r < 0;
    return `<span class="delta ${good ? 'delta-good' : 'delta-bad'}">${r > 0 ? '▲' : '▼'} ${M.pct(Math.abs(r))} vs anterior (${M.fmt(prev)})</span>`;
  }

  window.Views = window.Views || {};
  Views.reports = {
    title: 'Relatórios',
    render(el) {
      const p = period();
      const sm = S.summary(p.start, p.end);
      const pv = S.summary(p.prevStart, p.prevEnd);
      const today = D.today();
      const days = D.diffDays(p.start, (p.end > today && p.start <= today ? today : p.end)) + 1;
      const avgDay = days > 0 ? sm.expense / days : 0;
      const savings = sm.income > 0 ? sm.net / sm.income : NaN;
      const items = txIn(p.start, p.end);
      const topExp = items.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 10);
      const prevCat = new Map(pv.byCatE.map((x) => [x.id, x.total]));
      const folded = Charts.foldCategories(sm.byCatE, 7);

      // por conta / cartão
      const bySrc = new Map();
      for (const t of items) {
        if (t.type !== 'expense') continue;
        const k = t.cardId ? 'card:' + t.cardId : t.accountId;
        bySrc.set(k, (bySrc.get(k) || 0) + t.amount);
      }
      const srcList = [...bySrc.entries()].map(([k, v]) => ({ name: k?.startsWith('card:') ? '💳 ' + (S.card(k.slice(5))?.name || '?') : S.acc(k)?.name || '—', color: k?.startsWith('card:') ? S.card(k.slice(5))?.color : S.acc(k)?.color, v })).sort((a, b) => b.v - a.v);

      // por dia da semana
      const wd = [0, 0, 0, 0, 0, 0, 0];
      for (const t of items) if (t.type === 'expense') wd[D.weekday(t.date)] += t.amount;
      const wdMax = wd.indexOf(Math.max(...wd));

      // insights
      const ins = [];
      if (pv.expense > 0) {
        const r = (sm.expense - pv.expense) / pv.expense;
        ins.push(`Você gastou <b>${M.pct(Math.abs(r))} ${r >= 0 ? 'a mais' : 'a menos'}</b> que ${esc(p.prevLabel)}.`);
      }
      if (sm.byCatE[0]) ins.push(`A maior categoria foi <b>${esc(sm.byCatE[0].cat?.name || 'Sem categoria')}</b>, com ${M.pct(sm.byCatE[0].total / sm.expense)} das despesas.`);
      if (sm.byCatE.length) {
        const grow = sm.byCatE.map((c) => ({ c, d: c.total - (prevCat.get(c.id) || 0) })).sort((a, b) => b.d - a.d)[0];
        if (grow && grow.d > 0 && prevCat.size) ins.push(`O maior aumento foi em <b>${esc(grow.c.cat?.name || 'Sem categoria')}</b> (+${M.fmt(grow.d)}).`);
      }
      if (isFinite(savings)) ins.push(savings >= 0 ? `Taxa de poupança de <b>${M.pct(savings)}</b> da renda.` : `As despesas superaram as receitas em <b>${M.fmt(-sm.net)}</b>.`);
      const ifl = S.investFlow(p.start, p.end);
      if (ifl.buy > 0 || ifl.sell > 0) ins.push(`Investimentos: <b>${M.fmt(ifl.buy)}</b> aportados${ifl.sell ? ` e ${M.fmt(ifl.sell)} resgatados` : ''} no período${sm.income > 0 && ifl.buy > 0 ? ` (${M.pct(ifl.buy / sm.income)} das receitas)` : ''}.`);
      if (Math.max(...wd) > 0 && state.tab !== 'week') ins.push(`Dia da semana com mais gastos: <b>${D.weekNames[wdMax]}</b>.`);
      if (state.tab === 'month' && p.ym === D.month(today) && sm.expense > 0) {
        const dim = D.daysInMonth(...p.ym.split('-').map(Number));
        ins.push(`No ritmo atual, as despesas do mês devem fechar em torno de <b>${M.fmt((sm.expense / D.parse(today).d) * dim)}</b>.`);
      }

      const navHtml = (() => {
        if (state.tab === 'week') return `<div class="month-nav"><button class="icon-btn" data-wnav="-7">‹</button><span class="month-label">${esc(p.label)}</span><button class="icon-btn" data-wnav="7">›</button><button class="btn btn-sm btn-ghost" data-wnav="0">Esta semana</button></div>`;
        if (state.tab === 'year') return `<div class="month-nav"><button class="icon-btn" data-ynav="-1">‹</button><span class="month-label">${p.year}</span><button class="icon-btn" data-ynav="1">›</button></div>`;
        if (state.tab === 'custom') return `<div class="row-inline"><input type="date" id="rStart" value="${p.start}"><span class="muted">até</span><input type="date" id="rEnd" value="${p.end}">
          <button class="btn btn-sm btn-ghost" data-preset="30">30 dias</button><button class="btn btn-sm btn-ghost" data-preset="90">90 dias</button><button class="btn btn-sm btn-ghost" data-preset="365">12 meses</button></div>`;
        return UI.monthNav(p.ym);
      })();

      el.innerHTML = `
        <div class="page-head no-print">
          <div class="seg">
            ${[['week', 'Semanal'], ['month', 'Mensal'], ['year', 'Anual'], ['custom', 'Personalizado']].map(([k, l]) => `<label><input type="radio" name="rtab" value="${k}" ${state.tab === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}
          </div>
          <div class="row-inline">${navHtml}
            <button class="btn btn-ghost btn-sm" id="rCsv">⬇ CSV</button>
            <button class="btn btn-ghost btn-sm" id="rPdf">⬇ PDF</button></div>
        </div>
        <h2 class="print-title">Relatório financeiro — ${esc(p.label)}</h2>

        <div class="kpis kpis-4">
          <div class="kpi"><div class="kpi-label"><span class="dot" style="--c:var(--c-income)"></span>Receitas</div><div class="kpi-value">${M.fmt(sm.income)}</div>${deltaHtml(sm.income, pv.income, true)}</div>
          <div class="kpi"><div class="kpi-label"><span class="dot" style="--c:var(--c-expense)"></span>Despesas</div><div class="kpi-value">${M.fmt(sm.expense)}</div>${deltaHtml(sm.expense, pv.expense, false)}</div>
          <div class="kpi"><div class="kpi-label">Resultado</div><div class="kpi-value ${sm.net < 0 ? 'neg' : 'pos'}">${M.fmt(sm.net, { sign: true })}</div><div class="kpi-sub">Taxa de poupança: <b>${isFinite(savings) ? M.pct(savings) : '—'}</b></div></div>
          <div class="kpi"><div class="kpi-label">Gasto médio por dia</div><div class="kpi-value">${M.fmt(avgDay)}</div><div class="kpi-sub">${sm.count} lançamentos · ${days} dia(s)</div></div>
        </div>

        ${ins.length ? `<section class="panel insights"><h3>💡 Destaques</h3><ul>${ins.map((i) => `<li>${i}</li>`).join('')}</ul></section>` : ''}

        <div class="grid-dash">
          <section class="panel span-2 panel-fill">
            <div class="panel-head"><h3>${p.gran === 'month' ? 'Receitas × despesas por mês' : 'Receitas × despesas por dia'}</h3></div>
            <div class="chart-box h-260"><canvas id="rFlow"></canvas></div>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>Despesas por categoria</h3></div>
            ${folded.length ? `<div class="chart-box h-200"><canvas id="rCat"></canvas><div class="donut-center"><small>Total</small><b>${M.fmt(sm.expense)}</b></div></div>
              <ul class="legend-list">${folded.map((f) => `<li><span class="sw" style="--c:${f.color}"></span><span class="ll-name">${esc(f.icon)} ${esc(f.label)}</span><span class="ll-val">${M.fmt(f.value)}</span><span class="ll-pct">${M.pct(sm.expense ? f.value / sm.expense : 0)}</span></li>`).join('')}</ul>` : UI.empty('🧾', 'Sem despesas', '')}
          </section>

          ${state.tab === 'month' || (state.tab === 'custom' && p.gran === 'day') ? `<section class="panel span-2 panel-fill">
            <div class="panel-head"><h3>Gasto acumulado</h3><span class="muted small">comparado com ${esc(p.prevLabel)}</span></div>
            <div class="chart-box h-220"><canvas id="rCum"></canvas></div></section>` : ''}
          ${state.tab !== 'week' ? `<section class="panel panel-fill">
            <div class="panel-head"><h3>Gastos por dia da semana</h3></div>
            <div class="chart-box h-220"><canvas id="rWd"></canvas></div></section>` : ''}

          <section class="panel span-2">
            <div class="panel-head"><h3>Categorias de despesa — comparação</h3></div>
            ${sm.byCatE.length ? `<table class="table table-sm"><thead><tr><th>Categoria</th><th class="ta-r">${esc(p.label.length > 20 ? 'Período' : p.label)}</th><th class="ta-r">%</th><th class="ta-r">Anterior</th><th class="ta-r">Variação</th></tr></thead>
              <tbody>${sm.byCatE.map((c) => {
                const pr = prevCat.get(c.id) || 0;
                const dv = c.total - pr;
                return `<tr><td>${UI.catBadge(c.id)} ${esc(c.cat?.name || 'Sem categoria')}</td><td class="ta-r">${M.fmt(c.total)}</td><td class="ta-r muted">${M.pct(c.total / sm.expense)}</td><td class="ta-r muted">${M.fmt(pr)}</td>
                  <td class="ta-r ${dv > 0 ? 'neg' : dv < 0 ? 'pos' : ''}">${dv > 0 ? '▲ ' : dv < 0 ? '▼ ' : ''}${M.fmt(Math.abs(dv))}</td></tr>`;
              }).join('')}</tbody></table>` : '<p class="muted">Sem despesas no período.</p>'}
          </section>
          <section class="panel">
            <div class="panel-head"><h3>Receitas por categoria</h3></div>
            ${sm.byCatI.length ? `<ul class="list">${sm.byCatI.map((c) => `<li class="li li-col"><div class="li-row">${UI.catBadge(c.id)}<div class="li-main"><b>${esc(c.cat?.name || 'Sem categoria')}</b></div><span>${M.fmt(c.total)}</span></div>${UI.progress(c.total / sm.income, { status: 'neutral' })}</li>`).join('')}</ul>` : '<p class="muted">Sem receitas no período.</p>'}
            <div class="panel-head mt"><h3>Despesas por conta / cartão</h3></div>
            ${srcList.length ? `<ul class="list">${srcList.map((s) => `<li class="li"><span class="sw-lg" style="--c:${s.color || '#898781'}"></span><div class="li-main"><b>${esc(s.name)}</b></div><span>${M.fmt(s.v)}</span></li>`).join('')}</ul>` : '<p class="muted">—</p>'}
          </section>

          <section class="panel span-2">
            <div class="panel-head"><h3>10 maiores despesas</h3></div>
            ${topExp.length ? `<table class="table table-sm"><tbody>${topExp.map((t, i) => `<tr class="li-click" data-edit="${t.id}"><td class="muted">${i + 1}</td><td>${D.fmt(t.date)}</td><td>${esc(t.description)}${t.installments ? ` <span class="badge">${t.installment}/${t.installments}</span>` : ''}</td><td>${UI.catBadge(t.categoryId)} ${esc(S.cat(t.categoryId)?.name || '')}</td><td>${esc(S.sourceLabel(t))}</td><td class="ta-r">${UI.money(t.amount)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">—</p>'}
          </section>
          ${state.tab === 'year' ? yearTable(p.year) : ''}
        </div>`;

      // eventos
      el.querySelectorAll('input[name=rtab]').forEach((r) => r.addEventListener('change', () => { state.tab = r.value; App.render(); }));
      if (state.tab === 'month') UI.bindMonthNav(el, () => p.ym, (v) => { state.month = v; App.render(); });
      el.querySelectorAll('[data-wnav]').forEach((b) => b.addEventListener('click', () => { const n = Number(b.dataset.wnav); state.anchor = n === 0 ? null : D.addDays(p.start, n); App.render(); }));
      el.querySelectorAll('[data-ynav]').forEach((b) => b.addEventListener('click', () => { state.year = p.year + Number(b.dataset.ynav); App.render(); }));
      el.querySelector('#rStart')?.addEventListener('change', (e) => { state.start = e.target.value; App.render(); });
      el.querySelector('#rEnd')?.addEventListener('change', (e) => { state.end = e.target.value; App.render(); });
      el.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => { state.end = today; state.start = D.addDays(today, -Number(b.dataset.preset) + 1); App.render(); }));
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.transaction({ id: b.dataset.edit })));
      el.querySelector('#rCsv').addEventListener('click', () => exportReport(p, sm, pv));
      el.querySelector('#rPdf').addEventListener('click', async () => {
        // PDF sempre no tema claro (melhor para impressão)
        const prevTheme = document.documentElement.dataset.theme;
        document.documentElement.dataset.theme = 'light';
        await App.render();
        await new Promise((r) => setTimeout(r, 450));
        let f = null;
        try { f = await window.api.printPDF(`relatorio-${p.start}_${p.end}.pdf`); }
        finally { document.documentElement.dataset.theme = prevTheme; App.render(); }
        if (f) UI.toast('PDF salvo.', { type: 'success', action: () => window.api.showItem(f), actionLabel: 'Abrir pasta' });
      });

      // gráficos
      const th = Charts.theme();
      if (p.gran === 'month') {
        const months = [];
        for (let m = D.month(p.start); m <= D.month(p.end); m = D.addMonth(m, 1)) months.push(m);
        const ser = months.map((m) => S.summary(D.monthStart(m), D.monthEnd(m)));
        Charts.bars(el.querySelector('#rFlow'), { labels: months.map((m) => D.fmtMonth(m, true)), series: [
          { label: 'Receitas', data: ser.map((s) => s.income), color: th.income },
          { label: 'Despesas', data: ser.map((s) => s.expense), color: th.expense }],
          onClick: (i) => { state.tab = 'month'; state.month = months[i]; App.render(); } });
      } else {
        const daily = S.daily(p.start, p.end);
        Charts.bars(el.querySelector('#rFlow'), { labels: daily.map((d) => state.tab === 'week' ? D.weekShort[D.weekday(d.date)] + ' ' + D.fmtShort(d.date) : D.parse(d.date).d), series: [
          { label: 'Receitas', data: daily.map((d) => d.income), color: th.income },
          { label: 'Despesas', data: daily.map((d) => d.expense), color: th.expense }] });
      }
      if (folded.length) Charts.donut(el.querySelector('#rCat'), { labels: folded.map((f) => f.label), data: folded.map((f) => f.value), colors: folded.map((f) => f.color) });
      if (el.querySelector('#rCum')) {
        const cur = S.daily(p.start, p.end);
        const prev = S.daily(p.prevStart, p.prevEnd);
        const n = Math.max(cur.length, prev.length);
        let a = 0, b = 0;
        const lastIdx = p.end > today ? cur.findIndex((d) => d.date > today) : -1;
        const cA = [], cB = [];
        for (let i = 0; i < n; i++) {
          if (cur[i]) a += cur[i].expense;
          if (prev[i]) b += prev[i].expense;
          cA.push(cur[i] && (lastIdx === -1 || i < lastIdx) ? M.round(a) : null);
          cB.push(prev[i] ? M.round(b) : null);
        }
        Charts.lines(el.querySelector('#rCum'), { labels: Array.from({ length: n }, (_, i) => 'dia ' + (i + 1)), yZero: true, series: [
          { label: p.label.length > 24 ? 'Período atual' : p.label, data: cA, color: th.expense },
          { label: p.prevLabel.charAt(0).toUpperCase() + p.prevLabel.slice(1), data: cB, color: th.muted }] });
      }
      if (el.querySelector('#rWd')) {
        const ws = S.data.settings.weekStart || 0;
        const order = [0, 1, 2, 3, 4, 5, 6].map((i) => (i + ws) % 7);
        Charts.bars(el.querySelector('#rWd'), { labels: order.map((i) => D.weekShort[i]), series: [{ label: 'Despesas', data: order.map((i) => M.round(wd[i])), color: th.expense }], legend: false });
      }
    },
  };

  function yearTable(y) {
    let acc = 0;
    const rows = [];
    for (let m = 1; m <= 12; m++) {
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      const s = S.summary(D.monthStart(ym), D.monthEnd(ym));
      acc += s.net;
      rows.push({ ym, ...s, acc });
    }
    const ti = rows.reduce((a, r) => a + r.income, 0), te = rows.reduce((a, r) => a + r.expense, 0);
    return `<section class="panel span-3">
      <div class="panel-head"><h3>Mês a mês — ${y}</h3></div>
      <table class="table table-sm"><thead><tr><th>Mês</th><th class="ta-r">Receitas</th><th class="ta-r">Despesas</th><th class="ta-r">Resultado</th><th class="ta-r">Poupança</th><th class="ta-r">Acumulado no ano</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="li-click" data-month="${r.ym}"><td>${esc(D.fmtMonthCap(r.ym))}</td><td class="ta-r">${M.fmt(r.income)}</td><td class="ta-r">${M.fmt(r.expense)}</td>
        <td class="ta-r ${r.net < 0 ? 'neg' : 'pos'}">${M.fmt(r.net, { sign: true })}</td><td class="ta-r muted">${r.income ? M.pct(r.net / r.income) : '—'}</td><td class="ta-r ${r.acc < 0 ? 'neg' : ''}">${M.fmt(r.acc)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th>Total</th><th class="ta-r">${M.fmt(ti)}</th><th class="ta-r">${M.fmt(te)}</th><th class="ta-r">${M.fmt(ti - te, { sign: true })}</th><th class="ta-r">${ti ? M.pct((ti - te) / ti) : '—'}</th><th></th></tr>
      <tr><th>Média mensal</th><th class="ta-r">${M.fmt(ti / 12)}</th><th class="ta-r">${M.fmt(te / 12)}</th><th class="ta-r">${M.fmt((ti - te) / 12)}</th><th></th><th></th></tr></tfoot></table>
    </section>`;
  }

  // clique numa linha do ano abre o mês
  document.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-month]');
    if (tr && App.current === 'reports') { state.tab = 'month'; state.month = tr.dataset.month; App.render(); }
  });

  function exportReport(p, sm, pv) {
    const rows = [
      ['Relatório', p.label], ['Período', `${D.fmt(p.start)} a ${D.fmt(p.end)}`], [],
      ['Resumo', 'Período', 'Anterior'],
      ['Receitas', M.plain(sm.income), M.plain(pv.income)],
      ['Despesas', M.plain(sm.expense), M.plain(pv.expense)],
      ['Resultado', M.plain(sm.net), M.plain(pv.net)], [],
      ['Despesas por categoria', 'Valor', '%'],
      ...sm.byCatE.map((c) => [c.cat?.name || 'Sem categoria', M.plain(c.total), M.plain((c.total / sm.expense) * 100)]), [],
      ['Receitas por categoria', 'Valor', '%'],
      ...sm.byCatI.map((c) => [c.cat?.name || 'Sem categoria', M.plain(c.total), M.plain((c.total / sm.income) * 100)]), [],
      ['Lançamentos'], ['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta/Cartão', 'Valor'],
      ...txIn(p.start, p.end).sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => [D.fmt(t.date), t.type === 'income' ? 'Receita' : 'Despesa', t.description, S.cat(t.categoryId)?.name || '', S.sourceLabel(t).replace('💳 ', ''), M.plain(t.type === 'expense' ? -t.amount : t.amount)]),
    ];
    window.api.exportText(toCSV(rows), `relatorio-${p.start}_${p.end}.csv`, [{ name: 'CSV', extensions: ['csv'] }]).then((f) => f && UI.toast('Relatório exportado.', { type: 'success' }));
  }
})();
