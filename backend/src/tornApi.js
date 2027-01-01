const TORN_API_BASE = 'https://api.torn.com/v2';

async function callTornApi(path, apiKey, selections) {
  const url = `${TORN_API_BASE}/${path}/?selections=${selections}&key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);
  const body = await response.json();
  if (body.error) {
    const err = new Error(`Torn API error ${body.error.code}: ${body.error.error}`);
    err.code = body.error.code;
    throw err;
  }
  return body;
}

async function verifyApiKey(apiKey) {
  const body = await callTornApi('user', apiKey, 'basic');
  return { playerId: body.id, playerName: body.name };
}

async function fetchCrimeData(apiKey) {
  return callTornApi('user', apiKey, 'crimes,log');
}

module.exports = { callTornApi, verifyApiKey, fetchCrimeData };
