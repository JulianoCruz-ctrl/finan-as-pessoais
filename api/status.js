// GET /api/status -> diz se a nuvem está pronta (sem revelar segredos)
const { redis, redisConfig, password, send, handler } = require('./_lib');

module.exports = handler(async (req, res) => {
  const out = { app: 'financas-pessoais', database: false, password: !!password() };
  if (redisConfig()) {
    try { const pong = await redis(['PING']); out.database = pong === 'PONG' || pong === true; } catch (_) { out.database = false; }
  }
  out.ready = out.database && out.password;
  send(res, 200, out);
});
