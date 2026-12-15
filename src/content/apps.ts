import type { Locale } from "@/i18n/routing";
type Bilingual = Record<Locale, string>;
export type AppLink = {
  label: Bilingual;
  url: string;
  kind: "website" | "app-store" | "google-play" | "source";
};
export type AppProject = {
  id: string;
  name: Bilingual;
  summary: Bilingual;
  category: "web" | "mobile" | "tool";
  status: "published" | "development" | "archived";
  background: Bilingual;
  features: Bilingual[];
  screens: { src: string; width: number; height: number; caption: Bilingual }[];
  technologies: string[];
  links: AppLink[];
  evidence: string[];
};

// Keep the historical portfolio route available separately from the product selection.
export const appProjects: AppProject[] = [
  {
    id: "abocado-portfolio",
    name: { ja: "Abocado ポートフォリオ", en: "Abocado portfolio" },
    summary: {
      ja: "担当した開発と、できることを紹介する日英のWebサイトです。",
      en: "Abocado’s bilingual development studio website.",
    },
    category: "web",
    status: "published",
    background: {
      ja: "技術名だけでなく、どんな開発に携わり、何を担当したかを伝えるためにつくっています。実務の案件は顧客名や非公開画面を載せず、背景と担当範囲を整理しています。",
      en: "This site explains the scope and implementation of development projects. Client names and private screens are omitted.",
    },
    features: [
      {
        ja: "日本語・英語を、同じページのまま切り替えられます。",
        en: "Switch between Japanese and English while staying on the same page.",
      },
      {
        ja: "実績を分野で絞り込み、担当内容を詳しく読めます。",
        en: "Filter development experience by category and read each contribution.",
      },
      {
        ja: "スタジオ、サービス、技術ノートへの導線をまとめています。",
        en: "Explore the studio, services and technical notes.",
      },
    ],
    screens: [
      {
        src: "/images/v3/portfolio-v2.1.webp",
        width: 1440,
        height: 900,
        caption: {
          ja: "公開済み v2.1.0 の実画面（2026年10月12日確認）。このページのコンセプト画像とは異なります。",
          en: "Actual published v2.1.0 screen, verified on October 12, 2026. This is separate from the concept imagery used elsewhere.",
        },
      },
    ],
    technologies: [
      "Next.js",
      "React",
      "TypeScript",
      "next-intl",
      "Tailwind CSS",
      "Vercel",
    ],
    links: [
      {
        kind: "website",
        label: { ja: "ポートフォリオを開く", en: "Open portfolio" },
        url: "https://my-portfolio-seven-sooty-62.vercel.app/ja",
      },
      {
        kind: "source",
        label: { ja: "ソースを見る", en: "View source" },
        url: "https://github.com/appar377/my-portfolio",
      },
    ],
    evidence: ["https://github.com/appar377/my-portfolio/releases/tag/v2.1.0"],
  },
  {
    id: "mame-no-komichi",
    name: { ja: "豆の小径", en: "Mame no Komichi" },
    summary: {
      ja: "気になる味からコーヒー豆を探して、自分だけのブレンドを試す。",
      en: "Explore coffee beans by flavour and try a blend of your own.",
    },
    category: "web",
    status: "published",
    background: {
      ja: "コーヒー豆を選ぶとき、産地や名前だけでは味わいを想像しにくいもの。豆の特徴を読み比べ、配合を変えながら好みを探せるようにしています。",
      en: "Names and origins tell only part of the story of a coffee. The guide lets visitors compare beans and experiment with proportions to find a blend they like.",
    },
    features: [
      { ja: "豆図鑑で味わいや特徴を見比べる", en: "Compare tasting notes in the bean guide" },
      { ja: "豆の組み合わせや比率を変えてブレンドを試す", en: "Try different beans and blend ratios" },
    ],
    screens: [],
    technologies: [],
    links: [
      { kind: "website", label: { ja: "豆の小径を開く", en: "Visit Mame no Komichi" }, url: "https://mame-no-komichi.vercel.app/" },
    ],
    evidence: ["https://mame-no-komichi.vercel.app/", "https://mame-no-komichi-lp.vercel.app/"],
  },
  {
    id: "yusuke-kitchen",
    name: { ja: "雄介の台所", en: "Yusuke’s Kitchen" },
    summary: {
      ja: "作った料理と気づきを残し、次のひと皿に生かす料理の記録。",
      en: "A cooking journal about what worked, what changed and what to try next.",
    },
    category: "web",
    status: "published",
    background: {
      ja: "友人にコース料理をふるまうことを目標に、日々の試作を記録しています。公開サイトの表記は「ユースケの台所」です。",
      en: "The journal follows a year of practice toward serving friends a multi-course meal. The Japanese site is titled “ユースケの台所”.",
    },
    features: [
      { ja: "日ごとの料理と試作の過程をたどる", en: "Follow dishes and experiments day by day" },
      { ja: "味見の感想や料理の理論をノートで読む", en: "Read tasting notes and the reasoning behind techniques" },
    ],
    screens: [],
    technologies: [],
    links: [
      { kind: "website", label: { ja: "ユースケの台所を開く", en: "Visit Yusuke’s Kitchen" }, url: "https://yusukekitchen.com/" },
    ],
    evidence: ["https://yusukekitchen.com/"],
  },
  {
    id: "experience-journal",
    name: { ja: "体験記録", en: "Experience Journal" },
    summary: {
      ja: "日々の体験を書き留め、あとから振り返るための記録ツール。",
      en: "A journal for capturing everyday experiences and revisiting them later.",
    },
    category: "tool",
    status: "development",
    background: {
      ja: "その日の出来事と、感じたことを一緒に残すためのプロダクトを開発しています。公開時期は未定です。",
      en: "A product in development for keeping an account of an experience alongside personal reflections. No release date has been set.",
    },
    features: [
      { ja: "体験と気づきを残す", en: "Record an experience and a personal observation" },
      { ja: "過去の記録を振り返る", en: "Revisit past entries" },
    ],
    screens: [],
    technologies: [],
    links: [],
    evidence: ["Owner brief, 2026-12-15. No verified public URL."],
  },
];

export const studioProducts = appProjects.filter((item) => item.id !== "abocado-portfolio");

export function productNotice(product: AppProject, locale: `${Locale}`) {
  if (product.id === "mame-no-komichi") {
    return locale === "ja" ? "体験版を公開中・販売準備中" : "Demo online · sales not open";
  }
  return appStatusLabels[product.status][locale];
}

export const appStatusLabels = {
  published: { ja: "公開中", en: "Published" },
  development: { ja: "開発中", en: "In development" },
  archived: { ja: "公開終了", en: "Archived" },
};
export function appUsageLinks(app: AppProject) {
  return app.links.filter(
    (link) => link.kind === "source" || app.status === "published",
  );
}
