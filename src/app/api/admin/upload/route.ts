import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { getUploadsDir } from "@/lib/db";
import {
  detectSafeImageExtension,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10MB per image
const MAX_FILES_PER_BATCH = 8;

export async function POST(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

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

    if (files.length > MAX_FILES_PER_BATCH) {
      return NextResponse.json(
        { error: `Please upload at most ${MAX_FILES_PER_BATCH} images at a time.` },
        { status: 400 }
      );
    }

    const uploadsDir = getUploadsDir();
    const urls: string[] = [];

    for (const entry of files) {
      if (!(entry instanceof File)) continue;
      if (entry.size === 0 || entry.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${entry.name}" exceeds the 10MB maximum image size.` },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await entry.arrayBuffer());
      const verifiedExt = detectSafeImageExtension(buffer);
      if (!verifiedExt) {
        return NextResponse.json(
          {
            error: `"${entry.name}" failed binary image verification. Only genuine JPG, PNG, WebP, GIF, and AVIF images are accepted.`,
          },
          { status: 400 }
        );
      }

      const uniqueName = `elora-${crypto.randomUUID()}${verifiedExt}`;
      fs.writeFileSync(
        /* turbopackIgnore: true */ path.join(uploadsDir, uniqueName),
        buffer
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
