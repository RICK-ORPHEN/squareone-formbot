#!/usr/bin/env node
// formbot: 問い合わせフォーム営業を、自分のパソコンと Claude Code で動かすための道具
// 使い方は README.md と skills/formbot/SKILL.md
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import * as St from './lib/store.ts';
import { launch, UA } from './lib/browser.ts';
import { probe, site, type CrawlRec } from './lib/crawl.ts';
import { triage } from './lib/triage.ts';
import { system as rulesText, normalizeVerdicts, parseVerdicts } from './lib/judge.ts';
import { sendWithTimeout, settled } from './lib/send.ts';
import { closedNow, jstNow } from './lib/bizday.ts';
import { bodies, missing } from './lib/profile.ts';
import { pickOffer, marked } from './lib/variant.ts';

const args = process.argv.slice(2);
const cmd = args[0] || 'help';
const opt = (k: string, d?: string) => { const i = args.indexOf('--' + k); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : 'true') : d; };
const flag = (k: string) => args.includes('--' + k);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const say = (s: string) => console.log(s);

function need() {
  if (!St.hasConfig()) { say('まだ設定がありません。先に `formbot init` を実行してください。'); process.exit(1); }
  return St.loadConfig();
}

const blockKey = (x: string) => (/\./.test(x) ? 'site:' + site(x.startsWith('http') ? x : 'https://' + x) : 'name:' + x.replace(/\s/g, ''));
const isBlocked = (c: St.Config, name: string, url: string) => { const ks = c.blocklist.map(blockKey); return ks.includes('name:' + name.replace(/\s/g, '')) || ks.includes('site:' + site(url)); };

function parseCsv(text: string) {
  const rows: string[][] = []; let cur: string[] = [], cell = '', q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"') q = true; else if (ch === ',') { cur.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; cur.push(cell); rows.push(cur); cur = []; cell = ''; } else cell += ch;
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur); }
  const h = (rows[0] || []).map(x => x.trim().toLowerCase());
  const col = (...ns: string[]) => h.findIndex(x => ns.includes(x));
  const iN = col('社名', '名称', '会社名', 'name'), iU = col('url', 'ホームページ', 'サイト'), iC = col('法人番号', 'corp_no', 'id'), iK = col('区分'), iE = col('従業員数', 'employees');
  if (iN < 0 || iU < 0) throw new Error('CSV の1行目に「社名」と「URL」の列が必要です');
  return rows.slice(1).map(r => ({ name: (r[iN] || '').trim(), url: (r[iU] || '').trim(), id: iC >= 0 ? (r[iC] || '').trim() : '', kubun: iK >= 0 ? (r[iK] || '').trim() : '', employees: iE >= 0 && /^\d+$/.test((r[iE] || '').trim()) ? Number(r[iE]!.trim()) : undefined })).filter(r => r.name && /\./.test(r.url));
}

const todaySends = () => { const d = jstNow().date.toISOString().slice(0, 10); return St.loadSends().filter(s => jstNow(new Date(s.at)).date.toISOString().slice(0, 10) === d).length; };

