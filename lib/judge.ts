// 送り先の判定。判定そのものは利用者の Claude Code が行う（API キー不要）。ここは判定の決まりと、答えの整え方
import type { Candidate } from './triage.ts';

export type Offer = { key: string; name: string; fitsWhom: string };   // 例: {key:'cockpit', name:'SQUAREONE Cockpit', fitsWhom:'卸・商社・販売代理店・特約店'}
export type JudgeRules = { offers: Offer[]; competitors: string; extraNg?: string; target?: string };
export type Verdict = { i: number; ok: boolean; offer?: string; hook?: string; reason?: string };

const ENDINGS = /(いらっしゃる|れている)$/;   // 「〜を手がけていらっしゃる」「〜を製造されている」など、相手を立てる言い方で終わっているか

export function system(rules: JudgeRules) {
  const offers = rules.offers.map(o => `- ${o.key}: ${o.name}（向いている相手: ${o.fitsWhom || '特に限定しない'}）`).join('\n');
  return `法人向け営業メールの送信先を判定する。各社の問い合わせフォームの情報（社名・窓口の題名・選択肢・サイトの説明文）を見て判定する。
送らない(ok=false)条件:
1) 消費者向けの事業や窓口（住宅・リフォーム・介護・保育・葬祭・ホテル・旅館・通販・個人向けローン・スクール・店舗・家庭用ガス・ハウスクリーニング等）。消費者向けを一部でも含み疑わしければ送らない
2) 用途が決まった窓口（資料請求・製品・採用・IR・お客さま相談室・受託製造の依頼・広告掲載・人材登録）
3) 同業: ${rules.competitors || '（指定なし）'}
4) 説明文から事業内容が具体的に読めない（空・メニューの羅列・社名だけ・理念だけ）
5) 金融商品・投資運用の会社${rules.extraNg ? '\n6) ' + rules.extraNg : ''}
消費者向けかどうか・同業かどうかで迷ったら送らない。${rules.target ? `
送りたい相手（利用者の指定）: ${rules.target}
この条件に当てはまる会社は、個人向けの仕事を一部含んでいても、事業の中心が法人や専門サービスなら送ってよい。条件に当てはまらない会社は送らない。` : ''}
送ってよいものの例: 建設会社・ゼネコン・建設コンサルタント・設備工事（個人の住宅やリフォームが主でなければ法人向け）、業務用・法人向けの製品を扱う会社、製造業、卸・商社、物流、印刷、ソフトウェア開発（同業の条件に当たらなければ）。選択肢に「ご提案」「営業」「お取引」とある窓口は、営業の連絡を受け付けている窓口なので送ってよい。
送る(ok=true)場合:
- offer: 次から最も合うものの key を1つ選ぶ。向いている相手に当てはまらなければ、向いている相手が「特に限定しない」ものを選ぶ
${offers}
- hook: 説明文に書かれた事実だけで書いた20〜70字の一文。相手を立てる言い方で終える（「〜を手がけていらっしゃる」「〜を展開されている」「〜を営まれている」「〜を製造されている」「〜を提供されている」）。「〜している」「〜を行っている」「〜業者。」のような終わり方にしない。社名は入れない。数字・地名は説明文にあるものだけ。誇張しない\n  例: 「大阪で機械部品の卸売を手がけていらっしゃる」「岩手県で建築・土木工事を営まれている」「ステンレスとチタンの加工を手がけていらっしゃる」
出力はJSON配列のみ: [{"i":番号,"ok":true|false,"offer":"key"|null,"hook":"..."|null,"reason":"送らない理由(短く)"|null}]`;
}

export function userContent(cands: (Candidate & { i: number })[]) {
  return JSON.stringify(cands.map(c => ({ i: c.i, 社名: c.name, 窓口: c.title, 選択肢: c.choice, サイト: c.desc })));
}

// 一文を整える。使えなければ null
export function politeEnding(s: string): string {
  s = s.replace(/している$/, 'されている').replace(/行っている$/, '行われている').replace(/扱っている$/, '扱われている')
    .replace(/取り組んでいる$/, '取り組まれている').replace(/営んでいる$/, '営まれている').replace(/持っている$/, 'お持ちでいらっしゃる');
  if (/ている$/.test(s) && !/れている$/.test(s)) s = s.replace(/ている$/, 'ていらっしゃる');   // 手がけている → 手がけていらっしゃる
  if (/(会社|業者|企業|メーカー|商社|ゼネコン|専門家|集団|事務所|工場)$/.test(s)) s += 'でいらっしゃる';
  return s;
}

export function cleanHook(h: string | undefined | null, desc: string): string | null {
  if (!h) return null;
  let s = h.trim().replace(/[。．.、\s]+$/, '').replace(/^(貴社は|御社は|貴社では|御社では)/, '');
  s = s.replace(/(を手がけていらっしゃる)(を手がけていらっしゃる)+$/, '$1');
  s = s.replace(/(の|を)プロフェ?ッショナルを手がけていらっしゃる$/, '$1専門家でいらっしゃる');
  s = politeEnding(s);
  if (!ENDINGS.test(s)) return null;
  if (s.length < 15 || s.length > 90) return null;
  // 説明文に無い数字を書いていないか
  const nums = s.match(/\d+/g) || [];
  const d = desc.normalize('NFKC');
  if (nums.some(n => !d.includes(n))) return null;
  return s;
}

export const hookSentence = (h: string) => h + 'と拝見し、ご連絡いたしました。';

export function parseVerdicts(text: string): Record<string, unknown>[] {
  const a = text.indexOf('['), b = text.lastIndexOf(']');
  if (a < 0 || b < a) return [];
  try { return JSON.parse(text.slice(a, b + 1)); } catch { return []; }
}

// Claude Code が書いた答え（JSON配列）を、送れる形に整える。答えのない会社は undefined（次の回にもう一度）
export function normalizeVerdicts(cands: Candidate[], raw: Record<string, unknown>[], rules: JudgeRules): (Verdict | undefined)[] {
  const out: (Verdict | undefined)[] = new Array(cands.length).fill(undefined);
  const keys = new Set(rules.offers.map(o => o.key));
  for (const v of raw) {
    const i = Number(v.i);
    const c = cands[i];
    if (!c || !Number.isInteger(i)) continue;
    if (v.ok !== true) { out[i] = { i, ok: false, reason: String(v.reason || '対象外') }; continue; }
    const offer = keys.has(String(v.offer)) ? String(v.offer) : rules.offers[0]?.key;
    const hook = cleanHook(v.hook as string, c.desc);
    out[i] = hook ? { i, ok: true, offer, hook: hookSentence(hook) } : { i, ok: false, reason: '一文を作れない' };
  }
  return out;
}
