// 本文の送り分け（1.3.0）: 会社ごとにどの文面（offers）を送るかを決め、本文のリンクに ?v=印 を付けて、
// どの文面から予約・問い合わせが入ったかを数えられるようにする。送る数・送り先・二度送らない決まりには触れない。
//
// 決まり（offers の size で指定。size を書いた文面が1つも無ければ、今までどおり判定で選んだ文面）:
// - 従業員数が分からない会社 → offers の先頭
// - 100人以上 → 判定で選んだ文面（size が 'lt100' の文面は選ばない。合わなければ先頭）
// - 100人未満 → size が 'ge100' でない文面を、会社の id から決まる順番で均等に（同じ会社はいつも同じ文面）
import { createHash } from 'node:crypto';
import type { Offer } from './profile.ts';

export type SizedOffer = Offer;

// 文面の印（?v= の値）。mark が無ければ key
export const markOf = (o: SizedOffer) => o.mark || o.key;

// URL に v=印 を足す。既に v= があればそのまま
export function markUrl(u: string, v: string) {
  if (!u || /[?&]v=/.test(u)) return u;
  const i = u.indexOf('#');
  const [base, hash] = i >= 0 ? [u.slice(0, i), u.slice(i)] : [u, ''];
  return base + (base.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(v) + hash;
}

// 文の中の URL すべてに v=印 を足す（文面の URL は送り主自身のページだけの前提）
export const markText = (t: string, v: string) => (t || '').replace(/https?:\/\/[^\s）)」、。]+/g, u => markUrl(u, v));

// 印つきの文面（件名などはそのまま、説明の段落と予約リンクの URL に印を付ける）
export function marked<T extends SizedOffer>(o: T): T {
  const v = markOf(o);
  return { ...o, pitch: markText(o.pitch, v), pitchShort: markText(o.pitchShort, v), bookingUrl: o.bookingUrl ? markUrl(o.bookingUrl, v) : '' };
}

// 区分の文字（例: 「非上場 従業員30-99 地方」「従業員1000+」）や数から従業員数（下限）を読む
export function employeesOf(row: { employees?: number | string; kubun?: string }): number | undefined {
  const n = Number(row.employees);
  if (row.employees !== undefined && row.employees !== '' && Number.isFinite(n)) return n;
  const m = (row.kubun || '').match(/従業員\s*(\d+)/);
  return m ? Number(m[1]) : undefined;
}

const bucket = (id: string, n: number) => parseInt(createHash('sha1').update(id).digest('hex').slice(0, 12), 16) % n;

export function pickOffer<T extends SizedOffer>(row: { id: string; offer?: string; employees?: number | string; kubun?: string }, offers: T[]): { offer: T; v: string; rule: string } {
  if (!offers.length) throw new Error('文面（offers）がありません');
  const judged = offers.find(o => o.key === row.offer);
  const out = (o: T, rule: string) => ({ offer: o, v: markOf(o), rule });
  if (!offers.some(o => o.size)) return out(judged || offers[0]!, '判定で選んだ文面');
  const emp = employeesOf(row);
  if (emp === undefined) return out(offers[0]!, '従業員数不明');
  if (emp >= 100) return out(judged && judged.size !== 'lt100' ? judged : offers[0]!, '100人以上');
  const c = offers.filter(o => o.size !== 'ge100');
  return out(c[bucket(row.id, c.length)] || offers[0]!, '100人未満');
}
