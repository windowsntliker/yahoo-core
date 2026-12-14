// Função serverless da Vercel: GET /api/search?q=termo
//   &type=images   -> imagens
//   &type=suggest  -> sugestões enquanto digita: { suggestions: ["...", ...] }
//
// Busca na web: todas as fontes são chamadas ao mesmo tempo (mais rápido), na ordem de prioridade
// Serper (se SERPER_API_KEY), Brave (se BRAVE_API_KEY), Tavily, DuckDuckGo, Marginalia, Wikipédia.
// A melhor fonte que responder vence; se ela trouxer poucos resultados, completa com a próxima.
// Não precisa de chave nenhuma para funcionar.
//
// Resposta: { source, results: [{ title, url, snippet }],
//             panel?   { title, text, label, url, image? }   resumo ao lado, tipo Google
//             instant? { type: "calc"|"time", title, text }   resposta direta (conta, hora)
//             didYouMean? "termo corrigido" }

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

// ---------- Respostas diretas (sem internet) ----------

// Calculadora segura: só números e + - * / ^ % ( ). Nada de eval.
function calc(expr) {
  const src = expr.replace(/,/g, '.').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  let i = 0;
  const peek = () => src[i];
  function number() {
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i));
    if (!m) throw new Error('num');
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function atom() {
    if (peek() === '(') { i++; const v = sum(); if (peek() !== ')') throw new Error('par'); i++; return v; }
    if (peek() === '-') { i++; return -power(); }
    if (peek() === '+') { i++; return power(); }
    return number();
  }
  function power() {
    const base = atom();
    if (peek() === '^') { i++; return Math.pow(base, power()); }
    return base;
  }
  function product() {
    let v = power();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = src[i++];
      const r = power();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }
  function sum() {
    let v = product();
    while (peek() === '+' || peek() === '-') {
      const op = src[i++];
      const r = product();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const v = sum();
  if (i !== src.length || !Number.isFinite(v)) throw new Error('fim');
  return v;
}

function formatNumber(v) {
  return Number(v.toPrecision(12)).toLocaleString('pt-BR', { maximumFractionDigits: 10 });
}

function instantFor(q) {
  const t = q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const math = t.replace(/^(quanto e|quanto da|calcular|calcule|calc)\s+/, '').replace(/\s*=\s*\??$/, '');
  if (/^[\d\s+\-*/^%().,x×÷]+$/.test(math) && /\d/.test(math) && /[+\-*/^%x×÷]/.test(math.replace(/^\s*-/, ''))) {
    try {
      const v = calc(math);
      return { type: 'calc', title: math.replace(/\s+/g, ' ') + ' =', text: formatNumber(v) };
    } catch (e) { /* não é conta */ }
  }
  const now = new Date();
  if (/^(que )?horas? (sao|e)( agora)?\??$|^hora( agora| atual)?$/.test(t)) {
    return {
      type: 'time',
      title: 'Horário de Brasília',
      text: now.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + ' · ' +
        now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    };
  }
  if (/^(que )?(dia|data) (e )?(hoje|e hoje)\??$|^data( de hoje| atual)?$/.test(t)) {
    return {
      type: 'time',
      title: 'Hoje',
      text: now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    };
  }
  return null;
}

// ---------- Painel de resumo (Wikipédia) e "Você quis dizer" ----------

function words(s) {
  return norm(s).trim().split(' ').filter(Boolean);
}

async function wikiPanel(q) {
  const url = 'https://pt.wikipedia.org/w/api.php?action=query&generator=search&gsrlimit=1&gsrsearch=' + encodeURIComponent(q) +
    '&prop=extracts%7Cpageimages%7Cinfo&exintro=1&explaintext=1&exchars=420&piprop=thumbnail&pithumbsize=220&inprop=url&redirects=1&format=json';
  const r = await fetch(url, { headers: { 'user-agent': 'YahooCore/0.4' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const data = await r.json();
  const page = Object.values((data.query && data.query.pages) || {})[0];
  if (!page || !page.extract) return null;
  const qw = words(q);
  const tw = words(page.title);
  // só mostra se o artigo é mesmo sobre o que foi buscado
  const match = qw.length && qw.every((w) => tw.includes(w)) && tw.length <= qw.length + 2;
  if (!match) return null;
  if (/pode(m)? (se )?referir|pode ser:|pode significar/i.test(page.extract.slice(0, 200))) return null;
  let text = clean(page.extract);
  if (text.length > 360) text = text.slice(0, 360).replace(/\s+\S*$/, '') + '...';
  return {
    title: clean(page.title),
    text,
    label: 'Wikipédia',
    url: page.fullurl || 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')),
    image: page.thumbnail && page.thumbnail.source ? page.thumbnail.source : '',
  };
}

async function wikiSuggestion(q) {
  const url = 'https://pt.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&srinfo=suggestion&format=json&srsearch=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { 'user-agent': 'YahooCore/0.4' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return '';
  const data = await r.json();
  const sug = data.query && data.query.searchinfo && data.query.searchinfo.suggestion;
  return sug && norm(sug) !== norm(q) ? clean(sug) : '';
}

// ---------- Sugestões ao digitar ----------

async function suggest(q) {
  try {
    const r = await fetch('https://suggestqueries.google.com/complete/search?client=firefox&hl=pt-BR&q=' + encodeURIComponent(q), {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(3000),
    });
    if (r.ok) {
      const data = await r.json();
      const list = Array.isArray(data[1]) ? data[1].map(clean).filter(Boolean) : [];
      if (list.length) return list.slice(0, 8);
    }
  } catch (e) { /* tenta a Wikipédia */ }
  const w = await fetch('https://pt.wikipedia.org/w/api.php?action=opensearch&limit=8&namespace=0&format=json&search=' + encodeURIComponent(q), {
    headers: { 'user-agent': 'YahooCore/0.4' },
    signal: AbortSignal.timeout(3000),
  });
  if (!w.ok) return [];
  const data = await w.json();
  return Array.isArray(data[1]) ? data[1].map(clean).filter(Boolean).slice(0, 8) : [];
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

  if (String((req.query && req.query.type) || '') === 'suggest') {
    let suggestions = [];
    if (q.length >= 2) {
      try { suggestions = await suggest(q); } catch (e) { /* sem sugestões */ }
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ suggestions });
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
  const featuredPanel = withPanel ? Object.assign({ url: withPanel.url }, withPanel.panel) : null;

  const providers = [];
  if (process.env.SERPER_API_KEY) providers.push(['Serper', serper]);
  if (process.env.BRAVE_API_KEY) providers.push(['Brave', brave]);
  providers.push(['Tavily', tavily], ['DuckDuckGo', ddg], ['Marginalia', marginalia], ['Wikipédia', wiki]);

  // todas as fontes e os extras partem juntos: o tempo total é o da mais lenta que importa, não a soma
  const started = providers.map(([name, fn]) => ({ name, promise: fn(q).catch(() => []) }));
  const extras = Promise.all([
    featuredPanel ? Promise.resolve(null) : wikiPanel(q).catch(() => null),
    wikiSuggestion(q).catch(() => ''),
  ]);
  const instant = instantFor(q);

  let primary = null;
  const others = [];
  for (const entry of started) {
    const found = await entry.promise;
    if (!found.length) continue;
    if (!primary) primary = { name: entry.name, results: found };
    else others.push({ name: entry.name, results: found });
    if (primary && primary.results.length >= 10) break;
  }
  if (primary && primary.results.length < 10) {
    // dá um tempinho para as outras fontes que ainda estão respondendo
    for (const entry of started) {
      if (entry.name === primary.name || others.some((o) => o.name === entry.name)) continue;
      const late = await Promise.race([entry.promise, new Promise((ok) => setTimeout(() => ok([]), 1200))]);
      if (late.length) others.push({ name: entry.name, results: late });
    }
  }

  const [wikiBox, didYouMean] = await extras;
  const out = { source: top.length ? 'Yahoo! Core' : '', results: top };
  if (primary) {
    let merged = primary.results;
    let source = primary.name;
    for (const o of others) {
      if (merged.length >= 20) break;
      const fresh = o.results.filter((r) => !merged.some((m) => sameSite(m.url, r.url)));
      if (fresh.length) { merged = merged.concat(fresh); source += ' + ' + o.name; }
    }
    out.results = top.concat(tidy(merged, top)).slice(0, 25);
    out.source = source;
  }
  const panel = featuredPanel || wikiBox;
  if (panel) out.panel = panel;
  if (instant) out.instant = instant;
  if (didYouMean) out.didYouMean = didYouMean;
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.status(200).json(out);
};

// Limpa a lista: tira o que já está fixado no topo, repetidos e links sem título; no máximo 3 por site.
function tidy(list, top) {
  const perHost = {};
  const seen = [];
  const out = [];
  for (const r of list) {
    if (!r || !r.url || !/^https?:\/\//.test(r.url) || !(r.title || r.snippet)) continue;
    if (top.some((t) => sameSite(t.url, r.url)) || seen.some((u) => sameSite(u, r.url))) continue;
    let host = '';
    try { host = new URL(r.url).hostname.replace(/^www\./, ''); } catch (e) { continue; }
    perHost[host] = (perHost[host] || 0) + 1;
    if (perHost[host] > 3) continue;
    seen.push(r.url);
    out.push({ title: r.title || host, url: r.url, snippet: String(r.snippet || '').slice(0, 260) });
  }
  return out;
}

module.exports.parseDDG = parseDDG; // usado só nos testes
module.exports.featuredFor = featuredFor; // usado só nos testes
module.exports.instantFor = instantFor; // usado só nos testes
module.exports.tidy = tidy; // usado só nos testes
