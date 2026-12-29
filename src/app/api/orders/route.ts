import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { createCustomerOrder, getSettings, listOrders } from "@/lib/db";
import { buildOrderWhatsAppUrl } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ orders: listOrders() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const customer_name = String(body.customer_name || "").trim();
    const customer_phone = String(body.customer_phone || "").trim();
    const customer_address = String(body.customer_address || "").trim();
    const customer_city = String(body.customer_city || "").trim();
    const customer_note = String(body.customer_note || "").trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!customer_name || !customer_phone || !customer_address || !customer_city) {
      return NextResponse.json(
        {
          error:
            "Please provide your full name, WhatsApp/phone number, delivery address, and city.",
        },
        { status: 400 }
      );
    }

    const result = createCustomerOrder({
      customer_name,
      customer_phone,
      customer_address,
      customer_city,
      customer_note,
      items,
    });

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
