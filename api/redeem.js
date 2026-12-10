const { handler, rpc, toD } = require('../lib/common');
module.exports = handler({ method: 'POST' }, async ({ rec, body }) => {
  const r = await rpc('redeem_check', { p_user: rec.id, p_code: String(body.code || '') });
  return { balance: toD(r.balance), amount: toD(r.amount) };
});