async function main() {
  switch (cmd) {
    case 'init': {
      St.ensureDir();
      if (St.hasConfig()) { say(`設定はもうあります: ${St.DIR}/config.json`); break; }
      St.saveConfig(St.EXAMPLE_CONFIG);
      say(`設定のひな形を作りました: ${St.DIR}/config.json\n送り主の情報・文面・同業の説明を書き換えてから \`formbot check\` を実行してください。`);
      break;
    }
    case 'check': {
      const c = need();
      const miss = [...missing(c.profile, c.offers[0] || {}), ...(c.offers.length ? [] : ['文面（offers）'])];
      if (c.profile.company === St.EXAMPLE_CONFIG.profile.company) miss.push('会社名がひな形のまま');
      for (const o of c.offers) {
        const tpl = /〇〇|（自社と商品の説明/;
        if (tpl.test(o.pitch) || tpl.test(o.pitchShort) || tpl.test(o.subject) || o.name === '商品名') miss.push(`商品 ${o.key} の文面がひな形のまま`);
        if ((o.pitchShort || '').length > 60) miss.push(`商品 ${o.key} の短い一言が60字を超えている`);
      }
      if (miss.length) { say('足りない・直すところ:\n- ' + miss.join('\n- ')); process.exitCode = 1; break; }
      say('設定は使えます。送られる本文の例（フォームの字数制限に合わせて、長い順に自動で選ばれます）:');
      const labels: Record<string, string> = { full: '長い', short: '短い', mini: 'より短い', micro: '最短' };
      for (const o of c.offers) {
        const b = bodies(c.profile, o, '株式会社〇〇', '（相手ごとの一文）と拝見し、ご連絡いたしました。');
        say(`\n==== 商品 ${o.key}: ${o.name} ／ 件名: ${o.subject} ====`);
        for (const k of ['full', 'short', 'mini', 'micro'] as const) say(`\n--- ${labels[k]}（${b[k].length}字） ---\n${b[k]}`);
      }
      break;
    }
    case 'import': {
      const c = need(); const f = args[1];
      if (!f || !existsSync(f)) { say('使い方: formbot import 送り先.csv（1行目に 社名,URL の列）'); process.exit(1); }
      const rows = parseCsv(readFileSync(f, 'utf8'));
      const t = St.loadTargets(); const have = new Set(t.map(x => x.id)); let added = 0, blocked = 0;
      for (const r of rows) {
        const url = r.url.startsWith('http') ? r.url : 'https://' + r.url;
        if (isBlocked(c, r.name, url)) { blocked++; continue; }
        const id = r.id || 'site:' + site(url);
        if (have.has(id)) continue;
        have.add(id); t.push({ id, name: r.name, url, kubun: r.kubun, ...(r.employees !== undefined ? { employees: r.employees } : {}), stage: 'crawl', tries: 0, updated_at: St.now() }); added++;
      }
      St.saveTargets(t);
      say(`${rows.length} 行を読み、${added} 社を足しました（重複は1社1回にまとめ、送らない会社 ${blocked} 社は外しました）。次は \`formbot crawl\`。`);
      break;
    }
    case 'block': {
      const c = need(); const items = args.slice(1).filter(a => !a.startsWith('--'));
      if (!items.length) { say('使い方: formbot block 社名やURL ...（停止の依頼があった会社・既存のお客様など）'); break; }
      c.blocklist.push(...items); St.saveConfig(c);
      const t = St.loadTargets(); let n = 0;
      for (const x of t) if (['crawl', 'judge', 'queue'].includes(x.stage) && isBlocked(c, x.name, x.url)) { x.stage = 'skip'; x.skip_reason = '送らない会社に指定'; x.updated_at = St.now(); n++; }
      St.saveTargets(t); say(`送らない会社に ${items.length} 件足しました（予定から外した会社 ${n} 社）。`);
      break;
    }
    case 'crawl': {
      need();
      const limit = Number(opt('limit', '50')), conc = Number(opt('conc', '3'));
      const t = St.loadTargets(); const todo = t.filter(x => x.stage === 'crawl').slice(0, limit);
      if (!todo.length) { say('探索待ちの会社はありません。'); break; }
      say(`${todo.length} 社のサイトから問い合わせフォームを探します（送信はしません）。`);
      const br = await launch(); const ctx = await br.newContext({ locale: 'ja-JP', userAgent: UA });
      let k = 0, found = 0, doneN = 0;
      const worker = async () => {
        while (k < todo.length) {
          const x = todo[k++];
          let rec: CrawlRec;
          try { rec = await Promise.race([probe(ctx, x.url), sleep(240000).then(() => ({ url: x.url, form_url: '', frame_url: '', captcha: '', ng: '', site_text: '', status: 'エラー:時間切れ' }))]); }
          catch (e) { rec = { url: x.url, form_url: '', frame_url: '', captcha: '', ng: '', site_text: '', status: 'エラー:' + (e as Error).name }; }
          x.crawl = rec; x.updated_at = St.now();
          if (rec.status !== '送信可') { x.stage = 'skip'; x.skip_reason = rec.status; }
          else { const tr = triage(x.name, x.kubun, rec); if (tr.ok) { x.stage = 'judge'; x.cand = tr.cand; x.choice = tr.cand.choice.slice(0, 10); found++; } else { x.stage = 'skip'; x.skip_reason = tr.reason; } }
          St.saveTargets(t);
          say(`  ${++doneN}/${todo.length} ${x.name}: ${x.stage === 'judge' ? '判定へ' : '外す（' + x.skip_reason + '）'}`);
        }
      };
      try { await Promise.all(Array.from({ length: conc }, worker)); } finally { await br.close().catch(() => undefined); }
      say(`探索が終わりました。判定へ進んだのは ${found} 社。次は Claude Code で判定（\`formbot judge-prep\`）。`);
      break;
    }
    case 'judge-prep': {
      const c = need(); const n = Number(opt('n', '30'));
      const t = St.loadTargets(); const rows = t.filter(x => x.stage === 'judge').slice(0, n);
      if (!rows.length) { say('判定待ちの会社はありません。'); break; }
      const items = rows.map((x, i) => ({ i, 社名: x.cand!.name, 窓口: x.cand!.title, 選択肢: x.cand!.choice, サイト: x.cand!.desc }));
      const rules = rulesText({ offers: c.offers.map(o => ({ key: o.key, name: o.name, fitsWhom: o.fitsWhom })), competitors: c.rules.competitors, extraNg: c.rules.extraNg, target: c.rules.target });
      writeFileSync(St.pendingPath(), JSON.stringify({ ids: rows.map(x => x.id), rules, items }, null, 2));
      say(`## 判定の決まり\n${rules}\n\n## 判定する会社（${items.length} 社）\n${JSON.stringify(items, null, 1)}\n\n## やること\n上の決まりで全社を判定し、JSON配列だけを ${St.answerPath()} に書いてから \`formbot judge-apply\` を実行する。`);
      break;
    }
    case 'judge-apply': {
      const c = need();
      if (!existsSync(St.pendingPath()) || !existsSync(St.answerPath())) { say('先に `formbot judge-prep` を実行し、答えを judge/answer.json に書いてください。'); process.exit(1); }
      const pend = JSON.parse(readFileSync(St.pendingPath(), 'utf8')) as { ids: string[] };
      const raw = parseVerdicts(readFileSync(St.answerPath(), 'utf8'));
      const t = St.loadTargets(); const rows = pend.ids.map(id => t.find(x => x.id === id)!).filter(Boolean);
      const vs = normalizeVerdicts(rows.map(x => x.cand!), raw, { offers: c.offers.map(o => ({ key: o.key, name: o.name, fitsWhom: o.fitsWhom })), competitors: c.rules.competitors });
      let ok = 0, ng = 0, none = 0;
      vs.forEach((v, i) => {
        const x = rows[i]; if (!x || x.stage !== 'judge') return;
        if (!v) { none++; return; }
        x.verdict = v; x.updated_at = St.now();
        if (v.ok) { x.stage = 'queue'; x.hook = v.hook; x.offer = v.offer; ok++; } else { x.stage = 'skip'; x.skip_reason = '判定:' + (v.reason || ''); ng++; }
      });
      St.saveTargets(t);
      writeFileSync(St.answerPath() + '.done', readFileSync(St.answerPath())); writeFileSync(St.answerPath(), '');
      say(`判定を取り込みました。送る ${ok} 社、送らない ${ng} 社${none ? `、答えがなかった ${none} 社（判定待ちのまま）` : ''}。`);
      break;
    }
    case 'send': {
      const c = need(); const dry = flag('dry'); const limit = Number(opt('limit', String(c.settings.daily_cap)));
      const miss = missing(c.profile, c.offers[0] || {});
      if (miss.length) { say('設定が足りません: ' + miss.join('、')); process.exit(1); }
      if (!dry && !c.settings.enabled) { say('送信が止まっています。config.json の settings.enabled を true にすると送ります（試すだけなら --dry）。'); break; }
      const closed = closedNow(c.settings);
      if (!dry && closed) { say(`いまは送らない時間です（${closed}）。平日の決めた時間（既定 9〜19時）に実行してください。`); break; }
      const cap = Math.min(limit, c.settings.daily_cap - (dry ? 0 : todaySends()));
      if (cap <= 0) { say('今日の上限まで送りました。'); break; }
      const t = St.loadTargets();
      // 一度ボタンを押したフォームには、別の会社名でも送らない（グループ会社の共通窓口など）。同じ実行の中でも同じフォームは1回だけ
      const clickedIds = new Set(St.loadSends().filter(s => s.clicked || s.result === '送信済み').map(s => s.id));
      const usedForm = new Set(t.filter(x => clickedIds.has(x.id) && x.crawl?.form_url).map(x => x.crawl!.form_url));
      const q: St.TargetRow[] = [];
      for (const x of t.filter(x => x.stage === 'queue' && (!x.retry_after || x.retry_after < St.now())).sort((a, b) => a.tries - b.tries)) {
        const f = x.crawl?.form_url || '';
        if (usedForm.has(f)) { x.stage = 'skip'; x.skip_reason = '同じフォームに送信済み'; x.updated_at = St.now(); continue; }
        usedForm.add(f); q.push(x);
        if (q.length >= cap) break;
      }
      if (!q.length) { St.saveTargets(t); say('送信待ちの会社はありません。'); break; }
      const workers = Math.max(1, Math.min(8, Number(opt('workers', String(c.settings.workers || 1))) || 1));
      say(`${q.length} 社に${dry ? '入力だけ試します（送信しません）' : '送ります'}${workers > 1 ? `（${workers} 社ずつ並行）` : ''}。`);
      const br = await launch(); let next = 0, done = 0, stop = false;
      // 送り手ごとに別のブラウザ画面の組を持つ。会社は next を1つずつ進めて取るので、同じ会社を2つの送り手が取ることはない
      const worker = async (w: number) => {
        let ctx = await br.newContext({ locale: 'ja-JP', userAgent: UA });
        if (w && !dry) await sleep(w * (6000 + Math.random() * 6000));   // 出だしをずらす
        try {
          while (!stop && next < q.length) {
            const x = q[next++];
            if (!dry && (closedNow(St.loadConfig().settings) || !St.loadConfig().settings.enabled)) { if (!stop) say('時間外になったか、送信が止められたので終わります。'); stop = true; break; }
            const pick = pickOffer(x, c.offers); const offer = marked(pick.offer);   // 送り分け: どの文面を送るかと、リンクの ?v= の印
            const res = await sendWithTimeout(ctx, { id: x.id, name: x.name, form_url: x.crawl!.form_url, hook: x.hook!, choice: x.choice || '' }, c.profile, offer, { dry, shots: true });
            if (res.result === '要確認:5分で打ち切り') { await ctx.close().catch(() => undefined); ctx = await br.newContext({ locale: 'ja-JP', userAgent: UA }); }
            const { shots, ...detail } = res;
            if (shots?.result && res.result !== '送信済み') writeFileSync(St.shotPath(`${x.id.replace(/[^\w.-]/g, '_')}.jpg`), Buffer.from(shots.result, 'base64'));
            say(`  ${++done}/${q.length} ${res.result}`);
            if (dry) {   // 送らない試し。入力した画面と、何をどう入力したかを残す（送信の記録とは別）
              const f = `dry_${x.id.replace(/[^\w.-]/g, '_')}.jpg`;
              if (shots?.input) { writeFileSync(St.shotPath(f), Buffer.from(shots.input, 'base64')); say(`      画面: formbot-data/shots/${f}`); }
              St.logDry({ at: St.now(), id: x.id, name: x.name, offer: offer.key, v: pick.v, v_rule: pick.rule, hook: x.hook, result: res.result, shot: shots?.input ? f : null, detail });
              continue;
            }
            x.tries += 1; x.updated_at = St.now();
            if (settled(res) || x.tries >= 2) x.stage = 'done'; else x.retry_after = new Date(Date.now() + 20 * 3600000).toISOString();   // 未送信は次の送信日にもう一度（2回まで）
            St.logSend({ at: St.now(), id: x.id, name: x.name, result: res.result, clicked: !!res.clicked, v: pick.v, v_rule: pick.rule, detail });
            St.saveTargets(t);
            if (next < q.length) await sleep(20000 + Math.random() * 25000);   // 送信の間をあける
          }
        } finally { await ctx.close().catch(() => undefined); }
      };
      try {
        await Promise.all(Array.from({ length: Math.min(workers, q.length) }, (_, w) => worker(w)));
        St.saveTargets(t);
      } finally { await br.close().catch(() => undefined); }
      break;
    }
    case 'status': {
      need(); const t = St.loadTargets(); const s = St.loadSends();
      const cnt: Record<string, number> = {}; for (const x of t) cnt[x.stage] = (cnt[x.stage] || 0) + 1;
      const res: Record<string, number> = {}; for (const x of s) { const k = x.result.split(':')[0]; res[k] = (res[k] || 0) + 1; }
      const sk: Record<string, number> = {}; for (const x of t) if (x.stage === 'skip') { const k = (x.skip_reason || '').split('(')[0]; sk[k] = (sk[k] || 0) + 1; }
      const L = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `  ${k}: ${v}`).join('\n') || '  なし';
      say(`探索待ち ${cnt.crawl || 0} ／ 判定待ち ${cnt.judge || 0} ／ 送信待ち ${cnt.queue || 0} ／ 送信を終えた ${cnt.done || 0} ／ 送らない ${cnt.skip || 0}\n今日の送信 ${todaySends()} 件\n\n送信の結果:\n${L(res)}\n\n送らなかった理由:\n${L(sk)}`);
      break;
    }
    default:
      say(`formbot — 問い合わせフォーム営業を自分のパソコンで動かす

  init                 設定のひな形を作る（formbot-data/config.json）
  check                設定を確かめ、本文の例を出す
  import 送り先.csv     送り先を読み込む（1行目に 社名,URL）
  crawl [--limit 50]   サイトから問い合わせフォームを探す（送信しない）
  judge-prep [--n 30]  Claude Code に判定してもらう会社と決まりを出す
  judge-apply          Claude Code の答え（judge/answer.json）を取り込む
  send [--dry] [--workers N]  送る（--dry は入力だけ試して送らない。--workers で N 社ずつ並行）
  block 社名やURL       送らない会社を足す
  status               状況を見る

Claude Code では「/formbot」と頼めば、この順番で進めます。`);
  }
}

main().catch(e => { console.error('止まりました: ' + (e as Error).message); process.exit(1); });
