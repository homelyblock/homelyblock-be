-- Service provider profiles, guard profiles, identity documents, regular visitors

CREATE TYPE "ProviderKind" AS ENUM ('VENDOR', 'HOUSEHOLD_STAFF');
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED');
CREATE TYPE "VisitorClass" AS ENUM ('REGULAR', 'IRREGULAR');
CREATE TYPE "IdentityDocumentType" AS ENUM ('PAN', 'DRIVING_LICENSE', 'VOTER_ID', 'PASSPORT', 'OTHER');
CREATE TYPE "IdentityDocumentOwnerType" AS ENUM ('SERVICE_PROVIDER', 'SECURITY_GUARD');
CREATE TYPE "RegularAccessStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'EXPIRED', 'REVOKED');
CREATE TYPE "AssociationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'ENDED');

ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'COOK';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'MAID';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'DRIVER';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'MILK_DELIVERY';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'NEWSPAPER';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'OTHER_DOMESTIC';

ALTER TABLE "service_providers"
  ADD COLUMN "provider_kind" "ProviderKind" NOT NULL DEFAULT 'VENDOR',
  ADD COLUMN "photo_storage_key" TEXT,
  ADD COLUMN "current_address" TEXT,
  ADD COLUMN "permanent_address" TEXT,
  ADD COLUMN "emergency_contact_name" TEXT,
  ADD COLUMN "emergency_contact_phone" TEXT,
  ADD COLUMN "verification_status" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN "verified_at" TIMESTAMPTZ(6),
  ADD COLUMN "verified_by_user_id" UUID,
  ADD COLUMN "employment_start_at" TIMESTAMPTZ(6),
  ADD COLUMN "employment_end_at" TIMESTAMPTZ(6);

