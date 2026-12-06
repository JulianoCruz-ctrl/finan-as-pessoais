// GET /api/backups            -> [{ name, size, mtime }]  (até 30 dias)
// GET /api/backups?date=AAAA-MM-DD -> dados daquele backup
const { KEYS, redis, pipeline, HttpError, send, requireAuth, handler } = require('./_lib');

module.exports = handler(async (req, res) => {
  requireAuth(req);
  if (req.method !== 'GET') throw new HttpError(405, 'Método não permitido');
  const url = new URL(req.url, 'http://x');
  const date = url.searchParams.get('date');

  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Data inválida.');
    const raw = await redis(['GET', KEYS.backup(date)]);
    if (!raw) throw new HttpError(404, 'Backup não encontrado.');
    send(res, 200, JSON.parse(raw));
    return;
  }

  const flat = (await redis(['ZREVRANGE', KEYS.backupIndex, 0, 29, 'WITHSCORES'])) || [];
  const items = [];
  if (Array.isArray(flat[0])) for (const [name, score] of flat) items.push({ name, mtime: Number(score) });
  else for (let i = 0; i < flat.length; i += 2) items.push({ name: flat[i], mtime: Number(flat[i + 1]) });
  const sizes = items.length ? await pipeline(items.map((x) => ['STRLEN', KEYS.backup(x.name)])) : [];
  send(res, 200, items.map((x, i) => ({ ...x, size: Number(sizes[i] || 0) })).filter((x) => x.size > 0));
});
