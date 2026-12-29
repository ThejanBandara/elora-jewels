import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { updateOrderStatus } from "@/lib/db";
import type { OrderStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "dispatched",
  "completed",
  "cancelled",
];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const orderId = Number(id);
  if (!orderId) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const status = body.status as OrderStatus;
    const forceClampStock = Boolean(body.forceClampStock);

    if (!VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Invalid order status." },
        { status: 400 }
      );
    }

    const result = updateOrderStatus(orderId, status, forceClampStock);
    if (!result.ok) {
      if (result.insufficientStock) {
        return NextResponse.json(
          {
            error: result.error,
            insufficientStock: true,
            shortfalls: result.shortfalls,
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: result.error || "Unable to update order." },
        { status: 400 }
      );
    }

    return NextResponse.json({ order: result.order });
  } catch {
    return NextResponse.json(
      { error: "Unable to process order status update." },
      { status: 400 }
    );
  }
}
