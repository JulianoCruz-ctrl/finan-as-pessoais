// Formulários (modais) reutilizados em várias telas
(function () {
  const { D, M, esc } = U;

  const moneyInput = (name, value, attrs = '') =>
    `<div class="money-input"><span>R$</span><input name="${name}" inputmode="decimal" value="${value != null && value !== '' ? M.plain(value) : ''}" placeholder="0,00" ${attrs}></div>`;

  const F = {
    moneyInput,

    // ---------------- LANÇAMENTO ----------------
    transaction(opts = {}) {
      const editing = opts.id ? S.tx(opts.id) : null;
      if (editing && editing.investmentId && S.inv(editing.investmentId)) {
        UI.toast('Este lançamento pertence a um investimento: edite pela aba Investimentos.');
        Views.investments.open(editing.investmentId);
        return;
      }
      if (!S.accounts().length && !S.cards().length) {
        UI.toast('Cadastre primeiro uma conta (ex.: sua conta bancária ou carteira).', { type: 'warning' });
        F.account({ after: () => F.transaction(opts) });
        return;
      }
      const t = editing || {
        type: opts.type || 'expense',
        date: opts.date || D.today(),
        amount: '',
        description: '',
        categoryId: opts.categoryId || '',
        accountId: opts.accountId || (S.accounts()[0] && S.accounts()[0].id),
        cardId: opts.cardId || null,
        paid: opts.paid ?? true,
        notes: '',
        tags: [],
      };
      if (opts.duplicateOf) Object.assign(t, S.tx(opts.duplicateOf), { id: null, date: D.today() });
      const isGroup = editing && editing.groupId;
      const source = t.cardId ? 'card:' + t.cardId : t.accountId || '';
      const suggestions = S.descriptionSuggestions();

      const body = `
        <form id="txForm" class="form" autocomplete="off">
          <div class="seg seg-type" role="tablist">
            <label><input type="radio" name="type" value="expense" ${t.type === 'expense' ? 'checked' : ''}><span>Despesa</span></label>
            <label><input type="radio" name="type" value="income" ${t.type === 'income' ? 'checked' : ''}><span>Receita</span></label>
            <label><input type="radio" name="type" value="transfer" ${t.type === 'transfer' ? 'checked' : ''}><span>Transferência</span></label>
          </div>
          <div class="grid-2">
            <div class="field field-amount">
              <label>Valor</label>
              ${moneyInput('amount', t.amount, 'autofocus required')}
            </div>
            <div class="field">
              <label>Data</label>
              <div class="row-inline">
                <input type="date" name="date" value="${t.date}" required>
                <button type="button" class="btn btn-sm btn-ghost" data-date="0">Hoje</button>
                <button type="button" class="btn btn-sm btn-ghost" data-date="-1">Ontem</button>
              </div>
            </div>
          </div>
          <div class="field">
            <label>Descrição</label>
            <input name="description" list="descList" value="${esc(t.description)}" placeholder="Ex.: Mercado, Aluguel, Salário…">
            <datalist id="descList">${suggestions.map((s) => `<option value="${esc(s.description)}">`).join('')}</datalist>
          </div>
          <div class="grid-2 only-not-transfer">
            <div class="field">
              <label>Categoria</label>
              <select name="categoryId" id="txCat"></select>
            </div>
            <div class="field">
              <label id="srcLabel">Pagar com</label>
              <select name="source" id="txSource"></select>
            </div>
          </div>
          <div class="grid-2 only-transfer">
            <div class="field">
              <label>Da conta</label>
              <select name="fromAccount">${UI.accountOptions(t.accountId)}</select>
            </div>
            <div class="field">
              <label>Para a conta</label>
              <select name="toAccountId">${UI.accountOptions(t.toAccountId || (S.accounts()[1] && S.accounts()[1].id))}</select>
            </div>
          </div>
          <div class="grid-2 only-card">
            <div class="field">
              <label>Fatura</label>
              <select name="invoice" id="txInvoice"></select>
            </div>
            <div class="field ${editing ? 'hidden' : ''}">
              <label>Parcelas</label>
              <div class="row-inline">
                <input type="number" name="installments" min="1" max="120" value="1" style="width:90px">
                <select name="installmentMode">
                  <option value="total">valor é o total</option>
                  <option value="parcela">valor é da parcela</option>
                </select>
              </div>
              <small class="hint" id="instHint"></small>
            </div>
          </div>
          <div class="grid-2 only-account">
            <label class="check-row"><input type="checkbox" name="paid" ${t.paid ? 'checked' : ''}> <span id="paidLabel">Já foi pago</span></label>
            ${editing ? '' : `
            <div class="field">
              <label>Repetir / parcelar</label>
              <div class="row-inline">
                <select name="repeat" id="txRepeat">
                  <option value="">Não repetir</option>
                  <option value="installments">Parcelado</option>
                  <option value="monthly">Todo mês (fixo)</option>
                  <option value="weekly">Toda semana</option>
                  <option value="biweekly">A cada 2 semanas</option>
                  <option value="yearly">Todo ano</option>
                </select>
                <input type="number" name="installmentsAcc" min="2" max="120" value="2" style="width:80px" class="hidden" id="instAcc" title="Número de parcelas">
              </div>
            </div>`}
          </div>
          <details class="more" ${t.notes || (t.tags && t.tags.length) ? 'open' : ''}>
            <summary>Observações e etiquetas</summary>
            <div class="field"><label>Observações</label><textarea name="notes" rows="2">${esc(t.notes || '')}</textarea></div>
            <div class="field"><label>Etiquetas (separadas por vírgula)</label><input name="tags" value="${esc((t.tags || []).join(', '))}" placeholder="ex.: viagem, trabalho" list="tagList">
            <datalist id="tagList">${S.allTags().map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>
          </details>
          ${isGroup ? `<div class="field scope-box"><label>Aplicar alterações em</label>
            <div class="seg seg-sm">
              <label><input type="radio" name="scope" value="one" checked><span>Somente esta (${editing.installment}/${editing.installments})</span></label>
              <label><input type="radio" name="scope" value="future"><span>Esta e as próximas</span></label>
              <label><input type="radio" name="scope" value="all"><span>Todas</span></label>
            </div></div>` : ''}
          ${editing && editing.recurringId ? `<p class="hint">${Icon('repeat', 13)} Lançamento gerado por uma recorrência. Para mudar todos os meses, edite em <b>Recorrentes</b>.</p>` : ''}
        </form>`;

      const footer = `
        ${editing ? `<button class="btn btn-danger-ghost" data-del>Excluir</button><span class="spacer"></span>` : ''}
        <button class="btn btn-ghost" data-close>Cancelar</button>
        ${editing ? '' : `<button class="btn btn-ghost" data-save-new>Salvar e criar outro</button>`}
        <button class="btn btn-primary" data-save>${editing ? 'Salvar alterações' : 'Adicionar'}</button>`;

      const m = UI.modal({
        title: editing ? 'Editar lançamento' : 'Novo lançamento',
        body, footer, cls: 'modal-tx',
        onMount(el) {
          const form = el.querySelector('#txForm');
          const catSel = form.querySelector('#txCat');
          const srcSel = form.querySelector('#txSource');
          const invSel = form.querySelector('#txInvoice');
          const getType = () => form.querySelector('input[name=type]:checked').value;
          let lastType = null;

          const refreshInvoice = () => {
            const v = srcSel.value;
            if (!v.startsWith('card:')) return;
            const card = S.card(v.slice(5));
            const date = form.date.value || D.today();
            const def = editing && editing.cardId === card.id && editing.invoice ? editing.invoice : S.invoiceFor(card, date);
            const auto = S.invoiceFor(card, date);
            const opts = [];
            for (let i = -2; i <= 3; i++) opts.push(D.addMonth(auto, i));
            if (!opts.includes(def)) opts.push(def);
            invSel.innerHTML = opts.sort().map((o) => `<option value="${o}" ${o === def ? 'selected' : ''}>${D.fmtMonthCap(o)}${o === auto ? ' (automática)' : ''}</option>`).join('');
          };
          const refreshInstHint = () => {
            const n = Number(form.installments?.value) || 1;
            const v = M.parse(form.amount.value);
            const hint = form.querySelector('#instHint');
            if (!hint) return;
            if (n > 1 && v > 0) {
              hint.textContent = form.installmentMode.value === 'total'
                ? `${n}x de ${M.fmt(v / n, { force: true })}`
                : `Total de ${M.fmt(v * n, { force: true })}`;
            } else hint.textContent = '';
          };
          const refresh = () => {
            const type = getType();
            if (type !== lastType) {
              if (type !== 'transfer') {
                const cur = lastType === null ? t.categoryId : '';
                catSel.innerHTML = UI.categoryOptions(type, cur);
                srcSel.innerHTML = UI.accountOptions(srcSel.value || source, { cards: true });
              }
              lastType = type;
            }
            el.classList.toggle('is-transfer', type === 'transfer');
            el.classList.toggle('is-income', type === 'income');
            const isCard = type !== 'transfer' && srcSel.value.startsWith('card:');
            el.classList.toggle('is-card', isCard);
            el.querySelector('#srcLabel').textContent = type === 'income' ? (isCard ? 'Estorno no cartão' : 'Receber em') : 'Pagar com';
            el.querySelector('#paidLabel').textContent = type === 'income' ? 'Já foi recebido' : type === 'transfer' ? 'Já foi realizada' : 'Já foi pago';
            if (isCard) refreshInvoice();
            const rep = form.querySelector('#txRepeat');
            if (rep) {
              form.querySelector('#instAcc').classList.toggle('hidden', rep.value !== 'installments');
            }
            refreshInstHint();
          };
          form.addEventListener('change', refresh);
          form.addEventListener('input', (e) => { if (e.target.name === 'amount' || e.target.name === 'installments') refreshInstHint(); });
          form.date.addEventListener('change', refreshInvoice);
          el.querySelectorAll('[data-date]').forEach((b) => b.addEventListener('click', () => {
            form.date.value = D.addDays(D.today(), Number(b.dataset.date));
            refresh();
          }));
          // Sugestão de categoria pela descrição
          form.description.addEventListener('change', () => {
            const s = suggestions.find((x) => x.description.toLowerCase() === form.description.value.trim().toLowerCase());
            if (s && s.categoryId && s.type === getType() && !catSel.value) catSel.value = s.categoryId;
            else if (s && s.categoryId && s.type === getType()) catSel.value = s.categoryId;
          });
          refresh();

          const submit = (again) => {
            const d = UI.formData(form);
            const type = d.type;
            const amount = M.parse(d.amount);
            if (!(amount > 0)) { UI.toast('Informe um valor maior que zero.', { type: 'warning' }); form.amount.focus(); return; }
            if (!d.date) { UI.toast('Informe a data.', { type: 'warning' }); return; }
            const payload = {
              type, amount, date: d.date, description: d.description, notes: d.notes,
              tags: d.tags.split(',').map((x) => x.trim()).filter(Boolean),
              paid: d.paid,
            };
            if (type === 'transfer') {
              payload.accountId = d.fromAccount;
              payload.toAccountId = d.toAccountId;
              if (!payload.accountId || payload.accountId === payload.toAccountId) { UI.toast('Escolha contas de origem e destino diferentes.', { type: 'warning' }); return; }
            } else {
              payload.categoryId = d.categoryId || null;
              if (!d.source) { UI.toast('Escolha a conta ou cartão.', { type: 'warning' }); return; }
              if (d.source.startsWith('card:')) { payload.cardId = d.source.slice(5); payload.invoice = d.invoice; }
              else payload.accountId = d.source;
            }
            if (editing) {
              S.updateTransaction(editing.id, payload, d.scope || 'one');
              UI.toast('Lançamento atualizado.', { type: 'success' });
              m.close();
              return;
            }
            const rep = d.repeat || '';
            if (payload.cardId) {
              payload.installments = Number(d.installments) || 1;
              payload.installmentMode = d.installmentMode;
              S.addTransaction(payload);
            } else if (rep === 'installments') {
              payload.installments = Number(d.installmentsAcc) || 2;
              payload.installmentMode = 'total';
              S.addTransaction(payload);
            } else if (rep && type !== 'transfer') {
              S.saveRecurring({
                type, description: payload.description || 'Recorrente', amount, categoryId: payload.categoryId,
                accountId: payload.accountId || null, cardId: payload.cardId || null, frequency: rep,
                day: D.parse(d.date).d, startDate: d.date, endDate: null, autoPaid: false,
                notes: payload.notes,
              });
              // marca a primeira ocorrência como paga, se indicado
              if (d.paid) {
                const r = S.data.recurrings[S.data.recurrings.length - 1];
                const first = S.data.transactions.find((x) => x.recurringId === r.id && x.date === d.date);
                if (first) { first.paid = true; S.commit(); }
              }
            } else {
              S.addTransaction(payload);
            }
            UI.toast(rep && rep !== 'installments' ? 'Recorrência criada.' : 'Lançamento adicionado.', { type: 'success' });
            if (again) {
              m.close();
              F.transaction({ type, date: d.date, accountId: payload.accountId, cardId: payload.cardId });
            } else m.close();
          };
          el.querySelector('[data-save]').addEventListener('click', () => submit(false));
          el.querySelector('[data-save-new]')?.addEventListener('click', () => submit(true));
          form.addEventListener('submit', (e) => { e.preventDefault(); submit(false); });
          form.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && !(e.target.list)) { e.preventDefault(); submit(false); }
            if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); submit(false); }
          });
          el.querySelector('[data-del]')?.addEventListener('click', async () => {
            m.close();
            F.deleteTx(editing.id);
          });
        },
      });
    },

    async deleteTx(id) {
      const t = S.tx(id);
      if (!t) return;
      let scope = 'one';
      if (t.groupId) {
        scope = await UI.confirm({
          title: 'Excluir parcela', danger: true, okLabel: 'Excluir',
          message: `"${esc(t.description)}" faz parte de um parcelamento (${t.installment}/${t.installments}).`,
          options: [{ value: 'one', label: 'Somente esta parcela' }, { value: 'future', label: 'Esta e as próximas' }, { value: 'all', label: 'Todas as parcelas' }],
        });
        if (!scope) return;
      } else {
        const ok = await UI.confirm({ title: 'Excluir lançamento', danger: true, okLabel: 'Excluir', message: `Excluir "<b>${esc(t.description)}</b>" de ${M.fmt(t.amount)}?` });
        if (!ok) return;
      }
      const n = S.deleteTransaction(id, scope);
      UI.toast(n > 1 ? `${n} lançamentos excluídos.` : 'Lançamento excluído.', { action: () => S.undo(), actionLabel: 'Desfazer' });
    },

    // Confirmar pagamento de um pendente
    payTx(id) {
      const t = S.tx(id);
      const label = t.type === 'income' ? 'Confirmar recebimento' : 'Confirmar pagamento';
      UI.modal({
        title: label,
        body: `<form class="form" id="payForm">
          <p class="confirm-msg"><b>${esc(t.description)}</b> — vencimento ${D.fmt(t.date)}</p>
          <div class="grid-2">
            <div class="field"><label>Valor</label>${moneyInput('amount', t.amount)}</div>
            <div class="field"><label>Data do ${t.type === 'income' ? 'recebimento' : 'pagamento'}</label><input type="date" name="date" value="${D.today()}"></div>
          </div>
          <div class="field"><label>Conta</label><select name="accountId">${UI.accountOptions(t.accountId)}</select></div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>${label}</button>`,
        onMount(el, m) {
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(el.querySelector('#payForm'));
            t.amount = M.parse(d.amount) || t.amount;
            t.accountId = d.accountId;
            if (t.type === 'transfer') t.accountId = d.accountId;
            S.setPaid(t.id, true, d.date);
            m.close();
            UI.toast(t.type === 'income' ? 'Recebimento confirmado.' : 'Pagamento confirmado.', { type: 'success' });
          });
        },
      });
    },

    // ---------------- CONTA ----------------
    account({ id, after } = {}) {
      const a = id ? S.acc(id) : { name: '', type: 'corrente', initialBalance: 0, color: S.EXTRA_COLORS[S.data.accounts.length % 8], includeInTotal: true, icon: '🏦' };
      UI.modal({
        title: id ? 'Editar conta' : 'Nova conta',
        body: `<form class="form" id="accForm">
          <div class="grid-2">
            <div class="field"><label>Nome</label><input name="name" value="${esc(a.name)}" placeholder="Ex.: Nubank, Itaú, Carteira" required></div>
            <div class="field"><label>Tipo</label><select name="type">${Object.entries(S.ACCOUNT_TYPES).map(([k, v]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
          </div>
          <div class="field"><label>Saldo inicial ${id ? '(saldo antes de qualquer lançamento)' : '(quanto tem hoje)'}</label>${moneyInput('initialBalance', a.initialBalance)}
          <small class="hint">Use valor negativo se estiver no cheque especial (ex.: -150,00).</small></div>
          <label class="check-row"><input type="checkbox" name="includeInTotal" ${a.includeInTotal !== false ? 'checked' : ''}> <span>Somar no saldo total</span></label>
          <div class="field"><label>Cor</label>${UI.colorPicker('color', a.color)}</div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
        onMount(el, m) {
          const save = () => {
            const d = UI.formData(el.querySelector('#accForm'));
            if (!d.name.trim()) { UI.toast('Dê um nome para a conta.', { type: 'warning' }); return; }
            const raw = String(d.initialBalance).trim();
            const neg = raw.startsWith('-');
            let v = M.parse(raw);
            if (neg && v > 0) v = -v;
            S.saveAccount({ id, name: d.name.trim(), type: d.type, initialBalance: v, includeInTotal: d.includeInTotal, color: d.color || a.color });
            m.close();
            UI.toast('Conta salva.', { type: 'success' });
            after && after();
          };
          el.querySelector('[data-ok]').addEventListener('click', save);
          el.querySelector('#accForm').addEventListener('submit', (e) => { e.preventDefault(); save(); });
        },
      });
    },

    adjustBalance(id) {
      const a = S.acc(id);
      const cur = S.accountBalance(id);
      UI.modal({
        title: 'Ajustar saldo — ' + esc(a.name),
        body: `<form class="form" id="adjForm">
          <p class="confirm-msg">Saldo no app: <b>${M.fmt(cur, { force: true })}</b>. Informe o saldo real que aparece no banco; a diferença vira um lançamento de ajuste.</p>
          <div class="field"><label>Saldo real</label>${moneyInput('real', cur)}</div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Ajustar</button>`,
        onMount(el, m) {
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const raw = el.querySelector('[name=real]').value.trim();
            let v = M.parse(raw);
            if (raw.startsWith('-') && v > 0) v = -v;
            const diff = M.round(v - cur);
            if (Math.abs(diff) < 0.005) { m.close(); return; }
            S.addTransaction({ type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), date: D.today(), description: 'Ajuste de saldo', accountId: id, paid: true, tags: ['ajuste'] });
            m.close();
            UI.toast('Saldo ajustado.', { type: 'success' });
          });
        },
      });
    },

    // ---------------- CARTÃO ----------------
    card({ id, after } = {}) {
      const c = id ? S.card(id) : { name: '', limit: '', closingDay: 1, dueDay: 10, color: S.EXTRA_COLORS[(S.data.cards.length + 6) % 8], paymentAccountId: S.accounts()[0]?.id, brand: 'mastercard' };
      UI.modal({
        title: id ? 'Editar cartão' : 'Novo cartão de crédito',
        body: `<form class="form" id="cardForm">
          <div class="grid-2">
            <div class="field"><label>Nome do cartão</label><input name="name" value="${esc(c.name)}" placeholder="Ex.: Nubank, Inter Gold" required></div>
            <div class="field"><label>Bandeira</label><select name="brand">${['mastercard', 'visa', 'elo', 'amex', 'hipercard', 'outra'].map((b) => `<option ${c.brand === b ? 'selected' : ''} value="${b}">${b[0].toUpperCase() + b.slice(1)}</option>`).join('')}</select></div>
          </div>
          <div class="field"><label>Limite</label>${moneyInput('limit', c.limit)}</div>
          <div class="grid-2">
            <div class="field"><label>Dia de fechamento</label><input type="number" min="1" max="31" name="closingDay" value="${c.closingDay}"></div>
            <div class="field"><label>Dia de vencimento</label><input type="number" min="1" max="31" name="dueDay" value="${c.dueDay}"></div>
          </div>
          <small class="hint">Compras feitas a partir do dia de fechamento entram na fatura seguinte.</small>
          <div class="field"><label>Conta usada para pagar a fatura</label><select name="paymentAccountId">${UI.accountOptions(c.paymentAccountId, { emptyLabel: '—' })}</select></div>
          <div class="field"><label>Cor</label>${UI.colorPicker('color', c.color)}</div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
        onMount(el, m) {
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(el.querySelector('#cardForm'));
            if (!d.name.trim()) { UI.toast('Dê um nome para o cartão.', { type: 'warning' }); return; }
            S.saveCard({ id, name: d.name.trim(), brand: d.brand, limit: M.parse(d.limit), closingDay: d.closingDay, dueDay: d.dueDay, paymentAccountId: d.paymentAccountId || null, color: d.color || c.color });
            m.close();
            UI.toast('Cartão salvo.', { type: 'success' });
            after && after();
          });
        },
      });
    },

    payInvoice(cardId, inv) {
      const info = S.invoiceInfo(cardId, inv);
      const card = info.card;
      if (!S.accounts().length) { UI.toast('Cadastre uma conta para pagar a fatura.', { type: 'warning' }); return; }
      UI.modal({
        title: `Pagar fatura — ${esc(card.name)}`,
        body: `<form class="form" id="invForm">
          <p class="confirm-msg">Fatura de <b>${D.fmtMonthCap(inv)}</b> · vence ${D.fmt(info.due)}<br>
          Total ${M.fmt(info.total, { force: true })} · já pago ${M.fmt(info.paid, { force: true })} · <b>restante ${M.fmt(info.remaining, { force: true })}</b></p>
          <div class="grid-2">
            <div class="field"><label>Valor pago</label>${moneyInput('amount', info.remaining)}</div>
            <div class="field"><label>Data</label><input type="date" name="date" value="${D.today()}"></div>
          </div>
          <div class="field"><label>Pagar com a conta</label><select name="accountId">${UI.accountOptions(card.paymentAccountId)}</select></div>
          <label class="check-row"><input type="checkbox" name="paid" checked> <span>Pagamento já realizado (desmarque para agendar)</span></label>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Confirmar pagamento</button>`,
        onMount(el, m) {
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(el.querySelector('#invForm'));
            const amount = M.parse(d.amount);
            if (!(amount > 0)) { UI.toast('Informe o valor.', { type: 'warning' }); return; }
            S.payInvoice({ cardId, inv, accountId: d.accountId, amount, date: d.date, paid: d.paid });
            m.close();
            UI.toast('Pagamento de fatura registrado.', { type: 'success' });
          });
        },
      });
    },

    // ---------------- RECORRÊNCIA ----------------
    recurring({ id, type } = {}) {
      const r = id ? S.data.recurrings.find((x) => x.id === id) : {
        type: type || 'expense', description: '', amount: '', categoryId: '', accountId: S.accounts()[0]?.id, cardId: null,
        frequency: 'monthly', day: D.parse(D.today()).d, startDate: D.today(), endDate: '', autoPaid: type === 'income', notes: '',
      };
      const src = r.cardId ? 'card:' + r.cardId : r.accountId;
      UI.modal({
        title: id ? 'Editar recorrência' : 'Nova recorrência',
        body: `<form class="form" id="recForm">
          <div class="seg seg-type">
            <label><input type="radio" name="type" value="expense" ${r.type === 'expense' ? 'checked' : ''}><span>Despesa fixa</span></label>
            <label><input type="radio" name="type" value="income" ${r.type === 'income' ? 'checked' : ''}><span>Receita fixa (ex.: salário)</span></label>
          </div>
          <div class="grid-2">
            <div class="field"><label>Descrição</label><input name="description" value="${esc(r.description)}" placeholder="Ex.: Salário, Aluguel, Internet" required></div>
            <div class="field"><label>Valor</label>${moneyInput('amount', r.amount)}</div>
          </div>
          <div class="grid-2">
            <div class="field"><label>Categoria</label><select name="categoryId" id="recCat">${UI.categoryOptions(r.type, r.categoryId)}</select></div>
            <div class="field"><label>Conta / cartão</label><select name="source">${UI.accountOptions(src, { cards: true })}</select></div>
          </div>
          <div class="grid-3">
            <div class="field"><label>Frequência</label><select name="frequency">
              <option value="monthly" ${r.frequency === 'monthly' ? 'selected' : ''}>Mensal</option>
              <option value="weekly" ${r.frequency === 'weekly' ? 'selected' : ''}>Semanal</option>
              <option value="biweekly" ${r.frequency === 'biweekly' ? 'selected' : ''}>Quinzenal (14 dias)</option>
              <option value="yearly" ${r.frequency === 'yearly' ? 'selected' : ''}>Anual</option>
            </select></div>
            <div class="field" id="dayField"><label>Dia do mês</label><input type="number" min="1" max="31" name="day" value="${r.day || ''}"></div>
            <div class="field"><label>Começa em</label><input type="date" name="startDate" value="${r.startDate}"></div>
          </div>
          <div class="grid-2">
            <div class="field"><label>Termina em (opcional)</label><input type="date" name="endDate" value="${r.endDate || ''}"></div>
            <label class="check-row" style="align-self:end"><input type="checkbox" name="autoPaid" ${r.autoPaid ? 'checked' : ''}> <span>Confirmar automaticamente na data</span></label>
          </div>
          <small class="hint">Os lançamentos são criados automaticamente até o fim do próximo mês. Sem confirmação automática, eles aparecem em <b>Contas a pagar</b> para você confirmar.</small>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
        onMount(el, m) {
          const form = el.querySelector('#recForm');
          form.addEventListener('change', (e) => {
            if (e.target.name === 'type') form.querySelector('#recCat').innerHTML = UI.categoryOptions(e.target.value, '');
            el.querySelector('#dayField').classList.toggle('hidden', form.frequency.value !== 'monthly');
          });
          el.querySelector('#dayField').classList.toggle('hidden', r.frequency !== 'monthly');
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(form);
            const amount = M.parse(d.amount);
            if (!d.description.trim() || !(amount > 0)) { UI.toast('Preencha descrição e valor.', { type: 'warning' }); return; }
            if (!d.source) { UI.toast('Escolha a conta ou cartão.', { type: 'warning' }); return; }
            const isCard = d.source.startsWith('card:');
            S.saveRecurring({
              id, type: d.type, description: d.description.trim(), amount, categoryId: d.categoryId || null,
              accountId: isCard ? null : d.source, cardId: isCard ? d.source.slice(5) : null,
              frequency: d.frequency, day: Number(d.day) || D.parse(d.startDate).d, startDate: d.startDate || D.today(),
              endDate: d.endDate || null, autoPaid: d.autoPaid,
            });
            m.close();
            UI.toast('Recorrência salva.', { type: 'success' });
          });
        },
      });
    },

    // ---------------- CATEGORIA ----------------
    category({ id, type } = {}) {
      const c = id ? S.cat(id) : { name: '', type: type || 'expense', icon: 'package', color: S.EXTRA_COLORS[S.data.categories.length % S.EXTRA_COLORS.length] };
      UI.modal({
        title: id ? 'Editar categoria' : 'Nova categoria',
        body: `<form class="form" id="catForm">
          <div class="grid-2">
            <div class="field"><label>Nome</label><input name="name" value="${esc(c.name)}" required></div>
            <div class="field"><label>Tipo</label><select name="type" ${id ? 'disabled' : ''}>
              <option value="expense" ${c.type === 'expense' ? 'selected' : ''}>Despesa</option>
              <option value="income" ${c.type === 'income' ? 'selected' : ''}>Receita</option></select></div>
          </div>
          <div class="field"><label>Ícone</label>${UI.emojiPicker('icon', c.icon)}</div>
          <div class="field"><label>Cor</label>${UI.colorPicker('color', c.color)}</div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
        onMount(el, m) {
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(el.querySelector('#catForm'));
            if (!d.name.trim()) return;
            S.saveCategory({ id, name: d.name.trim(), type: id ? c.type : d.type, icon: d.icon || c.icon, color: d.color || c.color });
            m.close();
          });
        },
      });
    },

    // ---------------- ORÇAMENTO ----------------
    budget({ id } = {}) {
      const b = id ? S.data.budgets.find((x) => x.id === id) : { categoryId: '', amount: '' };
      const used = new Set(S.data.budgets.filter((x) => x.id !== id).map((x) => x.categoryId || ''));
      const opts = [`<option value="" ${used.has('') ? 'disabled' : ''}>Gasto total do mês (geral)</option>`]
        .concat(S.categories('expense').map((c) => `<option value="${c.id}" ${c.id === b.categoryId ? 'selected' : ''} ${used.has(c.id) ? 'disabled' : ''}>${esc(S.catText(c))}</option>`)).join('');
      UI.modal({
        title: id ? 'Editar orçamento' : 'Novo orçamento mensal',
        body: `<form class="form" id="budForm">
          <div class="field"><label>Categoria</label><select name="categoryId">${opts}</select></div>
          <div class="field"><label>Limite por mês</label>${moneyInput('amount', b.amount)}</div>
          <small class="hint" id="budHint"></small>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
        onMount(el, m) {
          const form = el.querySelector('#budForm');
          const hint = () => {
            const cat = form.categoryId.value || null;
            const cur = D.month(D.today());
            let tot = 0;
            for (let i = 1; i <= 3; i++) { const ym = D.addMonth(cur, -i); tot += S.spentInCategory(cat, D.monthStart(ym), D.monthEnd(ym)); }
            el.querySelector('#budHint').textContent = `Média dos últimos 3 meses: ${M.fmt(tot / 3, { force: true })}`;
          };
          form.addEventListener('change', hint);
          hint();
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(form);
            const amount = M.parse(d.amount);
            if (!(amount > 0)) { UI.toast('Informe o limite.', { type: 'warning' }); return; }
            S.saveBudget({ id, categoryId: d.categoryId || null, amount });
            m.close();
          });
        },
      });
    },

    // ---------------- META ----------------
    goal({ id } = {}) {
      const g = id ? S.data.goals.find((x) => x.id === id) : { name: '', target: '', deadline: '', icon: 'piggy-bank', color: S.EXTRA_COLORS[S.data.goals.length % 8] };
      UI.modal({
        title: id ? 'Editar meta' : 'Nova meta',
        body: `<form class="form" id="goalForm">
          <div class="grid-2">
            <div class="field"><label>Nome da meta</label><input name="name" value="${esc(g.name)}" placeholder="Ex.: Reserva de emergência, Viagem"></div>
            <div class="field"><label>Valor objetivo</label>${moneyInput('target', g.target)}</div>
          </div>
          <div class="field"><label>Prazo (opcional)</label><input type="date" name="deadline" value="${g.deadline || ''}"></div>
          <div class="field"><label>Ícone</label>${UI.emojiPicker('icon', g.icon)}</div>
          <div class="field"><label>Cor</label>${UI.colorPicker('color', g.color)}</div>
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>Salvar</button>`,
        onMount(el, m) {
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(el.querySelector('#goalForm'));
            if (!d.name.trim() || !(M.parse(d.target) > 0)) { UI.toast('Preencha nome e valor.', { type: 'warning' }); return; }
            S.saveGoal({ id, name: d.name.trim(), target: M.parse(d.target), deadline: d.deadline || null, icon: d.icon || g.icon, color: d.color || g.color });
            m.close();
          });
        },
      });
    },
    goalDeposit(id, withdraw) {
      const g = S.data.goals.find((x) => x.id === id);
      UI.modal({
        title: (withdraw ? 'Retirar de ' : 'Guardar em ') + esc(g.name),
        body: `<form class="form" id="depForm">
          <div class="grid-2">
            <div class="field"><label>Valor</label>${moneyInput('amount', '')}</div>
            <div class="field"><label>Data</label><input type="date" name="date" value="${D.today()}"></div>
          </div>
          <div class="field"><label>Observação</label><input name="note"></div>
          ${withdraw ? '' : `<label class="check-row"><input type="checkbox" name="transfer"> <span>Registrar também como transferência entre contas</span></label>
          <div class="grid-2 hidden" id="depAcc">
            <div class="field"><label>Da conta</label><select name="from">${UI.accountOptions()}</select></div>
            <div class="field"><label>Para a conta (reserva)</label><select name="to">${UI.accountOptions(S.accounts()[1]?.id)}</select></div>
          </div>`}
        </form>`,
        footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" data-ok>${withdraw ? 'Retirar' : 'Guardar'}</button>`,
        onMount(el, m) {
          const form = el.querySelector('#depForm');
          form.addEventListener('change', () => el.querySelector('#depAcc')?.classList.toggle('hidden', !form.transfer?.checked));
          el.querySelector('[data-ok]').addEventListener('click', () => {
            const d = UI.formData(form);
            const v = M.parse(d.amount);
            if (!(v > 0)) return;
            S.goalDeposit(id, withdraw ? -v : v, d.date, d.note);
            if (d.transfer && d.from && d.to && d.from !== d.to) {
              S.addTransaction({ type: 'transfer', amount: v, date: d.date, description: 'Meta: ' + g.name, accountId: d.from, toAccountId: d.to, paid: true });
            }
            m.close();
          });
        },
      });
    },
  };

  window.F = F;
})();
