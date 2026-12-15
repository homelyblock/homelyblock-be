import { ServiceUnavailableException } from '@nestjs/common';
import type {
  IdentityCiphertextMeta,
  IdentityDocumentStorage,
} from './identity-document-storage.js';

export class DisabledIdentityDocumentStorage
  implements IdentityDocumentStorage
{
  readonly enabled = false;
  readonly mode = 'disabled' as const;

  async put(): Promise<IdentityCiphertextMeta> {
    throw new ServiceUnavailableException({
      message: 'Identity document storage is disabled',
      code: 'STORAGE_DISABLED',
    });
  }

  async get(): Promise<Buffer> {
    throw new ServiceUnavailableException({
      message: 'Identity document storage is disabled',
      code: 'STORAGE_DISABLED',
    });
  }

  async delete(): Promise<void> {
    return;
  }
}
