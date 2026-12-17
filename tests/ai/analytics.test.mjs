import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyReport, summarize, weeklySpike } from '../../mobile/src/lib/analytics.ts';

function sample() {
  return { today: '2024-03-01', historyDays: 730, days: Array.from({length: 730}, () => [0, 0, 0, 0]) };
}

function weeks(counts) {
  const data = sample();
  counts.forEach((count, i) => { data.days[730 - 63 + 7 * i][0] = count; });
  return data;
}

test('no premature spike or comparisons with incomplete history', () => {
  const data = { ...sample(), historyDays: 62 };
  assert.equal(weeklySpike(data), null);
  assert.equal(summarize(data, '365').previous, null);
  assert.equal(summarize(data, '7').success, null);
  assert.equal(summarize(data, '7').averageHours, null);
});

test('stable low volume and isolated historical outlier', () => {
  assert.equal(weeklySpike(weeks([0,0,0,0,0,0,0,0,3])).spike, false);
  assert.equal(weeklySpike(weeks([6,6,6,6,6,6,6,6,7])).spike, false);
  assert.deepEqual(weeklySpike(weeks([6,6,90,6,6,6,6,6,18])), {
    count: 18, usual: 6, threshold: 14, spike: true,
  });
  assert.equal(weeklySpike(weeks([5,25,5,25,5,25,5,25,30])).spike, false);
});

test('equal non-overlapping periods, leap day, weighted mean and outcomes', () => {
  const data = sample();
  data.days[715] = [100,0,0,0];
  data.days[716] = [10,0,0,0];
  data.days[723] = [8,1,1,10];
  data.days[729] = [4,3,2,6];
  const r = summarize(data, '7');
  assert.equal(r.start, '2024-02-23');
  assert.equal(r.end, '2024-02-29');
  assert.equal(r.change, 20);
  assert.equal(r.success, 75);
  assert.equal(r.averageHours, 4);
  assert.equal(summarize(data, '30').change, null);
});

test('every day appears in exactly one chart bucket', () => {
  const data = sample();
  data.days.forEach(day => { day[0] = 1; });
  for (const period of ['7','30','365']) {
    const r = summarize(data, period);
    assert.equal(r.buckets.reduce((n, b) => n + b.received, 0), Number(period));
    assert.equal(r.previous, Number(period));
    assert.equal(r.change, 0);
  }
});

test('reproducible sensitivity check with artificial weekly counts', () => {
  let seed = 42;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function poisson(mean) {
    let p = 1, n = 0;
    while (p > Math.exp(-mean)) { p *= random(); n++; }
    return n - 1;
  }
  let tp = 0, fp = 0, fn = 0;
  for (let i = 0; i < 1000; i++) {
    const mean = 3 + i % 17;
    const injected = i % 5 === 0;
    const counts = Array.from({ length: 9 }, () => poisson(mean));
    if (injected) counts[8] += Math.ceil(4 * Math.sqrt(mean));
    const alert = weeklySpike(weeks(counts)).spike;
    if (alert && injected) tp++;
    if (alert && !injected) fp++;
    if (!alert && injected) fn++;
  }
  console.log({ tp, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn) });
  assert.deepEqual({ tp, fp, fn }, { tp: 155, fp: 6, fn: 45 });
});

test('Bishkek cutoff, multiple pages, old openings and reopened searches', () => {
  const r = dailyReport(Date.parse('2026-12-16T18:01:00Z'));
  assert.equal(r.before, '2026-12-16T18:00:00.000Z');
  const record = { created_at: '2026-12-15T18:00:00Z', status: 'closed', close_reason: 'found',
    case_events: [{created_at: '2026-12-16T17:00:00Z'}] };
  r.add([record, { ...record, status: 'published' }, { ...record, case_events: [] }]);
  r.add([{ ...record, created_at: r.before }, { ...record, case_events: [{created_at: r.before}] }]);
  assert.deepEqual(r.data.days.at(-1), [4, 1, 1, 23]);
  assert.equal(r.data.historyDays, 1);
  r.add([{ ...record, created_at: '2020-01-01T00:00:00Z', close_reason: 'other' }]);
  assert.equal(r.data.historyDays, 730);
  assert.deepEqual(r.data.days.at(-1).slice(0, 3), [4, 2, 1]);
});
