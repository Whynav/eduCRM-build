import crypto from 'node:crypto';
import type { SignedParts } from '@contracts/edu-crm.ts';

export const SESSION_COOKIE = 'educrm_session';
export const SESSION_TTL_HOURS = 12;
export const MAX_CLOCK_SKEW_MS = 60_000;

export function parseCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

export function buildSignedMessage(parts: SignedParts): Buffer {
  return Buffer.from(parts.join('\n'), 'utf8');
}

/**
 * Verifies an ECDSA P-256 signature (base64url raw IEEE P1363 64-byte format from WebCrypto)
 * against a JWK public key stored in `devices.public_key_jwk`.
 */
export function verifyDeviceSignature(
  publicKeyJwk: JsonWebKey,
  parts: SignedParts,
  signatureBase64Url: string
): boolean {
  try {
    const keyObject = crypto.createPublicKey({
      key: publicKeyJwk as crypto.JsonWebKey,
      format: 'jwk',
    });
    const message = buildSignedMessage(parts);
    const sig = Buffer.from(signatureBase64Url, 'base64url');
    return crypto.verify('sha256', message, { key: keyObject, dsaEncoding: 'ieee-p1363' }, sig);
  } catch {
    return false;
  }
}

export function sessionCookieHeader(token: string, maxAgeSeconds: number): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}
