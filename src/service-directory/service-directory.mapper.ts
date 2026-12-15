import type {
  AssociationStatus,
  ProviderKind,
  ServiceCategory,
  ServiceProvider,
  ServiceProviderUnitAssociation,
  VerificationStatus,
} from '../generated/prisma/client.js';

export type UnitAssociationDto = {
  id: string;
  serviceProviderId: string;
  societyId: string;
  buildingId: string;
  unitId: string;
  unitNumber?: string;
  buildingCode?: string;
  employmentStartAt: string;
  employmentEndAt: string | null;
  status: AssociationStatus;
  approvedByUserId: string | null;
  approvedAt: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
};

export type ServiceProviderDto = {
  id: string;
  societyId: string;
  name: string;
  category: ServiceCategory;
  providerKind: ProviderKind;
  description: string | null;
  contactPerson: string | null;
  phone: string;
  whatsappNumber: string | null;
  address: string | null;
  photoStorageKey: string | null;
  currentAddress: string | null;
  permanentAddress: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  verifiedByUserId: string | null;
  employmentStartAt: string | null;
  employmentEndAt: string | null;
  isActive: boolean;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  unitAssociations?: UnitAssociationDto[];
};

export function toUnitAssociationDto(
  row: ServiceProviderUnitAssociation & {
    unit?: { unitNumber: string };
    building?: { code: string };
  },
): UnitAssociationDto {
  return {
    id: row.id,
    serviceProviderId: row.serviceProviderId,
    societyId: row.societyId,
    buildingId: row.buildingId,
    unitId: row.unitId,
    unitNumber: row.unit?.unitNumber,
    buildingCode: row.building?.code,
    employmentStartAt: row.employmentStartAt.toISOString(),
    employmentEndAt: row.employmentEndAt?.toISOString() ?? null,
    status: row.status,
    approvedByUserId: row.approvedByUserId,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toServiceProviderDto(
  provider: ServiceProvider & {
    unitAssociations?: Array<
      ServiceProviderUnitAssociation & {
        unit?: { unitNumber: string };
        building?: { code: string };
      }
    >;
  },
  options?: { sensitivity?: 'full' | 'operational' },
): ServiceProviderDto {
  const sensitivity = options?.sensitivity ?? 'full';
  const base: ServiceProviderDto = {
    id: provider.id,
    societyId: provider.societyId,
    name: provider.name,
    category: provider.category,
    providerKind: provider.providerKind,
    description: provider.description,
    contactPerson: provider.contactPerson,
    phone: provider.phone,
    whatsappNumber: provider.whatsappNumber,
    address: provider.address,
    photoStorageKey: provider.photoStorageKey,
    currentAddress:
      sensitivity === 'full' ? provider.currentAddress : null,
    permanentAddress:
      sensitivity === 'full' ? provider.permanentAddress : null,
    emergencyContactName:
      sensitivity === 'full' ? provider.emergencyContactName : null,
    emergencyContactPhone:
      sensitivity === 'full' ? provider.emergencyContactPhone : null,
    verificationStatus: provider.verificationStatus,
    verifiedAt: provider.verifiedAt?.toISOString() ?? null,
    verifiedByUserId: provider.verifiedByUserId,
    employmentStartAt: provider.employmentStartAt?.toISOString() ?? null,
    employmentEndAt: provider.employmentEndAt?.toISOString() ?? null,
    isActive: provider.isActive,
    createdByUserId: provider.createdByUserId,
    createdAt: provider.createdAt.toISOString(),
    updatedAt: provider.updatedAt.toISOString(),
  };
  if (provider.unitAssociations) {
    base.unitAssociations = provider.unitAssociations.map(toUnitAssociationDto);
  }
  return base;
}
