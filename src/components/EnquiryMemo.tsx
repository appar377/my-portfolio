"use client";

import { useRef, useState } from "react";
import type { Locale } from "@/i18n/routing";

type Props = {
  locale: Locale;
  prompts: readonly string[];
  actions: readonly [string, string];
};

export default function EnquiryMemo({ locale, prompts, actions }: Props) {
  const [status, setStatus] = useState("");
  const selection = useRef<HTMLPreElement>(null);
  const ja = locale === "ja";
  const text = prompts.map((line, i) => `${i + 1}. ${line}\n`).join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(ja ? "ひな形をコピーしました。" : "Template copied.");
    } catch {
      const pre = selection.current;
      if (pre) {
        pre.hidden = false;
        pre.focus();
        window.getSelection()?.selectAllChildren(pre);
      }
      setStatus(
        ja
          ? "下のひな形を選択して、端末のコピー操作をお使いください。"
          : "Select the template below and use your device’s copy command.",
      );
    }
  }
  return (
    <div className="template">
      <div className="template-actions">
        <button className="line-link" type="button" onClick={copy}>
          {actions[0]}
        </button>
        <a
          className="line-link"
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}
          download={`abocado-${locale}.txt`}
        >
          {actions[1]}
        </a>
      </div>
      <p className="copy-feedback" role="status">
        {status}
      </p>
      <pre className="manual-copy" hidden tabIndex={-1} ref={selection}>
        {text}
      </pre>
    </div>
  );
}
