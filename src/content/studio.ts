export const services = [
  {
    id: "web",
    title: { ja: "業務システム・Web開発", en: "Business software & web development" },
    need: { ja: "管理画面に機能を足したい", en: "Add a feature to an existing dashboard" },
    body: {
      ja: "探したい情報や、操作できる人の範囲を整理します。既存の管理画面やAPIを調べ、検索、権限設定、通知など必要な機能を加えます。",
      en: "We work out what staff need to find and who can take each action. We review the dashboard and APIs, then add features such as search, access controls and notifications.",
    },
    work: "business-web-mobile",
  },
  {
    id: "mobile",
    title: { ja: "モバイルアプリ開発", en: "Mobile app development" },
    need: { ja: "現場の作業をスマホで完結させたい", en: "Let staff complete a task on their phones" },
    body: {
      ja: "現場で写真を撮り、事務所のシステムに送る。そんな一連の操作を、通信が途切れたときの動作まで含めて設計します。新規開発にも既存アプリの改修にも対応します。",
      en: "A worker takes a photo and sends it to the office system. We design that flow, including what happens when the connection drops, for new and existing apps.",
    },
    work: "business-web-mobile",
  },
  {
    id: "automation",
    title: { ja: "業務自動化・外部連携", en: "Automation & integrations" },
    need: { ja: "繰り返す操作を減らしたい", en: "Reduce repetitive work" },
    body: {
      ja: "定型処理と人の判断が必要な部分を切り分けます。操作画面から処理を開始し、途中の状態や結果を確認できる仕組みをつくります。",
      en: "We separate repeatable steps from those that need a person’s judgement. We build controls to start a task, follow its progress and check its result.",
    },
    work: "workflow-automation",
  },
] as const;

export const stages = [
  {
    title: { ja: "着手前に範囲を決める", en: "Agree on scope" },
    body: {
      ja: "今の手順を一緒にたどり、変えたい箇所と残したい機能を整理します。着手前に、担当範囲と完了の条件を決めます。",
      en: "We walk through the current workflow together, identify what to change and what to keep, then agree on scope and acceptance criteria.",
    },
  },
  {
    title: { ja: "動く画面でレビューする", en: "Review a working version" },
    body: {
      ja: "小さな単位で実装し、プレビューで操作を確認します。コードを読み直し、入力ミスや通信エラーが起きた場合もテストします。",
      en: "We build in small steps and review the working preview with you. Code review and tests cover invalid inputs and network failures too.",
    },
  },
  {
    title: { ja: "受入確認を経て納品する", en: "Check and hand over" },
    body: {
      ja: "合意した条件に沿って、実際の手順で一緒に確かめます。変更内容と確認結果、運用で注意する点をまとめてお渡しします。",
      en: "We check the agreed criteria together using real workflows. The handover includes what changed, test results and operating notes.",
    },
  },
] as const;

export const quality = {
  ja: {
    title: "AIを使う範囲と、人が責任を持つこと",
    body: "AIは調査、実装の下書き、テスト項目の洗い出しを補助します。仕様の決定、コードレビュー、受入条件の確認は人が行います。",
  },
  en: {
    title: "Where AI helps and who is responsible",
    body: "AI assists with research, draft code and test ideas. People make design decisions, review code and verify the acceptance criteria.",
  },
} as const;
