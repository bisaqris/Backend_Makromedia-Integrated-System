export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '4000', 10),
  jwt: {
    // Secret divalidasi & dijamin ada oleh validateEnv (tanpa default tidak aman).
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
    // Masa berlaku refresh token (hari). Access token sebaiknya dipersingkat
    // (mis. JWT_EXPIRES_IN=15m) saat memakai refresh token.
    refreshTtlDays: parseInt(process.env.REFRESH_TOKEN_TTL_DAYS ?? '7', 10),
  },
  cors: {
    // Daftar origin yang diizinkan (comma-separated), default ke frontend lokal.
    origins: (process.env.FRONTEND_URL ?? 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  },
  // Ringkasan AI pada review biaya (opsional). API kompatibel OpenAI Chat Completions.
  ai: {
    baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey: process.env.AI_API_KEY ?? '',
    model: process.env.AI_MODEL ?? '',
    // Harus di bawah timeout klien mobile (15 detik).
    timeoutMs: parseInt(process.env.AI_TIMEOUT_MS || '10000', 10),
    // Tool calling di balik flag; default mati.
    agentEnabled: process.env.AI_AGENT_ENABLED === 'true',
    agentTimeoutMs: parseInt(process.env.AI_AGENT_TIMEOUT_MS || '45000', 10),
  },
  // Identitas perusahaan penerbit (dipakai sebagai header pada preview quotation/invoice).
  company: {
    name: process.env.COMPANY_NAME ?? 'Makromedia',
    address: process.env.COMPANY_ADDRESS ?? 'Malang, Jawa Timur, Indonesia',
    phone: process.env.COMPANY_PHONE ?? '',
    email: process.env.COMPANY_EMAIL ?? '',
    website: process.env.COMPANY_WEBSITE ?? '',
    bankName: process.env.COMPANY_BANK_NAME ?? '',
    bankAccountNo: process.env.COMPANY_BANK_ACCOUNT_NO ?? '',
    bankAccountName: process.env.COMPANY_BANK_ACCOUNT_NAME ?? '',
  },
});
