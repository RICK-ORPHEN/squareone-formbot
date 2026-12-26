// 送信の共通部品（もとは bot/sendcore.py）: ボタン探し・完了の見分け・送る直前の確認
import type { Page, Frame, ElementHandle } from 'playwright-core';

export type Target = Page | Frame;
export const pageOf = (t: Target): Page => ('page' in t && typeof (t as Frame).page === 'function' ? (t as Frame).page() : (t as Page));
export const wait = (t: Target, ms: number) => pageOf(t).waitForTimeout(ms);

export const DONE_RE = /(ありがとうございま|送信(が)?完了|受け?付け?(いた)?しました|受け付けました|送信(いた)?しました|送信されました|承りました|お問い?合わ?せを承り|完了(いた)?しました|Thank you|has been sent|successfully|回答(を|が)記録(し|され)ました|response has been recorded)/i;
export const CONFIRM_RE = /(入力内容をご確認|以下の内容で送信|送信ボタンを押して)/;
const NEXT_RE = /^(確認|入力内容を?確認|内容を?確認|確認画面へ|確認する|次へ|次に進む|送信|送信する|この内容で送信|上記の内容で送信|Submit|Send)/i;
const BACK_RE = /(戻る|もどる|修正|訂正|リセット|クリア|検索|search|キャンセル|やり直|取り?消|閉じる|ログイン|login|添付|ファイル|参照|選択|住所|郵便|削除|印刷|採用|資料|ダウンロード|メールで|フォーム$|はこちら|再送|コード|一覧|トップ|ホーム|会員|メルマガ|新規登録|×)/i;
// 第三者への提供や配信への同意を兼ねたボタンは押さない
export const CONSENT_BTN_RE = /(第(三|３|3)者|共同利用|提供|メルマガ|メールマガジン|配信|案内|お知らせ|広告|受け?取|購読).{0,12}(同意|承諾|了承|希望)|(同意|承諾|了承|希望).{0,12}(第(三|３|3)者|共同利用|メルマガ|メールマガジン|配信|広告|受け?取|購読)/;
const LOOSE_RE = /(確認|送信|次へ|進む|申し?込|登録|(上記|この|以上)の?内容で|submit|send|confirm|next|register)/i;
export const CAP_JS = "() => [...document.querySelectorAll('iframe')].some(f => /recaptcha|hcaptcha|turnstile/.test(f.src) && !/size=invisible/.test(f.src) && f.getBoundingClientRect().width > 2)";
export const NG_RE = /(営業|セールス|売り込み|勧誘|販促|広告).{0,20}(お断り|ご遠慮|控え|返信(いた)?しかね|対応(いた)?しかね|受け付けて(お)?りません|お答えできません)/;
export const NOURL_RE = /(URL|ＵＲＬ|リンク|https?).{0,14}(含め|含む|含ま|記載|入力|使用).{0,14}(できません|出来ません|ないで|不可|禁止|ご遠慮|送信され|エラー)/i;
const DECL_JS = String.raw`() => [...document.querySelectorAll('input[type=checkbox], input[type=radio], [role=checkbox], [role=radio]')].map(e => ((e.labels && e.labels[0]) ? e.labels[0].innerText : (e.getAttribute('aria-label') || '')) + ' ' + (e.value || '')).find(t => /(営業|セールス|売り込み|勧誘).{0,15}(ではありません|ではない|でない|目的ではな|に該当しません)/.test(t)) || ''`;
const LEFT_JS = "() => [...document.querySelectorAll('textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.readOnly && !e.disabled; }).length";
export const BODY_LEFT_JS = "() => [...document.querySelectorAll('textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.readOnly && !e.disabled && e.value.length > 40; }).length";
export const ERR_JS = String.raw`() => { const out = []; const seen = new Set();
  for (const e of document.querySelectorAll('[class*=error],[class*=Error],[class*=err-],[class*=invalid],[class*=alert],[class*=validat],[class*=caution],[class*=attention],.wpcf7-not-valid-tip,[role=alert]')) {
    const r = e.getBoundingClientRect(); const t = (e.innerText || '').trim().replace(/\s+/g, ' ');
    if (r.width > 2 && r.height > 2 && t && t.length <= 90 && !seen.has(t)) { seen.add(t); out.push(t); if (out.length >= 8) break; } }
  return out; }`;
