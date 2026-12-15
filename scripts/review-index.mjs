// Self-contained local index for the browser artifact. No client scripts or external requests.
import { readdir, writeFile } from "node:fs/promises";

export async function gallery(summary, paths, regions) {
  const names = new Set(await readdir("review"));
  const link = (path, label) =>
    names.has(path) ? `<a href="${path}">${label}</a>` : `<span>${label}（未収録）</span>`;
  function photo(name, caption) {
    const f = name + ".png";
    if (!names.has(f)) return `<p>${caption}（未収録）</p>`;
    return `<figure><a href="${f}"><img src="${f}" loading="lazy" alt="${caption}"></a>
      <figcaption>${caption}</figcaption></figure>`;
  }
  const panel = (name, title) => `<article><h3>${title}</h3>
    ${photo(name+"-pair","左がデザイン案、右が実装画面")}
    <nav>${link(name+"-overlay.png","50%重ね合わせ")}${link(name+"-diff.png","RGBの差")}
    ${link(name+(name.startsWith("spread-") ? "" : "-actual")+".png","ブラウザ原本")}</nav></article>`;
  const groups = [["work","開発事例"],["services","できること"],["guide","ご依頼ガイド"],["contact","お問い合わせ"]];
  const record = (w) => `<div class="frames">
    ${[18,58,96].map(n=>photo("turn-ja-"+w+"-"+n,(n/10)+" 秒")).join("")}
    ${photo("turn-ja-"+w+"-wind","動く輪の中心へ")}</div>` +
    groups.map(([scene,title]) => `<h3>${title}</h3><div class="frames">
      ${[["-in","入口"],["-half","通過中"],["-out","出口"],["","到着"]].map(([s,c])=>
        photo("turn-ja-"+w+"-"+scene+s, title+"・"+c)).join("")}</div>`).join("");
  const sheets = [
    ["home","ホーム"],["work","開発事例"],["detail","中古車販売の事例"],["services","できること"],
    ["guide","ご依頼ガイド"],["contact","お問い合わせ"],["mobile-work","スマホの開発事例"],
    ["mobile-guide","スマホのご依頼ガイド"],
  ];
  const labels = ["ホーム","できること","開発事例","ご依頼ガイド","お問い合わせ","中古車販売","Web作業の自動化",
    "投資家向け情報","求人マッチング","メッセージ業務","ブラウザ向けカードゲーム"];
  const report = `<!doctype html><html lang="ja"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'">
    <title>Abocado ｜ 画面比較と動きの記録</title>
    <style>
    *{box-sizing:border-box}body{background:#06172c;color:#f3f7ff;font:16px/1.75 system-ui,sans-serif;margin:0 auto;padding:6vw;max-width:1720px}
    h1,h2,h3{line-height:1.4;letter-spacing:.02em}h1{font-size:clamp(32px,4.5vw,76px)}
    h2{font-size:clamp(24px,2.3vw,40px)}small,figcaption,p,span{color:#c7d4e8}
    section{margin-top:4rem;border-top:1px solid #4a6179;padding-top:1.5rem}
    a,summary{color:#a5d4ff;text-underline-offset:.3em}a:focus-visible,summary:focus-visible{outline:3px solid white;outline-offset:2px}
    img{width:100%;height:auto;display:block}figure{margin:0}figcaption{font-size:.9rem}
    nav{display:flex;gap:0 1.4rem;flex-wrap:wrap}nav a,nav span{display:inline-block;padding:.6rem 0}
    .pairs,.frames{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
    .frames{grid-template-columns:repeat(4,minmax(0,1fr))}article{margin:1rem 0}
    details{margin:1.4rem 0}summary{cursor:pointer;font-weight:650;font-size:1.2rem;padding:.5rem 0}
    table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:left;padding:12px;border-bottom:1px solid #33495e}
    .scroll{overflow:auto}code{overflow-wrap:anywhere}td a{display:inline-block;padding:.42rem 0}tr:hover{background:#0f2540}
    @media(max-width:760px){.pairs{grid-template-columns:1fr}.frames{grid-template-columns:repeat(2,minmax(0,1fr))}td,th{padding:6px}body{font-size:14px}}
    </style>
    <header id="top"><small>ABOCADO　 /　 STUDIO REVIEW　 /　 ${summary.sha.slice(0,8)}</small>
    <h1>輪の向こうへ。</h1><p>画像を選ぶと元の大きさで開きます。画面はすべて、日本語・英語のビルドをChromeで撮影しました。</p>
    <nav><a href="#hero">ホーム比較</a><a href="#motion">4つの場面</a><a href="#pages">ページ比較</a>
    <a href="#all">全ページ</a><a href="#checks">検証記録</a></nav></header>
    <section id="hero"><h2>01　ホームの比較</h2>
    <p>日本語で映像を0秒に合わせた画面です。書体と本文を調整し、お問い合わせへのリンクを加えました。ヒーローの再生ボタンと進捗バーを外し、文字は羽衣と同じ周期で浮かせています。左右の裾と輪を1枚の羽衣のようにつなぎ、布と青い球を立体で動かしています。</p>
    ${panel("desktop","PC　1586 × 992") }${panel("mobile","スマホ　506 × 1024")}
    <details><summary>領域ごとの差を確認する</summary>
    <p>各領域のRGB各成分について、0〜255の値の差を絶対値で平均しました。矩形は左上の座標、幅、高さの順です。文字の形や改行、映像の光にも反応する診断値です。</p>
    <div class="scroll"><table><tr><th>領域</th><th>PC</th><th>比較範囲</th><th>スマホ</th><th>比較範囲</th></tr>
    ${Object.keys(regions.desktop || {}).map((k,i)=>`<tr><th>${["ヘッダー","見出し","説明","事例リンク","羽衣の輪","手前の裾"][i]}</th>${["desktop","mobile"].map(m=>{
      const area = regions[m]?.[k];
      return area ? `<td>${area.mean}</td><td>${area.bounds.join(", ")}</td>` : "<td colspan='2'>未測定</td>";
    }).join("")}</tr>`).join("")}</table></div></details></section>
    <section id="motion"><h2>02　輪を通って次の場面へ</h2>
    <p>上段は12秒のループから3時点と、スクロールで輪に入った場面です。以降は進む順に各場面を4枚ずつ並べました。逆方向にも同じ経路をたどれます。</p>
    <details open><summary>PC　1440 × 900</summary>${record(1440)}</details>
    <details><summary>スマホ　390 × 844</summary>${record(390)}</details></section>
    <h3>ページを開くときのナビゲーション</h3>
    <div class="pairs">${[1440,390].map(w=>`<div>${photo("route-"+w,"遷移中　"+w+" px")}
      ${photo("route-"+w+"-landed","遷移後　"+w+" px")}</div>`).join("")}</div>
    <section id="pages"><h2>03　各画面のデザイン案と実装</h2>
    <p>PCは1290 × 780のブラウザ画面をデザインシートの各枠に合わせて50%表示しています。スマホは506 × 1024です。お問い合わせには受付状況を明記し、相談内容を用意する機能だけを置きました。</p>
    <div class="pairs">${sheets.map(([k,label])=>panel("spread-"+k,label)).join("")}</div></section>
    <section id="all"><h2>04　日英の全ページ</h2>
    <p>動きを減らす設定で、末尾まで読めるようにページ全体を撮影しました。</p>
    <div class="scroll"><table><tr><th>画面</th><th>日本語</th><th>English</th></tr>
    ${paths.map((path,i)=>`<tr><th>${labels[i]}</th>${["ja","en"].map(lang=>`<td><nav>${[1440,390].map(w=>
      link(w+"-"+lang+path.replaceAll("/","-")+".png",w===1440?"PC":"スマホ")).join("")}</nav></td>`).join("")}</tr>`).join("")}
    </table></div></section>
    <section id="checks"><h2>05　検証記録</h2>
    <p>Chrome ${summary.browser}　/　表示 ${summary.layouts}件　/　境界幅 ${summary.boundaries}件　/　言語切替 ${summary.toggles}件　/　自動アクセシビリティ検査 ${summary.audits}件</p>
    <p>失敗 ${summary.failures}件　/　ブラウザエラー ${summary.errors}件　/　検出した違反 ${summary.violations}件　/　意図しない通信 ${summary.network}件</p>
    <p>自動で判定できなかった項目は ${summary.incomplete.join(", ") || "なし"}。文字を表示した画像と隠した画像を比較し、${summary.printScreens}画面で文字の下の背景色から輝度比を算出しました。ヒーローは別途、動画の途中を含む${summary.heroSamples}通りの表示で測定しました。画面の全領域や実機を網羅する試験ではありません。</p>
    <p>実装 <code>${summary.sha}</code><br>比較元 <code>a185145ea6c5618fd673bff44744fc93d8346294 / optics/proofs</code></p>
    <nav>${link("results.json","検証データ")}<a href="#top">先頭へ</a></nav></section></html>`;
  await writeFile("review/index.html", report);
}
