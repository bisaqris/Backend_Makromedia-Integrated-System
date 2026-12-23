/**
 * Tool loop terbatas. Tool tidak menerima argumen: proyek dan pengajuan sudah
 * diikat server, sehingga model tidak bisa membaca data proyek lain.
 */
import { chat, LlmConfig, LlmMessage, Usage } from './llm.client';
import type { Fact } from './review-facts';

export const TOOL_DESCRIPTIONS = {
  get_similar_costs: 'Harga satuan beberapa biaya sekategori terbaru yang sudah disetujui. Untuk menyelidiki harga yang tidak wajar.',
  get_duplicate_candidates: 'Pengajuan lain di proyek ini dengan kategori dan nominal sama. Untuk menyelidiki dugaan duplikat.',
  get_cost_breakdown: 'Total biaya disetujui di proyek ini per kategori. Untuk menyelidiki porsi biaya yang tinggi.',
} as const;

export type ToolName = keyof typeof TOOL_DESCRIPTIONS;
export type ToolExecutor = (name: ToolName) => Promise<Fact[]>;

/** Temuan yang membuat penelusuran lanjutan masuk akal. */
export const AGENT_TRIGGERS = ['UNIT_PRICE_ABOVE_MEDIAN', 'POSSIBLE_DUPLICATE', 'OVER_CONTRACT', 'HIGH_COST_SHARE'];

const MAX_ROUNDS = 2;

export interface ToolTrace {
  tool: string;
  status: 'OK' | 'ERROR' | 'REJECTED';
  factCount: number;
  ms: number;
}

export async function investigate(options: {
  config: LlmConfig;
  findings: string[];
  facts: Fact[];
  execute: ToolExecutor;
  deadline: number;
  usage: Usage;
}): Promise<{ facts: Fact[]; trace: ToolTrace[] }> {
  const facts = [...options.facts];
  const trace: ToolTrace[] = [];
  const used = new Set<string>();
  const messages: LlmMessage[] = [
    {
      role: 'system',
      content: 'Anda menyelidiki pengajuan biaya produksi. Panggil tool hanya bila hasilnya membantu memeriksa temuan. Panggil satu tool per giliran. Jika sudah cukup, balas "selesai".',
    },
    { role: 'user', content: JSON.stringify({ findings: options.findings, facts: factsForModel(facts) }) },
  ];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const tools = (Object.keys(TOOL_DESCRIPTIONS) as ToolName[])
      .filter((name) => !used.has(name))
      .map((name) => ({
        type: 'function',
        function: {
          name,
          description: TOOL_DESCRIPTIONS[name],
          parameters: { type: 'object', properties: {}, additionalProperties: false },
        },
      }));
    const message = await chat(
      options.config,
      { messages, tools, tool_choice: 'auto', parallel_tool_calls: false },
      options.deadline,
      options.usage,
    );
    const call = message.tool_calls?.[0];
    if (!call) break;

    const name = call.function.name;
    const started = Date.now();
    let result: Fact[] = [];
    let status: ToolTrace['status'] = 'OK';
    if (!(name in TOOL_DESCRIPTIONS) || used.has(name)) {
      status = 'REJECTED';
    } else {
      try {
        result = await options.execute(name as ToolName);
      } catch {
        status = 'ERROR';
      }
    }
    used.add(name);
    facts.push(...result);
    trace.push({ tool: name, status, factCount: result.length, ms: Date.now() - started });
    messages.push(
      { role: 'assistant', content: message.content ?? null, tool_calls: [call] },
      { role: 'tool', tool_call_id: call.id, content: JSON.stringify({ status, facts: factsForModel(result) }) },
    );
  }
  return { facts, trace };
}

export function factsForModel(facts: Fact[]) {
  return facts.map(({ id, label, display, unit }) => ({ id, label, value: display, unit }));
}
