// Resolve production bindings at deploy time. Never copy secret values into files.
import { readFileSync, writeFileSync } from 'node:fs';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
if (!account || !token) throw Error('Missing Cloudflare credentials');
for (const dir of ['guestbook-worker','site-worker']) {
  const config = JSON.parse(readFileSync(dir + '/wrangler.example.jsonc','utf8').replace(/^\s*\/\/.*$/gm,''));
  const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/scripts/' + config.name + '/bindings', {
    headers: { Authorization: 'Bearer ' + token }, redirect: 'error'
  });
  if (!res.ok) throw Error(config.name + ' bindings: ' + res.status);
  const { result } = await res.json();
  function binding(name, type) {
    const b = result.find(item => item.name === name && item.type === type);
    if (!b) throw Error('Missing ' + config.name + ' binding: ' + name);
    return b;
  }
  const db = binding('DB','d1');
  config.d1_databases[0].database_id = db.id ?? db.database_id;
  const bucket = config.r2_buckets[0];
  if (binding(bucket.binding,'r2_bucket').bucket_name !== bucket.bucket_name) throw Error('Unexpected bucket');
  for (const name of config.secrets.required) binding(name,'secret_text');
  for (const name of Object.keys(config.vars)) config.vars[name] = binding(name,'plain_text').text;
  if (dir === 'site-worker') config.workers_dev = false;
  writeFileSync(dir + '/wrangler.jsonc',JSON.stringify(config),{flag:'wx',mode:0o600});
}