export const HYPHERR_RE = /(ハイフン|ﾊｲﾌﾝ).{0,8}(なし|無|不要|除|抜|入れず)|数字のみ|半角数字(で|を|のみ)|数字で入力|must be a number/i;
export const DEHYPH_JS = "(vals) => { let n = 0; for (const e of document.querySelectorAll('input')) { if (vals.includes(e.value)) { const v = e.value.replace(/-/g, ''); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); ['input','change','blur'].forEach(ev => e.dispatchEvent(new Event(ev, {bubbles: true}))); n++; } } return n; }";

export async function ev<T = unknown>(t: Target, js: string, arg?: unknown): Promise<T> {
  // 文字列の関数を、引数つきでページの中で動かす。eval を使うとページの CSP で止まるので、関数の文字表現を差し替えて渡す
  const f = (() => undefined) as unknown as (a: unknown) => unknown;
  (f as { toString: () => string }).toString = () => js;
  return t.evaluate(f, arg) as Promise<T>;
}

export async function holdValues(t: Target): Promise<[number, number]> {
  // 入れた値が画面の仕組みに消されていないかを確かめ、消えていた欄は実際に打ち込む形で入れ直す
  let redo = 0, bad = 0;
  try {
    await wait(t, 500);
    for (const h of await t.$$('[data-fo-val]')) {
      try {
        const want = await h.getAttribute('data-fo-val');
        if (!want || (await h.inputValue()) === want) continue;
        redo++;
        if ((await h.evaluate(e => e.tagName)) === 'SELECT') {
          try { await h.selectOption(want, { timeout: 3000 }); } catch { /* 選べない */ }
          if ((await h.inputValue()) !== want) bad++;
          continue;
        }
        try { await h.fill(want, { timeout: 3000 }); } catch { /* 打ち込みで入れる */ }
        if ((await h.inputValue()) !== want) {
          await h.click({ timeout: 3000 });
          const kb = pageOf(t).keyboard;
          await kb.press('ControlOrMeta+A');
          await kb.insertText(want);
        }
        if ((await h.inputValue()) !== want) bad++;
      } catch { bad++; }
    }
  } catch { /* 読めない画面 */ }
  return [redo, bad];
}

const BTN_SEL = 'button, input[type=submit], input[type=button], input[type=image], a.btn, a.button, a[class*=btn], a[class*=Btn], a[class*=submit], a[class*=button], [role=button]';
const WIDE_SEL = BTN_SEL + ', a, [onclick], div[class*=btn], span[class*=btn], p[class*=btn], li[class*=btn], div[class*=submit], div[class*=button]';
const TEXT_JS = (e: Element) => (((e as HTMLElement).innerText || (e as HTMLInputElement).value || e.getAttribute('alt') || e.getAttribute('aria-label') || (e.querySelector('img') || ({} as HTMLImageElement)).alt || '') + '').replace(/[\s　]+/g, '');

type Cand = [ElementHandle, string];

async function cands(handles: ElementHandle[], strict = false): Promise<Cand[]> {
  const first: Cand[] = [], loose: Cand[] = [];
  for (const b of handles) {
    try {
      if (!(await b.isVisible())) continue;
      const t = await b.evaluate(TEXT_JS);
      if (!t || t.length > 24 || BACK_RE.test(t) || CONSENT_BTN_RE.test(t)) continue;
      if (NEXT_RE.test(t)) first.push([b, t]);
      else if (!strict && LOOSE_RE.test(t)) loose.push([b, t]);
    } catch { continue; }
  }
  const ja = (x: Cand) => (/[぀-ヿ一-鿿]/.test(x[1]) ? 0 : 1);
  const st = (a: Cand[]) => a.map((x, i) => [x, i] as const).sort((p, q) => ja(p[0]) - ja(q[0]) || p[1] - q[1]).map(x => x[0]);
  return [...st(first), ...st([...loose].reverse())];
}

