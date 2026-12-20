# Testing and simulator notes

## Simulator API contract

`POST /api/simulations/run` is protected by the same JWT bearer authentication as incident endpoints. Send a JSON object with exactly one field:

```json
{ "scenario": "cpu-overload" }
```

Allowed scenario values are `cpu-overload`, `high-memory-utilization`, `api-gateway-failure`, `database-connection-failure`, and `normal-operation`. Unknown scenarios, extra fields, and malformed input are rejected. The response is a standard CloudOps success envelope containing `data.simulation`:

- `simulationId`, `scenario`, `label`, `startedAt`, and `completedAt`
- `telemetry`: at most 10 ordered readings with timestamps, metric, value, unit, threshold, and breach state
- `events`: at most 6 ordered timestamped events, including alert, incident creation, severity escalation, and recovery where applicable
- `incident`: the single simulated incident created for the authenticated user, or `null` for normal operation
- `summary`: sample/event counts, whether an alert/recovery occurred, resulting severity, and simulated system status

Unauthenticated requests return 401; invalid scenario input returns 400. Unexpected database failures use the existing generic server error response. No simulation input can select a user or set incident ownership.

## Scenarios and fixed illustrative rules

| Scenario | Metric/rule | Classification and recovery |
| --- | --- | --- |
| CPU overload | CPU utilization alerts above 85% | High at the initial breach; Critical at 95% or higher. Recovery requires two consecutive readings below 70%. |
| High memory utilization | Memory utilization alerts above 90% | High at the initial breach; Critical at 96% or higher. Recovery requires two consecutive readings below 80%. |
| API gateway failure | Availability below 99% | Critical; recovery after two consecutive readings at or above 99%. |
| Database connection failure | Zero available simulated connections | Critical; recovery after two consecutive readings with at least one connection available. |
| Normal system operation | CPU readings remain below 85% | No alert and no generated incident. |

These are deterministic application-generated demo values. Timestamps are ordered one second apart in the simulation timeline; the backend returns the bounded run and the frontend controls only its playback. No live cloud account, service, database, or infrastructure API is contacted by the simulator. A recovery event describes simulated metric values only; it is not an infrastructure repair and does not automatically resolve the incident record.

Every generated incident has `source: "simulated"` and is assigned from the authenticated JWT subject. A run creates at most one incident; manual incident creation continues to default to `source: "manual"`. Existing incident responses include this source, but clients cannot set it through manual incident inputs.

## Test isolation

Backend API tests mount routers on ephemeral localhost servers and inject an in-memory incident model. `backend/tests/simulations.test.js` checks all scenarios, threshold/severity behavior, incident deduplication, simulated recovery, validation, authentication, user ownership, bounded output, and that Mongoose remains disconnected. `backend/tests/db.test.js` injects a fake Mongoose client to verify concurrent connection reuse, reuse after connection, retry after disconnect/failure, and missing-URI handling. Existing auth and incident tests also use in-memory models. Tests must not import `backend/src/server.js`, read local environment secrets, or connect to live Atlas.

Frontend tests use Node's built-in test runner and need no added testing dependencies. They verify the existing token-expiry helper and severity-chart data mapping. The simulator UI consumes the API response for telemetry and events; browser interaction and responsive-layout checks are manual verification tasks.

## Commands

Run from the repository root:

```powershell
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend audit
npm --prefix backend audit
```

## Verified results

Latest verified results:

- Backend regression suite: 30 tests passed, 0 failed, including three fake-Mongoose connection-manager tests.
- Frontend suite: 5 tests passed, 0 failed.
- Frontend Vite production build: succeeded, 70 modules transformed.
- Frontend and backend dependency audits: 0 vulnerabilities in each.
- Database isolation: simulator tests confirmed the Mongoose connection remained disconnected; DB connector tests use only a fake Mongoose client.

Manual browser interaction, including pause/resume/reset and desktop/tablet/mobile layout checks, was not run as part of these automated results.
