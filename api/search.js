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

async function openverseImages(q) {
  const url = 'https://api.openverse.org/v1/images/?q=' + encodeURIComponent(q) + '&page_size=30';
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('openverse ' + r.status);
  const data = await r.json();
  return (data.results || []).map((x) => ({
    title: clean(x.title) || 'Imagem',
    url: x.foreign_landing_url || x.url,
    image: x.url,
    thumb: x.thumbnail || x.url,
    width: x.width || 0,
    height: x.height || 0
  })).filter((x) => /^https?:\/\//.test(x.image || '') && /^https?:\/\//.test(x.url || ''));
}

async function wikiImages(q) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=' + encodeURIComponent(q) + '&gsrnamespace=6&gsrlimit=30&prop=imageinfo&iiprop=url%7Csize&iiurlwidth=400&format=json';
  const r = await fetch(url, { headers: { 'user-agent': 'YahooCore/0.3' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('wiki ' + r.status);
  const data = await r.json();
  const pages = Object.values((data.query && data.query.pages) || {});
  return pages.map((x) => {
    const info = (x.imageinfo || [])[0] || {};
    return {
      title: clean(String(x.title || '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '')) || 'Imagem',
      url: info.descriptionurl || '',
      image: info.url || '',
      thumb: info.thumburl || info.url || '',
      width: info.width || 0,
      height: info.height || 0
    };
  }).filter((x) => /^https?:\/\//.test(x.image || '') && /^https?:\/\//.test(x.url || ''));
}

// ---------- Sites famosos (aparecem no topo quando o nome está na busca) ----------
// Para adicionar um site: copie uma linha e mude. "keys" são os nomes que ativam o site.
const FEATURED = [
  { keys: ['youtube', 'yt'], title: 'YouTube', url: 'https://www.youtube.com/', snippet: 'Site oficial. Vídeos, músicas e canais.' },
  { keys: ['roblox'], title: 'Roblox', url: 'https://www.roblox.com/', snippet: 'Site oficial. Jogos e mundos criados pela comunidade.' },
  { keys: ['netflix'], title: 'Netflix', url: 'https://www.netflix.com/', snippet: 'Site oficial. Séries, filmes e documentários.' },
  { keys: ['spotify'], title: 'Spotify', url: 'https://open.spotify.com/', snippet: 'Site oficial. Músicas, playlists e podcasts.' },
  { keys: ['github'], title: 'GitHub', url: 'https://github.com/', snippet: 'Site oficial. Hospedagem de código e projetos.' },
  { keys: ['claude', 'anthropic'], title: 'Claude', url: 'https://claude.ai/', snippet: 'Site oficial. Assistente de IA da Anthropic.' },
  { keys: ['chatgpt', 'chat gpt', 'openai'], title: 'ChatGPT', url: 'https://chatgpt.com/', snippet: 'Site oficial. Assistente de IA da OpenAI.' },
  { keys: ['gemini'], title: 'Gemini', url: 'https://gemini.google.com/', snippet: 'Site oficial. Assistente de IA do Google.' },
  { keys: ['copilot'], title: 'Microsoft Copilot', url: 'https://copilot.microsoft.com/', snippet: 'Site oficial. Assistente de IA da Microsoft.' },
  { keys: ['grok'], title: 'Grok', url: 'https://grok.com/', snippet: 'Site oficial. Assistente de IA da xAI.' },
  { keys: ['perplexity'], title: 'Perplexity', url: 'https://www.perplexity.ai/', snippet: 'Site oficial. Busca com respostas de IA.' },
  { keys: ['deepseek'], title: 'DeepSeek', url: 'https://chat.deepseek.com/', snippet: 'Site oficial. Assistente de IA da DeepSeek.' },
  { keys: ['meta ai'], title: 'Meta AI', url: 'https://www.meta.ai/', snippet: 'Site oficial. Assistente de IA da Meta.' },
  { keys: ['mistral', 'le chat'], title: 'Le Chat (Mistral)', url: 'https://chat.mistral.ai/', snippet: 'Site oficial. Assistente de IA da Mistral.' },
  {
    keys: ['onood news', 'onood', 'onoodnews'],
    title: 'Onood News',
    url: 'https://www.onoodnews.com.br/',
    snippet: 'Futuro em Foco. Apenas Positivo.',
    // painel de informações (caixa ao lado dos resultados, como no Google)
    panel: { title: 'Onood News', text: 'Futuro em Foco. Apenas Positivo.', label: 'www.onoodnews.com.br' },
  },
];

function norm(s) {
  return ' ' + String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() + ' ';
}

// Devolve os sites famosos cujo nome aparece como palavra inteira na busca.
function featuredFor(q) {
  const nq = norm(q);
  return FEATURED.filter((site) => site.keys.some((k) => nq.includes(norm(k)))).slice(0, 3);
}

function sameSite(a, b) {
  try {
    const x = new URL(a);
    const y = new URL(b);
    const h = (u) => u.hostname.replace(/^www\./, '');
    return h(x) === h(y) && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, '');
  } catch (e) { return false; }
}

module.exports = async (req, res) => {
  const q = String((req.query && req.query.q) || '').trim().slice(0, 200);
  if (!q) {
    res.status(400).json({ error: 'falta o parametro q', results: [] });
    return;
  }

  if (String((req.query && req.query.type) || '') === 'images') {
    const imageProviders = [['Openverse', openverseImages], ['Wikimedia Commons', wikiImages]];
    for (const [name, fn] of imageProviders) {
      try {
        const found = await fn(q);
        if (found.length) {
          res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
          res.status(200).json({ source: name, type: 'images', results: found });
          return;
        }
      } catch (e) {}
    }
    res.status(200).json({ source: '', type: 'images', results: [] });
    return;
  }

  const matched = featuredFor(q);
  const top = matched.map(({ title, url, snippet }) => ({ title, url, snippet }));
  const withPanel = matched.find((s) => s.panel);
  const panel = withPanel ? Object.assign({ url: withPanel.url }, withPanel.panel) : null;

  const providers = [];
  if (process.env.SERPER_API_KEY) providers.push(['Serper', serper]);
  if (process.env.BRAVE_API_KEY) providers.push(['Brave', brave]);
  providers.push(['Tavily', tavily], ['DuckDuckGo', ddg], ['Marginalia', marginalia], ['Wikipédia', wiki]);

  for (const [name, fn] of providers) {
    try {
      const found = await fn(q);
      if (found.length) {
        // tira da lista o que já está fixado no topo
        const rest = found.filter((r) => !top.some((t) => sameSite(t.url, r.url)));
        res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
        res.status(200).json({ source: name, results: top.concat(rest), panel });
        return;
      }
    } catch (e) {
      // tenta o próximo
    }
  }
  // nenhuma fonte respondeu: ainda mostra os sites famosos, se houver
  res.status(200).json({ source: top.length ? 'Yahoo! Core' : '', results: top, panel });
};

module.exports.parseDDG = parseDDG; // usado só nos testes
module.exports.featuredFor = featuredFor; // usado só nos testes
