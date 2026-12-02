-- Phase 2B Batch A: recognize SECURITY_GUARD on society memberships.
-- Assignment through membership APIs remains blocked until Batch B.
ALTER TYPE "MembershipRole" ADD VALUE 'SECURITY_GUARD';

-- Guards are society-scoped staff, not unit residents.
ALTER TABLE "society_memberships"
ADD CONSTRAINT "society_memberships_security_guard_unit_check"
CHECK (
  "role" <> 'SECURITY_GUARD'::"MembershipRole"
  OR "primary_unit_id" IS NULL
);
