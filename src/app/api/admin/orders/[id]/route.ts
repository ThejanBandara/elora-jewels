import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { updateOrderStatus } from "@/lib/db";
import { verifySameOrigin } from "@/lib/security";
import { OrderStatusPatchSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = OrderStatusPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order status." },
        { status: 400 }
      );
    }

    const result = updateOrderStatus(
      orderId,
      parsed.data.status,
      parsed.data.forceClampStock
    );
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
