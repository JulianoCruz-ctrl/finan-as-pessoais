// Store: modelo de dados + todas as regras financeiras
(function () {
  const { D, M, uid, sum } = U;

  // Paleta categórica validada (ordem fixa)
  const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#0ca30c', '#6250d6', '#e34948'];
  const EXTRA_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#0ca30c', '#6250d6', '#e34948', '#898781', '#1c5cab', '#c98500', '#9085e9'];

  const ACCOUNT_TYPES = {
    corrente: 'Conta corrente',
    poupanca: 'Poupança',
    carteira: 'Carteira (dinheiro)',
    investimento: 'Investimentos',
    digital: 'Conta digital',
    outro: 'Outro',
  };

  function defaultCategories() {
    // cores escolhidas para que as categorias mais usadas não se repitam
    const exp = [
      ['Alimentação', '🍽️', '#2a78d6'], ['Mercado', '🛒', '#eb6834'], ['Moradia', '🏠', '#1baf7a'], ['Transporte', '🚗', '#eda100'],
      ['Saúde', '💊', '#e87ba4'], ['Educação', '📚', '#0ca30c'], ['Lazer', '🎮', '#6250d6'], ['Compras', '🛍️', '#e34948'],
      ['Contas e serviços', '💡', '#1c5cab'], ['Assinaturas', '📺', '#9085e9'], ['Vestuário', '👕', '#c98500'], ['Pets', '🐾', '#898781'],
      ['Viagem', '✈️', '#c98500'], ['Impostos e taxas', '🧾', '#898781'], ['Presentes', '🎁', '#e87ba4'], ['Cuidados pessoais', '💇', '#9085e9'],
      ['Outras despesas', '📦', '#898781'],
    ];
    const inc = [
      ['Salário', '💼', '#1baf7a'], ['Freelance', '💻', '#2a78d6'], ['Rendimentos', '📈', '#0ca30c'], ['Vendas', '🏷️', '#eda100'],
      ['Reembolso', '↩️', '#6250d6'], ['13º / Férias', '🎉', '#eb6834'], ['Outras receitas', '💰', '#898781'],
    ];
    return [
      ...exp.map(([name, icon, color], i) => ({ id: 'c_e' + i, type: 'expense', name, icon, color })),
      ...inc.map(([name, icon, color], i) => ({ id: 'c_i' + i, type: 'income', name, icon, color })),
    ];
  }

  function emptyData() {
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      settings: {
        theme: 'light',
        userName: '',
        weekStart: 0, // 0 = domingo, 1 = segunda
        hideValues: false,
        alertDays: 7,
        onboarded: false,
      },
      accounts: [],
      cards: [],
      categories: defaultCategories(),
      transactions: [],
      recurrings: [],
      budgets: [],
      goals: [],
      investments: [],
    };
  }

  let saveTimer = null;
  let dirty = false;
  let undoStack = [];

  const S = {
    PALETTE,
    EXTRA_COLORS,
    ACCOUNT_TYPES,
    data: null,
    listeners: new Set(),

    // ---------- ciclo de vida ----------
    init(raw) {
      const base = emptyData();
      if (raw && typeof raw === 'object') {
        S.data = Object.assign(base, raw);
        S.data.settings = Object.assign(emptyData().settings, raw.settings || {});
        for (const k of ['accounts', 'cards', 'categories', 'transactions', 'recurrings', 'budgets', 'goals', 'investments']) {
          if (!Array.isArray(S.data[k])) S.data[k] = [];
        }
      } else {
        S.data = base;
      }
      S.reindex();
      return S.generateRecurrings();
    },
    reindex() {
      S._cat = new Map(S.data.categories.map((c) => [c.id, c]));
      S._acc = new Map(S.data.accounts.map((a) => [a.id, a]));
      S._card = new Map(S.data.cards.map((c) => [c.id, c]));
    },
    on(fn) {
      S.listeners.add(fn);
      return () => S.listeners.delete(fn);
    },
    commit(skipSave) {
      S.reindex();
      if (S.silent) return;
      if (!skipSave) S.scheduleSave();
      S.listeners.forEach((fn) => fn());
    },
    scheduleSave() {
      dirty = true;
      if (window.Sync) Sync.markDirty();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(S.flush, 400);
    },
    async flush() {
      clearTimeout(saveTimer);
      if (!dirty || !window.api) return;
      dirty = false;
      try {
        await window.api.save(JSON.stringify(S.data));
      } catch (e) {
        dirty = true;
        console.error(e);
      }
    },
    flushSync() {
      if (dirty && window.api) {
        window.api.saveSync(JSON.stringify(S.data));
        dirty = false;
      }
    },
    snapshot(label) {
      undoStack.push({ label, json: JSON.stringify(S.data) });
      if (undoStack.length > 20) undoStack.shift();
    },
    clearUndo() {
      undoStack = [];
    },
    canUndo() {
      return undoStack.length > 0;
    },
    undo() {
      const s = undoStack.pop();
      if (!s) return null;
      S.data = JSON.parse(s.json);
      S.commit();
      return s.label;
    },
    replaceAll(raw) {
      S.snapshot('importação');
      S.init(raw);
      S.commit();
    },
    resetAll() {
      S.snapshot('apagar tudo');
      S.data = emptyData();
      S.data.settings.onboarded = true;
      S.commit();
    },

    // ---------- lookups ----------
    cat(id) { return S._cat.get(id); },
    acc(id) { return S._acc.get(id); },
    card(id) { return S._card.get(id); },
    categories(type) {
      return S.data.categories.filter((c) => !type || c.type === type).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },
    accounts(includeArchived) {
      return S.data.accounts.filter((a) => includeArchived || !a.archived);
    },
    cards(includeArchived) {
      return S.data.cards.filter((c) => includeArchived || !c.archived);
    },
    // Nome para listas de texto (<select>): ícones Lucide não aparecem; emojis antigos sim
    catText(c) {
      if (!c) return 'Sem categoria';
      return c.icon && !Icon.has(c.icon) && !Icon.fromEmoji(c.icon) ? `${c.icon} ${c.name}` : c.name;
    },
    catLabel(id) {
      const c = S.cat(id);
      return c ? c.name : 'Sem categoria';
    },
    sourceLabel(t) {
      if (t.cardId) { const c = S.card(t.cardId); return c ? 'Cartão ' + c.name : 'Cartão removido'; }
      const a = S.acc(t.accountId);
      return a ? a.name : '—';
    },

    // ---------- contas ----------
    saveAccount(a) {
      if (a.id) {
        Object.assign(S.acc(a.id), a);
      } else {
        a.id = uid();
        a.archived = false;
        if (a.includeInTotal === undefined) a.includeInTotal = true;
        S.data.accounts.push(a);
      }
      S.commit();
      return a;
    },
    accountHasTx(id) {
      return S.data.transactions.some((t) => t.accountId === id || t.toAccountId === id);
    },
    deleteAccount(id) {
      S.snapshot('excluir conta');
      if (S.accountHasTx(id)) {
        S.acc(id).archived = true;
      } else {
        S.data.accounts = S.data.accounts.filter((a) => a.id !== id);
      }
      S.commit();
    },
    accountBalance(id, upTo) {
      const a = S.acc(id);
      if (!a) return 0;
      let b = Number(a.initialBalance) || 0;
      for (const t of S.data.transactions) {
        if (!t.paid) continue;
        if (upTo && t.date > upTo) continue;
        if (t.type === 'income' && t.accountId === id && !t.cardId) b += t.amount;
        else if (t.type === 'expense' && t.accountId === id && !t.cardId) b -= t.amount;
        else if (t.type === 'transfer') {
          if (t.accountId === id) b -= t.amount;
          if (t.toAccountId === id) b += t.amount;
        } else if (t.type === 'cardpay' && t.accountId === id) b -= t.amount;
      }
      return M.round(b);
    },
    totalBalance(upTo) {
      return M.round(S.accounts().filter((a) => a.includeInTotal !== false).reduce((s, a) => s + S.accountBalance(a.id, upTo), 0));
    },
    accountPending(id, until) {
      let inc = 0, exp = 0;
      for (const t of S.data.transactions) {
        if (t.paid || t.cardId) continue;
        if (until && t.date > until) continue;
        if (t.type === 'income' && t.accountId === id) inc += t.amount;
        if ((t.type === 'expense' || t.type === 'cardpay') && t.accountId === id) exp += t.amount;
        if (t.type === 'transfer') {
          if (t.accountId === id) exp += t.amount;
          if (t.toAccountId === id) inc += t.amount;
        }
      }
      return { inc: M.round(inc), exp: M.round(exp) };
    },

    // ---------- cartões ----------
    saveCard(c) {
      c.limit = Number(c.limit) || 0;
      c.closingDay = Math.min(31, Math.max(1, Number(c.closingDay) || 1));
      c.dueDay = Math.min(31, Math.max(1, Number(c.dueDay) || 10));
      if (c.id) {
        Object.assign(S.card(c.id), c);
        // recalcula faturas das compras ainda não pagas? Mantemos as existentes.
      } else {
        c.id = uid();
        c.archived = false;
        S.data.cards.push(c);
      }
      S.commit();
      return c;
    },
    deleteCard(id) {
      S.snapshot('excluir cartão');
      const has = S.data.transactions.some((t) => t.cardId === id);
      if (has) S.card(id).archived = true;
      else S.data.cards = S.data.cards.filter((c) => c.id !== id);
      S.commit();
    },
    // Mês da fatura (mês do vencimento) para uma compra feita na data
    invoiceFor(card, date) {
      const { y, m } = D.parse(date);
      const closeThis = D.make(y, m, card.closingDay);
      const closeMonth = date < closeThis ? D.month(date) : D.addMonth(D.month(date), 1);
      return card.dueDay > card.closingDay ? closeMonth : D.addMonth(closeMonth, 1);
    },
    invoiceClosing(card, inv) {
      const closeMonth = card.dueDay > card.closingDay ? inv : D.addMonth(inv, -1);
      const [y, m] = closeMonth.split('-').map(Number);
      return D.make(y, m, card.closingDay);
    },
    invoiceDue(card, inv) {
      const [y, m] = inv.split('-').map(Number);
      return D.make(y, m, card.dueDay);
    },
    invoiceItems(cardId, inv) {
      return S.data.transactions
        .filter((t) => t.cardId === cardId && t.invoice === inv && (t.type === 'expense' || t.type === 'income'))
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    },
    invoicePayments(cardId, inv) {
      return S.data.transactions.filter((t) => t.type === 'cardpay' && t.cardId === cardId && t.invoice === inv);
    },
    invoiceInfo(cardId, inv) {
      const card = S.card(cardId);
      const items = S.invoiceItems(cardId, inv);
      const total = M.round(sum(items, (t) => (t.type === 'expense' ? t.amount : -t.amount)));
      const pays = S.invoicePayments(cardId, inv);
      const paid = M.round(sum(pays.filter((p) => p.paid), (p) => p.amount));
      const scheduled = M.round(sum(pays.filter((p) => !p.paid), (p) => p.amount));
      const closing = S.invoiceClosing(card, inv);
      const due = S.invoiceDue(card, inv);
      const today = D.today();
      let status;
      if (today < closing) status = 'aberta';
      else if (total <= 0.004 || paid >= total - 0.004) status = 'paga';
      else if (today > due) status = 'atrasada';
      else status = 'fechada';
      return { card, inv, items, total, paid, scheduled, remaining: M.round(Math.max(0, total - paid)), closing, due, status };
    },
    currentInvoice(card) {
      return S.invoiceFor(card, D.today());
    },
    cardInvoices(cardId) {
      const card = S.card(cardId);
      const set = new Set([S.currentInvoice(card)]);
      for (const t of S.data.transactions) if (t.cardId === cardId && t.invoice) set.add(t.invoice);
      return [...set].sort();
    },
    cardUsed(cardId) {
      let u = 0;
      for (const t of S.data.transactions) {
        if (t.cardId !== cardId) continue;
        if (t.type === 'expense') u += t.amount;
        else if (t.type === 'income') u -= t.amount;
        else if (t.type === 'cardpay' && t.paid) u -= t.amount;
      }
      return M.round(Math.max(0, u));
    },
    payInvoice({ cardId, inv, accountId, amount, date, paid = true }) {
      const card = S.card(cardId);
      S.data.transactions.push({
        id: uid(), type: 'cardpay', description: `Pagamento fatura ${card.name} (${D.fmtMonth(inv, true)})`,
        amount: M.round(amount), date, accountId, cardId, invoice: inv, paid, categoryId: null, createdAt: Date.now(),
      });
      S.commit();
    },

    // ---------- categorias ----------
    saveCategory(c) {
      if (c.id) Object.assign(S.cat(c.id), c);
      else { c.id = uid(); S.data.categories.push(c); }
      S.commit();
      return c;
    },
    deleteCategory(id, moveTo) {
      S.snapshot('excluir categoria');
      for (const t of S.data.transactions) if (t.categoryId === id) t.categoryId = moveTo || null;
      for (const r of S.data.recurrings) if (r.categoryId === id) r.categoryId = moveTo || null;
      S.data.budgets = S.data.budgets.filter((b) => b.categoryId !== id);
      S.data.categories = S.data.categories.filter((c) => c.id !== id);
      S.commit();
    },
    categoryUsage(id) {
      return S.data.transactions.filter((t) => t.categoryId === id).length;
    },

    // ---------- lançamentos ----------
    tx(id) {
      return S.data.transactions.find((t) => t.id === id);
    },
    // form: {type, description, amount, date, categoryId, accountId, toAccountId, cardId, paid, notes, tags,
    //        installments, installmentMode('total'|'parcela')}
    addTransaction(form) {
      const n = Math.max(1, Math.min(120, Number(form.installments) || 1));
      const base = {
        type: form.type,
        description: (form.description || '').trim() || (form.type === 'transfer' ? 'Transferência' : 'Sem descrição'),
        date: form.date,
        categoryId: form.type === 'transfer' ? null : form.categoryId || null,
        accountId: form.cardId ? null : form.accountId || null,
        toAccountId: form.type === 'transfer' ? form.toAccountId : null,
        cardId: form.type !== 'transfer' ? form.cardId || null : null,
        notes: form.notes || '',
        tags: form.tags || [],
        createdAt: Date.now(),
      };
      const total = M.round(Number(form.amount) || 0);
      const created = [];
      if (n === 1) {
        const t = Object.assign({ id: uid(), amount: total, paid: base.cardId ? true : !!form.paid }, base);
        if (t.cardId) t.invoice = form.invoice || S.invoiceFor(S.card(t.cardId), t.date);
        S.data.transactions.push(t);
        created.push(t);
      } else {
        const groupId = uid();
        const per = form.installmentMode === 'parcela' ? total : M.round(Math.floor((total / n) * 100) / 100);
        const grand = form.installmentMode === 'parcela' ? M.round(total * n) : total;
        const firstInv = base.cardId ? form.invoice || S.invoiceFor(S.card(base.cardId), base.date) : null;
        for (let i = 0; i < n; i++) {
          let amount = per;
          if (form.installmentMode !== 'parcela' && i === n - 1) amount = M.round(grand - per * (n - 1));
          const date = D.addMonths(base.date, i, D.parse(base.date).d);
          const t = Object.assign({}, base, {
            id: uid(),
            amount,
            date,
            description: base.description,
            groupId,
            installment: i + 1,
            installments: n,
            paid: base.cardId ? true : i === 0 ? !!form.paid : false,
          });
          if (base.cardId) t.invoice = D.addMonth(firstInv, i);
          S.data.transactions.push(t);
          created.push(t);
        }
      }
      S.commit();
      return created;
    },
    updateTransaction(id, form, scope = 'one') {
      const t = S.tx(id);
      if (!t) return;
      S.snapshot('editar lançamento');
      const targets = scope !== 'one' && t.groupId
        ? S.data.transactions.filter((x) => x.groupId === t.groupId && (scope === 'all' || x.installment >= t.installment))
        : [t];
      for (const x of targets) {
        x.description = (form.description || '').trim() || x.description;
        x.categoryId = form.type === 'transfer' ? null : form.categoryId || null;
        x.amount = M.round(Number(form.amount) || 0);
        x.notes = form.notes || '';
        x.tags = form.tags || [];
        x.type = form.type;
        if (x === t) {
          x.date = form.date;
          x.paid = form.cardId ? true : !!form.paid;
        }
        x.cardId = form.type !== 'transfer' ? form.cardId || null : null;
        x.accountId = x.cardId ? null : form.accountId || null;
        x.toAccountId = form.type === 'transfer' ? form.toAccountId : null;
        if (x.cardId) {
          if (x === t) x.invoice = form.invoice || S.invoiceFor(S.card(x.cardId), x.date);
          else if (!x.invoice) x.invoice = S.invoiceFor(S.card(x.cardId), x.date);
        } else delete x.invoice;
      }
      // se editou a parcela e a fatura mudou, realinha as seguintes
      if (t.cardId && t.groupId && scope !== 'one') {
        const later = S.data.transactions.filter((x) => x.groupId === t.groupId && x.installment > t.installment);
        for (const x of later) x.invoice = D.addMonth(t.invoice, x.installment - t.installment);
      }
      S.commit();
    },
    deleteTransaction(id, scope = 'one') {
      const t = S.tx(id);
      if (!t) return 0;
      S.snapshot('excluir lançamento');
      let ids;
      if (scope !== 'one' && t.groupId) {
        ids = new Set(S.data.transactions.filter((x) => x.groupId === t.groupId && (scope === 'all' || x.installment >= t.installment)).map((x) => x.id));
      } else ids = new Set([id]);
      if (S.unlinkInvestmentTx) S.unlinkInvestmentTx(ids);
      S.data.transactions = S.data.transactions.filter((x) => !ids.has(x.id));
      S.commit();
      return ids.size;
    },
    deleteMany(ids) {
      S.snapshot('excluir lançamentos');
      const set = new Set(ids);
      if (S.unlinkInvestmentTx) S.unlinkInvestmentTx(set);
      S.data.transactions = S.data.transactions.filter((x) => !set.has(x.id));
      S.commit();
    },
    setPaid(id, paid, date) {
      const t = S.tx(id);
      if (!t) return;
      t.paid = paid;
      if (paid && date) t.date = date;
      S.commit();
    },
    duplicateTransaction(id) {
      const t = S.tx(id);
      const c = Object.assign({}, t, { id: uid(), createdAt: Date.now(), date: D.today() });
      delete c.groupId; delete c.installment; delete c.installments; delete c.recurringId;
      if (c.cardId) c.invoice = S.invoiceFor(S.card(c.cardId), c.date);
      else c.paid = false;
      S.data.transactions.push(c);
      S.commit();
      return c;
    },

    // Filtro genérico
    query(f = {}) {
      const q = (f.search || '').trim().toLowerCase();
      return S.data.transactions.filter((t) => {
        if (f.start && t.date < f.start) return false;
        if (f.end && t.date > f.end) return false;
        if (f.type && f.type !== 'all') {
          if (f.type === 'expense' && t.type !== 'expense') return false;
          if (f.type === 'income' && t.type !== 'income') return false;
          if (f.type === 'transfer' && t.type !== 'transfer' && t.type !== 'cardpay') return false;
        }
        if (f.categoryId && t.categoryId !== f.categoryId) return false;
        if (f.accountId) {
          if (f.accountId.startsWith('card:')) { if (t.cardId !== f.accountId.slice(5)) return false; }
          else if (t.accountId !== f.accountId && t.toAccountId !== f.accountId) return false;
        }
        if (f.status === 'paid' && !t.paid) return false;
        if (f.status === 'pending' && t.paid) return false;
        if (f.tag && !(t.tags || []).includes(f.tag)) return false;
        if (q) {
          const hay = (t.description + ' ' + (t.notes || '') + ' ' + (t.tags || []).join(' ') + ' ' + (S.cat(t.categoryId)?.name || '')).toLowerCase();
          if (!hay.includes(q) && !M.plain(t.amount).includes(q)) return false;
        }
        return true;
      });
    },
    allTags() {
      const s = new Set();
      for (const t of S.data.transactions) (t.tags || []).forEach((x) => s.add(x));
      return [...s].sort();
    },
    descriptionSuggestions() {
      const m = new Map();
      for (const t of S.data.transactions) {
        if (t.type === 'cardpay') continue;
        const k = t.description;
        if (!m.has(k)) m.set(k, { description: k, categoryId: t.categoryId, type: t.type, count: 0 });
        m.get(k).count++;
      }
      return [...m.values()].sort((a, b) => b.count - a.count).slice(0, 300);
    },

    // ---------- recorrências ----------
    occurrences(r, from, to) {
      const out = [];
      const start = r.startDate;
      const end = r.endDate && r.endDate < to ? r.endDate : to;
      if (end < start) return out;
      if (r.frequency === 'weekly' || r.frequency === 'biweekly') {
        const step = r.frequency === 'weekly' ? 7 : 14;
        for (let d = start; d <= end; d = D.addDays(d, step)) if (d >= from) out.push(d);
      } else if (r.frequency === 'yearly') {
        const s = D.parse(start);
        for (let y = s.y; ; y++) {
          const d = D.make(y, s.m, s.d);
          if (d > end) break;
          if (d >= from && d >= start) out.push(d);
        }
      } else {
        // mensal
        const day = Number(r.day) || D.parse(start).d;
        for (let ym = D.month(start); ; ym = D.addMonth(ym, 1)) {
          const [y, m] = ym.split('-').map(Number);
          const d = D.make(y, m, day);
          if (d > end) break;
          if (d >= from && d >= start) out.push(d);
        }
      }
      return out;
    },
    generateRecurrings() {
      const today = D.today();
      const horizon = D.monthEnd(D.addMonth(D.month(today), 1));
      let changed = false;
      for (const r of S.data.recurrings) {
        if (!r.active) continue;
        const from = r.generatedUntil ? D.addDays(r.generatedUntil, 1) : r.startDate;
        if (from <= horizon) {
          for (const d of S.occurrences(r, from, horizon)) {
            const t = {
              id: uid(), type: r.type, description: r.description, amount: M.round(r.amount), date: d,
              categoryId: r.categoryId || null, accountId: r.cardId ? null : r.accountId || null,
              cardId: r.cardId || null, toAccountId: null, notes: r.notes || '', tags: [],
              recurringId: r.id, paid: r.cardId ? true : !!(r.autoPaid && d <= today), createdAt: Date.now(),
            };
            if (t.cardId && S.card(t.cardId)) t.invoice = S.invoiceFor(S.card(t.cardId), d);
            S.data.transactions.push(t);
            changed = true;
          }
          r.generatedUntil = horizon;
          changed = true;
        }
        if (r.autoPaid && !r.cardId) {
          for (const t of S.data.transactions) {
            if (t.recurringId === r.id && !t.paid && t.date <= today && !t.manualPending) { t.paid = true; changed = true; }
          }
        }
      }
      if (changed && S.data) S.scheduleSave();
      return changed;
    },
    saveRecurring(r) {
      const today = D.today();
      r.amount = M.round(Number(r.amount) || 0);
      if (r.id) {
        S.snapshot('editar recorrência');
        const old = S.data.recurrings.find((x) => x.id === r.id);
        Object.assign(old, r);
        // remove ocorrências futuras não realizadas e regera
        S.data.transactions = S.data.transactions.filter(
          (t) => !(t.recurringId === r.id && t.date >= today && (!t.paid || t.cardId))
        );
        const y = D.addDays(today, -1);
        old.generatedUntil = old.startDate > y ? null : y;
      } else {
        r.id = uid();
        r.active = true;
        r.generatedUntil = null;
        S.data.recurrings.push(r);
      }
      S.generateRecurrings();
      S.commit();
      return r;
    },
    toggleRecurring(id) {
      const r = S.data.recurrings.find((x) => x.id === id);
      r.active = !r.active;
      if (!r.active) {
        const today = D.today();
        S.data.transactions = S.data.transactions.filter((t) => !(t.recurringId === id && t.date >= today && (!t.paid || t.cardId)));
        r.generatedUntil = D.addDays(today, -1);
      } else {
        const y = D.addDays(D.today(), -1);
        if (!r.generatedUntil || r.generatedUntil < y) r.generatedUntil = y;
        S.generateRecurrings();
      }
      S.commit();
    },
    deleteRecurring(id, removeFuture) {
      S.snapshot('excluir recorrência');
      const today = D.today();
      if (removeFuture) {
        S.data.transactions = S.data.transactions.filter((t) => !(t.recurringId === id && t.date >= today && (!t.paid || t.cardId)));
      }
      for (const t of S.data.transactions) if (t.recurringId === id) delete t.recurringId;
      S.data.recurrings = S.data.recurrings.filter((r) => r.id !== id);
      S.commit();
    },
    monthlyEquivalent(r) {
      const f = { monthly: 1, weekly: 52 / 12, biweekly: 26 / 12, yearly: 1 / 12 }[r.frequency] || 1;
      return r.amount * f;
    },

    // ---------- orçamentos ----------
    saveBudget(b) {
      b.amount = M.round(Number(b.amount) || 0);
      if (b.id) Object.assign(S.data.budgets.find((x) => x.id === b.id), b);
      else { b.id = uid(); S.data.budgets.push(b); }
      S.commit();
    },
    deleteBudget(id) {
      S.data.budgets = S.data.budgets.filter((b) => b.id !== id);
      S.commit();
    },
    spentInCategory(categoryId, start, end) {
      let s = 0;
      for (const t of S.data.transactions) {
        if (t.date < start || t.date > end) continue;
        if (categoryId && t.categoryId !== categoryId) continue;
        if (t.type === 'expense') s += t.amount;
        else if (t.type === 'income' && t.cardId) s -= t.amount; // estorno no cartão
      }
      return M.round(s);
    },
    budgetStatus(month) {
      const start = D.monthStart(month), end = D.monthEnd(month);
      return S.data.budgets.map((b) => {
        const spent = S.spentInCategory(b.categoryId || null, start, end);
        const ratio = b.amount > 0 ? spent / b.amount : 0;
        return { ...b, spent, ratio, remaining: M.round(b.amount - spent), cat: S.cat(b.categoryId) };
      }).sort((a, b) => b.ratio - a.ratio);
    },

    // ---------- metas ----------
    saveGoal(g) {
      g.target = M.round(Number(g.target) || 0);
      if (g.id) Object.assign(S.data.goals.find((x) => x.id === g.id), g);
      else { g.id = uid(); g.deposits = []; g.createdAt = D.today(); S.data.goals.push(g); }
      S.commit();
    },
    deleteGoal(id) {
      S.snapshot('excluir meta');
      S.data.goals = S.data.goals.filter((g) => g.id !== id);
      S.commit();
    },
    goalDeposit(id, amount, date, note) {
      const g = S.data.goals.find((x) => x.id === id);
      g.deposits.push({ id: uid(), amount: M.round(amount), date, note: note || '' });
      S.commit();
    },
    goalRemoveDeposit(id, depId) {
      const g = S.data.goals.find((x) => x.id === id);
      g.deposits = g.deposits.filter((d) => d.id !== depId);
      S.commit();
    },
    goalSaved(g) {
      return M.round(sum(g.deposits || [], (d) => d.amount));
    },

    // ---------- análises ----------
    // Receitas e despesas (exclui transferências e pagamentos de fatura;
    // estorno no cartão abate despesas)
    summary(start, end) {
      let income = 0, expense = 0, incomePaid = 0, expensePaid = 0, count = 0;
      const byCatE = new Map(), byCatI = new Map();
      for (const t of S.data.transactions) {
        if (t.date < start || t.date > end) continue;
        if (t.type === 'transfer' || t.type === 'cardpay') continue;
        count++;
        if (t.type === 'income' && !t.cardId) {
          income += t.amount;
          if (t.paid) incomePaid += t.amount;
          byCatI.set(t.categoryId, (byCatI.get(t.categoryId) || 0) + t.amount);
        } else {
          const v = t.type === 'expense' ? t.amount : -t.amount;
          expense += v;
          if (t.paid) expensePaid += v;
          byCatE.set(t.categoryId, (byCatE.get(t.categoryId) || 0) + v);
        }
      }
      const toList = (m) => [...m.entries()].map(([id, v]) => ({ id, cat: S.cat(id), total: M.round(v) })).filter((x) => x.total > 0.004).sort((a, b) => b.total - a.total);
      return {
        income: M.round(income), expense: M.round(expense), net: M.round(income - expense),
        incomePaid: M.round(incomePaid), expensePaid: M.round(expensePaid),
        incomePending: M.round(income - incomePaid), expensePending: M.round(expense - expensePaid),
        count, byCatE: toList(byCatE), byCatI: toList(byCatI),
      };
    },
    daily(start, end) {
      const map = new Map(D.range(start, end).map((d) => [d, { income: 0, expense: 0 }]));
      for (const t of S.data.transactions) {
        if (t.date < start || t.date > end) continue;
        const o = map.get(t.date);
        if (!o) continue;
        if (t.type === 'income' && !t.cardId) o.income += t.amount;
        else if (t.type === 'expense') o.expense += t.amount;
        else if (t.type === 'income' && t.cardId) o.expense -= t.amount;
      }
      return [...map.entries()].map(([d, v]) => ({ date: d, income: M.round(v.income), expense: M.round(v.expense) }));
    },
    monthlySeries(endMonth, n) {
      const out = [];
      for (let i = n - 1; i >= 0; i--) {
        const ym = D.addMonth(endMonth, -i);
        const s = S.summary(D.monthStart(ym), D.monthEnd(ym));
        out.push({ month: ym, income: s.income, expense: s.expense, net: s.net });
      }
      return out;
    },
    balanceSeries(endMonth, n) {
      const out = [];
      for (let i = n - 1; i >= 0; i--) {
        const ym = D.addMonth(endMonth, -i);
        out.push({ month: ym, balance: S.totalBalance(D.monthEnd(ym)) });
      }
      return out;
    },
    // Saldo diário (realizado até hoje, previsto depois) para o mês
    balanceProjection(ym) {
      const start = D.monthStart(ym), end = D.monthEnd(ym), today = D.today();
      const accIds = new Set(S.accounts().filter((a) => a.includeInTotal !== false).map((a) => a.id));
      let bal = S.totalBalance(D.addDays(start, -1));
      // pagos entram na própria data; pendentes entram na data prevista
      // (ou hoje, se já estiverem atrasados dentro do mês)
      const flow = new Map();
      const add = (d, v) => flow.set(d, (flow.get(d) || 0) + v);
      const when = (t) => (t.paid || t.date >= today ? t.date : today);
      for (const t of S.data.transactions) {
        if (t.date < start || t.date > end) continue;
        if (t.cardId && t.type !== 'cardpay') continue;
        const inA = accIds.has(t.accountId), inB = accIds.has(t.toAccountId);
        const d = when(t);
        if (d > end) continue;
        if (t.type === 'income' && inA) add(d, t.amount);
        else if ((t.type === 'expense' || t.type === 'cardpay') && inA) add(d, -t.amount);
        else if (t.type === 'transfer') { if (inA) add(d, -t.amount); if (inB) add(d, t.amount); }
      }
      // faturas com vencimento no mês ainda não quitadas entram como previsão
      for (const c of S.cards()) {
        const info = S.invoiceInfo(c.id, ym);
        const rem = M.round(info.remaining - info.scheduled);
        if (rem > 0) {
          const d = info.due >= today ? info.due : today;
          if (d >= start && d <= end) add(d, -rem);
        }
      }
      const out = [];
      for (const d of D.range(start, end)) {
        bal += flow.get(d) || 0;
        out.push({ date: d, balance: M.round(bal), future: d > today });
      }
      return out;
    },
    pendingItems(until) {
      const items = [];
      for (const t of S.data.transactions) {
        if (t.paid || t.cardId && t.type !== 'cardpay') continue;
        if (until && t.date > until) continue;
        items.push({ kind: 'tx', date: t.date, t });
      }
      for (const c of S.cards()) {
        for (const inv of S.cardInvoices(c.id)) {
          const info = S.invoiceInfo(c.id, inv);
          if (info.remaining <= 0.004 || info.scheduled >= info.remaining) continue;
          if (until && info.due > until) continue;
          items.push({ kind: 'invoice', date: info.due, info });
        }
      }
      return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    },
    alerts() {
      const today = D.today();
      const days = S.data.settings.alertDays || 7;
      const soon = D.addDays(today, days);
      const out = [];
      const pend = S.pendingItems(soon);
      const overdue = pend.filter((p) => p.date < today);
      const due = pend.filter((p) => p.date >= today);
      if (overdue.length) out.push({ level: 'critical', icon: '⚠️', text: `${overdue.length} ${overdue.length > 1 ? 'itens atrasados' : 'item atrasado'}`, view: 'agenda' });
      const dueExp = due.filter((p) => p.kind === 'invoice' || p.t.type !== 'income');
      if (dueExp.length) out.push({ level: 'warning', icon: '📅', text: `${dueExp.length} ${dueExp.length > 1 ? 'contas vencem' : 'conta vence'} nos próximos ${days} dias`, view: 'agenda' });
      for (const b of S.budgetStatus(D.month(today))) {
        if (b.ratio >= 1) out.push({ level: 'critical', icon: '🎯', text: `Orçamento estourado: ${b.cat ? b.cat.name : 'Geral'} (${M.pct(b.ratio)})`, view: 'budgets' });
        else if (b.ratio >= 0.8) out.push({ level: 'warning', icon: '🎯', text: `Orçamento quase no limite: ${b.cat ? b.cat.name : 'Geral'} (${M.pct(b.ratio)})`, view: 'budgets' });
      }
      for (const c of S.cards()) {
        if (c.limit > 0) {
          const r = S.cardUsed(c.id) / c.limit;
          if (r >= 0.9) out.push({ level: r >= 1 ? 'critical' : 'warning', icon: '💳', text: `${c.name}: ${M.pct(r)} do limite usado`, view: 'cards' });
        }
      }
      return out;
    },
  };

  window.S = S;
})();
