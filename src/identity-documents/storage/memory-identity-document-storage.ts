import { NotFoundException } from '@nestjs/common';
import {
  encryptIdentityPayload,
  decryptIdentityPayload,
} from './encryption.js';
import type {
  IdentityCiphertextMeta,
  IdentityDocumentStorage,
} from './identity-document-storage.js';

export class MemoryIdentityDocumentStorage implements IdentityDocumentStorage {
  readonly enabled = true;
  readonly mode = 'memory' as const;
  private readonly files = new Map<string, Buffer>();

  constructor(private readonly key: Buffer) {}

  async put(
    key: string,
    data: Buffer,
    _contentType: string,
  ): Promise<IdentityCiphertextMeta> {
    const { ciphertext, meta } = encryptIdentityPayload(this.key, data);
    this.files.set(key, ciphertext);
    return meta;
  }

  async get(key: string, meta: IdentityCiphertextMeta): Promise<Buffer> {
    const ciphertext = this.files.get(key);
    if (!ciphertext) {
      throw new NotFoundException({
        message: 'Identity document file not found',
        code: 'NOT_FOUND',
      });
    }
    return decryptIdentityPayload(this.key, ciphertext, meta);
  }

  async delete(key: string): Promise<void> {
    this.files.delete(key);
  }
}
