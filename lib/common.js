const crypto = require('crypto');

const BOT_TOKEN = process.env.BOT_TOKEN;
const SB_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const SB_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();   // секретный service_role ключ, только на сервере
const ADMIN_ID = 8124380580;                       // только этот Telegram ID — админ

const err = (code, msg) => Object.assign(new Error(msg), { code });

// Проверка подписи Telegram (initData)
function verify(initData) {
  if (!initData || !BOT_TOKEN) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash'); if (!hash) return null;
  p.delete('hash');
  const str = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => k + '=' + v).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const h = crypto.createHmac('sha256', secret).update(str).digest('hex');
  const a = Buffer.from(h), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (!(Date.now() / 1000 - Number(p.get('auth_date')) < 86400)) return null;   // не старше суток
  try { return JSON.parse(p.get('user')); } catch (e) { return null; }
}

// Запрос к Supabase (PostgREST)
async function sb(path, { method = 'GET', body } = {}) {
  const r = await fetch(SB_URL + '/rest/v1/' + path, {
    method,
    // старые ключи (JWT, начинаются с eyJ) нужны и в Authorization; новые sb_secret_... — только в apikey
    headers: { apikey: SB_KEY, ...(SB_KEY.startsWith('eyJ') ? { Authorization: 'Bearer ' + SB_KEY } : {}), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    // P0001 — наши понятные ошибки из SQL-функций; остальное не показываем пользователю
    if (j && j.code === 'P0001') throw err(400, j.message);
    console.error('Supabase error', r.status, JSON.stringify(j));
    const e = err(500, 'Ошибка сервера');
    e.detail = r.status + ' ' + ((j && (j.message || j.hint)) || '');
    throw e;
  }
  return j;
}
const rpc = (name, args) => sb('rpc/' + name, { method: 'POST', body: args });

const toD = c => Number(c) / 100;
const toC = x => Math.round(Number(x) * 100);
const pubUser = r => ({ id: Number(r.id), name: r.name, username: r.username, balance: toD(r.balance), last: Date.parse(r.last_seen) });

// Обёртка: метод, проверка Telegram, проверка админа, ошибки
function handler({ method, admin = false }, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const send = (code, obj) => res.status(code).json(obj);
    try {
      if (req.method !== method) throw err(405, 'Метод не поддерживается');
      if (!SB_URL || !SB_KEY || !BOT_TOKEN) throw err(500, 'Сервер не настроен (переменные окружения)');
      const u = verify(req.headers['x-init-data']);
      if (!u) throw err(401, 'Откройте кошелёк через Telegram');
      const isAdmin = u.id === ADMIN_ID;           // определяется по подписанным данным Telegram
      if (admin && !isAdmin) throw err(403, 'Нет доступа');
      const rec = await rpc('upsert_user', {
        p_id: u.id,
        p_name: [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Без имени',
        p_username: u.username || '',
      });
      send(200, await fn({ rec, isAdmin, body: req.body || {} }));
    } catch (e) {
      if (!e.code) console.error(e);
      send(e.code || 500, { error: e.code ? e.message : 'Ошибка сервера' });
    }
  };
}

module.exports = { handler, sb, rpc, err, toC, toD, pubUser, ADMIN_ID };
