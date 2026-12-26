// 試験用の問い合わせフォーム（よくある型をいくつか）。送信内容はメモリに残す
import { createServer, type Server } from 'node:http';
import type { Profile, Message } from '../lib/profile.ts';

export const profile: Profile = {
  company: '株式会社テスト商事', dept: '営業部', title: '部長', sei: '山本', mei: '花子', seiKana: 'ヤマモト', meiKana: 'ハナコ',
  romaSei: 'Yamamoto', romaMei: 'Hanako', email: 'hanako@test-shoji.example', tel: '06-1234-5678', zip: '530-0001',
  pref: '大阪府', city: '大阪市北区', street: '梅田1-2-3', building: 'テストビル5F', url: 'https://test-shoji.example/',
  industry: '卸売業', other: '業務効率化のご提案',
};
export const msg: Message = {
  subject: '業務効率化のご案内（株式会社テスト商事）', pitch: '当社は受発注の自動化サービスを提供しています。\n紹介：https://test-shoji.example/p', pitchShort: '業務効率化のご提案でご連絡しました。', bookingUrl: 'https://test-shoji.example/book',
};

const page = (body: string, head = '') => `<!doctype html><html><head><meta charset="utf-8">${head}</head><body>${body}</body></html>`;

const home = (desc: string, link: string) => page(`<header><a href="${link}">お問い合わせ</a></header><p>${desc}</p>`, `<title>会社</title><meta name="description" content="${desc}">`);
const FORMS: Record<string, string> = {
  '/co1': home('大阪で機械部品の卸売を70年手がける専門商社です。全国の製造業へ部品を届けています。', '/confirm'),
  '/co2': home('愛知県で自動車部品の切削加工を行う製造業です。量産から試作まで対応しています。', '/inline'),
  '/co3': home('東京で注文住宅とリフォームを手がける工務店です。', '/ng'),
  // 入力 → 確認画面 → 完了
  '/confirm': page(`<h1>お問い合わせ</h1><form method="post" action="/confirm/check">
    <dl><dt>会社名<span>必須</span></dt><dd><input name="company" required></dd>
    <dt>お名前</dt><dd><input name="name1" placeholder="山田" required><input name="name2" placeholder="太郎" required></dd>
    <dt>フリガナ</dt><dd><input name="kana" required></dd>
    <dt>メールアドレス</dt><dd><input type="email" name="email" required></dd>
    <dt>電話番号（ハイフンなし）</dt><dd><input name="tel" required></dd>
    <dt>お問い合わせ種別</dt><dd><select name="kind" required><option value="">選択してください</option><option>製品について</option><option>その他</option></select></dd>
    <dt>お問い合わせ内容</dt><dd><textarea name="body" required></textarea></dd></dl>
    <label><input type="checkbox" name="agree" required>個人情報の取り扱いに同意する</label>
    <button type="submit">入力内容を確認する</button></form>`),
  // 同じページで送信 → 完了文を出す（Contact Form 7 風）
  '/inline': page(`<h1>お問い合わせ</h1><form id="f" class="wpcf7-form"><p><label>貴社名<input name="your-company"></label></p><p><label>ご担当者名<input name="your-name"></label></p>
    <p><label>メール<input name="your-email" type="email"></label></p><p><label>郵便番号<input name="zip"></label></p><p><label>ご住所<input name="addr"></label></p><p><label>内容<textarea name="your-message"></textarea></label></p>
    <input type="submit" value="送信"></form><div id="out"></div>
    <script>document.getElementById('f').onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target); await fetch('/inline/post', {method:'POST', body: new URLSearchParams(fd)}); e.target.style.display='none'; document.getElementById('out').innerText = 'お問い合わせありがとうございました。送信が完了しました。'; };</script>`),
  // 欄の name がすべて mailformN の表（よくある CGI のメールフォーム）。会社名・氏名をメールで埋めない
  '/mailform': page(`<h1>お問い合わせ</h1><form method="post" action="/mailform/post"><table>
    <tr><th><span>※</span>御社名</th><td><input type="text" name="mailform1"></td></tr>
    <tr><th>ご担当者様氏名</th><td><input type="text" name="mailform7"></td></tr>
    <tr><th>ご担当者様部署</th><td><input type="text" name="mailform8"></td></tr>
    <tr><th>メールアドレス</th><td><input type="text" name="mailform3"></td></tr>
    <tr><th>電話番号</th><td><input type="text" name="mailform4"></td></tr>
    <tr><th>お問い合わせ内容</th><td><textarea name="mailform5"></textarea></td></tr>
    </table><input type="submit" value="送信する"></form>`),
  // 従業員数が必須のラジオ・「営業目的の場合はチェック」の欄（12/08 レジェンダで 5000名以上・未チェックで送った型）
  '/size': page(`<h1>お問い合わせ</h1><form method="post" action="/size/post"><dl>
    <dt>会社名</dt><dd><input name="co" required></dd>
    <dt>メールアドレス</dt><dd><input type="email" name="em" required></dd>
    <dt>従業員数<span>必須</span></dt><dd><label><input type="radio" name="emp" value="a" required>50名未満</label><label><input type="radio" name="emp" value="b">50〜299名</label><label><input type="radio" name="emp" value="c">300〜999名</label><label><input type="radio" name="emp" value="d">1000〜4999名</label><label><input type="radio" name="emp" value="e">5000名以上</label></dd>
    <dt>お問い合わせ内容</dt><dd><textarea name="body" required></textarea></dd>
    <dt>営業目的の場合はチェックを入れてください</dt><dd><label><input type="checkbox" name="sales" value="1"></label></dd>
    <dt>ご用件の区分</dt><dd><label><input type="checkbox" name="sales2" value="営業目的">営業目的</label></dd>
    <dt>メールマガジン</dt><dd><label><input type="checkbox" name="mm" value="1">配信を希望する</label></dd>
    </dl><label><input type="checkbox" name="agree" required>個人情報の取り扱いに同意する</label><button type="submit">送信する</button></form>`),
  // 従業員数の選択肢が大きい順（5000名以上が先頭）。先頭を選ばず最小の区分にする（12/09 旧版で先頭を選んでいた）
  '/size-rev': page(`<h1>お問い合わせ</h1><form method="post" action="/size-rev/post"><dl>
    <dt>会社名</dt><dd><input name="co" required></dd>
    <dt>メールアドレス</dt><dd><input type="email" name="em" required></dd>
    <dt>従業員数<span>必須</span></dt><dd><label><input type="radio" name="emp" value="e" required>5000名以上</label><label><input type="radio" name="emp" value="d">1000〜4999名</label><label><input type="radio" name="emp" value="c">300〜999名</label><label><input type="radio" name="emp" value="b">50〜299名</label><label><input type="radio" name="emp" value="a">50名未満</label></dd>
    <dt>お問い合わせ内容</dt><dd><textarea name="body" required></textarea></dd>
    </dl><label><input type="checkbox" name="agree" required>個人情報の取り扱いに同意する</label><button type="submit">送信する</button></form>`),
  // 求人の職種の選択肢に「営業」がある（12/10 ファイン工業で印を付けた）。営業目的の申告ではないので触らない
  '/jobtype': page(`<h1>お問い合わせ</h1><form method="post" action="/jobtype/post"><table>
    <tr><th>会社名</th><td><input name="co" required></td></tr>
    <tr><th>メールアドレス</th><td><input type="email" name="em" required></td></tr>
    <tr><th>どの職種を希望されますか？</th><td><label><input type="checkbox" name="ty01" value="営業">営業</label><label><input type="checkbox" name="ty02" value="営業事務">営業事務</label><label><input type="checkbox" name="ty03" value="配送スタッフ">配送スタッフ</label></td></tr>
    <tr><th>お問い合わせ内容</th><td><textarea name="body" required></textarea></td></tr>
    </table><label><input type="checkbox" name="agree" required>個人情報の取り扱いに同意する</label><button type="submit">送信する</button></form>`),
  // 営業お断り
  '/ng': page(`<h1>お問い合わせ</h1><p>営業目的のお問い合わせはご遠慮ください。</p><form><input name="n"><input name="m" type="email"><textarea name="b"></textarea><button>送信</button></form>`),
  // 画像認証
  '/captcha': page(`<form><input name="captcha_code"><img src="/captcha.png"><textarea name="b"></textarea><button>送信</button></form>`),
};

