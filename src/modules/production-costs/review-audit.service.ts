import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

/** Audit trail. Kegagalan menulis audit dicatat, tidak menggagalkan request. */
@Injectable()
export class ReviewAuditService {
  private readonly logger = new Logger(ReviewAuditService.name);

  constructor(private prisma: PrismaService) {}

  async record(data: Omit<Prisma.ReviewRunUncheckedCreateInput, 'inputHash'>): Promise<string | null> {
    try {
      const inputHash = createHash('sha256').update(JSON.stringify(data.facts)).digest('hex');
      const run = await this.prisma.reviewRun.create({ data: { ...data, inputHash }, select: { id: true } });
      return run.id;
    } catch (error) {
      this.logger.warn(`Audit review gagal disimpan: ${(error as Error).name}`);
      return null;
    }
  }

  /** Menautkan keputusan Direktur ke analisis terakhir yang ia lihat. */
  async recordDecision(costId: string, userId: string, decision: 'APPROVED' | 'REJECTED', note?: string) {
    try {
      const run = await this.prisma.reviewRun.findFirst({
        where: { costId, userId, decision: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (!run) return;
      await this.prisma.reviewRun.update({
        where: { id: run.id },
        data: { decision, decisionNote: note ?? null, decidedAt: new Date() },
      });
    } catch (error) {
      this.logger.warn(`Keputusan gagal ditautkan ke audit: ${(error as Error).name}`);
    }
  }
}
