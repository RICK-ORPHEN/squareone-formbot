(P) => {
const M = P.me, N = P.name, C = P.choice || '', H = P.hook;
const BODY = P.bodies.full, SHORT = P.bodies.short, MINI = P.bodies.mini, MICRO = P.bodies.micro, SUBJ = P.subject;
const BODYN = P.bodiesNoUrl;
const set = (el, v) => { const pr = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(pr, 'value').set.call(el, v); try { el.dispatchEvent(new KeyboardEvent('keydown', {bubbles: true})); } catch (e) {} ['input','change'].forEach(ev => el.dispatchEvent(new Event(ev, {bubbles: true}))); try { el.dispatchEvent(new KeyboardEvent('keyup', {bubbles: true})); } catch (e) {} el.dispatchEvent(new Event('blur', {bubbles: true})); el.setAttribute('data-fo-val', v); };   // data-fo-val は「入れたはずの値」。send.py が、値が消えていないかを確かめるのに使う
// aria-labelledby の先にある見出し（Google フォームは input に name も label も無く、見出しはここだけにある）
const ref = el => (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(i => document.getElementById(i)).filter(Boolean).map(e => (e.innerText || '').trim()).filter(Boolean).join(' ').slice(0, 120);
const own = el => { let t = [ref(el), el.name, el.id, el.placeholder, el.getAttribute('aria-label') || ''].join(' '); if (el.labels) for (const l of el.labels) t += ' ' + l.innerText; const w = el.closest('dd,td,.wpcf7-form-control-wrap,span,div'); const pv = w && w.previousElementSibling; if (pv) t += ' ' + pv.innerText.slice(0, 40); const pw = el.parentElement && el.parentElement.previousElementSibling; if (pw) t += ' ' + pw.innerText.slice(0, 40); return t; };
// その欄自身のラベル (label 要素・aria-label・placeholder) だけ。隣の欄の見出しが混ざらないので、まずこれで決める
const lab = el => { let t = ref(el); if (el.labels) for (const l of el.labels) t += ' ' + l.innerText; return (t + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.placeholder || '')).trim(); };
const broad = el => { const dd = el.closest('dd'); if (dd) { let s = dd.previousElementSibling; while (s && s.tagName !== 'DT') s = s.previousElementSibling; return s ? s.innerText.slice(0, 80) : ''; } const p = el.closest('tr,li,.form-group,.row,p,div'); if (!p || [...p.querySelectorAll('input:not([type=hidden]),textarea,select')].length > 6) return ''; return (p.querySelector('th,dt,label')?.innerText || '') + ' ' + p.innerText.slice(0, 80); };
const vis = e => { const r = e.getBoundingClientRect(); return !e.disabled && (e.checkVisibility ? e.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) : e.offsetParent !== null) && r.width > 2 && r.height > 2; };
const visCb = e => vis(e) || !!(e.labels && e.labels[0] && vis(e.labels[0])) || (!e.disabled && !!e.parentElement && vis(e.parentElement));   // 飾りの四角で置き換えられて本体が隠れているチェック欄も拾う
const capV0 = [...document.querySelectorAll('iframe')].some(f => /recaptcha|hcaptcha|turnstile/.test(f.src) && !/size=invisible/.test(f.src) && vis(f)) || !!document.querySelector('img[src*="captcha" i], input[name*="captcha" i]');
if (capV0) return 'VISIBLE_CAPTCHA=true';
const els = [...document.querySelectorAll('input,textarea,select')].filter(e => ['checkbox','radio'].includes(e.type) ? visCb(e) : e.tagName === 'SELECT' ? (vis(e) || (!e.disabled && !!e.parentElement && vis(e.parentElement))) : vis(e)).filter(e => e.name !== 's' && !/search|検索/i.test(e.name + e.id + (e.placeholder||'')))
  .filter(e => !/honeypot|verification|trap|nospam|bot.?check|leave.?(this|it)?.?blank|do.?not.?fill|^hp[-_]|_hp$/i.test(e.name + ' ' + e.id + ' ' + (e.className || '')) && !/leave (this|it) (blank|empty)|are a human|空欄のまま|入力しないで/i.test(((e.parentElement && e.parentElement.innerText) || '') + (e.placeholder || '')));   // ロボット除けの隠し欄は空のまま
