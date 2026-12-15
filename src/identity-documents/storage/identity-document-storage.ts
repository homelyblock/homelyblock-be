export const IDENTITY_DOCUMENT_STORAGE = Symbol('IDENTITY_DOCUMENT_STORAGE');

export const ALLOWED_IDENTITY_DOCUMENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_IDENTITY_DOCUMENT_BYTES = 5 * 1024 * 1024;
/** Allows Aadhaar front+back plus other IDs. */
export const MAX_IDENTITY_DOCUMENTS_PER_OWNER = 8;

export type IdentityCiphertextMeta = {
  algorithm: 'aes-256-gcm';
  iv: string;
  authTag: string;
};

export type IdentityDocumentStorage = {
  readonly enabled: boolean;
  readonly mode: 'disabled' | 'local' | 'memory';
  put(
    key: string,
    data: Buffer,
    contentType: string,
  ): Promise<IdentityCiphertextMeta>;
  get(key: string, meta: IdentityCiphertextMeta): Promise<Buffer>;
  delete(key: string): Promise<void>;
};
