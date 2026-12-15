import { describe, expect, it } from 'vitest';
import {
  VisitorClass,
  VisitorEntryType,
  VisitorStatus,
} from '../generated/prisma/client.js';
import { maskPhone, toVisitorDto } from './visitors.mapper.js';

describe('visitor DTO mapping', () => {
  const visitor = {
    id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    societyId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    buildingId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    unitId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    visitorName: 'Guest',
    visitorPhone: '+919876543210',
    purpose: 'Visit',
    expectedAt: new Date('2026-12-02T10:00:00.000Z'),
    vehicleNumber: 'MH12AB1234',
    notes: 'Gate note',
    entryType: VisitorEntryType.EXPECTED,
    visitorClass: VisitorClass.IRREGULAR,
    regularAccessId: null,
    status: VisitorStatus.PENDING,
    createdByUserId: '22222222-2222-4222-8222-222222222222',
    decisionByUserId: null,
    decisionAt: null,
    checkedInAt: null,
    checkedOutAt: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    unit: { unitNumber: '101' },
    building: { code: 'A' },
  };

  it('exposes only gate-relevant visitor fields', () => {
    const dto = toVisitorDto(visitor);
    expect(Object.keys(dto).sort()).toEqual(
      [
        'buildingCode',
        'buildingId',
        'checkedInAt',
        'checkedOutAt',
        'createdAt',
        'createdByUserId',
        'decisionAt',
        'decisionByUserId',
        'entryType',
        'expectedAt',
        'id',
        'notes',
        'purpose',
        'regularAccessId',
        'societyId',
        'status',
        'unitId',
        'unitNumber',
        'updatedAt',
        'vehicleNumber',
        'visitorClass',
        'visitorName',
        'visitorPhone',
      ].sort(),
    );
    expect(dto).not.toHaveProperty('residentName');
    expect(dto).not.toHaveProperty('email');
    expect(dto).not.toHaveProperty('household');
    expect(dto).not.toHaveProperty('billing');
  });

  it('masks phones on list responses', () => {
    expect(maskPhone('+919876543210')).toMatch(/\*+3210$/);
    const dto = toVisitorDto(visitor, { maskPhone: true });
    expect(dto.visitorPhone).toBe(maskPhone(visitor.visitorPhone));
  });
});
