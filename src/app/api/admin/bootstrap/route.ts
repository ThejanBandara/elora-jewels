import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import {
  getAdminOverviewStats,
  getSettings,
  listCategories,
  listOrders,
  listProducts,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    admin: { id: admin.adminId, username: admin.username },
    stats: getAdminOverviewStats(),
    products: listProducts({ includeHidden: true }),
    categories: listCategories(true),
    orders: listOrders(),
    settings: getSettings(),
  });
}
