import { PlatformStatsService } from './platform-stats.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('PlatformStatsService', () => {
  const societyCount = vi.fn();
  const buildingCount = vi.fn();
  const profileCount = vi.fn();
  const unitCount = vi.fn();
  const membershipCount = vi.fn();
  const noticeCount = vi.fn();
  const visitorCount = vi.fn();
  const paymentCount = vi.fn();
  const complaintCount = vi.fn();
  const queryRaw = vi.fn();

  function createService() {
    return new PlatformStatsService({
      society: { count: societyCount },
      building: { count: buildingCount },
      userProfile: { count: profileCount },
      unit: { count: unitCount },
      societyMembership: { count: membershipCount },
      notice: { count: noticeCount },
      visitor: { count: visitorCount },
      maintenancePayment: { count: paymentCount },
      complaint: { count: complaintCount },
      $queryRaw: queryRaw,
    } as unknown as PrismaService);
  }

  beforeEach(() => {
    for (const fn of [
      societyCount,
      buildingCount,
      profileCount,
      unitCount,
      membershipCount,
      noticeCount,
      visitorCount,
      paymentCount,
      complaintCount,
      queryRaw,
    ]) {
      fn.mockReset();
    }
    societyCount.mockResolvedValue(4);
    buildingCount.mockResolvedValue(12);
    profileCount.mockResolvedValue(58);
    unitCount.mockResolvedValue(140);
    membershipCount.mockResolvedValue(50);
    noticeCount.mockResolvedValueOnce(20).mockResolvedValueOnce(3);
    visitorCount.mockResolvedValueOnce(35).mockResolvedValueOnce(6);
    paymentCount.mockResolvedValueOnce(18).mockResolvedValueOnce(4);
    complaintCount.mockResolvedValue(2);
    queryRaw.mockResolvedValue([{ month: '2026-06', count: 1 }]);
  });

  it('returns activity totals without platform-owner profiles and caches briefly', async () => {
    const service = createService();
    const stats = await service.getPublicStats();

    expect(profileCount).toHaveBeenCalledWith({
      where: { platformRole: null },
    });
    expect(stats.societies).toBe(4);
    expect(stats.memberships).toBe(50);
    expect(stats.noticesPublished).toBe(20);
    expect(stats.visitorsHandled).toBe(35);
    expect(stats.paymentsRecorded).toBe(18);
    expect(stats.activityThisMonth).toBe(15);
    expect(stats.monthly).toHaveLength(6);
    expect(stats.monthly[0]?.activity).toBeTypeOf('number');

    await service.getPublicStats();
    expect(societyCount).toHaveBeenCalledOnce();
  });
});
