// フォーム探索（もとは bot/crawl.py と context.py）: 会社のURLから問い合わせフォームを探し、
// 画像認証・営業お断り・サイトの説明・フォームの見出しと選択肢を記録する。送信はしない
import type { BrowserContext, Page } from 'playwright-core';
import { ev, type Target } from './sendcore.ts';

export const NG = /(営業|セールス|売り込み|勧誘|販促|広告).{0,20}(お断り|ご遠慮|控え|返信(いた)?しかね|対応(いた)?しかね|受け付けて(お)?りません|お答えできません)/;
const CONTACT = /(お問い?合わ?せ|お問合せ|問い合わせ|contact|inquiry|toiawase|form)/i;
const SKIP = /(recruit|採用|ir\/|investor|privacy|faq|mailto:|tel:|\.pdf$|\.zip$|\.docx?$|\.xlsx?$|javascript:)/i;
const HUB = /(その他|一般|全般|総合|会社|企業|法人|サービス|事業|ご相談|ご提案|お問い?合わ?せ|form|inquiry|contact)/i;
const FORM_HOST = /(smp\.ne\.jp|spiral-site\.com|area\d*\.smp|form\.run|formzu\.net|tayori\.com|hsforms\.com|hubspot|kintoneapp\.com|form\.k3r\.jp|secure-link\.jp|f-form\.jp|form-mailer\.jp|docs\.google\.com\/forms|pardot|msgs\.jp|swcms\.net|formrun|bownow|satori\.site|synergy)/i;
const EXT_FORM = /(^|[/_.=-])(web)?(form|forms|contact|inquiry|toiawase)([/_.?=-]|$)/i;
const SOCIAL = /\/\/([^/]*\.)?(linkedin\.com|facebook\.com|twitter\.com|x\.com|instagram\.com|youtube\.com|youtu\.be|line\.me|tiktok\.com|note\.com|google\.com\/maps|maps\.google|apple\.com|play\.google\.com)/i;
const MAX_PAGES = 18;
const SCORE_JS = "() => { const t = document.querySelectorAll('textarea').length; const i = [...document.querySelectorAll('input')].filter(e => ['text','email','tel'].includes(e.type)).length; return t * 5 + i; }";
const LINKS_JS = "() => [...document.querySelectorAll('a[href]')].map(a => [(a.innerText || a.getAttribute('aria-label') || (a.querySelector('img') || {}).alt || '').trim().slice(0,40), typeof a.href === 'string' ? a.href : ((a.href && a.href.baseVal) || '')])";
const CAP_JS = "() => { const vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; }; return [...document.querySelectorAll('iframe')].some(f => /recaptcha|hcaptcha|turnstile/.test(f.src) && !/size=invisible/.test(f.src) && vis(f)) || !!document.querySelector('img[src*=\"captcha\" i], input[name*=\"captcha\" i]'); }";
const CTX_JS = String.raw`() => {
 const t = s => (s||'').replace(/\s+/g,' ').trim();
 const hs = [...document.querySelectorAll('h1,h2,h3,legend')].map(e => t(e.innerText)).filter(Boolean).slice(0,8);
 const opts = [...document.querySelectorAll('select option, input[type=radio], input[type=checkbox]')].map(e => t(e.tagName==='OPTION' ? e.text : ((e.labels&&e.labels[0]) ? e.labels[0].innerText : e.value))).filter(x => x && x.length < 40).slice(0,30);
 const labs = [...document.querySelectorAll('label, th, dt')].map(e => t(e.innerText)).filter(x => x && x.length < 30).slice(0,25);
 const f = document.querySelector('form'); let pre = '';
 if (f) { const r = document.body.innerText; const i = r.indexOf((f.innerText||'').slice(0,20)); pre = t(r.slice(Math.max(0,i-400), i)); }
 return {title: document.title, heads: hs, options: opts, labels: labs, pre: pre.slice(-400)};
}`;

export type FormCtx = { title: string; heads: string[]; options: string[]; labels: string[]; pre: string } | { error: string };
export type CrawlRec = { url: string; form_url: string; frame_url: string; captcha: string; ng: string; site_text: string; status: string; ctx?: FormCtx };

const host = (u: string) => { try { const h = new URL(u).hostname.toLowerCase(); return h.startsWith('www.') ? h.slice(4) : h; } catch { return ''; } };
export function site(u: string) {
  const p = host(u).split('.');
  const n = p.length >= 3 && p[p.length - 1] === 'jp' && ['co', 'or', 'ne', 'ac', 'go', 'gr', 'ed', 'lg'].includes(p[p.length - 2]) ? 3 : 2;
  return p.slice(-n).join('.');
}
const swap = (u: string) => (u.startsWith('http://') ? 'https://' + u.slice(7) : u.startsWith('https://') ? 'http://' + u.slice(8) : u);

async function openPage(page: Page, url: string, timeout = 20000, waitMs = 1200) {
  for (const [u, to] of [[url, timeout], [swap(url), 10000]] as const) {
    try { await page.goto(u, { timeout: to, waitUntil: 'domcontentloaded' }); await page.waitForTimeout(waitMs); return true; }
    catch { try { await page.goto('about:blank', { timeout: 3000 }); } catch { /* 次へ */ } }
  }
  return false;
}

