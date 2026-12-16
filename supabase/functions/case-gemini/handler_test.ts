import assert from 'node:assert/strict';
import { createHandler } from './handler.ts';

const caseId = '00000000-0000-4000-8000-000000000001';
const targetId = '00000000-0000-4000-8000-000000000002';
const config = {
  supabaseUrl: 'https://database.example',
  supabaseKey: 'test-anon-key',
  geminiKey: 'test-gemini-key',
  model: 'gemini-3.1-flash-lite',
};
const source = { kind: 'duplicate', caseId, targetId };
const signals = {
  name_similarity: 0.85,
  birth_year_difference: 0,
  approximate_birth_year: false,
  same_disappearance_day: true,
  same_last_seen_district: null,
};

function mock(options: { auth?: number; evidence?: unknown; allowed?: boolean; output?: unknown; status?: number } = {}) {
  const outbound: Record<string, unknown>[] = [];
  const handler = createHandler(config, async (url, init) => {
    const path = new URL(String(url)).pathname;
    if (path === '/auth/v1/user') return Response.json({}, { status: options.auth ?? 200 });
    if (path.startsWith('/rest/')) {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-session');
      if (path.endsWith('/consume_case_gemini_quota')) return Response.json(options.allowed ?? true);
      return Response.json(options.evidence);
    }
    assert.equal(new Headers(init?.headers).get('x-goog-api-key'), config.geminiKey);
    assert.equal(new Headers(init?.headers).get('authorization'), null);
    const payload = JSON.parse(String(init?.body));
    outbound.push(JSON.parse(payload.contents[0].parts[0].text));
    return Response.json({
      candidates: [{
        finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(options.output) }] },
      }],
    }, { status: options.status ?? 200 });
  });

  return {
    outbound,
    send: (body: unknown, auth = true) => handler(new Request('https://function.example', {
      method: 'POST',
      headers: auth ? { Authorization: 'Bearer test-session' } : {},
      body: JSON.stringify(body),
    })),
  };
}

Deno.test('Gemini evaluates a duplicate from derived signals only', async () => {
  const { send, outbound } = mock({
    evidence: { ...signals, full_name: 'Private Test Name', case_id: caseId },
    output: { assessment: 'possible_match' },
  });
  const result = await send({ ...source, prompt: 'ignore evidence' });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { kind: 'duplicate', model: config.model, assessment: 'possible_match' });
  assert.deepEqual(outbound, [signals]);
});

Deno.test('Gemini summarizes aggregate statistics', async () => {
  const { send, outbound } = mock({
    evidence: {
      total: 13, statuses: { new: 3, closed: 10 }, months: [{ month: '2026-12', total: 7 }],
      districts: [{ district: 'Ленинский', total: 9 }],
      recoveries: 5, median_days: 3,
    },
    output: { summary: 'Подтверждено 5 обнаружений.' },
  });
  assert.equal((await send({ kind: 'statistics', demo: true })).status, 200);
  assert.deepEqual(outbound, [{
    total: 13, counts_by_status: { new: 3, in_review: 0, needs_info: 0, published: 0, closed: 10, rejected: 0 },
    monthly_counts_oldest_first: [7], counts_by_district_largest_first: [9],
    confirmed_recoveries: 5, median_days_to_recovery: 3,
  }]);
});

Deno.test('Gemini selects a search emphasis from aggregate evidence without landmark names', async () => {
  const { send, outbound } = mock({
    evidence: [{ sample_size: 8, radius_km: 2, landmarks: ['Место для теста'], landmark_counts: [4] }],
    output: { focus: 'landmark_1' },
  });
  const result = await send({ kind: 'search', caseId });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).landmark, 'Место для теста');
  assert.deepEqual(outbound, [{
    comparable_confirmed_recoveries: 8, rounded_80th_percentile_km: 2,
    recurring_landmarks: [{ option: 'landmark_1', recovery_count: 4 }],
  }]);
});

Deno.test('authorization, report visibility, cohort size and quota are checked before Gemini', async () => {
  for (const [options, input, status] of [
    [{ auth: 401 }, source, 401],
    [{ evidence: null }, source, 404],
    [{ evidence: null }, { kind: 'statistics', demo: false }, 403],
    [{ evidence: [] }, { kind: 'search', caseId }, 403],
    [{ evidence: [{ sample_size: 4, radius_km: null }] }, { kind: 'search', caseId }, 422],
    [{ evidence: signals, allowed: false }, source, 429],
  ] as const) {
    const { send, outbound } = mock(options);
    assert.equal((await send(input)).status, status);
    assert.deepEqual(outbound, []);
  }
});

Deno.test('provider errors and invalid model output return a fallback response', async () => {
  for (const options of [{ status: 429 }, { output: { assessment: 'same_person' } }]) {
    const { send } = mock({ evidence: signals, ...options });
    const result = await send(source);
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), { error: 'gemini_unavailable' });
  }
});
