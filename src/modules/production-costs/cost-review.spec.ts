import { NotFoundException } from '@nestjs/common';
import { analyzeCost, ReviewInput } from './cost-review.rules';
import { CostReviewService } from './cost-review.service';
import { narrate, NarrateSettings } from './review-summarizer.service';
import { buildFacts } from './review-facts';
import { verify } from './review-verifier';
import { ReviewAuditService } from './review-audit.service';

const base: ReviewInput = {
  amount: 1_000_000,
  unitPrice: 1_000_000,
  description: 'Sewa kamera',
  contractValue: 10_000_000,
  approvedTotal: 0,
  similarCount: 0,
  categoryUnitPrices: [],
};
const codes = (input: Partial<ReviewInput>) =>
  analyzeCost({ ...base, ...input }).findings.map((f) => f.code);

describe('analyzeCost', () => {
  it('tanpa temuan bila wajar', () => {
    expect(analyzeCost(base)).toMatchObject({ riskLevel: 'LOW', findings: [] });
  });

  it('batas porsi kontrak: 70% aman, di atasnya MEDIUM, di atas 100% HIGH', () => {
    expect(codes({ approvedTotal: 6_000_000 })).toEqual([]);
    expect(codes({ approvedTotal: 6_000_001 })).toEqual(['HIGH_COST_SHARE']);
    expect(codes({ approvedTotal: 9_000_000 })).toEqual(['HIGH_COST_SHARE']);
    expect(analyzeCost({ ...base, approvedTotal: 9_000_001 }).riskLevel).toBe('HIGH');
  });

  it('nilai kontrak 0 tidak menghasilkan pembagian dengan nol', () => {
    const result = analyzeCost({ ...base, contractValue: 0 });
    expect(result.metrics.projectedShare).toBeNull();
    expect(result.findings[0].code).toBe('NO_CONTRACT_VALUE');
  });

  it('median hanya dipakai bila sampel >= 5', () => {
    expect(codes({ unitPrice: 9e6, categoryUnitPrices: [1e6, 1e6, 1e6, 1e6] })).toEqual([]);
    expect(codes({ unitPrice: 9e6, categoryUnitPrices: [1e6, 1e6, 1e6, 1e6, 1e6] })).toEqual([
      'UNIT_PRICE_ABOVE_MEDIAN',
    ]);
  });

  it('menandai duplikat dan deskripsi kosong', () => {
    expect(codes({ similarCount: 1, description: '  ' })).toEqual([
      'POSSIBLE_DUPLICATE',
      'NO_DESCRIPTION',
    ]);
  });
});

const context = {
  quotationApprovedTotal: null,
  invoiceBilledTotal: 800_000,
  paymentPaidTotal: null,
  progressLatest: 40,
};
const analysis = buildFacts(
  {
    amount: 1_200_000,
    unitPrice: 1_200_000,
    description: 'Kamera',
    contractValue: 1_000_000,
    approvedTotal: 0,
    similarCount: 0,
    categoryUnitPrices: [],
  },
  context,
);

const observation = {
  text: 'Total biaya melebihi nilai kontrak proyek.',
  factIds: ['projected_cost.total'],
  direction: 'ABOVE',
  compareTo: 'contract.value',
};
const good = { observations: [observation], checks: ['Cek bukti penawaran vendor.'] };

describe('buildFacts', () => {
  it('menghitung dan memformat angka turunan, melewati yang kosong', () => {
    const byId = Object.fromEntries(analysis.facts.map((f) => [f.id, f.display]));
    expect(byId['budget.remaining']).toBe('-Rp200.000');
    expect(byId['cost.projected_share']).toBe('120%');
    expect(byId['payment.paid_total']).toBeUndefined();
  });
});

describe('verify', () => {
  it('membuang hanya butir yang salah', () => {
    const facts = [{ id: 'a', label: 'A', value: 1, unit: 'IDR' as const, display: 'Rp1' }];
    const ok = { text: 'Perlu dicek.', factIds: ['a'], direction: 'NONE', compareTo: 'NONE' };
    const result = verify({ observations: [ok, { ...ok, text: 'Biaya Rp5.' }], checks: [] }, facts);
    expect(result).toMatchObject({ ok: true, value: { observations: [ok] }, dropped: ['NUMBER_IN_TEXT'] });
  });

  const withObservation = (over: object) => ({ ...good, observations: [{ ...observation, ...over }] });
  const error = (value: unknown) => {
    const result = verify(value, analysis.facts);
    return result.ok === false ? result.error : null;
  };

  it('menerima output yang valid', () => expect(error(good)).toBeNull());

  it.each([
    ['ID tidak dikenal', withObservation({ factIds: ['x'] }), 'UNKNOWN_FACT'],
    ['angka di teks', withObservation({ text: 'Biaya Rp1.200.000.' }), 'NUMBER_IN_TEXT'],
    ['angka berupa kata', withObservation({ text: 'Biaya sekitar satu juta.' }), 'NUMBER_IN_TEXT'],
    ['arah salah', withObservation({ direction: 'BELOW', text: 'Perlu dicek.' }), 'DIRECTION_WRONG'],
    ['kata tanpa arah', withObservation({ direction: 'NONE' }), 'DIRECTION_TEXT'],
    ['satuan beda', withObservation({ compareTo: 'progress.latest' }), 'DIRECTION_OPERAND'],
    ['memutuskan', { ...good, checks: ['Sebaiknya pengajuan ini ditolak.'] }, 'DECISION'],
    ['bukan objek', 'teks', 'SCHEMA'],
  ])('menolak %s', (_name, value, code) => expect(error(value)).toBe(code));
});