async function formScore(page: Page): Promise<[number, string, string]> {
  let best: [number, string, string] = [await ev<number>(page, SCORE_JS), page.url(), ''];
  for (const fr of page.frames()) {
    if (fr === page.mainFrame() || !fr.url().startsWith('http')) continue;
    try { const s = await ev<number>(fr, SCORE_JS); if (s > best[0]) best = [s, page.url(), fr.url()]; } catch { /* 読めない */ }
  }
  return best;
}

export async function probe(ctx: BrowserContext, url: string): Promise<CrawlRec> {
  const rec: CrawlRec = { url, form_url: '', frame_url: '', captcha: '', ng: '', site_text: '', status: '' };
  const page = await ctx.newPage();
  try {
    if (!(await openPage(page, url, 25000, 1500))) {
      const u = new URL(url); const origin = `${u.protocol}//${u.host}/`;
      if (origin.replace(/\/$/, '') === url.replace(/\/$/, '') || !(await openPage(page, origin, 25000, 1500))) { rec.status = 'エラー:開けない'; return rec; }
    }
    const title = await page.title();
    const desc = await ev<string>(page, "() => (document.querySelector('meta[name=description]')||{}).content || ''");
    const body = await ev<string>(page, "() => document.body ? document.body.innerText.slice(0, 2500) : ''");
    rec.site_text = (title + ' / ' + desc + ' / ' + body.replace(/\s+/g, ' ')).slice(0, 2000);
    const home = site(page.url());
    const base = new URL(page.url()).origin;
    const seen: string[] = []; let visited = 0; let best: [number, string, string] = [0, '', '']; let ng = '';
    const pick = (links: [string, string][], pat: RegExp) => {
      const out: string[] = [];
      for (const [text, h0] of links) {
        const href = h0.split('#')[0];
        if (!href.startsWith('http') || SKIP.test(href) || SOCIAL.test(href)) continue;
        if (site(href) !== home && !FORM_HOST.test(href) && !EXT_FORM.test(href)) continue;
        if ((pat.test(text) || CONTACT.test(href)) && !seen.includes(href) && !out.includes(href)) out.push(href);
      }
      return out;
    };
    const visit = async (u: string): Promise<string[]> => {
      if (visited >= MAX_PAGES || !(await openPage(page, u))) return [];
      visited++;
      const s = await formScore(page);
      try { const m = (await ev<string>(page, "() => document.body ? document.body.innerText : ''")).match(NG); if (m && !ng) ng = m[0]; } catch { /* 読めない */ }
      if (s[0] > best[0]) best = s;
      return s[0] < 6 ? pick(await ev<[string, string][]>(page, LINKS_JS), HUB) : [];
    };
    const search = async (start: string[]) => {
      let level = start;
      for (let depth = 0; depth < 3; depth++) {
        const nxt: string[] = [];
        for (const c of level.slice(0, depth === 0 ? 9 : 6)) {
          if (best[0] >= 8 || visited >= MAX_PAGES) return;
          if (seen.includes(c)) continue;
          seen.push(c);
          for (const n of await visit(c)) if (!nxt.includes(n)) nxt.push(n);
        }
        level = nxt.filter(n => !seen.includes(n));
        if (!level.length) return;
      }
    };
    const m0 = body.match(NG);
    const first = pick(await ev<[string, string][]>(page, LINKS_JS), CONTACT);
    for (const pth of ['/contact/', '/inquiry/', '/contact/form/', '/otoiawase/', '/form/']) if (!first.includes(base + pth)) first.push(base + pth);
    await search(first);
    if (best[0] < 6 && new URL(url).pathname.replace(/\//g, '') && visited < MAX_PAGES && (await openPage(page, base + '/'))) await search(pick(await ev<[string, string][]>(page, LINKS_JS), CONTACT));
    if (best[0] < 6) { rec.status = 'フォームなし'; return rec; }
    if (page.url() !== best[1] && !(await openPage(page, best[1]))) { rec.status = 'エラー:フォームを開けない'; return rec; }
    rec.form_url = best[1];
    if (best[2]) rec.frame_url = best[2];
    rec.captcha = (await ev<boolean>(page, CAP_JS)) ? 'あり' : 'なし';
    const m = (await ev<string>(page, "() => document.body.innerText")).match(NG);
    rec.ng = m ? m[0] : ng || (m0 ? m0[0] : '');
    rec.status = rec.ng ? '営業お断り' : rec.captcha === 'あり' ? '画像認証' : '送信可';
    if (rec.status === '送信可') rec.ctx = await formCtx(page);
  } catch (e) {
    rec.status = 'エラー:' + ((e as Error).name || 'Error');
  } finally {
    await Promise.race([page.close().catch(() => undefined), new Promise(r => setTimeout(r, 5000))]);
  }
  return rec;
}

// フォームの中身（見出し・選択肢・ラベル・前置き文）。窓口の種類を判定するのに使う
async function formCtx(page: Page): Promise<FormCtx> {
  try {
    let tg: Target = page;
    if (!(await ev<number>(page, "() => document.querySelectorAll('textarea').length"))) {
      for (const fr of page.frames()) {
        try { if (fr !== page.mainFrame() && fr.url().startsWith('http') && (await ev<number>(fr, "() => document.querySelectorAll('textarea').length"))) { tg = fr; break; } } catch { /* 次 */ }
      }
    }
    return await ev<FormCtx>(tg, CTX_JS);
  } catch (e) { return { error: (e as Error).name || 'Error' }; }
}