// Google フォームの型: input に name も label も無く、見出しは aria-labelledby の先にある。選択肢は div[role=radio]。完了は「回答を記録しました」
const gq = (n: number, title: string, req: boolean, field: string) => `<div role="listitem" data-req="${req ? 1 : ''}"><div><div><div role="heading" aria-level="3" id="i${n}"><span>${title}</span>${req ? `<span id="r${n}" aria-label="必須の質問"> *</span>` : ''}</div></div></div><div><div><div><div><div>${field}</div><div aria-hidden="true">回答を入力</div></div></div></div></div><div role="alert" id="e${n}"></div></div>`;
const gt = (n: number, k: string) => `<input type="text" autocomplete="off" data-k="${k}" aria-labelledby="i${n} r${n}" aria-describedby="e${n}"${k === "addr" ? "" : " required"}>`;
const gr = (k: string, n: number, opts: string[], other = false) => `<div role="radiogroup" aria-labelledby="i${n} r${n}" aria-required="true" data-k="${k}">${opts.map(o => `<label><div role="radio" aria-checked="false" aria-label="${o}" data-value="${o}" tabindex="0" style="display:inline-block;width:20px;height:20px"></div><span>${o}</span></label>`).join('')}${other ? `<div><label><div role="radio" aria-checked="false" aria-label="その他:" data-value="__other_option__" tabindex="0" style="display:inline-block;width:20px;height:20px"></div><span>その他:</span></label><input type="text" aria-label="その他の回答" data-other="${k}"></div>` : ''}</div>`;
const gform = (path: string, qs: string) => page(`<h1>お問い合わせ</h1><div>* 必須の質問です</div><form onsubmit="return false">${qs}<div role="button" tabindex="0" id="go"><span>送信</span></div><div role="button" tabindex="0"><span>フォームをクリア</span></div></form>
  <script>
  document.querySelectorAll('[role=radio],[role=checkbox]').forEach(o => o.addEventListener('click', e => { e.preventDefault(); o.closest('[data-k]').querySelectorAll('[aria-checked]').forEach(x => x.setAttribute('aria-checked', String(x === o))); }));
  document.getElementById('go').onclick = async () => { const d = {}; let ng = 0;
    document.querySelectorAll('[role=listitem]').forEach(q => { const f = q.querySelector('input[data-k],textarea[data-k]'), g = q.querySelector('[role=radiogroup],[role=list]'); let v = '', k = '';
      if (g) { k = g.dataset.k; const c = g.querySelector('[aria-checked=true]'); v = c ? c.dataset.value : ''; if (v === '__other_option__') { const t = g.querySelector('[data-other]').value; v = t ? 'その他:' + t : ''; } } else { k = f.dataset.k; v = f.value; }
      d[k] = v; const bad = q.dataset.req && !v; q.querySelector('[role=alert]').innerText = bad ? 'この質問は必須です' : ''; if (bad) ng++; });
    if (ng) return; await fetch('${path}/post', { method: 'POST', body: new URLSearchParams(d) }); document.body.innerHTML = '<h1>お問い合わせ</h1><div>回答を記録しました。</div><a href="#">別の回答を送信</a>'; };
  </script>`);
