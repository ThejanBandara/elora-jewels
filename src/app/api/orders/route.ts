import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { createCustomerOrder, getSettings, listOrders } from "@/lib/db";
import { buildOrderWhatsAppUrl } from "@/lib/format";
import {
  checkRateLimit,
  getClientIp,
  verifySameOrigin,
} from "@/lib/security";
import { CustomerOrderSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ orders: listOrders() });
}

export async function POST(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const clientIp = getClientIp(req);
  const rate = checkRateLimit(`order:${clientIp}`, 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many order attempts. Please wait ${rate.retryAfterSec} seconds and try again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  try {
    const body = await req.json();
    const parsed = CustomerOrderSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || "Invalid order details." },
        { status: 400 }
      );
    }

    const result = createCustomerOrder(parsed.data);
    if (!result.ok || !result.order) {
      return NextResponse.json(
        { error: result.error || "Unable to place order." },
        { status: 400 }
      );
    }

    const settings = getSettings();
    const whatsappUrl = buildOrderWhatsAppUrl(result.order, settings);

    return NextResponse.json(
      {
        order: result.order,
        whatsappUrl,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid order request payload." },
      { status: 400 }
    );
  }
}
