import { authenticator } from "otplib";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { route } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { encryptText } from "@/lib/crypto";

/** Starts TOTP enrollment: stores a new (not yet active) secret and returns it as a QR code. */
export const POST = route([], async (_req, ctx) => {
  if (ctx.user.totpEnabled) throw new HttpError(409, "auth.mfaAlready");
  const secret = authenticator.generateSecret(20);
  await prisma.user.update({ where: { id: ctx.userId }, data: { totpSecretEnc: encryptText(secret) } });
  const uri = authenticator.keyuri(ctx.user.username, ctx.clinic.name || "Kujdesi", secret);
  return { qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }), secret };
});
