export const filters = ["all", "business", "automation", "frontend", "game"] as const;
export type Filter = (typeof filters)[number];

export const entries = [
  {
    id: "business-web-mobile",
    image: "car",
    filter: "business",
    ja: {
      name: "中古車販売の管理画面とアプリ",
      headline: "在庫を探せる管理画面。写真を送り直せるアプリ。",
      caption: "在庫検索と写真の再送機能を実装。",
      summary: "管理画面に在庫検索を加え、アプリでは送信に失敗した写真を再送できるようにしました。",
    },
    en: {
      name: "Used-car sales dashboard and app",
      headline: "Inventory search in the office. Photo retries in the field.",
      caption: "Search inventory and retry failed photo uploads.",
      summary:
        "We added inventory search to the dashboard and a way to retry failed photo uploads in the app.",
    },
  },
  {
    id: "workflow-automation",
    image: "rollers",
    filter: "automation",
    ja: {
      name: "Web作業の自動化",
      headline: "処理の開始も、進み具合の確認も、ひとつの画面で。",
      caption: "画面から自動処理を開始し、進み具合を確認。",
      summary: "担当者が画面から自動処理を開始し、進み具合を確認できるようにしました。",
    },
    en: {
      name: "Web task automation",
      headline: "Start a task and follow its progress in one place.",
      caption: "Start a task and check its progress on screen.",
      summary: "Staff can start automated tasks and track their progress from the same screen.",
    },
  },
  {
    id: "investment-information",
    image: "prism",
    filter: "frontend",
    ja: {
      name: "投資家向け情報サービス",
      headline: "新しい情報を、いつものサービスに。",
      caption: "情報を表示する画面を追加。",
      summary: "新機能の画面と、情報を表示する部品を実装しました。",
    },
    en: {
      name: "Investor information service",
      headline: "New views for investment information.",
      caption: "Add screens for investment information.",
      summary: "We built the screens and interface components for a new feature.",
    },
  },
  {
    id: "recruitment-matching",
    image: "stairs",
    filter: "business",
    ja: {
      name: "求人マッチングサービス",
      headline: "画面と、その裏で動く処理を一緒に改修。",
      caption: "画面とサーバー側の処理を改修。",
      summary: "マッチング画面と、対応するサーバー側の処理を改修しました。",
    },
    en: {
      name: "Job matching platform",
      headline: "Updating the matching screen and the logic behind it.",
      caption: "Update the matching screen and server logic.",
      summary: "We updated the matching interface and the corresponding server logic.",
    },
  },
  {
    id: "messaging-automation",
    image: "letters",
    filter: "automation",
    ja: {
      name: "メッセージ業務の自動化",
      headline: "繰り返すメッセージ業務を、一部自動化。",
      caption: "定型作業の一部を自動化。",
      summary: "データベースを使い、定型作業の一部を自動化する機能の開発に参加しました。",
    },
    en: {
      name: "Messaging automation",
      headline: "Automating a recurring part of a messaging workflow.",
      caption: "Automate part of a recurring task.",
      summary: "We helped build a database-backed feature that automates part of a recurring task.",
    },
  },
  {
    id: "web-card-game",
    image: "cards",
    filter: "game",
    ja: {
      name: "ブラウザ向けカードゲーム",
      headline: "対戦中の変化を、すぐに画面へ。",
      caption: "対戦中の変化をリアルタイムに反映。",
      summary: "対戦の状態をリアルタイムで共有し、テストをもとに操作を見直しました。",
    },
    en: {
      name: "Browser card game",
      headline: "A match that updates as you play.",
      caption: "Keep match updates in sync in real time.",
      summary: "We built real-time match updates and refined the controls after user testing.",
    },
  },
] as const;

export type Entry = (typeof entries)[number];

export function findEntry(id: string) {
  return entries.find((entry) => entry.id === id);
}
