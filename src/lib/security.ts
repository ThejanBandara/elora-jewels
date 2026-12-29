import { NextRequest, NextResponse } from "next/server";

// ---------- Sliding-Window In-Memory Rate Limiter ----------
interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "local-client";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = rateBuckets.get(key) || { timestamps: [] };
  const recent = existing.timestamps.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  rateBuckets.set(key, { timestamps: recent });

  // Periodic cleanup to prevent unbounded Map growth
  if (rateBuckets.size > 2000) {
    for (const [k, bucket] of rateBuckets.entries()) {
      if (bucket.timestamps.every((t) => t <= cutoff)) {
        rateBuckets.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimit(key: string): void {
  rateBuckets.delete(key);
}

// ---------- CSRF Same-Origin Protection ----------
export function verifySameOrigin(req: NextRequest): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    // Allow non-browser / server-side requests without Origin if Referer also matches or is absent
    const referer = req.headers.get("referer");
    if (!referer) return null;
    try {
      const refHost = new URL(referer).host;
      const expectedHost =
        req.headers.get("x-forwarded-host") || req.headers.get("host");
      if (expectedHost && refHost !== expectedHost) {
        return NextResponse.json(
          { error: "Cross-origin request blocked by CSRF protection." },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Malformed Referer header." },
        { status: 403 }
      );
    }
    return null;
  }

  try {
    const originHost = new URL(origin).host;
    const expectedHost =
      req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (expectedHost && originHost !== expectedHost) {
      return NextResponse.json(
        { error: "Cross-origin request blocked by CSRF protection." },
        { status: 403 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid Origin header." },
      { status: 403 }
    );
  }

  return null;
}

// ---------- Secure Cookie Flag Detection ----------
export function isSecureRequest(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  return req.nextUrl.protocol === "https:";
}

// ---------- Binary Magic-Byte Image Signature Verification ----------
// Rejects disguised executables, HTML, or SVG scripts regardless of file extension.
export function detectSafeImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return ".jpg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return ".png";
  }

  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString("ascii");
  if (header6 === "GIF87a" || header6 === "GIF89a") {
    return ".gif";
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString("ascii");
  const webp = buffer.subarray(8, 12).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return ".webp";
  }

  // AVIF: ....ftypavif or ....ftypavis
  const ftyp = buffer.subarray(4, 12).toString("ascii");
  if (ftyp === "ftypavif" || ftyp === "ftypavis") {
    return ".avif";
  }

  return null;
}
