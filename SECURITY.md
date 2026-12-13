# Security

Only the Vercel function talks to the Supabase room table. Use a dedicated Supabase project. The server-side key must never reach the browser or a repository; rotate it immediately if exposed.

Report suspected security issues privately through GitHub's private vulnerability reporting if enabled. If it is unavailable, open an issue asking for a private contact route without posting the issue details. Never include tokens, room codes, or private player information in a public issue.
