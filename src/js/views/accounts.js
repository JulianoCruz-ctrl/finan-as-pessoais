// Contas bancárias e cartões de crédito
(function () {
  const { D, M, esc } = U;

  window.Views = window.Views || {};

  Views.accounts = {
    title: 'Contas',
    state: { showArchived: false },
    render(el) {
      const st = this.state;
      const accs = S.accounts(true).filter((a) => st.showArchived || !a.archived);
      const total = S.totalBalance();
      const monthEnd = D.monthEnd(D.month(D.today()));
      const series = S.balanceSeries(D.month(D.today()), 12);

      el.innerHTML = `
        <div class="page-head">
          <div><p class="muted">Saldo total</p><h2 class="big ${total < 0 ? 'neg' : ''}">${M.fmt(total)}</h2></div>
          <div class="row-inline">
            ${S.data.accounts.some((a) => a.archived) ? `<label class="check-row"><input type="checkbox" id="showArch" ${st.showArchived ? 'checked' : ''}> <span>Mostrar arquivadas</span></label>` : ''}
            <button class="btn" id="newTransfer">⇄ Transferir</button>
            <button class="btn btn-primary" id="newAcc">+ Nova conta</button>
          </div>
        </div>
        ${accs.length ? `<div class="acc-grid">${accs.map((a) => {
          const bal = S.accountBalance(a.id);
          const pend = S.accountPending(a.id, monthEnd);
          return `<div class="acc-card ${a.archived ? 'archived' : ''}" style="--c:${a.color}">
            <div class="acc-top"><span class="acc-icon">${Icon(a.type === 'carteira' ? 'wallet' : a.type === 'poupanca' ? 'piggy-bank' : a.type === 'investimento' ? 'trending-up' : 'landmark', 20)}</span>
              <div><b>${esc(a.name)}</b><small>${esc(S.ACCOUNT_TYPES[a.type] || '')}${a.archived ? ' · arquivada' : ''}${a.includeInTotal === false ? ' · fora do total' : ''}</small></div></div>
            <div class="acc-bal ${bal < 0 ? 'neg' : ''}">${M.fmt(bal)}</div>
            <div class="acc-pend">
              <span>Previsto fim do mês: <b>${M.fmt(bal + pend.inc - pend.exp)}</b></span>
              ${pend.inc ? `<span class="pos">+${M.fmt(pend.inc)} a receber</span>` : ''}
              ${pend.exp ? `<span class="neg">−${M.fmt(pend.exp)} a pagar</span>` : ''}
            </div>
            <div class="acc-actions">
              <button class="btn btn-xs btn-ghost" data-stmt="${a.id}">Extrato</button>
              <button class="btn btn-xs btn-ghost" data-adj="${a.id}">Ajustar saldo</button>
              <button class="btn btn-xs btn-ghost" data-edit="${a.id}">Editar</button>
              ${a.archived ? `<button class="btn btn-xs btn-ghost" data-unarch="${a.id}">Reativar</button>` : `<button class="btn btn-xs btn-danger-ghost" data-del="${a.id}">${S.accountHasTx(a.id) ? 'Arquivar' : 'Excluir'}</button>`}
            </div>
          </div>`;
        }).join('')}</div>` : UI.empty('🏦', 'Nenhuma conta cadastrada', 'Cadastre suas contas bancárias, carteira e investimentos.', '<button class="btn btn-primary" id="emptyAcc">+ Nova conta</button>')}
        ${accs.length ? `<section class="panel mt"><div class="panel-head"><h3>Evolução do saldo total · 12 meses</h3><span class="muted small">saldo no fim de cada mês (lançamentos pagos)</span></div>
          <div class="chart-box h-240"><canvas id="chBal"></canvas></div></section>` : ''}`;

      el.querySelector('#newAcc')?.addEventListener('click', () => F.account());
      el.querySelector('#emptyAcc')?.addEventListener('click', () => F.account());
      el.querySelector('#newTransfer').addEventListener('click', () => {
        if (S.accounts().length < 2) { UI.toast('Você precisa de pelo menos duas contas.', { type: 'warning' }); return; }
        F.transaction({ type: 'transfer' });
      });
      el.querySelector('#showArch')?.addEventListener('change', (e) => { st.showArchived = e.target.checked; App.render(); });
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.account({ id: b.dataset.edit })));
      el.querySelectorAll('[data-adj]').forEach((b) => b.addEventListener('click', () => F.adjustBalance(b.dataset.adj)));
      el.querySelectorAll('[data-stmt]').forEach((b) => b.addEventListener('click', () => {
        Object.assign(Views.transactions.state, { accountId: b.dataset.stmt, mode: 'month', type: 'all', categoryId: '', status: '', search: '' });
        App.go('transactions');
      }));
      el.querySelectorAll('[data-unarch]').forEach((b) => b.addEventListener('click', () => { S.acc(b.dataset.unarch).archived = false; S.commit(); }));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        const a = S.acc(b.dataset.del);
        const has = S.accountHasTx(a.id);
        const ok = await UI.confirm({ title: has ? 'Arquivar conta' : 'Excluir conta', danger: true, okLabel: has ? 'Arquivar' : 'Excluir',
          message: has ? `"${esc(a.name)}" tem lançamentos. Ela será arquivada (some das listas, mas o histórico é mantido).` : `Excluir a conta "${esc(a.name)}"?` });
        if (ok) { S.deleteAccount(a.id); UI.toast('Feito.', { action: () => S.undo() }); }
      }));
      if (accs.length) {
        Charts.lines(el.querySelector('#chBal'), {
          labels: series.map((s) => D.fmtMonth(s.month, true)),
          series: [{ label: 'Saldo', data: series.map((s) => s.balance), color: Charts.theme().net }],
          fill: true,
        });
      }
    },
  };

  // ---------------- CARTÕES ----------------
  const cstate = { cardId: null, inv: null };
  const BRAND = { mastercard: 'Mastercard', visa: 'VISA', elo: 'elo', amex: 'AMEX', hipercard: 'Hipercard', outra: '' };

  Views.cards = {
    title: 'Cartões de crédito',
    open(cardId, inv) { cstate.cardId = cardId; cstate.inv = inv || null; App.go('cards'); },
    render(el) {
      const cards = S.cards();
      if (!cards.length) {
        el.innerHTML = UI.empty('💳', 'Nenhum cartão cadastrado', 'Cadastre seus cartões para acompanhar faturas, limite e compras parceladas.', '<button class="btn btn-primary" id="newCard">+ Novo cartão</button>');
        el.querySelector('#newCard').addEventListener('click', () => F.card());
        return;
      }
      if (!cstate.cardId || !S.card(cstate.cardId) || S.card(cstate.cardId).archived) cstate.cardId = cards[0].id;
      const card = S.card(cstate.cardId);
      const invs = S.cardInvoices(card.id);
      const cur = S.currentInvoice(card);
      const inv = cstate.inv && invs.includes(cstate.inv) ? cstate.inv : cur;
      const info = S.invoiceInfo(card.id, inv);
      const used = S.cardUsed(card.id);
      const idx = invs.indexOf(inv);
      const hist = [];
      for (let i = -9; i <= 2; i++) hist.push(D.addMonth(cur, i));
      const histInfo = hist.map((m) => S.invoiceInfo(card.id, m));
      const byCat = new Map();
      for (const t of info.items) if (t.type === 'expense') byCat.set(t.categoryId, (byCat.get(t.categoryId) || 0) + t.amount);
      const catList = [...byCat.entries()].map(([id, v]) => ({ id, cat: S.cat(id), total: v })).sort((a, b) => b.total - a.total);
      const future = invs.filter((m) => m > inv).map((m) => S.invoiceInfo(card.id, m)).filter((x) => x.total > 0);

      el.innerHTML = `
        <div class="cards-row">
          ${cards.map((c) => {
            const u = S.cardUsed(c.id);
            const ci = S.invoiceInfo(c.id, S.currentInvoice(c));
            return `<button class="ccard ${c.id === card.id ? 'active' : ''}" data-card="${c.id}" style="--c:${c.color}">
              <div class="ccard-top"><b>${esc(c.name)}</b><span class="ccard-brand">${BRAND[c.brand] || ''}</span></div>
              <div class="ccard-mid"><small>Fatura atual</small><span>${M.fmt(ci.total)}</span></div>
              <div class="ccard-bot"><small>Disponível ${M.fmt(Math.max(0, c.limit - u))}</small><small>vence dia ${c.dueDay}</small></div>
            </button>`;
          }).join('')}
          <button class="ccard ccard-new" id="newCard">+ Novo cartão</button>
        </div>

        <div class="grid-cards">
          <section class="panel">
            <div class="panel-head">
              <div class="month-nav">
                <button class="icon-btn" data-inv="${invs[idx - 1] || ''}" ${idx <= 0 ? 'disabled' : ''}>‹</button>
                <span class="month-label">Fatura de ${esc(D.fmtMonth(inv))}</span>
                <button class="icon-btn" data-inv="${invs[idx + 1] || D.addMonth(inv, 1)}">›</button>
                ${inv !== cur ? `<button class="btn btn-sm btn-ghost" data-inv="${cur}">Atual</button>` : ''}
              </div>
              ${UI.statusPill(info.status)}
            </div>
            <div class="inv-summary">
              <div><small>Total da fatura</small><b class="xl">${M.fmt(info.total)}</b></div>
              <div><small>Fechamento</small><b>${D.fmt(info.closing)}</b></div>
              <div><small>Vencimento</small><b>${D.fmt(info.due)}</b></div>
              <div><small>Pago</small><b class="pos">${M.fmt(info.paid)}</b></div>
              <div><small>Restante</small><b class="${info.remaining > 0 ? 'neg' : ''}">${M.fmt(info.remaining)}</b></div>
            </div>
            <div class="row-inline mb">
              <button class="btn btn-primary" id="addPurchase">+ Nova compra</button>
              ${info.remaining > 0 ? `<button class="btn" id="payInv">Pagar fatura</button>` : ''}
              <button class="btn btn-ghost" id="editCard">Editar cartão</button>
              <button class="btn btn-ghost" id="expInv">⬇ CSV</button>
              <span class="spacer"></span>
              <button class="btn btn-danger-ghost btn-sm" id="delCard">Remover cartão</button>
            </div>
            ${info.items.length ? `<table class="table">
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th class="ta-r">Valor</th><th class="w-act"></th></tr></thead>
              <tbody>${info.items.map((t) => `<tr data-id="${t.id}">
                <td class="nowrap">${D.fmt(t.date)}</td>
                <td>${esc(t.description)} ${t.installments ? `<span class="badge">${t.installment}/${t.installments}</span>` : ''}${t.recurringId ? '<span class="badge">🔁</span>' : ''}${t.type === 'income' ? '<span class="badge">estorno</span>' : ''}</td>
                <td>${UI.catBadge(t.categoryId)} ${esc(S.cat(t.categoryId)?.name || 'Sem categoria')}</td>
                <td class="ta-r nowrap">${t.type === 'income' ? `<span class="money pos">−${M.fmt(t.amount)}</span>` : UI.money(t.amount)}</td>
                <td class="w-act"><div class="row-actions"><button class="icon-btn" data-open="${t.id}">✎</button><button class="icon-btn danger" data-del="${t.id}">🗑</button></div></td>
              </tr>`).join('')}</tbody></table>` : UI.empty('🧾', 'Fatura sem lançamentos', '')}
            ${S.invoicePayments(card.id, inv).length ? `<h4 class="mt">Pagamentos desta fatura</h4><ul class="list">${S.invoicePayments(card.id, inv).map((p) => `<li class="li"><div class="li-main"><b>${D.fmt(p.date)} · ${esc(S.acc(p.accountId)?.name || '')}</b><small>${p.paid ? 'pago' : 'agendado'}</small></div>${UI.money(p.amount)}<button class="icon-btn danger" data-delpay="${p.id}" title="Excluir pagamento">🗑</button></li>`).join('')}</ul>` : ''}
          </section>

          <div class="stack">
            <section class="panel">
              <div class="panel-head"><h3>Limite</h3></div>
              <div class="limit-box">
                <div class="row-between"><span>Usado</span><b>${M.fmt(used)}</b></div>
                ${card.limit ? UI.progress(used / card.limit) : ''}
                <div class="row-between"><span class="muted">Disponível</span><b class="pos">${M.fmt(Math.max(0, card.limit - used))}</b></div>
                <div class="row-between"><span class="muted">Limite total</span><span>${M.fmt(card.limit)}</span></div>
                <div class="row-between"><span class="muted">Melhor dia de compra</span><span>dia ${card.closingDay}</span></div>
              </div>
            </section>
            <section class="panel">
              <div class="panel-head"><h3>Faturas · 12 meses</h3></div>
              <div class="chart-box h-180"><canvas id="chInv"></canvas></div>
            </section>
            ${catList.length ? `<section class="panel"><div class="panel-head"><h3>Nesta fatura, por categoria</h3></div>
              <ul class="list">${catList.slice(0, 8).map((c) => `<li class="li li-col"><div class="li-row">${UI.catBadge(c.id)}<div class="li-main"><b>${esc(c.cat?.name || 'Sem categoria')}</b></div><span>${M.fmt(c.total)}</span></div>${UI.progress(info.total ? c.total / info.total : 0, { status: 'neutral' })}</li>`).join('')}</ul></section>` : ''}
            ${future.length ? `<section class="panel"><div class="panel-head"><h3>Próximas faturas (parcelas)</h3></div>
              <ul class="list">${future.slice(0, 8).map((f) => `<li class="li li-click" data-inv="${f.inv}"><div class="li-main"><b>${esc(D.fmtMonthCap(f.inv))}</b><small>vence ${D.fmt(f.due)}</small></div>${UI.money(f.total)}</li>`).join('')}</ul></section>` : ''}
          </div>
        </div>`;

      el.querySelectorAll('[data-card]').forEach((b) => b.addEventListener('click', () => { cstate.cardId = b.dataset.card; cstate.inv = null; App.render(); }));
      el.querySelectorAll('[data-inv]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.inv) { cstate.inv = b.dataset.inv; App.render(); } }));
      el.querySelector('#newCard').addEventListener('click', () => F.card());
      el.querySelector('#editCard').addEventListener('click', () => F.card({ id: card.id }));
      el.querySelector('#addPurchase').addEventListener('click', () => F.transaction({ type: 'expense', cardId: card.id }));
      el.querySelector('#payInv')?.addEventListener('click', () => F.payInvoice(card.id, inv));
      el.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => F.transaction({ id: b.dataset.open })));
      el.querySelectorAll('tr[data-id]').forEach((tr) => tr.addEventListener('dblclick', () => F.transaction({ id: tr.dataset.id })));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => F.deleteTx(b.dataset.del)));
      el.querySelectorAll('[data-delpay]').forEach((b) => b.addEventListener('click', async () => {
        if (await UI.confirm({ title: 'Excluir pagamento', message: 'Excluir este pagamento de fatura? O valor volta para a conta.', danger: true, okLabel: 'Excluir' })) {
          S.deleteTransaction(b.dataset.delpay); UI.toast('Pagamento excluído.', { action: () => S.undo() });
        }
      }));
      el.querySelector('#delCard').addEventListener('click', async () => {
        const has = S.data.transactions.some((t) => t.cardId === card.id);
        if (await UI.confirm({ title: 'Remover cartão', danger: true, okLabel: has ? 'Arquivar' : 'Excluir',
          message: has ? `O cartão "${esc(card.name)}" tem lançamentos e será arquivado (histórico mantido).` : `Excluir o cartão "${esc(card.name)}"?` })) {
          S.deleteCard(card.id); cstate.cardId = null; UI.toast('Cartão removido.', { action: () => S.undo() });
        }
      });
      el.querySelector('#expInv').addEventListener('click', () => Views.exportCSV(info.items));

      Charts.bars(el.querySelector('#chInv'), {
        labels: hist.map((m) => D.fmtMonth(m, true)),
        series: [{ label: 'Fatura', data: histInfo.map((h) => h.total), color: card.color }],
        legend: false,
        onClick: (i) => { cstate.inv = hist[i]; App.render(); },
      });
    },
  };
})();
