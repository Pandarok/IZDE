type Config = {
  supabaseUrl?: string;
  supabaseKey?: string;
  geminiKey?: string;
  model: string;
};

type Input =
  | { kind: 'duplicate'; caseId: string; targetId: string }
  | { kind: 'statistics'; demo: boolean }
  | { kind: 'search'; caseId: string };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const assessments = ['strong_match', 'possible_match', 'weak_match'] as const;
const statuses = ['new', 'in_review', 'needs_info', 'published', 'closed', 'rejected'];

function json(status: number, body: unknown) {
  return Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}

function readInput(value: unknown): Input | null {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (body.kind === 'statistics' && typeof body.demo === 'boolean') {
    return { kind: body.kind, demo: body.demo };
  }
  if (typeof body.caseId !== 'string' || !uuid.test(body.caseId)) return null;
  if (body.kind === 'search') return { kind: body.kind, caseId: body.caseId };
  if (body.kind === 'duplicate' && typeof body.targetId === 'string' && uuid.test(body.targetId)) {
    return { kind: body.kind, caseId: body.caseId, targetId: body.targetId };
  }
  return null;
}

const statisticsPrompt = 'Напиши краткую сводку для координатора на русском языке, не более двух предложений. ' +
  'Отметь наиболее заметную динамику заявок или долю подтверждённых обнаружений, если данные позволяют. ' +
  'Используй только числа из данных. Не придумывай причин, прогнозов или процентов. ' +
  'Статус closed означает завершение поиска по любой причине. Медиана рассчитана только по подтверждённым обнаружениям.';

const duplicatePrompt = 'Evaluate how strongly the derived evidence supports a possible match between two missing-person reports. ' +
  'An exact normalized name and birth year can support strong_match, but cannot establish identity. ' +
  'Use possible_match or weak_match when the signals are uncertain or disagree. ' +
  'A different disappearance date or district can indicate a new incident involving the same person. ' +
  'No probability, identity confirmation, or action to reopen or publish a report.';

const searchPrompt = 'Choose a starting search-area emphasis for a coordinator from these options. ' +
  'Use area to start around the last known location within the supplied historical radius. ' +
  'Select landmark_1, landmark_2, or landmark_3 only when that indexed recurring landmark is a useful priority given its recovery count. ' +
  'The radius is an observed 80th percentile, not a boundary or a prediction. ' +
  'Use only the supplied aggregates. Do not invent places, distances, or instructions.';

export function createHandler(config: Config, fetcher: typeof fetch = fetch) {
  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return json(401, { error: 'sign_in_required' });
    if (!config.supabaseUrl || !config.supabaseKey || !config.geminiKey ||
        !/^gemini-[a-z0-9.-]+$/.test(config.model)) {
      return json(503, { error: 'gemini_unavailable' });
    }

    let input: Input | null;
    try {
      input = readInput(await request.json());
    } catch {
      return json(400, { error: 'invalid_request' });
    }
    if (!input) return json(400, { error: 'invalid_request' });

    const headers = { authorization, apikey: config.supabaseKey, 'Content-Type': 'application/json' };
    const rpc = async (name: string, args: Record<string, unknown>) => {
      const response = await fetcher(`${config.supabaseUrl}/rest/v1/rpc/${name}`, {
        method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) throw new Error('Database request failed');
      return await response.json();
    };

    try {
      // Validate with Auth because the legacy gateway check may reject JWTs
      // signed by the project's asymmetric signing key.
      const auth = await fetcher(`${config.supabaseUrl}/auth/v1/user`, {
        headers, signal: AbortSignal.timeout(5_000),
      });
      if (auth.status === 401 || auth.status === 403) return json(401, { error: 'sign_in_required' });
      if (!auth.ok) return json(503, { error: 'gemini_unavailable' });
      await auth.body?.cancel();

      let evidence: Record<string, unknown>;
      let prompt: string;
      let field: string;
      let choices: readonly string[] | undefined;
      let landmarks: string[] = [];
      if (input.kind === 'duplicate') {
        const signals = await rpc('case_gemini_duplicate_signals', { p_case: input.caseId, p_target: input.targetId });
        if (!signals) return json(404, { error: 'analysis_unavailable' });
        evidence = {
          name_similarity: signals.name_similarity,
          birth_year_difference: signals.birth_year_difference,
          approximate_birth_year: signals.approximate_birth_year,
          same_disappearance_day: signals.same_disappearance_day,
          same_last_seen_district: signals.same_last_seen_district,
        };
        prompt = duplicatePrompt;
        field = 'assessment';
        choices = assessments;
      } else if (input.kind === 'statistics') {
        const stats = await rpc('coordinator_case_statistics', { p_demo: input.demo });
        if (!stats) return json(403, { error: 'coordinator_required' });
        if (!stats.total) return json(422, { error: 'analysis_unavailable' });
        evidence = {
          total: stats.total,
          counts_by_status: Object.fromEntries(statuses.map(status => [status, stats.statuses[status] ?? 0])),
          monthly_counts_oldest_first: stats.months.map((row: { total: number }) => row.total),
          counts_by_district_largest_first: stats.districts.map((row: { total: number }) => row.total),
          confirmed_recoveries: stats.recoveries,
          median_days_to_recovery: stats.median_days,
        };
        prompt = statisticsPrompt;
        field = 'summary';
      } else {
        const [area] = await rpc('case_search_evidence', { p_case: input.caseId });
        if (!area) return json(403, { error: 'coordinator_required' });
        if (!area.radius_km || area.sample_size < 5) return json(422, { error: 'analysis_unavailable' });
        landmarks = area.landmarks ?? [];
        const frequencies: number[] = area.landmark_counts ?? [];
        evidence = {
          comparable_confirmed_recoveries: area.sample_size,
          rounded_80th_percentile_km: area.radius_km,
          recurring_landmarks: landmarks.map((_, index) => ({
            option: `landmark_${index + 1}`, recovery_count: frequencies[index],
          })),
        };
        prompt = searchPrompt;
        field = 'focus';
        choices = ['area', ...landmarks.map((_, index) => `landmark_${index + 1}`)];
      }

      if (await rpc('consume_case_gemini_quota', {}) !== true) {
        return json(429, { error: 'analysis_limit' });
      }

      const property = { type: 'string', ...(choices ? { enum: choices } : {}) };
      const response = await fetcher(
        `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: prompt }] },
            contents: [{ parts: [{ text: JSON.stringify(evidence) }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseJsonSchema: {
                type: 'object', properties: { [field]: property }, required: [field], additionalProperties: false,
              },
              maxOutputTokens: 512,
            },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) return json(503, { error: 'gemini_unavailable' });
      const generated = await response.json();
      const candidate = generated.candidates?.[0];
      if (candidate?.finishReason !== 'STOP') return json(503, { error: 'gemini_unavailable' });
      const raw = candidate.content?.parts?.filter((part: { thought?: boolean }) => !part.thought)
        .map((part: { text?: string }) => part.text || '').join('');
      const output = JSON.parse(raw || '{}')?.[field];
      if (typeof output !== 'string' || (choices ? !choices.includes(output) : !output.trim() || output.length > 600)) {
        return json(503, { error: 'gemini_unavailable' });
      }
      if (input.kind === 'search') {
        const choice = choices?.indexOf(output) ?? 0;
        return json(200, { kind: input.kind, model: config.model, landmark: landmarks[choice - 1] ?? null });
      }
      return json(200, { kind: input.kind, model: config.model, [field]: output.trim() });
    } catch {
      return json(503, { error: 'gemini_unavailable' });
    }
  };
}
