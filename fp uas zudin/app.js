// app.js — Capstone Orchestrator
// Dataset: Adventure Works Sales
// Kolom: SalesOrderID, OrderDate, ShipDate, ShipMethod, CustomerID, CustomerName,
//        Segment, CountryRegion, City, Province, PostalCode, Territory,
//        ProductName, SubCategory, Category, Qty, UnitPrice, Sales, Discount,
//        ProductCost, TotalCost, Profit

// ── Warna semantis ────────────────────────────────────────────
const COLOR = {
  normal:  '#94a3b8',
  good:    '#16a34a',
  warn:    '#d97706',
  severe:  '#dc2626',
  warning: '#ea580c',
  accent:  '#2563eb',
  bikes:   '#6366f1',
  clothing:'#f59e0b',
  acc:     '#10b981'
};

function anomalyColor(severity) {
  return COLOR[severity] || COLOR.normal;
}

// ── State global ──────────────────────────────────────────────
let rawData          = [];
let filteredData     = [];
let summaryStats     = {};
let currentAnomalies = {};

// ── Entry point: load CSV ─────────────────────────────────────
d3.csv('sales.csv').then(async function (data) {

  // Parse & bersihkan
  rawData = data.map(d => ({
    orderId:    d['SalesOrderID'],
    orderDate:  new Date(d['OrderDate']),
    segment:    d['Segment'],
    country:    d['CountryRegion'],
    city:       d['City'],
    province:   d['Province'],
    territory:  d['Territory'],
    product:    d['ProductName'],
    subcat:     d['SubCategory'],
    category:   d['Category'],
    qty:        +d['Qty'] || 0,
    unitPrice:  parseFloat(d['UnitPrice']) || 0,
    sales:      parseFloat(d['Sales']) || 0,
    discount:   parseFloat(d['Discount']) || 0,
    cost:       parseFloat(d['TotalCost']) || 0,
    profit:     parseFloat(d['Profit']) || 0,
  })).filter(d => !isNaN(d.sales) && d.orderDate instanceof Date && !isNaN(d.orderDate));

  filteredData = [...rawData];

  // Isi filter dropdowns
  populateFilters();

  // Render pertama kali
  runDashboard();
});

// ── Populasi filter dropdown ──────────────────────────────────
function populateFilters() {
  const categories  = [...new Set(rawData.map(d => d.category))].sort();
  const subcats     = [...new Set(rawData.map(d => d.subcat))].sort();
  const territories = [...new Set(rawData.map(d => d.territory))].sort();
  const segments    = [...new Set(rawData.map(d => d.segment))].sort();

  const dates = rawData.map(d => d.orderDate).filter(Boolean);
  const minDate = d3.min(dates);
  const maxDate = d3.max(dates);

  document.getElementById('filter-date-start').value = minDate.toISOString().split('T')[0];
  document.getElementById('filter-date-end').value   = maxDate.toISOString().split('T')[0];

  fillSelect('filter-category',  ['Semua', ...categories]);
  fillSelect('filter-subcat',    ['Semua', ...subcats]);
  fillSelect('filter-territory', ['Semua', ...territories]);
  fillSelect('filter-segment',   ['Semua', ...segments]);
}

function fillSelect(id, options) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = options.map(o => `<option value="${o}">${o}</option>`).join('');
}

// ── Apply filter ──────────────────────────────────────────────
function applyFilters() {
  const cat   = document.getElementById('filter-category')?.value;
  const sub   = document.getElementById('filter-subcat')?.value;
  const terr  = document.getElementById('filter-territory')?.value;
  const seg   = document.getElementById('filter-segment')?.value;
  const start = new Date(document.getElementById('filter-date-start')?.value);
  const end   = new Date(document.getElementById('filter-date-end')?.value);

  filteredData = rawData.filter(d => {
    if (cat  && cat  !== 'Semua' && d.category  !== cat)  return false;
    if (sub  && sub  !== 'Semua' && d.subcat     !== sub)  return false;
    if (terr && terr !== 'Semua' && d.territory  !== terr) return false;
    if (seg  && seg  !== 'Semua' && d.segment    !== seg)  return false;
    if (!isNaN(start) && d.orderDate < start) return false;
    if (!isNaN(end)   && d.orderDate > end)   return false;
    return true;
  });

  runDashboard();
}

