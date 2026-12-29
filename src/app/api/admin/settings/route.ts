import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getAuthenticatedAdmin,
} from "@/lib/auth";
import { updateAdminCredentials, updateSettings } from "@/lib/db";
import { isSecureRequest, verifySameOrigin } from "@/lib/security";
import {
  AdminCredentialsPatchSchema,
  StoreSettingsPatchSchema,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();

    if (body.credentials) {
      const credParsed = AdminCredentialsPatchSchema.safeParse(body.credentials);
      if (!credParsed.success) {
        return NextResponse.json(
          {
            error:
              credParsed.error.issues[0]?.message ||
              "Invalid credentials payload.",
          },
          { status: 400 }
        );
      }

      const credResult = updateAdminCredentials(
        admin.adminId,
        credParsed.data.currentPassword,
        credParsed.data.newUsername,
        credParsed.data.newPassword
      );

      if (!credResult.ok || !credResult.passwordHash) {
        return NextResponse.json(
          { error: credResult.error || "Failed to update credentials." },
          { status: 400 }
        );
      }

      let settings;
      if (body.settings) {
        const settingsParsed = StoreSettingsPatchSchema.safeParse(body.settings);
        if (!settingsParsed.success) {
          return NextResponse.json(
            {
              error:
                settingsParsed.error.issues[0]?.message ||
                "Invalid store settings.",
            },
            { status: 400 }
          );
        }
        settings = updateSettings(settingsParsed.data);
      }

      const res = NextResponse.json({
        ok: true,
        username: credResult.username,
        ...(settings ? { settings } : {}),
      });

      const refreshedToken = createSessionToken(
        admin.adminId,
        credResult.username || admin.username,
        credResult.passwordHash
      );
      res.cookies.set(ADMIN_COOKIE_NAME, refreshedToken, {
        httpOnly: true,
        sameSite: "strict",
        secure: isSecureRequest(req),
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
      return res;
    }

    const settingsParsed = StoreSettingsPatchSchema.safeParse(
      body.settings || body
    );
    if (!settingsParsed.success) {
      return NextResponse.json(
        {
          error:
            settingsParsed.error.issues[0]?.message || "Invalid store settings.",
        },
        { status: 400 }
      );
    }

    const updatedSettings = updateSettings(settingsParsed.data);
    return NextResponse.json({ settings: updatedSettings });
  } catch {
    return NextResponse.json(
      { error: "Failed to save store settings." },
      { status: 400 }
    );
  }
}