const SIDE_JS = (e: Element) => { const f = e.closest('form'); if (!f || f.querySelector('textarea')) return false; return [...f.querySelectorAll('input')].some(i => ['text', 'email', 'search', 'tel', 'url', ''].includes((i.getAttribute('type') || '').toLowerCase()) && i.getBoundingClientRect().width > 2 && !i.readOnly); };

export async function findAllNext(t: Target, strict = false): Promise<Cand[]> {
  // 本文を入れたフォームの中 → 入力欄のない場所（確認画面）、の順に見る
  try {
    const hs = await t.$$(WIDE_SEL.split(',').map(x => 'form:has(textarea) ' + x.trim()).join(', '));
    const c = await cands(hs, strict);
    if (c.length) return c;
  } catch { /* 次へ */ }
  const main: ElementHandle[] = [];
  for (const h of await t.$$(BTN_SEL)) {
    try { if (!(await h.evaluate(SIDE_JS))) main.push(h); } catch { main.push(h); }
  }
  return cands(main, strict);
}

export async function findNext(t: Target, strict = false): Promise<[ElementHandle | null, string | null]> {
  const c = await findAllNext(t, strict);
  return c.length ? c[0] : [null, null];
}

const STATE_JS = "() => location.href + '|' + (document.body ? document.body.innerText.length : 0) + '|' + document.querySelectorAll('input,textarea,select').length";
export const BUSY_JS = "() => !!document.querySelector('form.submitting, .wpcf7-form.submitting, form[data-status=submitting]')";

export async function clickNext(t: Target): Promise<string | null> {
  // 押しても画面が何も変わらなければ、次の候補を押す（3つまで）
  const cs = await findAllNext(t);
  let done: string | null = null;
  for (const [b, txt] of cs.slice(0, 3)) {
    try {
      const before = await ev<string>(t, STATE_JS);
      await b.click({ timeout: 8000 });
      done = txt;
      await wait(t, 3000);
      if ((await ev<string>(t, STATE_JS)) !== before || (await ev<boolean>(t, BUSY_JS))) break;
    } catch {
      if (done) break;
      try { await b.evaluate(e => (e as HTMLElement).click()); done = txt; await wait(t, 3000); break; } catch { continue; }
    }
  }
  return done;
}

const TXT_JS = "() => document.body ? document.body.innerText : ''";
export const bodyText = (t: Target) => ev<string>(t, TXT_JS);

export async function precheck(t: Target): Promise<[string, string]> {
  const txt = await bodyText(t);
  const m = txt.match(NG_RE);
  if (m) return ['送れず:営業お断り(' + m[0].slice(0, 30) + ')', txt];
  const d = await ev<string>(t, DECL_JS);
  if (d) return ['送れず:営業でないことの確認欄(' + d.trim().slice(0, 30) + ')', txt];
  return ['', txt];
}

export async function isDone(t: Target, baseDone: boolean): Promise<boolean> {
  const txt = await bodyText(t);
  if (!DONE_RE.test(txt) || CONFIRM_RE.test(txt)) return false;
  if (!baseDone) return true;
  if (await ev<number>(t, LEFT_JS)) return false;
  const [b] = await findNext(t, true);
  return b === null;
}

export async function pickTarget(page: Page): Promise<Target> {
  const has = "() => [...document.querySelectorAll('textarea')].some(e => e.getBoundingClientRect().width > 2)";
  try {
    if (await ev<boolean>(page, has)) return page;
    for (const fr of page.frames()) {
      if (fr === page.mainFrame() || !fr.url().startsWith('http')) continue;
      try { if (await ev<boolean>(fr, has)) return fr; } catch { continue; }
    }
  } catch { /* ページ本体 */ }
  return page;
}

export async function alive(t: Target, page: Page): Promise<Target> {
  try { await t.evaluate('1'); return t; } catch { return page; }
}

