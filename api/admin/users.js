const { handler, sb, pubUser } = require('../../lib/common');
module.exports = handler({ method: 'GET', admin: true }, async () => {
  const rows = await sb('users?select=*&order=last_seen.desc&limit=1000');
  return { users: rows.map(pubUser) };
});
