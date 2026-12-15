import type {
  IdentityDocument,
  IdentityDocumentSide,
  IdentityDocumentType,
} from '../generated/prisma/client.js';

export type IdentityDocumentDto = {
  id: string;
  ownerType: string;
  ownerId: string;
  societyId: string;
  documentType: IdentityDocumentType;
  documentSide: IdentityDocumentSide;
  consentGivenAt: string;
  /** Masked last-4 only. Never a full Aadhaar number. */
  displayLastFour: string | null;
  contentType: string;
  sizeBytes: number;
  originalFilename: string;
  uploadedByUserId: string;
  createdAt: string;
};

export function toIdentityDocumentDto(
  doc: IdentityDocument,
): IdentityDocumentDto {
  return {
    id: doc.id,
    ownerType: doc.ownerType,
    ownerId: doc.ownerId,
    societyId: doc.societyId,
    documentType: doc.documentType,
    documentSide: doc.documentSide,
    consentGivenAt: doc.consentGivenAt.toISOString(),
    displayLastFour: doc.displayLastFour,
    contentType: doc.contentType,
    sizeBytes: doc.sizeBytes,
    originalFilename: doc.originalFilename,
    uploadedByUserId: doc.uploadedByUserId,
    createdAt: doc.createdAt.toISOString(),
  };
}
