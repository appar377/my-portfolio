import type { Locale } from "@/i18n/routing";

type Text = Record<Locale, string>;

export type CaseStudy = {
  id: string;
  photo: string;
  field: Text;
  challenge: Text;
  responsibility: Text;
  result: Text;
};

// Scope and outputs track work.ts. Keep outcomes at the level of implemented features.
export const caseStudies: CaseStudy[] = [
  {
    id: "business-web-mobile",
    photo: "retail",
    field: { ja: "業務システム・アプリ", en: "Business software & mobile" },
    challenge: {
      ja: "中古車の在庫や査定を、事務所の管理画面と現場のスマホの両方で扱いたい。",
      en: "Staff need to work with vehicle inventory and appraisals on the office dashboard and on phones in the field.",
    },
    responsibility: {
      ja: "管理画面の検索やアクセス権限、通知機能を担当。iOSアプリの改修とFlutterへの移行にも携わりました。",
      en: "The work covered search, access permissions and notifications, along with changes to the iOS app and a migration to Flutter.",
    },
    result: {
      ja: "管理画面に検索と権限管理を実装。アプリには、写真の送信に失敗したときに再試行する処理を加えました。",
      en: "The dashboard gained search and permission controls. The mobile app can retry a failed photo upload.",
    },
  },
  {
    id: "workflow-automation",
    photo: "automation",
    field: { ja: "業務自動化", en: "Workflow automation" },
    challenge: {
      ja: "繰り返すWeb作業を自動化し、担当者が画面から操作できるようにしたい。",
      en: "Recurring web tasks needed automation that staff could control from a familiar interface.",
    },
    responsibility: {
      ja: "操作手順と画面を設計し、自動処理との連携を担当。試作やデスクトップ版の開発にも参加しました。",
      en: "The work included designing the controls, connecting them to the automation and contributing to prototypes and a desktop version.",
    },
    result: {
      ja: "操作画面から自動処理を呼び出し、処理の状態を画面側で管理する仕組みを実装しました。",
      en: "The interface can start automated tasks and track their state.",
    },
  },
  {
    id: "investment-information",
    photo: "investment",
    field: { ja: "Webサービス", en: "Web application" },
    challenge: {
      ja: "投資家向けの情報サービスに、新しい機能と情報を表示する画面を追加したい。",
      en: "An investor information service needed new features and interface elements to display information.",
    },
    responsibility: {
      ja: "既存の開発チームに参加し、新機能の設計から画面への実装までを担当しました。",
      en: "The role covered feature design and frontend implementation within the existing development team.",
    },
    result: {
      ja: "新機能の画面と、情報を表示するための部品を実装しました。",
      en: "The work produced new screens and interface components for displaying information.",
    },
  },
  {
    id: "recruitment-matching",
    photo: "recruitment",
    field: { ja: "既存サービス改修", en: "System updates" },
    challenge: {
      ja: "求人マッチングサービスの機能を、画面とその裏側の処理を合わせて改修したい。",
      en: "A recruitment platform needed changes to both its interface and the processing behind it.",
    },
    responsibility: {
      ja: "既存の画面と、データを扱うサーバー側のコードを調べ、両方の改修を担当しました。",
      en: "The work involved tracing the existing interface and server-side code, then updating both.",
    },
    result: {
      ja: "求人マッチングの画面と、対応するバックエンドの処理を変更しました。",
      en: "The matching interface and its corresponding backend logic were updated.",
    },
  },
  {
    id: "messaging-automation",
    photo: "messaging",
    field: { ja: "業務自動化", en: "Workflow automation" },
    challenge: {
      ja: "メッセージ業務で繰り返し発生する作業を自動化したい。",
      en: "Messaging operations involved repetitive tasks suitable for automation.",
    },
    responsibility: {
      ja: "データベースを利用する業務自動化システムの開発に参加しました。",
      en: "The contribution focused on development of a database-backed automation system.",
    },
    result: {
      ja: "メッセージ業務の一部を自動処理する機能の開発に携わりました。",
      en: "The resulting software included automation for part of the messaging workflow.",
    },
  },
  {
    id: "web-card-game",
    photo: "card-game",
    field: { ja: "ブラウザゲーム開発", en: "Browser game development" },
    challenge: {
      ja: "ブラウザで遊べるカードゲームで、対戦中の変化をリアルタイムに画面へ反映したい。",
      en: "A browser card game needed to show changes to a match in real time.",
    },
    responsibility: {
      ja: "ゲームの仕様と操作方法を決め、画面の設計・実装からサーバーとの連携までを担当しました。",
      en: "We defined the game requirements and controls, designed and built the interface, and connected it to the server.",
    },
    result: {
      ja: "ゲームの状態管理とリアルタイム通信を実装し、ユーザーテストをもとに画面と動作を修正しました。",
      en: "The game tracks match state and communicates in real time. User testing informed changes to the interface and behaviour.",
    },
  },
];

export function caseFor(id: string) {
  const entry = caseStudies.find((item) => item.id === id);
  if (!entry) throw new Error("Missing case study for " + id);
  return entry;
}
