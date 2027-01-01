# Arson Optimizer - Design Doc

Handoff document for the next agent. Current work lives on branch
`vibe/arson-optimizer-467c02`, PR #5 (draft) in `rc-l/rc-l.github.io`.

## Goal

A TornPDA userscript for Torn.com's arson crime (Crimes 2.0) that shows, next
to each arson job tile on `page.php?sid=crimes`:

- the **optimal execution** for the job (which fuels and how many, the stoke
  action, any fuels/dampening after stoke, and the waiting time between steps
  after stoke — waits before stoke are irrelevant and not shown),
- the **expected payout per nerve**,
- the **required total nerve**,

with job tiles restyled to fit this extra data on a narrow mobile viewport.
Inform, breach and collect steps are never displayed.

Stats are **community-aggregated**: a small AWS serverless backend collects
arson results from players' Torn API logs and serves per-job stats to all
script users.

## Decisions (agreed with the user)

| Decision | Choice | Rationale |
|---|---|---|
| Data storage | Backend aggregation (not local-only) | Community stats beat per-player stats for a first version |
| Optimal sequence source | Community data | Aggregated from all reporting users |
| Client | TornPDA inbuilt browser only | Matches the other userscripts in this repo; mobile tile layout is the constraint |
| Page scope | Job list only (`sid=crimes`) | In-job guidance is a possible later extension |
| Job identity | Unique job name per job | Used as the stats key |
| API surface v1 | GET only; the Torn API key is sent with the GET and stored server-side | Minimal first version; key doubles as auth |
| Collection | Hourly cron Lambda calls the Torn API for every stored key that called the API since the last run | Mirrors how torn.report works (client-side pulls of own API log) |
| Auth | Torn API key sent as `x-torn-api-key` header; backend verifies it against `api.torn.com/v2` and derives the player ID server-side | Player ID is never trusted from the client |
| Privacy | Reports are opt-in via a toggle; payload includes player ID (derived server-side) | Chosen by the user |
| Backend hosting | AWS serverless, free tier: API Gateway HTTP API + Lambda (nodejs20.x) + DynamoDB (PAY_PER_REQUEST) | User asked for AWS dynamic + free tier |
| Backend code location | `backend/` in this repo (GitHub Pages repo stays static) | User decision |
| CI/CD | GitHub Actions + OIDC, no static AWS keys; workflow triggers on `main` and `vibe/arson-optimizer-467c02` when `backend/**` changes | Role trusts any branch of this repo (`repo:rc-l/rc-l.github.io:*`) |
| AWS account | `459422133663`; region from repo secret `AWS_REGION` | Secrets `AWS_ROLE_ARN`, `AWS_REGION` already set |

## Architecture

```
TornPDA browser (userscript)
  |  GET /arson/stats?job=<name>  header: x-torn-api-key
  v
API Gateway (HTTP API) -> Lambda getStats
  |  verify key -> api.torn.com/v2/user (selections=basic)
  |  upsert key in DynamoDB arson-api-keys (lastSeenAt, 30-day TTL)
  v
DynamoDB arson-stats (key: job) -> stats JSON

EventBridge Scheduler (rate(1 hour)) -> Lambda collectArson
  |  scan arson-api-keys where lastSeenAt > lastRun and > lastCollectedAt
  |  for each key: api.torn.com/v2/user?selections=crimes,log
  |  parse arson log entries -> attempts -> aggregate per job
  v
DynamoDB arson-stats (upsert), arson-state (collector-last-run)
```

## API contract

`GET /arson/stats?job=<job name>` with header `x-torn-api-key: <torn key>`

Response (200):

```json
{
  "job": "Warehouse",
  "samples": 12,
  "optimal": {
    "sequence": [
      { "type": "fuel", "item": "Gasoline", "count": 2 },
      { "type": "stoke", "count": 1 },
      { "type": "wait", "seconds": 20 },
      { "type": "dampen", "item": "Water", "count": 1 }
    ],
    "totalNerve": 12
  },
  "avgPayoutPerNerve": 123456,
  "avgTotalNerve": 12.0
}
```

`samples: 0` / `optimal: null` when no data yet. 401 on invalid key, 400 on
missing `job`.

## Repo layout

- `docs/torn/userscripts/arson_optimizer/arson_optimizer.js` — userscript
  (vanilla JS, `@grant none`, `document-end`, MutationObserver, localStorage
  cache 10 min). `API_BASE_URL` is a placeholder until first deploy.
- `docs/torn/userscripts/arson_optimizer/features.md` — user-facing feature doc
  (repo convention).
- `backend/template.yaml` — SAM template (HttpApi, 2 Lambdas, 3 DynamoDB
  tables, hourly Schedule event).
- `backend/src/getStats.js` — GET handler (verify + store key, return stats).
- `backend/src/collectArson.js` — cron handler (collect + aggregate).
- `backend/src/tornApi.js` — Torn API v2 fetch helper (global fetch).
- `backend/src/aggregate.js` — pure parsing/aggregation (unit-tested).
- `backend/test/aggregate.test.js` — `node --test`, run via root `npm test`.
- `backend/DEPLOY.md` — OIDC role setup with ready-to-paste policies.
- `.github/workflows/deploy-backend.yml` — OIDC deploy on push to
  `main` / `vibe/arson-optimizer-467c02` with `backend/**` changes.

## Known limitations / next steps

1. **`API_BASE_URL` placeholder** in the userscript must be set to the deployed
   `ApiEndpoint` (CloudFormation stack output) after the first deploy.
2. **Job-tile DOM selectors are best-effort** (`li[class*="crime"]`,
   `li[class*="job"]`, `[class*="crimeItem"]`, heading text as job name). The
   saved Arson page HTML upload was truncated before the tile markup, so
   selectors need validation against the live page and adjustment.
3. **Log parsing is heuristic** (`parseArsonAttempts` matches arson keywords
   and extracts job name/payout from log text). Validate against real
   `selections=log` output; Torn API per-attempt arson detail (exact action
   sequence with waits) may not be fully available — if not, the sequence
   model may need to come from in-page DOM observation instead.
4. **Opt-in toggle for reporting** is specified but not yet implemented in the
   userscript (v1 only reads stats).
5. **Nerve costs hardcoded** in `sequenceNerveCost` (5 per fuel/stoke/dampen,
   2 for collect) per the forum guide — verify against live behavior.
6. Tests: `npm test` runs `tests/*.test.js backend/test/*.test.js` (17 pass).

## References

- Forum guide: https://www.torn.com/forums.php#/p=threads&f=61&t=16510947
- torn.report nerve view: https://torn.report/nerve?view=arson (client-side
  only, own API key, browser storage — confirmed)
- OWASP faction playbook arson page (action/CS mechanics)
