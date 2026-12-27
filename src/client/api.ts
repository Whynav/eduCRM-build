'use client';

import { SIG_HEADERS, signedPath, type ApiError, type SignedParts } from '@contracts/edu-crm.ts';

const DB_NAME = 'educrm_device';
const STORE_NAME = 'keys';
const KEY_ID = 'device_signing_key';
const DEVICE_ID_STORAGE = 'educrm_device_id';

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getStoredKeyPair(): Promise<CryptoKeyPair | null> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(KEY_ID);
    req.onsuccess = () => resolve((req.result as CryptoKeyPair | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function storeKeyPair(keyPair: CryptoKeyPair): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(keyPair, KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getStoredDeviceId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(DEVICE_ID_STORAGE);
}

export function setStoredDeviceId(deviceId: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(DEVICE_ID_STORAGE, deviceId);
}

/**
 * Generates a non-extractable ECDSA P-256 device keypair in IndexedDB
 * (or returns the existing one) and exports only the public key JWK.
 */
export async function ensureDeviceKeyPair(): Promise<{ keyPair: CryptoKeyPair; publicKeyJwk: JsonWebKey }> {
  let keyPair = await getStoredKeyPair();
  if (!keyPair) {
    keyPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false, // extractable: false — private key can never leave the browser
      ['sign', 'verify']
    );
    await storeKeyPair(keyPair);
  }
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  return { keyPair, publicKeyJwk };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Base64Url(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToBase64Url(new Uint8Array(digest));
}

function randomNonce(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

export class ApiRequestError extends Error {
  status: number;
  payload: ApiError;

  constructor(status: number, payload: ApiError) {
    super(payload.message);
    this.status = status;
    this.payload = payload;
  }
}

/**
 * Signed API client for every /api/app/* call.
 * Student data must only arrive through this module.
 */
export async function apiFetch<T>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  // Sign the path as the browser will send it, so Hindi and spaces in a search still match.
  const url = new URL(path, window.location.origin);
  const pathAndQuery = signedPath(url);
  const bodyText = init.body === undefined ? '' : JSON.stringify(init.body);
  const deviceId = getStoredDeviceId();
  const keyPair = await getStoredKeyPair();

  // With no key there is nothing to sign with. The request still goes, so the server refuses it and logs the attempt.
  if (!deviceId || !keyPair) {
    const res = await fetch(pathAndQuery, { method, body: bodyText || undefined, credentials: 'include', cache: 'no-store' });
    const refused = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(res.ok ? 403 : res.status, res.ok || !refused ? { error: 'device_unregistered', message: 'This device is not registered. Enrol it on the office network.' } : refused);
  }

  const ts = String(Date.now());
  const nonce = randomNonce();
  const bodyHash = await sha256Base64Url(bodyText);
  const parts: SignedParts = [method, pathAndQuery, bodyHash, ts, nonce, deviceId];
  const message = new TextEncoder().encode(parts.join('\n'));

  const sigBuf = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keyPair.privateKey, message);
  const sig = bytesToBase64Url(new Uint8Array(sigBuf));

  const headers: Record<string, string> = {
    [SIG_HEADERS.device]: deviceId,
    [SIG_HEADERS.ts]: ts,
    [SIG_HEADERS.nonce]: nonce,
    [SIG_HEADERS.sig]: sig,
  };
  if (bodyText) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(pathAndQuery, {
    method,
    headers,
    body: bodyText || undefined,
    credentials: 'include',
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({
    error: 'server_error',
    message: 'Unexpected server response.',
  }));

  if (!res.ok) {
    throw new ApiRequestError(res.status, data as ApiError);
  }
  return data as T;
}

/** Is the demo open to visitors? The server decides; this only picks what to show. */
export const demoOpen = (): Promise<boolean> => fetch('/api/auth/open', { cache: 'no-store' }).then((r) => r.json()).then((d) => d.open === true).catch(() => false);

/** Walks in while the demo is open. An office computer stays one; only its network is let in. */
export async function enterDemo(): Promise<'office' | 'visitor'> {
  const { publicKeyJwk } = await ensureDeviceKeyPair();
  const res = await fetch('/api/auth/open', { method: 'POST', body: JSON.stringify({ publicKeyJwk }), cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) throw new ApiRequestError(res.status, data as ApiError);
  if (data.office) return 'office';
  setStoredDeviceId(data.deviceId);
  return 'visitor';
}

/** Signs in with this device's key. With no key the request goes unsigned: the server must refuse it and log the attempt. */
export async function signIn(email: string, password: string): Promise<string> {
  const body = { email, password };
  if (getStoredDeviceId() && (await getStoredKeyPair())) {
    const go = async () => (await apiFetch<{ user: { role: string } }>('/api/auth/login', { method: 'POST', body })).user.role;
    try { return await go(); } catch (e) {
      // A hotspot that changed address, while the demo is open: let this network in, then try once more.
      if (!(e instanceof ApiRequestError) || e.payload.error !== 'off_network' || !(await demoOpen())) throw e;
      await enterDemo();
      return go();
    }
  }
  const res = await fetch('/api/auth/login', { method: 'POST', body: JSON.stringify(body), cache: 'no-store' });
  const data = (await res.json()) as ApiError;
  throw new ApiRequestError(res.status, data);
}
