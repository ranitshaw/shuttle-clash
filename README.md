![Shuttle Clash: Championship Night stadium artwork](docs/arena-banner.svg)

# Shuttle Clash

[![Build and test](https://github.com/ranitshaw/shuttle-clash/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/ranitshaw/shuttle-clash/actions/workflows/test.yml)

**First-person badminton for phones and desktop browsers.** Practice against the CPU or send a room code to up to three friends. Matches are first to seven, and nobody needs an account to play.

[Play the installable web app](https://shuttle-clash.vercel.app) · [Original hosted game](https://shuttle-clash-rooms.lissomeaudio16.chatgpt.site) · [Run locally](#run-locally) · [Architecture](docs/ARCHITECTURE.md) · [Deploy your own copy](#deploy-on-vercel--supabase)

## Play a match

1. Choose **Solo Play** or **Create private room**. For multiplayer, enter a display name, create or join a room, and choose **Jade** or **Ember** in the lobby. Teams hold two players each, and the host can start once both teams have at least one player. You can change your own name or team before the match starts. Open **Customize player** in the room and choose **Save look for this match** to share it with the other players. Copy the invite to bring friends in. Lock the room to prevent new joins. Camera movement updates locally while the game exchanges position updates. After a brief connection drop, the game retries with the same seat when your connection returns. The match can continue for others while you are offline. If you left the room, use **Rejoin last room** to restore your existing seat before the room expires. **Back to menu** keeps your seat. **Leave room** releases it and returns you to the room chooser. The next player becomes host if the host leaves. To switch browsers, copy your private rejoin link under **Keep my seat** (or in in-game **Controls**) and only open it yourself; friends should use the ordinary invitation.
2. Turn your phone sideways. Drag on the left half to move and swipe the right half to look. Double-tap the look side to face the net again. On a computer, use **WASD** or the **arrow keys** to move.
3. Tap the racket button to serve, then follow the gold landing ring. Swing when it turns green. A short early tap is buffered; better contact produces a smash. On a keyboard, **Space** swings.
4. First to **7** wins. Pause freezes a solo match; in multiplayer it pauses only your controls and the remaining players can keep playing.

Use **Controls** to move or resize the joystick, racket, and aim controls and choose their individual visibility. **Customize player** previews your avatar. **Player profile & scoreboard** stores your nickname, wins, losses, and recent results in this browser. The championship arena includes a reactive crowd, a trophy-style results screen, and optional crowd sound.

### Aim and difficulty

Choose **Easy**, **Normal**, **Hard**, or **Expert** before pressing Solo Play. Stronger CPU opponents react faster and aim away from you; your own reach and early-tap assistance also tighten. Private rooms use the same timing for everyone.

In a match, tap the current aim (initially **Center**) and select **Far left**, **Center**, or **Far right**, relative to your side of the net. Far shots land near the sidelines rather than following your opponent. Move toward the landing ring before you swing at an incoming shuttle.

## Run locally

Requires **Node.js 24** and npm. There are no third-party runtime packages, credentials, or hosted databases needed for local development.

```sh
git clone https://github.com/ranitshaw/shuttle-clash.git
cd shuttle-clash
npm run dev
```

Open `http://127.0.0.1:3000`. To test multiplayer, open a second tab and join the first tab's room. Local rooms use memory and disappear when the server stops. Set the `PORT` environment variable if port 3000 is already in use.

```sh
npm test       # Game rules, store adapter and four-seat HTTP smoke tests
npm run build  # Builds static browser assets into public/
```

## Install as a web app

On an HTTPS deployment of this repository, choose **Install app**. If your browser doesn't show an install prompt, open the link directly in Chrome or Safari and use **Install app** or **Add to Home Screen**. Finish one successful online load before trying Solo Play offline. Offline mode does not include room creation, joining, or multiplayer.

## How it works

| Area | Implementation |
| --- | --- |
| Court and controls | Canvas 2D with an eye-level perspective, mobile pointers, and desktop keyboard input |
| Solo practice | Shared game rules and a CPU player run in the browser |
| Private multiplayer | Vercel Functions check the room code and per-seat token; Supabase Postgres persists temporary rooms |
| Shared match state | Browser clients poll the server; version checks prevent competing updates from overwriting each other |
| Player preferences | Avatar, control layout, nickname, and personal scoreboard stay in browser storage |
| App shell | Web manifest, original app icons, and a service worker for offline Solo Play |

```mermaid
flowchart LR
    A[Browser and mobile controls] --> B[Local solo rules and CPU]
    A --> C[Same-origin Vercel room API]
    C --> D[(Supabase Postgres)]
    A --> E[Device-local profile and controls]
```

`web/` contains the browser sources. `server/` contains matchmaking, authoritative game rules, and the database adapter. `api/` exposes the Vercel function, `supabase/` defines the database, and `scripts/` contains the build, development server, and tests.

## Deploy on Vercel + Supabase

1. Create a dedicated Supabase project. Run [`supabase/bootstrap.sql`](supabase/bootstrap.sql) once in the SQL Editor. It enables row-level security and grants room-table access only to the server role.
2. Import this repo into Vercel. Use the **Other** framework preset, **Node.js 24**, `npm run build`, and the `public` output directory. The committed `vercel.json` sets these build options and uses the Mumbai function region to match the production database location.
3. Set the server variables below in Vercel. Keep `SUPABASE_SECRET_KEY` marked **Sensitive** and scoped to Production unless you have a separate preview database. A publishable key will not work for the room API. Never commit a real `.env` file or put the key in client JavaScript.
   
   | Variable | What to enter |
   | --- | --- |
   | `SUPABASE_URL` | The project URL, for example `https://your-project-ref.supabase.co` |
   | `SUPABASE_SECRET_KEY` | A server-only Supabase secret key (starts with `sb_secret_`) |
   
   The committed [`.env.example`](.env.example) lists both names with placeholders. The local development server uses an in-memory store, so it does not need these variables.
4. Deploy. In two browser sessions, create and join a room, start, serve, and verify that both sessions see the same score. Confirm that **Solo Play** can still start when network access is disabled after the first online load.

Set up your own Supabase project and change the Vercel function region if your database is elsewhere. See [Vercel's Node.js runtime documentation](https://vercel.com/docs/functions/runtimes/node-js) and [Supabase's API key guide](https://supabase.com/docs/guides/getting-started/api-keys).

## Privacy and current limits

- The lobby is public. Matches aren't listed; share the room code only with your players. A code is an invitation, not an identity. Display names are visible to other players in the room; use a nickname if you prefer.
- Inactive rooms expire after two hours. A live match renews its room automatically. The server only exposes the current player's own seat token; tokens and room responses are not cached by the app.
- Match history is local to this browser. There is no account sync, shared leaderboard, chat, or voice.
- This is a casual browser game. Online matches depend on the connection, and mobile browsers can restrict fullscreen or installation.
- The original hosted game and the Vercel web app are separate environments. Active rooms and saved browser data do not move between domains.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and [SECURITY.md](SECURITY.md) for responsible reporting. No open-source license has been selected.