// ── runDashboard: orkestrasi utama ────────────────────────────
function runDashboard() {
  summaryStats     = computeSummary(filteredData);
  currentAnomalies = detectAllAnomalies(filteredData);

  // Fase 2: Render visual sinkron
  renderKPICards(summaryStats);
  renderCategoryChart(filteredData);
  renderSubcatChart(filteredData, buildAnomalyMap(currentAnomalies));
  renderTrendChart(filteredData);
  renderTerritoryChart(filteredData);
  renderScatterChart(filteredData);
  renderTop10Chart(filteredData);
  renderCategoryTable(summaryStats);
  renderAlertList(currentAnomalies);

  const mb = document.getElementById('model-badge');
  if (mb) mb.textContent = CONFIG.AI_PROVIDER === 'groq' ? CONFIG.GROQ_MODEL : CONFIG.OLLAMA_MODEL;
  const fm = document.getElementById('footer-model');
  if (fm) fm.textContent = CONFIG.AI_PROVIDER === 'groq' ? CONFIG.GROQ_MODEL : CONFIG.OLLAMA_MODEL;

  // Fase 3: AI narasi paralel (async)
  Promise.allSettled([
    generateTitle(summaryStats, currentAnomalies),
    generateStory(summaryStats, currentAnomalies),
    getInsight(summaryStats, 'Berikan 3 insight paling penting dan rekomendasi konkret. Bahasa Indonesia.')
  ]).then(([titleR, storyR, insightR]) => {
    if (titleR.status === 'fulfilled') {
      const el = document.getElementById('narrative-title');
      if (el) { el.textContent = titleR.value.trim(); el.classList.add('loaded'); }
    }
    if (storyR.status === 'fulfilled') {
      const scr = parseStoryResponse(storyR.value);
      fillZone('setup-text',      scr.setup);
      fillZone('conflict-text',   scr.conflict);
      fillZone('resolution-text', scr.resolution);
    }
    if (insightR.status === 'fulfilled') {
      const el = document.getElementById('insight-output');
      if (el) el.innerHTML = formatInsight(insightR.value);
    }
  });
}

// ── computeSummary ────────────────────────────────────────────
function computeSummary(data) {
  const totalSales  = d3.sum(data, d => d.sales);
  const totalProfit = d3.sum(data, d => d.profit);
  const totalQty    = d3.sum(data, d => d.qty);
  const totalOrders = new Set(data.map(d => d.orderId)).size;
  const margin      = totalSales > 0 ? (totalProfit / totalSales * 100).toFixed(1) : 0;

  const catMap = d3.rollups(data,
    v => ({
      sales:  d3.sum(v, d => d.sales),
      profit: d3.sum(v, d => d.profit)
    }),
    d => d.category
  ).map(([cat, v]) => ({
    category: cat,
    sales:    v.sales,
    profit:   v.profit,
    margin:   v.sales > 0 ? (v.profit / v.sales * 100).toFixed(1) : '0.0'
  })).sort((a, b) => b.margin - a.margin);

  const terrMap = d3.rollups(data,
    v => ({
      sales:  d3.sum(v, d => d.sales),
      profit: d3.sum(v, d => d.profit)
    }),
    d => d.territory
  ).map(([territory, v]) => ({
    territory,
    sales:  v.sales,
    profit: v.profit,
    margin: v.sales > 0 ? (v.profit / v.sales * 100).toFixed(1) : '0.0'
  })).sort((a, b) => b.sales - a.sales);

  return {
    totalSales:    totalSales.toFixed(2),
    totalProfit:   totalProfit.toFixed(2),
    overallMargin: margin,
    totalOrders,
    totalQty,
    categories:    catMap,
    territories:   terrMap,
    bestCategory:  catMap[0],
    worstCategory: catMap[catMap.length - 1]
  };
}

