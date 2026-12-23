import { Injectable, NotFoundException } from '@nestjs/common';
import { StatusBiaya, StatusInvoice, StatusQuotation } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { ToolExecutor, ToolName } from './review-agent';
import { ReviewAuditService } from './review-audit.service';
import { buildFacts, Fact, makeFact } from './review-facts';
import { PROMPT_VERSION, ReviewSummarizerService } from './review-summarizer.service';

/** Analisis pengajuan biaya untuk Approval Cost. Hanya menulis audit trail. */
@Injectable()
export class CostReviewService {
  constructor(
    private prisma: PrismaService,
    private summarizer: ReviewSummarizerService,
    private audit: ReviewAuditService,
  ) {}

  async review(id: string, userId: string) {
    const started = Date.now();
    const cost = await this.prisma.productionCost.findUnique({
      where: { id },
      include: { project: { select: { contractValue: true } } },
    });
    if (!cost) throw new NotFoundException('Data biaya produksi tidak ditemukan.');

    const { projectId } = cost;
    const sameCategory = { equals: cost.category, mode: 'insensitive' as const };
    const [approved, similarCount, history, quotations, invoices, payments, progress] = await Promise.all([
      this.prisma.productionCost.aggregate({
        where: { projectId, status: StatusBiaya.APPROVED, id: { not: id } },
        _sum: { amount: true },
      }),
      this.prisma.productionCost.count({
        where: {
          projectId,
          id: { not: id },
          status: { not: StatusBiaya.REJECTED },
          category: sameCategory,
          amount: cost.amount,
        },
      }),
      this.prisma.productionCost.findMany({
        where: { id: { not: id }, status: StatusBiaya.APPROVED, category: sameCategory },
        select: { unitPrice: true },
        orderBy: { approvedAt: 'desc' },
        take: 200,
      }),
      this.prisma.quotation.aggregate({
        where: { projectId, status: StatusQuotation.APPROVED },
        _sum: { totalValue: true },
      }),
      this.prisma.invoice.aggregate({
        where: { projectId, status: { in: [StatusInvoice.APPROVED, StatusInvoice.PAID, StatusInvoice.OVERDUE] } },
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({ where: { projectId }, _sum: { amount: true } }),
      this.prisma.projectProgress.findFirst({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
        select: { percentage: true },
      }),
    ]);

    const optional = (value: unknown) => (value === null || value === undefined ? null : Number(value));
    const analysis = buildFacts(
      {
        amount: Number(cost.amount),
        unitPrice: Number(cost.unitPrice),
        description: cost.description,
        contractValue: Number(cost.project.contractValue),
        approvedTotal: Number(approved._sum.amount ?? 0),
        similarCount,
        categoryUnitPrices: history.map((h) => Number(h.unitPrice)),
      },
      {
        quotationApprovedTotal: optional(quotations._sum.totalValue),
        invoiceBilledTotal: optional(invoices._sum.amount),
        paymentPaidTotal: optional(payments._sum.amount),
        progressLatest: optional(progress?.percentage),
      },
    );

    // Sengaja tidak mengirim nama proyek, pelaksana, atau pengguna ke provider AI.
    const ai = await this.summarizer.narrate(
      {
        category: cost.category,
        description: cost.description?.slice(0, 500) ?? '',
        riskLevel: analysis.riskLevel,
        findings: analysis.findings,
        facts: analysis.facts,
      },
      this.tools(id, projectId, cost.category, cost.amount),
    );

    const byId = new Map(ai.facts.map((f) => [f.id, f]));
    const shown = {
      observations: (ai.narrative?.observations ?? []).map((o) => ({
        text: o.text,
        facts: [...new Set([...o.factIds, o.compareTo])]
          .map((factId) => byId.get(factId))
          .filter((f): f is Fact => !!f)
          .map(({ label, display }) => ({ label, display })),
      })),
      checks: ai.narrative?.checks ?? [],
    };

    const runId = await this.audit.record({
      costId: id,
      userId,
      mode: ai.mode,
      model: ai.model,
      promptVersion: PROMPT_VERSION,
      riskLevel: analysis.riskLevel,
      fallbackReason: ai.reason,
      verifierError: ai.verifierError,
      facts: ai.facts as object[],
      findings: analysis.findings as object[],
      toolTrace: ai.trace as object[],
      rawOutput: ai.rawOutput,
      shownOutput: shown,
      promptTokens: ai.usage.promptTokens,
      completionTokens: ai.usage.completionTokens,
      latencyMs: Date.now() - started,
    });

    return {
      costId: id,
      runId,
      riskLevel: analysis.riskLevel,
      findings: analysis.findings,
      metrics: analysis.metrics,
      ai: {
        available: ai.narrative !== null,
        reason: ai.reason,
        mode: ai.mode,
        toolsUsed: ai.trace.filter((t) => t.status === 'OK').map((t) => t.tool),
        ...shown,
      },
    };
  }

  /** Tool read-only; projectId dan kategori diikat di sini, bukan oleh model. */
  private tools(id: string, projectId: string, category: string, amount: unknown): ToolExecutor {
    const sameCategory = { equals: category, mode: 'insensitive' as const };
    const date = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : 'tanpa tanggal');
    const run: Record<ToolName, () => Promise<Fact[]>> = {
      get_similar_costs: async () => {
        const rows = await this.prisma.productionCost.findMany({
          where: { id: { not: id }, status: StatusBiaya.APPROVED, category: sameCategory },
          select: { unitPrice: true, approvedAt: true },
          orderBy: { approvedAt: 'desc' },
          take: 5,
        });
        return rows.map((r, i) =>
          makeFact(`similar.${i + 1}.unit_price`, `Harga satuan pembanding (${date(r.approvedAt)})`, Number(r.unitPrice), 'IDR'),
        );
      },
      get_duplicate_candidates: async () => {
        const rows = await this.prisma.productionCost.findMany({
          where: {
            projectId,
            id: { not: id },
            status: { not: StatusBiaya.REJECTED },
            category: sameCategory,
            amount: amount as number,
          },
          select: { amount: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 5,
        });
        return rows.map((r, i) =>
          makeFact(`duplicate.${i + 1}.amount`, `Pengajuan serupa ${r.status} (${date(r.createdAt)})`, Number(r.amount), 'IDR'),
        );
      },
      get_cost_breakdown: async () => {
        const rows = await this.prisma.productionCost.groupBy({
          by: ['category'],
          where: { projectId, id: { not: id }, status: StatusBiaya.APPROVED },
          _sum: { amount: true },
          orderBy: { _sum: { amount: 'desc' } },
          take: 6,
        });
        return rows.map((r, i) =>
          makeFact(`breakdown.${i + 1}.total`, `Biaya disetujui: ${r.category.slice(0, 60)}`, Number(r._sum.amount ?? 0), 'IDR'),
        );
      },
    };
    return (name) => run[name]();
  }
}
