// 判定の下ごしらえ（もとは bot/triage.py）: 窓口の種類と選択肢で機械的にふるい分ける。残ったものを AI が判定する
import type { CrawlRec } from './crawl.ts';

const PREF = /^(北海道|青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|東京|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜|静岡|愛知|三重|滋賀|京都|大阪|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|沖縄)(都|道|府|県)?$/;
const NOISE = /^(選択|▼|--|—|未選択|都道府県|同意|on$|はい$|いいえ$|希望|男|女|法人$|個人$|\d+$|JP$|EN$|MENU$|.*(同意|承諾|プライバシー|個人情報保護方針).*)/;
const BADURL = /(recruit|saiyo|\/ir\/|-ir$|investor|catalog|shiryo|document|download|estimate|mitsumori|support|\/en\/|english|entry|reserve|yoyaku|seminar|event|trial|demo|shop|store|order|login|search|zendesk|linkedin)/i;
const BADT = /(資料請求|カタログ|見積|採用|エントリー|IR|株主|投資家|報道|取材|プレス|サポート|修理|故障|予約|来場|見学|会員|ログイン|申込|お申し込み|セミナー|English|メルマガ|アンケート|通報|ホットライン|サンプル|購入|注文|返品|体験|デモ|トライアル|40[34]|Forbidden|ERROR|お待ちください|Not Found|検証|ローン|出店|製品|サービスに関する|お仕事|はじめてのお客様|商品に関する|検索|お客様相談|ご意見|加盟|物件)/i;
const B2C = /店舗|お店|商品について|お客様相談|ご予約|メニュー|ご意見・ご要望|お買い上げ|オンラインショップ|会員|ポイント|ブランドを選択|配送/;
const P1 = /(営業|ご紹介|提案|売り込み).*その他|その他.*(営業|ご紹介|提案|売り込み)|(弊社|当社)(へ|に対する)の?ご?(営業|提案)|貴社サービス|サービスのご(紹介|案内)|へのご?提案|納入|アライアンスのご提案/;
const P2 = /その他|上記以外/;
const P2X = /製品|サービス|BtoC|立場|経営|見た|知った|業$|事業に|薬品|資金|きっかけ|媒体/;
const P3 = /総合窓口|^総合$|全般|新規(お)?取引|お取引希望|取引のご相談/;

export type Candidate = { name: string; form_url: string; title: string; choice: string; desc: string };
export type TriageOut = { ok: true; cand: Candidate } | { ok: false; reason: string };

export function triage(name: string, kubun: string, r: CrawlRec): TriageOut {
  const c = r.ctx;
  if (!c || 'error' in c) return { ok: false, reason: 'フォームの中身が読めない' };
  const allopts = c.options || [];
  const opts = allopts.map(o => o.trim()).filter(o => o && !PREF.test(o) && !NOISE.test(o));
  const heads = (c.heads || []).join(' / '); const title = c.title || ''; const labels = (c.labels || []).join(' / ');
  const st = (r.site_text || '').replace(/\s+/g, ' ');
  if (BADURL.test(r.form_url)) return { ok: false, reason: 'IR・採用・資料請求・サポート等の窓口（URL）' };
  const h = title + ' ' + (c.heads || []).slice(0, 2).join(' ');
  const h2 = h.replace(/[A-Za-z]IR|IR[A-Za-z]/gi, ' ');
  const mix = /お問い?合わ?せ/.test(h) && /(資料請求|採用|エントリー|取材)/.test(h) && !/(サポート|修理|故障|予約|購入|注文|製品|商品に関する|サービスに関する|お客様相談|ご意見|IR|株主|投資家)/.test(h2);
  if (BADT.test(h2) && !mix) return { ok: false, reason: '営業の連絡に向かない窓口（見出し）' };
  if (/(営業|セールス|売り込み).{0,12}(ではありません|ではない|目的ではな)/.test(allopts.join(' ') + labels)) return { ok: false, reason: '営業でないことの確認欄' };
  if (B2C.test(opts.join(' / ')) || B2C.test(heads.slice(0, 60))) return { ok: false, reason: '消費者向けの窓口' };
  if (!title && !heads) return { ok: false, reason: 'フォームの中身が読めない' };
  if (kubun.includes('上場') && !kubun.includes('非上場') && !/IR|投資家|株主|決算|Investor/.test(st)) return { ok: false, reason: 'サイトに株主・投資家向けの情報がなく、同名の別会社の疑い' };
  let ch = '';
  if (opts.length >= 2) {
    for (const [P, X] of [[P1, null], [P2, P2X], [P3, null]] as [RegExp, RegExp | null][]) {
      const g = opts.filter(o => P.test(o) && !(X && X.test(o)));
      if (g.length) { ch = P === P2 ? g.reduce((a, b) => (b.length < a.length ? b : a)) : g[0]; break; }
    }
    if (!ch) return { ok: false, reason: '営業・その他・一般にあたる選択肢なし' };
  } else if (!/会社|御社|貴社|法人|企業|団体|勤務先/.test(labels + allopts.join(' ') + heads)) return { ok: false, reason: '会社名の欄がなく個人向けの窓口' };
  const parts = st.split(' / ');
  const desc = parts.length > 1 && parts[1].length > 25 ? parts[1] : parts[0] + ' ' + (parts[2] || '');
  return { ok: true, cand: { name, form_url: r.form_url, title: title.slice(0, 40), choice: ch, desc: desc.slice(0, 260) } };
}
