// Wrapper do Chart.js com o tema do app
(function () {
  const { M, D } = U;
  const instances = new Set();

  function css(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function theme() {
    if (window.Chart) {
      Chart.defaults.font.family = css('--fonte-texto') || 'system-ui';
      Chart.defaults.font.size = 11.5;
    }
    return {
      text: css('--text-secondary'),
      muted: css('--text-muted'),
      grid: css('--grid'),
      axis: css('--axis'),
      surface: css('--surface-1'),
      income: css('--c-income'),
      expense: css('--c-expense'),
      net: css('--c-net'),
      tooltipBg: css('--tooltip-bg'),
      tooltipText: css('--text-primary'),
    };
  }

  function baseOptions(th, { money = true, stacked = false, legend = true, yZero = true } = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: legend,
          position: 'top',
          align: 'end',
          labels: { color: th.text, boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2, padding: 14, font: { size: 12 } },
        },
        tooltip: {
          backgroundColor: th.tooltipBg,
          titleColor: th.tooltipText,
          bodyColor: th.tooltipText,
          borderColor: th.grid,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 12,
          boxPadding: 4,
          usePointStyle: true,
          callbacks: money ? { label: (c) => ` ${c.dataset.label ? c.dataset.label + ': ' : ''}${M.fmt(c.parsed.y ?? c.parsed)}` } : {},
        },
      },
      scales: {
        x: {
          stacked,
          grid: { display: false },
          border: { color: th.axis },
          ticks: { color: th.muted, font: { size: 11 }, maxRotation: 0, autoSkipPadding: 8 },
        },
        y: {
          stacked,
          beginAtZero: yZero,
          grid: { color: th.grid, drawTicks: false },
          border: { display: false },
          ticks: { color: th.muted, font: { size: 11 }, padding: 8, maxTicksLimit: 6, callback: (v) => (money ? M.compact(v) : v) },
        },
      },
    };
  }

  function make(canvas, config) {
    if (!canvas || !window.Chart) return null;
    const ch = new Chart(canvas, config);
    // gráficos dentro de janelas (modais) são destruídos quando a janela fecha
    if (!canvas.closest('.modal')) instances.add(ch);
    return ch;
  }

  const Charts = {
    theme,
    destroyAll() {
      instances.forEach((c) => c.destroy());
      instances.clear();
    },

    // Barras agrupadas (receita x despesa)
    bars(canvas, { labels, series, stacked = false, legend, onClick }) {
      const th = theme();
      const opts = baseOptions(th, { stacked, legend: legend ?? series.length > 1 });
      if (onClick) opts.onClick = (e, els) => els.length && onClick(els[0].index);
      return make(canvas, {
        type: 'bar',
        data: {
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.data,
            backgroundColor: s.color,
            hoverBackgroundColor: s.color,
            borderRadius: 6,
            borderSkipped: 'start',
            maxBarThickness: 16,
            categoryPercentage: 0.7,
            barPercentage: 0.85,
            borderColor: th.surface,
            borderWidth: stacked ? { top: 2 } : 0,
          })),
        },
        options: opts,
      });
    },

    // Linhas; ponto "futureFrom" (índice) desenha o trecho seguinte tracejado
    lines(canvas, { labels, series, legend, fill = false, futureFrom = null, yZero = false }) {
      const th = theme();
      const opts = baseOptions(th, { legend: legend ?? series.length > 1, yZero });
      return make(canvas, {
        type: 'line',
        data: {
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.data,
            borderColor: s.color,
            backgroundColor: fill ? s.color + '22' : s.color,
            fill: fill ? 'origin' : false,
            borderWidth: 2,
            tension: 0.25,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBorderWidth: 2,
            pointHoverBorderColor: th.surface,
            segment: futureFrom != null ? { borderDash: (ctx) => (ctx.p0DataIndex >= futureFrom ? [5, 4] : undefined) } : undefined,
          })),
        },
        options: opts,
      });
    },

    // Rosca (composição por categoria)
    donut(canvas, { labels, data, colors, onClick }) {
      const th = theme();
      const total = data.reduce((a, b) => a + b, 0);
      return make(canvas, {
        type: 'doughnut',
        data: { labels, datasets: [{ data, backgroundColor: colors, hoverBackgroundColor: colors, borderColor: th.surface, borderWidth: 2, hoverOffset: 6 }] },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          animation: { duration: 250 },
          onClick: onClick ? (e, els) => els.length && onClick(els[0].index) : undefined,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: th.tooltipBg, titleColor: th.tooltipText, bodyColor: th.tooltipText,
              borderColor: th.grid, borderWidth: 1, padding: 10, cornerRadius: 8, usePointStyle: true,
              callbacks: { label: (c) => ` ${c.label}: ${M.fmt(c.parsed)} (${M.pct(total ? c.parsed / total : 0)})` },
            },
          },
        },
      });
    },
  };

  // Agrupa categorias além das 7 maiores em "Outros"
  Charts.foldCategories = function (list, max = 7) {
    const top = list.slice(0, max);
    const rest = list.slice(max);
    const out = top.map((x) => ({ label: x.cat ? x.cat.name : 'Sem categoria', icon: x.cat ? x.cat.icon : '•', value: x.total, color: x.cat ? x.cat.color : '#898781', id: x.id }));
    if (rest.length) out.push({ label: `Outros (${rest.length})`, icon: '…', value: M.round(rest.reduce((a, b) => a + b.total, 0)), color: '#898781', id: '__outros' });
    return out;
  };

  window.Charts = Charts;
})();
