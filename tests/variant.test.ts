// 本文の送り分け（1.3.0）: 会社ごとの文面の決まり・リンクの ?v= の印・送信の記録の印
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import type { Browser, BrowserContext } from 'playwright-core';
import { start, posts, profile, msg } from './fixtures.ts';
import { launch, UA } from '../lib/browser.ts';
import { sendOne } from '../lib/send.ts';
import { bodies, type Offer } from '../lib/profile.ts';
import { pickOffer, marked, markUrl, markText, employeesOf } from '../lib/variant.ts';

// スクエアワンの本文案（A 今の本文 / B Cockpit：営業中心・100人以上 / C AI導入・D サイト制作：100人未満）と同じ形
const offers: Offer[] = [
  { key: 'A', name: '今の本文', fitsWhom: '', ...msg },
  { key: 'B', name: 'Cockpit', fitsWhom: '営業・顧客対応が中心の会社', size: 'ge100', ...msg, pitch: '商談の記録を残すサービスです。\n製品紹介：https://test-shoji.example/products/cockpit', bookingUrl: 'https://test-shoji.example/book' },
  { key: 'C', name: 'AI導入', fitsWhom: '', size: 'lt100', ...msg, pitch: '書き物をAIに任せる仕組みをつくります。\n会社概要：https://test-shoji.example/' },
  { key: 'D', name: 'サイト制作', fitsWhom: '', size: 'lt100', ...msg, pitch: 'サイトを約5分の1の費用でつくります。\nサービス紹介：https://test-shoji.example/products/onefifth#top' },
];

test('会社ごとの文面の決まり', () => {
  assert.equal(pickOffer({ id: 'x1' }, offers).v, 'A');                                         // 従業員数不明 → 先頭（A）
  assert.equal(pickOffer({ id: 'x1' }, offers).rule, '従業員数不明');
  assert.equal(pickOffer({ id: 'x2', offer: 'B', employees: 300 }, offers).v, 'B');              // 100人以上・営業中心（判定で B）
  assert.equal(pickOffer({ id: 'x3', offer: 'A', kubun: '非上場 従業員100-299' }, offers).v, 'A');
  assert.equal(pickOffer({ id: 'x4', offer: 'C', employees: 500 }, offers).v, 'A');              // 100人未満向けの文面は100人以上に送らない
  const cnt: Record<string, number> = {};
  for (let i = 0; i < 3000; i++) { const v = pickOffer({ id: 'small' + i, offer: 'B', kubun: '非上場 従業員30-99 地方' }, offers).v; cnt[v] = (cnt[v] || 0) + 1; }
  assert.deepEqual(Object.keys(cnt).sort(), ['A', 'C', 'D']);                                   // 100人未満 → A・C・D を3分の1ずつ（B は送らない）
  for (const v of ['A', 'C', 'D']) assert.ok(cnt[v]! > 850 && cnt[v]! < 1150, JSON.stringify(cnt));
  assert.equal(pickOffer({ id: 's9', employees: 20 }, offers).v, pickOffer({ id: 's9', employees: 20 }, offers).v);   // 同じ会社はいつも同じ
  // size を書いた文面が無い設定は、今までどおり判定で選んだ文面
  assert.equal(pickOffer({ id: 'y', offer: 'p1', employees: 20 }, [{ key: 'p0', name: '', fitsWhom: '', ...msg }, { key: 'p1', name: '', fitsWhom: '', ...msg }]).v, 'p1');
  assert.equal(employeesOf({ kubun: '非上場 従業員1000+' }), 1000);
  assert.equal(employeesOf({ kubun: '上場(プライム)' }), undefined);
});

test('リンクに ?v= の印を付ける', () => {
  assert.equal(markUrl('https://a.example/book', 'B'), 'https://a.example/book?v=B');
  assert.equal(markUrl('https://a.example/book?x=1', 'B'), 'https://a.example/book?x=1&v=B');
  assert.equal(markUrl('https://a.example/p#top', 'D'), 'https://a.example/p?v=D#top');
  assert.equal(markUrl('https://a.example/?v=A', 'C'), 'https://a.example/?v=A');
  assert.equal(markText('紹介：https://a.example/p\nhttps://a.example/', 'C'), '紹介：https://a.example/p?v=C\nhttps://a.example/?v=C');
  for (const o of offers) {
    const b = bodies(profile, marked(o), '株式会社送り先', '一文', false);
    for (const t of [b.full, b.short, b.mini, b.micro]) {
      const urls = t.match(/https?:\/\/\S+/g) || [];
      assert.ok(urls.length >= 1, o.key);
      for (const u of urls) assert.ok(new URL(u).searchParams.get('v') === o.key, `${o.key} ${u}`);
    }
    assert.ok(b.full.includes('https://test-shoji.example/book?v=' + o.key));
    assert.equal((b.full.match(/https?:\/\/\S+/g) || []).length, 2, '予約リンクと紹介リンクの2つ');
    const n = bodies(profile, marked(o), '株式会社送り先', '一文', true);
    assert.doesNotMatch(n.full, /https?:/);   // URL を書けないフォームでは URL を消す
  }
});

