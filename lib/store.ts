// データはすべて手元のフォルダ（既定 ./formbot-data）に置く。サーバーもデータベースも使わない
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { Profile, Offer } from './profile.ts';
import type { CrawlRec } from './crawl.ts';
import type { Candidate } from './triage.ts';
import type { Verdict } from './judge.ts';
import type { DayCfg } from './bizday.ts';

export type Settings = DayCfg & { daily_cap: number; enabled: boolean; workers?: number };   // workers: 同時に送る数（既定1・最大8）
export type Config = { profile: Profile; offers: Offer[]; rules: { competitors: string; extraNg?: string; target?: string }; settings: Settings; blocklist: string[] };
export type Stage = 'crawl' | 'judge' | 'queue' | 'done' | 'skip';
export type TargetRow = {
  id: string; name: string; url: string; kubun: string; employees?: number; stage: Stage;
  crawl?: CrawlRec; cand?: Candidate; verdict?: Verdict; hook?: string; offer?: string; choice?: string;
  skip_reason?: string; tries: number; retry_after?: string; updated_at: string;
};
export type SendLog = { at: string; id: string; name: string; result: string; clicked: boolean; v?: string; v_rule?: string; detail?: unknown };   // v: 送った文面の印（リンクの ?v=）

export const DIR = process.env.FORMBOT_DIR || join(process.cwd(), 'formbot-data');
const P = (f: string) => join(DIR, f);

export function ensureDir() { if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true }); for (const d of ['judge', 'shots']) if (!existsSync(P(d))) mkdirSync(P(d), { recursive: true }); }

function readJson<T>(f: string, dflt: T): T { try { return JSON.parse(readFileSync(P(f), 'utf8')) as T; } catch { return dflt; } }
function writeJson(f: string, v: unknown) { ensureDir(); const tmp = P(f) + '.tmp'; writeFileSync(tmp, JSON.stringify(v, null, 2)); renameSync(tmp, P(f)); }   // 途中で止まっても壊れないように

export const EXAMPLE_CONFIG: Config = {
  profile: {
    company: '株式会社〇〇', dept: '営業部', title: '', sei: '山田', mei: '太郎', seiKana: 'ヤマダ', meiKana: 'タロウ', romaSei: 'Yamada', romaMei: 'Taro',
    email: 'taro@example.co.jp', tel: '03-1234-5678', zip: '100-0001', pref: '東京都', city: '千代田区', street: '千代田1-1', building: '', url: 'https://example.co.jp/',
    industry: '情報通信業', other: '業務効率化のご提案',
  },
  offers: [{ key: 'p0', name: '商品名', fitsWhom: '', subject: '〇〇のご案内（株式会社〇〇）', pitch: '当社は〇〇を提供しています。（自社と商品の説明を2〜4行で）', pitchShort: '当社は〇〇を提供しています。', bookingUrl: '' }],
  rules: { competitors: '（自社と同業の会社の説明。例: AI・DX・営業支援の会社）', target: '' },
  settings: { daily_cap: 50, enabled: false, hours: [9, 19] },
  blocklist: [],
};

export const loadConfig = (): Config => readJson<Config>('config.json', EXAMPLE_CONFIG);
export const saveConfig = (c: Config) => writeJson('config.json', c);
export const hasConfig = () => existsSync(P('config.json'));

export const loadTargets = (): TargetRow[] => readJson<TargetRow[]>('targets.json', []);
export const saveTargets = (t: TargetRow[]) => writeJson('targets.json', t);

export function logDry(s: Record<string, unknown>) { ensureDir(); appendFileSync(P('dry.jsonl'), JSON.stringify(s) + '\n'); }
export function logSend(s: SendLog) { ensureDir(); appendFileSync(P('sends.jsonl'), JSON.stringify(s) + '\n'); }
export function loadSends(): SendLog[] {
  try { return readFileSync(P('sends.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; }
}

export const pendingPath = () => P('judge/pending.json');
export const answerPath = () => P('judge/answer.json');
export const shotPath = (name: string) => P('shots/' + name);
export const now = () => new Date().toISOString();
