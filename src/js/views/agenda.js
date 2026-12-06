// Contas a pagar / receber com calendário
(function () {
  const { D, M, esc } = U;
  const state = { month: null, filter: 'next30', day: null };

  window.Views = window.Views || {};
  Views.agenda = {
    title: 'Contas a pagar e receber',
    render(el) {
      const today = D.today();
      const ym = state.month || D.month(today);
      const all = S.pendingItems();
      const val = (p) => (p.kind === 'invoice' ? -p.info.remaining : p.t.type === 'income' ? p.t.amount : p.t.type === 'transfer' ? 0 : -p.t.amount);

      const overdue = all.filter((p) => p.date < today);
      const next7 = all.filter((p) => p.date >= today && p.date <= D.addDays(today, 7));
      const next30 = all.filter((p) => p.date >= today && p.date <= D.addDays(today, 30));
      const filters = {
        overdue: ['Atrasados', overdue],
        next7: ['Próximos 7 dias', next7],
        next30: ['Próximos 30 dias', next30],
        all: ['Todos os pendentes', all],
      };
      let list = state.day ? all.filter((p) => p.date === state.day) : filters[state.filter][1];
      const toPay = list.filter((p) => val(p) < 0).reduce((s, p) => s - val(p), 0);
      const toRecv = list.filter((p) => val(p) > 0).reduce((s, p) => s + val(p), 0);

      // calendário (inclui pagos do mês para visão completa)
      const ws = S.data.settings.weekStart || 0;
      const first = D.monthStart(ym);
      const gridStart = D.weekStart(first, ws);
      const days = [];
      for (let i = 0; i < 42; i++) days.push(D.addDays(gridStart, i));
      const lastRowNeeded = days.findIndex((d) => d > D.monthEnd(ym));
      const cells = lastRowNeeded > 35 || lastRowNeeded === -1 ? days : days.slice(0, Math.ceil(lastRowNeeded / 7) * 7);
      const byDay = new Map();
      for (const t of S.data.transactions) {
        if (t.date < cells[0] || t.date > cells[cells.length - 1]) continue;
        if (t.cardId && t.type !== 'cardpay') continue;
        if (t.type === 'transfer') continue;
        const o = byDay.get(t.date) || { inc: 0, exp: 0, pend: 0, late: 0 };
        if (t.type === 'income') o.inc += t.amount; else o.exp += t.amount;
        if (!t.paid) { o.pend++; if (t.date < today) o.late++; }
        byDay.set(t.date, o);
      }
      for (const p of all) {
        if (p.kind !== 'invoice') continue;
        const o = byDay.get(p.date) || { inc: 0, exp: 0, pend: 0, late: 0 };
        o.exp += p.info.remaining; o.pend++; if (p.date < today) o.late++;
        o.inv = true;
        byDay.set(p.date, o);
      }
      const wnames = [...D.weekShort.slice(ws), ...D.weekShort.slice(0, ws)];

      el.innerHTML = `
        <div class="kpis kpis-4">
          ${Object.entries(filters).map(([k, [label, items]]) => {
            const pay = items.reduce((s, p) => s + Math.max(0, -val(p)), 0);
            const rec = items.reduce((s, p) => s + Math.max(0, val(p)), 0);
            return `<button class="kpi kpi-click ${!state.day && state.filter === k ? 'kpi-active' : ''} ${k === 'overdue' && items.length ? 'kpi-alert' : ''}" data-filter="${k}">
              <div class="kpi-label">${label}</div>
              <div class="kpi-value sm">${items.length} ${items.length === 1 ? 'item' : 'itens'}</div>
              <div class="kpi-sub">a pagar <b class="neg">${M.fmt(pay)}</b>${rec ? ` · a receber <b class="pos">${M.fmt(rec)}</b>` : ''}</div>
            </button>`;
          }).join('')}
        </div>
        <div class="grid-agenda">
          <section class="panel">
            <div class="panel-head">${UI.monthNav(ym)}</div>
            <div class="cal">
              ${wnames.map((w) => `<div class="cal-h">${w}</div>`).join('')}
              ${cells.map((d) => {
                const o = byDay.get(d);
                const out = D.month(d) !== ym;
                return `<button class="cal-d ${out ? 'out' : ''} ${d === today ? 'today' : ''} ${d === state.day ? 'sel' : ''}" data-day="${d}">
                  <span class="cal-n">${D.parse(d).d}</span>
                  ${o ? `${o.inc ? `<span class="cal-v pos">+${M.compact(o.inc).replace('R$ ', '')}</span>` : ''}${o.exp ? `<span class="cal-v neg">−${M.compact(o.exp).replace('R$ ', '')}</span>` : ''}
                  ${o.pend ? `<span class="cal-dot ${o.late ? 'late' : ''}" title="${o.pend} pendente(s)"></span>` : ''}` : ''}
                </button>`;
              }).join('')}
            </div>
            <p class="muted small">Valores do dia (pagos e pendentes). Ponto = há pendências; vermelho = atrasado. Clique em um dia para filtrar.</p>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>${state.day ? esc(D.fmtLong(state.day)) : filters[state.filter][0]}</h3>
              ${state.day ? `<button class="btn btn-sm btn-ghost" id="clearDay">Limpar dia</button>` : ''}
              <button class="btn btn-sm" id="addPend">+ Conta a pagar</button></div>
            <div class="summary-strip compact"><div><small>A pagar</small><b class="neg">${M.fmt(toPay)}</b></div><div><small>A receber</small><b class="pos">${M.fmt(toRecv)}</b></div><div><small>Saldo</small><b class="${toRecv - toPay < 0 ? 'neg' : 'pos'}">${M.fmt(toRecv - toPay, { sign: true })}</b></div></div>
            ${list.length ? `<ul class="list list-lg">${list.map((p) => Views._itemPending(p, today)).join('')}</ul>` : UI.empty('🎉', 'Tudo em dia', 'Nenhuma pendência neste filtro.')}
          </section>
        </div>`;

      UI.bindMonthNav(el, () => ym, (v) => { state.month = v; App.render(); });
      el.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { state.filter = b.dataset.filter; state.day = null; App.render(); }));
      el.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { state.day = state.day === b.dataset.day ? null : b.dataset.day; App.render(); }));
      el.querySelector('#clearDay')?.addEventListener('click', () => { state.day = null; App.render(); });
      el.querySelector('#addPend').addEventListener('click', () => F.transaction({ type: 'expense', paid: false, date: state.day || D.today() }));
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.transaction({ id: b.dataset.edit })));
      el.querySelectorAll('[data-pay]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); F.payTx(b.dataset.pay); }));
      el.querySelectorAll('[data-payinv]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const [c, i] = b.dataset.payinv.split('|'); F.payInvoice(c, i); }));
    },
  };
})();
