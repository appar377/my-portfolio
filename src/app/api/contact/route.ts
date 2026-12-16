import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { buildMessage, createEnquiryLimit, deliveryConfig, enquirySchema } from "@/config/contact";

export const runtime = "nodejs";
export const maxDuration = 30;
const allow = createEnquiryLimit();
const headers = { "Cache-Control": "private, no-store" };
const failed = (status: number) => NextResponse.json({ delivered: false }, { status, headers });

function liveSite(req: NextRequest) {
  return req.nextUrl.origin === "https://my-portfolio-seven-sooty-62.vercel.app";
}

export function GET(req: NextRequest) {
  const available = liveSite(req) && Boolean(deliveryConfig(process.env));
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
    const transport = nodemailer.createTransport({
      service: "gmail",
      auth: { user: account.user, pass: account.pass },
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 12000,
    });
    const result = await transport.sendMail(buildMessage(parsed.data, account));
    if (!result.accepted.some(address => String(address).toLowerCase() === account.to)) {
      return failed(502);
    }
    return NextResponse.json({ delivered: true }, { headers });
  } catch {
    // Never log the body, mail addresses, SMTP response or credentials.
    return failed(502);
  }
}
