import { describe, expect, it } from 'vitest';
import {
  decryptIdentityPayload,
  encryptIdentityPayload,
  parseIdentityEncryptionKey,
} from './encryption.js';

describe('identity document encryption', () => {
  const key = parseIdentityEncryptionKey(Buffer.alloc(32, 9).toString('base64'));

  it('round-trips payloads with AES-256-GCM', () => {
    const plaintext = Buffer.from('sensitive-id-scan');
    const { ciphertext, meta } = encryptIdentityPayload(key, plaintext);
    expect(ciphertext.equals(plaintext)).toBe(false);
    expect(meta.algorithm).toBe('aes-256-gcm');
    expect(decryptIdentityPayload(key, ciphertext, meta).toString()).toBe(
      'sensitive-id-scan',
    );
  });

  it('rejects invalid key material', () => {
    expect(() => parseIdentityEncryptionKey('short')).toThrow(
      /IDENTITY_DOCUMENT_ENCRYPTION_KEY/,
    );
  });
});
