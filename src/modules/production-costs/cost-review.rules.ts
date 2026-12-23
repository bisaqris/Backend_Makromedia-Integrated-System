/**
 * Pemeriksaan risiko pengajuan biaya produksi. Deterministik: semua angka
 * dihitung di sini, bukan oleh LLM.
 */
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Finding {
  code: string;
  severity: RiskLevel;
  message: string;
}

export interface ReviewInput {
  amount: number;
  unitPrice: number;
  description: string | null;
  contractValue: number;
  /** Total biaya APPROVED proyek ini, tidak termasuk pengajuan yang direview. */
  approvedTotal: number;
  /** Pengajuan lain (belum ditolak) dengan kategori dan nominal yang sama. */
  similarCount: number;
  /** Harga satuan biaya APPROVED sekategori (lintas proyek). */
  categoryUnitPrices: number[];
}

/** Ambang awal (asumsi); sesuaikan dengan kebijakan perusahaan. */
export const THRESHOLDS = {
  costShareWarning: 0.7,
  unitPriceRatio: 1.5,
  minSamples: 5,
};

const RANK: Record<RiskLevel, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };
const percent = (value: number) => `${Math.round(value * 1000) / 10}%`;

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function analyzeCost(input: ReviewInput) {
  const findings: Finding[] = [];
  const add = (code: string, severity: RiskLevel, message: string) =>
    findings.push({ code, severity, message });

  const projectedTotal = input.approvedTotal + input.amount;
  const hasContract = input.contractValue > 0;
  const shareOfContract = hasContract ? input.amount / input.contractValue : null;
  const projectedShare = hasContract ? projectedTotal / input.contractValue : null;

  if (projectedShare === null) {
    add('NO_CONTRACT_VALUE', 'MEDIUM', 'Nilai kontrak proyek belum diisi, porsi biaya tidak bisa dihitung.');
  } else if (projectedShare > 1) {
    add('OVER_CONTRACT', 'HIGH', `Jika disetujui, total biaya menjadi ${percent(projectedShare)} dari nilai kontrak.`);
  } else if (projectedShare > THRESHOLDS.costShareWarning) {
    add('HIGH_COST_SHARE', 'MEDIUM', `Jika disetujui, total biaya mencapai ${percent(projectedShare)} dari nilai kontrak.`);
  }

  if (input.similarCount > 0) {
    add('POSSIBLE_DUPLICATE', 'MEDIUM', `Ada ${input.similarCount} pengajuan lain dengan kategori dan nominal sama di proyek ini.`);
  }

  let medianUnitPrice: number | null = null;
  if (input.categoryUnitPrices.length >= THRESHOLDS.minSamples) {
    medianUnitPrice = median(input.categoryUnitPrices);
    const ratio = medianUnitPrice > 0 ? input.unitPrice / medianUnitPrice : 0;
    if (ratio > THRESHOLDS.unitPriceRatio) {
      add('UNIT_PRICE_ABOVE_MEDIAN', 'MEDIUM', `Harga satuan ${Math.round(ratio * 10) / 10}x median ${input.categoryUnitPrices.length} biaya sekategori yang pernah disetujui.`);
    }
  }

  if (!input.description?.trim()) {
    add('NO_DESCRIPTION', 'LOW', 'Deskripsi keperluan kosong.');
  }

  const riskLevel = findings.reduce<RiskLevel>(
    (level, f) => (RANK[f.severity] > RANK[level] ? f.severity : level),
    'LOW',
  );

  return {
    riskLevel,
    findings,
    metrics: {
      amount: input.amount,
      contractValue: input.contractValue,
      approvedTotal: input.approvedTotal,
      projectedTotal,
      shareOfContract,
      projectedShare,
      medianUnitPrice,
      sampleSize: input.categoryUnitPrices.length,
    },
  };
}
