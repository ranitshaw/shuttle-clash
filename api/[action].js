import { handleRooms } from '../server/rooms.js';
import { supabaseStore } from '../server/store.js';

export default async function handler(req, res) {
  try {
    const host = req.headers.host;
    if (typeof host !== 'string' || !/^[a-z0-9.:-]+$/i.test(host)) {
      res.status(400).json({error:'Invalid host.'});
      return;
    }
    const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https';
    const body = req.method === 'POST' && req.body !== undefined ?
      (typeof req.body === 'string' ? req.body : JSON.stringify(req.body)) : undefined;
    const request = new Request(new URL(req.url, protocol + '://' + host), {
      method: req.method, headers: req.headers, body,
    });
    const answer = await handleRooms(request, supabaseStore(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY));
    res.statusCode = answer.status;
    for (const [name, value] of answer.headers) res.setHeader(name, value);
    res.end(await answer.text());
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({error:'Multiplayer is not configured or temporarily unavailable. Solo Play still works.'});
  }
}
