// aiInsight.js
// Semua komunikasi dengan LLM (Groq atau Ollama)
// Depends on: config.js

// ── Panggil LLM utama ─────────────────────────────────────────
async function callLLM(prompt) {
  if (CONFIG.AI_PROVIDER === 'ollama') return await callOllama(prompt);
  return await callGroq(prompt);
}

// ── Implementasi Groq ─────────────────────────────────────────
async function callGroq(prompt) {
  const res = await fetch(CONFIG.GROQ_URL, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${CONFIG.GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: CONFIG.GROQ_MODEL,
      messages: [
        {
          role:    'system',
          content: 'Kamu adalah analis bisnis senior yang memberi insight singkat, akurat, dan actionable. Selalu gunakan Bahasa Indonesia. Langsung ke poin, hindari basa-basi.'
        },
        { role: 'user', content: prompt }
      ],
      max_tokens:  800,
      temperature: 0.3
    })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Groq error ${res.status}: ${err.error?.message || res.statusText}`);
  }
  const data = await res.json();
  return data.choices[0].message.content;
}

// ── Implementasi Ollama ───────────────────────────────────────
async function callOllama(prompt) {
  const res = await fetch(CONFIG.OLLAMA_URL, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      model:   CONFIG.OLLAMA_MODEL,
      prompt,
      stream:  false,
      options: { temperature: 0.3, num_predict: 800 }
    })
  });
  if (!res.ok) throw new Error(`Ollama error: ${res.status} ${res.statusText}`);
  const data = await res.json();
  return data.response;
}

// ── Build prompt dari ringkasan data ─────────────────────────
function buildInsightPrompt(stats, focusQuestion = '') {
  const catLines = stats.categories
    .map(c => `  - ${c.category}: Sales $${(c.sales / 1000).toFixed(1)}K, Profit $${(c.profit / 1000).toFixed(1)}K, Margin ${c.margin}%`)
    .join('\n');

  const terrLines = stats.territories
    .slice(0, 6)
    .map(t => `  - ${t.territory}: Sales $${(t.sales / 1000).toFixed(1)}K, Profit $${(t.profit / 1000).toFixed(1)}K`)
    .join('\n');

  const context = `
Data penjualan Adventure Works Sales:

RINGKASAN KESELURUHAN:
  - Total Sales  : $${Number(stats.totalSales).toLocaleString()}
  - Total Profit : $${Number(stats.totalProfit).toLocaleString()}
  - Profit Margin: ${stats.overallMargin}%
  - Total Orders : ${stats.totalOrders}
  - Total Qty    : ${Number(stats.totalQty).toLocaleString()} unit

PERFORMA PER KATEGORI:
${catLines}

PERFORMA PER TERRITORY (TOP 6):
${terrLines}

Kategori terbaik (margin): ${stats.bestCategory?.category} (${stats.bestCategory?.margin}%)
Kategori terburuk (margin): ${stats.worstCategory?.category} (${stats.worstCategory?.margin}%)
`;

  const question = focusQuestion ||
    'Berikan 3 insight paling penting dari data ini beserta rekomendasi konkret. Gunakan Bahasa Indonesia.';

  return context + '\n---\nPertanyaan: ' + question;
}

// ── Get insight umum ──────────────────────────────────────────
async function getInsight(stats, focusQuestion = '') {
  return await callLLM(buildInsightPrompt(stats, focusQuestion));
}

// ── Narasi semua alert (batch) ────────────────────────────────
async function narrateAllAlerts(anomalies) {
  const items = [
    ...anomalies.profitOutliers,
    ...anomalies.momSpikes.slice(0, 3)
  ];
  if (items.length === 0) return 'Tidak ada anomali signifikan terdeteksi.';

  const lines = items.map((a, i) => {
    if (a.type === 'profit_outlier')
      return `${i + 1}. [${a.severity.toUpperCase()}] Sub-kategori ${a.name}: margin ${a.margin}% (Z=${a.zScore})`;
    if (a.type === 'mom_spike')
      return `${i + 1}. [${a.severity.toUpperCase()}] Revenue ${a.month}: ${a.changePct}% MoM (${a.direction})`;
    return `${i + 1}. [INFO] IQR outlier di ${a.subcat} (${a.count} transaksi)`;
  }).join('\n');

  const prompt = `Kamu adalah analis bisnis. Beri alert singkat dan actionable untuk setiap anomali berikut dari data penjualan Adventure Works:

${lines}

Untuk setiap anomali, tulis satu kalimat dalam format:
"• [nama/bulan]: [fakta kunci] — [rekomendasi tindakan]"

Urutkan dari paling kritis. Langsung ke list, tanpa preamble.`;

  return await callLLM(prompt);
}

// ── Generate judul naratif dashboard ─────────────────────────
async function generateTitle(summary, anomalies) {
  const severeCount = anomalies.profitOutliers.filter(a => a.severity === 'severe').length
    + anomalies.momSpikes.filter(a => a.severity === 'severe').length;
  const worstAnomaly = anomalies.profitOutliers[0] || anomalies.momSpikes[0] || null;

  const prompt = `Data penjualan Adventure Works:
- Total Sales: $${summary.totalSales}, Profit Margin: ${summary.overallMargin}%
- Anomali kritis terdeteksi: ${severeCount}
${worstAnomaly ? '- Anomali terparah: ' + (worstAnomaly.name || worstAnomaly.month) + ' (' + (worstAnomaly.margin || worstAnomaly.changePct + '% MoM') + ')' : ''}

Tulis SATU judul dashboard dalam Bahasa Indonesia.
Judul harus naratif (mengandung insight, bukan deskriptif).
Maksimal 12 kata. Format: fakta kunci + implikasi atau rekomendasi.
Contoh baik: "Bikes Mendominasi Revenue — Margin Clothing Perlu Perhatian Segera"
Contoh buruk: "Dashboard Penjualan Adventure Works 2024"
Hanya tulis judulnya saja, tanpa tanda kutip dan tanpa penjelasan lain.`;

  return await callLLM(prompt);
}
