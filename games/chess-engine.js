/* Yahoo! Core Chess: motor de xadrez com regras completas e bot.
 *
 * Regras: roque, en passant, promoção, xeque, xeque-mate, afogamento,
 * regra dos 50 lances, repetição tripla e material insuficiente.
 *
 * Tabuleiro: 64 casas, índice = linha * 8 + coluna. Linha 0 é a fileira 8
 * (lado das pretas), coluna 0 é a coluna "a".
 * Peças: números com sinal. Brancas positivas, pretas negativas.
 * 1 peão, 2 cavalo, 3 bispo, 4 torre, 5 dama, 6 rei.
 * Lance: inteiro = de | (para << 6) | (promoção << 12).
 */
(function (root) {
  'use strict';

  var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  var WHITE = 1, BLACK = -1;
  var CR_WK = 1, CR_WQ = 2, CR_BK = 4, CR_BQ = 8;
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var VALUE = [0, 100, 320, 330, 500, 900, 20000];
  var MATE = 30000;
  var INF = 32000;

  function ci(color) { return color > 0 ? 0 : 1; }
  function absPiece(p) { return p < 0 ? -p : p; }
  function sqName(s) { return 'abcdefgh'.charAt(s & 7) + (8 - (s >> 3)); }
  function parseSq(name) { return (8 - parseInt(name.charAt(1), 10)) * 8 + (name.charCodeAt(0) - 97); }

  /* ---------- tabelas de movimento ---------- */
  var KNIGHT_T = [];
  var KING_T = [];
  var RAYS = []; // 0..3 torre (cima, baixo, esquerda, direita), 4..7 bispo
  (function () {
    var kn = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    var kg = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (var s = 0; s < 64; s++) {
      var r = s >> 3, f = s & 7, i, nr, nf;
      KNIGHT_T[s] = [];
      KING_T[s] = [];
      RAYS[s] = [];
      for (i = 0; i < 8; i++) {
        nr = r + kn[i][0]; nf = f + kn[i][1];
        if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) KNIGHT_T[s].push(nr * 8 + nf);
        nr = r + kg[i][0]; nf = f + kg[i][1];
        if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) KING_T[s].push(nr * 8 + nf);
        var ray = [];
        nr = r + dirs[i][0]; nf = f + dirs[i][1];
        while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
          ray.push(nr * 8 + nf);
          nr += dirs[i][0]; nf += dirs[i][1];
        }
        RAYS[s].push(ray);
      }
    }
  })();

  var CASTLE_MASK = [];
  (function () {
    for (var s = 0; s < 64; s++) CASTLE_MASK[s] = 15;
    CASTLE_MASK[60] = 15 & ~(CR_WK | CR_WQ);
    CASTLE_MASK[63] = 15 & ~CR_WK;
    CASTLE_MASK[56] = 15 & ~CR_WQ;
    CASTLE_MASK[4] = 15 & ~(CR_BK | CR_BQ);
    CASTLE_MASK[7] = 15 & ~CR_BK;
    CASTLE_MASK[0] = 15 & ~CR_BQ;
  })();

  /* ---------- posição ---------- */
  function Position() {
    this.b = new Int8Array(64);
    this.turn = WHITE;
    this.castle = 0;
    this.ep = -1;
    this.half = 0;
    this.full = 1;
    this.ksq = [60, 4];
    this.undo = [];
  }

  Position.prototype.setFen = function (fen) {
    var parts = String(fen || START_FEN).trim().split(/\s+/);
    var rows = parts[0].split('/');
    var b = this.b;
    var r, f, i, ch, t;
    for (i = 0; i < 64; i++) b[i] = 0;
    for (r = 0; r < 8; r++) {
      f = 0;
      for (i = 0; i < rows[r].length; i++) {
        ch = rows[r].charAt(i);
        if (ch >= '1' && ch <= '8') {
          f += parseInt(ch, 10);
        } else {
          t = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1;
          b[r * 8 + f] = ch === ch.toLowerCase() ? -t : t;
          if (t === K) this.ksq[ch === ch.toLowerCase() ? 1 : 0] = r * 8 + f;
          f++;
        }
      }
    }
    this.turn = parts[1] === 'b' ? BLACK : WHITE;
    this.castle = 0;
    var c = parts[2] || '-';
    if (c.indexOf('K') >= 0) this.castle |= CR_WK;
    if (c.indexOf('Q') >= 0) this.castle |= CR_WQ;
    if (c.indexOf('k') >= 0) this.castle |= CR_BK;
    if (c.indexOf('q') >= 0) this.castle |= CR_BQ;
    this.ep = parts[3] && parts[3] !== '-' ? parseSq(parts[3]) : -1;
    this.half = parseInt(parts[4], 10) || 0;
    this.full = parseInt(parts[5], 10) || 1;
    this.undo = [];
    return this;
  };

  Position.prototype.fen = function () {
    var b = this.b, out = [], r, f, empty, p, row, letter;
    for (r = 0; r < 8; r++) {
      row = '';
      empty = 0;
      for (f = 0; f < 8; f++) {
        p = b[r * 8 + f];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        letter = 'pnbrqk'.charAt(absPiece(p) - 1);
        row += p > 0 ? letter.toUpperCase() : letter;
      }
      if (empty) row += empty;
      out.push(row);
    }
    var cr = (this.castle & CR_WK ? 'K' : '') + (this.castle & CR_WQ ? 'Q' : '') +
      (this.castle & CR_BK ? 'k' : '') + (this.castle & CR_BQ ? 'q' : '');
    return out.join('/') + ' ' + (this.turn > 0 ? 'w' : 'b') + ' ' + (cr || '-') + ' ' +
      (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
  };

  // Chave da posição para repetição (sem os contadores).
  Position.prototype.key = function () {
    return this.fen().split(' ').slice(0, 4).join(' ');
  };

  Position.prototype.attacked = function (sq, by) {
    var b = this.b, r = sq >> 3, f = sq & 7, i, p, t, d, ray;
    var pr = by > 0 ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      if (f > 0 && b[pr * 8 + f - 1] === by * P) return true;
      if (f < 7 && b[pr * 8 + f + 1] === by * P) return true;
    }
    var kt = KNIGHT_T[sq];
    for (i = 0; i < kt.length; i++) if (b[kt[i]] === by * N) return true;
    var kg = KING_T[sq];
    for (i = 0; i < kg.length; i++) if (b[kg[i]] === by * K) return true;
    var rays = RAYS[sq];
    for (d = 0; d < 8; d++) {
      ray = rays[d];
      for (i = 0; i < ray.length; i++) {
        p = b[ray[i]];
        if (!p) continue;
        if (p * by > 0) {
          t = absPiece(p);
          if (t === Q || (d < 4 ? t === R : t === B)) return true;
        }
        break;
      }
    }
    return false;
  };

  Position.prototype.inCheck = function () {
    return this.attacked(this.ksq[ci(this.turn)], -this.turn);
  };

  function addPromos(moves, from, to) {
    moves.push(from | (to << 6) | (Q << 12));
    moves.push(from | (to << 6) | (N << 12));
    moves.push(from | (to << 6) | (R << 12));
    moves.push(from | (to << 6) | (B << 12));
  }

  // Lances pseudo-legais (podem deixar o rei em xeque). capsOnly: só capturas e promoções.
  Position.prototype.pseudo = function (capsOnly) {
    var b = this.b, us = this.turn, moves = [];
    var from, p, t, r, f, i, to, target, ray, d, dStart, dEnd, nf, df, kt, kg;
    for (from = 0; from < 64; from++) {
      p = b[from];
      if (!p || (p > 0) !== (us > 0)) continue;
      t = absPiece(p);
      r = from >> 3;
      f = from & 7;
      if (t === P) {
        var dr = us > 0 ? -1 : 1;
        var startR = us > 0 ? 6 : 1;
        var promoR = us > 0 ? 0 : 7;
        var r1 = r + dr;
        if (r1 < 0 || r1 > 7) continue;
        to = r1 * 8 + f;
        if (!b[to]) {
          if (r1 === promoR) {
            addPromos(moves, from, to);
          } else if (!capsOnly) {
            moves.push(from | (to << 6));
            if (r === startR && !b[to + dr * 8]) moves.push(from | ((to + dr * 8) << 6));
          }
        }
        for (df = -1; df <= 1; df += 2) {
          nf = f + df;
          if (nf < 0 || nf > 7) continue;
          to = r1 * 8 + nf;
          target = b[to];
          if (target && (target > 0) !== (us > 0)) {
            if (r1 === promoR) addPromos(moves, from, to);
            else moves.push(from | (to << 6));
          } else if (!target && to === this.ep) {
            moves.push(from | (to << 6));
          }
        }
      } else if (t === N || t === K) {
        var list = t === N ? KNIGHT_T[from] : KING_T[from];
        for (i = 0; i < list.length; i++) {
          to = list[i];
          target = b[to];
          if (!target) {
            if (!capsOnly) moves.push(from | (to << 6));
          } else if ((target > 0) !== (us > 0)) {
            moves.push(from | (to << 6));
          }
        }
        if (t === K && !capsOnly) this.castleMoves(moves, from, us);
      } else {
        dStart = t === B ? 4 : 0;
        dEnd = t === R ? 4 : 8;
        for (d = dStart; d < dEnd; d++) {
          ray = RAYS[from][d];
          for (i = 0; i < ray.length; i++) {
            to = ray[i];
            target = b[to];
            if (!target) {
              if (!capsOnly) moves.push(from | (to << 6));
            } else {
              if ((target > 0) !== (us > 0)) moves.push(from | (to << 6));
              break;
            }
          }
        }
      }
    }
    return moves;
  };

  Position.prototype.castleMoves = function (moves, from, us) {
    var b = this.b, them = -us;
    var home = us > 0 ? 60 : 4;
    if (from !== home) return;
    var kRight = us > 0 ? CR_WK : CR_BK;
    var qRight = us > 0 ? CR_WQ : CR_BQ;
    if (!(this.castle & (kRight | qRight))) return;
    if (this.attacked(home, them)) return;
    if ((this.castle & kRight) && b[home + 3] === us * R && !b[home + 1] && !b[home + 2] &&
        !this.attacked(home + 1, them) && !this.attacked(home + 2, them)) {
      moves.push(home | ((home + 2) << 6));
    }
    if ((this.castle & qRight) && b[home - 4] === us * R && !b[home - 1] && !b[home - 2] && !b[home - 3] &&
        !this.attacked(home - 1, them) && !this.attacked(home - 2, them)) {
      moves.push(home | ((home - 2) << 6));
    }
  };

  Position.prototype.make = function (m) {
    var b = this.b;
    var from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
    var p = b[from], us = this.turn, t = absPiece(p);
    var cap = b[to];
    var isEp = t === P && to === this.ep && !cap && (from & 7) !== (to & 7);
    if (isEp) {
      var epSq = (from >> 3) * 8 + (to & 7);
      cap = b[epSq];
      b[epSq] = 0;
    }
    this.undo.push(m, cap, this.castle, this.ep, this.half);
    b[to] = promo ? us * promo : p;
    b[from] = 0;
    if (t === K) {
      this.ksq[ci(us)] = to;
      if (to - from === 2) { b[to - 1] = b[to + 1]; b[to + 1] = 0; }
      else if (from - to === 2) { b[to + 1] = b[to - 2]; b[to - 2] = 0; }
    }
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = (t === P && (to - from === 16 || from - to === 16)) ? (from + to) >> 1 : -1;
    this.half = (t === P || cap) ? 0 : this.half + 1;
    if (us < 0) this.full++;
    this.turn = -us;
  };

  Position.prototype.unmake = function () {
    var u = this.undo;
    var half = u.pop(), ep = u.pop(), castle = u.pop(), cap = u.pop(), m = u.pop();
    var from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
    var b = this.b, us = -this.turn;
    this.turn = us;
    if (us < 0) this.full--;
    var p = promo ? us * P : b[to];
    var t = absPiece(p);
    b[from] = p;
    if (t === P && to === ep && (from & 7) !== (to & 7) && ep >= 0) {
      b[to] = 0;
      b[(from >> 3) * 8 + (to & 7)] = cap;
    } else {
      b[to] = cap;
    }
    if (t === K) {
      this.ksq[ci(us)] = from;
      if (to - from === 2) { b[to + 1] = b[to - 1]; b[to - 1] = 0; }
      else if (from - to === 2) { b[to - 2] = b[to + 1]; b[to + 1] = 0; }
    }
    this.castle = castle;
    this.ep = ep;
    this.half = half;
  };

  Position.prototype.legalMoves = function () {
    var pseudo = this.pseudo(false), out = [], us = this.turn, i;
    for (i = 0; i < pseudo.length; i++) {
      this.make(pseudo[i]);
      if (!this.attacked(this.ksq[ci(us)], -us)) out.push(pseudo[i]);
      this.unmake();
    }
    return out;
  };

  /* ---------- fim de jogo ---------- */
  function insufficientMaterial(pos) {
    var b = pos.b, minors = [], i, p, t;
    for (i = 0; i < 64; i++) {
      p = b[i];
      if (!p) continue;
      t = absPiece(p);
      if (t === K) continue;
      if (t === P || t === R || t === Q) return false;
      minors.push({ t: t, color: ((i >> 3) + (i & 7)) & 1 });
    }
    if (minors.length <= 1) return true;
    // só bispos, todos na mesma cor de casa
    for (i = 0; i < minors.length; i++) {
      if (minors[i].t !== B || minors[i].color !== minors[0].color) return false;
    }
    return true;
  }

  // reps: quantas vezes a posição atual já apareceu (contando esta).
  function gameStatus(pos, reps) {
    var moves = pos.legalMoves();
    if (!moves.length) {
      return pos.inCheck()
        ? { over: true, result: pos.turn > 0 ? 'black' : 'white', reason: 'checkmate' }
        : { over: true, result: 'draw', reason: 'stalemate' };
    }
    if (insufficientMaterial(pos)) return { over: true, result: 'draw', reason: 'material' };
    if (pos.half >= 100) return { over: true, result: 'draw', reason: 'fifty' };
    if (reps >= 3) return { over: true, result: 'draw', reason: 'repetition' };
    return { over: false, check: pos.inCheck() };
  }

  /* ---------- avaliação ---------- */
  var PST = {};
  PST[P] = [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0
  ];
  PST[N] = [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50
  ];
  PST[B] = [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20
  ];
  PST[R] = [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0
  ];
  PST[Q] = [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20
  ];
  var KING_MID = [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20
  ];
  var KING_END = [
    -50, -40, -30, -20, -20, -30, -40, -50,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -50, -30, -30, -30, -30, -30, -30, -50
  ];

  // Pontuação do ponto de vista das brancas (positivo = brancas melhor).
  function evaluateWhite(pos) {
    var b = pos.b, score = 0, nonPawn = 0, i, p, t, idx, wB = 0, bB = 0;
    for (i = 0; i < 64; i++) {
      p = b[i];
      if (!p) continue;
      t = absPiece(p);
      if (t === K) continue;
      if (t !== P) nonPawn += VALUE[t];
      if (p > 0) {
        score += VALUE[t] + PST[t][i];
        if (t === B) wB++;
      } else {
        idx = ((7 - (i >> 3)) << 3) + (i & 7);
        score -= VALUE[t] + PST[t][idx];
        if (t === B) bB++;
      }
    }
    if (wB >= 2) score += 30;
    if (bB >= 2) score -= 30;
    var table = nonPawn <= 2800 ? KING_END : KING_MID;
    score += table[pos.ksq[0]];
    score -= table[((7 - (pos.ksq[1] >> 3)) << 3) + (pos.ksq[1] & 7)];
    return score;
  }

  function evaluate(pos) {
    return pos.turn * evaluateWhite(pos);
  }

  // Só material (sem tabelas de posição), do ponto de vista de quem joga. Usado para achar sacrifícios.
  function materialEval(pos) {
    var s = 0, i, p;
    for (i = 0; i < 64; i++) {
      p = pos.b[i];
      if (!p) continue;
      var t = absPiece(p);
      if (t === K) continue;
      s += p > 0 ? VALUE[t] : -VALUE[t];
    }
    return pos.turn * s;
  }

  /* ---------- busca ---------- */
  function scoreMove(pos, m, ply, ctx, pvMove) {
    if (m === pvMove) return 1000000;
    var b = pos.b, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7;
    var victim = absPiece(b[to]);
    var piece = absPiece(b[from]);
    var s = 0;
    if (!victim && piece === P && (from & 7) !== (to & 7)) victim = P; // en passant
    if (victim) s = 100000 + VALUE[victim] * 10 - piece;
    if (promo) s += 90000 + VALUE[promo];
    if (!victim && !promo) {
      var k = ctx.killers[ply];
      if (k) {
        if (k[0] === m) s = 80000;
        else if (k[1] === m) s = 70000;
      }
    }
    return s;
  }

  function sortMoves(pos, moves, ply, ctx, pvMove) {
    var scores = [], i, j, best, tmp;
    for (i = 0; i < moves.length; i++) scores.push(scoreMove(pos, moves[i], ply, ctx, pvMove));
    // seleção parcial: aqui ordenamos de uma vez, com as listas pequenas
    for (i = 0; i < moves.length - 1; i++) {
      best = i;
      for (j = i + 1; j < moves.length; j++) if (scores[j] > scores[best]) best = j;
      if (best !== i) {
        tmp = moves[i]; moves[i] = moves[best]; moves[best] = tmp;
        tmp = scores[i]; scores[i] = scores[best]; scores[best] = tmp;
      }
    }
    return moves;
  }

  function quiesce(pos, alpha, beta, ply, ctx) {
    if ((ctx.nodes++ & 2047) === 0 && Date.now() > ctx.deadline) ctx.stop = true;
    if (ctx.stop) return 0;
    var stand = ctx.mat ? materialEval(pos) : evaluate(pos);
    if (ply >= 64) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    var moves = sortMoves(pos, pos.pseudo(true), ply, ctx, 0);
    var us = pos.turn, i, score;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      if (pos.attacked(pos.ksq[ci(us)], -us)) { pos.unmake(); continue; }
      score = -quiesce(pos, -beta, -alpha, ply + 1, ctx);
      pos.unmake();
      if (ctx.stop) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(pos, depth, alpha, beta, ply, ctx) {
    if ((ctx.nodes++ & 2047) === 0 && Date.now() > ctx.deadline) ctx.stop = true;
    if (ctx.stop) return 0;
    if (ply > 0 && pos.half >= 100) return 0;
    var us = pos.turn;
    var inChk = pos.attacked(pos.ksq[ci(us)], -us);
    if (inChk && ply < 40) depth++;
    if (depth <= 0) return quiesce(pos, alpha, beta, ply, ctx);

    var moves = sortMoves(pos, pos.pseudo(false), ply, ctx, 0);
    var legal = 0, best = -INF, i, m, score, quiet;
    for (i = 0; i < moves.length; i++) {
      m = moves[i];
      quiet = !pos.b[(m >> 6) & 63] && !((m >> 12) & 7);
      pos.make(m);
      if (pos.attacked(pos.ksq[ci(us)], -us)) { pos.unmake(); continue; }
      legal++;
      score = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, ctx);
      pos.unmake();
      if (ctx.stop) return 0;
      if (score > best) best = score;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (quiet) {
            var k = ctx.killers[ply] || (ctx.killers[ply] = [0, 0]);
            if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
          }
          break;
        }
      }
    }
    if (!legal) return inChk ? -MATE + ply : 0;
    return best;
  }

  // Níveis do bot. noise: erro aleatório (em centipeões) somado a cada lance na raiz.
  // Mais fáceis que antes, como nos apps de xadrez comuns: iniciante erra muito, difícil ainda joga bem.
  var LEVELS = {
    iniciante: { depth: 1, timeMs: 800, noise: 550 },
    facil: { depth: 2, timeMs: 1200, noise: 300 },
    medio: { depth: 2, timeMs: 1500, noise: 110 },
    dificil: { depth: 4, timeMs: 1500, noise: 0 }
  };

  // Melhor lance para o lado a jogar. Devolve inteiro ou null se não há lances.
  /* ---------- análise de um lance jogado (classificação) ---------- */

  // Probabilidade de vitória (0 a 100) para uma nota em centipeões. Mate vale quase 100.
  function winPct(cp) {
    if (cp > 1500) cp = 1500;
    if (cp < -1500) cp = -1500;
    return 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
  }

  // Compara o lance jogado com o melhor lance da posição. Notas do ponto de vista de quem jogou.
  function analyzeMove(pos, played, depth, timeMs) {
    var root = pos.legalMoves();
    var info = { only: root.length === 1, played: played, best: played, bestScore: 0, playedScore: 0, baseline: 0, sacrifice: 0, depth: 0 };
    if (root.indexOf(played) < 0) return null;

    info.baseline = evaluate(pos); // nota "parada" da posição, sem olhar capturas: serve para notar táticas

    // sacrifício: material depois das trocas, antes e depois do lance
    var mctx = { nodes: 0, stop: false, deadline: Date.now() + 5000, killers: [], mat: true };
    var matBefore = quiesce(pos, -INF, INF, 0, mctx);
    var us = pos.turn;
    pos.make(played);
    var matAfter = -quiesce(pos, -INF, INF, 1, mctx);
    pos.unmake();
    info.sacrifice = matBefore - matAfter;

    if (info.only) { info.bestScore = info.playedScore = info.baseline; return info; }

    var d, i, m, score, got = false;
    var ctx = { nodes: 0, stop: false, deadline: Date.now() + (timeMs || 2000), killers: [] };
    for (d = 1; d <= (depth || 3); d++) {
      var res = { best: played, bestScore: 0, playedScore: 0 };
      pos.make(played);
      res.playedScore = -negamax(pos, d - 1, -INF, INF, 1, ctx);
      pos.unmake();
      if (ctx.stop) break;
      res.bestScore = res.playedScore;
      var alpha = res.playedScore, others = root.slice();
      sortMoves(pos, others, 0, ctx, 0);
      for (i = 0; i < others.length; i++) {
        m = others[i];
        if (m === played) continue;
        pos.make(m);
        score = -negamax(pos, d - 1, -INF, -alpha, 1, ctx);
        pos.unmake();
        if (ctx.stop) break;
        if (score > alpha) { alpha = score; res.best = m; res.bestScore = score; }
      }
      if (ctx.stop) break;
      info.best = res.best;
      info.bestScore = res.bestScore;
      info.playedScore = res.playedScore;
      info.depth = d;
      got = true;
      if (Math.abs(res.bestScore) >= MATE - 100) break;
    }
    if (!got) return null;
    return info;
  }

  // Nome da classificação a partir da análise. null = sem rótulo (lance forçado).
  function classifyMove(a) {
    if (!a || a.only) return null;
    var loss = winPct(a.bestScore) - winPct(a.playedScore);
    var after = winPct(a.playedScore);
    if (a.sacrifice >= 200 && loss <= 1 && after >= 40 && winPct(a.baseline) < 80) return 'brilliant';
    if (loss <= 0.3) return 'best';
    var tactic = winPct(a.bestScore) - winPct(a.baseline) >= 20;
    if (loss >= 10 && tactic && after >= 35) return 'miss';
    if (a.bestScore >= MATE - 100 && a.playedScore < MATE - 100 && loss >= 5 && after >= 35) return 'miss'; // deixou passar um mate
    if (loss <= 2) return 'great';
    if (loss <= 5) return 'good';
    if (loss <= 10) return 'inaccuracy';
    if (loss <= 20) return 'mistake';
    return 'blunder';
  }

  function findBest(pos, opts) {
    opts = opts || LEVELS.medio;
    var root = pos.legalMoves();
    if (!root.length) return null;
    if (root.length === 1) return root[0];

    var ctx = { nodes: 0, stop: false, deadline: Date.now() + (opts.timeMs || 2000), killers: [] };
    var us = pos.turn, i, m, score;

    if (opts.noise > 0) {
      // profundidade fixa, todos os lances avaliados, com ruído
      var bestMove = root[0], bestScore = -Infinity;
      ctx.deadline = Date.now() + 60000;
      sortMoves(pos, root, 0, ctx, 0);
      for (i = 0; i < root.length; i++) {
        m = root[i];
        pos.make(m);
        score = -negamax(pos, opts.depth - 1, -INF, INF, 1, ctx);
        pos.unmake();
        score += (Math.random() * 2 - 1) * opts.noise;
        if (score > bestScore) { bestScore = score; bestMove = m; }
      }
      return bestMove;
    }

    // aprofundamento iterativo com limite de tempo
    var best = root[0], depth, completed;
    sortMoves(pos, root, 0, ctx, 0);
    for (depth = 1; depth <= opts.depth; depth++) {
      var alpha = -INF, iterBest = null;
      completed = true;
      // lance da profundidade anterior primeiro
      var idx = root.indexOf(best);
      if (idx > 0) { root.splice(idx, 1); root.unshift(best); }
      for (i = 0; i < root.length; i++) {
        m = root[i];
        pos.make(m);
        score = -negamax(pos, depth - 1, -INF, -alpha, 1, ctx);
        pos.unmake();
        if (ctx.stop) { completed = false; break; }
        if (score > alpha) { alpha = score; iterBest = m; }
        if (alpha >= MATE - 100) break; // mate encontrado
      }
      if (!completed) break;
      if (iterBest !== null) best = iterBest;
      if (alpha >= MATE - 100) break;
    }
    return best;
  }

  /* ---------- notação ---------- */
  function moveToString(m) {
    var promo = (m >> 12) & 7;
    return sqName(m & 63) + sqName((m >> 6) & 63) + (promo ? 'nbrq'.charAt(promo - 2) : '');
  }

  function perft(pos, depth) {
    if (depth === 0) return 1;
    var moves = pos.legalMoves(), n = 0, i;
    if (depth === 1) return moves.length;
    for (i = 0; i < moves.length; i++) {
      pos.make(moves[i]);
      n += perft(pos, depth - 1);
      pos.unmake();
    }
    return n;
  }

  var api = {
    Position: Position,
    START_FEN: START_FEN,
    WHITE: WHITE,
    BLACK: BLACK,
    PIECE: { P: P, N: N, B: B, R: R, Q: Q, K: K },
    LEVELS: LEVELS,
    sqName: sqName,
    parseSq: parseSq,
    evaluateWhite: evaluateWhite,
    findBest: findBest,
    analyzeMove: analyzeMove,
    classifyMove: classifyMove,
    winPct: winPct,
    gameStatus: gameStatus,
    insufficientMaterial: insufficientMaterial,
    moveToString: moveToString,
    perft: perft
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YCChess = api;
})(typeof self !== 'undefined' ? self : this);
