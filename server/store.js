/** Minimal server-only adapter for Supabase's PostgREST Data API. */
export function supabaseStore(url, key, transport = fetch) {
  const origin = new URL(url);
  if (origin.protocol !== 'https:' || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash ||
      !origin.hostname.endsWith('.supabase.co') ||
      !/^sb_secret_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Invalid Supabase server configuration.');
  async function request(method, query, body, prefer = '') {
    const resource = new URL('/rest/v1/shuttle_rooms', origin);
    for (const [name, value] of Object.entries(query)) resource.searchParams.set(name, value);
    const headers = { apikey: key, Accept: 'application/json' };
    if (prefer) headers.Prefer = prefer;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await transport(resource, { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(4500), cache: 'no-store', redirect: 'error' });
    if (!res.ok) throw new Error('Room store rejected the request (' + res.status + ').');
    return res;
  }
  return {
    async prune(now) { await request('DELETE', { expires: 'lte.' + now }); },
    async count(now) {
      const r = await request('HEAD', { select: 'code', expires: 'gt.' + now }, undefined, 'count=exact');
      const total = r.headers.get('content-range')?.split('/')[1];
      if (!total || !/^\d+$/.test(total)) throw new Error('Room count unavailable.');
      return Number(total);
    },
    async insert(code, expires, data) {
      const r = await request('POST', { on_conflict: 'code', select: 'code' }, { code, expires, data },
        'resolution=ignore-duplicates,return=representation');
      return (await r.json()).length === 1;
    },
    async get(code, now) {
      const r = await request('GET', { select: 'version,expires,data', code: 'eq.' + code, expires: 'gt.' + now, limit: '1' });
      return (await r.json())[0] ?? null;
    },
    async save(code, version, data, expires) {
      const r = await request('PATCH', { code: 'eq.' + code, version: 'eq.' + version, select: 'code' },
        { data, version: version + 1, ...(Number.isSafeInteger(expires)?{expires}:{}) }, 'return=representation');
      return (await r.json()).length === 1;
    },
  };
}
