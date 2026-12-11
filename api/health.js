// Диагностика настройки. Откройте https://ВАШ-САЙТ.vercel.app/api/health в браузере.
// Секретные значения не показываются. После настройки этот файл лучше удалить.
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
  const key = (process.env.SUPABASE_SERVICE_KEY || '').trim();
  const out = {
    BOT_TOKEN: process.env.BOT_TOKEN ? 'задан' : 'НЕ ЗАДАН',
    SUPABASE_URL: url ? (/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ? 'выглядит верно' : 'странный адрес: ' + url.slice(0, 40)) : 'НЕ ЗАДАН',
    SUPABASE_SERVICE_KEY: !key ? 'НЕ ЗАДАН'
      : key.startsWith('sb_secret_') ? 'секретный ключ (sb_secret_) — подходит'
      : key.startsWith('sb_publishable_') ? 'ПУБЛИЧНЫЙ ключ (sb_publishable_) — НЕ ПОДХОДИТ, нужен sb_secret_ или service_role'
      : key.startsWith('eyJ') ? 'старый JWT-ключ (anon или service_role — нужен service_role)'
      : 'неизвестный формат ключа',
  };
  if (url && key) {
    try {
      const h = { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: 'Bearer ' + key } : {}) };
      const r = await fetch(url + '/rest/v1/users?select=id&limit=1', { headers: h });
      const j = await r.json().catch(() => null);
      out.supabase_users = { status: r.status, ok: r.ok, answer: r.ok ? 'таблица users доступна' : (j && (j.message || j.hint)) || j };
      const r2 = await fetch(url + '/rest/v1/rpc/upsert_user', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}' });
      const j2 = await r2.json().catch(() => null);
      out.supabase_function = { status: r2.status, answer: (j2 && (j2.message || j2.hint)) || j2 };
    } catch (e) { out.supabase_error = 'не удалось достучаться до Supabase: ' + e.message; }
  }
  // проверка настоящего кода приложения (lib/common.js)
  try {
    const { rpc, sb } = require('../lib/common');
    out.common_js = (require('fs').readFileSync(require('path').join(__dirname, '../lib/common.js'), 'utf8').includes("startsWith('eyJ')")) ? 'новая версия' : 'СТАРАЯ версия — замените lib/common.js на GitHub';
    await rpc('upsert_user', { p_id: -1, p_name: 'test', p_username: '' });
    await sb('checks?owner=eq.-1&select=code');
    await sb('users?id=eq.-1', { method: 'DELETE' });
    out.app_test = 'ok: вход пользователя и чтение чеков работают';
  } catch (e) { out.app_test = { ok: false, error: e.message, detail: e.detail || null }; }
  res.status(200).json(out);
};
