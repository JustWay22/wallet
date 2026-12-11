// Готовит для Telegram сообщение «фото чека + кнопка ПОЛУЧИТЬ», которое пользователь отправляет в любой чат.
// Сообщение уходит от имени бота («via @бот»), кнопка открывает мини-приложение с промокодом.
const { handler, sb, err, toD } = require('../lib/common');

const BOT_TOKEN = process.env.BOT_TOKEN;
const APP_LINK = (process.env.APP_LINK || '').trim().replace(/\/$/, '');   // например https://t.me/ggwalletrobot/app

async function tg(method, body, isForm) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, isForm
    ? { method: 'POST', body }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) {
    console.error('Telegram error', method, JSON.stringify(j));
    const d = (j && j.description) || '';
    if (/can't initiate|blocked|chat not found|forbidden/i.test(d)) throw err(400, 'Откройте чат с ботом и нажмите «Start», затем повторите');
    throw Object.assign(err(500, 'Ошибка сервера'), { detail: method + ': ' + d });
  }
  return j.result;
}

module.exports = handler({ method: 'POST' }, async ({ rec, body }) => {
  if (!APP_LINK) throw err(500, 'Не задана переменная APP_LINK (ссылка на мини-приложение)');
  const code = String(body.code || '').toUpperCase();
  if (!/^CHK-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw err(400, 'Некорректный промокод');

  // чек должен принадлежать этому пользователю и быть неиспользованным
  const rows = await sb(`checks?code=eq.${encodeURIComponent(code)}&owner=eq.${rec.id}&used=eq.false&select=code,amount`);
  if (!rows.length) throw err(404, 'Чек не найден или уже использован');
  const amount = toD(rows[0].amount);

  // картинка чека (JPEG/PNG из приложения)
  const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image || ''));
  if (!m) throw err(400, 'Нет картинки чека');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1500000) throw err(400, 'Картинка слишком большая');

  // 1) загружаем фото в Telegram, чтобы получить file_id
  const fd = new FormData();
  fd.append('chat_id', String(rec.id));
  fd.append('caption', `Чек на $${amount.toFixed(2)}`);
  fd.append('photo', new Blob([buf], { type: 'image/' + m[1] }), 'check.' + (m[1] === 'png' ? 'png' : 'jpg'));
  const msg = await tg('sendPhoto', fd, true);
  const fileId = msg.photo[msg.photo.length - 1].file_id;

  // 2) готовим сообщение с кнопкой для отправки в любой чат
  const link = APP_LINK + (APP_LINK.includes('?') ? '&' : '?') + 'startapp=' + code;
  const prepared = await tg('savePreparedInlineMessage', {
    user_id: rec.id,
    result: {
      type: 'photo', id: code, photo_file_id: fileId, title: 'Чек',
      caption: `Чек на $${amount.toFixed(2)}`,
      reply_markup: { inline_keyboard: [[{ text: 'ПОЛУЧИТЬ', url: link }]] },
    },
    allow_user_chats: true, allow_bot_chats: false, allow_group_chats: true, allow_channel_chats: false,
  });
  return { id: prepared.id };
});
