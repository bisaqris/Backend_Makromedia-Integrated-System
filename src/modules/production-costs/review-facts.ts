/**
 * Fact registry: setiap angka yang boleh tampil punya ID. LLM hanya merujuk ID,
 * label dan nilainya dicetak oleh kode.
 */
import type { ReviewInput } from './cost-review.rules';
import { analyzeCost } from './cost-review.rules';

export type FactUnit = 'IDR' | 'RATIO' | 'COUNT' | 'PERCENT' | 'MULTIPLE';

export interface Fact {
  id: string;
  label: string;
  value: number;
  unit: FactUnit;
  display: string;
}

export interface FinancialContext {
  quotationApprovedTotal: number | null;
  invoiceBilledTotal: number | null;
  paymentPaidTotal: number | null;
  progressLatest: number | null;
}

export function formatValue(value: number, unit: FactUnit): string {
  const n = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  switch (unit) {
    case 'IDR':
      return `${value < 0 ? '-' : ''}Rp${n(Math.abs(value))}`;
    case 'RATIO':
      return `${n(Math.round(value * 1000) / 10)}%`;
    case 'PERCENT':
      return `${n(value)}%`;
    case 'MULTIPLE':
      return `${n(Math.round(value * 100) / 100)}x`;
    default:
      return n(value);
  }
}

export function makeFact(id: string, label: string, value: number, unit: FactUnit): Fact {
  return { id, label, value, unit, display: formatValue(value, unit) };
}

export function buildFacts(input: ReviewInput, context: FinancialContext) {
  const result = analyzeCost(input);
  const m = result.metrics;
  const ratio = m.medianUnitPrice ? input.unitPrice / m.medianUnitPrice : null;
  const hasContract = m.contractValue > 0;
  const rows: [string, string, number | null, FactUnit][] = [
    ['cost.amount', 'Nominal pengajuan', m.amount, 'IDR'],
    ['cost.unit_price', 'Harga satuan pengajuan', input.unitPrice, 'IDR'],
    ['contract.value', 'Nilai kontrak', hasContract ? m.contractValue : null, 'IDR'],
    ['approved_cost.total', 'Biaya yang sudah disetujui', m.approvedTotal, 'IDR'],
    ['projected_cost.total', 'Total biaya bila disetujui', m.projectedTotal, 'IDR'],
    ['budget.remaining', 'Sisa nilai kontrak bila disetujui', hasContract ? m.contractValue - m.projectedTotal : null, 'IDR'],
    ['cost.projected_share', 'Porsi total biaya terhadap kontrak', m.projectedShare, 'RATIO'],
    ['history.median_unit_price', 'Median harga satuan sekategori', m.medianUnitPrice, 'IDR'],
    ['history.sample_size', 'Jumlah data pembanding', m.sampleSize, 'COUNT'],
    ['cost.unit_price_ratio', 'Harga satuan dibanding median', ratio, 'MULTIPLE'],
    ['duplicate.count', 'Pengajuan serupa di proyek ini', input.similarCount, 'COUNT'],
    ['quotation.approved_total', 'Total quotation disetujui', context.quotationApprovedTotal, 'IDR'],
    ['invoice.billed_total', 'Total invoice disetujui', context.invoiceBilledTotal, 'IDR'],
    ['payment.paid_total', 'Total pembayaran klien', context.paymentPaidTotal, 'IDR'],
    ['progress.latest', 'Progres proyek terakhir', context.progressLatest, 'PERCENT'],
  ];
  const facts = rows
    .filter((r): r is [string, string, number, FactUnit] => r[2] !== null && Number.isFinite(r[2]))
    .map(([id, label, value, unit]) => makeFact(id, label, value, unit));
  return { ...result, facts };
}
