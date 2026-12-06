// Utilitários: datas (sempre 'YYYY-MM-DD', sem fuso), moeda, HTML
(function () {
  const pad = (n) => String(n).padStart(2, '0');

  const D = {
    today() {
      const d = new Date();
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },
    parse(s) {
      const [y, m, d] = s.split('-').map(Number);
      return { y, m, d };
    },
    make(y, m, d) {
      // normaliza mês fora do intervalo
      while (m > 12) { m -= 12; y++; }
      while (m < 1) { m += 12; y--; }
      const last = D.daysInMonth(y, m);
      if (d > last) d = last;
      return `${y}-${pad(m)}-${pad(d)}`;
    },
    daysInMonth(y, m) {
      return new Date(Date.UTC(y, m, 0)).getUTCDate();
    },
    toUTC(s) {
      const { y, m, d } = D.parse(s);
      return Date.UTC(y, m - 1, d);
    },
    fromUTC(t) {
      const x = new Date(t);
      return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
    },
    addDays(s, n) {
      return D.fromUTC(D.toUTC(s) + n * 86400000);
    },
    addMonths(s, n, keepDay) {
      const { y, m, d } = D.parse(s);
      return D.make(y, m + n, keepDay || d);
    },
    diffDays(a, b) {
      return Math.round((D.toUTC(b) - D.toUTC(a)) / 86400000);
    },
    weekday(s) {
      return new Date(D.toUTC(s)).getUTCDay();
    },
    month(s) {
      return s.slice(0, 7);
    },
    monthStart(ym) {
      return ym + '-01';
    },
    monthEnd(ym) {
      const [y, m] = ym.split('-').map(Number);
      return `${ym}-${pad(D.daysInMonth(y, m))}`;
    },
    addMonth(ym, n) {
      let [y, m] = ym.split('-').map(Number);
      m += n;
      while (m > 12) { m -= 12; y++; }
      while (m < 1) { m += 12; y--; }
      return `${y}-${pad(m)}`;
    },
    weekStart(s, startDay) {
      const wd = D.weekday(s);
      const diff = (wd - startDay + 7) % 7;
      return D.addDays(s, -diff);
    },
    monthNames: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
    monthShort: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
    weekNames: ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'],
    weekShort: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
    fmt(s) {
      if (!s) return '';
      const { y, m, d } = D.parse(s);
      return `${pad(d)}/${pad(m)}/${y}`;
    },
    fmtShort(s) {
      const { m, d } = D.parse(s);
      return `${pad(d)}/${pad(m)}`;
    },
    fmtMonth(ym, short) {
      const [y, m] = ym.split('-').map(Number);
      return short ? `${D.monthShort[m - 1]}/${String(y).slice(2)}` : `${D.monthNames[m - 1]} de ${y}`;
    },
    fmtMonthCap(ym) {
      const s = D.fmtMonth(ym);
      return s.charAt(0).toUpperCase() + s.slice(1);
    },
    fmtLong(s) {
      const { y, m, d } = D.parse(s);
      return `${D.weekNames[D.weekday(s)]}, ${d} de ${D.monthNames[m - 1]} de ${y}`;
    },
    relative(s) {
      const n = D.diffDays(D.today(), s);
      if (n === 0) return 'hoje';
      if (n === 1) return 'amanhã';
      if (n === -1) return 'ontem';
      if (n > 1) return `em ${n} dias`;
      return `há ${-n} dias`;
    },
    range(a, b) {
      const out = [];
      for (let s = a; s <= b; s = D.addDays(s, 1)) out.push(s);
      return out;
    },
  };

  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const num = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

  const M = {
    hidden: false,
    fmt(v, opts = {}) {
      if (M.hidden && !opts.force) return 'R$ •••••';
      const r = brl.format(Math.round((v || 0) * 100) / 100);
      return opts.sign && v > 0 ? '+' + r : r;
    },
    plain(v) {
      return num.format(v || 0);
    },
    pct(v) {
      if (!isFinite(v)) return '—';
      return pct.format(v);
    },
    compact(v) {
      if (M.hidden) return '•••';
      const a = Math.abs(v);
      if (a >= 1e6) return 'R$ ' + (v / 1e6).toFixed(1).replace('.', ',') + ' mi';
      if (a >= 1e3) return 'R$ ' + (v / 1e3).toFixed(1).replace('.', ',') + ' mil';
      return 'R$ ' + Math.round(v);
    },
    // Aceita "1.234,56", "1234.56", "1234,5", "R$ 10"
    parse(str) {
      if (typeof str === 'number') return str;
      if (!str) return 0;
      let s = String(str).replace(/[^\d,.\-]/g, '');
      if (s.includes(',') && s.includes('.')) {
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(/,/g, '');
      } else if (s.includes(',')) {
        s = s.replace(',', '.');
      }
      const v = parseFloat(s);
      return isNaN(v) ? 0 : Math.round(v * 100) / 100;
    },
    round(v) {
      return Math.round(v * 100) / 100;
    },
  };

  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const sum = (arr, f = (x) => x) => M.round(arr.reduce((a, x) => a + (f(x) || 0), 0));

  const groupBy = (arr, f) => {
    const m = new Map();
    for (const x of arr) {
      const k = f(x);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    return m;
  };

  const csvCell = (v) => {
    const s = String(v == null ? '' : v);
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const toCSV = (rows) => rows.map((r) => r.map(csvCell).join(';')).join('\n');

  // CSV parser simples (aceita ; ou , e aspas)
  const parseCSV = (text) => {
    text = text.replace(/^﻿/, '');
    const first = text.split('\n')[0] || '';
    const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  };

  window.U = { D, M, esc, uid, sum, groupBy, toCSV, parseCSV };
})();
