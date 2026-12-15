"use client";

import { useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { Locale } from "@/i18n/routing";

const content = {
  ja: {
    title: "相談メモ",
    hint: "下のひな形をコピーするか、テキストファイルとして保存してご利用ください。個人情報や機密情報の入力は不要です。",
    template: [
      "今の作業と利用している人", "困っていること・変えたいこと",
      "お願いしたい範囲", "できあがったときに試したい操作", "希望時期・予算の目安（任意）",
    ],
    copy: "ひな形をコピー", copied: "コピーしました", download: "テキストを保存",
    manual: "ひな形を選択しました。端末のコピー操作を使ってください。",
  },
  en: {
    title: "Project brief",
    hint: "Copy the template or save it as a text file to complete on your device. Leave out personal or confidential details.",
    template: [
      "Current task and who uses it", "What gets in the way or needs to change",
      "What you want help with", "What you would like to test before handover", "Preferred timing and budget (optional)",
    ],
    copy: "Copy template", copied: "Copied", download: "Save text file",
    manual: "The template is selected. Use the copy command on your device.",
  },
};

export default function EnquiryMemo({ locale }: { locale: Locale }) {
  const c = content[locale];
  const [status, setStatus] = useState<"ready" | "copied" | "manual">("ready");
  const list = useRef<HTMLOListElement>(null);
  const text = c.template.map((line, i) => `${i + 1}. ${line}\n`).join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      const selection = window.getSelection();
      if (!list.current || !selection) return;
      selection.selectAllChildren(list.current);
      setStatus("manual");
    }
  }

  return (
    <section className="enquiry-memo">
      <div>
        <h2>{c.title}</h2>
        <p>{c.hint}</p>
      </div>
      <div>
        <ol ref={list}>
          {c.template.map((line) => <li key={line}>{line}</li>)}
        </ol>
        <div className="actions">
          <button className="button" type="button" onClick={copy}>
            {status === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {c.copy}
          </button>
          <a className="text-link" href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)} download={`abocado-${locale}.txt`}>
            <Download aria-hidden="true" />{c.download}
          </a>
        </div>
        <p className="copy-feedback" role="status">{status === "ready" ? null : c[status]}</p>
      </div>
    </section>
  );
}
