import { Injectable, Logger } from '@nestjs/common';
import {
  MembershipStatus,
  NoticeStatus,
  PaymentRecordStatus,
  SocietyStatus,
  UnitStatus,
  VisitorStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type PlatformMonthPoint = {
  month: string;
  societies: number;
  profiles: number;
  buildings: number;
  activity: number;
};

export type PlatformStats = {
  societies: number;
  buildings: number;
  profiles: number;
  units: number;
  memberships: number;
  noticesPublished: number;
  visitorsHandled: number;
  paymentsRecorded: number;
  activityThisMonth: number;
  monthly: PlatformMonthPoint[];
};

type MonthRow = { month: string; count: number | bigint };

const CACHE_MS = 60_000;

const HANDLED_VISITOR_STATUSES: VisitorStatus[] = [
  VisitorStatus.APPROVED,
  VisitorStatus.CHECKED_IN,
  VisitorStatus.CHECKED_OUT,
];

@Injectable()
export class PlatformStatsService {
  private readonly logger = new Logger(PlatformStatsService.name);
  private cache: { at: number; value: PlatformStats } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getPublicStats(): Promise<PlatformStats> {
    const now = Date.now();
    if (this.cache && now - this.cache.at < CACHE_MS) {
      return this.cache.value;
    }

    const since = startOfMonthUtc(-5);
    const monthStart = startOfMonthUtc(0);

    try {
      const societies = await this.prisma.society.count({
        where: { status: SocietyStatus.ACTIVE },
      });
      const buildings = await this.prisma.building.count();
      // Public profiles only — never count the platform owner account.
      const profiles = await this.prisma.userProfile.count({
        where: { platformRole: null },
      });
      const units = await this.prisma.unit.count({
        where: { status: UnitStatus.ACTIVE },
      });
      const memberships = await this.prisma.societyMembership.count({
        where: { status: MembershipStatus.ACTIVE },
      });
      const noticesPublished = await this.prisma.notice.count({
        where: { status: NoticeStatus.PUBLISHED },
      });
      const visitorsHandled = await this.prisma.visitor.count({
        where: { status: { in: HANDLED_VISITOR_STATUSES } },
      });
      const paymentsRecorded = await this.prisma.maintenancePayment.count({
        where: { status: PaymentRecordStatus.RECORDED },
      });

      const [
        noticesThisMonth,
        visitorsThisMonth,
        paymentsThisMonth,
        complaintsThisMonth,
      ] = await Promise.all([
        this.prisma.notice.count({
          where: {
            status: NoticeStatus.PUBLISHED,
            publishedAt: { gte: monthStart },
          },
        }),
        this.prisma.visitor.count({
          where: { createdAt: { gte: monthStart } },
        }),
        this.prisma.maintenancePayment.count({
          where: {
            status: PaymentRecordStatus.RECORDED,
            paidAt: { gte: monthStart },
          },
        }),
        this.prisma.complaint.count({
          where: { createdAt: { gte: monthStart } },
        }),
      ]);

      const activityThisMonth =
        noticesThisMonth +
        visitorsThisMonth +
        paymentsThisMonth +
        complaintsThisMonth;

      const societyMonths = await this.createdAtMonthly('societies', since);
      const profileMonths = await this.profileMonthly(since);
      const buildingMonths = await this.createdAtMonthly('buildings', since);
      const noticeMonths = await this.noticeMonthly(since);
      const visitorMonths = await this.visitorMonthly(since);
      const paymentMonths = await this.paymentMonthly(since);
      const complaintMonths = await this.complaintMonthly(since);

      const months = monthKeys(since, 6);
      const societyMap = toCountMap(societyMonths);
      const profileMap = toCountMap(profileMonths);
      const buildingMap = toCountMap(buildingMonths);
      const noticeMap = toCountMap(noticeMonths);
      const visitorMap = toCountMap(visitorMonths);
      const paymentMap = toCountMap(paymentMonths);
      const complaintMap = toCountMap(complaintMonths);

      const value: PlatformStats = {
        societies,
        buildings,
        profiles,
        units,
        memberships,
        noticesPublished,
        visitorsHandled,
        paymentsRecorded,
        activityThisMonth,
        monthly: months.map((month) => ({
          month,
          societies: societyMap.get(month) ?? 0,
          profiles: profileMap.get(month) ?? 0,
          buildings: buildingMap.get(month) ?? 0,
          activity:
            (noticeMap.get(month) ?? 0) +
            (visitorMap.get(month) ?? 0) +
            (paymentMap.get(month) ?? 0) +
            (complaintMap.get(month) ?? 0),
        })),
      };

      this.cache = { at: now, value };
      return value;
    } catch (error) {
      const detail =
        error instanceof Error
          ? `${error.message}${
              'code' in error ? ` code=${String((error as { code?: unknown }).code)}` : ''
            }${
              'meta' in error ? ` meta=${JSON.stringify((error as { meta?: unknown }).meta)}` : ''
            }`
          : String(error);
      this.logger.error(`Failed to load public platform stats: ${detail}`);
      throw error;
    }
  }

  private createdAtMonthly(
    table: 'societies' | 'buildings',
    since: Date,
  ): Promise<MonthRow[]> {
    if (table === 'societies') {
      return this.prisma.$queryRaw<MonthRow[]>`
        SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
               CAST(COUNT(*) AS INTEGER) AS count
        FROM societies
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `;
    }
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
             CAST(COUNT(*) AS INTEGER) AS count
      FROM buildings
      WHERE created_at >= ${since}
      GROUP BY 1
      ORDER BY 1
    `;
  }

  private profileMonthly(since: Date): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
             CAST(COUNT(*) AS INTEGER) AS count
      FROM user_profiles
      WHERE created_at >= ${since}
        AND platform_role IS NULL
      GROUP BY 1
      ORDER BY 1
    `;
  }

  private noticeMonthly(since: Date): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', published_at), 'YYYY-MM') AS month,
             CAST(COUNT(*) AS INTEGER) AS count
      FROM notices
      WHERE status = CAST(${'PUBLISHED'} AS "NoticeStatus")
        AND published_at IS NOT NULL
        AND published_at >= ${since}
      GROUP BY 1
      ORDER BY 1
    `;
  }

  private visitorMonthly(since: Date): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
             CAST(COUNT(*) AS INTEGER) AS count
      FROM visitors
      WHERE created_at >= ${since}
      GROUP BY 1
      ORDER BY 1
    `;
  }

  private paymentMonthly(since: Date): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month,
             CAST(COUNT(*) AS INTEGER) AS count
      FROM maintenance_payments
      WHERE status = CAST(${'RECORDED'} AS "PaymentRecordStatus")
        AND paid_at >= ${since}
      GROUP BY 1
      ORDER BY 1
    `;
  }

  private complaintMonthly(since: Date): Promise<MonthRow[]> {
    return this.prisma.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
             CAST(COUNT(*) AS INTEGER) AS count
      FROM complaints
      WHERE created_at >= ${since}
      GROUP BY 1
      ORDER BY 1
    `;
  }
}

function toCountMap(rows: MonthRow[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(row.month, Number(row.count));
  }
  return map;
}

function startOfMonthUtc(monthOffset: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset, 1));
}

function monthKeys(from: Date, count: number): string[] {
  const keys: string[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  for (let i = 0; i < count; i += 1) {
    const year = cursor.getUTCFullYear();
    const month = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    keys.push(`${year}-${month}`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return keys;
}
