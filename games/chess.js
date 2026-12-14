/* Yahoo! Core Chess: tela do jogo. Depende de chess-engine.js. */
(function () {
  'use strict';

  var E = window.YCChess;
  var SETTINGS_KEY = 'yc_chess';
  var NS = 'http://www.w3.org/2000/svg';
  var PIECE_NAMES = ['peão', 'cavalo', 'bispo', 'torre', 'dama', 'rei'];
  var LEVEL_NAMES = { iniciante: 'Iniciante', facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };

  // Classificação dos lances: símbolo, nome e classe de cor.
  var CLS = {
    brilliant: { sym: '!!', name: 'Brilhante', css: 'brilliant' },
    best: { sym: '★', name: 'Melhor lance', css: 'best' },
    great: { sym: '✓✓', name: 'Muito bom', css: 'great' },
    good: { sym: '✓', name: 'Bom', css: 'good' },
    inaccuracy: { sym: '?!', name: 'Imprecisão', css: 'inaccuracy' },
    miss: { sym: '⚠', name: 'Chance perdida', css: 'miss' },
    mistake: { sym: 'X', name: 'Erro', css: 'mistake' },
    blunder: { sym: 'XX', name: 'Gafe', css: 'blunder' }
  };
  var CLS_ORDER = ['brilliant', 'best', 'great', 'good', 'inaccuracy', 'miss', 'mistake', 'blunder'];

  var $ = function (s) { return document.querySelector(s); };

  var boardEl = $('#board');
  var ranksEl = $('#ranks');
  var filesEl = $('#files');
  var statusEl = $('#status');
  var movesEl = $('#moves');
  var movesBox = $('#movesBox');
  var logEl = $('#log');
  var promoEl = $('#promo');
  var resultEl = $('#result');
  var footEl = $('#appletFoot');

  var pos = new E.Position();

  var S = {
    player: E.WHITE,
    level: 'facil',
    plies: [],
    keys: [],
    over: false,
    thinking: false,
    token: 0,
    sel: -1,
    targets: [],
    last: null,
    drag: null,
    pending: null,
  };

  var qp = new URLSearchParams(location.search);
  var ONLINE = qp.has('room');
  var applyingRemote = false;
  var onlineStarted = false;
  var YCO = window.YCOnline || null;
  if (ONLINE && qp.get('side') === 'guest') S.player = E.BLACK;

  /* ---------- opções salvas ---------- */

  function loadSettings() {
    try {
      var s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      if (s.level && LEVEL_NAMES[s.level]) S.level = s.level;
      if (typeof s.last === 'boolean') $('#optLast').checked = s.last;
      if (typeof s.hints === 'boolean') $('#optHints').checked = s.hints;
      if (typeof s.sound === 'boolean') $('#optSound').checked = s.sound;
      if (typeof s.rate === 'boolean') $('#optRate').checked = s.rate;
    } catch (e) { /* sem localStorage, tudo bem */ }
    $('#selLevel').value = S.level;
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        level: S.level,
        last: $('#optLast').checked,
        hints: $('#optHints').checked,
        sound: $('#optSound').checked,
        rate: $('#optRate').checked
      }));
    } catch (e) { /* nada a fazer */ }
  }

  /* ---------- som ---------- */

  var audio = null;
  function beep(freq, dur, type, vol, delay) {
    if (!$('#optSound').checked) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator();
      var g = audio.createGain();
      var t = audio.currentTime + (delay || 0);
      o.type = type || 'triangle';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t);
      o.stop(t + dur);
    } catch (e) { /* sem áudio, tudo bem */ }
  }
  function soundMove(capture) {
    if (capture) { beep(150, 0.13, 'triangle', 0.09); beep(90, 0.15, 'sine', 0.07); }
    else beep(210, 0.08, 'triangle', 0.07);
  }
  function soundEnd() {
    beep(392, 0.16, 'sine', 0.06, 0);
    beep(330, 0.16, 'sine', 0.06, 0.16);
    beep(262, 0.3, 'sine', 0.06, 0.32);
  }

  /* ---------- texto de apoio ---------- */

  function colorName(c) { return c > 0 ? 'Brancas' : 'Pretas'; }

  function log(text, cls) {
    var line = document.createElement('div');
    line.className = 'log-line' + (cls ? ' ' + cls : '');
    line.textContent = text;
    logEl.appendChild(line);
    while (logEl.childNodes.length > 60) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function refreshStatus() {
    if (S.over) return;
    if (ONLINE) {
      footEl.textContent = 'Online';
      if (YCO && !YCO.opponentIn()) {
        setStatus('Aguardando oponente entrar com o código da sala...');
      } else if (pos.turn === S.player) {
        setStatus((pos.inCheck() ? 'Xeque! ' : '') + 'Sua vez (' + colorName(S.player) + ').');
      } else {
        setStatus('Vez do oponente...');
      }
      return;
    }
    if (S.thinking) {
      setStatus('Core Bot está pensando...');
      footEl.textContent = 'Core Bot pensando';
      return;
    }
    footEl.textContent = 'Pronto';
    setStatus((pos.inCheck() ? 'Xeque! ' : '') + 'Sua vez (' + colorName(S.player) + ').');
  }

  /* ---------- tabuleiro ---------- */

  function pieceSvg(p) {
    var img = document.createElement('img');
    img.src = '/games/pieces/' + (p > 0 ? 'w' : 'b') + 'PNBRQK'.charAt(Math.abs(p) - 1) + '.svg';
    img.className = 'pc ' + (p > 0 ? 'pc-w' : 'pc-b');
    img.alt = '';
    img.draggable = false;
    return img;
  }

  function renderCoords() {
    var flip = S.player < 0, i;
    ranksEl.textContent = '';
    filesEl.textContent = '';
    for (i = 0; i < 8; i++) {
      var r = document.createElement('span');
      r.textContent = flip ? i + 1 : 8 - i;
      ranksEl.appendChild(r);
      var f = document.createElement('span');
      f.textContent = 'abcdefgh'.charAt(flip ? 7 - i : i);
      filesEl.appendChild(f);
    }
  }

  function kingInCheckSquare() {
    return pos.inCheck() ? pos.ksq[pos.turn > 0 ? 0 : 1] : -1;
  }

  function render() {
    var flip = S.player < 0;
    var showLast = $('#optLast').checked;
    var showHints = $('#optHints').checked;
    var chk = S.over && S.overReason !== 'checkmate' ? -1 : kingInCheckSquare();
    var targetSet = {}, i;
    for (i = 0; i < S.targets.length; i++) targetSet[(S.targets[i] >> 6) & 63] = true;

    boardEl.textContent = '';
    for (i = 0; i < 64; i++) {
      var sq = flip ? 63 - i : i;
      var p = pos.b[sq];
      var btn = document.createElement('button');
      var cls = 'sq ' + ((((sq >> 3) + (sq & 7)) & 1) ? 'dark' : 'light');
      btn.type = 'button';
      btn.dataset.sq = sq;
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', E.sqName(sq) + ', ' + (p ? PIECE_NAMES[Math.abs(p) - 1] + ' ' + (p > 0 ? 'branco' : 'preto') : 'vazia'));

      if (showLast && S.last && (sq === S.last.from || sq === S.last.to)) cls += ' last';
      if (sq === S.sel) cls += ' sel';
      if (sq === chk) cls += ' chk';
      if (showHints && targetSet[sq]) cls += p ? ' cap' : ' tgt';
      btn.className = cls;
      if (p) btn.appendChild(pieceSvg(p));
      boardEl.appendChild(btn);
    }
    placeBadge();
  }

  // Selo da classificação no canto da casa do último lance.
  function placeBadge() {
    var old = boardEl.querySelector('.badge');
    if (old) old.remove();
    var ply = S.plies[S.plies.length - 1];
    if (!ply || !ply.cls || !$('#optRate').checked || !S.last) return;
    var sq = boardEl.querySelector('.sq[data-sq="' + S.last.to + '"]');
    if (!sq) return;
    var c = CLS[ply.cls];
    var b = document.createElement('span');
    b.className = 'badge cls-' + c.css;
    b.title = c.name;
    b.textContent = c.sym;
    sq.appendChild(b);
  }

  function renderMoves() {
    movesEl.textContent = '';
    var row = null, i, ply;
    for (i = 0; i < S.plies.length; i++) {
      ply = S.plies[i];
      if (ply.color > 0 || !row) {
        row = document.createElement('tr');
        var n = document.createElement('td');
        n.className = 'mn';
        n.textContent = Math.floor(i / 2) + 1 + '.';
        row.appendChild(n);
        row.appendChild(document.createElement('td'));
        row.appendChild(document.createElement('td'));
        movesEl.appendChild(row);
      }
      var cell = row.childNodes[ply.color > 0 ? 1 : 2];
      cell.textContent = ply.text;
      if (ply.cls && $('#optRate').checked) {
        var tag = document.createElement('span');
        tag.className = 'mv-cls cls-' + CLS[ply.cls].css;
        tag.title = CLS[ply.cls].name;
        tag.textContent = CLS[ply.cls].sym;
        cell.appendChild(tag);
      }
    }
    movesBox.scrollTop = movesBox.scrollHeight;
  }

  /* ---------- seleção e entrada ---------- */

  function canMove() {
    return !S.over && !S.thinking && pos.turn === S.player && promoEl.hidden &&
      (!ONLINE || !YCO || YCO.opponentIn());
  }

  function clearSel() {
    S.sel = -1;
    S.targets = [];
  }

  function select(sq) {
    var all = pos.legalMoves(), mine = [], i;
    for (i = 0; i < all.length; i++) if ((all[i] & 63) === sq) mine.push(all[i]);
    S.sel = sq;
    S.targets = mine;
    render();
  }

  function isTarget(sq) {
    for (var i = 0; i < S.targets.length; i++) if (((S.targets[i] >> 6) & 63) === sq) return true;
    return false;
  }

  // Devolve true se escolheu uma peça sua (um arraste pode começar).
  function press(sq) {
    if (!canMove()) return false;
    if (S.sel >= 0 && sq !== S.sel && isTarget(sq)) {
      attempt(S.sel, sq);
      return false;
    }
    var p = pos.b[sq];
    if (p && (p > 0) === (S.player > 0)) {
      select(sq);
      return true;
    }
    if (S.sel >= 0) { clearSel(); render(); }
    return false;
  }

  function attempt(from, to) {
    var options = [], i;
    for (i = 0; i < S.targets.length; i++) if (((S.targets[i] >> 6) & 63) === to) options.push(S.targets[i]);
    if (!options.length) return;
    if (options.length > 1) { showPromo(options); return; }
    play(options[0]);
  }

  function showPromo(options) {
    S.pending = options;
    promoEl.textContent = '';
    var title = document.createElement('span');
    title.className = 'promo-title';
    title.textContent = 'Promover para:';
    promoEl.appendChild(title);
    var order = [E.PIECE.Q, E.PIECE.R, E.PIECE.B, E.PIECE.N];
    order.forEach(function (type) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'promo-btn';
      b.setAttribute('aria-label', PIECE_NAMES[type - 1]);
      b.appendChild(pieceSvg(S.player * type));
      b.addEventListener('click', function () {
        var chosen = null, i;
        for (i = 0; i < S.pending.length; i++) if (((S.pending[i] >> 12) & 7) === type) chosen = S.pending[i];
        hidePromo();
        if (chosen !== null) play(chosen);
      });
      promoEl.appendChild(b);
    });
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'cbtn promo-cancel';
    cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', function () { hidePromo(); clearSel(); render(); });
    promoEl.appendChild(cancel);
    promoEl.hidden = false;
    promoEl.querySelector('.promo-btn').focus();
  }

  function hidePromo() {
    promoEl.hidden = true;
    promoEl.textContent = '';
    S.pending = null;
  }

  /* ---------- arrastar e soltar ---------- */

  function squareAt(x, y) {
    var el = document.elementFromPoint(x, y);
    var b = el && el.closest ? el.closest('.sq') : null;
    return b ? parseInt(b.dataset.sq, 10) : -1;
  }

  boardEl.addEventListener('pointerdown', function (ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    var sq = squareAt(ev.clientX, ev.clientY);
    if (sq < 0) return;
    var wasSelected = S.sel === sq;
    ev.preventDefault();
    if (press(sq)) {
      S.drag = { from: sq, x: ev.clientX, y: ev.clientY, moved: false, ghost: null, wasSelected: wasSelected };
      document.addEventListener('pointermove', onDragMove);
      document.addEventListener('pointerup', onDragEnd);
      document.addEventListener('pointercancel', onDragCancel);
    }
  });

  function onDragMove(ev) {
    var d = S.drag;
    if (!d) return;
    if (!d.moved) {
      if (Math.abs(ev.clientX - d.x) + Math.abs(ev.clientY - d.y) < 6) return;
      d.moved = true;
      var src = boardEl.querySelector('.sq[data-sq="' + d.from + '"] .pc');
      if (src) {
        var size = src.getBoundingClientRect().width;
        d.ghost = src.cloneNode(true);
        d.ghost.setAttribute('class', src.getAttribute('class') + ' ghost');
        d.ghost.style.width = size + 'px';
        d.ghost.style.height = size + 'px';
        document.body.appendChild(d.ghost);
        src.style.opacity = '0.25';
      }
    }
    if (d.ghost) {
      var w = parseFloat(d.ghost.style.width);
      d.ghost.style.left = ev.clientX - w / 2 + 'px';
      d.ghost.style.top = ev.clientY - w / 2 + 'px';
    }
  }

  function endDrag() {
    document.removeEventListener('pointermove', onDragMove);
    document.removeEventListener('pointerup', onDragEnd);
    document.removeEventListener('pointercancel', onDragCancel);
    if (S.drag && S.drag.ghost && S.drag.ghost.parentNode) S.drag.ghost.parentNode.removeChild(S.drag.ghost);
    var d = S.drag;
    S.drag = null;
    return d;
  }

  function onDragEnd(ev) {
    var d = endDrag();
    if (!d) return;
    if (d.moved) {
      var to = squareAt(ev.clientX, ev.clientY);
      if (to >= 0 && to !== d.from && isTarget(to)) attempt(d.from, to);
      else render();
    } else if (d.wasSelected) {
      clearSel();
      render();
    }
  }

  function onDragCancel() {
    var d = endDrag();
    if (d && d.moved) render();
  }

  // teclado: Enter ou espaço num botão da casa
  boardEl.addEventListener('click', function (ev) {
    if (ev.detail !== 0) return;
    var b = ev.target.closest('.sq');
    if (!b) return;
    var sq = parseInt(b.dataset.sq, 10);
    var wasSelected = S.sel === sq;
    if (press(sq) && wasSelected) { clearSel(); render(); }
    var again = boardEl.querySelector('.sq[data-sq="' + sq + '"]');
    if (again) again.focus();
  });

  /* ---------- jogar um lance ---------- */

  function describe(m, piece, capture) {
    var from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
    var t = Math.abs(piece);
    if (t === E.PIECE.K && Math.abs(to - from) === 2) return to > from ? 'O-O' : 'O-O-O';
    return E.sqName(from) + (capture ? 'x' : '-') + E.sqName(to) + (promo ? '=' + 'PNBRQK'.charAt(promo - 1) : '');
  }

  function repetitions() {
    var key = S.keys[S.keys.length - 1], n = 0, i;
    for (i = 0; i < S.keys.length; i++) if (S.keys[i] === key) n++;
    return n;
  }

  function pieceElAnimate() {
    return typeof window.matchMedia !== 'function' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function play(m) {
    var from = m & 63, to = (m >> 6) & 63;
    var piece = pos.b[from], color = pos.turn;
    var isEp = Math.abs(piece) === E.PIECE.P && !pos.b[to] && (from & 7) !== (to & 7);
    var capture = !!pos.b[to] || isEp;
    var text = describe(m, piece, capture);
    var fenBefore = pos.fen();
    var fromEl = boardEl.querySelector('.sq[data-sq="' + from + '"]');
    var toEl = boardEl.querySelector('.sq[data-sq="' + to + '"]');
    var capSq = isEp ? ((from & 56) | (to & 7)) : to;
    var capPiece = capture ? pos.b[capSq] : 0;
    var capEl = capture ? boardEl.querySelector('.sq[data-sq="' + capSq + '"]') : null;
    var capRect = capEl ? capEl.getBoundingClientRect() : null;
    var fromRect = fromEl ? fromEl.getBoundingClientRect() : null;
    var toRect = toEl ? toEl.getBoundingClientRect() : null;

    pos.make(m);
    S.keys.push(pos.key());
    var st = E.gameStatus(pos, repetitions());
    if (st.over && st.reason === 'checkmate') text += '#';
    else if (st.check) text += '+';

    var plyObj = { m: m, text: text, fenBefore: fenBefore, color: color, cls: null };
    S.plies.push(plyObj);
    S.last = { from: from, to: to };
    clearSel();
    S.overReason = st.over ? st.reason : '';
    render();
    renderMoves();
    soundMove(capture);
    if (capture) shatter(capRect, capPiece);
    rateMove(plyObj);
    if (fromRect && toRect && pieceElAnimate()) {
      var movedEl = boardEl.querySelector('.sq[data-sq="' + to + '"] .pc');
      if (movedEl && movedEl.animate) {
        var dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
        var dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
        movedEl.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
          { transform: 'translate(0,0)' }
        ], { duration: 190, easing: 'ease-out' });
      }
    }

    if (ONLINE && !applyingRemote && YCO) YCO.sendMove(m);
    if (st.over) { finish(st); return; }
    if (st.check) log('*** Xeque!');
    refreshStatus();
    if (!ONLINE && pos.turn !== S.player) botMove();

  }

  /* ---------- partículas da captura ---------- */

  // A peça comida "quebra": círculos saem em todas as direções, mais um anel de impacto.
  function shatter(rect, piece) {
    if (!rect || !piece || !pieceElAnimate() || !document.body.animate) return;
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, size = rect.width;
    var palette = piece > 0
      ? ['#ffffff', '#efe8fb', '#cdbbee', '#a98be0']
      : ['#20153a', '#3a2a63', '#6d4bb0', '#8e6ad6'];
    var sparks = ['#f8c60f', '#ff7ad9'];
    var i;

    function dot(diam, color) {
      var d = document.createElement('span');
      d.className = 'fx-dot';
      d.style.width = d.style.height = diam + 'px';
      d.style.left = cx - diam / 2 + 'px';
      d.style.top = cy - diam / 2 + 'px';
      d.style.background = color;
      document.body.appendChild(d);
      return d;
    }

    var ring = document.createElement('span');
    ring.className = 'fx-ring';
    ring.style.width = ring.style.height = size * 0.8 + 'px';
    ring.style.left = cx - size * 0.4 + 'px';
    ring.style.top = cy - size * 0.4 + 'px';
    document.body.appendChild(ring);
    ring.animate([
      { transform: 'scale(.4)', opacity: 0.9 },
      { transform: 'scale(1.9)', opacity: 0 }
    ], { duration: 420, easing: 'ease-out' }).onfinish = function () { ring.remove(); };

    var n = 18;
    for (i = 0; i < n; i++) {
      var big = i % 3 === 0;
      var diam = size * (big ? 0.17 + Math.random() * 0.08 : 0.07 + Math.random() * 0.06);
      var color = i % 6 === 5 ? sparks[i % 2] : palette[i % palette.length];
      var d = dot(diam, color);
      var ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      var dist = size * (0.55 + Math.random() * 0.85);
      var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
      var fall = size * (0.25 + Math.random() * 0.35);
      (function (el, x, y, g) {
        el.animate([
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          { transform: 'translate(' + x * 0.75 + 'px,' + (y * 0.75) + 'px) scale(.9)', opacity: 1, offset: 0.55 },
          { transform: 'translate(' + x + 'px,' + (y + g) + 'px) scale(.15)', opacity: 0 }
        ], { duration: 520 + Math.random() * 380, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = function () { el.remove(); };
      })(d, dx, dy, fall);
    }
  }

  /* ---------- classificação dos lances ---------- */

  var aworker = null;
  var awaiting = {};
  var aid = 0;

  function killAnalysis() {
    if (aworker) { try { aworker.terminate(); } catch (e) { /* ok */ } }
    aworker = null;
    awaiting = {};
  }

  function analyze(fen, m, cb) {
    var id = ++aid;
    function sync() {
      setTimeout(function () {
        var info = E.analyzeMove(new E.Position().setFen(fen), m, 3, 700);
        cb(info ? E.classifyMove(info) : null);
      }, 60);
    }
    if (!window.Worker) { sync(); return; }
    try {
      if (!aworker) {
        aworker = new Worker('chess-worker.js');
        aworker.onmessage = function (ev) {
          var f = awaiting[ev.data.id];
          if (f) { delete awaiting[ev.data.id]; f(ev.data.cls || null); }
        };
        aworker.onerror = function () { killAnalysis(); };
      }
      awaiting[id] = cb;
      aworker.postMessage({ id: id, type: 'analyze', fen: fen, move: m, depth: 5, timeMs: 1500 });
    } catch (e) {
      killAnalysis();
      sync();
    }
  }

  function rateMove(ply) {
    if (!$('#optRate').checked) return;
    analyze(ply.fenBefore, ply.m, function (cls) {
      if (S.plies.indexOf(ply) < 0 || !cls || !CLS[cls]) return;
      ply.cls = cls;
      renderMoves();
      if (S.plies[S.plies.length - 1] === ply) placeBadge();
      if (ply.color === S.player || ONLINE) log('*** ' + CLS[cls].sym + ' ' + CLS[cls].name + ': ' + ply.text, 'cls-' + CLS[cls].css);
      if (!resultEl.hidden) renderStats();
    });
  }

  function renderLegend() {
    var box = $('#legend');
    if (!box) return;
    box.textContent = '';
    CLS_ORDER.forEach(function (k) {
      var li = document.createElement('li');
      var tag = document.createElement('span');
      tag.className = 'mv-cls cls-' + CLS[k].css;
      tag.textContent = CLS[k].sym;
      li.appendChild(tag);
      li.appendChild(document.createTextNode(' ' + CLS[k].name));
      box.appendChild(li);
    });
  }

  // Resumo no fim da partida: quantos lances de cada tipo você fez.
  function renderStats() {
    var box = $('#resultStats');
    box.textContent = '';
    if (!$('#optRate').checked) return;
    var counts = {}, any = false;
    S.plies.forEach(function (ply) {
      if (ply.color === S.player && ply.cls) { counts[ply.cls] = (counts[ply.cls] || 0) + 1; any = true; }
    });
    if (!any) return;
    CLS_ORDER.forEach(function (k) {
      if (!counts[k]) return;
      var tag = document.createElement('span');
      tag.className = 'mv-cls cls-' + CLS[k].css;
      tag.title = CLS[k].name;
      tag.textContent = CLS[k].sym + ' ' + counts[k];
      box.appendChild(tag);
    });
  }

  /* ---------- fim de partida ---------- */

  var REASONS = {
    stalemate: 'Empate por afogamento.',
    material: 'Empate por material insuficiente.',
    fifty: 'Empate pela regra dos 50 lances.',
    repetition: 'Empate por repetição de posição.',
    agreement: 'Empate por acordo.'
  };

  function finish(st) {
    S.over = true;
    S.thinking = false;
    S.token++;
    killWorker();
    var title, text;
    if (st.reason === 'checkmate' || st.reason === 'resign') {
      var winner = st.result === 'white' ? E.WHITE : E.BLACK;
      var youWon = winner === S.player;
      title = st.reason === 'resign' ? 'Você desistiu' : 'Xeque-mate!';
      text = youWon ? 'Você venceu!' : (ONLINE ? 'Seu oponente venceu.' : 'Core Bot venceu.');
    } else {
      title = 'Empate';
      text = REASONS[st.reason] || 'A partida terminou empatada.';
    }
    $('#resultTitle').textContent = title;
    $('#resultText').textContent = text;
    var outcome = 'res-draw';
    if (st.reason === 'checkmate' || st.reason === 'resign') outcome = (st.result === 'white' ? E.WHITE : E.BLACK) === S.player ? 'res-win' : 'res-lose';
    resultEl.className = 'result ' + outcome;
    renderStats();
    resultEl.hidden = false;
    setStatus(title + ' ' + text);
    footEl.textContent = 'Partida encerrada';
    log('*** ' + title + ' ' + text);
    soundEnd();
  }

  /* ---------- bot ---------- */

  var worker = null;
  var waiting = {};

  function killWorker() {
    if (worker) { try { worker.terminate(); } catch (e) { /* ok */ } }
    worker = null;
    waiting = {};
  }

  function askBot(fen, opts, id) {
    return new Promise(function (resolve) {
      function sync() {
        setTimeout(function () {
          var copy = new E.Position().setFen(fen);
          resolve(E.findBest(copy, opts));
        }, 40);
      }
      if (!window.Worker) { sync(); return; }
      try {
        if (!worker) {
          worker = new Worker('chess-worker.js');
          worker.onmessage = function (ev) {
            var cb = waiting[ev.data.id];
            if (cb) { delete waiting[ev.data.id]; cb(ev.data.move); }
          };
          worker.onerror = function () {
            var pending = waiting;
            killWorker();
            Object.keys(pending).forEach(function (k) { pending[k](undefined); });
          };
        }
        waiting[id] = function (move) {
          if (move === undefined) sync(); else resolve(move);
        };
        worker.postMessage({ id: id, fen: fen, opts: opts });
      } catch (e) {
        killWorker();
        sync();
      }
    });
  }

  function botMove() {
    if (ONLINE) return;
    S.thinking = true;
    var token = ++S.token;
    var started = Date.now();
    refreshStatus();
    askBot(pos.fen(), E.LEVELS[S.level], token).then(function (m) {
      var wait = Math.max(0, 450 - (Date.now() - started));
      setTimeout(function () {
        if (token !== S.token || S.over) return;
        S.thinking = false;
        if (m === null || m === undefined) return;
        play(m);
      }, wait);
    });
  }

  /* ---------- partida ---------- */

  function newGame() {
    S.token++;
    killWorker();
    killAnalysis();
    S.thinking = false;
    S.over = false;
    S.overReason = '';
    pos.setFen(E.START_FEN);
    S.plies = [];
    S.keys = [pos.key()];
    S.last = null;
    clearSel();
    hidePromo();
    resultEl.hidden = true;
    $('#youColor').textContent = colorName(S.player);
    $('#botColor').textContent = colorName(-S.player);
    renderCoords();
    render();
    renderMoves();
    if (ONLINE) {
      log('*** Nova partida online. Você joga de ' + colorName(S.player).toLowerCase() + '.');
    } else {
      log('*** Nova partida. Você joga de ' + colorName(S.player).toLowerCase() + ' contra o Core Bot (' + LEVEL_NAMES[S.level] + ').');
    }
    refreshStatus();
    if (ONLINE && onlineStarted && !applyingRemote && YCO) YCO.sendReset();
    if (pos.turn !== S.player) botMove();

  }

  function undo() {
    if (!S.plies.length) { log('*** Não há lances para desfazer.'); return; }
    var last = S.plies[S.plies.length - 1];
    var n = last.color === S.player ? 1 : 2;
    if (n > S.plies.length) { log('*** Não dá para desfazer o primeiro lance do bot.'); return; }
    S.token++;
    killWorker();
    S.thinking = false;
    var target = S.plies[S.plies.length - n];
    pos.setFen(target.fenBefore);
    S.plies.length -= n;
    S.keys.length -= n;
    S.over = false;
    S.overReason = '';
    var prev = S.plies[S.plies.length - 1];
    S.last = prev ? { from: prev.m & 63, to: (prev.m >> 6) & 63 } : null;
    clearSel();
    hidePromo();
    resultEl.hidden = true;
    render();
    renderMoves();
    log('*** Lance desfeito.');
    refreshStatus();
  }

  function resign() {
    if (S.over) return;
    if (!window.confirm('Desistir da partida?')) return;
    if (ONLINE && YCO) YCO.sendResign();
    finish({ over: true, reason: 'resign', result: S.player > 0 ? 'black' : 'white' });
  }

  function offerDraw() {
    if (S.over) return;
    if (S.thinking) { log('*** Espere o Core Bot jogar para oferecer empate.'); return; }
    var botColor = -S.player;
    var botAhead = E.evaluateWhite(pos) * botColor > 0;
    if (pos.full < 15) {
      log('*** Core Bot recusou o empate: a partida está só começando.');
    } else if (botAhead) {
      log('*** Core Bot recusou o empate.');
    } else {
      log('*** Core Bot aceitou o empate.');
      finish({ over: true, reason: 'agreement', result: 'draw' });
    }
  }

  /* ---------- eventos ---------- */

  $('#btnNew').addEventListener('click', newGame);
  $('#btnRematch').addEventListener('click', newGame);
  $('#btnUndo').addEventListener('click', undo);
  $('#optRate').addEventListener('change', function () {
    saveSettings();
    renderMoves();
    placeBadge();
  });
  $('#btnResign').addEventListener('click', resign);
  $('#btnDraw').addEventListener('click', offerDraw);
  $('#btnSwap').addEventListener('click', function () {
    S.player = -S.player;
    newGame();
  });
  $('#selLevel').addEventListener('change', function (ev) {
    S.level = ev.target.value;
    saveSettings();
    log('*** Dificuldade: ' + LEVEL_NAMES[S.level] + '. Vale a partir do próximo lance do bot.');
  });
  ['#optLast', '#optHints', '#optSound'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      saveSettings();
      render();
    });
  });
  $('#btnHelp').addEventListener('click', function () {
    var dialog = $('#help');
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !promoEl.hidden) { hidePromo(); clearSel(); render(); }
  });

  /* ---------- início ---------- */

  if (YCO) {
    if (ONLINE) {
      document.getElementById('applet').classList.add('online');
      YCO.hideBotControls(['btnUndo', 'btnDraw', 'btnSwap']);
      var topName = document.querySelector('.player-top .pname');
      if (topName) topName.textContent = 'Oponente';
    }
    YCO.init('chess', {
      onMove: function (m) {
        var found = null, legal = pos.legalMoves(), i;
        for (i = 0; i < legal.length; i++) if (legal[i] === m) found = legal[i];
        if (found === null) return;
        applyingRemote = true;
        try { play(found); } finally { applyingRemote = false; }
      },
      onReset: function () {
        applyingRemote = true;
        try { newGame(); } finally { applyingRemote = false; }
      },
      onResign: function () {
        finish({ over: true, reason: 'resign', result: S.player > 0 ? 'white' : 'black' });
      },
      onPresence: function (inside) {
        if (inside) log('*** Oponente conectado. Boa partida!');
        refreshStatus();
      }
    });
  }

  loadSettings();
  renderLegend();
  log('*** Bem-vindo ao Yahoo! Core Chess.');
  if (ONLINE) {
    log('*** Sala online aberta.');
  } else {
    log('*** Você entrou na mesa.');
    log('*** Core Bot entrou na mesa.');
  }
  newGame();
  onlineStarted = true;
})();