export const RED_JS = String.raw`() => { const out = []; const seen = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (e.children.length > 2) continue;
    const t = (e.innerText || '').trim().replace(/\s+/g, ' ');
    if (!t || t.length > 80 || seen.has(t)) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const c = getComputedStyle(e).color.match(/\d+/g) || [0, 0, 0];
    const red = +c[0] > 150 && +c[1] < 90 && +c[2] < 90;
    if ((red && /入力|選択|必須|ください|ません|不正|誤|形式|全角|半角|かな|カナ/.test(t)) || /(入力|選択|チェック)して(下さい|ください)|入力されていません|選択されていません|正しく入力|形式が正しく|ではありません|できません/.test(t)) { seen.add(t); out.push(t); }
    if (out.length >= 12) break; }
  return out; }`;

// ふりがなの文字種を直す。もとは名前を直書きしていたので、入れたふりがなの一覧を引数で渡す
export const KANA_FIX_JS = String.raw`([mode, names]) => { const toH = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)); const toK = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  let n = 0; for (const e of document.querySelectorAll('input')) { const v = e.value; if (!v.trim() || !names.includes(v.replace(/[\s　]/g, ''))) continue;
    const w = (mode === 'h' ? toH(v) : toK(v)).replace(/[\s　]/g, ''); if (w === v) continue;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, w); ['input', 'change', 'blur'].forEach(ev => e.dispatchEvent(new Event(ev, {bubbles: true}))); e.setAttribute('data-fo-val', w); n++; }
  return n; }`;
export const HIRA_ERR = /ひらがな|平仮名|ふりがなを正しく/;
export const KATA_ERR = /カタカナ|片仮名|フリガナを正しく/;
export const LIMIT_ERR = /(\d{3,4})\s*(文字|字)\s*(以内|まで|以下)/;
export const INVN_JS = "() => ![...document.querySelectorAll('textarea')].some(t => t.getBoundingClientRect().height > 2) ? 0 : [...document.querySelectorAll('input,select,textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !['hidden','submit','button','image','reset'].includes(e.type) && !e.checkValidity(); }).length";
export const TELERR_RE = /(電話|郵便|TEL|tel).{0,12}(正しく|形式|誤り|不正|多すぎ|桁)/;
export const KEEPHYPH_RE = /ハイフン(で|を含め|あり|付き|をつけ|を入れ)/;
export const RELOADED_JS = "() => !document.querySelector('[data-fo-val]')";
export const CONSENT_SCROLL_JS = String.raw`() => { let n = 0; for (const e of document.querySelectorAll('div,section,p,ul,ol,dl,textarea,iframe')) {
    if (e.tagName === 'TEXTAREA' && !e.readOnly) continue;
    const st = getComputedStyle(e); if (!/(auto|scroll)/.test(st.overflowY) || e.scrollHeight <= e.clientHeight + 10 || e.clientHeight < 30) continue;
    if (!/個人情報|プライバシー|privacy|規約|同意|取り扱い|取扱/i.test((e.innerText || e.value || '').slice(0, 400) + ' ' + e.className)) continue;
    e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll', {bubbles: true})); n++; }
  return n; }`;
export const STILL_INPUT_JS = "() => [...document.querySelectorAll('textarea')].some(e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.readOnly && !e.disabled; })";
export const SRVFAIL_RE = /送信に失敗しました|送信できませんでした|failed to send|There was an error trying to send/;
export const ERRWORD_RE = /この質問は必須です|(して|入力|選択|チェック)(下さい|ください)|されていません|ません|不正|誤り|正しく|エラー|error|invalid|必須項目/;
export const SHOWN_JS = "(k) => (document.body ? document.body.innerText : '').includes(k)";
export const MODAL_MARK_JS = String.raw`(k) => { const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const txt = e => ((e.innerText || e.value || e.getAttribute('aria-label') || '') + '').trim();
  const bs = [...document.querySelectorAll('button,input[type=submit],input[type=button],a,[role=button]')].filter(e => vis(e) && /送信|send|submit|この内容で|上記の内容で|確定/i.test(txt(e)) && !/戻る|修正|キャンセル|back|cancel|閉じる|検索/i.test(txt(e)));
  for (const b of bs) { let a = b.parentElement; for (let i = 0; i < 8 && a && a !== document.body; i++, a = a.parentElement) {
      if ((a.innerText || '').includes(k) && ![...a.querySelectorAll('textarea')].some(t => vis(t) && !t.readOnly)) { b.setAttribute('data-fo-send', '1'); return txt(b).slice(0, 30); } } }
  return null; }`;

