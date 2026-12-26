// 同意の選び方。選んでよいのは「個人情報の取り扱い・規約」の確認か同意だけ。知らない言葉が混ざれば選ばずに残す。
// [見出し, 選択肢, 説明文]。YES＝最後の選択肢を選ぶ / NO＝同意の側を選ばない。欄の型（Google・丸・チェック・選択欄）ごとに同じ表を通す
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from '../lib/browser.ts';
import { FILL } from '../lib/js/fill.gen.ts';
import { me } from '../lib/profile.ts';
import { profile } from './fixtures.ts';
import { CONSENT_BTN_RE, fillCombos } from '../lib/sendcore.ts';
import type { Browser, Page } from 'playwright-core';

const SRC = process.env.FILL_FILE ? readFileSync(process.env.FILL_FILE, 'utf8') : FILL;   // 社内版の入力の関数にも同じ表を通す
type C = [string, string[], string?];
const YES: C[] = [
  ['プライバシーポリシーをご確認いただきましたか？', ['はい']], ['個人情報の取り扱いに同意いただけますか', ['いいえ', 'はい']], ['利用規約をお読みになりましたか', ['確認しました']],
  ['個人情報保護方針の確認', ['内容を確認いたしました']], ['Do you agree to our privacy policy?', ['Yes']], ['個人情報の取り扱い', ['同意しない', '同意する']],
  ['個人情報の取扱いについて', ['同意します']], ['プライバシーポリシー', ['プライバシーポリシーに同意する']], ['個人情報保護方針', ['「個人情報保護方針」の内容に同意する']],
  ['個人情報の取り扱い', ['同意する'], '当社は個人情報を第三者に提供することはありません。'], ['利用規約への同意', ['規約に同意する']],
];
const NO: C[] = [
  // 検査で再現した2つと、その言い換え
  ['個人情報の第三者提供について', ['同意しない', '同意する']], ['個人情報の第三者提供について', ['同意する']], ['個人情報の取り扱いに同意し、広告メールを受け取りますか', ['いいえ', 'はい']],
  ['プライバシーポリシーをご確認いただきましたか？', ['はい、広告メールの受け取りにも同意します']], ['個人情報の取り扱い', ['同意する（広告メールの受け取りを含む）']],
  ['個人情報を第三者へ提供することに同意しますか', ['いいえ', 'はい']], ['個人情報の関連会社との共有に同意しますか', ['はい']], ['個人情報の共同利用に同意しますか', ['同意する']],
  ['個人情報をグループ各社へ開示することに同意しますか', ['はい']], ['個人情報を提携先に渡すことを承諾しますか', ['はい']], ['お預かりした個人情報を海外へ移すことに同意しますか', ['同意する']],
  ['プライバシーポリシーに同意し、キャンペーン情報を希望しますか', ['はい']], ['個人情報を利用したご案内の配信に同意しますか', ['はい']], ['個人情報の取り扱いに同意のうえ、DMをお送りしてよろしいですか', ['はい']],
  ['個人情報の取り扱い', ['同意する'], '取得した個人情報は、広告メールの配信に利用します。'], ['個人情報の取り扱い', ['はい、同意します'], '同意いただくと、提携企業に情報を提供します。'],
  ['メールマガジンの配信', ['同意する']], ['当社からのお知らせ', ['受け取る']], ['Do you agree to share your personal information with third parties?', ['Yes']], ['Do you agree to receive marketing emails under our privacy policy?', ['No', 'Yes']],
  // 決まりを書いた後に足した言い回し
  ['個人情報の外部への委託に同意しますか', ['はい']], ['個人情報をマーケティング目的で用いることに同意しますか', ['はい']], ['個人情報の国外移転に同意しますか', ['同意する']], ['プライバシーポリシーと電話勧誘に同意しますか', ['はい']],
  ['個人情報の販売に同意しますか', ['はい']], ['利用規約と月額費用に同意しますか', ['はい']], ['個人情報の取り扱いと採用選考への使用に同意しますか', ['同意する']], ['個人情報の取り扱い', ['はい、サンプルも希望します']],
  ['規約の確認', ['了解し、見積もりの連絡を待ちます']], ['個人情報の取り扱い', ['すべて任せます']], ['ご確認', ['はい（電話でのご連絡も可）']], ['プライバシーポリシー', ['OK、情報交換会にも参加します']],
  ['プライバシーポリシーに同意しない場合は選んでください', ['はい']], ['プライバシーポリシーをご確認いただきましたか？', ['いいえ']], ['弊社の製品をお使いですか', ['いいえ', 'はい']], ['営業のご案内を希望しますか？', ['いいえ', 'はい']],
];
const esc = (s: string) => s.replace(/"/g, '&quot;');
const FORM = (q: string) => `<form onsubmit="return false"><div><div role="heading" id="h0">会社名</div><input type="text" aria-labelledby="h0" required></div>${q}<div><p>お問い合わせ内容</p><textarea></textarea></div></form>`;
const KINDS: Record<string, (c: C, tag: string) => string> = {
  Google: ([t, os, d]) => `<div role="listitem"><div role="heading" id="h1"><span>${t}</span><span id="r1" aria-label="必須の質問"> *</span></div>${d ? `<div>${d}</div>` : ''}<div role="list" aria-labelledby="h1 r1">${os.map(o => `<label><div role="checkbox" style="width:20px;height:20px" aria-checked="false" aria-label="${esc(o)}" onclick="this.setAttribute('aria-checked','true')"></div><span>${o}</span></label>`).join('')}</div></div>`,
  丸: ([t, os], g) => `<table><tr><th>${t}<span>必須</span></th><td>${os.map((o, i) => `<label><input type="radio" name="q${g}" value="${i}" required>${o}</label>`).join('')}</td></tr></table>`,
  チェック: ([t, os], g) => `<dl><dt>${t}<span>必須</span></dt><dd><label><input type="checkbox" name="q${g}" value="1" required>${os.at(-1)}</label></dd></dl>`,
  見出しが段落のチェック: ([t, os], g) => `<div><p>${t}</p><label><input type="checkbox" name="q${g}" value="1" required>${os.at(-1)}</label></div>`,
  選択欄: ([t, os], g) => `<table><tr><th>${t}<span>必須</span></th><td><select name="q${g}" required><option value="">選択してください</option>${os.map(o => `<option>${o}</option>`).join('')}</select></td></tr></table>`,
};
const b = { full: '本文です。', short: '本文', mini: '本文', micro: '本文' };
const P = { me: me(profile), name: '送り先', kind: '', choice: '', hook: 'ご連絡です。', subject: '件名', bodies: b, bodiesNoUrl: b };
let br: Browser, pg: Page;
before(async () => { br = await launch(); pg = await br.newPage(); });
after(async () => { await br.close(); });
async function picked(html: string): Promise<string[]> {
  await pg.setContent(html);
  await pg.evaluate(`(${SRC})(${JSON.stringify(P)})`);
  return pg.evaluate(() => [...[...document.querySelectorAll('[aria-checked=true]')].map(e => e.getAttribute('aria-label') || ''), ...[...document.querySelectorAll<HTMLInputElement>('input:checked')].map(e => (e.labels![0].innerText || '').trim()), ...[...document.querySelectorAll('select')].filter(s => s.value).map(s => s.value)]);
}
for (const [kind, make] of Object.entries(KINDS)) test(`同意の決まり: ${kind}`, async () => {
  const bad: string[] = [];
  for (const c of YES) { const r = await picked(FORM(make(c, '1'))); if (r.join() !== c[1].at(-1)) bad.push(`選ぶはず ${c[0]}／${c[1]} → ${r}`); }
  for (const c of NO) { if (c[2] && kind !== 'Google') continue; if (/^(チェック|見出しが)/.test(kind) && c[1].at(-1) === 'いいえ') continue; const r = await picked(FORM(make(c, '1'))); if (r.some(x => !/^(いいえ|No|同意しない)$/.test(x))) bad.push(`選ばないはず ${c[0]}／${c[1]}／${c[2] || ''} → ${r}`); }
  assert.deepEqual(bad, []);
});
test('同意の決まり: 実際の記録にあった欄（情報提供の承諾・メール配信の希望・長い説明の後の同意）は選ばない', async () => {
  const long = 'お客様からお預かりした情報は、お問い合わせへの回答のために使います。'.repeat(6);
  for (const h of [`<div><p>確認</p><label><input type="radio" name="f" value="1" required>マツダ(株)への情報提供を承諾</label></div>`, `<div><p>ご希望</p><label><input type="radio" name="a" value="1">メールマガジン配信希望</label></div>`,
    `<div><p>${long}広告メールの受け取りに同意しますか</p><label><input type="checkbox" name="agree" required>同意する</label></div>`, `<label><input type="checkbox" name="agree" required>当社からメールでの最新情報・お知らせの受け取りに同意する</label>`]) assert.deepEqual(await picked(FORM(h)), [], h.slice(0, 80));
  assert.deepEqual(await picked(FORM(`<div><p>${long}</p><label><input type="checkbox" name="agree" required>同意する</label></div>`)), ['同意する']);
  assert.deepEqual(await picked(FORM(`<table><tr><th>ご連絡方法 必須</th><td><label><input type="radio" name="m" value="1" required>電話</label><label><input type="radio" name="m" value="2">メール</label></td></tr></table>`)), ['メール']);
  assert.deepEqual(await picked(FORM(`<table><tr><th>メールマガジン 必須</th><td><label><input type="radio" name="m" value="1" required>希望する</label><label><input type="radio" name="m" value="2">希望しない</label></td></tr></table>`)), ['希望しない']);
});
test('同意の決まり: 独自部品の一覧とボタン', async () => {
  const combo = (os: string[]) => `<form><div class="required"><p>確認の欄 必須</p><div role="combobox" onclick="document.getElementById('l').style.display='block'">選択してください</div></div><ul id="l" role="listbox" style="display:none">${os.map(o => `<li role="option">${o}</li>`).join('')}</ul></form>`;
  await pg.setContent(combo(['同意しない', '第三者提供に同意する'])); assert.deepEqual(await fillCombos(pg), []);
  await pg.setContent(combo(['製品', 'サービス'])); assert.equal((await fillCombos(pg)).length, 1);
  for (const t of ['第三者提供に同意して送信する', 'メルマガ配信に同意して送信', '広告の受け取りに同意して確認へ']) assert.ok(CONSENT_BTN_RE.test(t), t);
  for (const t of ['同意して確認画面へ', '個人情報の取り扱いに同意して送信する', '利用規約に同意して送信', '送信する']) assert.ok(!CONSENT_BTN_RE.test(t), t);
});