let server: Server, base: string, br: Browser, ctx: BrowserContext;
before(async () => { ({ server, base } = await start()); br = await launch(); ctx = await br.newContext({ locale: 'ja-JP', userAgent: UA }); });
after(async () => { await br.close(); server.closeAllConnections(); server.close(); });

test('送った本文の予約リンク・紹介リンクに印が入る（試験用フォームで送る）', async () => {
  const r = await sendOne(ctx, { id: 'c1', name: '株式会社送り先', form_url: base + '/confirm', hook: '大阪で機械部品の卸を手がけていらっしゃると拝見し、ご連絡いたしました。' }, profile, marked(offers[2]!));
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 800));
  const body = posts.filter(x => x.path === '/confirm/send').at(-1)!.data.body!;
  assert.match(body, /https:\/\/test-shoji\.example\/book\?v=C/);
  assert.match(body, /会社概要：https:\/\/test-shoji\.example\/\?v=C/);
  assert.match(body, /書き物をAIに任せる仕組み/);
});

test('送信の記録の各行に送った文面の印が残る（印の無い行 0）', async () => {
  const run = promisify(execFile);
  const d = mkdtempSync(join(tmpdir(), 'formbot-v-'));
  const env = { ...process.env, FORMBOT_DIR: d, FB_IGNORE_CLOCK: '1' };
  const fb = async (...a: string[]) => (await run('node', ['bin/formbot.mjs', ...a], { env, timeout: 600000 })).stdout;
  await fb('init');
  const cfg = JSON.parse(readFileSync(join(d, 'config.json'), 'utf8'));
  cfg.profile = profile; cfg.offers = offers; cfg.rules = { competitors: 'AI・DX' }; cfg.settings.enabled = true;
  writeFileSync(join(d, 'config.json'), JSON.stringify(cfg));
  writeFileSync(join(d, 't.csv'), `社名,URL,法人番号,従業員数\n株式会社一号,${base}/co1,3001,300\n株式会社二号,${base}/co2,3002,25\n`);
  await fb('import', join(d, 't.csv'));
  await fb('crawl', '--conc', '2');
  await fb('judge-prep');
  const pend = JSON.parse(readFileSync(join(d, 'judge/pending.json'), 'utf8'));
  writeFileSync(join(d, 'judge/answer.json'), JSON.stringify(pend.items.map((x: { i: number; 社名: string }) => ({ i: x.i, ok: true, offer: 'B', hook: x.社名 === '株式会社一号' ? '大阪で機械部品の卸売を70年手がけている' : '愛知県で自動車部品の切削加工を行っている' }))));
  await fb('judge-apply');
  const n0 = posts.length;
  const out = await fb('send');
  const sends = readFileSync(join(d, 'sends.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  assert.equal(sends.length, 2, out + '\n' + JSON.stringify(JSON.parse(readFileSync(join(d, 'targets.json'), 'utf8')).map((x: { id: string; stage: string; skip_reason?: string; crawl?: { status?: string; form_url?: string } }) => [x.id, x.stage, x.skip_reason, x.crawl?.status, x.crawl?.form_url])));
  assert.deepEqual(sends.filter(s => !['A', 'B', 'C', 'D'].includes(s.v)), [], '印の無い行 0');
  const big = sends.find(s => s.id === '3001')!, small = sends.find(s => s.id === '3002')!;
  assert.equal(big.v, 'B');
  assert.ok(['A', 'C', 'D'].includes(small.v), small.v);
  const sent = posts.slice(n0).map(p => Object.values(p.data).join('\n'));
  for (const s of sends) if (s.result === '送信済み') assert.ok(sent.some(t => t.includes('https://test-shoji.example/book?v=' + s.v)), s.v);
});
