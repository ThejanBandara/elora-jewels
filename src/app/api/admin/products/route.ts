import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { createProduct, listProducts } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ products: listProducts({ includeHidden: true }) });
}

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json(
        { error: "Product name is required." },
        { status: 400 }
      );
    }
    if (!body.category_id) {
      return NextResponse.json(
        { error: "Please select a product category." },
        { status: 400 }
      );
    }

    const product = createProduct({
      name: String(body.name),
      category_id: Number(body.category_id),
      price_lkr: Number(body.price_lkr || 0),
      compare_at_lkr: body.compare_at_lkr ? Number(body.compare_at_lkr) : null,
      stock: Number(body.stock ?? 0),
      images: Array.isArray(body.images) ? body.images : [],
      short_description: body.short_description,
      description: body.description,
      material: body.material,
      care_instructions: body.care_instructions,
      is_featured: Boolean(body.is_featured),
      is_published: body.is_published !== false,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create product." },
      { status: 400 }
    );
  }
}