ALTER TABLE "service_providers"
  ADD CONSTRAINT "service_providers_verified_by_user_id_fkey"
  FOREIGN KEY ("verified_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "service_providers_society_id_provider_kind_is_active_idx"
  ON "service_providers"("society_id", "provider_kind", "is_active");
CREATE INDEX "service_providers_society_id_verification_status_idx"
  ON "service_providers"("society_id", "verification_status");

ALTER TABLE "visitors"
  ADD COLUMN "visitor_class" "VisitorClass" NOT NULL DEFAULT 'IRREGULAR',
  ADD COLUMN "regular_access_id" UUID;

CREATE INDEX "visitors_regular_access_id_created_at_idx"
  ON "visitors"("regular_access_id", "created_at");
CREATE INDEX "visitors_society_id_visitor_class_status_idx"
  ON "visitors"("society_id", "visitor_class", "status");

CREATE TABLE "service_provider_unit_associations" (
  "id" UUID NOT NULL,
  "service_provider_id" UUID NOT NULL,
  "society_id" UUID NOT NULL,
  "building_id" UUID NOT NULL,
  "unit_id" UUID NOT NULL,
  "employment_start_at" TIMESTAMPTZ(6) NOT NULL,
  "employment_end_at" TIMESTAMPTZ(6),
  "status" "AssociationStatus" NOT NULL DEFAULT 'PENDING',
  "approved_by_user_id" UUID,
  "approved_at" TIMESTAMPTZ(6),
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "service_provider_unit_associations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "service_provider_unit_associations_service_provider_id_unit_id_key"
  ON "service_provider_unit_associations"("service_provider_id", "unit_id");
CREATE INDEX "service_provider_unit_associations_society_id_status_idx"
  ON "service_provider_unit_associations"("society_id", "status");
CREATE INDEX "service_provider_unit_associations_unit_id_status_idx"
  ON "service_provider_unit_associations"("unit_id", "status");
CREATE INDEX "service_provider_unit_associations_service_provider_id_status_idx"
  ON "service_provider_unit_associations"("service_provider_id", "status");

ALTER TABLE "service_provider_unit_associations"
  ADD CONSTRAINT "service_provider_unit_associations_service_provider_id_fkey"
  FOREIGN KEY ("service_provider_id") REFERENCES "service_providers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_provider_unit_associations"
  ADD CONSTRAINT "service_provider_unit_associations_society_id_fkey"
  FOREIGN KEY ("society_id") REFERENCES "societies"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_provider_unit_associations"
  ADD CONSTRAINT "service_provider_unit_associations_building_id_society_id_fkey"
  FOREIGN KEY ("building_id", "society_id") REFERENCES "buildings"("id", "society_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_provider_unit_associations"
  ADD CONSTRAINT "service_provider_unit_associations_unit_society_fkey"
  FOREIGN KEY ("unit_id", "building_id", "society_id") REFERENCES "units"("id", "building_id", "society_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_provider_unit_associations"
  ADD CONSTRAINT "service_provider_unit_associations_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_provider_unit_associations"
  ADD CONSTRAINT "service_provider_unit_associations_approved_by_user_id_fkey"
  FOREIGN KEY ("approved_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "identity_documents" (
  "id" UUID NOT NULL,
  "owner_type" "IdentityDocumentOwnerType" NOT NULL,
  "owner_id" UUID NOT NULL,
  "society_id" UUID NOT NULL,
  "document_type" "IdentityDocumentType" NOT NULL,
  "consent_given_at" TIMESTAMPTZ(6) NOT NULL,
  "consent_by_user_id" UUID NOT NULL,
  "storage_key" TEXT NOT NULL,
  "content_type" TEXT NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "ciphertext_meta" JSONB,
  "display_last_four" TEXT,
  "original_filename" TEXT NOT NULL,
  "uploaded_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "identity_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "identity_documents_storage_key_key" ON "identity_documents"("storage_key");
CREATE INDEX "identity_documents_owner_type_owner_id_created_at_idx"
  ON "identity_documents"("owner_type", "owner_id", "created_at");
CREATE INDEX "identity_documents_society_id_created_at_idx"
  ON "identity_documents"("society_id", "created_at");

ALTER TABLE "identity_documents"
  ADD CONSTRAINT "identity_documents_society_id_fkey"
  FOREIGN KEY ("society_id") REFERENCES "societies"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "identity_documents"
  ADD CONSTRAINT "identity_documents_consent_by_user_id_fkey"
  FOREIGN KEY ("consent_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "identity_documents"
  ADD CONSTRAINT "identity_documents_uploaded_by_user_id_fkey"
  FOREIGN KEY ("uploaded_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "security_guard_profiles" (
  "id" UUID NOT NULL,
  "membership_id" UUID NOT NULL,
  "society_id" UUID NOT NULL,
  "employee_id" TEXT,
  "employer" TEXT,
  "joining_date" DATE,
  "shift_assignment" TEXT,
  "employment_status" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
  "photo_storage_key" TEXT,
  "current_address" TEXT,
  "permanent_address" TEXT,
  "emergency_contact_name" TEXT,
  "emergency_contact_phone" TEXT,
  "verification_status" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  "verified_at" TIMESTAMPTZ(6),
  "verified_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "security_guard_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "security_guard_profiles_membership_id_key"
  ON "security_guard_profiles"("membership_id");
CREATE INDEX "security_guard_profiles_society_id_employment_status_idx"
  ON "security_guard_profiles"("society_id", "employment_status");
CREATE INDEX "security_guard_profiles_society_id_verification_status_idx"
  ON "security_guard_profiles"("society_id", "verification_status");

ALTER TABLE "security_guard_profiles"
  ADD CONSTRAINT "security_guard_profiles_membership_id_fkey"
  FOREIGN KEY ("membership_id") REFERENCES "society_memberships"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "security_guard_profiles"
  ADD CONSTRAINT "security_guard_profiles_society_id_fkey"
  FOREIGN KEY ("society_id") REFERENCES "societies"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "security_guard_profiles"
  ADD CONSTRAINT "security_guard_profiles_verified_by_user_id_fkey"
  FOREIGN KEY ("verified_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "regular_visitor_accesses" (
  "id" UUID NOT NULL,
  "service_provider_id" UUID NOT NULL,
  "society_id" UUID NOT NULL,
  "building_id" UUID NOT NULL,
  "unit_id" UUID NOT NULL,
  "valid_from" TIMESTAMPTZ(6) NOT NULL,
  "valid_to" TIMESTAMPTZ(6) NOT NULL,
  "status" "RegularAccessStatus" NOT NULL DEFAULT 'PENDING',
  "schedule" JSONB NOT NULL,
  "purpose" TEXT,
  "approved_by_user_id" UUID,
  "approved_at" TIMESTAMPTZ(6),
  "created_by_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "regular_visitor_accesses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "regular_visitor_accesses_society_id_status_valid_to_idx"
  ON "regular_visitor_accesses"("society_id", "status", "valid_to");
CREATE INDEX "regular_visitor_accesses_unit_id_status_idx"
  ON "regular_visitor_accesses"("unit_id", "status");
CREATE INDEX "regular_visitor_accesses_service_provider_id_status_idx"
  ON "regular_visitor_accesses"("service_provider_id", "status");

ALTER TABLE "regular_visitor_accesses"
  ADD CONSTRAINT "regular_visitor_accesses_service_provider_id_fkey"
  FOREIGN KEY ("service_provider_id") REFERENCES "service_providers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "regular_visitor_accesses"
  ADD CONSTRAINT "regular_visitor_accesses_society_id_fkey"
  FOREIGN KEY ("society_id") REFERENCES "societies"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "regular_visitor_accesses"
  ADD CONSTRAINT "regular_visitor_accesses_building_id_society_id_fkey"
  FOREIGN KEY ("building_id", "society_id") REFERENCES "buildings"("id", "society_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "regular_visitor_accesses"
  ADD CONSTRAINT "regular_visitor_accesses_unit_society_fkey"
  FOREIGN KEY ("unit_id", "building_id", "society_id") REFERENCES "units"("id", "building_id", "society_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "regular_visitor_accesses"
  ADD CONSTRAINT "regular_visitor_accesses_created_by_user_id_fkey"
  FOREIGN KEY ("created_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "regular_visitor_accesses"
  ADD CONSTRAINT "regular_visitor_accesses_approved_by_user_id_fkey"
  FOREIGN KEY ("approved_by_user_id") REFERENCES "user_profiles"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "visitors"
  ADD CONSTRAINT "visitors_regular_access_id_fkey"
  FOREIGN KEY ("regular_access_id") REFERENCES "regular_visitor_accesses"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
