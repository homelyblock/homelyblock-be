import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { IdentityDocumentsController } from './identity-documents.controller.js';
import { IdentityDocumentsService } from './identity-documents.service.js';
import { DisabledIdentityDocumentStorage } from './storage/disabled-identity-document-storage.js';
import { parseIdentityEncryptionKey } from './storage/encryption.js';
import {
  IDENTITY_DOCUMENT_STORAGE,
  type IdentityDocumentStorage,
} from './storage/identity-document-storage.js';
import { LocalIdentityDocumentStorage } from './storage/local-identity-document-storage.js';
import { MemoryIdentityDocumentStorage } from './storage/memory-identity-document-storage.js';

@Module({
  imports: [AuthModule, AuthorizationModule],
  controllers: [IdentityDocumentsController],
  providers: [
    IdentityDocumentsService,
    {
      provide: IDENTITY_DOCUMENT_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService): IdentityDocumentStorage => {
        const mode = (
          config.get<string>('IDENTITY_DOCUMENT_STORAGE') ?? 'disabled'
        )
          .trim()
          .toLowerCase();
        const keyRaw = config.get<string>('IDENTITY_DOCUMENT_ENCRYPTION_KEY');
        try {
          if (mode === 'memory') {
            const key = parseIdentityEncryptionKey(
              keyRaw ?? Buffer.alloc(32, 7).toString('base64'),
            );
            return new MemoryIdentityDocumentStorage(key);
          }
          if (mode === 'local') {
            if (!keyRaw) {
              return new DisabledIdentityDocumentStorage();
            }
            const key = parseIdentityEncryptionKey(keyRaw);
            const dir =
              config.get<string>('IDENTITY_DOCUMENT_DIR') ??
              './storage/identity-documents';
            return new LocalIdentityDocumentStorage(dir, key);
          }
        } catch (error) {
          // Never take down the whole API for a bad identity-storage key.
          console.warn(
            '[identity-documents] Storage disabled:',
            error instanceof Error ? error.message : error,
          );
          return new DisabledIdentityDocumentStorage();
        }
        return new DisabledIdentityDocumentStorage();
      },
    },
  ],
  exports: [IdentityDocumentsService, IDENTITY_DOCUMENT_STORAGE],
})
export class IdentityDocumentsModule {}
