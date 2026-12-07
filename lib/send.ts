// 1社のフォームに入力し、確認→送信→完了表示までを確かめる（もとは bot/send.py の send_one）
import type { BrowserContext } from 'playwright-core';
import * as S from './sendcore.ts';
import { bodies, me, type Profile, type Message } from './profile.ts';

import { FILL } from './js/fill.gen.ts';

export type SendRec = { id: string; name: string; form_url: string; hook: string; choice?: string };
export type SendResult = {
  result: string; clicked?: boolean; fill_log?: string; frame_url?: string; nourl?: boolean; refilled?: number; not_held?: number;
  step_clicks?: number; modal?: string; fixed?: string[]; dehyphen?: number; dialogs?: string[]; errors?: string[]; red?: string[];
  next_button?: string | null; shots?: { input?: string; result?: string };
};

// 送れたかがはっきりしない結果か（二度と送らない）
export const settled = (r: SendResult) => r.result === '送信済み' || r.result.startsWith('送れず') || r.result.startsWith('要確認') || !!r.clicked;

export async function sendOne(ctx: BrowserContext, rec: SendRec, profile: Profile, msg: Message, opts: { dry?: boolean; shots?: boolean } = {}): Promise<SendResult> {
  const page = await ctx.newPage();
  const dialogs: string[] = [];
  // 「送信してよろしいですか？」などは OK で閉じる。何もしないと自動でキャンセルになり、送信が取り消される
  page.on('dialog', async d => { dialogs.push(d.message().slice(0, 120)); try { await d.accept(); } catch { /* 閉じ済み */ } });
  const res: SendResult = { result: '' };
  const M = me(profile);
  const shot = async () => opts.shots ? (await page.screenshot({ fullPage: true, type: 'jpeg', quality: 50 }).catch(() => null))?.toString('base64') : undefined;
  try {
    await page.goto(rec.form_url, { timeout: 25000, waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1800);
    let [stop, txt0] = await S.precheck(page);
    if (stop) return { ...res, result: stop };
    let baseDone = S.DONE_RE.test(txt0);
    try { await page.waitForSelector('textarea', { state: 'visible', timeout: 6000 }); } catch { /* あとから描かれないフォーム */ }
    let tg = await S.pickTarget(page);
    if (tg !== page) {
      res.frame_url = (tg as import('playwright-core').Frame).url();
      const [st2, txtf] = await S.precheck(tg);
      if (st2) return { ...res, result: st2 };
      txt0 = txt0 + '\n' + txtf; baseDone = S.DONE_RE.test(txt0);
    }
    let nourl = S.NOURL_RE.test(txt0);
    const arg: Record<string, unknown> = {
      me: M, name: rec.name, hook: rec.hook, choice: rec.choice || '', subject: msg.subject, nourl,
      bodies: bodies(profile, msg, rec.name, rec.hook, false), bodiesNoUrl: bodies(profile, msg, rec.name, rec.hook, true),
    };
    try { if (await S.ev<number>(tg, S.CONSENT_SCROLL_JS)) await page.waitForTimeout(800); } catch { /* 同意枠なし */ }
    let log = await S.ev<string>(tg, FILL, arg);
    await page.waitForTimeout(500);
    const log2 = await S.ev<string>(tg, FILL, arg);   // 「法人」を選ぶと使えるようになる欄などのため、もう一度入れる
    if (log2.split('<=').length > log.split('<=').length) log = log2;
    const cb = await S.fillCombos(tg);
    if (cb.length) log += '\nCOMBO ' + cb.join(' / ');
    if (log.includes('SEL??')) { await page.waitForTimeout(1500); log = await S.ev<string>(tg, FILL, arg); }
    res.fill_log = log.slice(0, 1500);
    if (nourl) res.nourl = true;
    const [redo, bad] = await S.holdValues(tg);
    if (redo) { res.refilled = redo; res.not_held = bad; }
    if (log.startsWith('VISIBLE_CAPTCHA=true')) return { ...res, result: '送れず:画像認証' };
    if (log.includes('BODY_TOO_LONG')) return { ...res, result: '送れず:本文の字数制限が短すぎる' };
    if (!log.includes('<=BODY')) return { ...res, result: '未送信:本文欄なし' };
    if (opts.dry) {
      const [, nb] = await S.findNext(tg);
      return { ...res, next_button: nb, result: nb ? 'dry-run:入力のみ' : 'dry-run:押せるボタンなし', shots: { input: await shot() } };
    }
    res.shots = { input: await shot() };
    let kmode: 'h' | 'k' | null = null;
    let amb = false;
    const kanaNames = [M.KN0, M.HN0, M.seiK, M.meiK, M.seiH, M.meiH];
    for (let step = 0; step < 4; step++) {   // 確認→送信の2回に、エラーを直して押し直す分を足す
      const beforeTxt = await S.bodyText(tg); const wasInput = await S.ev<boolean>(tg, S.STILL_INPUT_JS); const wasShown = await S.ev<boolean>(tg, S.SHOWN_JS, M.email);
      const t = await S.clickNext(tg);
      if (!t) break;
      res.clicked = true;
      await page.waitForTimeout(3500);
      tg = await S.alive(tg, page);
      await S.settle(tg);
      if (await S.ev<boolean>(tg, S.CAP_JS)) { res.result = '送れず:確認画面で画像認証'; break; }
      if (await S.isDone(tg, baseDone)) { res.result = '送信済み'; res.step_clicks = step + 1; break; }
      if (!(await S.ev<boolean>(tg, S.STILL_INPUT_JS))) {
        if (wasInput || (await S.bodyText(tg)) === beforeTxt) continue;   // 確認画面に進んだ → 次のボタン（送信）を押す
        amb = true; break;   // 確認画面で送信を押したあと、完了とは読めない画面 → 押し直さない
      }
      if (!wasShown && (await S.ev<boolean>(tg, S.SHOWN_JS, M.email))) {
        // 入力画面の上に確認画面が重ねて出た → その中の「送信」を1回だけ押す
        const bt = await S.ev<string | null>(tg, S.MODAL_MARK_JS, M.email);
        if (bt) {
          res.modal = bt;
          try { await tg.click('[data-fo-send="1"]', { timeout: 8000 }); } catch { try { await S.ev(tg, "() => document.querySelector('[data-fo-send=\"1\"]').click()"); } catch { /* 押せない */ } }
          await page.waitForTimeout(4000); tg = await S.alive(tg, page); await S.settle(tg);
          if (await S.ev<boolean>(tg, S.CAP_JS)) { res.result = '送れず:確認画面で画像認証'; break; }
          if (await S.isDone(tg, baseDone)) { res.result = '送信済み'; res.step_clicks = step + 2; break; }
        }
        amb = true; break;
      }
      // 入力画面に残っている。押し直してよいのは「送られていないことがはっきりしている」ときだけ（二重送信を防ぐ）
      const bodyTxt = await S.bodyText(tg);
      let et: string;
      try { et = [...(await S.ev<string[]>(tg, S.ERR_JS)), ...(await S.ev<string[]>(tg, S.RED_JS)), ...dialogs].join(' '); } catch { et = dialogs.join(' '); }
      if (!nourl && S.NOURL_RE.test(bodyTxt) && (await S.ev<number>(tg, S.BODY_LEFT_JS))) {
        nourl = true; arg.nourl = true; res.nourl = true;
        await S.ev(tg, FILL, arg); await S.holdValues(tg);
        continue;
      }
      if (S.ERRWORD_RE.test(et) || (await S.ev<number>(tg, S.INVN_JS))) {
        if (step >= 3) break;
        const fx: string[] = [];
        if (await S.ev<boolean>(tg, S.RELOADED_JS)) { await S.ev(tg, FILL, arg); await S.holdValues(tg); fx.push('入れ直し'); }
        const m = et.match(S.LIMIT_ERR);
        if (m && Number(m[1]) < 1200 && arg.limit !== Number(m[1])) { arg.limit = Number(m[1]); await S.ev(tg, FILL, arg); await S.holdValues(tg); fx.push('本文' + m[1] + '字'); }
        if (S.HIRA_ERR.test(et)) kmode = 'h'; else if (S.KATA_ERR.test(et)) kmode = 'k';
        if (kmode && (await S.ev<number>(tg, S.KANA_FIX_JS, [kmode, kanaNames]))) fx.push(kmode === 'h' ? 'ひらがな' : 'カタカナ');
        if ((res.dehyphen || S.HYPHERR_RE.test(bodyTxt) || S.TELERR_RE.test(et)) && !S.KEEPHYPH_RE.test(et)) {
          const n = await S.ev<number>(tg, S.DEHYPH_JS, [M.tel, M.zip]);
          if (n) { res.dehyphen = n; fx.push('ハイフンなし'); }
        }
        if (fx.length) res.fixed = [...(res.fixed || []), ...fx];
        else if (step >= 1) break;
        continue;
      }
      if ((await S.ev<number>(tg, S.BODY_LEFT_JS)) && bodyTxt === beforeTxt) continue;   // ボタンが効いていない → 送られていないので押し直す
      amb = true; break;
    }
    if (dialogs.length) res.dialogs = dialogs;
    if (!res.result) {
      try { res.errors = await S.ev<string[]>(tg, S.ERR_JS); } catch { /* 読めない */ }
      try { res.red = await S.ev<string[]>(tg, S.RED_JS); } catch { /* 読めない */ }
      const bodyNow = await S.bodyText(tg);
      const errAll = [...(res.errors || []), ...(res.red || [])].join(' ');
      if (nourl && S.NOURL_RE.test(bodyNow) && (await S.ev<number>(tg, S.BODY_LEFT_JS))) res.result = '送れず:URLなしの本文でも受け付けないフォーム';
      else if (!res.clicked) res.result = '未送信:押せるボタンなし';
      else if (S.SRVFAIL_RE.test(bodyNow)) res.result = '送れず:相手側で送信を受け付けない';
      else if (amb && !S.ERRWORD_RE.test(errAll) && !(await S.ev<number>(tg, S.INVN_JS))) res.result = '要確認:完了表示なし';
      else if ((await S.ev<number>(tg, S.BODY_LEFT_JS)) || (await S.ev<number>(tg, S.INVN_JS)) || ((await S.ev<boolean>(tg, S.STILL_INPUT_JS)) && S.ERRWORD_RE.test(errAll))) res.result = '未送信:入力エラーの疑い';
      else if ((await S.findNext(tg))[0] && bodyNow.includes(M.email)) res.result = '未送信:確認画面で止まった';
      else res.result = '要確認:完了表示なし';
    }
    res.shots = { ...res.shots, result: await shot() };
  } catch (e) {
    res.result = 'エラー:' + ((e as Error).name || 'Error');
  } finally {
    await Promise.race([page.close().catch(() => undefined), new Promise(r => setTimeout(r, 5000))]);
  }
  return res;
}

// 1社5分で打ち切る。押したかどうか分からないので「要確認」にして二度と送らない
export async function sendWithTimeout(ctx: BrowserContext, rec: SendRec, profile: Profile, msg: Message, opts: { dry?: boolean; shots?: boolean; ms?: number } = {}): Promise<SendResult> {
  let timer: NodeJS.Timeout | undefined;
  const to = new Promise<SendResult>(r => { timer = setTimeout(() => r({ result: '要確認:5分で打ち切り', clicked: true }), opts.ms ?? 300000); });
  try { return await Promise.race([sendOne(ctx, rec, profile, msg, opts), to]); } finally { clearTimeout(timer); }
}