// ── renderKPICards ────────────────────────────────────────────
function renderKPICards(stats) {
  const container = document.getElementById('summary-cards');
  if (!container) return;
  const cards = [
    { label: 'Total Sales',    value: `$${(stats.totalSales / 1000000).toFixed(2)}M`,    cls: 'kpi-blue',   sub: 'Total pendapatan' },
    { label: 'Total Profit',   value: `$${(stats.totalProfit / 1000).toFixed(1)}K`,      cls: 'kpi-green',  sub: 'Total keuntungan' },
    { label: 'Profit Margin',  value: `${stats.overallMargin}%`,                          cls: +stats.overallMargin < 10 ? 'kpi-yellow' : 'kpi-green', sub: 'Rata-rata margin' },
    { label: 'Total Orders',   value: stats.totalOrders.toLocaleString(),                 cls: 'kpi-blue',   sub: 'Jumlah pesanan unik' },
    { label: 'Total Qty Sold', value: stats.totalQty.toLocaleString(),                   cls: 'kpi-yellow', sub: 'Unit terjual' },
  ];
  container.innerHTML = cards.map(c => `
    <div class="kpi-card ${c.cls}">
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-value">${c.value}</div>
      <div class="kpi-sub">${c.sub}</div>
    </div>`).join('');
}

// ── renderCategoryChart ───────────────────────────────────────
function renderCategoryChart(data) {
  const el = document.getElementById('chart-category');
  if (!el) return;
  d3.select('#chart-category').selectAll('*').remove();

  const margin = { top: 10, right: 60, bottom: 30, left: 110 };
  const w = el.clientWidth  - margin.left - margin.right || 320;
  const h = 160             - margin.top  - margin.bottom;

  const byCategory = d3.rollups(data,
    v => d3.sum(v, d => d.sales),
    d => d.category
  ).map(([cat, val]) => ({ category: cat, sales: val }))
   .sort((a, b) => b.sales - a.sales);

  const svg = d3.select('#chart-category').append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([0, d3.max(byCategory, d => d.sales)]).range([0, w]);
  const y = d3.scaleBand().domain(byCategory.map(d => d.category)).range([0, h]).padding(0.3);

  const catColors = { Bikes: COLOR.bikes, Clothing: COLOR.clothing, Accessories: COLOR.acc };

  svg.selectAll('.bar').data(byCategory).enter().append('rect')
    .attr('x', 0).attr('y', d => y(d.category))
    .attr('width', d => x(d.sales)).attr('height', y.bandwidth())
    .attr('fill', d => catColors[d.category] || COLOR.accent).attr('rx', 3);

  svg.selectAll('.val-label').data(byCategory).enter().append('text')
    .attr('x', d => x(d.sales) + 4).attr('y', d => y(d.category) + y.bandwidth() / 2)
    .attr('dominant-baseline', 'middle').attr('font-size', 10).attr('fill', '#374151')
    .text(d => `$${(d.sales / 1000).toFixed(0)}K`);

  svg.append('g').call(d3.axisLeft(y).tickSize(0)).select('.domain').remove();
  svg.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(4).tickFormat(d => `$${(d / 1000).toFixed(0)}K`));
}

