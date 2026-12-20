import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export interface EnvelopeEncryptedPayload {
  encryptedBlob: string;
  wrappedDek: string;
  keyVersion: string;
}

function getMasterKek(): Buffer {
  const raw = process.env.HASSIL_MASTER_KEK;
  if (!raw) {
    throw new Error("HASSIL_MASTER_KEK environment variable is not configured");
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("HASSIL_MASTER_KEK must decode to exactly 32 bytes (AES-256)");
  }
  return key;
}

function encryptWithKey(plaintext: Buffer, key: Buffer): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

function decryptWithKey(encoded: string, key: Buffer): Buffer {
  const buf = Buffer.from(encoded, "base64");
  if (buf.length < IV_LENGTH + 16) {
    throw new Error("Invalid encrypted payload format");
  }
  const iv = buf.subarray(0, IV_LENGTH);
  const tag = buf.subarray(IV_LENGTH, IV_LENGTH + 16);
  const ciphertext = buf.subarray(IV_LENGTH + 16);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Encrypts sensitive connector secrets (OAuth tokens / API keys) using Envelope Encryption:
 * a fresh per-record 256-bit DEK encrypts the secret, and the DEK is wrapped with HASSIL_MASTER_KEK.
 */
export function encryptConnectorSecret(
  secretJson: Record<string, unknown>,
  keyVersion = "v1",
): EnvelopeEncryptedPayload {
  const kek = getMasterKek();
  const dek = crypto.randomBytes(32);
  const encryptedBlob = encryptWithKey(Buffer.from(JSON.stringify(secretJson), "utf8"), dek);
  const wrappedDek = encryptWithKey(dek, kek);
  return { encryptedBlob, wrappedDek, keyVersion };
}

/** Decrypts an envelope-encrypted connector secret strictly on the server. */
export function decryptConnectorSecret<T = Record<string, unknown>>(
  payload: EnvelopeEncryptedPayload,
): T {
  const kek = getMasterKek();
  const dek = decryptWithKey(payload.wrappedDek, kek);
  const plaintext = decryptWithKey(payload.encryptedBlob, dek).toString("utf8");
  return JSON.parse(plaintext) as T;
}
