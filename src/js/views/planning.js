// Recorrentes, orçamentos, metas e categorias
(function () {
  const { D, M, esc } = U;
  window.Views = window.Views || {};
  const FREQ = { monthly: 'Mensal', weekly: 'Semanal', biweekly: 'Quinzenal', yearly: 'Anual' };

  // ---------------- RECORRENTES ----------------
  Views.recurrings = {
    title: 'Receitas e despesas fixas',
    render(el) {
      const list = S.data.recurrings;
      const active = list.filter((r) => r.active);
      const inc = active.filter((r) => r.type === 'income').reduce((s, r) => s + S.monthlyEquivalent(r), 0);
      const exp = active.filter((r) => r.type === 'expense').reduce((s, r) => s + S.monthlyEquivalent(r), 0);
      const block = (type, title) => {
        const items = list.filter((r) => r.type === type).sort((a, b) => b.active - a.active || b.amount - a.amount);
        return `<section class="panel">
          <div class="panel-head"><h3>${title}</h3><button class="btn btn-sm" data-new="${type}">+ Adicionar</button></div>
          ${items.length ? `<table class="table"><thead><tr><th>Descrição</th><th>Categoria</th><th>Conta</th><th>Frequência</th><th>Próxima</th><th class="ta-r">Valor</th><th class="ta-r">≈ por mês</th><th class="w-act"></th></tr></thead>
          <tbody>${items.map((r) => {
            const next = S.data.transactions.filter((t) => t.recurringId === r.id && t.date >= D.today()).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
            return `<tr class="${r.active ? '' : 'inactive'}">
              <td><b>${esc(r.description)}</b>${r.autoPaid ? ' <span class="badge" title="Confirmado automaticamente">auto</span>' : ''}${r.endDate ? `<small class="muted"> até ${D.fmt(r.endDate)}</small>` : ''}</td>
              <td>${UI.catBadge(r.categoryId)} ${esc(S.cat(r.categoryId)?.name || '—')}</td>
              <td>${r.cardId ? 'Cartão ' + esc(S.card(r.cardId)?.name || '') : esc(S.acc(r.accountId)?.name || '—')}</td>
              <td>${FREQ[r.frequency]}${r.frequency === 'monthly' ? ` · dia ${r.day}` : ''}</td>
              <td>${r.active && next ? D.fmt(next.date) : r.active ? '—' : '<span class="pill pill-muted">pausada</span>'}</td>
              <td class="ta-r">${UI.money(r.amount, type === 'income' ? 'pos' : '')}</td>
              <td class="ta-r muted">${M.fmt(S.monthlyEquivalent(r))}</td>
              <td class="w-act"><div class="row-actions">
                <button class="icon-btn" data-edit="${r.id}" title="Editar">✎</button>
                <button class="icon-btn" data-toggle="${r.id}" title="${r.active ? 'Pausar' : 'Reativar'}">${r.active ? '⏸' : '▶'}</button>
                <button class="icon-btn danger" data-del="${r.id}" title="Excluir">🗑</button></div></td>
            </tr>`;
          }).join('')}</tbody></table>` : `<p class="muted pad">${type === 'income' ? 'Cadastre seu salário e outras rendas fixas.' : 'Cadastre aluguel, internet, assinaturas, escola…'}</p>`}
        </section>`;
      };
      el.innerHTML = `
        <div class="kpis kpis-3">
          <div class="kpi"><div class="kpi-label"><span class="dot" style="--c:var(--c-income)"></span>Renda fixa mensal</div><div class="kpi-value">${M.fmt(inc)}</div></div>
          <div class="kpi"><div class="kpi-label"><span class="dot" style="--c:var(--c-expense)"></span>Gastos fixos mensais</div><div class="kpi-value">${M.fmt(exp)}</div><div class="kpi-sub">${inc ? M.pct(exp / inc) + ' da renda fixa' : ''}</div></div>
          <div class="kpi"><div class="kpi-label">Sobra para gastos variáveis</div><div class="kpi-value ${inc - exp < 0 ? 'neg' : 'pos'}">${M.fmt(inc - exp)}</div></div>
        </div>
        ${block('income', '💼 Receitas fixas (salário, aluguéis recebidos…)')}
        <div class="mt"></div>
        ${block('expense', '🏠 Despesas fixas (contas, assinaturas…)')}`;
      el.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => {
        if (!S.accounts().length) { UI.toast('Cadastre uma conta primeiro.', { type: 'warning' }); F.account(); return; }
        F.recurring({ type: b.dataset.new });
      }));
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.recurring({ id: b.dataset.edit })));
      el.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => S.toggleRecurring(b.dataset.toggle)));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        const r = S.data.recurrings.find((x) => x.id === b.dataset.del);
        const opt = await UI.confirm({ title: 'Excluir recorrência', danger: true, okLabel: 'Excluir', message: `Excluir "${esc(r.description)}"?`,
          options: [{ value: 'future', label: 'Excluir também os lançamentos futuros ainda não pagos' }, { value: 'keep', label: 'Manter os lançamentos já gerados' }] });
        if (!opt) return;
        S.deleteRecurring(r.id, opt === 'future');
        UI.toast('Recorrência excluída.', { action: () => S.undo() });
      }));
    },
  };

  // ---------------- ORÇAMENTOS ----------------
  const bstate = { month: null };
  Views.budgets = {
    title: 'Orçamentos',
    render(el) {
      const ym = bstate.month || D.month(D.today());
      const list = S.budgetStatus(ym);
      const total = list.filter((b) => b.categoryId).reduce((s, b) => s + b.amount, 0);
      const spent = list.filter((b) => b.categoryId).reduce((s, b) => s + b.spent, 0);
      const isCur = ym === D.month(D.today());
      const elapsed = isCur ? D.parse(D.today()).d / D.daysInMonth(...ym.split('-').map(Number)) : ym < D.month(D.today()) ? 1 : 0;
      el.innerHTML = `
        <div class="page-head">${UI.monthNav(ym)}<div class="row-inline">
          ${S.data.budgets.length ? '' : `<button class="btn" id="suggest">✨ Sugerir pela média</button>`}
          <button class="btn btn-primary" id="newBud">+ Novo orçamento</button></div></div>
        ${list.length ? `
          <div class="kpis kpis-3">
            <div class="kpi"><div class="kpi-label">Orçado (categorias)</div><div class="kpi-value">${M.fmt(total)}</div></div>
            <div class="kpi"><div class="kpi-label">Gasto</div><div class="kpi-value">${M.fmt(spent)}</div><div class="kpi-sub">${total ? M.pct(spent / total) : ''} do orçado</div></div>
            <div class="kpi"><div class="kpi-label">Disponível</div><div class="kpi-value ${total - spent < 0 ? 'neg' : 'pos'}">${M.fmt(total - spent)}</div>
              ${isCur ? `<div class="kpi-sub">${D.daysInMonth(...ym.split('-').map(Number)) - D.parse(D.today()).d} dias restantes no mês</div>` : ''}</div>
          </div>
          <section class="panel"><ul class="budget-list">${list.map((b) => {
            const pace = elapsed > 0 && b.amount > 0 ? b.spent / (b.amount * elapsed) : 0;
            const st = b.ratio >= 1 ? 'critical' : b.ratio >= 0.8 ? 'warning' : 'good';
            return `<li class="budget">
              <div class="b-head">${b.cat ? UI.catBadge(b.categoryId) : '<span class="cat-dot">' + Icon('calculator', 15) + '</span>'}<b>${b.cat ? esc(b.cat.name) : 'Geral (todas as despesas)'}</b>
                <span class="pill pill-${st}">${b.ratio >= 1 ? '⚠ Estourado' : b.ratio >= 0.8 ? '! Atenção' : '✓ No controle'}</span>
                <span class="spacer"></span>
                <span>${M.fmt(b.spent)} <span class="muted">de ${M.fmt(b.amount)}</span></span>
                <button class="icon-btn" data-edit="${b.id}">✎</button><button class="icon-btn danger" data-del="${b.id}">🗑</button></div>
              <div class="b-bar">${UI.progress(b.ratio)}${isCur && elapsed > 0 ? `<span class="b-today" style="left:${Math.min(100, elapsed * 100)}%" title="Hoje"></span>` : ''}</div>
              <div class="b-foot muted small"><span>${M.pct(b.ratio)} usado</span><span>${b.remaining >= 0 ? `Restam ${M.fmt(b.remaining)}` : `Excedeu ${M.fmt(-b.remaining)}`}</span>
                ${isCur && pace > 1.1 && b.ratio < 1 ? `<span class="neg">ritmo acima do esperado para o dia</span>` : ''}</div>
            </li>`;
          }).join('')}</ul></section>` : UI.empty('🎯', 'Nenhum orçamento', 'Defina limites mensais por categoria e acompanhe quanto ainda pode gastar. A linha vertical mostra onde você "deveria" estar hoje.')}`;
      UI.bindMonthNav(el, () => ym, (v) => { bstate.month = v; App.render(); });
      el.querySelector('#newBud').addEventListener('click', () => F.budget());
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.budget({ id: b.dataset.edit })));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { S.snapshot('excluir orçamento'); S.deleteBudget(b.dataset.del); UI.toast('Orçamento excluído.', { action: () => S.undo() }); }));
      el.querySelector('#suggest')?.addEventListener('click', () => {
        const cur = D.month(D.today());
        let n = 0;
        for (const c of S.categories('expense')) {
          let tot = 0;
          for (let i = 1; i <= 3; i++) { const m = D.addMonth(cur, -i); tot += S.spentInCategory(c.id, D.monthStart(m), D.monthEnd(m)); }
          const avg = tot / 3;
          if (avg >= 20) { S.data.budgets.push({ id: U.uid(), categoryId: c.id, amount: Math.ceil(avg / 10) * 10 }); n++; }
        }
        S.commit();
        UI.toast(n ? `${n} orçamentos criados com base na média dos últimos 3 meses.` : 'Sem histórico suficiente para sugerir.', { type: n ? 'success' : 'warning' });
      });
    },
  };

  // ---------------- METAS ----------------
  Views.goals = {
    title: 'Metas de economia',
    render(el) {
      const goals = S.data.goals;
      const today = D.today();
      el.innerHTML = `
        <div class="page-head"><p class="muted">Acompanhe reservas e objetivos (viagem, reserva de emergência, carro…)</p><button class="btn btn-primary" id="newGoal">+ Nova meta</button></div>
        ${goals.length ? `<div class="goal-grid">${goals.map((g) => {
          const saved = S.goalSaved(g);
          const ratio = g.target ? saved / g.target : 0;
          const months = g.deadline ? Math.max(1, (D.parse(g.deadline).y - D.parse(today).y) * 12 + D.parse(g.deadline).m - D.parse(today).m) : null;
          const perMonth = months ? Math.max(0, (g.target - saved) / months) : null;
          const r = 42, C = 2 * Math.PI * r;
          return `<div class="goal" style="--c:${g.color}">
            <div class="goal-top">
              <svg viewBox="0 0 100 100" class="ring"><circle cx="50" cy="50" r="${r}" class="ring-bg"/><circle cx="50" cy="50" r="${r}" class="ring-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, ratio))}"/></svg>
              <div class="ring-label"><span>${Icon.any(g.icon, 20)}</span><b>${M.pct(ratio)}</b></div>
              <div class="goal-info"><h3>${esc(g.name)}</h3>
                <div><b>${M.fmt(saved)}</b> <span class="muted">de ${M.fmt(g.target)}</span></div>
                ${g.deadline ? `<small class="muted">Prazo: ${D.fmt(g.deadline)} (${D.relative(g.deadline)})</small>` : ''}
                ${ratio >= 1 ? '<span class="pill pill-good">🎉 Meta atingida!</span>' : perMonth != null ? `<small>Guarde <b>${M.fmt(perMonth)}</b>/mês para chegar no prazo</small>` : `<small class="muted">Faltam ${M.fmt(g.target - saved)}</small>`}
              </div>
            </div>
            <div class="row-inline">
              <button class="btn btn-sm btn-primary" data-dep="${g.id}">+ Guardar</button>
              <button class="btn btn-sm" data-wd="${g.id}">− Retirar</button>
              <button class="btn btn-sm btn-ghost" data-hist="${g.id}">Histórico</button>
              <span class="spacer"></span>
              <button class="icon-btn" data-edit="${g.id}">✎</button><button class="icon-btn danger" data-del="${g.id}">🗑</button>
            </div>
          </div>`;
        }).join('')}</div>` : UI.empty('🐷', 'Nenhuma meta ainda', 'Crie uma meta e registre quanto você guardou a cada mês.')}`;
      el.querySelector('#newGoal').addEventListener('click', () => F.goal());
      el.querySelectorAll('[data-dep]').forEach((b) => b.addEventListener('click', () => F.goalDeposit(b.dataset.dep)));
      el.querySelectorAll('[data-wd]').forEach((b) => b.addEventListener('click', () => F.goalDeposit(b.dataset.wd, true)));
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.goal({ id: b.dataset.edit })));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (await UI.confirm({ title: 'Excluir meta', message: 'Excluir esta meta e seu histórico?', danger: true, okLabel: 'Excluir' })) { S.deleteGoal(b.dataset.del); UI.toast('Meta excluída.', { action: () => S.undo() }); }
      }));
      el.querySelectorAll('[data-hist]').forEach((b) => b.addEventListener('click', () => {
        const g = S.data.goals.find((x) => x.id === b.dataset.hist);
        const deps = [...(g.deposits || [])].sort((a, b2) => (a.date < b2.date ? 1 : -1));
        UI.modal({
          title: 'Histórico — ' + esc(g.name),
          body: deps.length ? `<ul class="list">${deps.map((d) => `<li class="li"><div class="li-main"><b>${D.fmt(d.date)}</b><small>${esc(d.note || '')}</small></div>${UI.money(d.amount, d.amount < 0 ? 'neg' : 'pos')}<button class="icon-btn danger" data-rm="${d.id}">🗑</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum depósito ainda.</p>',
          onMount(mel, m) {
            mel.querySelectorAll('[data-rm]').forEach((x) => x.addEventListener('click', () => { S.goalRemoveDeposit(g.id, x.dataset.rm); m.close(); }));
          },
        });
      }));
    },
  };

  // ---------------- CATEGORIAS ----------------
  Views.categories = {
    title: 'Categorias',
    render(el) {
      const block = (type, title) => `<section class="panel">
        <div class="panel-head"><h3>${title}</h3><button class="btn btn-sm" data-new="${type}">+ Nova</button></div>
        <ul class="cat-list">${S.categories(type).map((c) => `<li><span class="cat-dot" style="--c:${c.color}">${Icon.any(c.icon, 15)}</span><b>${esc(c.name)}</b><small class="muted">${S.categoryUsage(c.id)} lanç.</small>
          <span class="spacer"></span><button class="icon-btn" data-edit="${c.id}">✎</button><button class="icon-btn danger" data-del="${c.id}">🗑</button></li>`).join('')}</ul>
      </section>`;
      el.innerHTML = `<div class="grid-2-panels">${block('expense', 'Categorias de despesa')}${block('income', 'Categorias de receita')}</div>`;
      el.querySelectorAll('[data-new]').forEach((b) => b.addEventListener('click', () => F.category({ type: b.dataset.new })));
      el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => F.category({ id: b.dataset.edit })));
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        const c = S.cat(b.dataset.del);
        const n = S.categoryUsage(c.id);
        UI.modal({
          title: 'Excluir categoria',
          body: `<p class="confirm-msg">Excluir "<b>${esc(c.name)}</b>"?${n ? ` Ela tem ${n} lançamento(s).` : ''}</p>
            ${n ? `<div class="field"><label>Mover lançamentos para</label><select id="moveTo">${UI.categoryOptions(c.type, '', { emptyLabel: 'Sem categoria' }).replace(`<option value="${c.id}"`, `<option disabled value="${c.id}"`)}</select></div>` : ''}`,
          footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-danger" data-ok>Excluir</button>`,
          onMount(mel, m) {
            mel.querySelector('[data-ok]').addEventListener('click', () => {
              S.deleteCategory(c.id, mel.querySelector('#moveTo')?.value || null);
              m.close();
              UI.toast('Categoria excluída.', { action: () => S.undo() });
            });
          },
        });
      }));
    },
  };
})();