// ── renderSubcatChart ─────────────────────────────────────────
function renderSubcatChart(data, anomalyMap = new Map()) {
  const el = document.getElementById('chart-subcat');
  if (!el) return;
  d3.select('#chart-subcat').selectAll('*').remove();

  const margin = { top: 10, right: 50, bottom: 30, left: 130 };
  const w = el.clientWidth  - margin.left - margin.right || 340;
  const h = 200             - margin.top  - margin.bottom;

  const bySubcat = d3.rollups(data,
    v => ({ profit: d3.sum(v, d => d.profit), sales: d3.sum(v, d => d.sales) }),
    d => d.subcat
  ).map(([name, v]) => ({
    name, margin: v.sales > 0 ? +(v.profit / v.sales * 100).toFixed(1) : 0
  })).sort((a, b) => a.margin - b.margin);

  const getColor = d => {
    if (!anomalyMap.has(d.name)) return d.margin < 0 ? COLOR.severe : COLOR.accent;
    const a = anomalyMap.get(d.name);
    return a.severity === 'severe' ? COLOR.severe : COLOR.warning;
  };

  const svg = d3.select('#chart-subcat').append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const minM = d3.min(bySubcat, d => d.margin);
  const maxM = d3.max(bySubcat, d => d.margin);
  const x = d3.scaleLinear().domain([Math.min(minM - 2, -2), maxM + 2]).range([0, w]);
  const y = d3.scaleBand().domain(bySubcat.map(d => d.name)).range([0, h]).padding(0.25);

  const zeroX = x(0);
  svg.append('line').attr('x1', zeroX).attr('x2', zeroX).attr('y1', 0).attr('y2', h)
    .attr('stroke', '#cbd5e1').attr('stroke-dasharray', '4,3').attr('stroke-width', 1);

  svg.selectAll('.bar').data(bySubcat).enter().append('rect')
    .attr('x', d => d.margin >= 0 ? zeroX : x(d.margin))
    .attr('y', d => y(d.name))
    .attr('width', d => Math.abs(x(d.margin) - zeroX))
    .attr('height', y.bandwidth())
    .attr('fill', d => getColor(d)).attr('rx', 2)
    .append('title').text(d => `${d.name}: ${d.margin}%${anomalyMap.has(d.name) ? ' ⚠ ANOMALI' : ''}`);

  svg.selectAll('.lbl').data(bySubcat).enter().append('text')
    .attr('x', d => d.margin >= 0 ? x(d.margin) + 3 : x(d.margin) - 3)
    .attr('y', d => y(d.name) + y.bandwidth() / 2)
    .attr('text-anchor', d => d.margin >= 0 ? 'start' : 'end')
    .attr('dominant-baseline', 'middle').attr('font-size', 9)
    .attr('fill', d => anomalyMap.has(d.name) ? COLOR.severe : '#6b7280')
    .attr('font-weight', d => anomalyMap.has(d.name) ? '700' : '400')
    .text(d => `${d.margin}%`);

  svg.append('g').call(d3.axisLeft(y).tickSize(0)).selectAll('text').attr('font-size', 10);
  svg.select('.domain').remove();
}

