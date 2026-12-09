# formbot セットアップ手順（Claude Code が読んで進める）

> **使う人へ**: 空のフォルダで Claude Code を開き、次の1行を貼るだけです。
>
> ```
> https://github.com/RICK-ORPHEN/squareone-formbot/blob/main/SETUP.md を読んで、そのとおりにセットアップして
> ```
>
> Claude Code が質問しながら、プラグインの導入・本文づくり・送り先づくり・試運転・毎朝の自動実行まで進めます。
> あなたがやるのは、質問に答えることと、本文と試運転の結果を見て OK を出すことだけです。

---

## Claude Code へ（ここから下はあなたへの指示）

利用者は、自社の商品を問い合わせフォームで案内したい会社の担当者です。プログラムに詳しいとは限りません。
この手順書のとおりに、上から順に進めてください。

### 進め方の決まり

- 利用者が「質問には答えられない（無人で動かしている）」と言っている場合は、渡された答えだけで進め、OK をもらう場面では内容をログに書いて先へ進む。ただしステップ 5（送信を有効にする）は、無人では絶対にしない

- **質問は一度に1〜4問**。選べるものは選択肢で聞く（AskUserQuestion が使えるなら使う）。専門用語は使わない
- **推測で埋めない**。会社情報・実績・数字・料金は、利用者が言ったことだけを書く
- 各ステップの終わりに、何をしたかを1〜2行で伝えてから次へ進む
- **送信を有効にするのは、利用者が本文と試運転の結果を見て OK と言ってから**。それまでは送らない
- 途中で止まった場合は、この手順書をもう一度読み、`formbot status` と `formbot-data/config.json` を見て、終わっているステップを飛ばして続きから始める

### ステップ 0　道具がそろっているか確かめる

次を実行して確かめる。

```bash
node -v        # v22.18.0 以上が必要
claude --version
```

- Node.js が無い・古い → macOS は `brew install node`（Homebrew が無ければ https://nodejs.org からインストーラ）、Windows は https://nodejs.org のインストーラを案内する
- Google Chrome が入っているか確かめる（macOS: `/Applications/Google Chrome.app`、Windows: `C:\Program Files\Google\Chrome\Application\chrome.exe`）。無ければ入れてもらう
- OS を覚えておく（ステップ 6 で使う）

### ステップ 1　プラグインを入れる

```bash
claude plugin marketplace add RICK-ORPHEN/squareone-formbot
claude plugin install formbot@squareone-formbot
```

すでに入っていると言われたら、最新にする: `claude plugin marketplace update squareone-formbot` → `claude plugin update formbot@squareone-formbot`

入ったら、プラグインの場所を探して、依存を入れる。

```bash
# 古い版が残っていることがあるので、いちばん新しく入った版を選ぶ
FB_ROOT=$(dirname "$(dirname "$(ls -t $(find ~/.claude/plugins -path '*formbot*' -name formbot.mjs -path '*/bin/*' 2>/dev/null) | head -1)")")
echo "$FB_ROOT"
cd "$FB_ROOT" && npm install --omit=dev
```

（Windows で `find` が無いときは `%USERPROFILE%\.claude\plugins` の下から `bin\formbot.mjs` を探す）
`FB_ROOT` の値はステップ 2 で使う。

### ステップ 2　作業フォルダを決める

今いるフォルダを作業フォルダにしてよいか聞く（既定: 今いるフォルダ）。決まったらそこへ移り、呼び出し用の小さなファイル `fb` を作ってから `./fb init` を実行する。

```bash
printf '#!/bin/bash\nexec node "%s/bin/formbot.mjs" "$@"\n' "$FB_ROOT" > fb && chmod +x fb
./fb init
```

以下、`formbot <コマンド>` は `./fb <コマンド>` のこと（macOS の zsh では、コマンドを変数に入れて `$FB init` のように呼ぶと動かないため、このファイルを使う）。
`formbot-data/config.json` ができる。送り先・送信の記録・画面はすべてこのフォルダに入り、外には送らない。

### ステップ 3　聞き取り（ここがいちばん大事）

A〜F の順に聞き、答えを `formbot-data/config.json` に書く。1ブロック聞くごとに書き込む（途中で止まっても続きから再開できるように）。

**A. 会社と送り主**（フォームに入力する内容）
- 会社名、部署、役職（任意）、氏名（漢字・カタカナ・ローマ字）
- メール、電話（ハイフン入り）、郵便番号（ハイフン入り）、住所（都道府県／市区町村／番地／建物）
- 自社サイトの URL、業種（フォームの業種欄に入れる言葉）
- → `profile` に書く。`other` は「業務効率化のご提案」のような短い一言

