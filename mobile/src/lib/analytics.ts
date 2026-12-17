// Chronological aggregates for complete Bishkek days; no case-level data.
export type Day = [received: number, closed: number, found: number, totalHours: number];
export type Analytics = {
  today: string;
  receivedToday: number;
  active: number;
  pending: number;
  waiting: number;
  historyDays: number;
  days: Day[];
};
export type Period = '7' | '30' | '365';

export function totals(days: Day[]) {
  let received = 0, closed = 0, found = 0, hours = 0;
  for (const [n, c, f, h] of days) {
    received += n;
    closed += c;
    found += f;
    hours += h;
  }
  return {
    received, closed, found,
    success: closed ? Math.round(100 * found / closed) : null,
    averageHours: closed ? Math.round(10 * hours / closed) / 10 : null,
  };
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid - 1] + sorted[mid]) / 2; // eight baseline weeks
}

// Robust one-sided spike detector. A floor avoids alerts on tiny fluctuations.
export function weeklySpike(data: Analytics) {
  if (data.historyDays < 63) return null;
  const days = data.days.slice(-63);
  const weeks = Array.from({ length: 9 }, (_, i) => totals(days.slice(i * 7, i * 7 + 7)).received);
  const baseline = weeks.slice(0, 8);
  const usual = median(baseline);
  const mad = median(baseline.map(n => Math.abs(n - usual)));
  const threshold = Math.ceil(usual + Math.max(5, 3 * Math.sqrt(usual), 3 * 1.4826 * mad));
  return { count: weeks[8], usual, threshold, spike: weeks[8] >= threshold };
}

function dateBefore(today: string, offset: number) {
  const d = new Date(today + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}

export function summarize(data: Analytics, period: Period) {
  const n = Number(period);
  const days = data.days.slice(-n);
  const current = totals(days);
  const previous = data.historyDays >= 2 * n ? totals(data.days.slice(-2 * n, -n)).received : null;
  const change = previous ? Math.round(100 * (current.received - previous) / previous) : null;
  const size = n === 7 ? 7 : n === 30 ? 6 : 12;
  const buckets = Array.from({ length: size }, (_, i) => {
    const start = Math.floor(i * n / size);
    const end = Math.floor((i + 1) * n / size);
    return {
      start: dateBefore(data.today, n - start), end: dateBefore(data.today, n - end + 1),
      ...totals(days.slice(start, end)),
    };
  });
  return { ...current, previous, change, buckets, start: buckets[0].start, end: buckets[size - 1].end };
}
