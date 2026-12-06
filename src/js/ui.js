// Componentes de interface: modal, toast, confirmação, selects
(function () {
  const { esc, M, D } = U;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  let modalStack = [];

  const UI = {
    $, $$,

    modal({ title, body, footer, wide, onMount, onClose, cls }) {
      const root = $('#modalRoot');
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop';
      wrap.innerHTML = `
        <div class="modal ${wide ? 'modal-wide' : ''} ${cls || ''}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>${title}</h2>
            <button class="icon-btn" data-close aria-label="Fechar">✕</button>
          </div>
          <div class="modal-body">${body}</div>
          ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
        </div>`;
      root.appendChild(wrap);
      const api = {
        el: wrap.querySelector('.modal'),
        close() {
          wrap.querySelectorAll('canvas').forEach((c) => window.Chart && Chart.getChart(c) && Chart.getChart(c).destroy());
          wrap.remove();
          modalStack = modalStack.filter((m) => m !== api);
          onClose && onClose();
        },
      };
      modalStack.push(api);
      wrap.addEventListener('mousedown', (e) => {
        if (e.target === wrap) wrap._down = true;
      });
      wrap.addEventListener('mouseup', (e) => {
        if (e.target === wrap && wrap._down) api.close();
        wrap._down = false;
      });
      wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => api.close()));
      // Enter dentro de um formulário nunca recarrega a página: aciona o botão principal
      wrap.addEventListener('submit', (e) => {
        e.preventDefault();
        const btn = wrap.querySelector('.modal-foot [data-ok], .modal-foot [data-save]');
        if (btn && !e.target.id.match(/^txForm$|^accForm$/)) btn.click();
      });
      onMount && onMount(api.el, api);
      setTimeout(() => {
        const f = api.el.querySelector('[autofocus], input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea');
        if (f) { f.focus(); if (f.select && f.type !== 'date') f.select(); }
      }, 30);
      return api;
    },
    closeTopModal() {
      const m = modalStack[modalStack.length - 1];
      if (m) { m.close(); return true; }
      return false;
    },
    hasModal() {
      return modalStack.length > 0;
    },

    toast(msg, { type = 'info', action, actionLabel, timeout = 3500 } = {}) {
      const box = $('#toasts');
      const t = document.createElement('div');
      t.className = 'toast toast-' + type;
      t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="btn btn-sm btn-ghost">${esc(actionLabel || 'Desfazer')}</button>` : ''}`;
      box.appendChild(t);
      if (action) t.querySelector('button').addEventListener('click', () => { action(); t.remove(); });
      setTimeout(() => t.classList.add('show'), 10);
      setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, timeout);
    },

    confirm({ title = 'Confirmar', message, okLabel = 'Confirmar', danger = false, options }) {
      return new Promise((resolve) => {
        let done = false;
        const m = UI.modal({
          title,
          body: `<p class="confirm-msg">${message}</p>${options ? `<div class="radio-list">${options.map((o, i) => `
            <label class="radio-row"><input type="radio" name="confirmOpt" value="${esc(o.value)}" ${i === 0 ? 'checked' : ''}> <span>${esc(o.label)}</span></label>`).join('')}</div>` : ''}`,
          footer: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okLabel)}</button>`,
          onMount(el) {
            el.querySelector('[data-ok]').addEventListener('click', () => {
              done = true;
              const opt = el.querySelector('input[name=confirmOpt]:checked');
              m.close();
              resolve(options ? (opt ? opt.value : null) : true);
            });
            setTimeout(() => el.querySelector('[data-ok]').focus(), 40);
          },
          onClose() { if (!done) resolve(false); },
        });
      });
    },

    // <option>s de categorias
    categoryOptions(type, selected, { allowEmpty = true, emptyLabel = 'Sem categoria' } = {}) {
      const cats = S.categories(type);
      return (allowEmpty ? `<option value="">${esc(emptyLabel)}</option>` : '') +
        cats.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc((c.icon || '') + ' ' + c.name)}</option>`).join('');
    },
    accountOptions(selected, { cards = false, emptyLabel, includeArchived = false } = {}) {
      let h = emptyLabel ? `<option value="">${esc(emptyLabel)}</option>` : '';
      const accs = S.accounts(includeArchived);
      if (accs.length) {
        h += `<optgroup label="Contas">` + accs.map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}</option>`).join('') + `</optgroup>`;
      }
      if (cards) {
        const cs = S.cards(includeArchived);
        if (cs.length) h += `<optgroup label="Cartões de crédito">` + cs.map((c) => `<option value="card:${c.id}" ${'card:' + c.id === selected ? 'selected' : ''}>💳 ${esc(c.name)}</option>`).join('') + `</optgroup>`;
      }
      return h;
    },
    colorPicker(name, selected) {
      return `<div class="color-picker">${S.EXTRA_COLORS.map((c) => `
        <label class="swatch" style="--c:${c}"><input type="radio" name="${name}" value="${c}" ${c === selected ? 'checked' : ''}><span></span></label>`).join('')}</div>`;
    },
    emojiPicker(name, selected) {
      const list = ['🍽️','🛒','🏠','🚗','💊','📚','🎮','🛍️','💡','📺','👕','🐾','✈️','🧾','🎁','💇','📦','💼','💻','📈','🏷️','↩️','🎉','💰','🏦','💳','🐷','⛽','🚌','🍺','☕','🏋️','🎬','🎵','👶','🔧','📱','🌐','🏥','🧸','🎓','🏖️','🚀','❤️','⭐','🔥','🏡','💍'];
      return `<div class="emoji-picker">${list.map((e) => `
        <label class="emoji"><input type="radio" name="${name}" value="${e}" ${e === selected ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>`;
    },
    formData(form) {
      const o = {};
      for (const el of form.elements) {
        if (!el.name) continue;
        if (el.type === 'checkbox') o[el.name] = el.checked;
        else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
        else o[el.name] = el.value;
      }
      return o;
    },
    money(v, cls) {
      return `<span class="money ${cls || ''}">${M.fmt(v)}</span>`;
    },
    signed(t) {
      if (t.type === 'income') return `<span class="money pos">${M.hidden ? M.fmt(0) : '+' + M.fmt(t.amount)}</span>`;
      if (t.type === 'expense') return `<span class="money neg">${M.hidden ? M.fmt(0) : '−' + M.fmt(t.amount)}</span>`;
      return `<span class="money neutral">${M.fmt(t.amount)}</span>`;
    },
    progress(ratio, { status } = {}) {
      const r = Math.max(0, Math.min(1, ratio || 0));
      const st = status || (ratio >= 1 ? 'critical' : ratio >= 0.8 ? 'warning' : 'good');
      return `<div class="progress"><div class="progress-bar st-${st}" style="width:${(r * 100).toFixed(1)}%"></div></div>`;
    },
    empty(icon, title, text, actionHtml) {
      return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p>${text || ''}</p>${actionHtml || ''}</div>`;
    },
    monthNav(ym, id = 'monthNav') {
      return `<div class="month-nav" id="${id}">
        <button class="icon-btn" data-mnav="-1" title="Mês anterior">‹</button>
        <span class="month-label">${esc(D.fmtMonthCap(ym))}</span>
        <button class="icon-btn" data-mnav="1" title="Próximo mês">›</button>
        ${ym !== D.month(D.today()) ? `<button class="btn btn-sm btn-ghost" data-mnav="0">Hoje</button>` : ''}
      </div>`;
    },
    bindMonthNav(root, get, set) {
      root.querySelectorAll('[data-mnav]').forEach((b) =>
        b.addEventListener('click', () => {
          const n = Number(b.dataset.mnav);
          set(n === 0 ? D.month(D.today()) : D.addMonth(get(), n));
        })
      );
    },
    statusPill(status) {
      const map = {
        aberta: ['Aberta', 'info'], fechada: ['Fechada', 'warning'], paga: ['Paga', 'good'], atrasada: ['Atrasada', 'critical'],
      };
      const [l, c] = map[status] || [status, 'info'];
      return `<span class="pill pill-${c}">${l}</span>`;
    },
    catBadge(id) {
      const c = S.cat(id);
      if (!c) return `<span class="cat-dot" style="--c:#898781">•</span>`;
      return `<span class="cat-dot" style="--c:${c.color}" title="${esc(c.name)}">${c.icon || '•'}</span>`;
    },
  };

  window.UI = UI;
})();
