const test = require('node:test');
const assert = require('node:assert');
const { parseArsonAttempts, normalizeSequence, sequenceNerveCost, buildStats, aggregateByJob } = require('../src/aggregate');

test('parseArsonAttempts keeps only arson log entries and extracts job and payout', () => {
  const log = {
    1: { timestamp: 100, text: 'You set fire to the Warehouse and earned $1,250,000.' },
    2: { timestamp: 101, text: 'You mugged someone in the street.' },
    3: { timestamp: 102, text: 'Your arson attempt on the Mansion failed.' },
  };
  const attempts = parseArsonAttempts(log);
  assert.strictEqual(attempts.length, 2);
  assert.strictEqual(attempts[0].job, 'Warehouse');
  assert.strictEqual(attempts[0].payout, 1250000);
  assert.strictEqual(attempts[0].success, true);
  assert.strictEqual(attempts[1].success, false);
});

test('normalizeSequence hides inform, breach and collect and keeps waits', () => {
  const sequence = normalizeSequence([
    { action: 'inform' },
    { action: 'breach' },
    { action: 'place', item: 'Gasoline', count: 2 },
    { action: 'stoke', count: 1 },
    { wait: 20 },
    { action: 'dampen', item: 'Water', count: 1 },
    { action: 'collect' },
  ]);
  assert.deepStrictEqual(sequence, [
    { type: 'fuel', item: 'Gasoline', count: 2 },
    { type: 'stoke', count: 1 },
    { type: 'wait', seconds: 20 },
    { type: 'dampen', item: 'Water', count: 1 },
  ]);
});

test('sequenceNerveCost charges 5 per fuel/stoke/dampen and 2 for collect', () => {
  const nerve = sequenceNerveCost([
    { type: 'fuel', item: 'Gasoline', count: 2 },
    { type: 'stoke', count: 1 },
    { type: 'wait', seconds: 20 },
  ]);
  assert.strictEqual(nerve, 17);
});

test('buildStats picks the cheapest successful sequence and averages nerve and payout per nerve', () => {
  const attempts = [
    {
      job: 'Warehouse',
      success: true,
      payout: 1000000,
      sequence: [
        { action: 'place', item: 'Gasoline', count: 3 },
        { action: 'collect' },
      ],
    },
    {
      job: 'Warehouse',
      success: true,
      payout: 900000,
      sequence: [
        { action: 'place', item: 'Gasoline', count: 1 },
        { action: 'stoke', count: 1 },
        { action: 'collect' },
      ],
    },
    { job: 'Warehouse', success: false, payout: 0, sequence: [{ action: 'place', item: 'Gasoline', count: 5 }] },
  ];
  const stats = buildStats('Warehouse', attempts);
  assert.strictEqual(stats.samples, 3);
  assert.strictEqual(stats.optimal.totalNerve, 12);
  assert.deepStrictEqual(stats.optimal.sequence, [
    { type: 'fuel', item: 'Gasoline', count: 1 },
    { type: 'stoke', count: 1 },
  ]);
  assert.strictEqual(stats.avgTotalNerve, 14.5);
  assert.strictEqual(stats.avgPayoutPerNerve, Math.round((1000000 / 17 + 900000 / 12) / 2));
});

test('buildStats returns nulls when there are no successful attempts', () => {
  const stats = buildStats('Garage', [{ job: 'Garage', success: false, payout: 0, sequence: [] }]);
  assert.strictEqual(stats.samples, 1);
  assert.strictEqual(stats.optimal, null);
  assert.strictEqual(stats.avgPayoutPerNerve, null);
});

test('aggregateByJob groups attempts per job name', () => {
  const attempts = [
    { job: 'Warehouse', success: true, payout: 100, sequence: [{ action: 'place', item: 'Gasoline', count: 1 }] },
    { job: 'Mansion', success: true, payout: 200, sequence: [{ action: 'place', item: 'Diesel', count: 1 }] },
  ];
  const stats = aggregateByJob(attempts);
  assert.deepStrictEqual(Object.keys(stats).sort(), ['Mansion', 'Warehouse']);
  assert.strictEqual(stats.Warehouse.samples, 1);
});