// ── renderTrendChart ──────────────────────────────────────────
function renderTrendChart(data) {
  const el = document.getElementById('chart-trend');
  if (!el) return;
  d3.select('#chart-trend').selectAll('*').remove();

  const margin = { top: 15, right: 20, bottom: 40, left: 55 };
  const w = el.clientWidth  - margin.left - margin.right || 500;
  const h = 200             - margin.top  - margin.bottom;

  const byMonth = d3.rollups(data,
    v => ({ sales: d3.sum(v, d => d.sales), profit: d3.sum(v, d => d.profit) }),
    d => {
      const dt = d.orderDate;
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    }
  ).map(([m, v]) => ({ month: m, ...v })).sort((a, b) => a.month.localeCompare(b.month));

  if (byMonth.length === 0) return;

  const svg = d3.select('#chart-trend').append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scalePoint().domain(byMonth.map(d => d.month)).range([0, w]).padding(0.1);
  const maxVal = d3.max(byMonth, d => Math.max(d.sales, d.profit));
  const y = d3.scaleLinear().domain([0, maxVal * 1.1]).range([h, 0]);

  // Area sales
  const areaSales = d3.area().x(d => x(d.month)).y0(h).y1(d => y(d.sales)).curve(d3.curveMonotoneX);
  svg.append('path').datum(byMonth).attr('fill', '#dbeafe').attr('d', areaSales);

  // Line sales
  const lineSales = d3.line().x(d => x(d.month)).y(d => y(d.sales)).curve(d3.curveMonotoneX);
  svg.append('path').datum(byMonth).attr('fill', 'none').attr('stroke', COLOR.accent).attr('stroke-width', 2).attr('d', lineSales);

  // Line profit
  const lineProfit = d3.line().x(d => x(d.month)).y(d => y(d.profit)).curve(d3.curveMonotoneX);
  svg.append('path').datum(byMonth).attr('fill', 'none').attr('stroke', COLOR.good).attr('stroke-width', 1.5).attr('stroke-dasharray', '4,2').attr('d', lineProfit);

  // Axes — hanya tampilkan beberapa tick agar tidak penuh
  const tickEvery = Math.ceil(byMonth.length / 6);
  const tickVals  = byMonth.filter((_, i) => i % tickEvery === 0).map(d => d.month);
  svg.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).tickValues(tickVals)).selectAll('text').attr('font-size', 9).attr('transform', 'rotate(-20)').attr('text-anchor', 'end');
  svg.append('g').call(d3.axisLeft(y).ticks(4).tickFormat(d => `$${(d / 1000).toFixed(0)}K`));

  // Legend
  const leg = svg.append('g').attr('transform', `translate(${w - 120}, 5)`);
  leg.append('line').attr('x1', 0).attr('x2', 16).attr('y1', 6).attr('y2', 6).attr('stroke', COLOR.accent).attr('stroke-width', 2);
  leg.append('text').attr('x', 20).attr('y', 10).attr('font-size', 9).attr('fill', '#374151').text('Sales');
  leg.append('line').attr('x1', 50).attr('x2', 66).attr('y1', 6).attr('y2', 6).attr('stroke', COLOR.good).attr('stroke-width', 1.5).attr('stroke-dasharray', '4,2');
  leg.append('text').attr('x', 70).attr('y', 10).attr('font-size', 9).attr('fill', '#374151').text('Profit');
}

// ── renderTerritoryChart ──────────────────────────────────────
function renderTerritoryChart(data) {
  const el = document.getElementById('chart-territory');
  if (!el) return;
  d3.select('#chart-territory').selectAll('*').remove();

  const margin = { top: 10, right: 60, bottom: 30, left: 90 };
  const w = el.clientWidth  - margin.left - margin.right || 320;
  const h = 220             - margin.top  - margin.bottom;

  const byTerritory = d3.rollups(data,
    v => ({
      profit: d3.sum(v, d => d.profit),
      sales:  d3.sum(v, d => d.sales)
    }),
    d => d.territory
  ).map(([territory, v]) => ({
    territory,
    profit: v.profit,
    margin: v.sales > 0 ? +(v.profit / v.sales * 100).toFixed(1) : 0
  })).sort((a, b) => b.profit - a.profit);

  const svg = d3.select('#chart-territory').append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([d3.min(byTerritory, d => d.profit), d3.max(byTerritory, d => d.profit)]).range([0, w]);
  const y = d3.scaleBand().domain(byTerritory.map(d => d.territory)).range([0, h]).padding(0.25);

  const zeroX = x(0);
  svg.append('line').attr('x1', zeroX).attr('x2', zeroX).attr('y1', 0).attr('y2', h)
    .attr('stroke', '#cbd5e1').attr('stroke-dasharray', '3,3').attr('stroke-width', 1);

  svg.selectAll('.bar').data(byTerritory).enter().append('rect')
    .attr('x', d => d.profit >= 0 ? zeroX : x(d.profit))
    .attr('y', d => y(d.territory))
    .attr('width', d => Math.abs(x(d.profit) - zeroX))
    .attr('height', y.bandwidth())
    .attr('fill', d => d.profit >= 0 ? COLOR.good : COLOR.severe)
    .attr('rx', 2);

  svg.selectAll('.lbl').data(byTerritory).enter().append('text')
    .attr('x', d => d.profit >= 0 ? x(d.profit) + 3 : x(d.profit) - 3)
    .attr('y', d => y(d.territory) + y.bandwidth() / 2)
    .attr('text-anchor', d => d.profit >= 0 ? 'start' : 'end')
    .attr('dominant-baseline', 'middle').attr('font-size', 9).attr('fill', '#374151')
    .text(d => `$${(d.profit / 1000).toFixed(0)}K`);

  svg.append('g').call(d3.axisLeft(y).tickSize(0)).selectAll('text').attr('font-size', 9);
  svg.select('.domain').remove();
  svg.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(4).tickFormat(d => `$${(d / 1000).toFixed(0)}K`));
}

