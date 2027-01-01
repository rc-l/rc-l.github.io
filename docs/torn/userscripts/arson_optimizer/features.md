# Torn Arson Optimizer - Features

## Overview
A userscript for the TornPDA app that shows, next to each arson job on the crimes page, the community-optimal execution, the expected payout per nerve and the required total nerve. Stats are aggregated by a small AWS serverless backend (see `backend/` in this repository).

## Core Features

### 1. Per-Job Stats Block
Each arson job tile gets an injected block showing:

- **Fuels** to place before stoking, with counts (e.g. `Fuels: 2x Gasoline, 1x Diesel`)
- **Stoke** action with count (e.g. `Stoke x1`)
- **After stoke** steps in order: fuels/dampening with counts and waiting times between them (e.g. `After stoke: 1x Kerosene -> wait 20s -> 1x Dampen (Water)`). Wait times are only meaningful after stoke and are shown there only.
- Inform, breach and collect steps are never displayed.
- **Summary line**: average `$/nerve`, average total nerve, and sample count.

### 2. Data Source
- On first run the script asks for your Torn API key and stores it in `localStorage` (never sent anywhere except as authentication to the stats API).
- For each job (identified by its unique job name) the script calls `GET {API}/arson/stats?job=<name>` with the `x-torn-api-key` header.
- Responses are cached in `localStorage` for 10 minutes.
- If no community data exists yet for a job, the tile shows `No community data yet`.

### 3. Backend Aggregation
- The backend verifies each API key against `api.torn.com/v2` and stores it (30-day TTL).
- An hourly cron Lambda collects arson results from the Torn API for every key that called the API since the last run, aggregates them per job name, and stores per-job stats (optimal = cheapest successful sequence; averages for payout per nerve and total nerve).

### 4. Mobile Layout
- The job tile is restyled for TornPDA's narrow viewport: the stats block is a full-width strip under the job info, small font, wrapping text, tiles allowed to grow in height.

## Technical Features

- Vanilla JavaScript, no external dependencies, `@grant none`, `document-end`.
- `MutationObserver` with 300ms debounce re-enhances tiles when Torn reloads the crimes list dynamically.
- Graceful fallback to cached or empty data when the API is unreachable.

## Compatibility
- Designed for the TornPDA inbuilt browser
- URL pattern: `https://www.torn.com/page.php?sid=crimes*`
- Requires the backend `ApiEndpoint` to be set in `API_BASE_URL` in the script

## Version History

- **v0.1.0**: Initial version - job list stats from community backend, mobile tile layout
