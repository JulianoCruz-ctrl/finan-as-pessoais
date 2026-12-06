// POST /api/login  { password }  ->  { token }
const { KEYS, redis, HttpError, send, readBody, password, tokenFor, safeEqual, clientIp, handler } = require('./_lib');

const MAX_FAILS = 10; // tentativas erradas por IP
const LOCK_SECONDS = 15 * 60;

module.exports = handler(async (req, res) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Método não permitido');
  const pw = password();
  if (!pw) throw new HttpError(500, 'Senha não configurada (crie a variável APP_PASSWORD na Vercel).');

  const ip = clientIp(req);
  const failKey = KEYS.fail(ip);
  const fails = Number((await redis(['GET', failKey])) || 0);
  if (fails >= MAX_FAILS) throw new HttpError(429, 'Muitas tentativas erradas. Aguarde 15 minutos.');

  const body = await readBody(req);
  if (!body.password || !safeEqual(body.password, pw)) {
    const n = await redis(['INCR', failKey]);
    if (n === 1) await redis(['EXPIRE', failKey, LOCK_SECONDS]);
    throw new HttpError(401, 'Senha incorreta.');
  }
  await redis(['DEL', failKey]);
  send(res, 200, { token: tokenFor(pw) });
});