// ── renderScatterChart ────────────────────────────────────────
function renderScatterChart(data) {
  const el = document.getElementById('chart-scatter');
  if (!el) return;
  d3.select('#chart-scatter').selectAll('*').remove();

  const margin = { top: 15, right: 20, bottom: 35, left: 55 };
  const w = el.clientWidth  - margin.left - margin.right || 320;
  const h = 200             - margin.top  - margin.bottom;

  // Agregasi per produk
  const byProd = d3.rollups(data,
    v => ({ sales: d3.sum(v, d => d.sales), profit: d3.sum(v, d => d.profit), cat: v[0].category }),
    d => d.product
  ).map(([name, v]) => ({ name, ...v }));

  const catColors = { Bikes: COLOR.bikes, Clothing: COLOR.clothing, Accessories: COLOR.acc };

  const svg = d3.select('#chart-scatter').append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([0, d3.max(byProd, d => d.sales) * 1.05]).range([0, w]);
  const y = d3.scaleLinear().domain([d3.min(byProd, d => d.profit), d3.max(byProd, d => d.profit) * 1.05]).range([h, 0]);

  // Garis referensi profit = 0
  svg.append('line').attr('x1', 0).attr('x2', w).attr('y1', y(0)).attr('y2', y(0))
    .attr('stroke', '#f87171').attr('stroke-dasharray', '4,3').attr('stroke-width', 1);

  svg.selectAll('circle').data(byProd).enter().append('circle')
    .attr('cx', d => x(d.sales)).attr('cy', d => y(d.profit))
    .attr('r', 4).attr('fill', d => catColors[d.cat] || COLOR.accent)
    .attr('opacity', 0.7).attr('stroke', '#fff').attr('stroke-width', 0.5)
    .append('title').text(d => `${d.name}\nSales: $${d.sales.toFixed(0)}\nProfit: $${d.profit.toFixed(0)}`);

  svg.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(4).tickFormat(d => `$${(d / 1000).toFixed(0)}K`));
  svg.append('g').call(d3.axisLeft(y).ticks(4).tickFormat(d => `$${(d / 1000).toFixed(0)}K`));

  // Axis labels
  svg.append('text').attr('x', w / 2).attr('y', h + 32).attr('text-anchor', 'middle').attr('font-size', 10).attr('fill', '#6b7280').text('Sales →');
  svg.append('text').attr('transform', 'rotate(-90)').attr('x', -h / 2).attr('y', -42).attr('text-anchor', 'middle').attr('font-size', 10).attr('fill', '#6b7280').text('Profit →');
}

