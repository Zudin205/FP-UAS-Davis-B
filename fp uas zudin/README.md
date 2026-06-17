# AI Dashboard — Adventure Works Sales

Dashboard AI interaktif berbasis D3.js + LLM (Groq) untuk analisis data penjualan Adventure Works. Menerapkan prinsip Data Storytelling dengan framework SCR (Setup–Conflict–Resolution).

## Struktur File

```
ai-dashboard/
├── index.html          ← Halaman utama (tab AI Dashboard + Tableau)
├── style.css           ← Semua styling dashboard
├── config.js           ← Konfigurasi API key & provider AI ⚠️ JANGAN DI-COMMIT
├── app.js              ← Orkestrator utama: load data, render chart, filter
├── aiInsight.js        ← Komunikasi LLM: getInsight, narrateAllAlerts, generateTitle
├── anomalyDetector.js  ← Deteksi anomali: Z-Score, MoM, IQR
├── storyEngine.js      ← Narasi SCR: generateStory, parseStoryResponse
├── sales.csv           ← Dataset Adventure Works Sales
└── README.md           ← Dokumentasi ini
```

## Cara Menjalankan

### 1. Setup API Key Groq

1. Daftar gratis di [console.groq.com](https://console.groq.com)
2. Generate API Key baru
3. Buka file `config.js`, ganti:
   ```js
   GROQ_API_KEY: 'ISI_API_KEY_GROQ_KAMU_DISINI',
   ```

### 2. Jalankan dengan Live Server (VS Code)

1. Install extension **Live Server** di VS Code
2. Klik kanan `index.html` → **Open with Live Server**
3. Browser akan membuka `http://127.0.0.1:5500`

> ⚠️ **Wajib pakai Live Server** — jangan buka `index.html` langsung dari file explorer (double-click), karena browser akan blokir loading file CSV (CORS policy untuk `file://` protocol).

### 3. Alternatif: Python HTTP Server

```bash
# Masuk ke folder project
cd ai-dashboard

# Python 3
python -m http.server 5500

# Buka di browser
# http://localhost:5500
```

## Konfigurasi

File `config.js`:

```js
const CONFIG = {
  AI_PROVIDER: 'groq',           // 'groq' atau 'ollama'
  GROQ_API_KEY: 'gsk_...',       // API key dari console.groq.com
  GROQ_MODEL:   'llama-3.1-8b-instant',
  
  // Jika pakai Ollama lokal:
  OLLAMA_URL:   'http://localhost:11434/api/generate',
  OLLAMA_MODEL: 'llama3.2:1b',
};
```

## Fitur Dashboard

### KPI Cards
- Total Sales, Total Profit, Profit Margin, Total Orders, Total Qty Sold

### Visualisasi
- **Profit Margin per Sub-Kategori** — bar chart horizontal, highlight anomali merah
- **Sales per Kategori** — bar chart dengan warna per kategori
- **Tren Sales & Profit Bulanan** — area + line chart
- **Profitabilitas per Territory** — bar chart horizontal (positif/negatif)
- **Hubungan Sales vs Profit** — scatter plot per produk
- **Top Sub-Kategori by Profit** — bar chart

### AI Features
- **Judul naratif otomatis** — dihasilkan LLM berdasarkan kondisi data
- **SCR Storytelling** — Setup, Conflict, Resolution diisi AI
- **Deteksi anomali** — Z-Score, MoM change, IQR
- **Narasi alert** — AI jelaskan setiap anomali
- **Custom question** — tanya apa saja tentang data

### Filter Interaktif
- Order Date (dari–sampai), Category, Sub-Category, Territory, Segment

## Dataset

File: `sales.csv`  
Kolom utama: `SalesOrderID`, `OrderDate`, `Category`, `SubCategory`, `Territory`, `Segment`, `Sales`, `Profit`, `Qty`  
Periode: 2001–2004  
Jumlah baris: ~18.000

## Tab Tableau

Untuk menambahkan dashboard Tableau Public:
1. Publish dashboard kamu ke Tableau Public
2. Buka `index.html`, cari komentar `<!-- Uncomment & ganti URL...`
3. Uncomment blok `<iframe>` dan ganti URL dengan link Tableau Public kamu

## Screenshot

> Tambahkan screenshot dashboard di sini setelah selesai

## Refleksi

Dashboard ini menggabungkan:
- **D3.js** untuk visualisasi data yang fleksibel
- **Groq API** untuk narasi insight berbasis LLM
- **Anomaly Detection** (Z-Score, MoM, IQR) untuk deteksi otomatis
- **SCR Framework** untuk storytelling yang terstruktur

Yang bisa ditingkatkan: streaming response untuk efek "AI mengetik", drill-down per anomali individual, dan export PDF otomatis.