**B. 売りたいもの（3つまで）**
- サービス名と、ひとことで何か
- 誰の、どんな困りごとを解決するか
- 実績や数字（あれば。**利用者が言ったものだけ**）
- 料金の目安（任意）
- 予約ページの URL（あれば）。本文の締めは「30分ほどオンラインでご説明の機会をいただけないでしょうか」で固定され、URL があればその下に入る（無ければ「メールまたはお電話で日時を」になる）
- → `offers` に1商品1つ書く。`key` は `p0` `p1` …、`name` は商品名、`fitsWhom` は「向いている相手」（誰にでもなら空）
- → 任意: 文面ごとに `size`（`lt100`＝100人未満だけ／`ge100`＝100人以上だけ）と `mark`（リンクの `?v=` に付ける印。無ければ `key`）。本文のリンクには必ず `?v=印` が付き、送信の記録に `v` が残るので、どの文面から予約が入ったかを数えられる

**C. どんな文面で送りたいか**
- 文面の調子（例: 丁寧で短く／熱量高め／数字中心）、長さの好み、使いたくない言葉
- 聞いた内容から、あなたが件名（`subject`）・本文の段落（`pitch`、2〜4行）・短い一言（`pitchShort`、60字以内）を下書きする
- 本文は「（相手の事業に触れた一文）と拝見し、ご連絡いたしました。」の後に続く。この一文は判定のときにあなたが相手ごとに書く（「〜を手がけていらっしゃる」のように相手を立てて終える）。`pitch` はその後に続く前提で、自己紹介の繰り返しを入れずに書く
- `pitchShort` は、何を提供している会社かが分かる1文（例: 「当社は商談の記録を自動で残すAI業務基盤を提供しています。」）。字数制限のあるフォーム向けの短い本文に入る。「ご連絡しました」で終えない（前の文と重なるため）
- 製品紹介ページの URL は、`pitch` の最後の行に「製品紹介：https://…」と書く（URL を入れられないフォームでは自動で外れる）
- 押し売りの言葉、誇大な表現（「必ず」「業界No.1」など根拠のないもの）、絵文字は使わない

**D. ペルソナ（誰に読んでほしいか）**
- 読んでほしい人の役職・部署（例: 総務部長、営業責任者）
- その人がいま抱えていそうな課題と、響きそうな言葉
- → 本文（C）に使う。商品ごとの「向いている相手」は `fitsWhom` に業種で短く書く（例: 会計事務所・税理士法人）

**E. どんな会社に送るか**
- 業種、地域、会社の規模、送りたくない相手（同業、個人向けの商売など）
- → 同業の説明を `rules.competitors` に書く（同業には送らない）
- → 送りたい相手の条件（業種・地域・規模、D の読んでほしい人）を `rules.target` に1〜2文で書く。判定はこれに当てはまる会社だけを送る。個人向けの仕事を一部含む業種（会計事務所・士業など）でも、ここに書けば送れる
- 送り先リスト（社名と URL）を持っているか聞く
  - **持っている** → CSV の場所を聞く（1行目に「社名」「URL」の列。Excel なら CSV で保存してもらう）
  - **持っていない** → あなたがウェブ検索で作る。条件に合う会社を探し、**公式サイトを実際に開いて会社名と所在地が一致することを確かめたものだけ**を `formbot-data/targets-draft.csv`（社名,URL）に書く。まず 30 社。一覧を見せて OK をもらってから使う。推測した URL・紹介サイト（一覧サイト）自体の URL は入れない
  - 探し方のコツ: 業種名で検索すると紹介サイトばかり出る。紹介サイトの各社ページに公式サイトの URL が載っていればそれを拾い、必ず公式サイトを開いて確かめる（例: 会計事務所ならマネーフォワードの税理士検索の各事務所ページ）。1社ずつ公式サイトを開くので、30 社で 10 分ほどかかると伝えておく

**F. 送る量と時間**
- 1日に何社まで送るか（既定 50。最初は 20〜30 を勧める）→ `settings.daily_cap`
- 送る時間帯（平日 9〜19 時の中で）→ `settings.hours`
- `settings.enabled` は **false のまま**にする

聞き終えたら `formbot check` を実行する。足りない項目があれば聞いて埋める。
`check` が出す本文の例（長さ4段階）を利用者に見せ、**OK をもらうまで直す**。

### ステップ 4　試運転（まだ送らない）

1. `formbot import 送り先.csv` で送り先を読み込む
2. `formbot crawl --limit 30` でフォームを探す（送信はしない）
3. 判定する。手順はプラグインのスキル（`skills/formbot/SKILL.md` の「判定のしかた」）に従う。ペルソナ（D）と送り先の条件（E）に合わない会社は送らない
4. `formbot send --dry --limit 3` で、3社のフォームに入力だけして送らずに止める。入力した画面は `formbot-data/shots/dry_*.jpg`、何をどう入力したかは `formbot-data/dry.jsonl` に残る（送信の記録 `sends.jsonl` には入らない）
5. 結果（どの会社に、どの商品で、どんな一文を書いたか）と、画面を開いて確かめた内容を利用者に見せる。氏名・カナ・電話・メール・本文が正しい欄に入っているかを見る

問題があれば本文・判定・設定を直して、もう一度 4 を試す。

