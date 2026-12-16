"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, MoveRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";

const labels = {
  ja: {
    name: "お名前", email: "返信先メールアドレス", message: "ご相談内容",
    example: "例　現場で撮った写真を、スマホからまとめて登録したいです。",
    required: "すべて必須", size: "10〜5,000文字",
    privacy: "ご入力の情報は、お問い合わせへの対応に使用します。機密情報は記載しないでください。",
    submit: "相談を送る", sending: "送信中…", sent: "送信しました",
    thanks: "お問い合わせありがとうございます。入力いただいたメールアドレス宛てにお返事します。",
    unavailable: "現在、送信を休止しています。時間をおいて再度お試しください。",
    retry: "接続を再確認", checking: "接続を確認中…",
    nameError: "お名前を入力してください。",
    emailError: "返信先のメールアドレスを確認してください。",
    messageError: "ご相談内容を10〜5,000文字で入力してください。",
    invalid: "入力内容を確認してください。",
    limit: "続けて送信できません。しばらく待ってからお試しください。",
    failed: "送信を確認できませんでした。入力内容は残っています。しばらく待ってからお試しください。",
  },
  en: {
    name: "Name", email: "Email for replies", message: "Your project",
    example: "For example, we’d like to upload job site photos in batches from a phone.",
    required: "All fields required", size: "10–5,000 characters",
    privacy: "We’ll use these details to respond to your enquiry. Please leave out confidential information.",
    submit: "Send enquiry", sending: "Sending…", sent: "Enquiry sent",
    thanks: "Thank you for getting in touch. We’ll reply to the email address you provided.",
    unavailable: "Sending is temporarily unavailable. Please try again later.",
    retry: "Check connection", checking: "Checking connection…",
    nameError: "Please enter your name.",
    emailError: "Check your email address.",
    messageError: "Enter between 10 and 5,000 characters.",
    invalid: "Please check your details.",
    limit: "Please wait a while before sending again.",
    failed: "We couldn’t confirm delivery. Your message is still here. Please wait before trying again.",
  },
};
type Status = "checking" | "ready" | "unavailable" | "sending" | "sent" | "invalid" | "limit" | "failed";
type Field = "name" | "email" | "message";

export default function ContactForm({ locale }: { locale: Locale }) {
  const c = labels[locale];
  const [status, setStatus] = useState<Status>("checking");
  const [invalid, setInvalid] = useState<Field | null>(null);
  const pending = useRef(false);
  const receipt = useRef<HTMLDivElement>(null);
  const busy = status === "sending";
  const inactive = status === "unavailable" || status === "checking";

  useEffect(() => {
    if (status === "sent") receipt.current?.focus({ preventScroll: true });
    if (status !== "checking") return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    let mounted = true;
    fetch("/api/contact", { cache: "no-store", signal: controller.signal })
      .then(async res => res.ok && (await res.json()).available === true)
      .catch(() => false)
      .then(ok => {
        clearTimeout(timer);
        if (mounted) setStatus(ok ? "ready" : "unavailable");
      });
    return () => {
      mounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || inactive || status === "sent") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (field: Field) => String(data.get(field) ?? "").trim();
    const name = read("name");
    const email = read("email");
    const message = read("message");
    const error = !name ? "name" : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? "email" : message.length < 10 || message.length > 5000 ? "message" : null;
    setInvalid(error);
    if (error) {
      setStatus("ready");
      form.querySelector<HTMLElement>(`[name="${error}"]`)?.focus();
      return;
    }

    pending.current = true;
    setStatus("sending");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 32000);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message, website: data.get("website") }),
        signal: controller.signal,
        redirect: "error",
      });
      if (res.ok && (await res.json()).delivered === true) {
        form.reset();
        setStatus("sent");
      } else {
        setStatus(res.status === 429 ? "limit" : res.status === 503 ? "unavailable"
          : res.status === 400 ? "invalid" : "failed");
      }
    } catch {
      setStatus("failed");
    } finally {
      clearTimeout(timer);
      pending.current = false;
    }
  }

  const field = (name: Field) => ({
    id: `enquiry-${name}`,
    name,
    required: true,
    readOnly: busy,
    "aria-invalid": invalid === name,
    "aria-describedby": invalid === name ? "contact-feedback" : undefined,
    onInput: () => {
      if (invalid === name) setInvalid(null);
    },
  });

  return (
    <form className="contact-form" aria-labelledby="contact-title" method="post" action="/api/contact"
      data-state={status} noValidate onSubmit={submit} aria-busy={busy}>
      {status === "sent" ? (
        <div className="contact-receipt" ref={receipt} role="status" tabIndex={-1}>
          <Check aria-hidden="true" />
          <strong>{c.sent}</strong>
          <p>{c.thanks}</p>
        </div>
      ) : (
        <>
          <div className="contact-field">
            <label htmlFor="enquiry-name">{c.name}<span>{c.required}</span></label>
            <input {...field("name")} autoComplete="name" maxLength={100} />
          </div>
          <div className="contact-field">
            <label htmlFor="enquiry-email">{c.email}</label>
            <input {...field("email")} type="email" autoComplete="email" maxLength={254} />
          </div>
          <div className="contact-field">
            <label htmlFor="enquiry-message">{c.message}<span>{c.size}</span></label>
            <textarea {...field("message")} rows={4} minLength={10} maxLength={5000} placeholder={c.example} />
          </div>
          <input type="text" name="website" autoComplete="off" tabIndex={-1} hidden aria-hidden="true" />
          <p className="contact-privacy">{c.privacy}</p>
          <div className="contact-actions">
            <button className="send-enquiry" type="submit" disabled={inactive || busy}>
              {busy ? c.sending : c.submit}<MoveRight aria-hidden="true" />
            </button>
            {status === "unavailable" && (
              <button className="contact-retry" type="button" onClick={() => setStatus("checking")}>
                {c.retry}
              </button>
            )}
          </div>
          <p id="contact-feedback" role="status" aria-live="polite" aria-atomic="true">
            {invalid ? c[`${invalid}Error`] : status === "ready" || busy ? "" : c[status]}
          </p>
        </>
      )}
    </form>
  );
}