// ── renderTop10Chart ──────────────────────────────────────────
function renderTop10Chart(data) {
  const el = document.getElementById('chart-top10');
  if (!el) return;
  d3.select('#chart-top10').selectAll('*').remove();

  const margin = { top: 10, right: 60, bottom: 30, left: 130 };
  const w = el.clientWidth  - margin.left - margin.right || 320;
  const h = 220             - margin.top  - margin.bottom;

  const byProd = d3.rollups(data,
    v => d3.sum(v, d => d.profit),
    d => d.subcat
  ).map(([name, profit]) => ({ name, profit }))
   .sort((a, b) => b.profit - a.profit).slice(0, 10);

  const svg = d3.select('#chart-top10').append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([0, d3.max(byProd, d => d.profit)]).range([0, w]);
  const y = d3.scaleBand().domain(byProd.map(d => d.name)).range([0, h]).padding(0.25);

  svg.selectAll('.bar').data(byProd).enter().append('rect')
    .attr('x', 0).attr('y', d => y(d.name))
    .attr('width', d => x(d.profit)).attr('height', y.bandwidth())
    .attr('fill', (d, i) => d3.interpolateBlues(0.4 + i * 0.06)).attr('rx', 2);

  svg.selectAll('.lbl').data(byProd).enter().append('text')
    .attr('x', d => x(d.profit) + 3).attr('y', d => y(d.name) + y.bandwidth() / 2)
    .attr('dominant-baseline', 'middle').attr('font-size', 9).attr('fill', '#374151')
    .text(d => `$${(d.profit / 1000).toFixed(1)}K`);

  svg.append('g').call(d3.axisLeft(y).tickSize(0)).selectAll('text').attr('font-size', 9);
  svg.select('.domain').remove();
  svg.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).ticks(4).tickFormat(d => `$${(d / 1000).toFixed(0)}K`));
}

