/* Yahoo! Core — base compartilhada de conta, login e cadastro.
   Carrega /base.html, injeta a barra de conta e o modal em todas as páginas
   e mantém a sessão do Supabase (a mesma usada pelo Respostas). */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://udnoooixyldrfibvtyao.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_nOIz5yfVOrmN6sCxYHrpow_Ejup_uJh';
  var USER_KEY = 'yc.respostas.user';
  var THEME_KEY = 'yc_theme';

  var state = {
    user: null,
    sb: null,
    mode: 'enter',
    pending: '',
    modal: null,
    accountTemplate: null,
    opener: null,
    listeners: [],
    resumeHandlers: [],
    busy: false,
    mounted: false,
    wantOpen: null,
    authReady: false
  };

  var resolveReady;
  var ready = new Promise(function (resolve) { resolveReady = resolve; });

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function loadLocalUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  function saveLocalUser(user) {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) { /* sem localStorage, tudo bem */ }
  }

  function removeLocalUser() {
    try {
      localStorage.removeItem(USER_KEY);
    } catch (e) { /* sem localStorage, tudo bem */ }
  }

  function userFromAuth(user) {
    if (!user) return null;
    var meta = user.user_metadata || {};
    return {
      id: user.id,
      email: user.email,
      name: meta.name || meta.full_name || String(user.email || '').split('@')[0] || 'Visitante'
    };
  }

  function sameUser(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return a.id === b.id && a.email === b.email && a.name === b.name && a.avatar_url === b.avatar_url;
  }

  function getUser() {
    return state.user;
  }

  function notify() {
    state.listeners.forEach(function (fn) {
      try { fn(state.user); } catch (e) { /* um listener quebrado não derruba os outros */ }
    });
    try {
      document.dispatchEvent(new CustomEvent('yc:auth', { detail: { user: state.user } }));
    } catch (e) { /* navegador antigo sem CustomEvent */ }
  }

  function setUser(user) {
    if (sameUser(state.user, user)) return;
    state.user = user;
    if (user && !user.id) saveLocalUser(user);
    else removeLocalUser();
    renderAccount();
    notify();
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return;
    state.listeners.push(fn);
    try { fn(state.user); } catch (e) { /* idem */ }
  }

  function onResume(fn) {
    if (typeof fn === 'function') state.resumeHandlers.push(fn);
  }

  function updateUser(patch) {
    if (!state.user) return;
    setUser(Object.assign({}, state.user, patch || {}));
  }

  function loadBaseHtml() {
    return fetch('/base.html', { headers: { Accept: 'text/html' } })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      })
      .catch(function () { return null; });
  }

  function loadSupabase() {
    if (window.supabase && window.supabase.createClient) {
      return Promise.resolve(window.supabase);
    }
    return new Promise(function (resolve) {
      var done = false;
      function finish(value) {
        if (done) return;
        done = true;
        resolve(value || null);
      }
      var script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      script.async = true;
      script.onload = function () { finish(window.supabase); };
      script.onerror = function () { finish(null); };
      document.head.appendChild(script);
      setTimeout(function () { finish(window.supabase); }, 6000);
    });
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function renderThemeButtons() {
    var dark = currentTheme() === 'dark';
    $$('[data-base-theme]').forEach(function (button) {
      button.textContent = dark ? 'Modo claro' : 'Modo escuro';
      button.setAttribute('aria-pressed', String(dark));
    });
  }

  function setTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* sem localStorage, tudo bem */ }
    renderThemeButtons();
  }

  function toggleTheme() {
    setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
  }

  function themeSeparator(slot) {
    var sep = document.createElement('span');
    sep.className = 'sub-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '|';
    slot.appendChild(sep);

    var theme = document.createElement('button');
    theme.type = 'button';
    theme.className = 'link-button';
    theme.setAttribute('data-base-theme', '');
    theme.addEventListener('click', toggleTheme);
    slot.appendChild(theme);
  }

  function fallbackAccount(slot) {
    var enter = document.createElement('a');
    enter.href = '/respostas.html?login';
    enter.textContent = 'Entrar';
    slot.appendChild(enter);

    var sep = document.createElement('span');
    sep.className = 'sub-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '|';
    slot.appendChild(sep);

    var create = document.createElement('a');
    create.href = '/respostas.html?login';
    create.textContent = 'Criar conta';
    slot.appendChild(create);
    themeSeparator(slot);
  }

  function renderAccount() {
    var slots = $$('[data-base-account-slot]');
    if (!slots.length) return;

    slots.forEach(function (slot) {
      slot.textContent = '';
      if (!state.accountTemplate) {
        fallbackAccount(slot);
        return;
      }

      var node = state.accountTemplate.content.cloneNode(true);
      var wrap = node.querySelector('[data-base-account]');
      var enter = node.querySelector('[data-base-enter]');
      var create = node.querySelector('[data-base-create]');
      var sep = node.querySelector('[data-base-sep]');
      var hello = node.querySelector('[data-base-hello]');
      var sep2 = node.querySelector('[data-base-sep2]');
      var logout = node.querySelector('[data-base-logout]');
      var theme = node.querySelector('[data-base-theme]');
      var logged = !!state.user;

      if (logged) {
        hello.textContent = 'Olá, ' + (state.user.name || 'Visitante');
        hello.title = 'Abrir seu perfil no Respostas';
      }

      enter.hidden = logged;
      create.hidden = logged;
      sep.hidden = logged;
      hello.hidden = !logged;
      sep2.hidden = !logged;
      logout.hidden = !logged;

      enter.addEventListener('click', function () { open('enter'); });
      create.addEventListener('click', function () { open('create'); });
      logout.addEventListener('click', function (event) {
        event.preventDefault();
        signOut();
      });
      if (theme) theme.addEventListener('click', toggleTheme);

      slot.appendChild(wrap);
    });
    renderThemeButtons();
  }

  function message(text, ok) {
    var el = state.modal && $('[data-base-error]', state.modal);
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
    el.classList.toggle('is-ok', !!ok);
  }

  function setMode(create, keepMessage) {
    state.mode = create ? 'create' : 'enter';
    if (!state.modal) return;

    var nameWrap = $('[data-base-name-wrap]', state.modal);
    var title = $('#baseAuthTitle', state.modal);
    var submit = $('[data-base-submit]', state.modal);
    var pass = $('#baseAuthPass', state.modal);

    nameWrap.hidden = !create;
    title.textContent = create ? 'Criar sua conta' : 'Entrar no Yahoo! Core';
    submit.textContent = create ? 'Criar conta' : 'Entrar';
    if (!state.authReady) {
      submit.textContent = 'Conectando...';
      submit.disabled = true;
    }
    if (pass) pass.setAttribute('autocomplete', create ? 'new-password' : 'current-password');

    $$('[data-base-tab]', state.modal).forEach(function (tab) {
      var on = (tab.getAttribute('data-base-tab') === 'create') === create;
      tab.classList.toggle('on', on);
      tab.setAttribute('aria-selected', String(on));
    });

    if (!keepMessage) message('');
  }

  function open(mode) {
    if (!state.modal) {
      if (!state.mounted) {
        state.wantOpen = (mode || 'enter') === 'create' ? 'create' : 'enter';
        return;
      }
      /* Sem o fragmento base.html não há modal. Leva para o Respostas,
         mas evita recarregar a mesma página em loop. */
      if (!/\/respostas\.html$/.test(location.pathname)) {
        location.href = '/respostas.html?login';
      }
      return;
    }
    state.opener = document.activeElement;
    setMode((mode || 'enter') === 'create', true);
    state.modal.hidden = false;
    document.body.classList.add('base-auth-open');
    var email = $('#baseAuthEmail', state.modal);
    setTimeout(function () { if (email) email.focus(); }, 30);
  }

  function close() {
    if (!state.modal) return;
    state.modal.hidden = true;
    document.body.classList.remove('base-auth-open');
    if (state.opener && state.opener.focus) {
      try { state.opener.focus(); } catch (e) { /* foco perdido, tudo bem */ }
    }
    state.opener = null;
  }

  function resumePending() {
    var action = state.pending;
    state.pending = '';
    if (!action) return;
    state.resumeHandlers.forEach(function (fn) {
      try { fn(action); } catch (e) { /* idem */ }
    });
    try {
      document.dispatchEvent(new CustomEvent('yc:auth-resume', { detail: { action: action } }));
    } catch (e) { /* idem */ }
  }

  function requireLogin(action) {
    if (state.user) return true;
    state.pending = action || '';
    open('enter');
    return false;
  }

  async function refreshProfile() {
    if (!state.sb || !state.user || !state.user.id) return;
    try {
      var result = await state.sb
        .from('profiles')
        .select('display_name,avatar_url')
        .eq('id', state.user.id)
        .maybeSingle();
      if (result.data) {
        var next = Object.assign({}, state.user);
        if (result.data.display_name) next.name = result.data.display_name;
        if (result.data.avatar_url) next.avatar_url = result.data.avatar_url;
        setUser(next);
      }
    } catch (e) { /* perfil é opcional */ }
  }

  function acceptUser(user) {
    setUser(user);
    if (user && user.id) refreshProfile();
  }

  async function signOut() {
    if (state.sb) {
      try { await state.sb.auth.signOut(); } catch (e) { /* segue local */ }
    }
    setUser(null);
  }

  async function submitForm(event) {
    event.preventDefault();
    if (state.busy || !state.modal) return;

    var nameInput = $('#baseAuthName', state.modal);
    var emailInput = $('#baseAuthEmail', state.modal);
    var passInput = $('#baseAuthPass', state.modal);
    var submit = $('[data-base-submit]', state.modal);
    var email = emailInput.value.trim();
    var pass = passInput.value;

    if (email.indexOf('@') < 0) {
      message('Digite um e-mail válido.');
      emailInput.focus();
      return;
    }
    if (pass.length < 6) {
      message('A senha precisa de pelo menos 6 caracteres.');
      passInput.focus();
      return;
    }

    state.busy = true;
    submit.disabled = true;

    try {
      if (state.sb) {
        if (state.mode === 'create') {
          var name = nameInput.value.trim() || email.split('@')[0];
          var signUp = await state.sb.auth.signUp({
            email: email,
            password: pass,
            options: { data: { name: name } }
          });
          if (signUp.error) {
            message(/already|registered/i.test(signUp.error.message)
              ? 'Esse e-mail já tem conta. Tente entrar.'
              : signUp.error.message);
            return;
          }
          if (!signUp.data.session) {
            message('Conta criada! Confirme seu e-mail e depois entre.', true);
            passInput.value = '';
            setMode(false, true);
            return;
          }
          acceptUser(userFromAuth(signUp.data.user));
        } else {
          var signIn = await state.sb.auth.signInWithPassword({ email: email, password: pass });
          if (signIn.error) {
            var signInMessage = signIn.error.message;
            if (/invalid/i.test(signInMessage)) signInMessage = 'E-mail ou senha incorretos.';
            else if (/email not confirmed/i.test(signInMessage)) signInMessage = 'Confirme seu e-mail antes de entrar.';
            message(signInMessage);
            return;
          }
          acceptUser(userFromAuth(signIn.data.user));
        }
      } else {
        var localName = state.mode === 'create'
          ? nameInput.value.trim() || email.split('@')[0]
          : email.split('@')[0];
        acceptUser({ name: localName, email: email });
      }

      message('');
      event.target.reset();
      close();
      resumePending();
    } catch (e) {
      message('Não deu pra entrar agora. Tente de novo.');
    } finally {
      state.busy = false;
      submit.disabled = false;
    }
  }

  function trapFocus(event, modal) {
    var focusables = $$('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', modal)
      .filter(function (el) { return !el.hidden && el.offsetParent !== null; });
    if (!focusables.length) return;

    var first = focusables[0];
    var last = focusables[focusables.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function bindModal() {
    if (!state.modal) return;

    $$('[data-base-close]', state.modal).forEach(function (button) {
      button.addEventListener('click', close);
    });

    state.modal.addEventListener('click', function (event) {
      if (event.target === state.modal) close();
    });

    $$('[data-base-tab]', state.modal).forEach(function (tab) {
      tab.addEventListener('click', function () {
        setMode(tab.getAttribute('data-base-tab') === 'create', false);
      });
    });

    var form = $('[data-base-form]', state.modal);
    if (form) form.addEventListener('submit', submitForm);

    document.addEventListener('keydown', function (event) {
      if (!state.modal || state.modal.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        trapFocus(event, state.modal);
      }
    });
  }

  function bindStorage() {
    window.addEventListener('storage', function (event) {
      if (event.key === THEME_KEY) {
        document.documentElement.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light';
        renderThemeButtons();
        return;
      }
      if (event.key !== USER_KEY || state.sb) return;
      setUser(loadLocalUser());
    });
  }

  function mount(html) {
    state.mounted = true;
    if (!html) {
      renderAccount();
      return;
    }

    var template = document.createElement('template');
    template.innerHTML = html;
    state.accountTemplate = template.content.querySelector('[data-base-account-template]');
    state.modal = template.content.querySelector('[data-base-modal]');

    if (state.modal) document.body.appendChild(state.modal);
    renderAccount();
    bindModal();

    var submit = state.modal && $('[data-base-submit]', state.modal);
    if (submit) {
      submit.disabled = true;
      submit.textContent = 'Conectando...';
    }
  }

  async function init() {
    var html = await loadBaseHtml();
    mount(html);
    setMode(false, false);

    var lib = await loadSupabase();
    if (lib && lib.createClient) {
      try {
        state.sb = lib.createClient(SUPABASE_URL, SUPABASE_KEY);
      } catch (e) {
        state.sb = null;
      }
    }

    if (state.sb) {
      try {
        var session = await state.sb.auth.getSession();
        if (session.data && session.data.session && session.data.session.user) {
          setUser(userFromAuth(session.data.session.user));
          refreshProfile();
        }
      } catch (e) { /* sem sessão, segue como visitante */ }

      state.sb.auth.onAuthStateChange(function (_event, current) {
        var next = current && current.user ? userFromAuth(current.user) : null;
        setUser(next);
        if (next) {
          refreshProfile();
          resumePending();
        }
      });
    } else {
      var local = loadLocalUser();
      if (local) setUser(local);
    }

    state.authReady = true;
    if (state.modal) {
      var submit = $('[data-base-submit]', state.modal);
      if (submit) submit.disabled = false;
      setMode(state.mode === 'create', true);
    }

    bindStorage();

    if (state.wantOpen) {
      var wanted = state.wantOpen;
      state.wantOpen = null;
      open(wanted);
    }

    var params = new URLSearchParams(location.search);
    if (params.has('login') || params.has('entrar')) open('enter');
    else if (params.has('cadastro') || params.has('criar-conta')) open('create');

    resolveReady();
  }

  var api = {
    ready: ready,
    getUser: getUser,
    onChange: onChange,
    onResume: onResume,
    updateUser: updateUser,
    open: open,
    close: close,
    require: requireLogin,
    message: message,
    signOut: signOut,
    resume: resumePending
  };

  Object.defineProperty(api, 'sb', {
    get: function () { return state.sb; }
  });

  window.YC = window.YC || {};
  window.YC.auth = api;

  init().catch(function () {
    resolveReady();
  });
})();
