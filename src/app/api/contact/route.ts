import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { createMailReadiness, mailFailure } from "@/config/mail-readiness";
import { buildMessage, createEnquiryLimit, deliveryConfig, enquirySchema } from "@/config/contact";

export const runtime = "nodejs";
export const maxDuration = 30;
const allow = createEnquiryLimit();
const readiness = createMailReadiness();
type Account = NonNullable<ReturnType<typeof deliveryConfig>>;

function transportFor(account: Account) {
  return nodemailer.createTransport({
    service: "gmail",
    auth: { user: account.user, pass: account.pass },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    dnsTimeout: 4000,
    socketTimeout: 12000,
  });
}

const headers = { "Cache-Control": "private, no-store" };
const failed = (status: number) => NextResponse.json({ delivered: false }, { status, headers });

function liveSite(req: NextRequest) {
  return req.nextUrl.origin === "https://my-portfolio-seven-sooty-62.vercel.app";
}

export async function GET(req: NextRequest) {
  const account = liveSite(req) && deliveryConfig(process.env);
  const available = !!account && await readiness.check(
    () => transportFor(account).verify(),
    error => console.warn("Enquiry connection check", mailFailure(error)),
  );
  return NextResponse.json({ available }, { headers });
}

export async function POST(req: NextRequest) {
  const account = deliveryConfig(process.env);
  if (!account) return failed(503);
  if (!liveSite(req) || req.headers.get("origin") !== req.nextUrl.origin) return failed(403);
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return failed(415);
  }
  const size = Number(req.headers.get("content-length"));
  if (size > 32768) return failed(413);
  const body = await req.text().catch(() => "");
  if (body.length > 32768) return failed(413);
  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    return failed(400);
  }
  const parsed = enquirySchema.safeParse(input);
  if (!parsed.success) return failed(400);
  const source = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-forwarded-for") || "";
  if (!allow(source.split(",")[0].trim(), parsed.data)) return failed(429);

  try {
    const result = await transportFor(account).sendMail(buildMessage(parsed.data, account));
    if (!result.accepted.some(address => String(address).toLowerCase() === account.to)) {
      console.warn("Enquiry delivery", "unconfirmed");
      return failed(502);
    }
    readiness.remember(true);
    return NextResponse.json({ delivered: true }, { headers });
  } catch (error) {
    const reason = mailFailure(error);
    console.warn("Enquiry delivery", reason);
    if (reason === "authentication" || reason === "connection") {
      readiness.remember(false);
      return failed(503);
    }
    return failed(502);
  }
}
