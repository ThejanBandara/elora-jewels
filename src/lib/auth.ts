import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { hashPassword, verifyPassword } from "./auth-crypto";
import { getAdminById, getDataDir } from "./db";

export { hashPassword, verifyPassword };

export const ADMIN_COOKIE_NAME = "elora_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const INSECURE_PLACEHOLDERS = new Set([
  "",
  "replace-with-a-long-random-secret-string",
  "replace-with-a-long-random-secret",
  "change-this-to-a-secure-random-secret",
]);

let cachedRuntimeSecret: string | null = null;

function getSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || "").trim();
  if (envSecret.length >= 24 && !INSECURE_PLACEHOLDERS.has(envSecret)) {
    return envSecret;
  }

  if (cachedRuntimeSecret) {
    return cachedRuntimeSecret;
  }

  // Persist a unique 256-bit cryptographic secret outside Git in ./data/.session_secret
  const secretFile = path.join(getDataDir(), ".session_secret");
  try {
    if (fs.existsSync(/* turbopackIgnore: true */ secretFile)) {
      const existing = fs
        .readFileSync(/* turbopackIgnore: true */ secretFile, "utf8")
        .trim();
      if (existing.length >= 64) {
        cachedRuntimeSecret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(/* turbopackIgnore: true */ secretFile, generated, {
      encoding: "utf8",
      mode: 0o600,
    });
    cachedRuntimeSecret = generated;
    return generated;
  } catch {
    cachedRuntimeSecret = crypto.randomBytes(32).toString("hex");
    return cachedRuntimeSecret;
  }
}

export function computePasswordTag(passwordHash: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(`pwd-tag:${passwordHash}`)
    .digest("hex")
    .slice(0, 20);
}

export interface SessionPayload {
  adminId: number;
  username: string;
  pwdTag: string;
  exp: number;
}

export function createSessionToken(
  adminId: number,
  username: string,
  passwordHash: string
): string {
  const payload: SessionPayload = {
    adminId,
    username,
    pwdTag: computePasswordTag(passwordHash),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined
): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!payload.exp || payload.exp < Date.now() || !payload.pwdTag) {
      return null;
    }

    // Verify admin still exists and password has not been rotated since session issuance
    const currentAdmin = getAdminById(payload.adminId);
    if (!currentAdmin) return null;
    const expectedPwdTag = computePasswordTag(currentAdmin.passwordHash);
    const tagA = Buffer.from(payload.pwdTag);
    const tagB = Buffer.from(expectedPwdTag);
    if (tagA.length !== tagB.length || !crypto.timingSafeEqual(tagA, tagB)) {
      return null;
    }

    return {
      ...payload,
      username: currentAdmin.username,
    };
  } catch {
    return null;
  }
}

export async function getAuthenticatedAdmin(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
