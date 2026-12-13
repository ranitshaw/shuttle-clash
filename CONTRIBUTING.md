# Contributing

Use Node.js 24. Run `npm run dev` for the local game and `npm test` before opening a pull request. Keep game rules shared between the browser and server, keep browser storage changes backward compatible, and keep production values out of the repo.

For gameplay changes, try Solo Play, a two-seat room, and a four-seat room. Check phone landscape, default and custom layouts, pause/resume, and a match ending. Note any device or browser you couldn't test.

For database changes, include the schema change and verify role permissions on a disposable Supabase project. Never run tests against a live room or commit real player information.
