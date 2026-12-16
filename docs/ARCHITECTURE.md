# Architecture

Shuttle Clash uses plain JavaScript in the browser and shares its match rules between Solo Play and the room server. It does not require a UI framework.

| Layer | Location | Responsibility |
| --- | --- | --- |
| Court | [`web/`](../web) | Canvas drawing, touch and keyboard input, local movement prediction, and the installable shell |
| Rules | [`server/rules.js`](../server/rules.js) | Serve, return timing, scoring, and the match state machine |
| Room API | [`api/`](../api) and [`server/rooms.js`](../server/rooms.js) | Create and join rooms, resolve per-seat sessions, validate player actions |
| Persistence | [`server/store.js`](../server/store.js) and [`supabase/bootstrap.sql`](../supabase/bootstrap.sql) | Store short-lived room state and reject updates based on stale versions |
| Build and tests | [`scripts/`](../scripts) | Assemble static assets, run locally, and exercise rules and multiplayer |

## An online rally

1. The host shares a room code. Each browser receives a separate seat token when it joins.
2. While a player holds a movement control, the browser updates its view immediately and sends direction updates. Movement packets are coalesced to the latest direction. A stop can overtake a delayed direction request, and the server orders updates so that old packets cannot restart motion. Other players ease toward the latest server position instead of snapping to it.
3. The server decides whether a swing connected and assigns points. Browsers poll the same room state to display the shuttle and score.
4. Rejoining through the same browser restores the saved seat while the room is active. A private rejoin link is a credential for that seat, not a general invite.

## Running it elsewhere

The local run uses an in-memory version of the room store. Vercel uses a same-origin server function backed by Supabase. Neither the browser build nor the offline service worker can read the production key. Solo Play and device-local preferences need no database. Build output in `public/` is generated, not checked into Git.

See the [production setup](../README.md#deploy-on-vercel--supabase) and [contributing guide](../CONTRIBUTING.md) for commands and release checks.
