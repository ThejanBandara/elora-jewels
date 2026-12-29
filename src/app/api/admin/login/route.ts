import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, createSessionToken } from "@/lib/auth";
import { authenticateAdmin } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Please enter both email/username and password." },
        { status: 400 }
      );
    }

    const admin = authenticateAdmin(username, password);
    if (!admin) {
      return NextResponse.json(
        { error: "Invalid credentials. Please verify your username and password." },
        { status: 401 }
      );
    }

    const token = createSessionToken(admin.id, admin.username);
    const res = NextResponse.json({
      ok: true,
      admin: { id: admin.id, username: admin.username },
    });

    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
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