export async function settle(t: Target, limit = 15000): Promise<number> {
  // 押したあと、フォームが「送信処理中」の表示のあいだは待つ
  let waited = 0;
  try { while (waited < limit && (await ev<boolean>(t, BUSY_JS))) { await wait(t, 1000); waited += 1000; } } catch { /* 画面が変わった */ }
  return waited;
}

const COMBO_MARK_JS = String.raw`() => { const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const out = []; let i = 0;
  for (const e of document.querySelectorAll('[role=combobox],[aria-haspopup=listbox],input[readonly][placeholder*="選択"],input[placeholder="選択してください"]')) {
    if (!vis(e) || e.tagName === 'SELECT') continue;
    const v = (e.value || e.innerText || '').trim(); if (v && !/選択|select/i.test(v)) continue;
    let row = e, t = '', req = !!e.getAttribute('aria-required');
    for (let k = 0; k < 6 && row && row.parentElement; k++) { row = row.parentElement; if (/required|必須/i.test(row.className || '')) req = true; const tx = (row.innerText || '').trim(); if (tx.length > 4 && !t) t = tx.slice(0, 80); if (/必須|※|[*＊]/.test(tx.slice(0, 60))) { req = true; break; } }
    if (!req) continue;
    e.setAttribute('data-fo-combo', String(i)); out.push(t.replace(/\s+/g, ' ').slice(0, 30)); i++; }
  return out; }`;
const COMBO_OPT_JS = String.raw`() => { const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  let os = [...document.querySelectorAll('[role=option],[role=listbox] li,[class*=option],[class*=Option],[class*=menu] li,[class*=dropdown] li,[class*=list-item]')].filter(o => vis(o) && (o.innerText || '').trim() && (o.innerText || '').trim().length < 60 && o.children.length <= 3);
  if (!os.length) return null;
  const real = os.filter(o => !/選択してください|^-+$/.test(o.innerText.trim()));
  const n1 = o => { const m = (o.innerText || '').replace(/,/g, '').match(/\d+/); return m ? +m[0] : Infinity; }; /* fo-size: 従業員数などの規模の一覧は最小の区分（最後の選択肢にしない） */ const sz = real.filter(o => /\d\s*(名|人)/.test(o.innerText)).length >= 3 ? real.reduce((a, o) => n1(o) < n1(a) ? o : a, real[0]) : null;
  const o = sz || real.find(o => /^\s*その他|上記以外/.test(o.innerText)) || real.find(o => /その他/.test(o.innerText)) || real.find(o => /全般|一般/.test(o.innerText)) || (real.some(o => /同意|承諾|了承|agree|accept|配信|購読|受け?取|^\s*希望(する|します|しない)|^\s*(はい|いいえ|yes|no)(?![a-zぁ-ん])/i.test(o.innerText)) ? real.find(o => /希望しない|不要/.test(o.innerText)) : real[real.length - 1]);   /* 同意・受け取りの一覧では、最後の選択肢を選ばない */
  if (!o) return null; o.setAttribute('data-fo-opt', '1'); return o.innerText.trim().slice(0, 30); }`;

export async function fillCombos(t: Target): Promise<string[]> {
  const done: string[] = [];
  let labels: string[];
  try { labels = await ev<string[]>(t, COMBO_MARK_JS); } catch { return done; }
  const pg = pageOf(t);
  for (const [i, lb] of labels.slice(0, 4).entries()) {
    try {
      await t.click(`[data-fo-combo="${i}"]`, { timeout: 4000 });
      await pg.waitForTimeout(700);
      const o = await ev<string | null>(t, COMBO_OPT_JS);
      if (o) {
        await t.click('[data-fo-opt="1"]', { timeout: 4000 });
        await ev(t, "() => document.querySelectorAll('[data-fo-opt]').forEach(e => e.removeAttribute('data-fo-opt'))");
        done.push(lb + '=' + o);
      } else await pg.keyboard.press('Escape');
    } catch { /* 次の欄 */ }
  }
  return done;
}
