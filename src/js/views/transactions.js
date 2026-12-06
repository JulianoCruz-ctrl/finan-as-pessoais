// Lançamentos: lista com filtros, busca, seleção em massa, exportação/importação CSV
(function () {
  const { D, M, esc, toCSV } = U;
  const state = {
    mode: 'month', // month | custom | all
    month: null,
    start: null,
    end: null,
    type: 'all',
    categoryId: '',
    accountId: '',
    status: '',
    tag: '',
    search: '',
    selected: new Set(),
    sort: 'date-desc',
  };

  function period() {
    if (state.mode === 'all') return { start: null, end: null };
    if (state.mode === 'custom') return { start: state.start, end: state.end };
    const ym = state.month || D.month(D.today());
    return { start: D.monthStart(ym), end: D.monthEnd(ym) };
  }

  function rows() {
    const p = period();
    const list = S.query({ ...p, type: state.type, categoryId: state.categoryId, accountId: state.accountId, status: state.status, tag: state.tag, search: state.search });
    const [k, dir] = state.sort.split('-');
    const mul = dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (k === 'amount') return (a.amount - b.amount) * mul;
      if (a.date !== b.date) return (a.date < b.date ? -1 : 1) * mul;
      return ((a.createdAt || 0) - (b.createdAt || 0)) * mul;
    });
    return list;
  }

  window.Views = window.Views || {};
  Views.transactions = {
    title: 'Lançamentos',
    state,
    focusSearch() {
      const i = document.querySelector('#txSearch');
      if (i) { i.focus(); i.select(); }
    },
    render(el) {
      const ym = state.month || D.month(D.today());
      const list = rows();
      const p = period();
      let inc = 0, exp = 0;
      for (const t of list) {
        if (t.type === 'income' && !t.cardId) inc += t.amount;
        else if (t.type === 'expense') exp += t.amount;
        else if (t.type === 'income' && t.cardId) exp -= t.amount;
      }
      // remove seleção de itens que sumiram
      const ids = new Set(list.map((t) => t.id));
      [...state.selected].forEach((id) => !ids.has(id) && state.selected.delete(id));

      const groups = U.groupBy(list, (t) => (state.sort.startsWith('date') ? t.date : 'all'));
      const tags = S.allTags();
      const today = D.today();

      el.innerHTML = `
        <div class="page-head">
          <div class="row-inline">
            <div class="seg seg-sm">
              <label><input type="radio" name="pmode" value="month" ${state.mode === 'month' ? 'checked' : ''}><span>Mês</span></label>
              <label><input type="radio" name="pmode" value="custom" ${state.mode === 'custom' ? 'checked' : ''}><span>Período</span></label>
              <label><input type="radio" name="pmode" value="all" ${state.mode === 'all' ? 'checked' : ''}><span>Tudo</span></label>
            </div>
            ${state.mode === 'month' ? UI.monthNav(ym) : ''}
            ${state.mode === 'custom' ? `<div class="row-inline"><input type="date" id="pStart" value="${state.start || D.monthStart(ym)}"><span class="muted">até</span><input type="date" id="pEnd" value="${state.end || D.monthEnd(ym)}"></div>` : ''}
          </div>
          <div class="row-inline">
            <button class="btn btn-ghost btn-sm" id="impCsv" title="Importar extrato CSV">⬆ Importar CSV</button>
            <button class="btn btn-ghost btn-sm" id="expCsv" title="Exportar a lista filtrada">⬇ Exportar CSV</button>
          </div>
        </div>

        <div class="filters">
          <div class="search"><span>🔎</span><input id="txSearch" placeholder="Buscar descrição, valor, etiqueta… (Ctrl+F)" value="${esc(state.search)}"></div>
          <select id="fType">
            <option value="all">Todos os tipos</option>
            <option value="expense" ${state.type === 'expense' ? 'selected' : ''}>Despesas</option>
            <option value="income" ${state.type === 'income' ? 'selected' : ''}>Receitas</option>
            <option value="transfer" ${state.type === 'transfer' ? 'selected' : ''}>Transferências / faturas</option>
          </select>
          <select id="fCat"><option value="">Todas as categorias</option>
            <optgroup label="Despesas">${S.categories('expense').map((c) => `<option value="${c.id}" ${state.categoryId === c.id ? 'selected' : ''}>${esc(c.icon + ' ' + c.name)}</option>`).join('')}</optgroup>
            <optgroup label="Receitas">${S.categories('income').map((c) => `<option value="${c.id}" ${state.categoryId === c.id ? 'selected' : ''}>${esc(c.icon + ' ' + c.name)}</option>`).join('')}</optgroup>
          </select>
          <select id="fAcc">${UI.accountOptions(state.accountId, { cards: true, emptyLabel: 'Todas as contas e cartões', includeArchived: true })}</select>
          <select id="fStatus">
            <option value="">Pagos e pendentes</option>
            <option value="paid" ${state.status === 'paid' ? 'selected' : ''}>Somente pagos</option>
            <option value="pending" ${state.status === 'pending' ? 'selected' : ''}>Somente pendentes</option>
          </select>
          ${tags.length ? `<select id="fTag"><option value="">Todas as etiquetas</option>${tags.map((t) => `<option ${state.tag === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
          <select id="fSort">
            <option value="date-desc" ${state.sort === 'date-desc' ? 'selected' : ''}>Mais recentes</option>
            <option value="date-asc" ${state.sort === 'date-asc' ? 'selected' : ''}>Mais antigos</option>
            <option value="amount-desc" ${state.sort === 'amount-desc' ? 'selected' : ''}>Maior valor</option>
            <option value="amount-asc" ${state.sort === 'amount-asc' ? 'selected' : ''}>Menor valor</option>
          </select>
          ${state.search || state.type !== 'all' || state.categoryId || state.accountId || state.status || state.tag ? `<button class="btn btn-sm btn-ghost" id="fClear">Limpar filtros</button>` : ''}
        </div>

        <div class="summary-strip">
          <div><small>Receitas</small><b class="pos">${M.fmt(inc)}</b></div>
          <div><small>Despesas</small><b class="neg">${M.fmt(exp)}</b></div>
          <div><small>Saldo do período</small><b class="${inc - exp < 0 ? 'neg' : 'pos'}">${M.fmt(inc - exp, { sign: true })}</b></div>
          <div><small>Lançamentos</small><b>${list.length}</b></div>
          ${p.start ? `<div><small>Período</small><b>${D.fmt(p.start)} – ${D.fmt(p.end)}</b></div>` : ''}
        </div>

        ${state.selected.size ? `<div class="bulk-bar">
          <b>${state.selected.size} selecionado(s)</b>
          <button class="btn btn-sm" id="bPaid">Marcar como pago</button>
          <button class="btn btn-sm" id="bUnpaid">Marcar como pendente</button>
          <select id="bCat" class="sm"><option value="">Mudar categoria…</option>${S.categories().map((c) => `<option value="${c.id}">${esc(c.icon + ' ' + c.name)} (${c.type === 'income' ? 'receita' : 'despesa'})</option>`).join('')}</select>
          <button class="btn btn-sm btn-danger" id="bDel">Excluir</button>
          <button class="btn btn-sm btn-ghost" id="bNone">Limpar seleção</button>
        </div>` : ''}

        <div class="panel panel-flush">
          ${list.length ? `<table class="table tx-table">
            <thead><tr>
              <th class="w-check"><input type="checkbox" id="selAll" ${state.selected.size && state.selected.size === list.length ? 'checked' : ''}></th>
              <th>Descrição</th><th>Categoria</th><th>Conta / cartão</th><th>Data</th><th class="ta-r">Valor</th><th class="ta-c">Situação</th><th class="w-act"></th>
            </tr></thead>
            <tbody>
            ${[...groups.entries()].map(([d, items]) => {
              const dayNet = items.reduce((s, t) => s + (t.type === 'income' && !t.cardId ? t.amount : t.type === 'expense' ? -t.amount : t.type === 'income' ? t.amount : 0), 0);
              return (state.sort.startsWith('date') ? `<tr class="day-row"><td colspan="8"><span>${esc(D.fmtLong(d))}</span><span class="${dayNet < 0 ? 'neg' : 'pos'}">${M.fmt(dayNet, { sign: true })}</span></td></tr>` : '') +
                items.map((t) => row(t, today)).join('');
            }).join('')}
            </tbody></table>` : UI.empty('🔍', 'Nenhum lançamento encontrado', 'Ajuste os filtros ou adicione um novo lançamento.', `<button class="btn btn-primary" id="emptyAdd">+ Novo lançamento</button>`)}
        </div>`;

      // eventos
      el.querySelectorAll('input[name=pmode]').forEach((r) => r.addEventListener('change', () => { state.mode = r.value; App.render(); }));
      UI.bindMonthNav(el, () => ym, (v) => { state.month = v; App.render(); });
      el.querySelector('#pStart')?.addEventListener('change', (e) => { state.start = e.target.value; App.render(); });
      el.querySelector('#pEnd')?.addEventListener('change', (e) => { state.end = e.target.value; App.render(); });
      if (state.mode === 'custom' && !state.start) { state.start = D.monthStart(ym); state.end = D.monthEnd(ym); }
      let st;
      const search = el.querySelector('#txSearch');
      search.addEventListener('input', () => {
        clearTimeout(st);
        st = setTimeout(() => { state.search = search.value; App.render(); const s = document.querySelector('#txSearch'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 250);
      });
      const bindSel = (id, key) => el.querySelector(id)?.addEventListener('change', (e) => { state[key] = e.target.value; App.render(); });
      bindSel('#fType', 'type'); bindSel('#fCat', 'categoryId'); bindSel('#fAcc', 'accountId'); bindSel('#fStatus', 'status'); bindSel('#fTag', 'tag'); bindSel('#fSort', 'sort');
      el.querySelector('#fClear')?.addEventListener('click', () => { Object.assign(state, { search: '', type: 'all', categoryId: '', accountId: '', status: '', tag: '' }); App.render(); });
      el.querySelector('#emptyAdd')?.addEventListener('click', () => F.transaction());

      el.querySelectorAll('tr[data-id]').forEach((tr) => {
        tr.addEventListener('dblclick', () => openTx(tr.dataset.id));
      });
      el.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => openTx(b.dataset.open)));
      el.querySelectorAll('[data-dup]').forEach((b) => b.addEventListener('click', () => { S.duplicateTransaction(b.dataset.dup); UI.toast('Lançamento duplicado com a data de hoje.', { type: 'success' }); }));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => F.deleteTx(b.dataset.del)));
      el.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
        const t = S.tx(b.dataset.toggle);
        if (t.paid) S.setPaid(t.id, false); else F.payTx(t.id);
      }));
      el.querySelectorAll('.sel').forEach((c) => c.addEventListener('change', () => {
        if (c.checked) state.selected.add(c.value); else state.selected.delete(c.value);
        App.render();
      }));
      el.querySelector('#selAll')?.addEventListener('change', (e) => {
        if (e.target.checked) list.forEach((t) => state.selected.add(t.id)); else state.selected.clear();
        App.render();
      });
      el.querySelector('#bPaid')?.addEventListener('click', () => { S.snapshot('marcar pagos'); state.selected.forEach((id) => { const t = S.tx(id); if (t && !t.cardId) t.paid = true; }); state.selected.clear(); S.commit(); });
      el.querySelector('#bUnpaid')?.addEventListener('click', () => { S.snapshot('marcar pendentes'); state.selected.forEach((id) => { const t = S.tx(id); if (t && !t.cardId) t.paid = false; }); state.selected.clear(); S.commit(); });
      el.querySelector('#bCat')?.addEventListener('change', (e) => {
        const c = S.cat(e.target.value); if (!c) return;
        S.snapshot('mudar categoria');
        let n = 0;
        state.selected.forEach((id) => { const t = S.tx(id); if (t && t.type === c.type) { t.categoryId = c.id; n++; } });
        state.selected.clear(); S.commit();
        UI.toast(`${n} lançamento(s) atualizados.`, { type: 'success', action: () => S.undo() });
      });
      el.querySelector('#bDel')?.addEventListener('click', async () => {
        const n = state.selected.size;
        if (!(await UI.confirm({ title: 'Excluir lançamentos', danger: true, okLabel: 'Excluir', message: `Excluir ${n} lançamento(s) selecionado(s)?` }))) return;
        S.deleteMany([...state.selected]); state.selected.clear();
        UI.toast(`${n} excluído(s).`, { action: () => S.undo() });
      });
      el.querySelector('#bNone')?.addEventListener('click', () => { state.selected.clear(); App.render(); });
      el.querySelector('#expCsv').addEventListener('click', () => exportCSV(list));
      el.querySelector('#impCsv').addEventListener('click', () => Views.importCSV());
    },
  };

  function openTx(id) {
    const t = S.tx(id);
    if (t.investmentId && S.inv(t.investmentId)) { Views.investments.open(t.investmentId); return; }
    if (t.type === 'cardpay') {
      UI.confirm({ title: 'Pagamento de fatura', message: `${esc(t.description)} — ${M.fmt(t.amount)} em ${D.fmt(t.date)}.<br>Deseja excluir este pagamento?`, okLabel: 'Excluir pagamento', danger: true })
        .then((ok) => { if (ok) { S.deleteTransaction(id); UI.toast('Pagamento excluído.', { action: () => S.undo() }); } });
      return;
    }
    F.transaction({ id });
  }

  function row(t, today) {
    const cat = t.type === 'transfer' ? (t.investmentId ? '<span class="muted">📈 Investimento</span>' : '<span class="muted">⇄ Transferência</span>') : t.type === 'cardpay' ? '<span class="muted">💳 Pagamento de fatura</span>' : `${UI.catBadge(t.categoryId)} ${esc(S.cat(t.categoryId)?.name || 'Sem categoria')}`;
    const src = t.type === 'transfer' ? esc(S.transferLabel(t)) : esc(S.sourceLabel(t)) + (t.invoice ? `<small class="muted"> · fatura ${D.fmtMonth(t.invoice, true)}</small>` : '');
    let status;
    if (t.cardId && t.type !== 'cardpay') status = `<span class="pill pill-muted">no cartão</span>`;
    else if (t.paid) status = `<button class="pill pill-good" data-toggle="${t.id}" title="Clique para marcar como pendente">${t.type === 'income' ? 'Recebido' : 'Pago'}</button>`;
    else status = `<button class="pill ${t.date < today ? 'pill-critical' : 'pill-warning'}" data-toggle="${t.id}" title="Clique para confirmar">${t.date < today ? 'Atrasado' : 'Pendente'}</button>`;
    const badges = [
      t.installments ? `<span class="badge">${t.installment}/${t.installments}</span>` : '',
      t.recurringId ? `<span class="badge" title="Recorrente">🔁</span>` : '',
      ...(t.tags || []).map((x) => `<span class="badge badge-tag">#${esc(x)}</span>`),
    ].join('');
    return `<tr data-id="${t.id}" class="${state.selected.has(t.id) ? 'selected' : ''}">
      <td class="w-check"><input type="checkbox" class="sel" value="${t.id}" ${state.selected.has(t.id) ? 'checked' : ''}></td>
      <td><div class="desc">${esc(t.description)} ${badges}</div>${t.notes ? `<small class="muted">${esc(t.notes)}</small>` : ''}</td>
      <td>${cat}</td>
      <td>${src}</td>
      <td class="nowrap">${D.fmt(t.date)}</td>
      <td class="ta-r nowrap">${UI.signed(t)}</td>
      <td class="ta-c">${status}</td>
      <td class="w-act"><div class="row-actions">
        <button class="icon-btn" data-open="${t.id}" title="Editar">✎</button>
        ${t.type !== 'cardpay' ? `<button class="icon-btn" data-dup="${t.id}" title="Duplicar">⧉</button>` : ''}
        <button class="icon-btn danger" data-del="${t.id}" title="Excluir">🗑</button>
      </div></td></tr>`;
  }

  const TYPE_LABEL = { income: 'Receita', expense: 'Despesa', transfer: 'Transferência', cardpay: 'Pagamento de fatura' };
  function exportCSV(list) {
    const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta/Cartão', 'Conta destino', 'Fatura', 'Parcela', 'Valor', 'Situação', 'Etiquetas', 'Observações']];
    for (const t of list) {
      rows.push([
        D.fmt(t.date), TYPE_LABEL[t.type], t.description, S.cat(t.categoryId)?.name || '', S.sourceLabel(t).replace('💳 ', ''),
        t.type === 'transfer' ? S.transferLabel(t).split(' → ')[1] : '', t.invoice || '', t.installments ? `${t.installment}/${t.installments}` : '',
        M.plain(t.type === 'expense' || t.type === 'cardpay' ? -t.amount : t.amount), t.cardId && t.type !== 'cardpay' ? 'cartão' : t.paid ? 'pago' : 'pendente',
        (t.tags || []).join(', '), t.notes || '',
      ]);
    }
    window.api.exportText(toCSV(rows), `lancamentos-${D.today()}.csv`, [{ name: 'CSV', extensions: ['csv'] }]).then((p) => p && UI.toast('CSV exportado.', { type: 'success' }));
  }
  Views.exportCSV = exportCSV;

  // ---------- Importação de extrato CSV ----------
  Views.importCSV = async function () {
    const file = await window.api.importText([{ name: 'CSV / TXT', extensions: ['csv', 'txt'] }]);
    if (!file) return;
    const rows = U.parseCSV(file.content);
    if (rows.length < 2) { UI.toast('Arquivo vazio ou não reconhecido.', { type: 'warning' }); return; }
    const header = rows[0].map((h) => h.trim());
    const guess = (re) => header.findIndex((h) => re.test(h.toLowerCase()));
    const colDate = Math.max(0, guess(/data|date/));
    const colDesc = guess(/descri|hist|title|lan[cç]amento|estabelecimento|memo/);
    const colVal = guess(/valor|amount|quantia|value/);
    const colCat = guess(/categoria|category/);
    const opt = (sel) => `<option value="-1">—</option>` + header.map((h, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(h || 'Coluna ' + (i + 1))}</option>`).join('');
    UI.modal({
      title: 'Importar extrato CSV', wide: true,
      body: `<form class="form" id="impForm">
        <p class="muted">Arquivo: ${esc(file.path)} · ${rows.length - 1} linhas. Indique as colunas:</p>
        <div class="grid-4">
          <div class="field"><label>Data</label><select name="cDate">${opt(colDate)}</select></div>
          <div class="field"><label>Descrição</label><select name="cDesc">${opt(colDesc)}</select></div>
          <div class="field"><label>Valor</label><select name="cVal">${opt(colVal)}</select></div>
          <div class="field"><label>Categoria (opcional)</label><select name="cCat">${opt(colCat)}</select></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Importar para</label><select name="dest">${UI.accountOptions('', { cards: true })}</select></div>
          <div class="field"><label>Sinal dos valores</label><select name="sign">
            <option value="auto">Negativo = despesa, positivo = receita</option>
            <option value="expense">Todos são despesas (ex.: fatura de cartão)</option>
            <option value="inverted">Positivo = despesa, negativo = receita/estorno</option>
          </select></div>
        </div>
        <label class="check-row"><input type="checkbox" name="skipDup" checked> <span>Ignorar lançamentos que já existem (mesma data, valor e descrição)</span></label>
        <div class="preview" id="impPrev"></div>
      </form>`,
      footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Importar</button>`,
      onMount(el, m) {
        const form = el.querySelector('#impForm');
        const parseDate = (s) => {
          s = (s || '').trim();
          let mm;
          if ((mm = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${mm[1]}-${mm[2]}-${mm[3]}`;
          if ((mm = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) {
            let y = mm[3].length === 2 ? '20' + mm[3] : mm[3];
            return `${y}-${mm[2].padStart(2, '0')}-${mm[1].padStart(2, '0')}`;
          }
          return null;
        };
        const build = () => {
          const d = UI.formData(form);
          const ci = (k) => Number(d[k]);
          const out = [];
          for (const r of rows.slice(1)) {
            const date = parseDate(r[ci('cDate')]);
            const rawV = (r[ci('cVal')] || '').trim();
            let v = M.parse(rawV);
            if (rawV.includes('-') && v > 0) v = -v;
            if (!date || !v) continue;
            let type;
            if (d.sign === 'expense') type = 'expense';
            else if (d.sign === 'inverted') type = v > 0 ? 'expense' : 'income';
            else type = v < 0 ? 'expense' : 'income';
            const desc = ci('cDesc') >= 0 ? (r[ci('cDesc')] || '').trim() : 'Importado';
            let categoryId = null;
            if (ci('cCat') >= 0) {
              const cn = (r[ci('cCat')] || '').trim().toLowerCase();
              categoryId = S.categories(type).find((c) => c.name.toLowerCase() === cn)?.id || null;
            }
            if (!categoryId) {
              const s = S.descriptionSuggestions().find((x) => x.description.toLowerCase() === desc.toLowerCase() && x.type === type);
              if (s) categoryId = s.categoryId;
            }
            out.push({ date, description: desc, amount: Math.abs(v), type, categoryId });
          }
          return out;
        };
        const preview = () => {
          const list = build();
          el.querySelector('#impPrev').innerHTML = `<p><b>${list.length}</b> lançamentos reconhecidos. Prévia:</p>
            <table class="table table-sm"><tbody>${list.slice(0, 8).map((x) => `<tr><td>${D.fmt(x.date)}</td><td>${esc(x.description)}</td><td>${esc(S.cat(x.categoryId)?.name || '—')}</td><td class="ta-r ${x.type === 'income' ? 'pos' : 'neg'}">${x.type === 'income' ? '+' : '−'}${M.fmt(x.amount, { force: true })}</td></tr>`).join('')}</tbody></table>`;
        };
        form.addEventListener('change', preview);
        preview();
        el.querySelector('[data-ok]').addEventListener('click', () => {
          const d = UI.formData(form);
          if (!d.dest) { UI.toast('Escolha a conta ou cartão de destino.', { type: 'warning' }); return; }
          const list = build();
          S.snapshot('importar CSV');
          const isCard = d.dest.startsWith('card:');
          const existing = new Set(S.data.transactions.map((t) => `${t.date}|${t.amount}|${t.description.toLowerCase()}`));
          let n = 0, skipped = 0;
          for (const x of list) {
            if (d.skipDup && existing.has(`${x.date}|${x.amount}|${x.description.toLowerCase()}`)) { skipped++; continue; }
            const t = { id: U.uid(), type: x.type, description: x.description, amount: M.round(x.amount), date: x.date, categoryId: x.categoryId,
              accountId: isCard ? null : d.dest, cardId: isCard ? d.dest.slice(5) : null, toAccountId: null, paid: true, notes: '', tags: ['importado'], createdAt: Date.now() };
            if (t.cardId) t.invoice = S.invoiceFor(S.card(t.cardId), t.date);
            S.data.transactions.push(t);
            n++;
          }
          S.commit();
          m.close();
          UI.toast(`${n} lançamentos importados${skipped ? `, ${skipped} duplicados ignorados` : ''}.`, { type: 'success', action: () => S.undo(), timeout: 6000 });
        });
      },
    });
  };
})();
