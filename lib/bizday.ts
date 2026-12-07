// 送ってよい日時か（もとは bot/bizday.py）: 土日・祝日・年末年始・時間外は送らない
export type DayCfg = { skip_holidays?: boolean; closed_dates?: string[]; send_on_dates?: string[]; hours?: [number, number] };

const D = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const add = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const nthMonday = (y: number, m: number, n: number) => { const d = D(y, m, 1); return add(d, ((8 - d.getUTCDay()) % 7) + 7 * (n - 1)); };

export function jpHolidays(y: number): Set<string> {
  const k = y - 1980;
  const spring = Math.floor(20.8431 + 0.242194 * k - Math.floor(k / 4));
  const autumn = Math.floor(23.2488 + 0.242194 * k - Math.floor(k / 4));
  const base = [D(y, 1, 1), nthMonday(y, 1, 2), D(y, 2, 11), D(y, 2, 23), D(y, 3, spring), D(y, 4, 29), D(y, 5, 3), D(y, 5, 4), D(y, 5, 5),
    nthMonday(y, 7, 3), D(y, 8, 11), nthMonday(y, 9, 3), D(y, 9, autumn), nthMonday(y, 10, 2), D(y, 11, 3), D(y, 11, 23)];
  const b = new Set(base.map(iso)); const hol = new Set(b);
  for (const d of [...base].sort((p, q) => +p - +q)) if (d.getUTCDay() === 0) { let n = add(d, 1); while (hol.has(iso(n))) n = add(n, 1); hol.add(iso(n)); }
  for (const d of base) { const m = add(d, 1), n = add(d, 2); if (b.has(iso(n)) && !hol.has(iso(m)) && m.getUTCDay() !== 0) hol.add(iso(m)); }
  return hol;
}

// 日本時間の「いま」
export function jstNow(now = new Date()) {
  const j = new Date(now.getTime() + 9 * 3600000);
  return { date: D(j.getUTCFullYear(), j.getUTCMonth() + 1, j.getUTCDate()), hour: j.getUTCHours(), dow: j.getUTCDay() };
}

export function closedReason(day: Date, cfg: DayCfg = {}): string {
  const s = iso(day); const dow = day.getUTCDay();
  if (dow === 0 || dow === 6) return '土日';
  if ((cfg.closed_dates || []).includes(s)) return '休みに指定した日';
  if (cfg.skip_holidays === false || (cfg.send_on_dates || []).includes(s)) return '';
  const m = day.getUTCMonth() + 1, d = day.getUTCDate();
  if ((m === 12 && d >= 29) || (m === 1 && d <= 3)) return '年末年始';
  if (jpHolidays(day.getUTCFullYear()).has(s)) return '祝日';
  return '';
}

export function closedNow(cfg: DayCfg = {}, now = new Date()): string {
  if (process.env.FB_IGNORE_CLOCK === '1') return '';   // 試験用
  const j = jstNow(now);
  const r = closedReason(j.date, cfg);
  if (r) return r;
  const [a, b] = cfg.hours || [9, 19];
  return j.hour >= a && j.hour < b ? '' : '営業時間外';
}
