// 部署時：把桌遊俱樂部網址加進大富翁 Firebase 登入的「授權網域」（大富翁放在 rcj-boardgame-club.web.app/monopoly/）
// 用法：node scripts/auth-domain.mjs <專案ID> <網域>...
import { GoogleAuth } from 'google-auth-library';
const [pid, ...want] = process.argv.slice(2);
try {
  const client = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
  const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${pid}/config`;
  const doms = (await client.request({ url: base })).data.authorizedDomains || [];
  const add = want.filter(d => !doms.includes(d));
  if (!add.length) console.log('授權網域已經有', want.join(', '));
  else { await client.request({ url: base + '?updateMask=authorizedDomains', method: 'PATCH', data: { authorizedDomains: [...doms, ...add] } }); console.log('已加入授權網域', add.join(', ')); }
} catch (e) { console.log(`::warning::無法自動加入授權網域（${e.message}），請到 Firebase 主控台 → Authentication → 設定 → 授權網域 手動加入 ${want.join('、')}`); }
