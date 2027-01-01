const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand, PutCommand, GetCommand } = require('@aws-sdk/lib-dynamodb');
const { fetchCrimeData } = require('./tornApi');
const { parseArsonAttempts, aggregateByJob } = require('./aggregate');

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const API_KEYS_TABLE = process.env.API_KEYS_TABLE;
const STATS_TABLE = process.env.STATS_TABLE;
const STATE_TABLE = process.env.STATE_TABLE;
const STATE_KEY = 'collector-last-run';

async function getLastRunAt() {
  const result = await client.send(new GetCommand({ TableName: STATE_TABLE, Key: { name: STATE_KEY } }));
  return (result.Item && result.Item.value) || 0;
}

async function setLastRunAt(value) {
  await client.send(new PutCommand({ TableName: STATE_TABLE, Item: { name: STATE_KEY, value } }));
}

exports.handler = async () => {
  const now = Math.floor(Date.now() / 1000);
  const lastRunAt = await getLastRunAt();

  const keysScan = await client.send(new ScanCommand({ TableName: API_KEYS_TABLE }));
  const pending = (keysScan.Items || []).filter((item) => (item.lastSeenAt || 0) > lastRunAt && (item.lastSeenAt || 0) > (item.lastCollectedAt || 0));

  const allAttempts = [];
  const errors = [];
  for (const item of pending) {
    try {
      const data = await fetchCrimeData(item.apiKey);
      const attempts = parseArsonAttempts(data.log);
      for (const attempt of attempts) {
        allAttempts.push({ ...attempt, playerId: item.playerId });
      }
      await client.send(
        new PutCommand({
          TableName: API_KEYS_TABLE,
          Key: { apiKey: item.apiKey },
          UpdateExpression: 'SET lastCollectedAt = :now',
          ExpressionAttributeValues: { ':now': now },
        })
      );
    } catch (err) {
      errors.push({ playerId: item.playerId, error: String(err.message || err) });
    }
  }

  const stats = aggregateByJob(allAttempts);
  for (const [job, stat] of Object.entries(stats)) {
    await client.send(new PutCommand({ TableName: STATS_TABLE, Item: stat }));
  }

  await setLastRunAt(now);
  return { processedKeys: pending.length, attempts: allAttempts.length, jobs: Object.keys(stats).length, errors };
};
