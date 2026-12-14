window.YCOnline = (function () {
  'use strict';

  var SUPABASE_URL = 'https://udnoooixyldrfibvtyao.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_nOIz5yfVOrmN6sCxYHrpow_Ejup_uJh';

  var sb = null;
  try {
    if (window.supabase && window.supabase.createClient) {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    }
  } catch (e) {
    sb = null;
  }

  var params = new URLSearchParams(location.search);
  var ROOM = (params.get('room') || '').toUpperCase();
  var SIDE = params.get('side') === 'guest' ? 'guest' : 'host';
  var channel = null;
  var ready = false;
  var oppPresent = false;
  var subscribedAt = 0;
  var handlers = {};
  var gameName = '';

  function $(s) { return document.querySelector(s); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function myName() {
    var inp = document.getElementById('onlineName');
    var n = inp ? inp.value.trim() : '';
    if (n) {
      try { localStorage.setItem('yc.online.name', n); } catch (e) {}
      return n;
    }
    try {
      return localStorage.getItem('yc.online.name') || 'Jogador';
    } catch (e) {
      return 'Jogador';
    }
  }

  function tabId() {
    try {
      var id = sessionStorage.getItem('yc.online.tab');
      if (!id) {
        id = 'p-' + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem('yc.online.tab', id);
      }
      return id;
    } catch (e) {
      return 'p-' + Math.random().toString(36).slice(2, 10);
    }
  }

  function setStatus(text) {
    var el = document.getElementById('onlineStatus');
    if (el) el.textContent = text;
  }

  function addChatMsg(name, text, mine, sys) {
    var log = document.getElementById('onlineChatLog');
    if (!log) return;
    var div = document.createElement('div');
    div.className = 'online-chat-msg' + (sys ? ' online-chat-sys' : mine ? ' mine' : '');
    if (sys) {
      div.textContent = text;
    } else {
      div.innerHTML = '<b></b> ';
      div.firstChild.textContent = name + ':';
      div.appendChild(document.createTextNode(text));
    }
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  function genCode() {
    var alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    var code = '';
    for (var i = 0; i < 6; i++) {
      code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    return code;
  }

  function buildUI() {
    var ctrl = document.querySelector('.ctrl');
    if (!ctrl) return;
    var box = document.createElement('div');
    box.className = 'online-box';
    if (ROOM) {
      box.innerHTML =
        '<div class="clabel">Online</div>' +
        '<div class="online-room">Sala <b>' + esc(ROOM) + '</b></div>' +
        '<button type="button" class="cbtn" id="btnCopyLink">Copiar link da sala</button>' +
        '<div class="online-status" id="onlineStatus">Conectando...</div>' +
        '<a class="cbtn cbtn-link" href="' + esc(location.pathname) + '">Sair da sala</a>';
    } else {
      box.innerHTML =
        '<div class="clabel">Online</div>' +
        '<button type="button" class="cbtn" id="btnCreateRoom">Criar sala</button>' +
        '<div class="online-join"><input id="roomCodeInput" maxlength="6" placeholder="CÓDIGO" aria-label="Código da sala">' +
        '<button type="button" class="cbtn" id="btnJoinRoom">Entrar</button></div>' +
        '<div class="online-status" id="onlineStatus">Jogue contra um amigo com o código</div>';
    }
    box.insertAdjacentHTML(
      'beforeend',
      '<label class="online-name-label">Seu nome <input id="onlineName" maxlength="20" value="' + esc(myName()) + '"></label>'
    );
    ctrl.appendChild(box);

    var side = document.querySelector('.side');
    if (side) {
      var chat = document.createElement('div');
      chat.className = 'panel online-chat';
      chat.innerHTML =
        '<div class="module-head"><h2>Chat</h2><span class="module-meta">' + (ROOM ? 'sala ' + esc(ROOM) : 'entrar numa sala') + '</span></div>' +
        '<div class="online-chat-log" id="onlineChatLog"></div>' +
        '<form class="online-chat-form" id="onlineChatForm">' +
        '<input id="onlineChatInput" maxlength="300" placeholder="Mensagem ao oponente..." autocomplete="off" aria-label="Mensagem do chat">' +
        '<button type="submit" class="cbtn">Enviar</button></form>';
      side.appendChild(chat);
    }

    var btnCreate = document.getElementById('btnCreateRoom');
    if (btnCreate) {
      btnCreate.addEventListener('click', function () {
        location.href = location.pathname + '?room=' + genCode() + '&side=host';
      });
    }
    var btnJoin = document.getElementById('btnJoinRoom');
    if (btnJoin) {
      btnJoin.addEventListener('click', function () {
        var code = document.getElementById('roomCodeInput').value.trim().toUpperCase();
        if (!/^[A-Z0-9]{6}$/.test(code)) {
          setStatus('Código inválido (6 letras/números).');
          return;
        }
        location.href = location.pathname + '?room=' + code + '&side=guest';
      });
    }
    var btnCopy = document.getElementById('btnCopyLink');
    if (btnCopy) {
      btnCopy.addEventListener('click', async function () {
        var u = new URL(location.href);
        u.searchParams.set('side', 'guest');
        try {
          await navigator.clipboard.writeText(u.toString());
          setStatus('Link copiado!');
        } catch (e) {
          setStatus(u.toString());
        }
      });
    }
    var nameInput = document.getElementById('onlineName');
    if (nameInput) {
      nameInput.addEventListener('change', function () {
        myName();
        if (channel && ready) {
          channel.track({ side: SIDE, name: myName() });
        }
      });
    }

    var chatForm = document.getElementById('onlineChatForm');
    if (chatForm) {
      chatForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        var input = document.getElementById('onlineChatInput');
        var text = input.value.trim();
        if (!text) return;
        if (!ROOM) {
          addChatMsg('', 'Entre numa sala pra conversar.', false, true);
          return;
        }
        var name = myName();
        addChatMsg(name, text, true, false);
        input.value = '';
        await send('chat', { name: name, text: text });
      });
    }
  }

  async function send(event, payload) {
    if (!channel || !ready) return false;
    try {
      var r = await channel.send({ type: 'broadcast', event: event, payload: payload });
      return r === 'ok';
    } catch (e) {
      return false;
    }
  }

  function init(game, callbacks) {
    gameName = game;
    handlers = callbacks || {};
    buildUI();
    if (!sb) {
      setStatus('Online indisponível neste navegador.');
      return;
    }
    if (!ROOM) return;

    channel = sb.channel('yc-' + gameName + '-' + ROOM, {
      config: {
        presence: { key: tabId() },
        broadcast: { ack: true, self: false }
      }
    });

    channel.on('broadcast', { event: 'move' }, function (m) {
      if (handlers.onMove) handlers.onMove(m.payload);
    });
    channel.on('broadcast', { event: 'chat' }, function (m) {
      if (m.payload) addChatMsg(m.payload.name || 'Jogador', m.payload.text || '', false, false);
    });
    channel.on('broadcast', { event: 'reset' }, function () {
      if (handlers.onReset) handlers.onReset();
    });
    channel.on('broadcast', { event: 'resign' }, function () {
      if (handlers.onResign) handlers.onResign();
    });
    channel.on('presence', { event: 'sync' }, function () {
      var st = channel.presenceState();
      var was = oppPresent;
      oppPresent = Object.keys(st || {}).length >= 2;
      setStatus(oppPresent ? 'Oponente conectado. Boa partida!' : 'Aguardando oponente... compartilhe o código');
      if (!was && oppPresent) addChatMsg('', 'Oponente entrou na sala.', false, true);
      if (was && !oppPresent) addChatMsg('', 'Oponente saiu da sala.', false, true);
      if (handlers.onPresence) handlers.onPresence(oppPresent);
    });

    channel.subscribe(async function (status) {
      if (status === 'SUBSCRIBED') {
        ready = true;
        subscribedAt = Date.now();
        await channel.track({ side: SIDE, name: myName() });
        setStatus(oppPresent ? 'Oponente conectado. Boa partida!' : 'Aguardando oponente... compartilhe o código');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setStatus('Não deu pra conectar na sala. Tente de novo.');
      }
    });
  }

  function hideBotControls(ids) {
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    var sel = document.getElementById('selLevel');
    if (sel) {
      sel.style.display = 'none';
      if (sel.previousElementSibling) sel.previousElementSibling.style.display = 'none';
    }
  }

  return {
    init: init,
    isOnline: function () { return !!ROOM; },
    side: function () { return SIDE; },
    ready: function () { return ready; },
    opponentIn: function () {
      return oppPresent || (ready && subscribedAt > 0 && Date.now() - subscribedAt > 10000);
    },
    sendMove: function (m) { return send('move', m); },
    sendReset: function () { return send('reset', {}); },
    sendResign: function () { return send('resign', {}); },
    addSystem: function (text) { addChatMsg('', text, false, true); },
    hideBotControls: hideBotControls
  };
})();
