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
            <button class="icon-btn modal-x" data-close aria-label="Fechar">${Icon('x', 17)}</button>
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
      UI.iconify(wrap);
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
        cats.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(S.catText(c))}</option>`).join('');
    },
    accountOptions(selected, { cards = false, emptyLabel, includeArchived = false } = {}) {
      let h = emptyLabel ? `<option value="">${esc(emptyLabel)}</option>` : '';
      const accs = S.accounts(includeArchived);
      if (accs.length) {
        h += `<optgroup label="Contas">` + accs.map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}</option>`).join('') + `</optgroup>`;
      }
      if (cards) {
        const cs = S.cards(includeArchived);
        if (cs.length) h += `<optgroup label="Cartões de crédito">` + cs.map((c) => `<option value="card:${c.id}" ${'card:' + c.id === selected ? 'selected' : ''}>Cartão ${esc(c.name)}</option>`).join('') + `</optgroup>`;
      }
      return h;
    },
    colorPicker(name, selected) {
      return `<div class="color-picker">${S.EXTRA_COLORS.map((c) => `
        <label class="swatch" style="--c:${c}"><input type="radio" name="${name}" value="${c}" ${c === selected ? 'checked' : ''}><span></span></label>`).join('')}</div>`;
    },
    // Escolha de ícone (Lucide). Ícones antigos em emoji continuam aparecendo até serem trocados.
    emojiPicker(name, selected) {
      const list = ['utensils-crossed', 'shopping-cart', 'building-2', 'truck', 'heart-pulse', 'graduation-cap', 'sparkles', 'shopping-bag',
        'zap', 'circle-play', 'tag', 'paw-print', 'compass', 'receipt-text', 'heart-handshake', 'scissors', 'package', 'briefcase-business',
        'pen-tool', 'trending-up', 'store', 'rotate-ccw', 'star', 'hand-coins', 'landmark', 'credit-card', 'piggy-bank', 'gauge', 'coffee',
        'dumbbell', 'video', 'music-2', 'heart', 'wrench', 'smartphone', 'globe', 'stethoscope', 'rocket', 'flame', 'crown', 'wallet',
        'calculator', 'receipt', 'percent', 'badge-dollar-sign', 'circle-dollar-sign', 'mountain', 'users-round', 'book-template', 'camera'];
      const cur = Icon.has(selected) ? selected : Icon.fromEmoji(selected) || list[0];
      return `<div class="emoji-picker">${list.map((e) => `
        <label class="emoji" title="${e}"><input type="radio" name="${name}" value="${e}" ${e === cur ? 'checked' : ''}><span>${Icon(e, 17)}</span></label>`).join('')}</div>`;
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
    // Troca símbolos/emojis no início de textos de botões e títulos por ícones Lucide,
    // e preenche <span data-ico="nome">. Mantém o resto do texto intacto.
    iconify(root) {
      if (!root) return;
      root.querySelectorAll('[data-ico]').forEach((el) => {
        el.outerHTML = Icon(el.dataset.ico, Number(el.dataset.size) || 16);
      });
      const SEL = 'button, .btn, .icon-btn, h2, h3, h4, .kpi-label, .pill, .badge, .alert, .k-pil, summary, .li-main b, .empty-icon, label > span, .ring-label span, .seg span, small, .inv-meta span, td';
      const re = /^(\s*)([^\s\w\d<>()'"R$.,:;\/-]{1,3}|[+−!])(\s+|$)/u;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          const p = n.parentElement;
          if (!p || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          if (p.closest('option, textarea, script, style, .no-iconify, .money') || p.classList.contains('desc')) return NodeFilter.FILTER_REJECT;
          if (!p.closest(SEL)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      const todo = [];
      while (walker.nextNode()) todo.push(walker.currentNode);
      for (const n of todo) {
        const m = n.nodeValue.match(re);
        if (!m) continue;
        const name = Icon.glyph(m[2]);
        if (!name) continue;
        // só o primeiro texto do elemento recebe ícone
        if (n.previousSibling && n.previousSibling.nodeType === 1 && n.previousSibling.tagName === 'svg') continue;
        const size = n.parentElement.closest('.empty-icon') ? 30 : n.parentElement.closest('h2, h3') ? 16 : 15;
        const tpl = document.createElement('template');
        tpl.innerHTML = Icon(name, size);
        const rest = n.nodeValue.slice(m[0].length);
        n.parentNode.insertBefore(tpl.content.firstChild, n);
        n.nodeValue = rest ? ' ' + rest : '';
      }
    },
    progress(ratio, { status } = {}) {
      const r = Math.max(0, Math.min(1, ratio || 0));
      const st = status || (ratio >= 1 ? 'critical' : ratio >= 0.8 ? 'warning' : 'good');
      return `<div class="progress"><div class="progress-bar st-${st}" style="width:${(r * 100).toFixed(1)}%"></div></div>`;
    },
    empty(icon, title, text, actionHtml) {
      return `<div class="empty k-vazio"><div class="empty-icon">${Icon.any(icon, 26)}</div><h3>${esc(title)}</h3><p>${text || ''}</p>${actionHtml || ''}</div>`;
    },
    monthNav(ym, id = 'monthNav') {
      return `<div class="month-nav" id="${id}">
        <button class="icon-btn" data-mnav="-1" title="Mês anterior">${Icon('chevron-left', 16)}</button>
        <span class="month-label">${esc(D.fmtMonthCap(ym))}</span>
        <button class="icon-btn" data-mnav="1" title="Próximo mês">${Icon('chevron-right', 16)}</button>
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
    // Cabeçalho de painel do estilo: ícone em quadrado arredondado + título + subtítulo + ações
    head(icon, title, sub, actions) {
      return `<header class="k-painel-cab panel-head">${icon ? `<span class="k-ico tom-neutro">${Icon(icon, 16)}</span>` : ''}<div class="k-painel-tit"><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="k-painel-acoes">${actions}</div>` : ''}</header>`;
    },
    statusPill(status) {
      const map = {
        aberta: ['Aberta', 'tom-info'], fechada: ['Fechada', 'tom-alerta'], paga: ['Paga', 'tom-ok'], atrasada: ['Atrasada', 'tom-erro'],
      };
      const [l, c] = map[status] || [status, 'tom-info'];
      return `<span class="k-pil ${c}"><i></i>${l}</span>`;
    },
    catBadge(id) {
      const c = S.cat(id);
      if (!c) return `<span class="cat-dot" style="--c:#898781">${Icon('circle', 14)}</span>`;
      return `<span class="cat-dot" style="--c:${c.color}" title="${esc(c.name)}">${Icon.any(c.icon || 'circle', 15)}</span>`;
    },
  };

  window.UI = UI;
})();
