# Abocado

業務システムの改修、Web・スマホアプリ開発、業務自動化を紹介する日英サイトです。

[日本語](https://my-portfolio-seven-sooty-62.vercel.app/ja) · [English](https://my-portfolio-seven-sooty-62.vercel.app/en) · [お問い合わせ](https://my-portfolio-seven-sooty-62.vercel.app/ja/contact)

## 起動と検証

Node.js 22 系を使います。Next.js 15、React 19、TypeScript、next-intl を使用しています。

```sh
npm ci
npm test
npm run lint
npm run build
npm run typecheck
npm start -- --hostname localhost --port 3077
```

[日本語のローカル版](http://localhost:3077/ja)と[英語のローカル版](http://localhost:3077/en)で確認できます。開発時は `npm run dev` を使います。

## ページと編集箇所

各言語にホーム、事例一覧、事例詳細6件、できること、ご依頼ガイド、お問い合わせがあります。言語切替は現在のパス、フィルター、ページ内の位置を示すハッシュを引き継ぎます。

| 対象 | ファイル | 編集時の確認点 |
| --- | --- | --- |
| 全体の文章・サービス・進め方 | `src/content/studio-pages.ts` | 日英で同じ内容を伝える |
| 事例一覧と絞り込み | `src/content/work-index.ts`, `src/components/WorkExplorer.tsx` | 要約と画像を事例IDに結び付ける |
| 6事例の背景・担当・実装 | `src/content/case-studies.ts`, `src/content/work-copy.ts` | 実装した範囲を原資料と照合する |
| ナビゲーション・言語切替 | `src/content/navigation.ts`, `Header.tsx`, `SettingLang.tsx` | キーボードと履歴移動も試す |
| 画面構成とスタイル | `src/app/[locale]/`, `src/app/studio-site.css` | 日英の改行、狭い幅、横向きで確認する |
| 映像とスクロール | `src/components/LightFilm.tsx`, `StudioMotion.tsx`, `OpticalPassage.ts`, `src/content/orbit.json`, `src/content/*-lens.json` | 文字の浮遊、動画の自動再生拒否、視差効果を減らす設定を試す |
| お問い合わせ | `src/components/ContactSection.tsx`, `ContactForm.tsx`, `src/app/api/contact/route.ts` | ホーム最終章と専用ページで同じフォームを使う |

本番の既存ホストのみで、サーバー側の Gmail 設定を使ってお問い合わせを受け付けます。Vercel の Production 環境で `GMAIL_USER` と `GMAIL_PASS` を設定します。宛先は `CONTACT_TO`、未指定時は送信元です。承認済みの宛先と照合できない場合や `CONTACT_FORM_ENABLED=false` の場合、送信は停止します。値をリポジトリや公開環境変数に入れないでください。

`GET /api/contact` は設定の準備状態だけを返します。SMTP の疎通や受信は別途確認が必要です。本文はログに残しません。短時間の重複と連続送信は関数インスタンスごとに制限します。開発環境とプレビューの POST は 503 を返します。ブラウザテストで送信結果を模擬する際は、外部への送信を遮断します。

トップでは羽衣がつくる輪を通って開発事例へ進みます。その先では事例写真の反射、アーチ、ガイドの青い輪が、次のページへの入口です。縦スクロールに合わせて実際のページを円形に切り抜き、WebGL 2 で内壁の反射を描画します。サイト内の主要リンクをタップまたはクリックして別のページに進むと、同じ光が短く現れます。次の操作ですぐに終了します。WebGLが利用できない環境では CSS の光に切り替えます。動きを減らす設定では通常の縦配置に戻ります。お問い合わせには専用ページと同じ送信フォームがあり、ホームのナビゲーションからは最下部の `#contact` に移動します。

公開を見合わせている旧 `/apps` と `/blog`、および配下の個別URLは、同じ言語の開発事例一覧へ転送します。元の記録は `src/content/`、旧画面・製品画像は `src/content/archive/images/` に残しています。これらは配信用の `public/` には置きません。公開リポジトリなので機密情報の保管には使えません。

## 映像と書体

[映像制作のソースと参照画像](https://github.com/appar377/my-portfolio/tree/8c090c4c9d831a46d67472eacea3f316ec92a882/optics)と[制作手順](https://github.com/appar377/my-portfolio/blob/8c090c4c9d831a46d67472eacea3f316ec92a882/.github/workflows/optics.yml)を別の作業ブランチに固定しています。Blenderで1枚の帯、青い球とライトを作成しました。帯は左の裾から輪を通り、右手前までつながっています。36個の形状を滑らかに補間し、C++17で織り目の反射と透過、光のにじみを描画します。球の色には原案から切り出した画像を使っています。12秒の映像、輪の中心を追うカメラの位置、球の画像列と軌道を同じ時計で再生します。`optics/check-loop.py` は圧縮後の動画を読み取り、つなぎ目と3領域の動きを検査します。ブラウザでの再生にBlenderやC++処理系は不要です。見出しと説明は同じ映像の時刻に合わせて穏やかに浮かび、リンクは同じ位置に残ります。停止ボタンと進捗バーはヒーローに表示しません。輪の内壁が映像を覆った時点で再生を休み、戻ると同じ時刻から続きます。`scrollCamera.ts` がホイール、トラックパッド、タッチの移動に合わせて、映像と輪と文字を同じ速度で減速させます。ページのスクロール位置はブラウザが管理し、キーボード・履歴・リンク・大きなジャンプに切り替わると補間は終わります。フッターの「動きを減らす」を選ぶと、背景を静止画に切り替え、文字の動きや画面間のトンネルも止めます。この設定はそのタブの sessionStorage にだけ記録します。端末の「動きを減らす」が有効な場合はその設定を優先し、サイト側のスイッチを隠します。

- `public/optics/` に横長・縦長の12秒ループ、静止画、写真素材とフォントを収録しています。動画は音声なし、毎秒30フレームのH.264です。
- 写真は案件を説明するイメージです。顧客名や実際の業務画面は掲載しません。
- Manrope と Noto Sans JP のサブセットを同じサイトから配信します。使用条件は同梱の `OFL-*.txt` にあります。文章に新しい漢字を加えた場合は字形を確認し、必要に応じてサブセットを再作成します。
- 以前の資料や確認用スクリプトは当時の版の記録です。現行の実行条件は下記ワークフローを参照してください。

## ブラウザ検証と公開

[Studio browser review](.github/workflows/studio-preview.yml) は、ローカルに起動したビルドをChromeとLinux版WebKitで操作します。使用するツール、参照画像の固定版、起動コマンドはワークフローに記載しています。

- `scripts/glass-review.mjs` はホームの静止画比較、ページ別の比較、日英の表示、ナビゲーション、履歴、フィルター、送信前の検証と模擬送信、axe検査を行います。比較元の画像寸法はデザインのキャンバス寸法です。実端末の解像度や元の書体を断定するものではありません。
- `scripts/webkit-review.mjs` はWebKitでの日英の主要ページ、スクロール、タップ、履歴とフィルターを確認します。MacやiPhoneの実機検査とは環境が異なります。
- `scripts/verify-public.mjs --local` は公開後と同じ読み取り検査をローカルで試します。公開後は既存ホストで各ルート、映像と書体のバイト列、PCとスマホ幅の操作を確認します。外部への投稿やフォーム操作はありません。
- GitHub Actionsの `studio-browser-review` を展開し、`review/index.html` をブラウザで開くと、原案・実画面・重ね合わせ・差分、4つの場面、日英の全ページを確認できます。`release-check/` には公開時と同じ経路の画面と検査記録があります。自動検査で判定できない箇所は実画像とキーボード操作でも確認してください。
- 作業ブランチでは `scripts/record-story.mjs` がChromeの実画面をPCとスマホ幅で収録します。最初に映像を1周期再生し、スクロールで各章を行き来する様子を `walkthrough/` に保存します。ブラウザの記録時刻を基に毎秒60コマの動画にしており、描画が間に合わなかった部分では直前のコマが続きます。実機の描画速度は端末や設定によって変わります。

公開時は対象プロジェクトと作業ブランチのテスト結果を照合し、確認したコミットだけを既存の `main` に反映します。Vercelの本番デプロイと既存URLの両方で反映を確かめます。復旧が必要な場合は、Vercelで直前の確認済みデプロイを選び、公開先と表示を再確認します。Gitでは既存の履歴を保つ修正コミットを作成し、次回の自動割り当ての状態も確認します。
