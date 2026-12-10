import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, posts, profile, msg } from './fixtures.ts';
import { launch, UA } from '../lib/browser.ts';
import { sendOne } from '../lib/send.ts';
import type { Browser, BrowserContext } from 'playwright-core';
import type { Server } from 'node:http';

let server: Server, base: string, br: Browser, ctx: BrowserContext;
before(async () => { ({ server, base } = await start()); br = await launch(); ctx = await br.newContext({ locale: 'ja-JP', userAgent: UA }); });
after(async () => { await br.close(); server.closeAllConnections(); server.close(); });

const rec = (path: string) => ({ id: path, name: '株式会社送り先', form_url: base + path, hook: '大阪で機械部品の卸を手がけていらっしゃると拝見し、ご連絡いたしました。', choice: '' });

test('確認画面のあるフォーム: 利用企業の情報で入れて送る', async () => {
  const r = await sendOne(ctx, rec('/confirm'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const p = posts.find(x => x.path === '/confirm/send')!;
  assert.equal(p.data.company, '株式会社テスト商事');
  assert.equal(p.data.name1, '山本'); assert.equal(p.data.name2, '花子');
  assert.equal(p.data.kana, 'ヤマモト　ハナコ');
  assert.equal(p.data.email, 'hanako@test-shoji.example');
  assert.equal(p.data.tel, '0612345678');
  assert.equal(p.data.kind, 'その他');
  assert.match(p.data.body, /^株式会社送り先\r?\nご担当者様/);
  assert.match(p.data.body, /株式会社テスト商事の山本と申します/);
  assert.match(p.data.body, /https:\/\/test-shoji\.example\/book/);
  assert.doesNotMatch(p.data.body, /スクエアワン|大沼|onuma/);
});

test('同じページで完了するフォーム', async () => {
  const r = await sendOne(ctx, rec('/inline'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const p = posts.find(x => x.path === '/inline/post')!;
  assert.equal(p.data['your-company'], '株式会社テスト商事');
  assert.equal(p.data.zip, '530-0001');
  assert.equal(p.data.addr, '大阪府大阪市北区梅田1-2-3 テストビル5F');
});

test('name が mailformN の表: 会社名・氏名・部署・電話をメールで埋めない', async () => {
  const r = await sendOne(ctx, rec('/mailform'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const p = posts.find(x => x.path === '/mailform/post')!;
  assert.equal(p.data.mailform1, '株式会社テスト商事');
  assert.match(p.data.mailform7, /^山本[\s　]?花子$/);
  assert.equal(p.data.mailform8, '営業部');
  assert.equal(p.data.mailform3, 'hanako@test-shoji.example');
  assert.match(p.data.mailform4, /^06-?1234-?5678$/);
});

test('従業員数は最小の区分・営業目的の欄はチェックする（メルマガは入れない）', async () => {
  const r = await sendOne(ctx, rec('/size'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const p = posts.find(x => x.path === '/size/post')!;
  assert.equal(p.data.emp, 'a');
  assert.equal(p.data.sales, '1');
  assert.equal(p.data.sales2, '営業目的');
  assert.equal(p.data.mm, undefined);
  assert.equal(p.data.agree, 'on');
});

test('従業員数が大きい順でも最小の区分を選ぶ', async () => {
  const r = await sendOne(ctx, rec('/size-rev'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const p = posts.find(x => x.path === '/size-rev/post')!;
  assert.equal(p.data.emp, 'a');
});

test('職種の選択肢の「営業」は営業目的の申告にしない', async () => {
  const r = await sendOne(ctx, rec('/jobtype'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const p = posts.find(x => x.path === '/jobtype/post')!;
  assert.equal(p.data.ty01, undefined);
  assert.equal(p.data.ty02, undefined);
});

test('営業お断りは送らない', async () => {
  const r = await sendOne(ctx, rec('/ng'), profile, msg);
  assert.match(r.result, /^送れず:営業お断り/);
});

test('画像認証は送らない', async () => {
  const r = await sendOne(ctx, rec('/captcha'), profile, msg);
  assert.equal(r.result, '送れず:画像認証');
  assert.ok(!r.clicked);
});
