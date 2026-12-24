const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
const tidy = (s) =>
  String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const hostPattern = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
function safeLink(s) {
  try {
    let u = new URL(s);
    return u.protocol === 'https:' && hostPattern.test(u.hostname) && !u.username && !u.password && !u.port
      ? u.href
      : '';
  } catch {
    return '';
  }
}
const inside = (h, d) => h === d || h.endsWith('.' + d);
async function read(url, headers = {}, limit = 1800000) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(9500), redirect: 'error' });
  if (!r.ok || !r.body) throw Error('Unavailable');
  const reader = r.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw Error('Large response');
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}
const get = async (url, headers) => JSON.parse(await read(url, headers));
function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}
function rss(xml) {
  if (!/<rss\b/i.test(xml)) throw Error('Not a feed');
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 15).map(([, item]) => {
    const field = (k) =>
      decode(item.match(new RegExp('<' + k + '[^>]*>([\\s\\S]*?)</' + k + '>', 'i'))?.[1] || '');
    return { title: field('title'), url: field('link'), date: field('pubDate').slice(0, 16) };
  });
}
const row = (label, url) => ({ label: String(label).slice(0, 190), url: safeLink(url) });
const item = (note, rows = [], signal = 'info') => ({ note, rows, signal });
const enc = encodeURIComponent;
async function registry(company) {
  const data = await get(
    'https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=' + enc(company) + '&page[size]=5',
  );
  const matches = data.data.filter((x) => tidy(x.attributes.entity.legalName.name).includes(tidy(company)));
  return item(
    matches.length
      ? 'Possible legal entities. Compare the country and legal name.'
      : 'No matching LEI found. Many private businesses have no LEI.',
    matches.map((x) =>
      row(
        [
          x.attributes.entity.legalName.name,
          x.attributes.entity.legalAddress.country,
          x.attributes.entity.status,
        ].join(' · '),
        'https://search.gleif.org/#/record/' + enc(x.id),
      ),
    ),
  );
}
async function search(q, env) {
  if (env.BRAVE_SEARCH_API_KEY) {
    const r = await get('https://api.search.brave.com/res/v1/web/search?count=10&q=' + enc(q), {
      'X-Subscription-Token': env.BRAVE_SEARCH_API_KEY,
      Accept: 'application/json',
    });
    return r.web?.results || [];
  }
  return rss(await read('https://www.bing.com/search?format=rss&q=' + enc(q)));
}
function risksOnly(rows) {
  return rows.filter((r) => /scam|fraud|fake|complaint|impersonat|phishing|دھوکا|فراڈ/i.test(r.title));
}
function results(rows, company, domain, extra = '') {
  const matches = rows.filter(
    (r) =>
      safeLink(r.url) &&
      (!domain || inside(new URL(r.url).hostname, domain)) &&
      (domain || tidy(r.title).includes(tidy(company))) &&
      (!extra || tidy(r.title).includes(tidy(extra))),
  );
  return item(
    matches.length
      ? 'Possible matches. Check the publisher and date.'
      : 'No matching result returned. Coverage varies.',
    matches.slice(0, 3).map((r) => row([r.title, r.date].filter(Boolean).join(' · '), r.url)),
  );
}
async function board(company, role, slug) {
  const data = await get('https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs');
  const jobs = data.jobs.filter(
    (j) =>
      tidy(j.company_name || company).includes(tidy(company)) &&
      (!role || tidy(j.title).includes(tidy(role))),
  );
  return item(
    jobs.length
      ? 'Possible listing on Greenhouse. Confirm this board belongs to the employer.'
      : 'No matching title on this board.',
    jobs.slice(0, 4).map((j) => row(j.title + ' · ' + (j.location?.name || ''), j.absolute_url)),
  );
}
async function registration(domain, bootstrap) {
  const segments = domain.split('.');
  const count = /\.(?:co|com|org|gov|net|edu|ac)\.[a-z]{2}$/.test(domain) ? 3 : 2;
  const base = segments.slice(-count).join('.');
  const data = await bootstrap;
  const endpoint = data.services
    .find(([tlds]) => tlds.includes(segments.at(-1)))?.[1]
    .find((s) => s.startsWith('https://'));
  if (!endpoint) throw Error('No registry');
  const url = endpoint.replace(/\/?$/, '/') + 'domain/' + base;
  const d = await get(url);
  const date = Date.parse(d.events?.find((e) => e.eventAction === 'registration')?.eventDate);
  if (!Number.isFinite(date) || date > Date.now() || d.ldhName?.toLowerCase() !== base)
    throw Error('No registration date');
  const days = Math.floor((Date.now() - date) / 86400000);
  return item(
    base +
      ' registered ' +
      new Date(date).toISOString().slice(0, 10) +
      ' · ' +
      days +
      ' days ago. Age alone cannot establish trust.',
    [row('Registry record', url)],
    days < 90 ? 'caution' : 'info',
  );
}
async function phishing(hosts) {
  const feed = await read(
    'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt',
    {},
    4500000,
  );
  const blocked = new Set();
  for (const link of feed.split(/\s+/)) {
    try {
      blocked.add(new URL(link).hostname);
    } catch {}
  }
  if (blocked.size < 5) throw Error('Feed missing');
  const bad = hosts.filter((h) => blocked.has(h));
  return item(
    bad.length
      ? 'Listed by OpenPhish · ' + bad.join(', ')
      : 'No exact host match in the public OpenPhish feed. This does not establish safety.',
    [row('About OpenPhish', 'https://openphish.com/')],
    bad.length ? 'danger' : 'info',
  );
}
export async function investigate(input, env = {}) {
  const {
    company = '',
    role = '',
    official = '',
    sender = '',
    offer = '',
    person = '',
    boardId = '',
  } = input;
  if (
    [company, role, person].some(
      (x) => typeof x !== 'string' || x.length > 90 || /[<>"@:/\\\n\r]|\d{7}/.test(x),
    ) ||
    tidy(company).length < 2 ||
    [official, sender, offer].some((h) => typeof h !== 'string' || (h && !hostPattern.test(h))) ||
    typeof boardId !== 'string' ||
    !/^[a-z0-9_-]{0,65}$/.test(boardId)
  )
    throw Error('Invalid fields');
  const hosts = [...new Set([sender, offer, official].filter(Boolean))];
  const n = '"' + company + '"',
    job = role ? '"' + role + '"' : 'jobs',
    slug =
      boardId ||
      tidy(company)
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 65);
  const checks = {
    'Legal registry · GLEIF': () => registry(company),
    'Company on the web': async () => results(await search(n + ' official website', env), company),
    'Careers page': async () =>
      results(
        await search((official ? 'site:' + official : n) + ' careers ' + job, env),
        company,
        official,
        role,
      ),
    'LinkedIn jobs': async () =>
      results(
        await search('site:linkedin.com/jobs/view ' + n + ' ' + job, env),
        company,
        'linkedin.com',
        role,
      ),
    'Reported scams · Google News': async () =>
      results(
        risksOnly(
          rss(
            await read(
              'https://news.google.com/rss/search?q=' +
                enc(n + ' (scam OR fraud OR impersonation OR fake recruitment)') +
                '&hl=en-US&gl=US&ceid=US:en',
            ),
          ),
        ),
        company,
      ),
    'Complaints on the web': async () =>
      results(risksOnly(await search(n + ' recruitment scam complaints', env)), company),
  };
  if (person)
    checks['Public recruiter profiles'] = async () =>
      results(
        await search('site:linkedin.com/in "' + person + '" ' + n, env),
        company,
        'linkedin.com',
        person,
      );
  if (slug) checks['Greenhouse · ' + slug] = () => board(company, role, slug);
  if (hosts.length) checks['Phishing reports'] = () => phishing(hosts);
  const bootstrap = hosts.length ? get('https://data.iana.org/rdap/dns.json') : null;
  for (const h of hosts) checks['Domain age · ' + h] = () => registration(h, bootstrap);
  const rows = await Promise.all(
    Object.entries(checks).map(async ([name, fn]) => {
      try {
        return { name, ...(await fn()) };
      } catch {
        return {
          name,
          ...item('Source unavailable or unsupported. Check independently.', [], 'unavailable'),
        };
      }
    }),
  );
  if (official && sender)
    rows.unshift({
      name: 'Recruiter email domain',
      ...item(
        inside(sender, official)
          ? 'Matches the supplied domain. The sender is still unconfirmed.'
          : 'Different from the supplied employer domain. Confirm the recruiter independently.',
        [],
        inside(sender, official) ? 'info' : 'caution',
      ),
    });
  if (official && offer)
    rows.unshift({
      name: 'Offer website',
      ...item(
        inside(offer, official)
          ? 'Matches the supplied domain. Confirm the offer with HR.'
          : 'External host. Some employers use third-party application platforms.',
        [],
        inside(offer, official) ? 'info' : 'caution',
      ),
    });
  return { rows, checked: new Date().toISOString() };
}
export default {
  async fetch(req, env = {}) {
    const u = new URL(req.url);
    if (u.pathname === '/api/verify') {
      if (
        req.method !== 'POST' ||
        !req.headers.get('content-type')?.startsWith('application/json') ||
        (req.headers.get('origin') && new URL(req.headers.get('origin')).host !== u.host)
      )
        return json({ error: 'Invalid request' }, 403);
      try {
        const raw = await req.text();
        if (raw.length > 2500) throw Error();
        return json(await investigate(JSON.parse(raw), env));
      } catch {
        return json({ error: 'Check your company, role and domains.' }, 400);
      }
    }
    if (env.ASSETS) return env.ASSETS.fetch(req);
    void "EMBED_FALLBACK";
    if (u.pathname === '/' || u.pathname === '/index.html')
      return new Response('SCANNER_HTML_SLOT', { headers: { 'Content-Type': 'text/html;charset=utf-8' } });
    return new Response('Not found', { status: 404 });
  },
};
