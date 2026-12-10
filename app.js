(function () {
  'use strict';

  var PER_PAGE = 10;
  var PER_PAGE_IMAGES = 20;
  var RECENT_KEY = 'yc_recent';

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var home = $('#home');
  var results = $('#results');
  var resultsHead = $('#resultsHead');
  var resultsBody = $('#resultsBody');
  var resultsVia = $('#resultsVia');
  var pager = $('#pager');
  var form = $('#searchForm');
  var input = $('#q');
  var pulse = $('#pulse');
  var altList = $('.alt-list');
  var elseNote = $('#elseNote');

  var state = { q: '', items: [], source: '', category: 'referencia', type: 'web', loadedType: '' };

  /* ---------- diretório ---------- */

  var DIRECTORY = {
    referencia: {
      label: 'Referência',
      accents: ['#5f01d1', '#124a8c'],
      lead: {
        name: 'Wikipédia',
        url: 'https://pt.wikipedia.org/',
        desc: 'Enciclopédia livre escrita por voluntários. Verbetes em mais de 300 idiomas.',
        color: '#54595d',
        tags: ['Enciclopédia livre', 'Mais de 300 idiomas', 'Conteúdo sob CC BY-SA']
      },
      items: [
        { name: 'Internet Archive', url: 'https://archive.org/', desc: 'Livros, áudio, vídeo e cópias antigas de páginas da web.', color: '#1a1a1a' },
        { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/', desc: 'Mapa do mundo editado por voluntários.', color: '#6b8e23' },
        { name: 'Project Gutenberg', url: 'https://www.gutenberg.org/', desc: 'Livros de domínio público em ePUB, Kindle e texto.', color: '#6b4a2b' },
        { name: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/', desc: 'Imagens, sons e vídeos de uso livre.', color: '#006699' },
        { name: 'WorldCat', url: 'https://search.worldcat.org/', desc: 'Catálogo coletivo de bibliotecas do mundo.', color: '#2c5b8a' },
        { name: 'Wikidata', url: 'https://www.wikidata.org/', desc: 'Base de dados estruturados editada pela comunidade Wikimedia.', color: '#006699' },
        { name: 'Enciclopédia Britânica', url: 'https://www.britannica.com/', desc: 'Enciclopédia em inglês, com verbetes revistos por editores.', color: '#1b4d89' },
        { name: 'Stanford Encyclopedia of Philosophy', url: 'https://plato.stanford.edu/', desc: 'Verbetes de filosofia mantidos por especialistas.', color: '#8c1d1d' }
      ]
    },
    codigo: {
      label: 'Código',
      accents: ['#2f7d32', '#1b5e20'],
      lead: {
        name: 'MDN Web Docs',
        url: 'https://developer.mozilla.org/pt-BR/',
        desc: 'Documentação de HTML, CSS e JavaScript mantida pela Mozilla.',
        color: '#1b1b1b',
        tags: ['HTML, CSS e JavaScript', 'Documentação da Mozilla', 'Textos em português']
      },
      items: [
        { name: 'GitHub', url: 'https://github.com/', desc: 'Código, issues e projetos abertos.', color: '#24292f' },
        { name: 'Stack Overflow', url: 'https://stackoverflow.com/', desc: 'Perguntas e respostas sobre programação.', color: '#c45a14' },
        { name: 'Can I use', url: 'https://caniuse.com/', desc: 'Compatibilidade de recursos web entre navegadores.', color: '#1f6f43' },
        { name: "Let's Encrypt", url: 'https://letsencrypt.org/', desc: 'Certificados TLS gratuitos e automatizáveis.', color: '#003a70' },
        { name: 'Node.js', url: 'https://nodejs.org/docs/latest/api/', desc: 'Documentação oficial do runtime Node.js.', color: '#3c873a' },
        { name: 'Python', url: 'https://docs.python.org/3/', desc: 'Documentação oficial da linguagem Python.', color: '#306998' },
        { name: 'RFC Editor', url: 'https://www.rfc-editor.org/', desc: 'Documentos que definem protocolos e padrões da internet.', color: '#4a4a4a' },
        { name: 'DevDocs', url: 'https://devdocs.io/', desc: 'Documentação de linguagens e bibliotecas em uma interface só.', color: '#2d2d2d' }
      ]
    },
    arquivo: {
      label: 'Arquivo',
      accents: ['#8a5a2b', '#1b5e8c'],
      lead: {
        name: 'Internet Archive',
        url: 'https://archive.org/',
        desc: 'Biblioteca sem fins lucrativos com livros, gravações e cópias de sites que saíram do ar.',
        color: '#1a1a1a',
        tags: ['Livros e gravações', 'Wayback Machine', 'Organização sem fins lucrativos']
      },
      items: [
        { name: 'Wayback Machine', url: 'https://web.archive.org/', desc: 'Versões antigas de páginas da web.', color: '#6b4a2b' },
        { name: 'Wikisource', url: 'https://pt.wikisource.org/', desc: 'Textos de domínio público ou livremente licenciados.', color: '#54595d' },
        { name: 'Project Gutenberg', url: 'https://www.gutenberg.org/', desc: 'Livros de domínio público em vários formatos.', color: '#6b4a2b' },
        { name: 'Europeana', url: 'https://www.europeana.eu/', desc: 'Acervo digital de museus, bibliotecas e arquivos europeus.', color: '#1b5e8c' },
        { name: 'Biblioteca Nacional Digital', url: 'https://bndigital.bn.gov.br/', desc: 'Acervo digital da Biblioteca Nacional do Brasil.', color: '#2b5d34' },
        { name: 'Public Domain Review', url: 'https://publicdomainreview.org/', desc: 'Ensaios e coleções sobre obras de domínio público.', color: '#7a2e2e' },
        { name: 'Gallica', url: 'https://gallica.bnf.fr/', desc: 'Acervo digital da Biblioteca Nacional da França.', color: '#7b1f2b' },
        { name: 'Library of Congress', url: 'https://www.loc.gov/', desc: 'Coleções digitais da biblioteca nacional dos Estados Unidos.', color: '#1c3f6e' }
      ]
    },
    midia: {
      label: 'Mídia',
      accents: ['#1da0c3', '#8a2c6f'],
      lead: {
        name: 'Bandcamp',
        url: 'https://bandcamp.com/',
        desc: 'Música independente: álbuns, faixas e artistas.',
        color: '#1da0c3',
        tags: ['Música independente', 'Venda direta aos artistas', 'Álbuns e faixas']
      },
      items: [
        { name: 'Radio Garden', url: 'https://radio.garden/', desc: 'Rádios ao vivo de cidades do mundo inteiro.', color: '#2c7a3f' },
        { name: 'NASA Image and Video Library', url: 'https://images.nasa.gov/', desc: 'Fotos, vídeos e áudios das missões da NASA.', color: '#0b3d91' },
        { name: 'Live Music Archive', url: 'https://archive.org/details/etree', desc: 'Gravações ao vivo de shows, enviadas por fãs.', color: '#1a1a1a' },
        { name: 'Openverse', url: 'https://openverse.org/', desc: 'Busca de imagens e áudios com licenças abertas.', color: '#6b3fa0' },
        { name: 'Freesound', url: 'https://freesound.org/', desc: 'Banco colaborativo de sons e samples.', color: '#c05a1e' },
        { name: 'Flickr Commons', url: 'https://www.flickr.com/commons', desc: 'Fotos históricas de arquivos, museus e bibliotecas.', color: '#0063dc' },
        { name: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/', desc: 'Imagens, sons e vídeos de uso livre.', color: '#006699' }
      ]
    }
  };

  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function displayUrl(url) {
    try {
      var u = new URL(url);
      var host = u.hostname.replace(/^www\./, '');
      var path = u.pathname.replace(/\/$/, '');
      var out = host + path;
      return out.length > 52 ? out.slice(0, 49) + '...' : out;
    } catch (e) {
      return url;
    }
  }

  function setCover(el, site, accent, label) {
    el.href = site.url;
    el.style.setProperty('--cover', site.color || '#333333');
    el.style.setProperty('--accent', accent);
    el.querySelector('.cover-cat').textContent = label;
    el.querySelector('.cover-letter').textContent = (site.name || '?').charAt(0).toUpperCase();
    el.querySelector('.cover-name').textContent = site.name;
    el.querySelector('.cover-host').textContent = displayUrl(site.url);
  }

  function externalLink(url, className, text) {
    var a = mk('a', className, text);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  function renderDirectory(key) {
    var data = DIRECTORY[key];
    if (!data) return;
    state.category = key;

    $$('[data-cat]').forEach(function (button) {
      var active = button.getAttribute('data-cat') === key;
      if (button.getAttribute('role') === 'tab') {
        button.setAttribute('aria-selected', active ? 'true' : 'false');
        button.classList.toggle('on', active);
      } else if (button.classList.contains('thumb')) {
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
        button.classList.toggle('on', active);
      }
    });

    $('#dirLabel').textContent = data.label;
    $('#leadTitle').textContent = data.lead.name;
    $('#leadTitle').href = data.lead.url;
    $('#leadDesc').textContent = data.lead.desc;
    $('#leadOpen').href = data.lead.url;
    $('#siteCount').textContent = data.items.length + ' sites';

    setCover($('#coverA'), data.lead, data.accents[0], data.label);
    setCover($('#coverB'), data.items[0], data.accents[1], data.label);

    var tags = $('#leadTags');
    tags.textContent = '';
    data.lead.tags.forEach(function (tag) {
      tags.appendChild(mk('li', null, tag));
    });

    var list = $('#dirList');
    list.textContent = '';

    data.items.forEach(function (site) {
      var li = document.createElement('li');
      var link = externalLink(site.url, 'site-row', '');

      var line = mk('span', 'site-line');
      line.appendChild(mk('span', 'site-name', site.name));
      line.appendChild(mk('span', 'site-url', displayUrl(site.url)));
      link.appendChild(line);
      link.appendChild(mk('span', 'site-desc', site.desc));

      li.appendChild(link);
      list.appendChild(li);
    });
  }

  /* ---------- data ---------- */

  (function setDate() {
    var now = new Date();
    var full = now.toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    $('#dateLine').textContent = full;
  })();

  /* ---------- buscas recentes ---------- */

  function getRecent() {
    try {
      var list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      return list.filter(function (term) {
        return typeof term === 'string' && term.trim();
      }).slice(0, 10);
    } catch (e) {
      return [];
    }
  }

  function saveRecent(term) {
    try {
      var list = getRecent().filter(function (item) {
        return item.toLowerCase() !== term.toLowerCase();
      });
      list.unshift(term);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
    } catch (e) {
      /* sem localStorage, tudo bem */
    }
  }

  function clearRecent() {
    try { localStorage.removeItem(RECENT_KEY); } catch (e) { /* nada a fazer */ }
    renderPulse();
  }

  function renderPulse() {
    pulse.textContent = '';
    var list = getRecent();

    if (!list.length) {
      pulse.appendChild(mk('li', 'empty', 'As buscas que você fizer aparecem aqui.'));
      return;
    }

    list.forEach(function (term, index) {
      var li = document.createElement('li');
      li.appendChild(mk('span', 'pulse-num', pad(index + 1)));

      var link = mk('a', null, term);
      link.href = '/?q=' + encodeURIComponent(term);
      link.addEventListener('click', function (ev) {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        input.value = term;
        setTab('web');
        run(term, 1, true);
      });

      li.appendChild(link);
      pulse.appendChild(li);
    });
  }

  /* ---------- estados ---------- */

  function showHome() {
    results.hidden = true;
    home.hidden = false;
    document.title = 'Yahoo! Core — busca na web';
    results.classList.remove('is-loading');
    results.removeAttribute('aria-busy');
    resultsVia.textContent = '';
    setElsewhere('');
    renderPulse();
  }

  function showResults() {
    home.hidden = true;
    results.hidden = false;
  }

  function setElsewhere(q) {
    elseNote.textContent = q ? 'Abrir "' + q + '" fora daqui.' : 'Fora do Yahoo! Core.';
    $$('.alt-list a[data-home]').forEach(function (link) {
      link.href = q
        ? link.getAttribute('data-search') + encodeURIComponent(q)
        : link.getAttribute('data-home');
    });
  }

  /* ---------- resultados ---------- */

  function setTab(type) {
    state.type = type === 'images' ? 'images' : 'web';
    $$('[data-search-tab]').forEach(function (tab) {
      var on = tab.getAttribute('data-search-tab') === state.type;
      tab.classList.toggle('on', on);
      if (on) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  }

  function renderImages(from, to) {
    var grid = mk('div', 'img-grid');
    state.items.slice(from, to).forEach(function (result) {
      var href = safeUrl(result.url);
      var src = safeUrl(result.thumb || result.image);
      if (!href || !src) return;
      var card = mk('a', 'img-card', '');
      card.href = href;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
      var img = document.createElement('img');
      img.src = src;
      img.alt = result.title || '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      card.appendChild(img);
      card.appendChild(mk('span', 'img-title', result.title || href));
      card.appendChild(mk('span', 'img-host', displayUrl(href)));
      grid.appendChild(card);
    });
    resultsBody.appendChild(grid);
  }

  function render(page) {
    var items = state.items;
    var total = items.length;
    var perPage = state.type === 'images' ? PER_PAGE_IMAGES : PER_PAGE;
    var pages = Math.max(1, Math.ceil(total / perPage));
    page = Math.min(Math.max(1, page), pages);

    resultsHead.textContent = '';
    resultsBody.textContent = '';
    pager.textContent = '';
    resultsVia.textContent = state.source ? 'via ' + state.source : '';

    if (!total) {
      var emptyLine = mk('p', 'query-line', 'Nenhum resultado para ');
      emptyLine.appendChild(mk('strong', null, '"' + state.q + '"'));
      resultsHead.appendChild(emptyLine);
      resultsHead.appendChild(mk('p', 'result-meta', 'Tente palavras mais gerais ou confira a grafia.'));

      var emptyBox = mk('div', 'msg');
      emptyBox.appendChild(mk('p', null, 'Nada foi encontrado desta vez.'));
      var directoryButton = mk('button', 'text-button', 'Ver o diretório');
      directoryButton.type = 'button';
      directoryButton.addEventListener('click', function () { goHome(true); });
      emptyBox.appendChild(directoryButton);
      resultsBody.appendChild(emptyBox);
      return;
    }

    var from = (page - 1) * perPage;
    var to = Math.min(from + perPage, total);

    var line = mk('p', 'query-line', 'Resultados para ');
    line.appendChild(mk('strong', null, '"' + state.q + '"'));
    resultsHead.appendChild(line);
    resultsHead.appendChild(mk('p', 'result-meta', from + 1 + ' a ' + to + ' de ' + total + (total === 1 ? ' resultado' : ' resultados')));

    if (state.type === 'images') {
      renderImages(from, to);
    } else {
    items.slice(from, to).forEach(function (result) {
      var href = safeUrl(result.url);
      if (!href) return;

      var box = mk('div', 'result');
      var title = mk('h3');
      var link = mk('a', null, result.title || href);
      link.href = href;
      link.rel = 'noopener noreferrer';
      title.appendChild(link);
      box.appendChild(title);
      box.appendChild(mk('p', 'url', displayUrl(href)));
      var snippet = plainSnippet(result.snippet);
      if (snippet) box.appendChild(mk('p', 'snip', snippet));
      resultsBody.appendChild(box);
    });
    }

    if (pages > 1) {
      if (page > 1) pager.appendChild(pageLink('Anterior', page - 1, 'step'));

      for (var p = 1; p <= pages; p++) {
        if (p === page) {
          var current = mk('b', null, String(p));
          current.setAttribute('aria-current', 'page');
          pager.appendChild(current);
        } else {
          pager.appendChild(pageLink(String(p), p));
        }
      }

      if (page < pages) pager.appendChild(pageLink('Próxima', page + 1, 'step'));
    }
  }

  function pageLink(text, page, extraClass) {
    var link = mk('a', extraClass || null, text);
    link.href = '/?q=' + encodeURIComponent(state.q) + (state.type === 'images' ? '&t=images' : '') + (page > 1 ? '&p=' + page : '');
    link.dataset.page = page;
    return link;
  }

  function safeUrl(url) {
    try {
      var parsed = new URL(url);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') ? parsed.href : null;
    } catch (e) {
      return null;
    }
  }

  function plainSnippet(text) {
    var out = String(text || '').replace(/\r\n?/g, '\n');
    out = out.replace(/^[ \t]{0,3}(?:>[ \t]?)+/gm, '');
    out = out.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
    out = out.replace(/^[ \t]*[-*+][ \t]+/gm, '');
    out = out.replace(/\*\*([^*]+)\*\*/g, '$1');
    out = out.replace(/__([^_]+)__/g, '$1');
    return out.replace(/\s+/g, ' ').trim();
  }

  function showError(page) {
    resultsHead.textContent = '';
    resultsHead.appendChild(mk('p', 'query-line', 'A busca não respondeu.'));

    resultsBody.textContent = '';
    var box = mk('div', 'msg');
    var message = location.protocol === 'file:'
      ? 'Abra o site pelo servidor. A busca não funciona com o arquivo aberto direto.'
      : 'Tente de novo em alguns segundos.';
    box.appendChild(mk('p', null, message));

    var retry = mk('button', 'text-button', 'Tentar de novo');
    retry.type = 'button';
    retry.addEventListener('click', function () { run(state.q, page, false); });
    box.appendChild(retry);
    resultsBody.appendChild(box);
    resultsVia.textContent = '';
  }

  /* ---------- busca ---------- */

  function run(q, page, push) {
    q = String(q || '').trim();
    page = Math.max(1, parseInt(page, 10) || 1);
    var type = state.type;

    if (!q) {
      if (push) history.pushState({}, '', type === 'images' ? '/?t=images' : '/');
      input.value = '';
      showHome();
      window.scrollTo(0, 0);
      return;
    }

    if (push) {
      var url = '/?q=' + encodeURIComponent(q) + (type === 'images' ? '&t=images' : '') + (page > 1 ? '&p=' + page : '');
      history.pushState({}, '', url);
    }

    input.value = q;
    showResults();
    setElsewhere(q);
    document.title = q + ' — Yahoo! Core';

    if (state.q === q && state.loadedType === type && state.items.length) {
      render(page);
      window.scrollTo(0, 0);
      return;
    }

    state.q = q;
    state.items = [];
    state.source = '';
    state.loadedType = '';

    results.classList.add('is-loading');
    results.setAttribute('aria-busy', 'true');
    resultsHead.textContent = '';
    resultsBody.textContent = '';
    pager.textContent = '';
    resultsVia.textContent = '';
    resultsHead.appendChild(mk('p', 'result-meta', 'Buscando...'));

    saveRecent(q);
    renderPulse();
    window.scrollTo(0, 0);

    fetch('/api/search?q=' + encodeURIComponent(q) + (type === 'images' ? '&type=images' : ''), {
      headers: { Accept: 'application/json' }
    })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        if (state.q !== q || state.type !== type) return;
        state.items = (data.results || []).filter(function (result) {
          if (!result || typeof result.url !== 'string') return false;
          if (type === 'images') return !!(result.thumb || result.image);
          return true;
        });
        state.loadedType = type;
        state.source = data.source || '';
        results.classList.remove('is-loading');
        results.removeAttribute('aria-busy');
        render(page);
      })
      .catch(function () {
        if (state.q !== q || state.type !== type) return;
        results.classList.remove('is-loading');
        results.removeAttribute('aria-busy');
        showError(page);
      });
  }

  function goHome(push) {
    if (push) history.pushState({}, '', state.type === 'images' ? '/?t=images' : '/');
    input.value = '';
    showHome();
    window.scrollTo(0, 0);
  }

  /* ---------- eventos ---------- */

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    run(input.value, 1, true);
  });

  $$('[data-search-tab]').forEach(function (tab) {
    tab.addEventListener('click', function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      var type = tab.getAttribute('data-search-tab') === 'images' ? 'images' : 'web';
      setTab(type);
      if (state.q) {
        run(state.q, 1, true);
      } else {
        history.pushState({}, '', type === 'images' ? '/?t=images' : '/');
        showHome();
      }
    });
  });

  pager.addEventListener('click', function (ev) {
    var link = ev.target.closest('a[data-page]');
    if (!link) return;
    ev.preventDefault();
    run(state.q, parseInt(link.dataset.page, 10), true);
  });

  $('#clearHistory').addEventListener('click', clearRecent);

  var focusSearch = $('#focusSearch');
  if (focusSearch) {
    focusSearch.addEventListener('click', function () {
      window.scrollTo(0, 0);
      input.focus({ preventScroll: true });
    });
  }

  $$('#logo, #homeLink').forEach(function (link) {
    link.addEventListener('click', function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      goHome(true);
    });
  });

  document.addEventListener('click', function (ev) {
    var button = ev.target.closest('[data-cat]');
    if (!button) return;

    var key = button.getAttribute('data-cat');
    if (!DIRECTORY[key]) return;

    if (!results.hidden) {
      history.pushState({}, '', state.type === 'images' ? '/?t=images' : '/');
      input.value = '';
      showHome();
      window.scrollTo(0, 0);
    }
    renderDirectory(key);
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft' && ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    var button = ev.target.closest('[data-cat]');
    if (!button) return;

    var group = button.closest('[role="tablist"]');
    if (!group) return;
    var tabs = Array.prototype.slice.call(group.querySelectorAll('[data-cat]'));
    var index = tabs.indexOf(button);
    if (index === -1) return;

    ev.preventDefault();
    var next = (ev.key === 'ArrowRight' || ev.key === 'ArrowDown')
      ? (index + 1) % tabs.length
      : (index - 1 + tabs.length) % tabs.length;
    tabs[next].focus();
    tabs[next].click();
  });

  window.addEventListener('popstate', route);

  function route() {
    var params = new URLSearchParams(location.search);
    var q = params.get('q');
    var page = parseInt(params.get('p'), 10) || 1;
    setTab(params.get('t') === 'images' ? 'images' : 'web');

    if (q) {
      run(q, page, false);
    } else {
      input.value = '';
      showHome();
    }
  }

  renderPulse();
  renderDirectory('referencia');
  setElsewhere('');
  route();
})();
