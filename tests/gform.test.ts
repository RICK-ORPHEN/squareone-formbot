// Google フォーム（見出しが aria-labelledby の先・選択肢が role=radio・完了が「回答を記録しました」）を、手元の模擬フォームで確かめる
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, posts, profile, msg, CONSENT_OK, CONSENT_NG } from './fixtures.ts';
import { launch, UA } from '../lib/browser.ts';
import { sendOne } from '../lib/send.ts';
import { DONE_RE } from '../lib/sendcore.ts';
import type { Browser, BrowserContext } from 'playwright-core';
import type { Server } from 'node:http';

let server: Server, base: string, br: Browser, ctx: BrowserContext;
before(async () => { ({ server, base } = await start()); br = await launch(); ctx = await br.newContext({ locale: 'ja-JP', userAgent: UA }); });
after(async () => { await br.close(); server.closeAllConnections(); server.close(); });
const rec = (path: string) => ({ id: path, name: '株式会社送り先', form_url: base + path, hook: '大阪で機械部品の卸を手がけていらっしゃると拝見し、ご連絡いたしました。', choice: '' });
const sent = (path: string) => posts.filter(x => x.path === path + '/post');

test('Google フォーム: 見出しを aria-labelledby から読んで埋め、完了を見分ける', async () => {
  const r = await sendOne(ctx, rec('/gform'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  assert.equal(sent('/gform').length, 1);
  const d = sent('/gform')[0].data;
  assert.equal(d.co, '株式会社テスト商事'); assert.match(d.name, /^山本[\s　]?花子$/); assert.match(d.kana, /^ヤマモト[\s　]?ハナコ$/);
  assert.equal(d.mail, 'hanako@test-shoji.example'); assert.equal(d.tel, '06-1234-5678'); assert.match(d.addr, /大阪市北区梅田1-2-3/); assert.match(d.body, /^株式会社送り先/);
});

test('Google フォーム: 必須の選択肢。種別は「その他」と用件、従業員数は最小の区分', async () => {
  const r = await sendOne(ctx, rec('/gform-radio'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const d = sent('/gform-radio')[0].data;
  assert.equal(d.kind, 'その他:業務効率化のご提案'); assert.equal(d.emp, '50名未満');
});

test('Google フォーム: 決められない必須の欄は推測で埋めず、送らない', async () => {
  const r = await sendOne(ctx, rec('/gform-unknown'), profile, msg);
  assert.equal(r.result, '未送信:入力エラーの疑い', JSON.stringify(r).slice(0, 1500)); assert.equal(sent('/gform-unknown').length, 0);
});

test('Google フォーム: 「営業目的ではありません」の選択肢があれば送らない', async () => {
  const r = await sendOne(ctx, rec('/gform-decl'), profile, msg);
  assert.match(r.result, /^送れず:営業でないことの確認欄/, JSON.stringify(r).slice(0, 800)); assert.equal(sent('/gform-decl').length, 0);
});

test('Google フォーム: 同意は「同意する」・営業目的の問いは「はい」・任意のメルマガは触らない', async () => {
  const r = await sendOne(ctx, rec('/gform-agree'), profile, msg);
  assert.equal(r.result, '送信済み', JSON.stringify(r).slice(0, 1500));
  const d = sent('/gform-agree')[0].data; assert.equal(d.agree, '同意する'); assert.equal(d.sales, 'はい'); assert.equal(d.mm, '');
});

test('Google フォーム: 決められない必須の選択肢は選ばず、「送っていない」と記録する', async () => {
  const r = await sendOne(ctx, rec('/gform-unknown-radio'), profile, msg);
  assert.equal(r.result, '未送信:入力エラーの疑い', JSON.stringify(r).slice(0, 1500)); assert.equal(sent('/gform-unknown-radio').length, 0);
});

test('完了の言葉: Google の完了文は通し、入力前の案内文は通さない', () => {
  for (const t of ['回答を記録しました。', '回答が記録されました', 'Your response has been recorded.', 'お問い合わせありがとうございました']) assert.ok(DONE_RE.test(t), t);
  for (const t of ['回答を記録するため、メールアドレスを入力してください', 'Google にログインすると作業内容を保存できます', '* 必須の質問です', '録音を記録しています', 'この質問は必須です']) assert.ok(!DONE_RE.test(t), t);
});

test('Google フォーム: 規約・個人情報の確認の「はい」は選んで送る', async () => {
  await Promise.all(CONSENT_OK.map(async ([t, o], i) => {
    const r = await sendOne(ctx, rec(`/gform-c-ok${i}`), profile, msg);
    assert.equal(r.result, '送信済み', t + JSON.stringify(r).slice(0, 800)); assert.equal(sent(`/gform-c-ok${i}`)[0].data.c, o.at(-1), t);
  }));
});

test('Google フォーム: 第三者への提供・配信・関係の無い問いの「はい」は選ばず、送らない', async () => {
  await Promise.all(CONSENT_NG.map(async ([t], i) => {
    const r = await sendOne(ctx, rec(`/gform-c-ng${i}`), profile, msg);
    assert.equal(r.result, '未送信:入力エラーの疑い', t + JSON.stringify(r).slice(0, 800)); assert.equal(sent(`/gform-c-ng${i}`).length, 0, t);
  }));
});
