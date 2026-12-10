const crypto = require('crypto');
const { handler, rpc, err, toC, toD } = require('../lib/common');
const mkCode = () => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = n => Array.from({ length: n }, () => A[crypto.randomInt(A.length)]).join('');
  return `CHK-${r(4)}-${r(4)}`;
};
module.exports = handler({ method: 'POST' }, async ({ rec, body }) => {
  const c = toC(body.amount);
  if (!(c > 0)) throw err(400, 'Некорректная сумма');
  for (let i = 0; i < 3; i++) {                       // на случай совпадения кода
    try {
      const r = await rpc('create_check', { p_owner: rec.id, p_amount: c, p_code: mkCode() });
      return { balance: toD(r.balance), check: { code: r.code, amount: toD(r.amount) } };
    } catch (e) { if (e.code !== 500 || i === 2) throw e; }
  }
});
