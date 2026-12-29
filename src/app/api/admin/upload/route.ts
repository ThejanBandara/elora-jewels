import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { getUploadsDir } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB per image

export async function POST(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const files = formData.getAll("files");

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: "No image files were uploaded." },
        { status: 400 }
      );
    }

    const uploadsDir = getUploadsDir();
    const urls: string[] = [];

    for (const entry of files) {
      if (!(entry instanceof File)) continue;
      if (entry.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${entry.name}" exceeds the 10MB maximum image size.` },
          { status: 400 }
        );
      }

      const ext =
        ALLOWED_EXT[entry.type] ||
        path.extname(entry.name || "").toLowerCase() ||
        ".jpg";
      if (![".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"].includes(ext)) {
        return NextResponse.json(
          {
            error: `"${entry.name}" is not a supported image format (use JPG, PNG, WebP, GIF, or AVIF).`,
          },
          { status: 400 }
        );
      }

      const uniqueName = `elora-${Date.now()}-${crypto
        .randomBytes(5)
        .toString("hex")}${ext}`;
      const arrayBuf = await entry.arrayBuffer();
      fs.writeFileSync(
        /* turbopackIgnore: true */ path.join(uploadsDir, uniqueName),
        Buffer.from(arrayBuf)
      );
      urls.push(`/api/uploads/${uniqueName}`);
    }

    return NextResponse.json({ urls }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to process image upload." },
      { status: 500 }
    );
  }
}
