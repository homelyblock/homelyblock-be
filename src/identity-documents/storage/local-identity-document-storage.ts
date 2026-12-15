import { createReadStream, createWriteStream, existsSync, mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  decryptIdentityPayload,
  encryptIdentityPayload,
} from './encryption.js';
import type {
  IdentityCiphertextMeta,
  IdentityDocumentStorage,
} from './identity-document-storage.js';

@Injectable()
export class LocalIdentityDocumentStorage implements IdentityDocumentStorage {
  readonly enabled = true;
  readonly mode = 'local' as const;

  constructor(
    private readonly rootDir: string,
    private readonly key: Buffer,
  ) {
    if (!rootDir || rootDir.trim().length === 0) {
      throw new Error('IDENTITY_DOCUMENT_DIR is required for local storage');
    }
    mkdirSync(rootDir, { recursive: true });
  }

  async put(
    key: string,
    data: Buffer,
    _contentType: string,
  ): Promise<IdentityCiphertextMeta> {
    const { ciphertext, meta } = encryptIdentityPayload(this.key, data);
    const target = this.resolvePath(key);
    mkdirSync(path.dirname(target), { recursive: true });
    await pipeline(Readable.from(ciphertext), createWriteStream(target));
    return meta;
  }

  async get(key: string, meta: IdentityCiphertextMeta): Promise<Buffer> {
    const target = this.resolvePath(key);
    if (!existsSync(target)) {
      throw new NotFoundException({
        message: 'Identity document file not found',
        code: 'NOT_FOUND',
      });
    }
    const chunks: Buffer[] = [];
    for await (const chunk of createReadStream(target)) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return decryptIdentityPayload(this.key, Buffer.concat(chunks), meta);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolvePath(key);
    if (!existsSync(target)) return;
    await unlink(target);
  }

  private resolvePath(key: string): string {
    if (key.includes('..') || key.startsWith('/') || key.includes('\\')) {
      throw new ServiceUnavailableException({
        message: 'Invalid identity document storage key',
        code: 'INVALID_STORAGE_KEY',
      });
    }
    return path.join(this.rootDir, key);
  }
}