const gbody = (n: number) => gq(n, 'お問い合わせ内容', true, `<textarea data-k="body" aria-labelledby="i${n} r${n}" rows="3" required></textarea>`);
// 必須の選択肢が「はい」などだけの型。[見出し, 選択肢]。OK＝選んで送る / NG＝選ばずに残す（送らない）
export const CONSENT_OK: [string, string[]][] = [['プライバシーポリシーをご確認いただきましたか？', ['はい']], ['個人情報の取り扱いに同意いただけますか', ['いいえ', 'はい']], ['利用規約をお読みになりましたか', ['確認しました']], ['個人情報保護方針の確認', ['内容を確認いたしました']], ['Do you agree to our privacy policy?', ['Yes']]];
export const CONSENT_NG: [string, string[]][] = [['個人情報を第三者へ提供することに同意しますか', ['はい', 'いいえ']], ['個人情報を利用したご案内の配信に同意しますか', ['はい']], ['弊社の製品をお使いですか', ['はい', 'いいえ']], ['プライバシーポリシーに同意しない場合は選んでください', ['はい']], ['プライバシーポリシーをご確認いただきましたか？', ['いいえ']], ['プライバシーポリシーをご確認いただきましたか？', ['はい、メルマガの配信も希望します']], ['ご来店の日時を確認しましたか', ['はい']]];
const gcheck = (t: string, o: string[]) => gq(1, '会社名', true, gt(1, 'co')) + gq(2, t, true, gr('c', 2, o).replaceAll('role="radio"', 'role="checkbox"').replace('role="radiogroup"', 'role="list"')) + gbody(3);
const GFORMS: Record<string, string> = {
  ...Object.fromEntries(([['ok', CONSENT_OK], ['ng', CONSENT_NG]] as const).flatMap(([k, l]) => l.map(([t, o], i) => [`/gform-c-${k}${i}`, gform(`/gform-c-${k}${i}`, gcheck(t, o))]))),
  '/gform': gform('/gform', gq(1, '会社名', true, gt(1, 'co')) + gq(2, 'お名前', true, gt(2, 'name')) + gq(3, 'フリガナ', true, gt(3, 'kana')) + gq(4, 'メールアドレス', true, gt(4, 'mail')) + gq(5, '電話番号', true, gt(5, 'tel')) + gq(6, 'ご住所', false, gt(6, 'addr')) + gbody(7)),
  '/gform-radio': gform('/gform-radio', gq(1, '貴社名', true, gt(1, 'co')) + gq(2, 'ご担当者名', true, gt(2, 'name')) + gq(3, 'お問い合わせ種別', true, gr('kind', 3, ['製品の購入', '採用'], true)) + gq(4, '従業員数', true, gr('emp', 4, ['1000名以上', '50〜999名', '50名未満'])) + gbody(5)),
  // 見出しから決められない必須の欄は、推測で埋めずに空のまま（送らない）
  '/gform-unknown': gform('/gform-unknown', gq(1, '会社名', true, gt(1, 'co')) + gq(2, 'ご予算', true, gt(2, 'budget')) + gbody(3)),
  // 個人情報の同意（role=checkbox）は印を付け、メルマガには付けない。営業目的かの問いには「はい」と正直に答える
  '/gform-agree': gform('/gform-agree', gq(1, '会社名', true, gt(1, 'co')) + gq(2, '個人情報の取り扱い', true, gr('agree', 2, ['同意しない', '同意する']).replaceAll('role="radio"', 'role="checkbox"').replace('role="radiogroup"', 'role="list"')) + gq(3, '営業目的のご連絡ですか？', true, gr('sales', 3, ['いいえ', 'はい'])) + gq(4, 'メールマガジン', false, gr('mm', 4, ['配信に同意する'])) + gbody(5)),
  // 必須の選択肢でも、決められないものは選ばない
  '/gform-unknown-radio': gform('/gform-unknown-radio', gq(1, '会社名', true, gt(1, 'co')) + gq(2, 'ご来店の希望店舗', true, gr('shop', 2, ['青山店', '梅田店'])) + gbody(3)),
  // 営業ではないことの申告は、Google フォームの選択肢でも送らない
  '/gform-decl': gform('/gform-decl', gq(1, '会社名', true, gt(1, 'co')) + gq(2, 'ご確認', true, gr('decl', 2, ['営業目的ではありません'])) + gbody(3)),
};

