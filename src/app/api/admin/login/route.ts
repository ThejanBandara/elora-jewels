import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, createSessionToken } from "@/lib/auth";
import { authenticateAdmin } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  isSecureRequest,
  resetRateLimit,
  verifySameOrigin,
} from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const clientIp = getClientIp(req);
  const rateKey = `admin-login:${clientIp}`;
  const rate = checkRateLimit(rateKey, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed sign-in attempts. Please wait ${Math.ceil(
          rate.retryAfterSec / 60
        )} minute(s) before trying again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  try {
    const body = await req.json();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password || username.length > 120 || password.length > 128) {
      return NextResponse.json(
        { error: "Please enter a valid email/username and password." },
        { status: 400 }
      );
    }

    const admin = authenticateAdmin(username, password);
    if (!admin) {
      return NextResponse.json(
        {
          error:
            "Invalid credentials. Please verify your username and password.",
        },
        { status: 401 }
      );
    }

    resetRateLimit(rateKey);

    const token = createSessionToken(
      admin.id,
      admin.username,
      admin.passwordHash
    );
    const res = NextResponse.json({
      ok: true,
      admin: { id: admin.id, username: admin.username },
    });

    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "strict",
      secure: isSecureRequest(req),
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to process sign-in request." },
      { status: 400 }
    );
  }
}
