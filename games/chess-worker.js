/* Yahoo! Core Chess: roda o bot fora da tela, para a página não travar enquanto ele pensa. */
importScripts('chess-engine.js');

self.onmessage = function (event) {
  var data = event.data || {};
  var pos = new self.YCChess.Position().setFen(data.fen);
  if (data.type === 'analyze') {
    var info = self.YCChess.analyzeMove(pos, data.move, data.depth, data.timeMs);
    self.postMessage({ id: data.id, cls: info ? self.YCChess.classifyMove(info) : null, best: info ? info.best : null });
    return;
  }
  var move = self.YCChess.findBest(pos, data.opts);
  self.postMessage({ id: data.id, move: move });
};
