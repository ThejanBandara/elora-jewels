import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/AdminDashboard";
import { getAuthenticatedAdmin } from "@/lib/auth";
import {
  getAdminOverviewStats,
  getSettings,
  listCategories,
  listOrders,
  listProducts,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Store Manager | Elora Jewels Admin",
  description:
    "Manage Elora Jewels catalogue items, stock levels, categories, orders, and store settings.",
};

export default async function AdminPage() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login");
  }

  return (
    <AdminDashboard
      initialAdmin={{ id: admin.adminId, username: admin.username }}
      initialStats={getAdminOverviewStats()}
      initialProducts={listProducts({ includeHidden: true })}
      initialCategories={listCategories(true)}
      initialOrders={listOrders()}
      initialSettings={getSettings()}
    />
  );
}
