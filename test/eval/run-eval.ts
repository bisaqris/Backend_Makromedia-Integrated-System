/**
 * pnpm ts-node test/eval/run-eval.ts --variant=A
 * pnpm ts-node test/eval/run-eval.ts --variant=B --limit=5 --delay=20000
 * Varian: A rules saja, B single call, C agent. Hasil: eval-<varian>.csv
 * Perhatikan kuota provider: tiap kasus B = 1 request, C = sampai 3.
 */
import 'dotenv/config';
import { writeFileSync } from 'fs';
import { makeFact, buildFacts } from '../../src/modules/production-costs/review-facts';
import { narrate } from '../../src/modules/production-costs/review-summarizer.service';
import configuration from '../../src/config/configuration';
import { CASES } from './cases';

const arg = (name: string, fallback: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;

function wilson(success: number, n: number): string {
  if (!n) return '-';
  const z = 1.96;
  const p = success / n;
  const d = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  const pct = (v: number) => (Math.min(1, Math.max(0, v)) * 100).toFixed(1);
  return `${success}/${n} (95% CI ${pct(center - half)}-${pct(center + half)}%)`;
}

async function main() {
  const variant = arg('variant', 'A').toUpperCase();
  const cases = CASES.slice(0, Number(arg('limit', String(CASES.length))));
  const runs = Number(arg('runs', '1'));
  const delay = Number(arg('delay', variant === 'A' ? '0' : '20000'));
  const ai = configuration().ai;
  if (variant !== 'A' && (!ai.apiKey || !ai.model)) throw new Error('AI_API_KEY / AI_MODEL belum diisi.');

  const rows = [['case', 'run', 'rules_match', 'mode', 'fallback', 'verifier_error', 'latency_ms', 'tokens', 'observations', 'human_correct']];
  let ruleMatches = 0;
  let narrated = 0;
  let total = 0;
  for (const c of cases) {
    for (let run = 1; run <= runs; run++) {
      const analysis = buildFacts(c.input, {
        quotationApprovedTotal: null,
        invoiceBilledTotal: null,
        paymentPaidTotal: null,
        progressLatest: null,
      });
      const match = analysis.findings.map((f) => f.code).sort().join() === [...c.expected].sort().join();
      const started = Date.now();
      const result =
        variant === 'A'
          ? null
          : await narrate(
              {
                config: ai,
                timeoutMs: ai.timeoutMs,
                agentTimeoutMs: ai.agentTimeoutMs,
                agentEnabled: variant === 'C',
              },
              {
                category: c.category,
                description: c.input.description ?? '',
                riskLevel: analysis.riskLevel,
                findings: analysis.findings,
                facts: analysis.facts,
              },
              // Data tool sintetis untuk evaluasi.
              async (name) =>
                name === 'get_similar_costs'
                  ? c.input.categoryUnitPrices.slice(0, 5).map((v, i) => makeFact(`similar.${i + 1}.unit_price`, 'Harga satuan pembanding', v, 'IDR'))
                  : [],
            );
      total++;
      if (match) ruleMatches++;
      if (result?.narrative) narrated++;
      rows.push([
        c.id,
        String(run),
        String(match),
        result?.mode ?? 'RULES',
        result?.reason ?? '',
        result?.verifierError ?? '',
        String(Date.now() - started),
        String((result?.usage.promptTokens ?? 0) + (result?.usage.completionTokens ?? 0)),
        result?.narrative ? [...result.narrative.observations.map((o) => o.text), ...result.narrative.checks].join(' | ') : '',
        '',
      ]);
      console.log(`${c.id} run ${run}: rules=${match} ${result?.mode ?? 'RULES'} ${result?.reason ?? ''}`);
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
  writeFileSync(`eval-${variant}.csv`, csv);
  console.log(`\nRules sesuai label: ${wilson(ruleMatches, total)}`);
  if (variant !== 'A') console.log(`Narasi AI lolos verifier: ${wilson(narrated, total)}`);
  console.log(`Isi kolom human_correct di eval-${variant}.csv secara manual.`);
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exit(1);
});