// ── renderCategoryTable ───────────────────────────────────────
function renderCategoryTable(stats) {
  const el = document.getElementById('category-table');
  if (!el) return;
  el.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Kategori</th><th>Sales</th><th>Profit</th><th>Margin</th></tr></thead>
      <tbody>
        ${stats.categories.map(c => `
          <tr>
            <td>${c.category}</td>
            <td>$${(c.sales / 1000).toFixed(1)}K</td>
            <td>$${(c.profit / 1000).toFixed(1)}K</td>
            <td><span class="margin-badge ${+c.margin < 10 ? 'bad' : 'good'}">${c.margin}%</span></td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

// ── renderAlertList ───────────────────────────────────────────
function renderAlertList(anomalies) {
  const sevCount = countSeverity(anomalies);
  const badgeSev  = document.getElementById('badge-severe');
  const badgeWarn = document.getElementById('badge-warning');
  if (badgeSev)  badgeSev.textContent  = sevCount.severe  + ' Kritis';
  if (badgeWarn) badgeWarn.textContent = sevCount.warning + ' Peringatan';

  const container = document.getElementById('alert-tab-raw');
  if (!container) return;

  const items = [];
  anomalies.profitOutliers.forEach(a => items.push({
    severity: a.severity,
    label:    `Profit Margin Anomali: ${a.name}`,
    detail:   `margin ${a.margin}%  |  Z-score ${a.zScore}  |  ${a.direction === 'low' ? 'jauh di bawah' : 'jauh di atas'} rata-rata`
  }));
  anomalies.momSpikes.forEach(a => items.push({
    severity: a.severity,
    label:    `Revenue ${a.direction === 'drop' ? 'Turun' : 'Naik'} Drastis: ${a.month}`,
    detail:   `${a.changePct}% MoM  |  $${Number(a.current).toLocaleString()} vs $${Number(a.previous).toLocaleString()}`
  }));
  (anomalies.iqrOutliers?.bySubcat || []).forEach(a => items.push({
    severity: a.severity,
    label:    `Distribusi Tidak Normal: ${a.subcat}`,
    detail:   `${a.count} transaksi outlier  |  rata-rata $${Number(a.avgSales).toLocaleString()}`
  }));

  container.innerHTML = items.length === 0
    ? '<p class="placeholder-text">Tidak ada anomali signifikan.</p>'
    : items.map(i => `
        <div class="alert-item">
          <div class="ai-dot ${i.severity}"></div>
          <div>
            <div class="ai-label">${i.label}</div>
            <div class="ai-detail">${i.detail}</div>
          </div>
        </div>`).join('');
}

// ── buildAnomalyMap ───────────────────────────────────────────
function buildAnomalyMap(anomalies) {
  const map = new Map();
  anomalies.profitOutliers.forEach(a => {
    map.set(a.name, { severity: a.severity, zScore: a.zScore, direction: a.direction });
  });
  return map;
}

// ── requestAlertNarration ─────────────────────────────────────
async function requestAlertNarration() {
  const btn    = document.getElementById('btn-narrate');
  const output = document.getElementById('ai-narration-output');
  if (!btn || !output) return;
  btn.disabled = true; btn.textContent = 'Memproses...';
  switchAlertTab('ai', document.querySelector('.alert-tab:last-child'));
  output.innerHTML = '<p class="loading-text"><span class="spinner-inline"></span> Mengirim ke AI...</p>';
  try {
    const n = await narrateAllAlerts(currentAnomalies);
    output.innerHTML = n.split('\n').filter(l => l.trim())
      .map(l => `<div class="narration-line">${l.replace(/\*\*/g, '')}</div>`).join('');
  } catch (e) { output.innerHTML = `<p style="color:#dc2626">${e.message}</p>`; }
  finally     { btn.disabled = false; btn.textContent = '🤖 Narasi AI'; }
}

function switchAlertTab(tab, btnEl) {
  document.querySelectorAll('.alert-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.alert-tab-content').forEach(c => c.style.display = 'none');
  if (btnEl) btnEl.classList.add('active');
  const t = document.getElementById('alert-tab-' + tab);
  if (t) t.style.display = 'block';
}

// ── requestInsight + quickAsk ─────────────────────────────────
async function requestInsight() {
  const btn    = document.getElementById('btn-insight');
  const output = document.getElementById('insight-output');
  const q      = document.getElementById('custom-question');
  if (!btn || !output) return;
  btn.disabled = true; btn.textContent = 'Memproses...';
  output.innerHTML = '<div class="insight-loading"><div class="spinner"></div><span>Mengirim ke AI...</span></div>';
  try {
    output.innerHTML = formatInsight(await getInsight(summaryStats, q?.value.trim() || ''));
  } catch (e) { output.innerHTML = `<div class="insight-error">${e.message}</div>`; }
  finally     { btn.disabled = false; btn.textContent = 'Minta Insight →'; }
}
function quickAsk(q) {
  const el = document.getElementById('custom-question');
  if (el) el.value = q;
  requestInsight();
}

// ── fillZone ──────────────────────────────────────────────────
function fillZone(id, text) {
  const el = document.getElementById(id);
  if (!el || !text) return;
  el.textContent = text;
  el.classList.add('ai-loaded');
}

// ── formatInsight ─────────────────────────────────────────────
function formatInsight(text) {
  let html = '';
  text.replace(/\*\*\*(.+?)\*\*\*/g, '$1')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/^#{1,3}\s*/gm, '')
      .split('\n')
      .forEach(l => {
        l = l.trim();
        if (!l) { html += '<div class="insight-gap"></div>'; return; }
        if (/^\d+\.\s/.test(l)) { html += `<div class="insight-item">${l}</div>`; return; }
        if (/^[*\-•]\s/.test(l)) { html += `<div class="insight-bullet">• ${l.replace(/^[*\-•]\s+/, '')}</div>`; return; }
        html += `<div class="insight-line">${l}</div>`;
      });
  return html;
}

// ── Tab switching ─────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('tab-ai').classList.toggle('active', tab === 'ai');
  document.getElementById('tab-tableau').classList.toggle('active', tab === 'tableau');
  document.getElementById('panel-ai').style.display      = tab === 'ai'      ? 'block' : 'none';
  document.getElementById('panel-tableau').style.display = tab === 'tableau' ? 'block' : 'none';
  if (tab === 'tableau') {
    const ifr = document.getElementById('tableau-iframe');
    if (ifr && (!ifr.src || ifr.src === window.location.href)) {
      ifr.src = ifr.getAttribute('data-src');
    }
  }
}
