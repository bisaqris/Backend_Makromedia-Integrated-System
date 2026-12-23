/**
 * Verifikasi output LLM. Yang dijamin: ID fakta valid, tidak ada angka di teks
 * bebas, arah perbandingan cocok. Yang TIDAK dijamin: kebenaran penalaran,
 * kelengkapan, dan kebenaran data sumber.
 */
import type { Fact } from './review-facts';

export type Direction = 'ABOVE' | 'BELOW' | 'EQUAL' | 'NONE';

export interface Observation {
  text: string;
  factIds: string[];
  direction: Direction;
  compareTo: string;
}

export interface Narrative {
  observations: Observation[];
  checks: string[];
}

export const MAX_ITEMS = 5;
const MAX_TEXT = 300;
const NUMBER = /\d|\b(ribu|juta|miliar|triliun|persen|setengah|separuh|kali lipat)\b|%|\brp\b/i;
const DECISION = /\b(setujui|tolak|approve|reject)\b|\b(sebaiknya|disarankan|layak)\b[^.]*\b(disetujui|ditolak)\b/i;
const ABOVE = /\b(melebihi|melampaui|di atas|lebih (besar|tinggi|mahal))\b/i;
const BELOW = /\b(di bawah|kurang dari|lebih (kecil|rendah|murah))\b/i;

export function verify(narrative: unknown, facts: Fact[]): { ok: true; value: Narrative; dropped: string[] } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const n = narrative as Narrative;
  if (!n || !Array.isArray(n.observations) || !Array.isArray(n.checks)) return fail('SCHEMA');
  if (!n.observations.length) return fail('EMPTY');
  const byId = new Map(facts.map((f) => [f.id, f]));

  const badText = (text: unknown) => {
    if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) return 'TEXT';
    if (NUMBER.test(text)) return 'NUMBER_IN_TEXT';
    if (DECISION.test(text)) return 'DECISION';
    return null;
  };

  // Tiap butir diverifikasi sendiri: yang gagal dibuang, yang lolos ditampilkan.
  const observationError = (o: Observation) => {
    const textError = badText(o?.text);
    if (textError) return textError;
    if (!Array.isArray(o.factIds) || !o.factIds.length || !o.factIds.every((id) => byId.has(id))) {
      return 'UNKNOWN_FACT';
    }
    if ((ABOVE.test(o.text) && o.direction !== 'ABOVE') || (BELOW.test(o.text) && o.direction !== 'BELOW')) {
      return 'DIRECTION_TEXT';
    }
    if (o.direction !== 'NONE') {
      const left = byId.get(o.factIds[0])!;
      const right = byId.get(o.compareTo);
      if (!right || right.unit !== left.unit) return 'DIRECTION_OPERAND';
      const actual = left.value > right.value ? 'ABOVE' : left.value < right.value ? 'BELOW' : 'EQUAL';
      if (actual !== o.direction) return 'DIRECTION_WRONG';
    }
    return null;
  };

  const dropped: string[] = [];
  const keep = <T>(items: T[], check: (item: T) => string | null) =>
    items.slice(0, MAX_ITEMS).filter((item) => {
      const error = check(item);
      if (error) dropped.push(error);
      return !error;
    });
  const observations = keep(n.observations, observationError);
  const checks = keep<string>(n.checks, badText);
  // Saran keputusan melanggar batas peran AI: seluruh output ditolak.
  if (dropped.includes('DECISION')) return fail('DECISION');
  if (!observations.length) return fail(dropped[0]);
  return { ok: true, value: { observations, checks }, dropped };
}
