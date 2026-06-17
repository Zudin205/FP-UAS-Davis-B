const CONFIG = {
  // Pilihan: 'groq' atau 'ollama'
  AI_PROVIDER: 'groq',

  // ── Groq Settings ─────────────────────────────────────────
  GROQ_API_KEY: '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',
  GROQ_URL:     'https://api.groq.com/openai/v1/chat/completions',
  GROQ_MODEL:   'llama-3.1-8b-instant',

  // ── Ollama Settings (jika pakai lokal) ────────────────────
  OLLAMA_URL:   'http://localhost:11434/api/generate',
  OLLAMA_MODEL: 'llama3.2:1b',
};
