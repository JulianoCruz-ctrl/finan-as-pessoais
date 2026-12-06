// GET /api/data            -> { rev, updatedAt, data }
// PUT /api/data { baseRev, data, force }  -> { rev, updatedAt }  |  409 { rev, updatedAt } se a nuvem mudou
const { KEYS, redis, pipeline, HttpError, send, readBody, requireAuth, handler } = require('./_lib');

// Gravação atômica: só grava se ninguém alterou desde baseRev (ou se force = 1).
// Antes de sobrescrever, guarda o estado anterior como backup do dia (o primeiro do dia).
const SAVE_SCRIPT = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
if ARGV[4] ~= '1' and cur ~= tonumber(ARGV[1]) then
  return {0, cur}
end
local prev = redis.call('GET', KEYS[2])
if prev then
  local ok = redis.call('SET', KEYS[4], prev, 'NX', 'EX', 3888000)
  if ok then
    redis.call('ZADD', KEYS[5], ARGV[5], ARGV[6])
    redis.call('ZREMRANGEBYRANK', KEYS[5], 0, -31)
  end
end
redis.call('SET', KEYS[2], ARGV[2])
redis.call('SET', KEYS[3], ARGV[3])
redis.call('SET', KEYS[1], cur + 1)
return {1, cur + 1}
`;

function todaySP() {
  // data no fuso de Brasília para nomear o backup do dia
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

module.exports = handler(async (req, res) => {
  requireAuth(req);

  if (req.method === 'GET') {
    const since = new URL(req.url, 'http://x').searchParams.get('since');
    if (since !== null) {
      const [r0, u0] = await pipeline([['GET', KEYS.rev], ['GET', KEYS.updated]]);
      if (Number(r0 || 0) === Number(since)) {
        send(res, 200, { rev: Number(r0 || 0), updatedAt: u0 || null, unchanged: true });
        return;
      }
    }
    const [rev, data, updated] = await pipeline([['GET', KEYS.rev], ['GET', KEYS.data], ['GET', KEYS.updated]]);
    send(res, 200, { rev: Number(rev || 0), updatedAt: updated || null, data: data ? JSON.parse(data) : null });
    return;
  }

  if (req.method === 'PUT') {
    const body = await readBody(req);
    if (!body || typeof body.data !== 'object' || !Array.isArray(body.data.transactions)) {
      throw new HttpError(400, 'Dados inválidos.');
    }
    const updatedAt = new Date().toISOString();
    const date = todaySP();
    const result = await redis([
      'EVAL', SAVE_SCRIPT, 5,
      KEYS.rev, KEYS.data, KEYS.updated, KEYS.backup(date), KEYS.backupIndex,
      String(Number(body.baseRev) || 0), JSON.stringify(body.data), updatedAt, body.force ? '1' : '0',
      String(Date.now()), date,
    ]);
    const [ok, rev] = result;
    if (!ok) {
      const cloudUpdated = await redis(['GET', KEYS.updated]);
      send(res, 409, { error: 'Os dados na nuvem foram alterados por outro dispositivo.', rev: Number(rev), updatedAt: cloudUpdated });
      return;
    }
    send(res, 200, { rev: Number(rev), updatedAt });
    return;
  }

  throw new HttpError(405, 'Método não permitido');
});
