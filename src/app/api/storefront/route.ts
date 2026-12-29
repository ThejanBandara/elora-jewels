import { NextResponse } from "next/server";
import { getSettings, listCategories, listProducts } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = getSettings();
  const categories = listCategories(false);
  const products = listProducts({ includeHidden: false });

  return NextResponse.json({
    settings,
    categories,
    products,
  });
}
