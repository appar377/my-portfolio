import { createHash } from "node:crypto";
import { z } from "zod";

const mailbox = z.string().trim().max(254).email().regex(/^[^\s<>,;]+$/);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// The inbox is configured on the server. Pin the approved destination so
// a stale environment value cannot redirect enquiries to another person.
const approvedInbox = "d518b02da9695e50f020edcb0bb9254e97e737d528389dfd6cf658718e8976d3";
export function deliveryConfig(env: Record<string, string | undefined>) {
  if (env.VERCEL_ENV !== "production" || env.CONTACT_FORM_ENABLED === "false") return null;
  const sender = mailbox.safeParse(env.GMAIL_USER);
  if (!sender.success || !env.GMAIL_PASS?.trim()) return null;
  const to = (env.CONTACT_TO?.trim() || sender.data).toLowerCase();
  if (digest("abocado-inbox-v1:" + to) !== approvedInbox) return null;
  return { user: sender.data, pass: env.GMAIL_PASS, to };
}

export const enquirySchema = z.object({
  name: z.string().trim().min(1).max(100).regex(/^[^\r\n]+$/),
  email: mailbox,
  message: z.string().trim().min(10).max(5000),
  website: z.literal("").optional(),
}).strict();
type Enquiry = z.infer<typeof enquirySchema>;
type Account = NonNullable<ReturnType<typeof deliveryConfig>>;

export function buildMessage({ name, email, message }: Enquiry, account: Account) {
  return {
    from: { name: "Abocado", address: account.user },
    to: account.to,
    replyTo: { address: email, name: "" },
    subject: "[Abocado] お問い合わせ / Project enquiry",
    text: `お名前 / Name\n${name}\n\n返信先 / Reply to\n${email}\n\nご相談内容 / Message\n${message}`,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

// Short, bounded windows per running function. Only digests and timestamps
// are retained. This also catches double taps while a delivery is pending.
export function createEnquiryLimit() {
  const recent = new Map<string, number[]>();
  const windowMs = 10 * 60 * 1000;
  return (source: string, enquiry: Enquiry, now = Date.now()) => {
    const key = digest("source:" + source);
    const item = digest(JSON.stringify([enquiry.name, enquiry.email, enquiry.message]));
    for (const [id, entries] of recent) {
      if (now - entries[entries.length - 1] >= windowMs) recent.delete(id);
    }
    const attempts = (recent.get(key) || []).filter(t => now - t < windowMs);
    const last = recent.get(item)?.[0];
    if (recent.size >= 2048 || attempts.length >= 4 ||
        (last !== undefined && now - last < 60_000)) return false;
    recent.set(key, [...attempts, now]);
    recent.set(item, [now]);
    return true;
  };
}
