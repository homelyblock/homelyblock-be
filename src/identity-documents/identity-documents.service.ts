import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuthorizationService } from '../authorization/authorization.service.js';
import {
  IdentityDocumentOwnerType,
  IdentityDocumentSide,
  IdentityDocumentType,
  MembershipRole,
  MembershipStatus,
  PlatformRole,
  Prisma,
  type IdentityDocument,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  toIdentityDocumentDto,
  type IdentityDocumentDto,
} from './identity-documents.mapper.js';
import {
  ALLOWED_IDENTITY_DOCUMENT_TYPES,
  IDENTITY_DOCUMENT_STORAGE,
  MAX_IDENTITY_DOCUMENT_BYTES,
  MAX_IDENTITY_DOCUMENTS_PER_OWNER,
  type IdentityCiphertextMeta,
  type IdentityDocumentStorage,
} from './storage/identity-document-storage.js';

export type UploadedIdentityFile = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
};

@Injectable()
export class IdentityDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
    @Inject(IDENTITY_DOCUMENT_STORAGE)
    private readonly storage: IdentityDocumentStorage,
  ) {}

  async listForOwner(
    user: AuthenticatedUser,
    ownerType: IdentityDocumentOwnerType,
    ownerId: string,
    societyId: string,
  ): Promise<IdentityDocumentDto[]> {
    await this.assertCanManageDocuments(user, ownerType, ownerId, societyId);
    const rows = await this.prisma.identityDocument.findMany({
      where: { ownerType, ownerId, societyId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toIdentityDocumentDto);
  }

  async upload(
    user: AuthenticatedUser,
    ownerType: IdentityDocumentOwnerType,
    ownerId: string,
    societyId: string,
    file: UploadedIdentityFile,
    documentType: IdentityDocumentType,
    consent: boolean,
    displayLastFour?: string | null,
    documentSide?: IdentityDocumentSide | string | null,
  ): Promise<IdentityDocumentDto> {
    await this.assertCanManageDocuments(user, ownerType, ownerId, societyId);
    if (!consent) {
      throw new BadRequestException({
        message: 'Explicit consent is required to store identity documents',
        code: 'CONSENT_REQUIRED',
      });
    }
    this.assertValidFile(file);
    const side = resolveDocumentSide(documentType, documentSide);
    if (documentType === IdentityDocumentType.AADHAAR) {
      if (!documentSide) {
        throw new BadRequestException({
          message: 'Aadhaar uploads require documentSide FRONT or BACK',
          code: 'BAD_REQUEST',
        });
      }
      if (
        side !== IdentityDocumentSide.FRONT &&
        side !== IdentityDocumentSide.BACK
      ) {
        throw new BadRequestException({
          message: 'Aadhaar uploads require documentSide FRONT or BACK',
          code: 'BAD_REQUEST',
        });
      }
      // Images only for Aadhaar card photos (no PDF).
      if (!file.mimetype.startsWith('image/')) {
        throw new BadRequestException({
          message: 'Aadhaar front/back must be an image',
          code: 'BAD_REQUEST',
        });
      }
    }

    // Replacing an Aadhaar side counts as one document, not two.
    let replacedDocumentId: string | null = null;
    if (
      documentType === IdentityDocumentType.AADHAAR &&
      (side === IdentityDocumentSide.FRONT || side === IdentityDocumentSide.BACK)
    ) {
      const existingSide = await this.prisma.identityDocument.findFirst({
        where: {
          ownerType,
          ownerId,
          documentType: IdentityDocumentType.AADHAAR,
          documentSide: side,
        },
      });
      if (existingSide) {
        replacedDocumentId = existingSide.id;
      }
    }

    const documentId = randomUUID();
    const storageKey = `${societyId}/${ownerType.toLowerCase()}/${ownerId}/${documentId}`;
    const meta = await this.storage.put(storageKey, file.buffer, file.mimetype);

    try {
      let previousStorageKey: string | null = null;
      const doc = await this.prisma.$transaction(async (tx) => {
        if (replacedDocumentId) {
          const previous = await tx.identityDocument.findUnique({
            where: { id: replacedDocumentId },
          });
          if (previous) {
            previousStorageKey = previous.storageKey;
            await tx.identityDocument.delete({
              where: { id: replacedDocumentId },
            });
          }
        } else {
          const count = await tx.identityDocument.count({
            where: { ownerType, ownerId },
          });
          if (count >= MAX_IDENTITY_DOCUMENTS_PER_OWNER) {
            throw new BadRequestException({
              message: `At most ${MAX_IDENTITY_DOCUMENTS_PER_OWNER} identity documents are allowed`,
              code: 'BAD_REQUEST',
            });
          }
        }

        return tx.identityDocument.create({
          data: {
            id: documentId,
            ownerType,
            ownerId,
            societyId,
            documentType,
            documentSide: side,
            consentGivenAt: new Date(),
            consentByUserId: user.id,
            storageKey,
            contentType: file.mimetype,
            sizeBytes: file.size,
            ciphertextMeta: meta as unknown as Prisma.InputJsonValue,
            displayLastFour: sanitizeLastFour(displayLastFour),
            originalFilename: file.originalname.slice(0, 200),
            uploadedByUserId: user.id,
          },
        });
      });

      if (previousStorageKey) {
        await this.storage.delete(previousStorageKey);
      }

      await this.audit(
        user.id,
        societyId,
        replacedDocumentId
          ? 'identity_document.replace'
          : 'identity_document.upload',
        doc.id,
        {
          ownerType,
          ownerId,
          documentType,
          documentSide: side,
          replacedDocumentId,
        },
      );
      return toIdentityDocumentDto(doc);
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async download(
    user: AuthenticatedUser,
    documentId: string,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const doc = await this.requireDocument(documentId);
    await this.assertCanManageDocuments(
      user,
      doc.ownerType,
      doc.ownerId,
      doc.societyId,
    );
    const meta = doc.ciphertextMeta as IdentityCiphertextMeta | null;
    if (!meta?.iv || !meta?.authTag || !meta?.algorithm) {
      throw new NotFoundException({
        message: 'Identity document ciphertext metadata missing',
        code: 'NOT_FOUND',
      });
    }
    const buffer = await this.storage.get(doc.storageKey, meta);
    await this.audit(
      user.id,
      doc.societyId,
      'identity_document.download',
      doc.id,
      { ownerType: doc.ownerType, ownerId: doc.ownerId },
    );
    return {
      buffer,
      contentType: doc.contentType,
      filename: safeFilename(doc.originalFilename),
    };
  }

  async remove(user: AuthenticatedUser, documentId: string): Promise<void> {
    const doc = await this.requireDocument(documentId);
    await this.assertCanManageDocuments(
      user,
      doc.ownerType,
      doc.ownerId,
      doc.societyId,
    );
    await this.prisma.identityDocument.delete({ where: { id: documentId } });
    await this.storage.delete(doc.storageKey);
    await this.audit(
      user.id,
      doc.societyId,
      'identity_document.delete',
      documentId,
      { ownerType: doc.ownerType, ownerId: doc.ownerId },
    );
  }

  private assertValidFile(file: UploadedIdentityFile): void {
    if (!file?.buffer?.length) {
      throw new BadRequestException({
        message: 'Identity document file is required',
        code: 'BAD_REQUEST',
      });
    }
    if (file.size > MAX_IDENTITY_DOCUMENT_BYTES) {
      throw new BadRequestException({
        message: 'Identity document exceeds size limit',
        code: 'BAD_REQUEST',
      });
    }
    if (
      !(ALLOWED_IDENTITY_DOCUMENT_TYPES as readonly string[]).includes(
        file.mimetype,
      )
    ) {
      throw new BadRequestException({
        message: 'Unsupported identity document type',
        code: 'BAD_REQUEST',
      });
    }
  }

  private async requireDocument(documentId: string): Promise<IdentityDocument> {
    const doc = await this.prisma.identityDocument.findUnique({
      where: { id: documentId },
    });
    if (!doc) {
      throw new NotFoundException({
        message: 'Identity document not found',
        code: 'NOT_FOUND',
      });
    }
    return doc;
  }

  /**
   * Admins: society-wide. Residents: service-provider docs only when associated
   * with their primary unit (or they created the provider). Guards: never.
   */
  private async assertCanManageDocuments(
    user: AuthenticatedUser,
    ownerType: IdentityDocumentOwnerType,
    ownerId: string,
    societyId: string,
  ): Promise<void> {
    if (user.platformRole === PlatformRole.PLATFORM_OWNER) {
      await this.authorization.ensureSocietyExists(societyId);
      return;
    }

    const membership = await this.prisma.societyMembership.findFirst({
      where: {
        userId: user.id,
        societyId,
        status: MembershipStatus.ACTIVE,
      },
      select: { role: true, primaryUnitId: true },
    });
    if (!membership) {
      throw new NotFoundException({
        message: 'Identity document not found',
        code: 'NOT_FOUND',
      });
    }
    if (membership.role === MembershipRole.SECURITY_GUARD) {
      throw new ForbiddenException({
        message: 'Security guards cannot access identity documents',
        code: 'FORBIDDEN',
      });
    }
    if (membership.role === MembershipRole.SOCIETY_ADMIN) {
      await this.assertOwnerExists(ownerType, ownerId, societyId);
      return;
    }

    // Resident
    if (ownerType !== IdentityDocumentOwnerType.SERVICE_PROVIDER) {
      throw new ForbiddenException({
        message: 'Residents can only manage service provider identity documents',
        code: 'FORBIDDEN',
      });
    }
    const provider = await this.prisma.serviceProvider.findFirst({
      where: { id: ownerId, societyId },
      select: {
        id: true,
        createdByUserId: true,
        unitAssociations: {
          where: {
            status: { in: ['PENDING', 'APPROVED'] },
            ...(membership.primaryUnitId
              ? { unitId: membership.primaryUnitId }
              : { unitId: '__none__' }),
          },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!provider) {
      throw new NotFoundException({
        message: 'Identity document not found',
        code: 'NOT_FOUND',
      });
    }
    const allowed =
      provider.createdByUserId === user.id ||
      provider.unitAssociations.length > 0;
    if (!allowed) {
      throw new ForbiddenException({
        message: 'You cannot manage identity documents for this provider',
        code: 'FORBIDDEN',
      });
    }
  }

  private async assertOwnerExists(
    ownerType: IdentityDocumentOwnerType,
    ownerId: string,
    societyId: string,
  ): Promise<void> {
    if (ownerType === IdentityDocumentOwnerType.SERVICE_PROVIDER) {
      const provider = await this.prisma.serviceProvider.findFirst({
        where: { id: ownerId, societyId },
        select: { id: true },
      });
      if (!provider) {
        throw new NotFoundException({
          message: 'Service provider not found',
          code: 'NOT_FOUND',
        });
      }
      return;
    }
    const profile = await this.prisma.securityGuardProfile.findFirst({
      where: { id: ownerId, societyId },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException({
        message: 'Security guard profile not found',
        code: 'NOT_FOUND',
      });
    }
  }

  private async audit(
    actorUserId: string,
    societyId: string,
    action: string,
    entityId: string,
    metadata?: Prisma.InputJsonValue,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        societyId,
        actorUserId,
        action,
        entityType: 'identity_document',
        entityId,
        metadata,
      },
    });
  }
}

/**
 * Persist only a last-4 masked reference. Full Aadhaar (12 digits) is reduced
 * to last 4 and never stored whole.
 */
function sanitizeLastFour(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length === 0) return null;
  return digits.slice(-4);
}

function resolveDocumentSide(
  documentType: IdentityDocumentType,
  raw?: IdentityDocumentSide | string | null,
): IdentityDocumentSide {
  if (
    raw === IdentityDocumentSide.FRONT ||
    raw === IdentityDocumentSide.BACK ||
    raw === IdentityDocumentSide.SINGLE ||
    raw === 'FRONT' ||
    raw === 'BACK' ||
    raw === 'SINGLE'
  ) {
    return raw as IdentityDocumentSide;
  }
  if (documentType === IdentityDocumentType.AADHAAR) {
    return IdentityDocumentSide.FRONT;
  }
  return IdentityDocumentSide.SINGLE;
}

function safeFilename(name: string): string {
  return name.replace(/[\r\n"]/g, '_').slice(0, 180) || 'document';
}
