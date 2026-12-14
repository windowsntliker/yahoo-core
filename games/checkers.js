(function () {
  'use strict';

  var RED = 1;
  var BLACK = -1;
  var DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function idx(r, c) { return r * 8 + c; }
  function rowOf(p) { return p >> 3; }
  function colOf(p) { return p & 7; }
  function inside(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function isKing(p) { return Math.abs(p) === 2; }
  function owner(p) { return p > 0 ? 1 : (p < 0 ? -1 : 0); }
  function sqName(p) { return 'abcdefgh'.charAt(colOf(p)) + (8 - rowOf(p)); }
  function clone(board) { return board.slice(); }

  function startBoard() {
    var board = new Array(64).fill(0);
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        if ((r + c) % 2 !== 1) continue;
        if (r < 3) board[idx(r, c)] = -1;
        else if (r > 4) board[idx(r, c)] = 1;
      }
    }
    return board;
  }

  function capturesFrom(board, pos, piece) {
    var results = [];
    var r = rowOf(pos);
    var c = colOf(pos);
    DIRS.forEach(function (d) {
      var mr = r + d[0];
      var mc = c + d[1];
      var lr = r + d[0] * 2;
      var lc = c + d[1] * 2;
      if (!inside(lr, lc)) return;
      var mid = idx(mr, mc);
      var land = idx(lr, lc);
      if (owner(board[mid]) === -owner(piece) && board[land] === 0) {
        var next = clone(board);
        next[pos] = 0;
        next[mid] = 0;
        next[land] = piece;
        var promoted = !isKing(piece) && ((piece > 0 && lr === 0) || (piece < 0 && lr === 7));
        if (promoted) {
          results.push({ from: pos, path: [land], captures: [mid], promotes: true });
          return;
        }
        var cont = capturesFrom(next, land, piece);
        if (cont.length) {
          cont.forEach(function (m) {
            results.push({ from: pos, path: [land].concat(m.path), captures: [mid].concat(m.captures), promotes: false });
          });
        } else {
          results.push({ from: pos, path: [land], captures: [mid], promotes: false });
        }
      }
    });
    return results;
  }

  function legalMoves(board, player) {
    var captures = [];
    var i;
    for (i = 0; i < 64; i++) {
      if (owner(board[i]) === player) {
        captures = captures.concat(capturesFrom(board, i, board[i]));
      }
    }
    if (captures.length) return captures;
    var moves = [];
    for (i = 0; i < 64; i++) {
      var piece = board[i];
      if (owner(piece) !== player) continue;
      var dirs = isKing(piece) ? DIRS : DIRS.filter(function (d) {
        return player > 0 ? d[0] < 0 : d[0] > 0;
      });
      var r = rowOf(i);
      var c = colOf(i);
      dirs.forEach(function (d) {
        var nr = r + d[0];
        var nc = c + d[1];
        if (!inside(nr, nc)) return;
        var to = idx(nr, nc);
        if (board[to] !== 0) return;
        moves.push({
          from: i,
          path: [to],
          captures: [],
          promotes: !isKing(piece) && ((player > 0 && nr === 0) || (player < 0 && nr === 7))
        });
      });
    }
    return moves;
  }

  function applyMove(board, move) {
    var next = clone(board);
    var piece = next[move.from];
    next[move.from] = 0;
    move.captures.forEach(function (cap) { next[cap] = 0; });
    var to = move.path[move.path.length - 1];
    if (move.promotes) piece = piece > 0 ? 2 : -2;
    next[to] = piece;
    return next;
  }

  function evaluate(board) {
    var score = 0;
    for (var i = 0; i < 64; i++) {
      var piece = board[i];
      if (!piece) continue;
      var r = rowOf(i);
      var c = colOf(i);
      var value = isKing(piece) ? 180 : 100;
      if (!isKing(piece)) value += (piece < 0 ? r : 7 - r) * 4;
      if (c === 3 || c === 4) value += 3;
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) value += 2;
      score += piece < 0 ? value : -value;
    }
    return score;
  }

  function search(board, depth, alpha, beta, turn) {
    if (depth === 0) return evaluate(board);
    var moves = legalMoves(board, turn);
    if (!moves.length) return turn === BLACK ? -100000 - depth : 100000 + depth;
    moves.sort(function (a, b) {
      return b.captures.length - a.captures.length || (b.promotes ? 1 : 0) - (a.promotes ? 1 : 0);
    });
    var i;
    var next;
    var value;
    if (turn === BLACK) {
      value = -Infinity;
      for (i = 0; i < moves.length; i++) {
        next = applyMove(board, moves[i]);
        value = Math.max(value, search(next, depth - 1, alpha, beta, RED));
        alpha = Math.max(alpha, value);
        if (alpha >= beta) break;
      }
      return value;
    }
    value = Infinity;
    for (i = 0; i < moves.length; i++) {
      next = applyMove(board, moves[i]);
      value = Math.min(value, search(next, depth - 1, alpha, beta, BLACK));
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value;
  }

  function bestFor(board, player, level) {
    var moves = legalMoves(board, player);
    if (!moves.length) return null;
    var depth = level === 'facil' ? 2 : (level === 'dificil' ? 6 : 4);
    if (level === 'facil' && player === BLACK && Math.random() < 0.35) {
      return moves[Math.floor(Math.random() * moves.length)];
    }
    moves.sort(function () { return Math.random() - 0.5; });
    var best = null;
    var bestScore = player === BLACK ? -Infinity : Infinity;
    moves.forEach(function (move) {
      var score = search(applyMove(board, move), depth - 1, -Infinity, Infinity, -player);
      if (player === BLACK ? score > bestScore : score < bestScore) {
        bestScore = score;
        best = move;
      }
    });
    return best;
  }

  function findBest(board, level) {
    return bestFor(board, BLACK, level);
  }

  var boardEl = document.getElementById('board');
  var statusEl = document.getElementById('status');
  var logEl = document.getElementById('log');
  var footEl = document.getElementById('appletFoot');
  var movesEl = document.getElementById('moves');
  var levelEl = document.getElementById('selLevel');
  var helpEl = document.getElementById('help');

  var board = startBoard();
  var turn = RED;
  var selected = -1;
  var busy = false;
  var over = false;
  var rounds = [];
  var line = [];

  var qp = new URLSearchParams(location.search);
  var ONLINE = qp.has('room');
  var HUMAN = ONLINE && qp.get('side') === 'guest' ? BLACK : RED;
  var applyingRemote = false;
  var onlineStarted = false;
  var YCO = window.YCOnline || null;

  function loadSettings() {
    try {
      var s = JSON.parse(localStorage.getItem('yc_checkers') || '{}');
      if (s.level) levelEl.value = s.level;
    } catch (e) {}
  }

  function saveSettings() {
    try {
      localStorage.setItem('yc_checkers', JSON.stringify({
        level: levelEl.value,
      }));
    } catch (e) {}
  }

  function moveText(move) {
    var sep = move.captures.length ? 'x' : '-';
    var parts = [sqName(move.from)].concat(move.path.map(sqName));
    return parts.join(sep) + (move.promotes ? '=Q' : '');
  }

  function addLog(text) {
    var div = document.createElement('div');
    div.textContent = text;
    logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function renderMoves() {
    movesEl.textContent = '';
    for (var i = 0; i < line.length; i += 2) {
      var tr = document.createElement('tr');
      var num = document.createElement('td');
      num.className = 'mn';
      num.textContent = String(i / 2 + 1) + '.';
      tr.appendChild(num);
      var you = document.createElement('td');
      you.textContent = line[i] || '';
      tr.appendChild(you);
      var bot = document.createElement('td');
      bot.textContent = line[i + 1] || '';
      tr.appendChild(bot);
      movesEl.appendChild(tr);
    }
  }

  function countPieces(b, player) {
    var n = 0;
    for (var i = 0; i < 64; i++) if (owner(b[i]) === player) n++;
    return n;
  }

  function render() {
    boardEl.textContent = '';
    var moves = over ? [] : legalMoves(board, turn);
    var froms = {};
    moves.forEach(function (m) { froms[m.from] = true; });
    var targets = {};
    if (selected >= 0) {
      moves.forEach(function (m) {
        if (m.from === selected) targets[m.path[m.path.length - 1]] = true;
      });
    }
    for (var i = 0; i < 64; i++) {
      var r = rowOf(i);
      var c = colOf(i);
      var sq = document.createElement('div');
      sq.className = 'ck-sq ' + (((r + c) % 2 === 1) ? 'dark' : 'light');
      sq.dataset.pos = i;
      if (froms[i] && turn === HUMAN && !over) sq.classList.add('playable');
      if (i === selected) sq.classList.add('selected');
      if (targets[i]) sq.classList.add('target');
      var piece = board[i];
      if (piece) {
        var span = document.createElement('span');
        span.className = 'ck-piece ' + (piece > 0 ? 'red' : 'black') + (isKing(piece) ? ' king' : '');
        sq.appendChild(span);
      }
      boardEl.appendChild(sq);
    }
    if (over) {
      statusEl.textContent = ONLINE
        ? (turn === HUMAN ? 'Você perdeu. Seu oponente venceu.' : 'Você venceu!')
        : (turn === RED ? 'Você perdeu. O Core Bot venceu.' : 'Você venceu!');
      footEl.textContent = 'Fim de partida';
      return;
    }
    var mustCapture = moves.length && moves[0].captures.length > 0;
    if (ONLINE) {
      statusEl.textContent = turn === HUMAN
        ? (mustCapture ? 'Sua vez — capture é obrigatório.' : 'Sua vez.')
        : 'Vez do oponente...';
    } else {
      statusEl.textContent = busy
        ? 'O Core Bot está pensando...'
        : (mustCapture ? 'Sua vez — capture é obrigatório.' : 'Sua vez.');
    }
    footEl.textContent = 'Você: ' + countPieces(board, HUMAN) + ' peças · ' + (ONLINE ? 'Oponente: ' : 'Bot: ') + countPieces(board, -HUMAN) + ' peças';
  }

  function finishIfNeeded() {
    if (over) return true;
    if (countPieces(board, RED) === 0 || legalMoves(board, RED).length === 0) {
      over = true;
      turn = RED;
      addLog(ONLINE ? (HUMAN === RED ? 'Seu oponente venceu a partida.' : 'Você venceu a partida.') : 'O Core Bot venceu a partida.');
      render();
      return true;
    }
    if (countPieces(board, BLACK) === 0 || legalMoves(board, BLACK).length === 0) {
      over = true;
      turn = BLACK;
      addLog(ONLINE ? (HUMAN === BLACK ? 'Seu oponente venceu a partida.' : 'Você venceu a partida.') : 'Você venceu a partida.');
      render();
      return true;
    }
    return false;
  }

  function rectsFor(move) {
    var toPos = move.path[move.path.length - 1];
    var fromEl = boardEl.querySelector('.ck-sq[data-pos="' + move.from + '"]');
    var toEl = boardEl.querySelector('.ck-sq[data-pos="' + toPos + '"]');
    move._fromRect = fromEl ? fromEl.getBoundingClientRect() : null;
    move._toRect = toEl ? toEl.getBoundingClientRect() : null;
  }

  function animateFrom(move) {
    if (!move._fromRect || !move._toRect) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var toPos = move.path[move.path.length - 1];
    var el = boardEl.querySelector('.ck-sq[data-pos="' + toPos + '"] .ck-piece');
    if (!el || !el.animate) return;
    var dx = (move._fromRect.left + move._fromRect.width / 2) - (move._toRect.left + move._toRect.width / 2);
    var dy = (move._fromRect.top + move._fromRect.height / 2) - (move._toRect.top + move._toRect.height / 2);
    el.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
      { transform: 'translate(0,0)' }
    ], { duration: 220, easing: 'ease-out' });
  }

  function botTurn() {
    if (ONLINE) return;
    busy = true;
    render();
    setTimeout(function () {
      var move = findBest(board, levelEl.value);
      busy = false;
      if (!move) {
        finishIfNeeded();
        return;
      }
      rectsFor(move);
      board = applyMove(board, move);
      turn = RED;
      var text = moveText(move);
      line.push(text);
      addLog('Bot: ' + text);
      renderMoves();
      render();
      animateFrom(move);
      finishIfNeeded();
    }, 350);
  }

  var drag = null;

  function chosenMove(from, to) {
    var found = null;
    legalMoves(board, HUMAN).forEach(function (m) {
      if (m.from === from && m.path[m.path.length - 1] === to) found = m;
    });
    return found;
  }

  function playHuman(move) {
    rectsFor(move);
    rounds.push(clone(board));
    board = applyMove(board, move);
    turn = -HUMAN;
    selected = -1;
    var text = moveText(move);
    line.push(text);
    addLog('Você: ' + text);
    renderMoves();
    render();
    animateFrom(move);
    if (ONLINE && !applyingRemote && YCO) {
      YCO.sendMove({ from: move.from, path: move.path, captures: move.captures, promotes: move.promotes });
    }
    if (!finishIfNeeded() && !ONLINE) botTurn();
  }

  function applyRemoteMove(data) {
    if (!data || over) return;
    var found = null;
    legalMoves(board, turn).forEach(function (m) {
      if (
        m.from === data.from &&
        JSON.stringify(m.path) === JSON.stringify(data.path) &&
        m.captures.length === (data.captures || []).length
      ) {
        found = m;
      }
    });
    if (!found) return;
    applyingRemote = true;
    rectsFor(found);
    rounds.push(clone(board));
    board = applyMove(board, found);
    turn = HUMAN;
    selected = -1;
    var text = moveText(found);
    line.push(text);
    addLog('Oponente: ' + text);
    renderMoves();
    render();
    animateFrom(found);
    applyingRemote = false;
    finishIfNeeded();
  }

  function press(pos) {
    if (busy || over || turn !== HUMAN) return false;
    if (ONLINE && YCO && !YCO.opponentIn()) return false;
    if (selected >= 0 && pos !== selected) {
      var move = chosenMove(selected, pos);
      if (move) {
        playHuman(move);
        return false;
      }
    }
    var movable = legalMoves(board, HUMAN).some(function (m) { return m.from === pos; });
    if (movable) {
      selected = pos;
      render();
      return true;
    }
    if (selected >= 0) {
      selected = -1;
      render();
    }
    return false;
  }

  function squareAt(x, y) {
    var el = document.elementFromPoint(x, y);
    var sq = el && el.closest ? el.closest('.ck-sq') : null;
    return sq ? Number(sq.dataset.pos) : -1;
  }

  boardEl.addEventListener('pointerdown', function (ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    var pos = squareAt(ev.clientX, ev.clientY);
    if (pos < 0) return;
    var wasSelected = selected === pos;
    ev.preventDefault();
    if (press(pos)) {
      drag = { from: pos, x: ev.clientX, y: ev.clientY, moved: false, ghost: null, wasSelected: wasSelected };
      document.addEventListener('pointermove', onDragMove);
      document.addEventListener('pointerup', onDragEnd);
      document.addEventListener('pointercancel', onDragCancel);
    }
  });

  function onDragMove(ev) {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) < 6) return;
      drag.moved = true;
      var src = boardEl.querySelector('.ck-sq[data-pos="' + drag.from + '"] .ck-piece');
      if (src) {
        var size = src.getBoundingClientRect().width;
        drag.ghost = src.cloneNode(true);
        drag.ghost.setAttribute('class', src.getAttribute('class') + ' ghost');
        drag.ghost.style.width = size + 'px';
        drag.ghost.style.height = size + 'px';
        document.body.appendChild(drag.ghost);
        src.style.opacity = '0.25';
      }
    }
    if (drag.ghost) {
      var w = parseFloat(drag.ghost.style.width);
      drag.ghost.style.left = ev.clientX - w / 2 + 'px';
      drag.ghost.style.top = ev.clientY - w / 2 + 'px';
    }
  }

  function endDrag() {
    document.removeEventListener('pointermove', onDragMove);
    document.removeEventListener('pointerup', onDragEnd);
    document.removeEventListener('pointercancel', onDragCancel);
    if (drag && drag.ghost && drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
    var d = drag;
    drag = null;
    return d;
  }

  function onDragEnd(ev) {
    var d = endDrag();
    if (!d) return;
    if (d.moved) {
      var to = squareAt(ev.clientX, ev.clientY);
      var move = to >= 0 && to !== d.from ? chosenMove(d.from, to) : null;
      if (move) playHuman(move);
      else render();
    } else if (d.wasSelected) {
      selected = -1;
      render();
    }
  }

  function onDragCancel() {
    var d = endDrag();
    if (d && d.moved) render();
  }

  function resetGame() {
    board = startBoard();
    turn = RED;
    selected = -1;
    busy = false;
    over = false;
    rounds = [];
    line = [];
    addLog(ONLINE ? 'Nova partida online.' : 'Nova partida. Você joga de vermelhas.');
    renderMoves();
    render();
  }

  document.getElementById('btnNew').addEventListener('click', function () {
    resetGame();
    if (ONLINE && onlineStarted && !applyingRemote && YCO) YCO.sendReset();
  });

  document.getElementById('btnUndo').addEventListener('click', function () {
    if (busy || !rounds.length) return;
    board = rounds.pop();
    turn = RED;
    selected = -1;
    over = false;
    line = line.slice(0, Math.max(0, line.length - 2));
    addLog('Lance desfeito.');
    renderMoves();
    render();
  });

  levelEl.addEventListener('change', saveSettings);
  document.getElementById('btnHelp').addEventListener('click', function () {
    if (typeof helpEl.showModal === 'function') helpEl.showModal();
  });

  if (YCO) {
    if (ONLINE) {
      document.getElementById('applet').classList.add('online');
      YCO.hideBotControls(['btnUndo']);
      var topName = document.querySelector('.player-top .pname');
      if (topName) topName.textContent = 'Oponente';
      document.getElementById('youColor').textContent = HUMAN === RED ? 'Vermelhas' : 'Pretas';
      document.getElementById('botColor').textContent = HUMAN === RED ? 'Pretas' : 'Vermelhas';
      var moveHeads = document.querySelectorAll('.moves th');
      if (moveHeads[2]) moveHeads[2].textContent = 'Oponente';
    }
    YCO.init('checkers', {
      onMove: applyRemoteMove,
      onReset: function () {
        applyingRemote = true;
        try { resetGame(); } finally { applyingRemote = false; }
      },
      onPresence: function (inside) {
        if (inside) addLog('Oponente conectado. Boa partida!');
        render();
      }
    });
  }

  loadSettings();
  if (!ONLINE) addLog('Nova partida. Você joga de vermelhas.');
  else addLog('Nova partida online.');
  renderMoves();
  render();
  onlineStarted = true;
})();
