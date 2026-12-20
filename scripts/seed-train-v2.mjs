// 最初の版 yukari-style-v2 を、終わった train として一度だけ記録する (docs/adr/0002-train-request-for-style-lora.md)。
// 使い方: CHIMERA_URL=https://chimera.chanu.co CF_ACCESS_CLIENT_ID=… CF_ACCESS_CLIENT_SECRET=… node scripts/seed-train-v2.mjs [--dry-run]
// 学習セットは今の `lora:train` の元絵で、66 枚でなければ書かずに止まる。同じ idempotency_key の再実行は既存の行を返す。
const EXPECTED_COUNT = 66;
const base = (process.env.CHIMERA_URL ?? '').replace(/\/$/, '');
const dryRun = process.argv.includes('--dry-run');
if (!base) throw new Error('CHIMERA_URL is required');

const headers = {
  'User-Agent': 'chimera-seed-train-v2',
  'Content-Type': 'application/json',
  ...(process.env.CF_ACCESS_CLIENT_ID ? { 'CF-Access-Client-Id': process.env.CF_ACCESS_CLIENT_ID, 'CF-Access-Client-Secret': process.env.CF_ACCESS_CLIENT_SECRET ?? '' } : {}),
};

async function call(path, init) {
  const res = await fetch(base + path, { ...init, headers });
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const ids = new Set();
for (let offset = 0; ; offset += 200) {
  const page = await call(`/api/v1/generations?tag=${encodeURIComponent('lora:train')}&limit=200&offset=${offset}`);
  for (const item of page.items) if (item.lora_train?.on) ids.add(item.lora_train.id);
  if (offset + 200 >= page.total) break;
}
if (ids.size !== EXPECTED_COUNT) throw new Error(`expected ${EXPECTED_COUNT} raw generations tagged lora:train, found ${ids.size}`);

const body = {
  kind: 'train',
  status: 'done',
  idempotency_key: 'seed:train:yukari-style-v2',
  created_by: 'brain',
  payload: { lora: 'yukari-style', name: 'yukari-style-v2', mode: 'scratch', parent: null, generation_ids: [...ids].sort(), epochs: 10 },
  result: {
    name: 'yukari-style-v2',
    hf_repo: 'ochanuco/yukari-style',
    hf_branch: 'main',
    hf_revision: 'c5db85bc858d2818962b32820642d8fac793a586',
    sha256: '77ea040363ecf112ae842ad05a527b44b097e874c1b05754383d709b1f894163',
    comparison_request_id: null,
  },
};
if (dryRun) {
  console.log(JSON.stringify({ ...body, payload: { ...body.payload, generation_ids: `${ids.size} ids` } }, null, 2));
} else {
  const row = await call('/api/v1/requests', { method: 'POST', body: JSON.stringify(body) });
  console.log(`${row.short_id ?? row.id} ${row.status}`);
}
