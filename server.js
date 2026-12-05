// JoshBot server: serves the web page and proxies chat requests to Gemini.
// The API key stays here on the server; the browser never sees it.
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, findConfigProblems } from './src/config.js';
import { generateReply, UpstreamError } from './src/llm.js';
import { BOT_NAME, LANGUAGES, OFFLINE_REPLIES } from './src/persona.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Limits for incoming chat requests.
const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_TURNS = 12;
const MAX_HISTORY_TEXT_CHARS = 2000;

// ---- Startup configuration check -------------------------------------------
const { problems, warnings } = findConfigProblems();
for (const w of warnings) console.warn(`⚠️  ${w}`);
if (problems.length) {
  console.error('\n❌ The server cannot start because of configuration problems:\n');
  for (const p of problems) {
    console.error(`  • ${p.message}`);
    for (const line of p.fix) console.error(`      ${line}`);
  }
  console.error('');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');

// Small security headers. The page loads only its own files.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:",
  );
  next();
});

// Reject JSON bodies larger than 32 KB (Express answers 413 for us).
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Protects your free-tier quota from accidental loops or repeated clicks.
const chatLimiter = rateLimit({
  windowMs: 60_000,
  limit: config.rateLimitPerMinute,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: `Too many messages. You can send ${config.rateLimitPerMinute} per minute. Take a breath and try again.` },
});

// ---- Routes ------------------------------------------------------------------

// Health check: the page calls this on load to show which mode is active.
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    bot: BOT_NAME,
    mode: config.offlineDemo && !config.apiKey ? 'offline-demo' : 'gemini',
    model: config.offlineDemo && !config.apiKey ? null : config.model,
    languages: Object.keys(LANGUAGES),
    limits: { maxMessageChars: MAX_MESSAGE_CHARS, maxHistoryTurns: MAX_HISTORY_TURNS },
  });
});

/** Validates the chat body. Returns { value } or { error }. */
function validateChatBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Send a JSON object like {"message": "Hello", "language": "en"}.' };
  }
  const { message, language = 'en', history = [] } = body;

  if (typeof message !== 'string') return { error: '"message" must be a string.' };
  const trimmed = message.trim();
  if (!trimmed) return { error: 'The message is empty. Nothing was heard or typed. Please try again.' };
  if (trimmed.length > MAX_MESSAGE_CHARS) {
    return { error: `The message is too long (${trimmed.length} characters). The limit is ${MAX_MESSAGE_CHARS}.` };
  }

  if (!Object.hasOwn(LANGUAGES, language)) {
    return { error: `"language" must be one of: ${Object.keys(LANGUAGES).join(', ')}.` };
  }

  if (!Array.isArray(history)) return { error: '"history" must be an array.' };
  if (history.length > MAX_HISTORY_TURNS * 2) {
    return { error: `"history" is too long. Send at most ${MAX_HISTORY_TURNS * 2} turns.` };
  }
  const cleanHistory = [];
  for (const [i, turn] of history.entries()) {
    if (!turn || (turn.role !== 'user' && turn.role !== 'bot') || typeof turn.text !== 'string') {
      return { error: `history[${i}] must look like {"role": "user" | "bot", "text": "..."}.` };
    }
    const text = turn.text.trim().slice(0, MAX_HISTORY_TEXT_CHARS);
    if (text) cleanHistory.push({ role: turn.role, text });
  }
  // Keep only the most recent turns so requests stay small and cheap.
  const recent = cleanHistory.slice(-MAX_HISTORY_TURNS);
  // Gemini history should start with a user turn.
  while (recent.length && recent[0].role !== 'user') recent.shift();

  return { value: { message: trimmed, language, history: recent } };
}

app.post('/api/chat', chatLimiter, async (req, res, next) => {
  const { value, error } = validateChatBody(req.body);
  if (error) return res.status(400).json({ error });

  try {
    if (config.offlineDemo && !config.apiKey) {
      const lines = OFFLINE_REPLIES[value.language];
      const reply = lines[value.history.filter((t) => t.role === 'user').length % lines.length];
      return res.json({ reply, mode: 'offline-demo' });
    }

    const reply = await generateReply({
      apiKey: config.apiKey,
      model: config.model,
      language: value.language,
      history: value.history,
      message: value.message,
    });
    return res.json({ reply, mode: 'gemini' });
  } catch (err) {
    return next(err);
  }
});

// Unknown API routes get JSON instead of an HTML page.
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}.` });
});

// ---- Error handler -----------------------------------------------------------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The request is too large. Keep messages under 1000 characters.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body is not valid JSON.' });
  }
  if (err instanceof UpstreamError) {
    console.error(`[gemini] ${err.status}: ${err.detail}`);
    return res.status(err.status).json({ error: err.publicMessage });
  }
  console.error('[server] Unexpected error:', err);
  return res.status(500).json({ error: 'Something went wrong on the server. Check the terminal for details.' });
});

// ---- Start -------------------------------------------------------------------
const server = app.listen(config.port, config.host, () => {
  const mode = config.offlineDemo && !config.apiKey ? 'OFFLINE DEMO (no API key)' : `Gemini model ${config.model}`;
  console.log(`\n🎙️  ${BOT_NAME} (fan-made, unofficial) is running`);
  console.log(`   Mode: ${mode}`);
  console.log(`   Open: http://localhost:${config.port}  (use Chrome or Edge for voice)\n`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${config.port} is already in use.`);
    console.error('   Fix: stop the other app, or set a different PORT in .env (for example PORT=3001) and run npm start again.\n');
  } else if (err.code === 'EACCES') {
    console.error(`\n❌ No permission to use port ${config.port}. Choose a port above 1024 in .env.\n`);
  } else {
    console.error('\n❌ Server failed to start:', err.message, '\n');
  }
  process.exit(1);
});
