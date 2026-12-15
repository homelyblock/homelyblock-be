import type {
  RegularAccessStatus,
  RegularVisitorAccess,
  ServiceProvider,
} from '../generated/prisma/client.js';

export type ScheduleWindow = {
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
};

export type RegularVisitorAccessDto = {
  id: string;
  serviceProviderId: string;
  serviceProviderName?: string;
  serviceProviderPhone?: string;
  societyId: string;
  buildingId: string;
  unitId: string;
  unitNumber?: string;
  buildingCode?: string;
  validFrom: string;
  validTo: string;
  status: RegularAccessStatus;
  schedule: ScheduleWindow[];
  purpose: string | null;
  approvedByUserId: string | null;
  approvedAt: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
};

export function toRegularAccessDto(
  row: RegularVisitorAccess & {
    serviceProvider?: Pick<ServiceProvider, 'name' | 'phone'>;
    unit?: { unitNumber: string };
    building?: { code: string };
  },
): RegularVisitorAccessDto {
  return {
    id: row.id,
    serviceProviderId: row.serviceProviderId,
    serviceProviderName: row.serviceProvider?.name,
    serviceProviderPhone: row.serviceProvider?.phone,
    societyId: row.societyId,
    buildingId: row.buildingId,
    unitId: row.unitId,
    unitNumber: row.unit?.unitNumber,
    buildingCode: row.building?.code,
    validFrom: row.validFrom.toISOString(),
    validTo: row.validTo.toISOString(),
    status: row.status,
    schedule: normalizeSchedule(row.schedule),
    purpose: row.purpose,
    approvedByUserId: row.approvedByUserId,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeSchedule(value: unknown): ScheduleWindow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const days = Array.isArray(row.daysOfWeek)
        ? row.daysOfWeek.filter((d): d is number => typeof d === 'number')
        : [];
      const startTime =
        typeof row.startTime === 'string' ? row.startTime : null;
      const endTime = typeof row.endTime === 'string' ? row.endTime : null;
      if (!startTime || !endTime || days.length === 0) return null;
      return { daysOfWeek: days, startTime, endTime };
    })
    .filter((item): item is ScheduleWindow => item !== null);
}
