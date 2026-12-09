// 送る会社（利用企業）の情報と文面。設定画面で入力された値から、フォームに入れる値と本文を組み立てる

export type Profile = {
  company: string;      // 会社名 例: 株式会社スクエアワン
  dept: string;         // 部署
  title: string;        // 役職
  sei: string; mei: string;            // 氏名（漢字）
  seiKana: string; meiKana: string;    // 氏名（カタカナ）
  romaSei: string; romaMei: string;    // 氏名（ローマ字）
  email: string;
  tel: string;          // ハイフン入り 例: 03-1234-5678
  zip: string;          // ハイフン入り 例: 100-0001
  pref: string;         // 都道府県 例: 東京都
  city: string;         // 市区町村 例: 千代田区
  street: string;       // 町名・番地 例: 千代田1-1
  building: string;     // 建物名
  url: string;          // 自社サイト
  industry: string;     // 業種欄に入れる言葉
  other: string;        // 「その他」を選んだときの補足欄に入れる一言
};

export type Message = {
  subject: string;      // 件名
  pitch: string;        // 自社の説明の段落（本文の真ん中）
  pitchShort: string;   // 最短の本文で使う一言（例: 業務へのAI導入のご提案でご連絡しました。）
  bookingUrl: string;   // 日程予約ページ（空なら「メールまたはお電話で」と書く）
};

const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

export function me(p: Profile) {
  const seiH = toHira(p.seiKana), meiH = toHira(p.meiKana);
  const telN = p.tel.replace(/-/g, ''), zipN = p.zip.replace(/-/g, '');
  const addr = `${p.pref}${p.city}${p.street}`;
  return {
    company: p.company, dept: p.dept, title: p.title,
    sei: p.sei, mei: p.mei, seiK: p.seiKana, meiK: p.meiKana, seiH, meiH,
    NM: `${p.sei}　${p.mei}`, NM0: `${p.sei}${p.mei}`, NMh: `${p.sei} ${p.mei}`,
    KN: `${p.seiKana}　${p.meiKana}`, KN0: `${p.seiKana}${p.meiKana}`, KNh: `${p.seiKana} ${p.meiKana}`,
    HN: `${seiH}　${meiH}`, HN0: `${seiH}${meiH}`,
    roma: `${p.romaMei} ${p.romaSei}`, romaSei: p.romaSei, romaMei: p.romaMei,
    email: p.email, tel: p.tel, telN, telParts: p.tel.split('-'),
    zip: p.zip, zipN, zipParts: p.zip.split('-'),
    pref: p.pref, prefShort: p.pref.replace(/[都道府県]$/, '') || p.pref, city: p.city, street: p.street,
    cityStreet: `${p.city}${p.street}`, building: p.building,
    addr, addrFull: p.building ? `${addr} ${p.building}` : addr,
    url: p.url, industry: p.industry, other: p.other,
  };
}

// size: この文面を送る会社の大きさ（'lt100'=100人未満だけ / 'ge100'=100人以上だけ / 無し=どちらも）。mark: リンクに付ける ?v= の印（無ければ key）
export type Offer = Message & { key: string; name: string; fitsWhom: string; size?: 'lt100' | 'ge100'; mark?: string };

export type Bodies = { full: string; short: string; mini: string; micro: string };

// 本文を4つの長さで作る（フォームの字数制限に合わせて短いものに切り替える）。nourl=true は URL を書けないフォーム用
export function bodies(p: Profile, m: Message, name: string, hook: string, nourl = false): Bodies {
  const who = `${p.company}の${p.sei}`;
  const sig = `${p.company} ${p.dept ? p.dept + ' ' : ''}${p.sei} ${p.mei}`;
  const contact = nourl ? `TEL ${p.tel}` : `TEL ${p.tel} ／ ${p.email}`;
  const book = m.bookingUrl && !nourl
    ? `ご都合のよい日時をこちらからお選びいただけます。\n${m.bookingUrl}`
    : 'ご都合のよい日時を、メールまたはお電話でお知らせいただけますと幸いです。';
  const pitch = nourl ? stripUrls(m.pitch) : m.pitch;
  const bookMini = m.bookingUrl && !nourl ? `\n${m.bookingUrl}` : '';
  const full = `${name}\nご担当者様\n\n突然のご連絡失礼いたします。${who}と申します。\n\n${hook}\n\n${pitch}\n\n30分ほどオンラインでご説明の機会をいただけないでしょうか。${book}\n\nご不要でしたら破棄いただけますと幸いです。\n\n${sig}\n${contact}`;
  const short = `${name}\nご担当者様\n\n突然のご連絡失礼いたします。${who}と申します。\n\n${hook}\n${m.pitchShort}\n\n30分ほどオンラインでご説明の機会をいただけないでしょうか。${book}\n\n${sig}\n${contact}`;
  const mini = `${name} ご担当者様\n\n${who}と申します。${hook}\n${m.pitchShort}\n\nオンラインで30分ほどご説明の機会をいただけましたら幸いです。${bookMini}\n\n${p.company} ${p.sei} ${p.mei}${nourl ? '' : '\n' + p.email}`;
  const micro = `${name} ご担当者様\n${p.company}の${p.sei}です。${m.pitchShort}30分ほどオンラインでご説明の機会をいただけましたら幸いです。${bookMini}${nourl ? '' : '\n' + p.email}`;
  return { full, short, mini, micro };
}

export function stripUrls(t: string) {
  return t.split('\n').filter(l => !/^\s*https?:\/\/\S+\s*$/.test(l))
    .map(l => /https?:\/\//.test(l) ? l.replace(/[^\s。、]*[：:]\s*https?:\/\/\S+/g, '').replace(/https?:\/\/\S+/g, '') : l)
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// 必須項目が埋まっているか。足りない項目名を返す
export function missing(p: Partial<Profile>, m: Partial<Message>): string[] {
  const need: [keyof Profile, string][] = [['company', '会社名'], ['sei', '姓'], ['mei', '名'], ['seiKana', 'セイ'], ['meiKana', 'メイ'], ['email', 'メールアドレス'], ['tel', '電話番号'], ['zip', '郵便番号'], ['pref', '都道府県'], ['city', '市区町村'], ['street', '番地']];
  const out = need.filter(([k]) => !String(p[k] || '').trim()).map(([, l]) => l);
  if (!String(m.subject || '').trim()) out.push('件名');
  if (!String(m.pitch || '').trim()) out.push('本文（自社の説明）');
  if (p.seiKana && !/^[ァ-ヶー]+$/.test(p.seiKana)) out.push('セイはカタカナで');
  if (p.meiKana && !/^[ァ-ヶー]+$/.test(p.meiKana)) out.push('メイはカタカナで');
  if (p.tel && !/^0\d{1,4}-\d{1,4}-\d{3,4}$/.test(p.tel)) out.push('電話番号はハイフン入りで（例 03-1234-5678）');
  if (p.zip && !/^\d{3}-\d{4}$/.test(p.zip)) out.push('郵便番号はハイフン入りで（例 100-0001）');
  return out;
}
