// Função serverless da Vercel: GET /api/search?q=termo
// Tenta, nesta ordem: Serper (se SERPER_API_KEY), Brave (se BRAVE_API_KEY), Tavily,
// DuckDuckGo, Marginalia, Wikipédia. A primeira fonte que devolver resultados vence.
// Resposta: { source: "nome", results: [{ title, url, snippet }] }

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function clean(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- Brave Search API (opcional, mais estável) ----------
async function brave(q) {
  const url = 'https://api.search.brave.com/res/v1/web/search?count=20&q=' + encodeURIComponent(q);
  const r = await fetch(url, {
    headers: { Accept: 'application/json', 'X-Subscription-Token': process.env.BRAVE_API_KEY },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('brave ' + r.status);
  const data = await r.json();
  return ((data.web && data.web.results) || []).map((x) => ({
    title: clean(x.title),
    url: x.url,
    snippet: clean(x.description),
  }));
}

// ---------- DuckDuckGo (versão HTML, sem chave) ----------
function parseDDG(html) {
  const out = [];
  const blocks = html.split('<div class="result').slice(1);
  for (const block of blocks) {
    if (block.includes('result--ad')) continue; // pula anúncios
    const a = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    let href = a[1].replace(/&amp;/g, '&');
    if (href.startsWith('//')) href = 'https:' + href;
    try {
      const u = new URL(href);
      const real = u.searchParams.get('uddg');
      if (real) href = real;
    } catch (e) { continue; }
    if (!/^https?:\/\//.test(href)) continue;
    const s = block.match(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    out.push({ title: clean(a[2]), url: href, snippet: s ? clean(s[1]) : '' });
  }
  return out;
}

async function ddg(q) {
  const r = await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA },
    body: new URLSearchParams({ q, kl: 'br-pt' }).toString(),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('ddg ' + r.status);
  return parseDDG(await r.text());
}

// ---------- Wikipédia (reserva) ----------
async function wiki(q) {
  const url = 'https://pt.wikipedia.org/w/api.php?action=query&list=search&srlimit=20&format=json&srsearch=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { 'user-agent': 'YahooCore/0.1' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('wiki ' + r.status);
  const data = await r.json();
  return ((data.query && data.query.search) || []).map((x) => ({
    title: clean(x.title),
    url: 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(x.title.replace(/ /g, '_')),
    snippet: clean(x.snippet),
  }));
}

// ---------- Serper (Google, chave grátis sem cartão: SERPER_API_KEY) ----------
async function serper(q) {
  const r = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'X-API-KEY': process.env.SERPER_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ q, gl: 'br', hl: 'pt-br', num: 20 }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('serper ' + r.status);
  const data = await r.json();
  return (data.organic || []).map((x) => ({
    title: clean(x.title),
    url: x.link,
    snippet: clean(x.snippet),
  }));
}

// ---------- Tavily (com TAVILY_API_KEY, ou sem chave no modo keyless) ----------
async function tavily(q) {
  const headers = { 'content-type': 'application/json' };
  if (process.env.TAVILY_API_KEY) headers.Authorization = 'Bearer ' + process.env.TAVILY_API_KEY;
  else headers['X-Tavily-Access-Mode'] = 'keyless';
  const r = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query: q, max_results: 20 }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('tavily ' + r.status);
  const data = await r.json();
  return (data.results || []).map((x) => ({
    title: clean(x.title),
    url: x.url,
    snippet: clean(x.content).slice(0, 240),
  }));
}

// ---------- Marginalia (web independente, chave pública compartilhada) ----------
async function marginalia(q) {
  const r = await fetch('https://api2.marginalia-search.com/search?count=20&query=' + encodeURIComponent(q), {
    headers: { 'API-Key': process.env.MARGINALIA_API_KEY || 'public' },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('marginalia ' + r.status);
  const data = await r.json();
  return (data.results || []).map((x) => ({
    title: clean(x.title),
    url: x.url,
    snippet: clean(x.description),
  }));
}

module.exports = async (req, res) => {
  const q = String((req.query && req.query.q) || '').trim().slice(0, 200);
  if (!q) {
    res.status(400).json({ error: 'falta o parametro q', results: [] });
    return;
  }

  const providers = [];
  if (process.env.SERPER_API_KEY) providers.push(['Serper', serper]);
  if (process.env.BRAVE_API_KEY) providers.push(['Brave', brave]);
  providers.push(['Tavily', tavily], ['DuckDuckGo', ddg], ['Marginalia', marginalia], ['Wikipédia', wiki]);

  for (const [name, fn] of providers) {
    try {
      const results = await fn(q);
      if (results.length) {
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
        res.status(200).json({ source: name, results });
        return;
      }
    } catch (e) {
      // tenta o próximo
    }
  }
  res.status(200).json({ source: '', results: [] });
};

module.exports.parseDDG = parseDDG; // usado só nos testes
