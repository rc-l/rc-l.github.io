const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { verifyApiKey } = require('./tornApi');

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const API_KEYS_TABLE = process.env.API_KEYS_TABLE;
const STATS_TABLE = process.env.STATS_TABLE;

const KEY_TTL_DAYS = 30;

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  const apiKey = (event.headers && (event.headers['x-torn-api-key'] || event.headers['X-Torn-Api-Key'])) || '';
  const job = event.queryStringParameters && event.queryStringParameters.job;
  if (!apiKey) return jsonResponse(401, { error: 'Missing x-torn-api-key header' });
  if (!job) return jsonResponse(400, { error: 'Missing job query parameter' });

  let player;
  try {
    player = await verifyApiKey(apiKey);
  } catch (err) {
    return jsonResponse(401, { error: 'Invalid Torn API key' });
  }

  const now = Math.floor(Date.now() / 1000);
  await client.send(
    new PutCommand({
      TableName: API_KEYS_TABLE,
      Item: {
        apiKey,
        playerId: player.playerId,
        playerName: player.playerName,
        lastSeenAt: now,
        lastCollectedAt: 0,
        ttl: now + KEY_TTL_DAYS * 24 * 60 * 60,
      },
    })
  );

  const result = await client.send(new GetCommand({ TableName: STATS_TABLE, Key: { job } }));
  if (!result.Item) {
    return jsonResponse(200, { job, samples: 0, optimal: null, avgPayoutPerNerve: null, avgTotalNerve: null });
  }
  return jsonResponse(200, result.Item);
};
