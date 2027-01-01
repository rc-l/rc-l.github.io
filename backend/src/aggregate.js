const ARSON_LOG_PATTERN = /arson|set fire|ignit|blaze|inferno/i;

const HIDDEN_ACTIONS = new Set(['inform', 'breach', 'collect']);

function parseArsonAttempts(log) {
  const entries = Object.values(log || {});
  const attempts = [];
  for (const entry of entries) {
    const text = entry.text || entry.description || '';
    if (!ARSON_LOG_PATTERN.test(text)) continue;
    const jobMatch = text.match(/(?:to|at) (?:the )?([A-Za-z ]+?)(?:\.|$|,|!|\?| and )/i);
    attempts.push({
      timestamp: entry.timestamp,
      job: jobMatch ? jobMatch[1].trim() : 'Unknown',
      success: !/fail|unsuccessful|caught/i.test(text),
      payout: extractMoney(text),
      text,
    });
  }
  return attempts;
}

function extractMoney(text) {
  const match = text.match(/\$([\d,]+)/);
  return match ? Number(match[1].replace(/,/g, '')) : 0;
}

function normalizeStep(step) {
  const kind = String(step.action || step.type || '').toLowerCase();
  if (HIDDEN_ACTIONS.has(kind)) return null;
  if (kind === 'wait' || typeof step.wait === 'number') {
    return { type: 'wait', seconds: step.wait || step.seconds || 0 };
  }
  if (kind === 'stoke') return { type: 'stoke', count: step.count || 1 };
  if (kind === 'dampen' || kind === 'dampener') return { type: 'dampen', item: step.item || 'Dampener', count: step.count || 1 };
  return { type: 'fuel', item: step.item || 'Fuel', count: step.count || 1 };
}

function normalizeSequence(steps) {
  const out = [];
  for (const step of steps || []) {
    const normalized = normalizeStep(step);
    if (normalized) out.push(normalized);
  }
  return out;
}

function sequenceNerveCost(sequence) {
  return sequence.reduce((total, step) => {
    if (step.type === 'wait') return total;
    if (step.type === 'stoke' || step.type === 'dampen') return total + 5 * step.count;
    return total + 5 * step.count;
  }, 0) + 2;
}

function buildStats(job, attempts) {
  const successful = attempts.filter((a) => a.success && a.sequence);
  if (successful.length === 0) {
    return { job, samples: attempts.length, optimal: null, avgPayoutPerNerve: null, avgTotalNerve: null };
  }
  const withNerve = successful
    .map((a) => {
      const sequence = normalizeSequence(a.sequence);
      return { attempt: a, sequence, nerve: a.totalNerve || sequenceNerveCost(sequence) };
    })
    .filter((x) => x.sequence.length > 0);
  const optimal = withNerve.reduce((best, x) => (x.nerve < best.nerve ? x : best), withNerve[0]);
  const totalNerveAvg = withNerve.reduce((s, x) => s + x.nerve, 0) / withNerve.length;
  const payoutPerNerveAvg =
    withNerve.reduce((s, x) => s + (x.nerve > 0 ? x.attempt.payout / x.nerve : 0), 0) / withNerve.length;
  return {
    job,
    samples: attempts.length,
    optimal: { sequence: optimal.sequence, totalNerve: optimal.nerve },
    avgPayoutPerNerve: Math.round(payoutPerNerveAvg),
    avgTotalNerve: Math.round(totalNerveAvg * 10) / 10,
  };
}

function aggregateByJob(attempts) {
  const byJob = new Map();
  for (const attempt of attempts) {
    if (!byJob.has(attempt.job)) byJob.set(attempt.job, []);
    byJob.get(attempt.job).push(attempt);
  }
  const stats = {};
  for (const [job, jobAttempts] of byJob) {
    stats[job] = buildStats(job, jobAttempts);
  }
  return stats;
}

module.exports = { parseArsonAttempts, normalizeSequence, sequenceNerveCost, buildStats, aggregateByJob };
