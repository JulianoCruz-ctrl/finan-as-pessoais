// Investimentos: carteira, aportes, resgates, rendimentos e atualização de valores
(function () {
  const { D, M, esc, toCSV } = U;
  const state = { showArchived: false, sort: 'current' };

  const qtyFmt = (q) => (q ? Number(q).toLocaleString('pt-BR', { maximumFractionDigits: 6 }) : '—');
  // quantidade aceita até 6 casas (M.parse arredonda em 2), então tratamos à parte
  const parseQtyPrecise = (s) => {
    if (s == null || String(s).trim() === '') return null;
    let x = String(s).trim().replace(/[^\d,.\-]/g, '');
    if (x.includes(',') && x.includes('.')) x = x.lastIndexOf(',') > x.lastIndexOf('.') ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
    else if (x.includes(',')) x = x.replace(',', '.');
    const v = parseFloat(x);
    return isNaN(v) || v === 0 ? null : v;
  };
  const gainHtml = (g, pct) => `<span class="${g < -0.004 ? 'neg' : g > 0.004 ? 'pos' : 'muted'}">${M.fmt(g, { sign: true })}<small> (${pct >= 0 ? '+' : ''}${M.pct(pct)})</small></span>`;

  window.Views = window.Views || {};
  Views.investments = {
    title: 'Investimentos',
    open(id) {
      App.go('investments');
      if (id) setTimeout(() => openDetails(id), 50);
    },
    render(el) {
      const pf = S.portfolio();
      const cur = D.month(D.today());
      const flow = S.investFlow(D.monthStart(cur), D.monthEnd(cur));
      const all = S.investments(true);
      const rows = (state.showArchived ? all.map((i) => ({ inv: i, ...S.invStats(i) })) : pf.list)
        .sort((a, b) => (state.sort === 'name' ? a.inv.name.localeCompare(b.inv.name, 'pt-BR') : state.sort === 'gain' ? b.gainPct - a.gainPct : b.current - a.current));

      if (!all.length) {
        el.innerHTML = UI.empty('📈', 'Nenhum investimento cadastrado',
          'Cadastre seus títulos do Tesouro Direto (Selic, IPCA+, Renda+, Educa+…), CDBs, ações, FIIs e outros. Depois é só registrar cada novo aporte e atualizar o valor de vez em quando.',
          '<button class="btn btn-primary" id="newInv">+ Adicionar investimento</button>');
        el.querySelector('#newInv').addEventListener('click', () => F.investment());
        return;
      }

      const series = S.portfolioSeries(cur, 12);
      el.innerHTML = `
        <div class="page-head">
          <div><p class="muted">Patrimônio investido</p><h2 class="big">${M.fmt(pf.total)}</h2></div>
          <div class="row-inline">
            ${all.some((i) => i.archived) ? `<label class="check-row"><input type="checkbox" id="showArch" ${state.showArchived ? 'checked' : ''}> <span>Mostrar arquivados</span></label>` : ''}
            <button class="btn btn-ghost btn-sm" id="invCsv">⬇ CSV</button>
            <button class="btn" id="bulkUpd">🔄 Atualizar valores</button>
            <button class="btn btn-primary" id="newInv">+ Novo investimento</button>
          </div>
        </div>
        ${pf.stale ? `<div class="alerts"><button class="alert alert-warning" id="staleAlert"><span>🔄</span>${pf.stale} ${pf.stale > 1 ? 'investimentos estão' : 'investimento está'} sem atualização de valor há mais de 35 dias</button></div>` : ''}

        <div class="kpis kpis-4">
          <div class="kpi kpi-hero">
            <div class="kpi-label">Valor atual</div>
            <div class="kpi-value">${M.fmt(pf.total)}</div>
            <div class="kpi-sub">${pf.list.length} ${pf.list.length === 1 ? 'investimento' : 'investimentos'}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Valor investido (líquido)</div>
            <div class="kpi-value">${M.fmt(pf.invested)}</div>
            <div class="kpi-sub">aportes menos resgates</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Rendimento total</div>
            <div class="kpi-value ${pf.gain < 0 ? 'neg' : 'pos'}">${M.fmt(pf.gain, { sign: true })}</div>
            <div class="kpi-sub">${pf.invested > 0 ? `${pf.gain >= 0 ? '+' : ''}${M.pct(pf.gainPct)} sobre o investido` : ''}${pf.income ? ` · inclui ${M.fmt(pf.income)} recebidos` : ''}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Neste mês</div>
            <div class="kpi-value sm">${M.fmt(flow.buy)} <small class="muted">aportados</small></div>
            <div class="kpi-sub">${flow.sell ? `resgates ${M.fmt(flow.sell)} · ` : ''}${flow.income ? `rendimentos ${M.fmt(flow.income)}` : 'sem resgates'}</div>
          </div>
        </div>

        <div class="grid-dash">
          <section class="panel span-2 panel-fill">
            <div class="panel-head"><h3>Evolução · 12 meses</h3><span class="muted small">valor atual × valor investido</span></div>
            <div class="chart-box h-260"><canvas id="chInvEvo"></canvas></div>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>Alocação por tipo</h3></div>
            ${pf.alloc.length ? `<div class="chart-box h-180"><canvas id="chAlloc"></canvas><div class="donut-center"><small>Total</small><b>${M.fmt(pf.total)}</b></div></div>
            <ul class="legend-list">${pf.alloc.map((a) => `<li><span class="sw" style="--c:${a.color}"></span><span class="ll-name">${esc(a.label)}</span><span class="ll-val">${M.fmt(a.value)}</span><span class="ll-pct">${M.pct(pf.total ? a.value / pf.total : 0)}</span></li>`).join('')}</ul>` : UI.empty('📊', 'Sem valores', '')}
          </section>
        </div>

        <section class="panel panel-flush mt">
          <div class="panel-head pad-h"><h3>Meus investimentos</h3>
            <select id="invSort" class="sm">
              <option value="current" ${state.sort === 'current' ? 'selected' : ''}>Maior valor</option>
              <option value="gain" ${state.sort === 'gain' ? 'selected' : ''}>Maior rentabilidade</option>
              <option value="name" ${state.sort === 'name' ? 'selected' : ''}>Nome</option>
            </select></div>
          <table class="table inv-table">
            <thead><tr><th>Investimento</th><th>Tipo</th><th class="ta-r">Investido</th><th class="ta-r">Valor atual</th><th class="ta-r">Rendimento</th><th class="ta-r">% carteira</th><th>Atualizado</th><th class="w-act-lg"></th></tr></thead>
            <tbody>${rows.map((r) => {
              const t = S.INV_TYPES[r.inv.type] || S.INV_TYPES.outros;
              return `<tr data-inv="${r.inv.id}" class="li-click ${r.inv.archived ? 'inactive' : ''}">
                <td><div class="inv-name"><span class="cat-dot" style="--c:${t.color}">${Icon.any(t.icon, 15)}</span><div><b>${esc(r.inv.name)}</b>
                  <small class="muted">${[r.inv.institution, r.inv.rate, r.inv.maturity ? 'venc. ' + D.fmt(r.inv.maturity) : ''].filter(Boolean).map(esc).join(' · ')}</small></div></div></td>
                <td class="muted">${esc(t.label)}</td>
                <td class="ta-r nowrap">${M.fmt(r.invested)}</td>
                <td class="ta-r nowrap"><b>${M.fmt(r.current)}</b></td>
                <td class="ta-r nowrap">${gainHtml(r.gain, r.gainPct)}</td>
                <td class="ta-r muted">${pf.total ? M.pct(r.current / pf.total) : '—'}</td>
                <td class="nowrap ${r.stale ? 'warn-text' : 'muted'}">${r.valueDate ? D.relative(r.valueDate) : 'nunca'}${r.stale ? ' ' + Icon('alert-triangle', 13) : ''}</td>
                <td class="w-act-lg"><div class="row-actions always">
                  <button class="btn btn-xs" data-buy="${r.inv.id}" title="Registrar novo aporte">+ Aporte</button>
                  <button class="btn btn-xs btn-ghost" data-val="${r.inv.id}" title="Atualizar valor atual">🔄 Valor</button>
                </div></td>
              </tr>`;
            }).join('')}</tbody>
          </table>
        </section>
        <p class="muted small mt">${Icon('sparkles', 13)} Dica: ao registrar um aporte, marque "Debitar da conta" para o dinheiro sair automaticamente do saldo da sua conta (não conta como despesa). Atualize o valor atual pelo extrato da corretora ou do Tesouro Direto.</p>`;

      el.querySelector('#newInv').addEventListener('click', () => F.investment());
      el.querySelector('#bulkUpd').addEventListener('click', () => F.investBulkUpdate());
      el.querySelector('#staleAlert')?.addEventListener('click', () => F.investBulkUpdate());
      el.querySelector('#invCsv').addEventListener('click', exportCSV);
      el.querySelector('#showArch')?.addEventListener('change', (e) => { state.showArchived = e.target.checked; App.render(); });
      el.querySelector('#invSort').addEventListener('change', (e) => { state.sort = e.target.value; App.render(); });
      el.querySelectorAll('tr[data-inv]').forEach((tr) => tr.addEventListener('click', (e) => { if (!e.target.closest('button')) openDetails(tr.dataset.inv); }));
      el.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => F.invMovement(b.dataset.buy, 'buy')));
      el.querySelectorAll('[data-val]').forEach((b) => b.addEventListener('click', () => F.invMovement(b.dataset.val, 'value')));

      const th = Charts.theme();
      Charts.lines(el.querySelector('#chInvEvo'), {
        labels: series.map((s) => D.fmtMonth(s.month, true)),
        series: [
          { label: 'Valor atual', data: series.map((s) => s.current), color: th.net },
          { label: 'Valor investido', data: series.map((s) => s.invested), color: th.muted },
        ],
        yZero: true,
      });
      if (pf.alloc.length) Charts.donut(el.querySelector('#chAlloc'), { labels: pf.alloc.map((a) => a.label), data: pf.alloc.map((a) => a.value), colors: pf.alloc.map((a) => a.color) });
    },
  };

  // ---------------- DETALHES ----------------
  function openDetails(id) {
    const inv = S.inv(id);
    if (!inv) return;
    const st = S.invStats(inv);
    const t = S.INV_TYPES[inv.type] || S.INV_TYPES.outros;
    const mv = [...inv.movements].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.seq || 0) - (a.seq || 0)));
    const avg = st.qty > 0 && st.bought ? st.invested / st.qty : null;
    const months = st.first ? Math.min(36, Math.max(2, (D.parse(D.today()).y - D.parse(st.first).y) * 12 + D.parse(D.today()).m - D.parse(st.first).m + 1)) : 2;
    const series = S.portfolioSeries(D.month(D.today()), months, inv.id);
    const reopen = () => openDetails(id);
    UI.modal({
      title: `${Icon.any(t.icon, 18)} ${esc(inv.name)}`, wide: true, cls: 'modal-inv',
      body: `
        <div class="inv-meta">
          <span class="pill pill-info">${esc(t.label)}</span>
          ${inv.institution ? `<span>🏦 ${esc(inv.institution)}</span>` : ''}
          ${inv.rate ? `<span>📌 ${esc(inv.rate)}</span>` : ''}
          ${inv.maturity ? `<span>📅 Vencimento ${D.fmt(inv.maturity)}</span>` : ''}
          ${inv.archived ? '<span class="pill pill-muted">arquivado</span>' : ''}
        </div>
        ${inv.notes ? `<p class="muted small">${esc(inv.notes)}</p>` : ''}
        <div class="inv-summary inv-summary-5">
          <div><small>Valor atual</small><b class="xl">${M.fmt(st.current)}</b><small>${st.valueDate ? 'atualizado ' + D.relative(st.valueDate) : 'sem atualização'}</small></div>
          <div><small>Investido (líquido)</small><b>${M.fmt(st.invested)}</b></div>
          <div><small>Rendimento</small><b>${gainHtml(st.gain, st.gainPct)}</b></div>
          <div><small>Quantidade</small><b>${qtyFmt(st.qty)}</b>${avg ? `<small>preço médio ${M.fmt(avg)}</small>` : ''}</div>
          <div><small>Total aportado / resgatado</small><b>${M.fmt(st.bought)}</b><small>resgatado ${M.fmt(st.sold)}${st.income ? ` · recebido ${M.fmt(st.income)}` : ''}</small></div>
        </div>
        <div class="row-inline mb">
          <button class="btn btn-primary btn-sm" data-k="buy">➕ Aporte</button>
          <button class="btn btn-sm" data-k="value">🔄 Atualizar valor</button>
          <button class="btn btn-sm" data-k="sell">➖ Resgate</button>
          <button class="btn btn-sm" data-k="income">💰 Rendimento recebido</button>
        </div>
        <div class="chart-box h-200"><canvas id="chInvOne"></canvas></div>
        <h4>Histórico de movimentações</h4>
        ${mv.length ? `<table class="table table-sm"><thead><tr><th>Data</th><th>Tipo</th><th class="ta-r">Valor</th><th class="ta-r">Qtd.</th><th class="ta-r">Preço unit.</th><th>Conta</th><th>Obs.</th><th></th></tr></thead><tbody>
          ${mv.map((m) => `<tr><td class="nowrap">${D.fmt(m.date)}</td><td>${Icon.any(S.INV_KIND[m.kind].icon, 14)} ${S.INV_KIND[m.kind].label}</td>
            <td class="ta-r nowrap ${m.kind === 'sell' ? 'neg' : m.kind === 'income' ? 'pos' : ''}">${M.fmt(m.amount)}</td>
            <td class="ta-r">${m.quantity ? qtyFmt(m.quantity) : ''}</td><td class="ta-r">${m.unitPrice ? M.fmt(m.unitPrice) : ''}</td>
            <td class="muted">${m.accountId ? esc(S.acc(m.accountId)?.name || '') : ''}</td><td class="muted small">${esc(m.note || '')}</td>
            <td><button class="icon-btn danger" data-delmv="${m.id}" title="Excluir">🗑</button></td></tr>`).join('')}
        </tbody></table>` : '<p class="muted">Nenhuma movimentação.</p>'}`,
      footer: `<button class="btn btn-danger-ghost" data-delinv>Excluir</button>
        <button class="btn btn-ghost" data-arch>${inv.archived ? 'Reativar' : 'Arquivar'}</button>
        <span class="spacer"></span>
        <button class="btn" data-edit>Editar dados</button>
        <button class="btn btn-primary" data-close>Fechar</button>`,
      onMount(el, m) {
        el.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { m.close(); F.invMovement(id, b.dataset.k, { after: reopen }); }));
        el.querySelector('[data-edit]').addEventListener('click', () => { m.close(); F.investment({ id, after: reopen }); });
        el.querySelector('[data-arch]').addEventListener('click', () => { inv.archived = !inv.archived; S.commit(); m.close(); });
        el.querySelectorAll('[data-delmv]').forEach((b) => b.addEventListener('click', async () => {
          const mm = inv.movements.find((x) => x.id === b.dataset.delmv);
          const ok = await UI.confirm({ title: 'Excluir movimentação', danger: true, okLabel: 'Excluir',
            message: `Excluir ${S.INV_KIND[mm.kind].label.toLowerCase()} de ${M.fmt(mm.amount, { force: true })} em ${D.fmt(mm.date)}?${mm.txId ? '<br>O lançamento vinculado na conta também será excluído.' : ''}` });
          if (!ok) return;
          m.close();
          S.deleteMovement(id, mm.id);
          UI.toast('Movimentação excluída.', { action: () => S.undo() });
          reopen();
        }));
        el.querySelector('[data-delinv]').addEventListener('click', async () => {
          const linked = S.data.transactions.some((x) => x.investmentId === id);
          const opt = await UI.confirm({ title: 'Excluir investimento', danger: true, okLabel: 'Excluir',
            message: `Excluir "<b>${esc(inv.name)}</b>" e todo o seu histórico?${linked ? '' : ''}`,
            options: linked ? [{ value: 'keep', label: 'Manter os lançamentos já feitos nas contas (saldos não mudam)' }, { value: 'remove', label: 'Excluir também os lançamentos nas contas' }] : null });
          if (!opt) return;
          m.close();
          S.deleteInvestment(id, opt === 'remove');
          UI.toast('Investimento excluído.', { action: () => S.undo() });
        });
        const th = Charts.theme();
        Charts.lines(el.querySelector('#chInvOne'), {
          labels: series.map((s) => D.fmtMonth(s.month, true)),
          series: [
            { label: 'Valor atual', data: series.map((s) => s.current), color: (S.INV_TYPES[inv.type] || S.INV_TYPES.outros).color },
            { label: 'Valor investido', data: series.map((s) => s.invested), color: th.muted },
          ],
          yZero: true,
        });
      },
    });
  }
  Views.investments.details = openDetails;

  function exportCSV() {
    const pf = S.portfolio();
    const rows = [['Posição em', D.fmt(D.today())], [], ['Investimento', 'Tipo', 'Instituição', 'Rentabilidade contratada', 'Vencimento', 'Quantidade', 'Investido', 'Valor atual', 'Rendimento', 'Rendimento %', 'Atualizado em']];
    for (const r of pf.list) rows.push([r.inv.name, S.INV_TYPES[r.inv.type]?.label || '', r.inv.institution || '', r.inv.rate || '', r.inv.maturity ? D.fmt(r.inv.maturity) : '', r.qty || '', M.plain(r.invested), M.plain(r.current), M.plain(r.gain), M.plain(r.gainPct * 100), r.valueDate ? D.fmt(r.valueDate) : '']);
    rows.push([], ['Movimentações'], ['Data', 'Investimento', 'Tipo', 'Valor', 'Quantidade', 'Preço unitário', 'Observação']);
    const mvs = [];
    for (const i of S.investments(true)) for (const m of i.movements) mvs.push([m.date, i.name, S.INV_KIND[m.kind].label, m.amount, m.quantity, m.unitPrice, m.note]);
    mvs.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    for (const m of mvs) rows.push([D.fmt(m[0]), m[1], m[2], M.plain(m[3]), m[4] || '', m[5] ? M.plain(m[5]) : '', m[6] || '']);
    window.api.exportText(toCSV(rows), `investimentos-${D.today()}.csv`, [{ name: 'CSV', extensions: ['csv'] }]).then((f) => f && UI.toast('CSV exportado.', { type: 'success' }));
  }

  // ---------------- FORMULÁRIOS ----------------
  F.investment = function ({ id, after } = {}) {
    const inv = id ? S.inv(id) : { type: 'tesouro', name: '', institution: 'Tesouro Direto', rate: '', maturity: '', notes: '', title: 'Tesouro Selic', year: '' };
    const typeOpts = Object.entries(S.INV_TYPES).map(([k, v]) => `<option value="${k}" ${inv.type === k ? 'selected' : ''}>${v.label}</option>`).join('');
    UI.modal({
      title: id ? 'Editar investimento' : 'Novo investimento', wide: true,
      body: `<form class="form" id="invForm" autocomplete="off">
        <div class="grid-2">
          <div class="field"><label>Tipo</label><select name="type">${typeOpts}</select></div>
          <div class="field"><label>Instituição / corretora</label><input name="institution" value="${esc(inv.institution || '')}" placeholder="Ex.: Tesouro Direto, Nubank, XP, Inter"></div>
        </div>
        <div class="grid-2 tesouro-only">
          <div class="field"><label>Título do Tesouro</label><select name="title">${S.TESOURO_TITLES.map((x) => `<option ${inv.title === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
          <div class="field"><label>Ano do título</label><input name="year" inputmode="numeric" value="${esc(inv.year || '')}" placeholder="Ex.: 2050"><small class="hint">É o ano que aparece no nome do título (ex.: Renda+ 2050).</small></div>
        </div>
        <div class="field"><label>Nome</label><input name="name" value="${esc(inv.name)}" placeholder="Ex.: Tesouro Renda+ Aposentadoria Extra 2050, CDB Banco X, HGLG11" required></div>
        <div class="grid-2">
          <div class="field"><label>Rentabilidade contratada (opcional)</label><input name="rate" value="${esc(inv.rate || '')}" placeholder="Ex.: IPCA + 6,80% a.a., 110% do CDI"></div>
          <div class="field"><label>Vencimento (opcional)</label><input type="date" name="maturity" value="${inv.maturity || ''}"></div>
        </div>
        ${id ? '' : `
        <h4>Posição que você já tem</h4>
        <p class="hint">Se você já investiu nele antes, informe o total aplicado até hoje. Novos aportes você registra depois, um a um.</p>
        <div class="grid-4">
          <div class="field"><label>Total aplicado</label>${F.moneyInput('initAmount', '')}</div>
          <div class="field"><label>Data da 1ª aplicação</label><input type="date" name="initDate" value="${D.today()}"></div>
          <div class="field"><label>Quantidade (opcional)</label><input name="initQty" inputmode="decimal" placeholder="Ex.: 1,25"></div>
          <div class="field"><label>Valor atual bruto (opcional)</label>${F.moneyInput('initValue', '')}</div>
        </div>
        <label class="check-row"><input type="checkbox" name="debit"> <span>Debitar o total aplicado de uma conta agora</span></label>
        <div class="field hidden" id="debitAcc"><label>Conta</label><select name="accountId">${UI.accountOptions()}</select></div>`}
        <div class="field"><label>Observações</label><textarea name="notes" rows="2">${esc(inv.notes || '')}</textarea></div>
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
      onMount(el, m) {
        const form = el.querySelector('#invForm');
        let nameTouched = !!id;
        form.name.addEventListener('input', () => { nameTouched = true; });
        const sync = () => {
          const isT = form.type.value === 'tesouro';
          el.querySelectorAll('.tesouro-only').forEach((x) => x.classList.toggle('hidden', !isT));
          if (isT && !nameTouched) form.name.value = `${form.title.value}${form.year.value ? ' ' + form.year.value.trim() : ''}`;
          el.querySelector('#debitAcc')?.classList.toggle('hidden', !form.debit?.checked);
        };
        form.addEventListener('change', sync);
        form.year.addEventListener('input', sync);
        form.type.addEventListener('change', () => {
          if (form.type.value === 'tesouro' && !form.institution.value) form.institution.value = 'Tesouro Direto';
          if (form.type.value !== 'tesouro' && form.institution.value === 'Tesouro Direto') form.institution.value = '';
        });
        sync();
        el.querySelector('[data-ok]').addEventListener('click', () => {
          const d = UI.formData(form);
          if (!d.name.trim()) { UI.toast('Dê um nome para o investimento.', { type: 'warning' }); form.name.focus(); return; }
          const data = { id, type: d.type, name: d.name.trim(), institution: d.institution.trim(), rate: d.rate.trim(), maturity: d.maturity || null, notes: d.notes,
            title: d.type === 'tesouro' ? d.title : null, year: d.type === 'tesouro' ? d.year.trim() : null };
          const saved = S.saveInvestment(data);
          if (!id) {
            const amt = M.parse(d.initAmount);
            const qty = parseQtyPrecise(d.initQty);
            if (amt > 0) {
              S.addMovement(saved.id, { kind: 'buy', date: d.initDate || D.today(), amount: amt, quantity: qty, unitPrice: qty ? M.round(amt / qty) : null, note: 'Posição inicial' }, d.debit ? d.accountId : null);
            }
            const val = M.parse(d.initValue);
            if (val > 0) S.addMovement(saved.id, { kind: 'value', date: D.today(), amount: val, quantity: null, unitPrice: qty ? M.round(val / qty) : null });
          }
          m.close();
          UI.toast(id ? 'Investimento atualizado.' : 'Investimento adicionado.', { type: 'success' });
          if (after) after();
          else if (!id && App.current !== 'investments') App.go('investments');
        });
      },
    });
  };

  F.invMovement = function (invId, kind = 'buy', { after } = {}) {
    const inv = S.inv(invId);
    const st = S.invStats(inv);
    const accs = S.accounts();
    UI.modal({
      title: esc(inv.name),
      body: `<form class="form" id="mvForm" autocomplete="off">
        <div class="seg seg-type seg-4">
          ${Object.entries(S.INV_KIND).map(([k, v]) => `<label><input type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}><span>${Icon.any(v.icon, 14)} ${k === 'value' ? 'Atualizar valor' : k === 'income' ? 'Rendimento' : v.label}</span></label>`).join('')}
        </div>
        <p class="hint" id="mvHint"></p>
        <div class="grid-2">
          <div class="field field-amount"><label id="amtLabel">Valor</label>${F.moneyInput('amount', '', 'autofocus')}</div>
          <div class="field"><label>Data</label><input type="date" name="date" value="${D.today()}"></div>
        </div>
        <div class="grid-2 qty-row">
          <div class="field"><label>Quantidade (opcional)</label><input name="quantity" inputmode="decimal" placeholder="Ex.: 0,35"></div>
          <div class="field"><label id="puLabel">Preço unitário (opcional)</label>${F.moneyInput('unitPrice', '')}</div>
        </div>
        <small class="hint qty-row" id="calcHint"></small>
        <div class="acc-row">
          <label class="check-row"><input type="checkbox" name="link" ${accs.length && kind === 'buy' ? 'checked' : ''} ${accs.length ? '' : 'disabled'}> <span id="linkLabel">Debitar da conta</span></label>
          <div class="field" id="linkAcc"><select name="accountId">${UI.accountOptions(accs.find((a) => a.type === 'corrente')?.id)}</select></div>
        </div>
        <div class="field"><label>Observação</label><input name="note" placeholder="opcional"></div>
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
      onMount(el, m) {
        const form = el.querySelector('#mvForm');
        const getKind = () => form.querySelector('input[name=kind]:checked').value;
        let lastKind = null;
        const sync = () => {
          const k = getKind();
          const hint = {
            buy: 'Dinheiro que você colocou neste investimento. Se debitar da conta, ele sai do saldo da conta (não conta como despesa).',
            sell: 'Dinheiro que você retirou (valor líquido recebido). Se creditar na conta, ele volta para o saldo da conta.',
            income: 'Juros, cupons, dividendos ou aluguéis pagos em dinheiro (ex.: cupom semestral do IPCA+ com juros, pagamento mensal do Renda+ após a conversão).',
            value: `Informe quanto o investimento vale hoje (valor bruto do extrato). Valor atual registrado: ${M.fmt(st.current, { force: true })}.`,
          }[k];
          el.querySelector('#mvHint').textContent = hint;
          el.querySelector('#amtLabel').textContent = k === 'value' ? 'Valor atual (bruto)' : k === 'sell' ? 'Valor resgatado' : k === 'income' ? 'Valor recebido' : 'Valor aplicado';
          el.querySelector('#puLabel').textContent = k === 'value' ? 'Preço unitário atual (opcional)' : 'Preço unitário (opcional)';
          el.querySelectorAll('.qty-row').forEach((x) => x.classList.toggle('hidden', k === 'income'));
          el.querySelector('.qty-row .field:first-child')?.classList.toggle('hidden', k === 'value');
          el.querySelector('.acc-row').classList.toggle('hidden', k === 'value');
          el.querySelector('#linkLabel').textContent = k === 'buy' ? 'Debitar da conta' : 'Creditar na conta';
          if (k !== lastKind && lastKind !== null && accs.length) form.link.checked = k !== 'value';
          el.querySelector('#linkAcc').classList.toggle('hidden', !form.link.checked);
          lastKind = k;
          calc();
        };
        const calc = () => {
          const k = getKind();
          const q = k === 'value' ? st.qty : parseQtyPrecise(form.quantity.value);
          const pu = M.parse(form.unitPrice.value);
          const amt = M.parse(form.amount.value);
          const h = el.querySelector('#calcHint');
          if (q && pu && !amt) h.textContent = `= ${M.fmt(q * pu, { force: true })} (será usado como valor)`;
          else if (q && amt && !pu && k !== 'value') h.textContent = `Preço unitário: ${M.fmt(amt / q, { force: true })}`;
          else if (k === 'value' && st.qty) h.textContent = `Você tem ${qtyFmt(st.qty)} unidades: informe o preço unitário atual e o valor é calculado.`;
          else h.textContent = '';
        };
        form.addEventListener('change', sync);
        form.addEventListener('input', calc);
        sync();
        el.querySelector('[data-ok]').addEventListener('click', () => {
          const d = UI.formData(form);
          const k = d.kind;
          const q = k === 'value' ? null : parseQtyPrecise(d.quantity);
          const pu = M.parse(d.unitPrice) || null;
          let amt = M.parse(d.amount);
          if (!amt && pu) amt = M.round((k === 'value' ? st.qty : q || 0) * pu);
          if (!(amt > 0)) { UI.toast('Informe o valor.', { type: 'warning' }); form.amount.focus(); return; }
          if (k === 'sell' && q && q > st.qty + 1e-9 && st.qty > 0) { UI.toast(`Você tem só ${qtyFmt(st.qty)} unidades.`, { type: 'warning' }); return; }
          S.snapshot('movimentação de investimento');
          S.addMovement(invId, { kind: k, date: d.date || D.today(), amount: amt, quantity: q, unitPrice: pu || (q ? M.round(amt / q) : null), note: d.note }, d.link && k !== 'value' ? d.accountId : null);
          m.close();
          UI.toast(`${S.INV_KIND[k].label} registrado${k === 'value' ? 'a' : ''}.`, { type: 'success', action: () => S.undo() });
          if (after) after();
        });
      },
    });
  };

  F.investBulkUpdate = function () {
    const list = S.portfolio().list;
    if (!list.length) return;
    UI.modal({
      title: '🔄 Atualizar valores dos investimentos', wide: true,
      body: `<form class="form" id="bulkForm">
        <p class="hint">Copie o valor bruto atual de cada investimento do extrato da corretora ou do site do Tesouro Direto. Deixe em branco o que não quiser atualizar.</p>
        <div class="field" style="max-width:220px"><label>Data da posição</label><input type="date" name="date" value="${D.today()}"></div>
        <table class="table table-sm"><thead><tr><th>Investimento</th><th class="ta-r">Valor registrado</th><th>Atualizado</th><th style="width:220px">Valor atual</th></tr></thead><tbody>
        ${list.map((r) => `<tr><td>${Icon.any(S.INV_TYPES[r.inv.type]?.icon, 14)} ${esc(r.inv.name)}</td><td class="ta-r">${M.fmt(r.current, { force: true })}</td>
          <td class="muted ${r.stale ? 'warn-text' : ''}">${r.valueDate ? D.fmt(r.valueDate) : 'nunca'}</td>
          <td>${F.moneyInput('v_' + r.inv.id, '')}</td></tr>`).join('')}
        </tbody></table>
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar valores</button>`,
      onMount(el, m) {
        el.querySelector('[data-ok]').addEventListener('click', () => {
          const d = UI.formData(el.querySelector('#bulkForm'));
          const upd = list.map((r) => ({ id: r.inv.id, value: M.parse(d['v_' + r.inv.id]) })).filter((x) => x.value > 0);
          if (!upd.length) { UI.toast('Nenhum valor informado.', { type: 'warning' }); return; }
          S.bulkUpdateValues(upd, d.date || D.today());
          m.close();
          UI.toast(`${upd.length} ${upd.length > 1 ? 'valores atualizados' : 'valor atualizado'}.`, { type: 'success', action: () => S.undo() });
        });
      },
    });
  };
})();