export const posts: { path: string; data: Record<string, string> }[] = [];

export function start(): Promise<{ server: Server; base: string }> {
  return new Promise(res => {
    const server = createServer((req, r) => {
      const url = new URL(req.url || '/', 'http://x');
      if (req.method === 'POST') {
        let b = ''; req.on('data', c => (b += c)); req.on('end', () => {
          const data = Object.fromEntries(new URLSearchParams(b));
          r.setHeader('content-type', 'text/html; charset=utf-8');
          if (url.pathname === '/confirm/check') {
            const hidden = Object.entries(data).map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/"/g, '&quot;')}">`).join('');
            const show = Object.entries(data).map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
            return r.end(page(`<p>入力内容をご確認ください。</p><table>${show}</table><form method="post" action="/confirm/send">${hidden}<button type="button" onclick="history.back()">戻る</button><button type="submit">送信する</button></form>`));
          }
          posts.push({ path: url.pathname, data });
          return r.end(url.pathname === '/inline/post' || url.pathname.startsWith('/gform') ? 'ok' : page('<p>送信が完了しました。ありがとうございました。</p>'));
        });
        return;
      }
      r.setHeader('content-type', 'text/html; charset=utf-8');
      r.end(FORMS[url.pathname] || GFORMS[url.pathname] || page('not found'));
    }).listen(0, () => res({ server, base: `http://127.0.0.1:${(server.address() as { port: number }).port}` }));
  });
}