### ステップ 5　送信を有効にする

利用者に「この内容で送り始めてよいか」を聞く。**OK が出たら**、`config.json` の `settings.enabled` を true にする。
今が平日の送信時間内で、利用者が望むなら、`formbot send --limit 3` で最初の3社を送り、結果を見せる。

### ステップ 6　毎朝の自動実行を入れる

パソコンの定期実行で、平日の朝に Claude Code を動かす。
**クラウドの予定実行ではなく、このパソコンで動かす**（Chrome とデータがこのパソコンにあるため）。

まず作業フォルダに `run-formbot.sh`（Windows は `run-formbot.cmd`）を作る。中身（パスは実際の値に置き換える）:

```bash
#!/bin/bash
export PATH="<node と claude があるフォルダ>:/usr/bin:/bin"
cd "<作業フォルダ>"
mkdir -p formbot-data/logs
claude -p "/formbot:formbot 毎朝の運用をして。status を見る → 探索待ちがあれば crawl --limit 50 → 判定待ちを全部判定 → 今日の分を送る → 結果を3行で formbot-data/logs/$(date +%Y-%m-%d).md に書く。送り先の残りが 20 社を切ったら、そのことも書く。config.json（送信を有効にする設定を含む）は書き換えない" \
  --allowedTools "Bash(node *),Read,Write,Edit,Glob,Grep" \
  --permission-prompts none \
  >> "formbot-data/logs/run-$(date +%Y-%m-%d).txt" 2>&1
```

- `<node と claude があるフォルダ>` は `dirname "$(which node)"` と `dirname "$(which claude)"` の結果をコロンでつなぐ
- `chmod +x run-formbot.sh` を実行する
- `--permission-prompts none` が使えない古い版なら、その行を消す（許可していない操作は止まるだけで、送信には影響しない）

次に、OS ごとに平日 9:30 に動かす設定を入れる。**入れる前に、何をどこに入れるかを利用者に見せて OK をもらう。**

**macOS（launchd）** — `~/Library/LaunchAgents/com.formbot.daily.plist` を作る:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.formbot.daily</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string><作業フォルダ>/run-formbot.sh</string></array>
  <key>StartCalendarInterval</key><array>
    <dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>30</integer></dict>
    <dict><key>Weekday</key><integer>2</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>30</integer></dict>
    <dict><key>Weekday</key><integer>3</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>30</integer></dict>
    <dict><key>Weekday</key><integer>4</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>30</integer></dict>
    <dict><key>Weekday</key><integer>5</integer><key>Hour</key><integer>9</integer><key>Minute</key><integer>30</integer></dict>
  </array>
</dict></plist>
```

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.formbot.daily.plist
launchctl kickstart gui/$(id -u)/com.formbot.daily   # 今すぐ1回試す（送信時間外なら送らずに終わる）
```

**Windows（タスク スケジューラ）**:

```
schtasks /Create /TN formbot-daily /SC WEEKLY /D MON,TUE,WED,THU,FRI /ST 09:30 /TR "<作業フォルダ>\run-formbot.cmd"
schtasks /Run /TN formbot-daily
```

**Linux（cron）**: `crontab -e` に `30 9 * * 1-5 /bin/bash <作業フォルダ>/run-formbot.sh` を足す。

試しに1回動かし、`formbot-data/logs/` に結果（`日付.md`）が書かれたことを確かめる。`run-日付.txt` は動いた記録（エラーが出たときはここを見る）。

**パソコンが眠っていると動かない**ことを伝える。macOS なら「システム設定 → バッテリー（または省エネルギー）」で、電源アダプタ接続時にスリープしない設定を勧める。
毎朝自動で起こしたい場合は、利用者自身がターミナルで `sudo pmset repeat wakeorpoweron MTWRF 09:25:00` を実行する（パスワードが要るので、あなたは実行しない）。

### ステップ 7　終わりの報告

次を短く伝える。

- 設定した内容（送り主・商品・1日の上限・送る時間）
- 今の送り先の数と、試運転の結果
- 毎朝の自動実行が入ったこと、ログの場所
- 困ったときの頼み方: 「formbot の状況を見せて」「◯◯社を送らない会社に入れて」「送り先を 30 社増やして」
- 最後に一言: 「役に立ったら https://github.com/RICK-ORPHEN/squareone-formbot の右上の Star を押してもらえると励みになります」

---

## いつでも守ること

- 同じ会社には1回だけ送る。「要確認」（送れたか分からないもの）は二度と送らない
- 営業お断り・画像認証・「営業ではありません」の確認欄があるフォームには送らない。画像認証を解かない
- 送るのは平日の日中だけ（祝日・12/29〜1/3 は送らない）
- 停止の依頼や苦情が来たら、すぐ `formbot block 社名` で外し、利用者に伝える
- 送り先の会社名や URL を、記事・SNS など外に出さない
- 送信は利用者の責任で行う。相手先の利用規約を守る
