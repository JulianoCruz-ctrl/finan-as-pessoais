// Utilitários compartilhados pelas funções da API (arquivos com "_" não viram rotas na Vercel)
const crypto = require('crypto');

const PREFIX = 'fp:';
const KEYS = {
  rev: PREFIX + 'rev',
  data: PREFIX + 'data',
  updated: PREFIX + 'updated',
  backupIndex: PREFIX + 'backup-index',
  backup: (date) => PREFIX + 'backup:' + date,
  fail: (ip) => PREFIX + 'fail:' + ip,
};

function redisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

// Um comando Redis via API REST da Upstash
async function redis(cmd) {
  const cfg = redisConfig();
  if (!cfg) throw new HttpError(500, 'Banco de dados não configurado (adicione o Upstash Redis ao projeto na Vercel).');
  const r = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new HttpError(502, 'Erro no banco de dados: ' + (j.error || r.status));
  return j.result;
}

// Vários comandos em uma única requisição
async function pipeline(cmds) {
  const cfg = redisConfig();
  if (!cfg) throw new HttpError(500, 'Banco de dados não configurado.');
  const r = await fetch(cfg.url + '/pipeline', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(j)) throw new HttpError(502, 'Erro no banco de dados.');
  return j.map((x) => {
    if (x.error) throw new HttpError(502, 'Erro no banco de dados: ' + x.error);
    return x.result;
  });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function setCors(res) {
  // O app do computador acessa a API a partir de um arquivo local (origem "null")
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Cache-Control', 'no-store');
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return req.body ? JSON.parse(req.body) : {};
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf-8') || '{}');
    return req.body;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

function password() {
  return process.env.APP_PASSWORD || '';
}

// Token derivado da senha: trocar APP_PASSWORD desconecta todos os dispositivos
function tokenFor(pw) {
  return crypto.createHmac('sha256', pw).update('financas-pessoais-token-v1').digest('hex');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function requireAuth(req) {
  const pw = password();
  if (!pw) throw new HttpError(500, 'Senha não configurada (crie a variável APP_PASSWORD na Vercel).');
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!tok || !safeEqual(tok, tokenFor(pw))) throw new HttpError(401, 'Sessão inválida. Entre novamente com a senha.');
}

function clientIp(req) {
  const f = req.headers['x-forwarded-for'];
  return (Array.isArray(f) ? f[0] : f || '').split(',')[0].trim() || req.socket?.remoteAddress || 'desconhecido';
}

// Envolve um handler com CORS, OPTIONS e tratamento de erros
function handler(fn) {
  return async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
    try {
      await fn(req, res);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      send(res, status, { error: e.message || 'Erro interno' });
    }
  };
}

module.exports = { KEYS, redis, pipeline, redisConfig, HttpError, send, readBody, password, tokenFor, safeEqual, requireAuth, clientIp, handler };
