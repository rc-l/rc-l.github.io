# Arson optimizer backend

AWS serverless backend that aggregates community stats for Torn arson jobs.

## Architecture

- **API Gateway (HTTP API)** + **Lambda (nodejs20.x)** + **DynamoDB** (PAY_PER_REQUEST). All within the AWS free tier at expected usage.
- `GET /arson/stats?job=<job name>` with header `x-torn-api-key: <torn api key>` — verifies the key against `api.torn.com/v2`, stores it in the `arson-api-keys` table (30-day TTL), and returns the aggregated stats for that job.
- A **cron Lambda** (EventBridge Scheduler, hourly) collects arson results from the Torn API for every stored key that has called the API since the last run, aggregates them per job, and writes them to the `arson-stats` table.

## Tables

- `arson-api-keys` (key: `apiKey`) — registered keys, player id/name, `lastSeenAt`, `lastCollectedAt`, `ttl`.
- `arson-stats` (key: `job`) — per-job stats: sample count, optimal sequence, average payout per nerve, average total nerve.
- `arson-state` (key: `name`) — collector bookkeeping (`collector-last-run`).

## Deploy

```bash
cd backend
sam build
sam deploy --guided
```

The userscript needs the output `ApiEndpoint` as its API base URL.

## Tests

```bash
npm test
```
