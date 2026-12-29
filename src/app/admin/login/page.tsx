import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/AdminLoginForm";
import { getAuthenticatedAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Sign In | Elora Jewels",
  description: "Sign in to manage Elora Jewels inventory, stock levels, and orders.",
};

export default async function AdminLoginPage() {
  const admin = await getAuthenticatedAdmin();
  if (admin) {
    redirect("/admin");
  }
  return <AdminLoginForm />;
}
