// 設定 → 読み込み → 探索 → 判定（Claude Code の答えを固定）→ 送信、を試験用フォームで通す
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, posts, profile, msg } from './fixtures.ts';
import type { Server } from 'node:http';

const run = promisify(execFile);
let server: Server, base: string;
const dir = mkdtempSync(join(tmpdir(), 'formbot-'));
const env = { ...process.env, FORMBOT_DIR: dir, FB_IGNORE_CLOCK: '1' };
const fb = async (...a: string[]) => (await run('node', ['bin/formbot.mjs', ...a], { env, timeout: 600000 })).stdout;

before(async () => { ({ server, base } = await start()); });
after(() => { server.closeAllConnections(); server.close(); });

test('ひと通りの流れ', async () => {
  assert.match(await fb('init'), /ひな形を作りました/);
  const cfg = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
  cfg.profile = profile;
  cfg.offers = [{ key: 'p0', name: '業務改善サービス', fitsWhom: '', ...msg }];
  cfg.rules = { competitors: 'AI・DX' };
  writeFileSync(join(dir, 'config.json'), JSON.stringify(cfg));
  assert.match(await fb('check'), /株式会社テスト商事の山本と申します/);

  const csv = join(dir, 't.csv');
  writeFileSync(csv, `社名,URL,法人番号\n株式会社一号,${base}/co1,1001\n株式会社二号,${base}/co2,1002\n株式会社三号,${base}/co3,1003\n株式会社一号,${base}/co1,1001\n`);
  assert.match(await fb('import', csv), /3 社を足しました/);
  assert.match(await fb('crawl', '--conc', '3'), /判定へ進んだのは 2 社/);

  const prep = await fb('judge-prep');
  assert.match(prep, /判定の決まり/); assert.match(prep, /株式会社一号/);
  const pend = JSON.parse(readFileSync(join(dir, 'judge/pending.json'), 'utf8'));
  const ans = pend.items.map((x: { i: number; 社名: string }) => x.社名 === '株式会社一号' ? { i: x.i, ok: true, offer: 'p0', hook: '大阪で機械部品の卸売を70年手がけている' } : { i: x.i, ok: false, reason: '試験' });
  writeFileSync(join(dir, 'judge/answer.json'), JSON.stringify(ans));
  assert.match(await fb('judge-apply'), /送る 1 社、送らない 1 社/);

  assert.match(await fb('send'), /送信が止まっています/);   // 有効にするまでは送らない
  assert.match(await fb('send', '--dry'), /dry-run:入力のみ/);
  // 送らない試しでも、入力した画面と入力の記録が残る（送信の記録には入らない）
  assert.ok(readdirSync(join(dir, 'shots')).some(f => f.startsWith('dry_')), 'dry の画面が保存される');
  assert.match(readFileSync(join(dir, 'dry.jsonl'), 'utf8'), /dry-run:入力のみ/);
  assert.ok(!existsSync(join(dir, 'sends.jsonl')), 'dry は送信の記録に入らない');
  assert.equal(posts.length, 0);
  const c2 = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')); c2.settings.enabled = true; writeFileSync(join(dir, 'config.json'), JSON.stringify(c2));
  assert.match(await fb('send'), /1\/1 送信済み/);
  assert.match(posts.find(p => p.path === '/confirm/send')!.data.body, /大阪で機械部品の卸売を70年手がけていらっしゃると拝見し、ご連絡いたしました。/);
  assert.match(await fb('send'), /送信待ちの会社はありません/);   // 同じ会社には二度送らない
  assert.match(await fb('status'), /送信を終えた 1/);
});

test('並行して送る・同じフォームには1回だけ', async () => {
  const d2 = mkdtempSync(join(tmpdir(), 'formbot-par-'));
  const env2 = { ...process.env, FORMBOT_DIR: d2, FB_IGNORE_CLOCK: '1' };
  const fb2 = async (...a: string[]) => (await run('node', ['bin/formbot.mjs', ...a], { env: env2, timeout: 600000 })).stdout;
  await fb2('init');
  const cfg = JSON.parse(readFileSync(join(d2, 'config.json'), 'utf8'));
  cfg.profile = profile; cfg.offers = [{ key: 'p0', name: '業務改善サービス', fitsWhom: '', ...msg }]; cfg.rules = { competitors: 'AI・DX' };
  cfg.settings.enabled = true; cfg.settings.workers = 2;
  writeFileSync(join(d2, 'config.json'), JSON.stringify(cfg));
  const csv = join(d2, 't.csv');
  writeFileSync(csv, `社名,URL,法人番号\n株式会社一号,${base}/co1,2001\n株式会社二号,${base}/co2,2002\n株式会社一号販売,${base}/co1,2003\n`);
  await fb2('import', csv);
  await fb2('crawl', '--conc', '3');
  await fb2('judge-prep');
  const pend = JSON.parse(readFileSync(join(d2, 'judge/pending.json'), 'utf8'));
  writeFileSync(join(d2, 'judge/answer.json'), JSON.stringify(pend.items.map((x: { i: number }) => ({ i: x.i, ok: true, offer: 'p0', hook: '大阪で機械部品の卸売を70年手がけている' }))));
  await fb2('judge-apply');
  const before = posts.filter(p => p.path === '/confirm/send').length;
  const out = await fb2('send');
  assert.match(out, /2 社ずつ並行/);
  const sends = readFileSync(join(d2, 'sends.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  assert.equal(new Set(sends.map(s => s.id)).size, sends.length, '同じ会社に二度送らない');
  const t = JSON.parse(readFileSync(join(d2, 'targets.json'), 'utf8'));
  const forms = t.filter((x: { stage: string }) => x.stage === 'done').map((x: { crawl: { form_url: string } }) => x.crawl.form_url);
  assert.equal(new Set(forms).size, forms.length, '同じフォームには1回だけ');
  assert.equal(posts.filter(p => p.path === '/confirm/send').length - before, sends.filter(s => s.result === '送信済み').length);
});
