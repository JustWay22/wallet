const { handler, rpc, err, toC, toD, pubUser } = require('../../lib/common');
module.exports = handler({ method: 'POST', admin: true }, async ({ rec, body }) => {
  const v = toC(body.amount);
  if (!(v >= 0)) throw err(400, 'Некорректная сумма');
  const u = await rpc('admin_balance', { p_id: Number(body.id), p_mode: String(body.mode), p_amount: v });
  console.log(`[admin ${rec.id}] ${body.mode} ${toD(v)} -> user ${u.id}, balance ${toD(u.balance)}`);
  return { user: pubUser(u) };
});