describe('narrate', () => {
  const settings: NarrateSettings = {
    config: { baseUrl: 'http://llm.test/v1', apiKey: 'k', model: 'openai/gpt-oss-20b' },
    timeoutMs: 1000,
    agentEnabled: false,
    agentTimeoutMs: 5000,
  };
  const input = {
    category: 'Sewa',
    description: 'Kamera',
    riskLevel: analysis.riskLevel,
    findings: analysis.findings,
    facts: analysis.facts,
  };
  const reply = (message: object) => ({ ok: true, json: async () => ({ choices: [{ message }] }) });
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  const bodyOf = (call: number) => JSON.parse((global.fetch as jest.Mock).mock.calls[call][1].body);

  it('tidak memanggil provider bila belum dikonfigurasi', async () => {
    global.fetch = jest.fn();
    const result = await narrate({ ...settings, config: { ...settings.config, apiKey: '' } }, input);
    expect(result.reason).toBe('NOT_CONFIGURED');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('single call memakai strict schema tanpa tools', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply({ content: JSON.stringify(good) }));
    const result = await narrate(settings, input);
    expect(result.mode).toBe('SINGLE');
    expect(bodyOf(0).response_format.json_schema.strict).toBe(true);
    expect(bodyOf(0).tools).toBeUndefined();
  });

  it('jatuh ke rules bila verifikasi gagal', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply({ content: 'bukan json' }));
    const result = await narrate(settings, input);
    expect(result).toMatchObject({ mode: 'RULES', reason: 'VERIFICATION_FAILED', narrative: null });
  });

  it.each([
    ['HTTP 429', () => Promise.resolve({ ok: false, status: 429 }), 'RATE_LIMITED'],
    ['HTTP 500', () => Promise.resolve({ ok: false, status: 500 }), 'PROVIDER_ERROR'],
    ['jaringan gagal', () => Promise.reject(new Error('offline')), 'PROVIDER_ERROR'],
  ])('tidak melempar saat %s', async (_name, impl, reason) => {
    global.fetch = jest.fn().mockImplementation(impl);
    await expect(narrate(settings, input)).resolves.toMatchObject({ reason, narrative: null });
  });

  it('agent menjalankan tool yang diizinkan lalu final call terpisah', async () => {
    const toolCall = {
      id: 't1',
      type: 'function',
      function: { name: 'get_cost_breakdown', arguments: '{"projectId":"lain"}' },
    };
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(reply({ content: null, tool_calls: [toolCall] }))
      .mockResolvedValueOnce(reply({ content: 'selesai' }))
      .mockResolvedValueOnce(reply({ content: JSON.stringify(good) }));
    const execute = jest.fn().mockResolvedValue([]);
    const result = await narrate({ ...settings, agentEnabled: true }, input, execute);
    expect(execute).toHaveBeenCalledWith('get_cost_breakdown');
    expect(result.mode).toBe('AGENT');
    expect(result.trace).toHaveLength(1);
    expect(bodyOf(0).parallel_tool_calls).toBe(false);
    expect(bodyOf(0).response_format).toBeUndefined();
    expect(bodyOf(2).tools).toBeUndefined();
  });
});

describe('CostReviewService', () => {
  const none = { _sum: {} };
  const prisma = {
    productionCost: {
      findUnique: jest.fn(),
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    quotation: { aggregate: jest.fn().mockResolvedValue(none) },
    invoice: { aggregate: jest.fn().mockResolvedValue(none) },
    payment: { aggregate: jest.fn().mockResolvedValue(none) },
    projectProgress: { findFirst: jest.fn().mockResolvedValue(null) },
  };
  const summarizer = {
    narrate: jest.fn().mockImplementation(async (input) => ({
      mode: 'RULES',
      model: null,
      reason: 'NOT_CONFIGURED',
      narrative: null,
      facts: input.facts,
      trace: [],
      rawOutput: null,
      verifierError: null,
      usage: { promptTokens: 0, completionTokens: 0 },
    })),
  };
  const audit = { record: jest.fn().mockResolvedValue('run-1') };
  const service = new CostReviewService(prisma as any, summarizer as any, audit as any);

  it('404 bila pengajuan tidak ada', async () => {
    prisma.productionCost.findUnique.mockResolvedValue(null);
    await expect(service.review('x', 'u')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('tidak mengubah pengajuan, tidak mengirim pelaksana, dan menulis audit', async () => {
    prisma.productionCost.findUnique.mockResolvedValue({
      id: 'c1',
      projectId: 'p1',
      category: 'Sewa',
      description: 'Kamera',
      executorName: 'Nama Rahasia',
      amount: '500000',
      unitPrice: '500000',
      project: { contractValue: '1000000' },
    });
    const result = await service.review('c1', 'u1');
    expect(result.runId).toBe('run-1');
    expect(result.metrics.projectedShare).toBe(0.5);
    expect(JSON.stringify(summarizer.narrate.mock.calls[0][0])).not.toContain('Nama Rahasia');
    expect(prisma.productionCost.update).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ costId: 'c1', userId: 'u1' }));
  });
});

describe('ReviewAuditService', () => {
  it('tidak melempar bila tabel audit belum ada', async () => {
    const broken = jest.fn().mockRejectedValue(new Error('no table'));
    const audit = new ReviewAuditService({ reviewRun: { create: broken, findFirst: broken } } as any);
    await expect(audit.record({ facts: [] } as any)).resolves.toBeNull();
    await expect(audit.recordDecision('c', 'u', 'APPROVED')).resolves.toBeUndefined();
  });
});
