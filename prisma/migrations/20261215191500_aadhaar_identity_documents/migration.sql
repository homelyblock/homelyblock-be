-- Optional consent-gated Aadhaar support (front/back images + last-4 only)

CREATE TYPE "IdentityDocumentSide" AS ENUM ('SINGLE', 'FRONT', 'BACK');

ALTER TYPE "IdentityDocumentType" ADD VALUE IF NOT EXISTS 'AADHAAR';

ALTER TABLE "identity_documents"
  ADD COLUMN "document_side" "IdentityDocumentSide" NOT NULL DEFAULT 'SINGLE';

CREATE INDEX "identity_documents_owner_type_owner_id_document_type_document_side_idx"
  ON "identity_documents"("owner_type", "owner_id", "document_type", "document_side");
