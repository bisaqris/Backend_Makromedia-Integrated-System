/**
 * Faktor pengali periode untuk perhitungan total.
 * Periode bisa diisi angka (mis. jumlah hari). Bila kosong/bukan angka/<=0,
 * dianggap 1 (tidak mengubah total).
 */
export function periodFactor(period?: string | null): number {
  if (period == null) return 1;
  const n = Number(String(period).trim());
  return Number.isFinite(n) && n > 0 ? n : 1;
}
