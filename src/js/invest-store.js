// Investimentos: carteira, movimentações e rentabilidade
(function () {
  const { D, M, uid } = U;

  // Tipos (ordem fixa = ordem das cores na alocação)
  const INV_TYPES = {
    tesouro: { label: 'Tesouro Direto', icon: 'landmark', color: '#2a78d6' },
    rendafixa: { label: 'CDB / LCI / LCA', icon: 'badge-percent', color: '#1baf7a' },
    acoes: { label: 'Ações', icon: 'trending-up', color: '#eb6834' },
    fii: { label: 'Fundos imobiliários', icon: 'building-2', color: '#eda100' },
    etf: { label: 'ETFs / BDRs', icon: 'globe', color: '#6250d6' },
    fundos: { label: 'Fundos de investimento', icon: 'briefcase', color: '#e87ba4' },
    previdencia: { label: 'Previdência', icon: 'hourglass', color: '#0ca30c' },
    cripto: { label: 'Criptomoedas', icon: 'circle-dollar-sign', color: '#e34948' },
    outros: { label: 'Outros', icon: 'package', color: '#898781' },
  };

  const TESOURO_TITLES = [
    'Tesouro Selic',
    'Tesouro Prefixado',
    'Tesouro Prefixado com Juros Semestrais',
    'Tesouro IPCA+',
    'Tesouro IPCA+ com Juros Semestrais',
    'Tesouro Renda+ Aposentadoria Extra',
    'Tesouro Educa+',
    'Tesouro Reserva',
  ];

  const KIND = {
    buy: { label: 'Aporte', icon: 'plus' },
    sell: { label: 'Resgate', icon: 'minus' },
    income: { label: 'Rendimento recebido', icon: 'hand-coins' },
    value: { label: 'Atualização de valor', icon: 'refresh-cw' },
  };

  let seq = 0;
  const sortMv = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.seq || 0) - (b.seq || 0));

  Object.assign(S, {
    INV_TYPES,
    TESOURO_TITLES,
    INV_KIND: KIND,

    investments(includeArchived) {
      return (S.data.investments || []).filter((i) => includeArchived || !i.archived);
    },
    inv(id) {
      return (S.data.investments || []).find((i) => i.id === id);
    },

    saveInvestment(i) {
      if (i.id) {
        const cur = S.inv(i.id);
        Object.assign(cur, i);
        // mantém descrição das transações vinculadas coerente com o nome
        for (const t of S.data.transactions) {
          if (t.investmentId === cur.id && t.movementId) {
            const m = cur.movements.find((x) => x.id === t.movementId);
            if (m) t.description = S.invTxDescription(cur, m.kind);
          }
        }
      } else {
        i.id = uid();
        i.movements = [];
        i.archived = false;
        i.createdAt = D.today();
        S.data.investments.push(i);
      }
      S.commit();
      return i;
    },

    deleteInvestment(id, removeTx) {
      S.snapshot('excluir investimento');
      if (removeTx) S.data.transactions = S.data.transactions.filter((t) => t.investmentId !== id);
      else for (const t of S.data.transactions) if (t.investmentId === id) { delete t.investmentId; delete t.movementId; }
      S.data.investments = S.data.investments.filter((i) => i.id !== id);
      S.commit();
    },

    invTxDescription(inv, kind) {
      return (kind === 'buy' ? 'Aporte: ' : kind === 'sell' ? 'Resgate: ' : 'Rendimento: ') + inv.name;
    },

    // m: {kind, date, amount, quantity?, unitPrice?, note?}; accountId opcional cria lançamento na conta
    addMovement(invId, m, accountId) {
      const inv = S.inv(invId);
      const mv = {
        id: uid(), seq: Date.now() * 10 + (seq++ % 10), kind: m.kind, date: m.date,
        amount: M.round(Number(m.amount) || 0),
        quantity: m.quantity ? Number(m.quantity) : null,
        unitPrice: m.unitPrice ? Number(m.unitPrice) : null,
        note: m.note || '',
      };
      if (accountId && mv.kind !== 'value') {
        const t = {
          id: uid(), description: S.invTxDescription(inv, mv.kind), amount: mv.amount, date: mv.date,
          paid: true, notes: mv.note, tags: [], createdAt: Date.now(), investmentId: inv.id, movementId: mv.id,
          categoryId: null, cardId: null,
        };
        if (mv.kind === 'buy') Object.assign(t, { type: 'transfer', accountId, toAccountId: null });
        else if (mv.kind === 'sell') Object.assign(t, { type: 'transfer', accountId: null, toAccountId: accountId });
        else {
          const cat = S.categories('income').find((c) => c.id === 'c_i2') || S.categories('income').find((c) => /rendiment/i.test(c.name));
          Object.assign(t, { type: 'income', accountId, toAccountId: null, categoryId: cat ? cat.id : null });
        }
        S.data.transactions.push(t);
        mv.txId = t.id;
        mv.accountId = accountId;
      }
      inv.movements.push(mv);
      S.commit();
      return mv;
    },

    deleteMovement(invId, mvId, silentSnapshot) {
      const inv = S.inv(invId);
      const mv = inv.movements.find((x) => x.id === mvId);
      if (!mv) return;
      if (!silentSnapshot) S.snapshot('excluir movimentação');
      if (mv.txId) S.data.transactions = S.data.transactions.filter((t) => t.id !== mv.txId);
      inv.movements = inv.movements.filter((x) => x.id !== mvId);
      S.commit();
    },

    // chamado quando lançamentos vinculados são excluídos pela tela de lançamentos
    unlinkInvestmentTx(idSet) {
      for (const inv of S.data.investments || []) {
        inv.movements = inv.movements.filter((m) => !(m.txId && idSet.has(m.txId)));
      }
    },

    // Valor "hoje" de vários investimentos de uma vez (rotina mensal)
    bulkUpdateValues(list, date) {
      S.snapshot('atualizar valores');
      for (const { id, value } of list) {
        const inv = S.inv(id);
        inv.movements.push({ id: uid(), seq: Date.now() * 10 + (seq++ % 10), kind: 'value', date, amount: M.round(value), quantity: null, unitPrice: null, note: '' });
      }
      S.commit();
    },

    invStats(inv, upTo) {
      const mv = [...(inv.movements || [])].filter((m) => !upTo || m.date <= upTo).sort(sortMv);
      let bought = 0, sold = 0, income = 0, qty = 0, value = null, valueDate = null, lastUnit = null, first = null;
      for (const m of mv) {
        if (!first && m.kind === 'buy') first = m.date;
        if (m.kind === 'buy') {
          bought += m.amount; qty += m.quantity || 0;
          if (value != null) value += m.amount;
          if (m.unitPrice) lastUnit = m.unitPrice;
        } else if (m.kind === 'sell') {
          sold += m.amount; qty -= m.quantity || 0;
          if (value != null) value -= m.amount;
        } else if (m.kind === 'income') {
          income += m.amount;
        } else if (m.kind === 'value') {
          value = m.amount; valueDate = m.date;
          if (m.unitPrice) lastUnit = m.unitPrice;
        }
      }
      const invested = M.round(bought - sold);
      const current = M.round(Math.max(0, value != null ? value : invested));
      const gain = M.round(current - invested + income);
      const base = invested > 0.004 ? invested : bought;
      return {
        bought: M.round(bought), sold: M.round(sold), income: M.round(income), invested, current, gain,
        gainPct: base > 0 ? gain / base : 0, qty: Math.round(qty * 1e6) / 1e6, lastUnit,
        valueDate, lastMove: mv.length ? mv[mv.length - 1].date : null, first, count: mv.length,
        stale: current > 0 && (!valueDate || D.diffDays(valueDate, D.today()) > 35),
      };
    },

    portfolio(upTo) {
      const list = S.investments().map((i) => ({ inv: i, ...S.invStats(i, upTo) }));
      const total = M.round(list.reduce((s, x) => s + x.current, 0));
      const invested = M.round(list.reduce((s, x) => s + x.invested, 0));
      const income = M.round(list.reduce((s, x) => s + x.income, 0));
      const bought = M.round(list.reduce((s, x) => s + x.bought, 0));
      const gain = M.round(list.reduce((s, x) => s + x.gain, 0));
      const byType = new Map();
      for (const x of list) byType.set(x.inv.type, (byType.get(x.inv.type) || 0) + x.current);
      const alloc = Object.keys(INV_TYPES)
        .filter((k) => (byType.get(k) || 0) > 0.004)
        .map((k) => ({ key: k, ...INV_TYPES[k], value: M.round(byType.get(k)) }))
        .sort((a, b) => b.value - a.value);
      return { list, total, invested, income, bought, gain, gainPct: invested > 0 ? gain / invested : 0, alloc, stale: list.filter((x) => x.stale).length };
    },

    portfolioSeries(endMonth, n, invId) {
      const out = [];
      const invs = invId ? [S.inv(invId)] : S.investments();
      for (let i = n - 1; i >= 0; i--) {
        const ym = D.addMonth(endMonth, -i);
        const end = ym === D.month(D.today()) ? D.today() : D.monthEnd(ym);
        let cur = 0, inv = 0;
        for (const x of invs) { const s = S.invStats(x, end); cur += s.current; inv += s.invested; }
        out.push({ month: ym, current: M.round(cur), invested: M.round(inv) });
      }
      return out;
    },

    // aportes e resgates no mês (para o painel/relatórios)
    investFlow(start, end) {
      let buy = 0, sell = 0, income = 0;
      for (const i of S.investments(true)) for (const m of i.movements) {
        if (m.date < start || m.date > end) continue;
        if (m.kind === 'buy') buy += m.amount;
        else if (m.kind === 'sell') sell += m.amount;
        else if (m.kind === 'income') income += m.amount;
      }
      return { buy: M.round(buy), sell: M.round(sell), income: M.round(income) };
    },

    transferLabel(t) {
      const inv = t.investmentId ? S.inv(t.investmentId) : null;
      const from = t.accountId ? S.acc(t.accountId)?.name || '?' : inv ? inv.name : '?';
      const to = t.toAccountId ? S.acc(t.toAccountId)?.name || '?' : inv ? inv.name : '?';
      return `${from} → ${to}`;
    },
  });
})();
