const { handler, sb, toD, pubUser } = require('../lib/common');
module.exports = handler({ method: 'GET' }, async ({ rec, isAdmin }) => {
  const rows = await sb(`checks?owner=eq.${rec.id}&order=created_at.desc&limit=200&select=code,amount,used`);
  return { user: pubUser(rec), isAdmin, checks: rows.map(c => ({ code: c.code, amount: toD(c.amount), used: c.used })) };
});
