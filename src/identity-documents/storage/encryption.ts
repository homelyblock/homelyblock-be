import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { IdentityCiphertextMeta } from './identity-document-storage.js';

const ALGORITHM = 'aes-256-gcm' as const;

export function parseIdentityEncryptionKey(raw: string): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  const fromBase64 = Buffer.from(trimmed, 'base64');
  if (fromBase64.length === 32) {
    return fromBase64;
  }
  throw new Error(
    'IDENTITY_DOCUMENT_ENCRYPTION_KEY must be 32 bytes as hex (64 chars) or base64',
  );
}

export function encryptIdentityPayload(
  key: Buffer,
  plaintext: Buffer,
): { ciphertext: Buffer; meta: IdentityCiphertextMeta } {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted,
    meta: {
      algorithm: ALGORITHM,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
    },
  };
}

export function decryptIdentityPayload(
  key: Buffer,
  ciphertext: Buffer,
  meta: IdentityCiphertextMeta,
): Buffer {
  if (meta.algorithm !== ALGORITHM) {
    throw new Error(`Unsupported identity cipher algorithm: ${meta.algorithm}`);
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(meta.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(meta.authTag, 'base64'));
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
