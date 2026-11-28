// Vercel function: read-only proxy to the Midnight Preprod indexer (Blockfrost).
//
// The hosted demo's shop and checker read public contract state. Blockfrost
// needs a project key on every request; keeping it here, in the
// BLOCKFROST_PROJECT_ID environment variable, means no key ships in the page.
// Only GraphQL queries are forwarded (no mutations), with a small body limit.

const UPSTREAM = 'https://midnight-preprod.blockfrost.io/api/v0';

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).setHeader('Allow', 'POST').send('POST a GraphQL query');
    return;
  }
  const key = process.env.BLOCKFROST_PROJECT_ID;
  if (!key) {
    res.status(503).json({ errors: [{ message: 'The indexer proxy is not configured (BLOCKFROST_PROJECT_ID).' }] });
    return;
  }
  const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  if (body.length > 20000) {
    res.status(413).json({ errors: [{ message: 'Query too large' }] });
    return;
  }
  let query = '';
  try {
    query = String(JSON.parse(body).query ?? '');
  } catch {
    res.status(400).json({ errors: [{ message: 'Body must be a JSON GraphQL request' }] });
    return;
  }
  if (/^\s*(mutation|subscription)\b/i.test(query)) {
    res.status(400).json({ errors: [{ message: 'Only queries are forwarded' }] });
    return;
  }
  try {
    const upstream = await fetch(`${UPSTREAM}?project_id=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
    res
      .status(upstream.status)
      .setHeader('content-type', upstream.headers.get('content-type') ?? 'application/json')
      .setHeader('cache-control', 'no-store')
      .send(await upstream.text());
  } catch (e) {
    res.status(502).json({ errors: [{ message: `Indexer unreachable: ${e instanceof Error ? e.message : String(e)}` }] });
  }
};