// その欄だけの見出しを集める。前の欄の見出し（入力欄を含む塊・間に別の欄がある見出し）は混ぜない。同じ行に並ぶ欄（姓と名、電話の3分割）は見出しを共有する
const near = el => { try { let t = [ref(el), el.name, el.id, el.placeholder, el.getAttribute('aria-label') || ''].join(' '); if (el.labels) for (const l of el.labels) t += ' ' + l.innerText; const w = el.closest('dd,td,.wpcf7-form-control-wrap,span,div'); const box = [w, el.parentElement].filter(Boolean); const seen = []; for (const c of [w && w.previousElementSibling, el.parentElement && el.parentElement.previousElementSibling]) { if (!c || seen.includes(c)) continue; seen.push(c); if (c.matches('input,textarea,select') || c.querySelector('input:not([type=hidden]),textarea,select')) continue; const mid = els.filter(x => x !== el && (c.compareDocumentPosition(x) & 4) && (x.compareDocumentPosition(el) & 4)); if (mid.some(x => !box.some(bx => bx.contains(x)))) continue; t += ' ' + c.innerText.slice(0, 40); } return t; } catch (e) { return null; } };
const log = []; let sei = false, kSei = false;
const NM = M.NM, KN = M.KN, HN = M.HN;
const isH = t => /hiragana|_hira\b|ふりがな|ひらがな|平仮名|[（(]\s*かな\s*[)）]|(^|[\s　])かな($|[\s　※*＊必])/.test(t);
const cls = (t, ty) => {
  t = String(t || '').replace(/mail_?form\w*|form_?mail\w*|メールフォーム/gi, ' ');   // name="mailform1" などはフォームの仕組みの名前。メール欄の印にしない（会社名・氏名まで メールアドレスで埋めた）
  if (/mail|メール/i.test(t)) return M.email;
  if (/(^|[^\d-])\d{3}-\d{4}(?![\d-])/.test(t) && !/電話|tel|phone|fax/i.test(t)) return M.zip;   // 入力例が 123-4567 の欄は郵便番号
  if (/fax|ファックス|ＦＡＸ/i.test(t)) return '';
  if (/郵便|zip|postal|post_?code|yubin|〒/i.test(t)) return /ハイフンなし|ハイフン不要|ハイフンを除|例.{0,3}\d{7}(?!\d)/.test(t) ? M.zipN : M.zip;
  if (/電話|tel|phone|携帯/i.test(t)) return /ハイフンなし|半角数字のみ|例.{0,3}0\d{9,10}(?!\d)/.test(t) ? M.telN : M.tel;
  if (/都道府県|pref(?!er)/i.test(t)) return M.pref;
  if (/建物|アパート|マンション|ビル名|部屋/i.test(t)) return M.building;
  if (/市区町村.{0,3}番地/i.test(t)) return M.cityStreet;
  if (/市区町村|city/i.test(t)) return M.city;
  if (/番地/i.test(t)) return M.street;
  if (/住所|所在地|address/i.test(t)) return M.addrFull;
  if (/url|ホームページ|サイト/i.test(t)) return P.nourl ? '' : M.url;
  if (/件名|subject|タイトル/i.test(t) && !/役職/.test(t)) return SUBJ;
  if (/部署|所属|department/i.test(t)) return M.dept;
  if (/役職|position/i.test(t)) return M.title;
  if (/紹介者|ご紹介/.test(t)) return '';
  if (/業種/.test(t)) return M.industry;
  if (kSei && /(フリガナ|カナ|kana|ふりがな|ひらがな|メイ|mei)/i.test(t)) return isH(t) || kSei === 'h' ? M.meiH : M.meiK;
  if (sei || kSei || /名前|氏名|name|担当/i.test(t)) { const ex = (t.match(/例[)）:：]?\s*([ァ-ヶー]{2,}[ァ-ヶー\s　]*|[ぁ-んー]{2,}[ぁ-んー\s　]*)/) || [])[1]; if (ex) { const h = /[ぁ-ん]/.test(ex), full = ex.replace(/[\s　]/g, '').length >= 5; return kSei ? (h ? M.meiH : M.meiK) : full ? (h ? HN : KN) : (h ? M.seiH : M.seiK); } }
  if (sei && !/(フリガナ|カナ|kana|ふりがな|ひらがな|rub|yomi|読み|よみ)/i.test(t) && !isH(t)) return M.mei;
  if (/(フリガナ|カナ|kana|ふりがな|ひらがな|hiragana|rub(y)?\b|_rub|yomi|読み|よみ)/i.test(t) || isH(t)) { const h = isH(t) || /(^|[\s　])(せい|めい)([\s　]|$)/.test(t); return /セイ|せい|姓|last|sei/i.test(t) ? (h ? M.seiH : M.seiK) : (/メイ|めい|first|mei/i.test(t) ? (h ? M.meiH : M.meiK) : (h ? HN : KN)); }
  { const tk = t.split(/[\s\u3000]+/).map(x => x.replace(/[※*＊（()）]|必須/g, '')); if (tk.includes('セイ')) return M.seiK; if (tk.includes('メイ')) return M.meiK; if (tk.includes('せい')) return M.seiH; if (tk.includes('めい')) return M.meiH; }
  if (/ローマ字|romaji|alphabet|英字/i.test(t)) return /姓名|氏名|full/i.test(t) ? M.roma : /姓|last|sei/i.test(t) ? M.romaSei : (/名|first|mei/i.test(t) ? M.romaMei : M.roma);
  if (/会社|法人|社名|貴社|企業|団体|組織|勤務先|company|organization|employer|屋号/i.test(t)) return M.company;
  if (/(姓|last_?name|(^|[^a-z])sei\b|name_?0?1\b|name1\b)/i.test(t)) return M.sei;
  if (/(first_?name|mei\b)/i.test(t)) return M.mei;
  if (/氏名|名前|name|担当|漢字|kanji/i.test(t)) return NM;
  return null;
};
// 見出しで決まらなかった欄だけ、入力例から決める（例：山田 → 姓、例：ヤマダ → セイ）。FAX の欄には入れない
const guess = t => { if (/fax/i.test(t)) return null; const a = /山田/.test(t), b = /太郎|花子/.test(t), ka = /ヤマダ/.test(t), kb = /タロウ|ハナコ/.test(t), ha = /やまだ/.test(t), hb = /たろう|はなこ/.test(t); if (/株式会社|（株）|\(株\)/.test(t)) return null; if (a && b) return NM; if (a) return M.sei; if (b) return M.mei; if (ka && kb) return KN; if (ka) return M.seiK; if (kb) return M.meiK; if (ha && hb) return HN; if (ha) return M.seiH; if (hb) return M.meiH; if (/例.{0,3}\d{7}(?!\d)/.test(t)) return M.zipN; return null; };
// ── 同意の決まり（12/26）。選んでよいのは「個人情報の取り扱い・プライバシーポリシー・規約」の確認か同意だけ。
// 断る言葉を並べる方法は言い換えで漏れたので、許す言葉を全部取り除いて、漢字・カタカナ・英字が1つも残らない文だけを許す。知らない言葉が残れば選ばない（送らずに残る）
const XTRA = /第(三|３|3)者|共同利用|共有|(関連|関係|グループ|提携|協力|委託|取引)(会社|企業|先|各社)|(情報|データ).{0,6}提供(?!いただ|頂)|提供(すること|の同意|に(同意|承諾))|メルマガ|メール(マガジン|配信|ニュース)|ニュースレター|news\s*letter|配信|[おご]?知らせ|おしらせ|[ご御]案内|ご提案|[ご御]紹介|広告|宣伝|販促|キャンペーン|マーケティング|プロモーション|marketing|promotion|third.?part|subscribe|受け?取|うけと|購読|会員|セミナー|おすすめ|お得|掲載|撮影|契約|購入|支払|課金|料金|有料|キャンセル/i;
const RECV = /メルマガ|メールマガジン|ニュースレター|配信|購読|受け?取|第(三|３|3)者|提供.{0,4}(同意|承諾)|subscribe/i;   // 同意の言葉が無くても、ついでに選んではいけない選択肢
const NEGA = /しない|しません|できない|できません|致しません|いたしません|不同意|拒否|いいえ|ではない|ではありません|disagree|do not|don't|\bnot?\b/i;
const OKW = /プライバシー\s*[・･]?\s*ポリシー|プライバシー|privacy\s*policy|privacy|terms\s*(of\s*(use|service))?|conditions|個人情報の?保護に関する|個人情報法?|(?<!の)個人、|入力情報|個人データ|情報セキュリティ|セキュリティ|保護方針|基本方針|方針|ポリシー|利用規約|規約|規定|保護|管理|利用目的|取り?扱い?方?|扱い?|クリック|記述|個人情報法|収集|法人情報|利用|書|次へ?|取得|に関する|関する|事項|内容|文章|全文|文|条件|注意|上記|下記|以下|左記|前記|本件|本|当社|弊社|当サイト|貴社|当|記載|定め|説明|承知|確認|同意|承諾|了承|了解|理解|読み?|一読|必須の質問|必須|必要|選択|送信|入力|画面|進み?む?|問い?合わ?せ|フォーム|チェック|項目|場合|方|上で?|際|前|後|意思|御|頂|戴|致|願|下さい|下|済み?|有|無(?=の)|事|為|い?た?だ|\b(i|we|you|have|has|read|and|agree|agreed|accept|accepted|confirm|confirmed|consent|understand|understood|to|the|our|your|this|above|with|of|on|do|yes|ok|required|please|check|company|website|site|personal|information|data|handling)\b/gi;
const rest = t => String(t || '').replace(/[Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(OKW, ' ').replace(/[^\p{Script=Han}\p{Script=Katakana}\p{Script=Latin}]/gu, '').replace(/ー/g, '');
// 「ご同意いただけない場合は送信できません」という注意書きは、断りの言葉ではないので外して読む
const plain = t => String(t || '').replace(/[^。※*\n]*(同意|承諾)(しない|されない|いただけない|頂けない)(場合|とき|方)[^。\n]*(ません|ない)。?/g, x => XTRA.test(x) ? x : ' ');
const pureOk = t => { t = plain(t); return !XTRA.test(t) && !rest(t); };                                  // 許す言葉だけでできている文か
const ASKW = /同意|承諾|了承|了解|確認|読|agree|accept|consent|read/i, TOPIC = /プライバシー|個人情報|個人データ|規約|ポリシー|保護方針|privacy|terms|policy/i;
const YESW = /^\s*(はい|yes\b|ok\b|同意|承諾|了承|了解|(内容を)?確認|読みました|希望(する|します)|受け?取|i\s+(have|agree|accept)|agree|accept)/i;   // 「はい」の側の選択肢
const CHOICE2 = /同意|承諾|了承|agree|accept|^\s*希望(する|します|しない|しません)|受け?取|配信|購読|^\s*(はい|いいえ|yes|no)(?![a-zぁ-ん])/i;                          // 同意や受け取りを選ぶ欄の選択肢
// 見出し（title）・説明（desc）・選択肢（opt）から、同意として選んでよいか。見出しと選択肢のどちらかが、何への同意か（個人情報・規約）を言っていること
const agreeOk = (title, opt, desc = '') => YESW.test(opt) || TOPIC.test(opt) || /同意|承諾|了承/.test(opt) ? !NEGA.test(plain(opt)) && pureOk(opt) && pureOk(title) && !/(しない|できない|ない)(場合|方|とき)|不同意/.test(plain(title)) && TOPIC.test(title + ' ' + opt + ' ' + desc) && ASKW.test(title + ' ' + opt) && !XTRA.test(noShare(desc)) : false;
// 「第三者に提供することはありません」という説明だけは、提供への同意ではないので外して読む
const noShare = t => String(t || '').replace(/[^。\n]*第(三|３|3)者[^。\n]*(ありません|しません|いたしません|致しません)。?/g, ' ');
// 普通のフォームの丸・選択欄。見出しが読めず「同意する」だけのときは、これまでどおり規約への同意と読む（見出しに知らない言葉があれば選ばない）
const agreeN = (head, opt) => agreeOk(head, opt) || (/同意|承諾|了承/.test(opt) && !TOPIC.test(head) && agreeOk(head + ' 個人情報', opt));
// 長い説明は見出しにしないが、最後の文が受け取りや提供への同意を尋ねていれば、それを見出しとして読む
const tailQ = x => { const l = noShare(x).split(/[。\n]/).map(a => a.trim()).filter(Boolean).pop() || ''; return RECV.test(l) && ASKW.test(l) ? l.slice(0, 160) : ''; };
// 普通のフォームの、その欄の見出し（th・dt・legend・aria-labelledby。説明の長文は見出しにしない）
const headOf = el => { const a = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(i => document.getElementById(i)).filter(Boolean).map(e => e.innerText || '').join(' ').trim(); if (a) return a.slice(0, 160);
  const g = el.closest('[role=radiogroup],[role=group]'); if (g) { const x = (g.getAttribute('aria-label') || '') || (g.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(i => document.getElementById(i)).filter(Boolean).map(e => e.innerText || '').join(' '); if (x.trim()) return x.trim().slice(0, 160); }
  const f = el.closest('fieldset'), l = f && f.querySelector('legend'); if (l && l.innerText.trim()) return l.innerText.trim().slice(0, 160);
  const tr = el.closest('tr'), th = tr && tr.querySelector('th'); if (th && !th.contains(el)) return th.innerText.trim().slice(0, 160);
  let d = el.closest('dd'); while (d && d.tagName !== 'DT') d = d.previousElementSibling; if (d) return d.innerText.trim().slice(0, 160);
  let b = el.closest('label') || el; for (let i = 0; i < 4 && b && b !== document.body && b.tagName !== 'FORM'; i++, b = b.parentElement) { const q = b.previousElementSibling; if (q && !q.querySelector('input,select,textarea') && !/^(INPUT|SELECT|TEXTAREA|SCRIPT|STYLE|BR)$/.test(q.tagName)) { const x = (q.innerText || '').trim(); if (x && x.length <= 160) return x; if (x) return tailQ(x); } if (q && q.querySelector('input,select,textarea')) return ''; }
  return ''; };
const reqOf = (el, t) => el.required || el.getAttribute('aria-required') === 'true' || /必須|※|[*＊]/.test(t);
// その他が無い選択欄の選び方（従業員数・部署・役職・年齢など）。決まらない必須の欄は「全般・一般」、それも無ければ最後の選択肢
const selPick = (el, ops, t) => { t = t + ' ' + ((ops[0] && ops[0].text) || ''); if (M.city && ops.some(x => x.text.trim() === M.city)) return ops.find(x => x.text.trim() === M.city); const real = ops.filter((x, i) => x.value !== '' && !(i === 0 && /選択|選んで|---|－－|please|select/i.test(x.text)));
  if (!real.length) return null;
  if (/従業員|社員数|規模|人数|employee|numofemp/i.test(t + el.name)) return real.find(x => /^\s*(1|0)\s*[-~〜～]|未満|以下/.test(x.text)) || real[0];
  if (/部署|部門|department|職種/i.test(t + el.name)) return real.find(x => /経営|企画|営業|事業開発/.test(x.text)) || real.find(x => /その他/.test(x.text));
  if (/役職|title|position|職位/i.test(t + el.name)) return real.find(x => /役員|経営|代表|部長/.test(x.text));
  if (/年齢|年代|age/i.test(t + el.name)) return real.find(x => /^\s*30|30代|30～|30~/.test(x.text));
  if (/業種|industry/i.test(t + el.name)) return real.find(x => /情報通信|IT|ソフト|サービス/.test(x.text));
  if (/市区|郡|city/i.test(t + el.name)) return real.find(x => M.city && x.text.includes(M.city));
  return real.find(x => /全般|一般|会社について|当社について|総合|その他/.test(x.text)) || (real.some(x => CHOICE2.test(x.text)) || TOPIC.test(headOf(el)) ? real.find(x => agreeN(headOf(el), x.text)) || real.find(x => /希望しない|不要/.test(x.text)) || null : reqOf(el, t) ? real[real.length - 1] : null); };
// 本文欄の字数の上限（maxlength か、近くの「500文字以内」などの注意書き）。無ければ 0
const bodyLimit = el => { const ml = el.maxLength > 0 ? el.maxLength : 0; const t = (((el.closest('td,dd,li,p,div') || {}).innerText || '') + ' ' + ((el.parentElement && el.parentElement.parentElement && el.parentElement.parentElement.innerText) || '')).slice(0, 600); const m = t.match(/(\d{3,5})\s*(文字|字)\s*(以内|まで|以下)/); const tl = m ? parseInt(m[1], 10) : 0; const L0 = ml && tl ? Math.min(ml, tl) : (ml || tl); return P.limit ? (L0 ? Math.min(L0, P.limit) : P.limit) : L0; };   // P.limit は送ったあとのエラー文で分かった上限
// 本文にURLを書けないフォーム向け: 予約ページの案内を「メールまたはお電話で」に言い換え、ほかのURLも取り除く
const U = t => P.nourl ? (BODYN[t] || t) : P.bodies[t];
for (const el of els) {
  const o = own(el), b = broad(el), ty = (el.type || '').toLowerCase(); if (['hidden','submit','button','image','file','reset'].includes(ty)) continue;
  if (el.tagName === 'TEXTAREA') { const lim = bodyLimit(el); let bd = U('full'), tag = P.nourl ? ' (URLなし)' : ''; if (lim && bd.length > lim) { bd = U('short'); tag += ' (短い本文 上限' + lim + '字)'; } if (lim && bd.length > lim) { bd = U('mini'); tag += ' (最短の本文 上限' + lim + '字)'; } if (lim && bd.length > lim) { bd = U('micro'); tag += ' (いちばん短い本文 上限' + lim + '字)'; } if (lim && bd.length > lim) { log.push('BODY_TOO_LONG 上限' + lim + '字'); continue; } set(el, bd); log.push((el.name || el.id) + '<=BODY' + tag); continue; }
  if (el.tagName === 'SELECT') { const ops = [...el.options]; const pick = /都道府県|pref(?!er)/i.test(o + b) || ops.some(x => x.text === '北海道') ? ops.find(x => x.text.includes(M.prefShort)) : ((C && ops.find(x => x.text.includes(C))) || ops.find(x => /その他|上記以外/.test(x.text)) || (/業種/.test(o + b) ? ops.find(x => /情報通信|IT|サービス業/.test(x.text)) : null) || ops.find(x => /希望なし|指定なし|特になし|いつでも/.test(x.text)) || selPick(el, ops, o + ' ' + b)); if (pick) { el.value = pick.value; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); el.setAttribute('data-fo-val', pick.value); log.push('SEL ' + el.name + '=' + pick.text); } else log.push('SEL?? ' + el.name + ' ' + ops.map(x => x.text).join('/').slice(0, 80)); continue; }
  if (ty === 'checkbox') { const lt = ((el.labels && el.labels[0]) ? el.labels[0].innerText : '') + ' ' + el.value; const around = (el.name + ' ' + el.id + ' ' + ((el.parentElement && el.parentElement.innerText) || '').slice(0, 80) + ' ' + ((el.closest('td,dd,li,p,div') || {}).innerText || '').slice(0, 120)); const tick = () => { if (!el.checked) { try { (vis(el) || !(el.labels && el.labels[0]) ? el : el.labels[0]).click(); } catch (e) {} } if (!el.checked) { el.checked = true; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } }; if (/(営業|セールス|売り込み|勧誘).{0,15}(ではありません|ではない|でない|目的ではな|に該当しません)/.test(lt + around)) { log.push('cb-skip 営業でない確認'); continue; } if ((/(営業|セールス).{0,6}(目的|の方|のご連絡|のお問い合わせ).{0,20}(チェック|選択|☑)|営業目的(です|の方|のご連絡)/.test(lt + ' ' + around + ' ' + broad(el)) || /^\s*(営業目的|営業目的です|営業目的のお問い合わせ|営業のご案内|セールス目的)\s*$/.test((el.labels && el.labels[0]) ? el.labels[0].innerText : '')) && !/(ではありません|ではない|でない|以外)/.test(lt) && !/受け?取|配信|購読/.test(lt + ' ' + around + ' ' + headOf(el)) && document.querySelectorAll('input[type=checkbox][name="' + el.name + '"]').length <= 1 && ((el.closest('dd,td,fieldset,.form-group') || (el.parentElement && el.parentElement.parentElement) || el).querySelectorAll('input[type=checkbox]').length <= 1)) { tick(); log.push('CB 営業目的の申告 ' + el.checked); continue; } /* 「営業目的」の単独の欄は正直に申告する（12/08 レジェンダで空欄のまま送った）。職種・部署などの選択肢の「営業」は申告ではない（12/10 ファイン工業で求人の職種に印を付けた） */ const LB = ((el.labels && el.labels[0]) ? el.labels[0].innerText : '').trim() || ((el.parentElement && el.parentElement.innerText) || '').trim().slice(0, 160), HD = headOf(el); if (RECV.test(LB) || RECV.test(HD) || (/同意|承諾|了承|agree|accept/i.test(LB + HD) && (NEGA.test(plain(LB)) || !pureOk(LB) || !pureOk(HD)))) { log.push('cb-skip 決めない同意 ' + (HD + '/' + LB).slice(0, 40)); continue; } if (agreeOk(HD, LB) || /同意|プライバシー|個人情報|privacy|agree|規約|送信確認|確認しました|チェック済|確認済/i.test(lt + ' ' + el.name) || (/同意|承諾|agree|accept/i.test(around) && !/メルマガ|メールマガジン|配信を?希望|お知らせを受け取/.test(around) && document.querySelectorAll('input[type=checkbox][name="' + el.name + '"]').length <= 1)) { tick(); log.push('agree ' + el.checked); } else if (C && lt.includes(C)) { tick(); log.push('CB ' + lt.slice(0, 15)); } else log.push('cb-skip ' + lt.slice(0, 12)); continue; }
  if (ty === 'radio') continue;
  const l0 = lab(el), n0 = near(el); const a0 = el.name + ' ' + el.id; /* name や id に 郵便番号・FAX とある欄は、入力例などの文より name を優先する */ let v = /kana|furi|ruby|rubi|yomi|hiragana/i.test(a0) && !/mail/i.test(a0) ? cls('フリガナ ' + (/hira/i.test(a0) ? 'ひらがな ' : '') + a0 + ' ' + l0 + ' ' + (n0 || '') + ' ' + ((el.parentElement && el.parentElement.innerText) || '').slice(0, 60), ty) : (ty === 'email' || (/mail(?!_?form)/i.test(a0.replace(/form_?mail\w*/gi, ' ')) && !/fax/i.test(a0)) || /@\w/.test(el.placeholder || '')) ? M.email : /郵便|zip|postal|post_?code|yubin|fax|ファックス/i.test(a0) ? cls(a0 + ' ' + l0 + ' ' + (n0 || ''), ty) : (l0 ? cls(l0, ty) : null);   /* name や id に kana とある欄は、ふりがなと決める */ if (v === null) v = cls(n0 === null ? o : n0, ty); if (v === null) v = cls(b, ty); if (v === null) v = guess(l0 + ' ' + (n0 || '')); if (v === null) { let p = el.parentElement; for (let i = 0; i < 4 && p; i++, p = p.parentElement) { if (p.querySelectorAll('input:not([type=hidden]),textarea,select').length > 3) break; const tx = (p.innerText || '').trim(); if (tx.length > 1) { v = cls(tx.slice(0, 60), ty); break; } } }
  if (v === null && ty === 'tel') v = M.tel;
  { const hint = ((n0 || o) + ' ' + ((el.nextElementSibling && el.nextElementSibling.innerText) || '') + ' ' + ((el.parentElement && el.parentElement.innerText) || '') + ' ' + ((el.closest('td,dd,li,p') || {}).innerText || '') + ' ' + ((el.closest('td,dd') || {}).innerText || '').slice(0, 200) + ' ' + ((el.parentElement && el.parentElement.nextElementSibling && el.parentElement.nextElementSibling.innerText) || '').slice(0, 80)).slice(0, 700); const noH = /(ハイフン|ﾊｲﾌﾝ)[（(]?[-ー－]?[)）]?\s*(なし|無し|無しで|不要|抜き|を除|は不要|を入れず|は入れず|はいりません|無)|数字のみ|半角数字7桁|区切りなし/.test(hint); if (noH && v === M.tel) v = M.telN; if (noH && v === M.zip) v = M.zipN; }
  sei = v === M.sei; kSei = v === M.seiK ? 'k' : (v === M.seiH ? 'h' : false);
  if (v) { set(el, v); log.push((el.name || el.id).slice(0, 25) + '<=' + v.slice(0, 12) + '  [' + (n0 === null ? o : n0).trim().slice(0, 20) + ']'); } else log.push('?? ' + (el.name || el.id) + ' :: ' + (o + ' | ' + b).slice(0, 60));
}
const grp = e => e.closest('td,dd,li,p,tr,.form-group,.row') || e.parentElement;
const _sp = (full, parts, same) => { const fs = els.filter(e => e.tagName === 'INPUT' && e.value === full); const gs = new Map(); for (const e of fs) { const k = grp(e); gs.set(k, (gs.get(k) || []).concat(e)); } let done = false; for (const a of gs.values()) if (a.length === parts.length) { a.forEach((e, i) => set(e, parts[i])); done = true; } if (!done && !same && fs.length === parts.length && fs.every((e, i) => i === 0 || els.indexOf(e) === els.indexOf(fs[i - 1]) + 1)) { fs.forEach((e, i) => set(e, parts[i])); done = true; } if (done) log.push('SPLIT ' + parts.join('|')); };
_sp(M.tel, M.telParts); _sp(M.zip, M.zipParts); _sp(M.telN, M.telParts); _sp(M.zipN, M.zipParts);
_sp(NM, [M.sei, M.mei], true); _sp(KN, [M.seiK, M.meiK], true); _sp(HN, [M.seiH, M.meiH], true);
{ const ad = els.filter(e => e.tagName === 'INPUT' && e.value.includes(M.street)); if (ad.length === 2) { set(ad[0], M.addr); set(ad[1], M.building); log.push('SPLIT addr'); } }
// 本物の input ではない選択肢（Google フォームの div[role=radio] / div[role=checkbox]）。必須で未選択のものだけ選ぶ。決められなければ選ばずに残す（推測で事実と違う申告をしない）
{ const nm = o => (o.getAttribute('aria-label') || o.getAttribute('data-value') || o.innerText || '').trim().replace(/[:：]$/, '');
  const groups = new Map(); for (const o of document.querySelectorAll('[role=radio],[role=checkbox]')) { if (o.tagName === 'INPUT' || o.querySelector('input') || !vis(o) || o.getAttribute('aria-disabled') === 'true') continue; const box = o.closest('[role=radiogroup],[role=list][aria-labelledby],[role=group]'); if (box) groups.set(box, (groups.get(box) || []).concat(o)); }
  for (const [box, os] of groups) { const ids = (box.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(i => document.getElementById(i)).filter(Boolean); const title = ids.map(e => (e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '')).join(' ').trim();
    if (os.some(o => o.getAttribute('aria-checked') === 'true')) continue;
    if (box.getAttribute('aria-required') !== 'true' && !/必須|[*＊]/.test(title)) continue;
    const by = re => os.find(o => re.test(nm(o))), n1 = o => { const m = nm(o).replace(/,/g, '').match(/\d+/); return m ? +m[0] : Infinity; };
    const notSales = /(営業|セールス|売り込み|勧誘).{0,15}(ではありません|ではない|でない|目的ではな|に該当しません|しない)/.test(title), sales = !notSales && /(営業|セールス).{0,8}(目的|のご連絡|のお問い合わせ|のご案内).{0,8}(ですか|でしょうか|の場合|\?|？)/.test(title) && !/受け?取|受け|配信|希望|同意|承諾|よろしい|許可/.test(title);
    const size = /従業員|社員数|規模/.test(title) || os.filter(o => /\d\s*(名|人)/.test(nm(o))).length >= 3;
    // 説明文（見出しの下の文）も読む。同意の範囲がそこに書かれていることがある
    const item = box.closest('[role=listitem]') || box; const desc = os.reduce((t, o) => t.replace(nm(o), ' '), (item.innerText || '').replace(title, ' '));
    const head = title.replace(/必須の質問/g, ' ');
    const p = notSales ? by(/^(いいえ|違います|no)$/i) : sales ? by(/^(はい|そうです|yes)$/i) : size ? (os.find(o => /未満|以下/.test(nm(o)) && n1(o) <= 50) || os.reduce((a, o) => n1(o) < n1(a) ? o : a, os[0]))
      : (C && os.find(o => nm(o).includes(C) && !(CHOICE2.test(nm(o)) && XTRA.test(nm(o))))) || by(/^その他|上記以外/) || os.find(o => agreeOk(head, nm(o), desc)) || (os.some(o => CHOICE2.test(nm(o))) || TOPIC.test(head) ? null : by(/^(法人|会社|企業|団体)/) || by(/全般|一般/));
    if (!p) { log.push('ARIA?? ' + title.slice(0, 20) + ' ' + os.map(nm).join('/').slice(0, 60)); continue; }
    p.click(); log.push('ARIA ' + title.slice(0, 20) + '=' + nm(p).slice(0, 20) + ' ' + p.getAttribute('aria-checked'));
    if (/^その他/.test(nm(p))) for (const e of box.querySelectorAll('input[type=text]')) if (/その他/.test(e.getAttribute('aria-label') || '') && !e.value) { set(e, M.other); log.push('OTHER ' + nm(p)); } } }
const g = {}; for (const r of [...document.querySelectorAll('input[type=radio]')].filter(r => !r.disabled && r.name && (els.includes(r) || (() => { let a = r.parentElement; for (let i = 0; i < 5 && a; i++, a = a.parentElement) if (vis(a)) return true; return false; })()))) (g[r.name] ||= []).push(r);
const rl = r => ((r.labels && r.labels[0]) ? r.labels[0].innerText : '') + ' ' + r.value;
// 従業員数・規模の選択は、いちばん小さい区分を選ぶ（必須で最後の選択肢にすると「5000名以上」など事実と違う申告になる。12/08 レジェンダ）
const num1 = r => { const m = rl(r).replace(/,/g, '').match(/\d+/); return m ? +m[0] : Infinity; };
const sizeQ = (n, rs) => /従業員|社員数|規模|人数|employee|numofemp|staff/i.test(n + ' ' + ((rs[0].closest('tr,dl,fieldset,.form-group,li') || {}).innerText || '').slice(0, 60)) || rs.filter(r => /\d\s*(名|人)/.test(rl(r))).length >= 3;
const smallest = rs => rs.find(r => /未満|以下/.test(rl(r)) && num1(r) <= 50) || rs.reduce((a, r) => num1(r) < num1(a) ? r : a, rs[0]);
for (const [n, rs] of Object.entries(g)) { const LR = r => ((r.labels && r.labels[0]) ? r.labels[0].innerText.trim() : '') || r.value; const HR = headOf(rs[0]);
  if ((rs.some(r => CHOICE2.test(LR(r))) || TOPIC.test(HR)) && !sizeQ(n, rs)) { const last = rs[rs.length - 1]; const q = rs.find(r => agreeN(HR, LR(r))) || rs.find(r => /希望しない|不要/.test(LR(r))) || (C && rs.find(r => LR(r).includes(C) && !YESW.test(LR(r)) && !RECV.test(LR(r)))) || rs.find(r => /その他|上記以外/.test(LR(r))) || (!YESW.test(LR(last)) && !XTRA.test(HR + ' ' + LR(last)) && !TOPIC.test(HR + ' ' + LR(last)) && rs.some(r => reqOf(r, HR)) ? last : null);
    if (q) { try { (vis(q) || !(q.labels && q.labels[0]) ? q : q.labels[0]).click(); } catch (e) {} if (!q.checked) { q.checked = true; q.dispatchEvent(new Event('input', {bubbles: true})); q.dispatchEvent(new Event('change', {bubbles: true})); } log.push('RAD ' + n + '=' + LR(q).slice(0, 15)); } else log.push('RAD?? 決めない同意 ' + n + ' ' + HR.slice(0, 20) + ' ' + rs.map(r => LR(r).slice(0, 10)).join('/')); continue; }
  const p = rs.find(r => rl(r).replace(r.value, '').trim() === M.pref || r.value === M.pref) || (sizeQ(n, rs) ? smallest(rs) : null) || (C && rs.find(r => rl(r).includes(C))) || rs.find(r => /その他|上記以外/.test(rl(r))) || rs.find(r => /同意|agree|I have read|承諾/i.test(rl(r))) || rs.find(r => /法人|会社|団体|企業|corporate|business/i.test(rl(r)) && !/個人/.test(rl(r))) || rs.find(r => /希望しない|不要/.test(rl(r))) || rs.find(r => /e-?mail|メール/i.test(rl(r)) && !RECV.test(rl(r))) || rs.find(r => /国内|日本/.test(rl(r))) || (rs.some(r => reqOf(r, ((r.closest('tr,dl,fieldset,.form-group,li') || {}).innerText || '').slice(0, 60))) ? rs[rs.length - 1] : null); if (p) { try { (vis(p) || !(p.labels && p.labels[0]) ? p : p.labels[0]).click(); } catch (e) {} if (!p.checked) { p.checked = true; p.dispatchEvent(new Event('input', {bubbles: true})); p.dispatchEvent(new Event('change', {bubbles: true})); } log.push('RAD ' + n + '=' + rl(p).slice(0, 15)); } else log.push('RAD?? ' + n + ' ' + rs.map(r => rl(r).slice(0, 10)).join('/')); }
// 「その他」を選んだときに必須になる補足欄（item_other など）に一言入れる
{ const chose = log.some(l => /^(RAD|SEL|CB) .*(その他|上記以外|other)/i.test(l));
  if (chose) for (const e of els) { if (e.tagName !== 'INPUT' || !['text', ''].includes((e.type || '').toLowerCase()) || e.value) continue;
    const t = e.name + ' ' + e.id + ' ' + (e.placeholder || '') + ' ' + ((e.parentElement && e.parentElement.innerText) || '').slice(0, 40);
    if (/other|その他|sonota|上記以外|具体的|詳細/i.test(t) && !/fax|tel|mail|url/i.test(t)) { set(e, M.other); log.push('OTHER ' + (e.name || e.id)); } }
  for (const r of [...document.querySelectorAll('input[type=radio]:checked,input[type=checkbox]:checked')].filter(r => /その他|上記以外|other/i.test(((r.labels && r.labels[0]) ? r.labels[0].innerText : '') + ' ' + r.value))) { const box = r.closest('td,dd,li,fieldset') || r.parentElement; const tx = box ? [...box.querySelectorAll('input[type=text],input:not([type])')] : []; const near = tx.length <= 2 && tx.find(x => !x.value && vis(x) && !/fax|tel|mail|url|zip/i.test(x.name + x.id)); if (near) { set(near, M.other); log.push('OTHER2 ' + (near.name || near.id)); } } }
{ for (const e of els) { const v = e.getAttribute('data-fo-val'); if (![NM, KN, HN].includes(v)) continue; const ph = (e.placeholder || '').replace(/^例\s*[)）:：]?\s*/, '');
    if (/^[ァ-ヶー]{4,}$|^[ぁ-んー]{4,}$|^[一-龥々]{3,}$/.test(ph)) { set(e, v.replace(/[\s\u3000]/g, '')); log.push('NOSP ' + (e.name || e.id)); } } }
{ for (const e of els) { if (e.tagName !== 'INPUT' || !['text', ''].includes((e.type || '').toLowerCase()) || e.value) continue; const t = (lab(e) + ' ' + (near(e) || '') + ' ' + ((e.closest('tr,dl,li,.form-group') || {}).innerText || '').slice(0, 60));
    if (/製品名|商品名|品名|品番|型番|サービス名/.test(t) && reqOf(e, t)) { set(e, '該当なし'); log.push('NA ' + (e.name || e.id)); } } }
// ブラウザ自体の入力チェック（pattern・type・maxlength）で弾かれる値を、言い換えた値で入れ直す
{ const ALT = {}; const add = a => a.forEach(v => ALT[v] = a);
  add([NM, M.NM0, M.NMh]); add([KN, M.KN0, HN, M.HN0, M.KNh]); add([HN, M.HN0, KN, M.KN0]);
  add([M.seiK, M.seiH]); add([M.meiK, M.meiH]); add([M.seiH, M.seiK]); add([M.meiH, M.meiK]);
  add([M.tel, M.telN]); add([M.zip, M.zipN]); add([M.telN, M.tel]); add([M.zipN, M.zip]);
  for (const e of els) { const v = e.getAttribute('data-fo-val'); if (!v || e.tagName !== 'INPUT' || !ALT[v]) continue;
    const bad = x => { const tl = e.maxLength > 0 && x.length > e.maxLength; return tl || !e.checkValidity(); };
    if (!bad(v)) continue;
    for (const a of ALT[v]) { if (a === v) continue; set(e, a); if (!bad(a)) { log.push('FIXV ' + (e.name || e.id) + ' ' + v + '→' + a); break; } }
    if (bad(e.value)) { set(e, v); log.push('INVALID ' + (e.name || e.id) + ' ' + (e.validationMessage || 'maxlength').slice(0, 40)); } } }
{ const cg = {}; for (const c of els.filter(e => e.type === 'checkbox' && e.name)) (cg[c.name] ||= []).push(c);
  for (const [n, cs] of Object.entries(cg)) { if (cs.length < 2 || cs.some(c => c.checked)) continue; let box = cs[0].parentElement; while (box && !cs.every(c => box.contains(c))) box = box.parentElement; const prev = box && (box.previousElementSibling || (box.parentElement && box.parentElement.previousElementSibling)); const t = ((prev && prev.innerText) || '').slice(0, 60) + ' ' + ((box && box.parentElement && box.parentElement.innerText) || '').slice(0, 100);
    const why = /きっかけ|知った|知りになった|経路|ご覧になった|媒体/.test(t + ' ' + n); if (!(why || cs.some(c => c.required) || /必須|※|[*＊]|少なくとも|いずれか/.test(t))) continue;
    const L = c => ((c.labels && c.labels[0]) ? c.labels[0].innerText : '') + ' ' + c.value; const c = (why ? cs.find(c => /インターネット|検索|web|ウェブ/i.test(L(c))) : null) || cs.find(c => /その他|other/i.test(L(c))) || cs.find(c => /インターネット|web|ウェブ|検索/i.test(L(c)) && !RECV.test(L(c)));
    if (c) { try { (vis(c) ? c : c.labels[0]).click(); } catch (e) {} if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); } log.push('CBG ' + n + '=' + c.value.slice(0, 12)); } } }
const capV = [...document.querySelectorAll('iframe')].some(f => /recaptcha|hcaptcha|turnstile/.test(f.src) && !/size=invisible/.test(f.src) && vis(f)) || !!document.querySelector('img[src*="captcha" i], input[name*="captcha" i]');
const btns = [...document.querySelectorAll('button,input[type=submit],input[type=button],a.btn')].filter(x => vis(x)).map(x => (x.innerText || x.value || '').trim()).filter(x => x && x.length < 20);
return 'VISIBLE_CAPTCHA=' + capV + ' len=' + BODY.length + ' BTN=' + btns.join('/') + '\n' + log.join('\n');
}