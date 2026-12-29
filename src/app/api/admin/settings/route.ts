import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getAuthenticatedAdmin,
} from "@/lib/auth";
import { updateAdminCredentials, updateSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();

    // Optional credentials change block
    if (body.credentials) {
      const { currentPassword, newUsername, newPassword } = body.credentials;
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to change admin login details." },
          { status: 400 }
        );
      }
      if (newPassword && String(newPassword).length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters long." },
          { status: 400 }
        );
      }

      const credResult = updateAdminCredentials(
        admin.adminId,
        String(currentPassword),
        newUsername ? String(newUsername) : undefined,
        newPassword ? String(newPassword) : undefined
      );

      if (!credResult.ok) {
        return NextResponse.json(
          { error: credResult.error || "Failed to update credentials." },
          { status: 400 }
        );
      }

      const settings = body.settings ? updateSettings(body.settings) : undefined;
      const res = NextResponse.json({
        ok: true,
        username: credResult.username,
        ...(settings ? { settings } : {}),
      });

      const refreshedToken = createSessionToken(
        admin.adminId,
        credResult.username || admin.username
      );
      res.cookies.set(ADMIN_COOKIE_NAME, refreshedToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
      return res;
    }

    const updatedSettings = updateSettings(body.settings || body);
    return NextResponse.json({ settings: updatedSettings });
  } catch {
    return NextResponse.json(
      { error: "Failed to save store settings." },
      { status: 400 }
    );
  }
}
