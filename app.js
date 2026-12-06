(function () {
  'use strict';

  var PER_PAGE = 10;
  var $ = function (s) { return document.querySelector(s); };

  var home = $('#home');
  var results = $('#results');
  var form = $('#searchForm');
  var input = $('#q');
  var state = { q: '', items: [], source: '' };

  /* ---------- buscas recentes (Web Pulse) ---------- */
  function getRecent() {
    try { return JSON.parse(localStorage.getItem('yc_recent') || '[]'); }
    catch (e) { return []; }
  }
  function saveRecent(q) {
    try {
      var list = getRecent().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
      list.unshift(q);
      localStorage.setItem('yc_recent', JSON.stringify(list.slice(0, 10)));
    } catch (e) { /* sem localStorage, tudo bem */ }
  }
  function renderPulse() {
    var ol = $('#pulse');
    ol.textContent = '';
    var list = getRecent();
    if (!list.length) {
      var li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Nada ainda. Faça uma busca!';
      ol.appendChild(li);
      return;
    }
    list.forEach(function (term) {
      var item = document.createElement('li');
      var a = document.createElement('a');
      a.href = '/?q=' + encodeURIComponent(term);
      a.textContent = term;
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        input.value = term;
        run(term, 1, true);
      });
      item.appendChild(a);
      ol.appendChild(item);
    });
  }

  /* ---------- utilidades ---------- */
  function safeUrl(u) {
    try {
      var x = new URL(u);
      return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : null;
    } catch (e) { return null; }
  }
  function shortUrl(u) {
    try {
      var x = new URL(u);
      var s = x.hostname.replace(/^www\./, '') + (x.pathname === '/' ? '' : x.pathname);
      return s.length > 70 ? s.slice(0, 67) + '...' : s;
    } catch (e) { return u; }
  }
  function mk(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function showHome() {
    results.hidden = true;
    home.hidden = false;
    document.title = 'Yahoo!Core';
    renderPulse();
  }
  function showResults() {
    home.hidden = true;
    results.hidden = false;
  }

  /* ---------- desenhar resultados ---------- */
  function render(page) {
    var items = state.items;
    var total = items.length;
    var pages = Math.max(1, Math.ceil(total / PER_PAGE));
    page = Math.min(Math.max(1, page), pages);

    var head = $('#resultsHead');
    var body = $('#resultsBody');
    var pager = $('#pager');
    head.textContent = '';
    body.textContent = '';
    pager.textContent = '';

    if (!total) {
      head.appendChild(mk('span', null, 'Nenhum resultado'));
      body.appendChild(mk('div', 'msg', 'Não achei nada para "' + state.q + '". Tente outras palavras.'));
      return;
    }

    var from = (page - 1) * PER_PAGE;
    var to = Math.min(from + PER_PAGE, total);

    if (state.source) head.appendChild(mk('span', 'via', 'via ' + state.source));
    head.appendChild(mk('span', null, 'Resultados ' + (from + 1) + ' a ' + to + ' de ' + total + ' para '));
    head.appendChild(mk('b', null, state.q));

    items.slice(from, to).forEach(function (r) {
      var href = safeUrl(r.url);
      if (!href) return;
      var box = mk('div', 'result');
      var h3 = mk('h3');
      var a = mk('a', null, r.title || href);
      a.href = href;
      a.rel = 'noopener noreferrer';
      h3.appendChild(a);
      box.appendChild(h3);
      if (r.snippet) box.appendChild(mk('p', 'snip', r.snippet));
      box.appendChild(mk('div', 'url', shortUrl(href)));
      body.appendChild(box);
    });

    if (pages > 1) {
      for (var p = 1; p <= pages; p++) {
        if (p === page) {
          pager.appendChild(mk('b', null, String(p)));
        } else {
          var link = mk('a', null, String(p));
          link.href = '/?q=' + encodeURIComponent(state.q) + '&p=' + p;
          link.dataset.page = p;
          pager.appendChild(link);
        }
      }
    }
  }

  /* ---------- buscar ---------- */
  function run(q, page, push) {
    q = (q || '').trim();
    if (!q) { showHome(); return; }

    if (push) {
      history.pushState({}, '', '/?q=' + encodeURIComponent(q) + (page > 1 ? '&p=' + page : ''));
    }
    document.title = q + ' - Yahoo!Core';
    input.value = q;
    showResults();

    // mesma busca, só trocou de página: não precisa buscar de novo
    if (state.q === q && state.items.length) {
      render(page);
      window.scrollTo(0, 0);
      return;
    }

    state = { q: q, items: [], source: '' };
    $('#resultsHead').textContent = 'Buscando...';
    $('#resultsBody').textContent = '';
    $('#pager').textContent = '';
    saveRecent(q);

    fetch('/api/search?q=' + encodeURIComponent(q))
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (state.q !== q) return; // o usuário já buscou outra coisa
        state.items = data.results || [];
        state.source = data.source || '';
        render(page);
      })
      .catch(function () {
        var msg = location.protocol === 'file:'
          ? 'Abra pelo servidor (npx vercel dev). A busca não funciona abrindo o arquivo direto.'
          : 'Não consegui buscar agora. Tente de novo daqui a pouco.';
        $('#resultsHead').textContent = 'Erro';
        $('#resultsBody').textContent = '';
        $('#resultsBody').appendChild(mk('div', 'msg', msg));
      });
  }

  /* ---------- eventos ---------- */
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    run(input.value, 1, true);
  });

  $('#pager').addEventListener('click', function (ev) {
    var a = ev.target.closest('a[data-page]');
    if (!a) return;
    ev.preventDefault();
    run(state.q, parseInt(a.dataset.page, 10), true);
  });

  $('#logo').addEventListener('click', function (ev) {
    ev.preventDefault();
    input.value = '';
    history.pushState({}, '', '/');
    showHome();
  });

  window.addEventListener('popstate', route);

  function route() {
    var params = new URLSearchParams(location.search);
    var q = params.get('q');
    var p = parseInt(params.get('p'), 10) || 1;
    if (q) run(q, p, false); else { input.value = ''; showHome(); }
  }

  $('#today').textContent = '- ' + new Date().toLocaleDateString('pt-BR', {
    day: 'numeric', month: 'long', year: 'numeric'
  });

  route();
})();
