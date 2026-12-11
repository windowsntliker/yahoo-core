var SUPABASE_URL = "https://udnoooixyldrfibvtyao.supabase.co";
var SUPABASE_KEY = "sb_publishable_nOIz5yfVOrmN6sCxYHrpow_Ejup_uJh";

var sb = null;
try {
  if (window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
} catch (e) {
  sb = null;
}

var REMOTE = false;
var myVotes = {};

var CATEGORIES = [
  ["Computadores", "#5f01d1"],
  ["Jogos", "#1b7a3d"],
  ["Música", "#b03a8c"],
  ["Futebol", "#7a5b00"],
  ["Filmes e TV", "#8c2b2b"],
  ["Ciência", "#1b5e8c"],
  ["Relacionamentos", "#b03060"],
  ["Humor", "#c45a14"]
];

var MOCK_QUESTIONS = [
  {
    id: 1,
    title: "Por que meu PC apita 3 vezes ao ligar e não aparece nada na tela?",
    category: "Computadores",
    details: "Liguei o PC hoje de manhã e ele fez três bipes seguidos e a tela ficou preta. Já conferi o cabo do monitor. O que pode ser?",
    askedBy: "marta_silva",
    time: "há 2 horas",
    answers: [
      { author: "pc_do_bairro", text: "Três bipes geralmente são erro de memória. Desligue, tire os pentes de RAM, limpe os contatos com uma borracha e encaixe de novo até clicar dos dois lados. Na maioria das vezes resolve.", votes: 24, time: "há 1 hora", best: true },
      { author: "tecnico_joao", text: "Confere também se a placa de vídeo tá bem encaixada. Se tiver só um pente de memória, testa em outro slot.", votes: 9, time: "há 44 minutos", best: false }
    ]
  },
  {
    id: 2,
    title: "Qual foi o melhor jogo de corrida do PlayStation 2?",
    category: "Jogos",
    details: "Tô revisitando os clássicos e quero um de corrida raiz pra jogar no fim de semana.",
    askedBy: "velocidade_max",
    time: "há 5 horas",
    answers: [
      { author: "retro_gamer_br", text: "Gran Turismo 3 e Midnight Club 2 disputam o topo, mas pra diversão rápida o Burnout 3 não tem erro. Nitro, batida e trilha sonora boa.", votes: 31, time: "há 3 horas", best: true },
      { author: "sofia_joga", text: "Se for pra jogar com amigo no mesmo sofá, vai de Gran Turismo 4 que tem modo 2 jogadores e um monte de carro.", votes: 12, time: "há 2 horas", best: false }
    ]
  },
  {
    id: 3,
    title: "Alguém lembra o nome daquela música que tocava no comercial de 1998?",
    category: "Música",
    details: "Era um refrão chiclete, passava depois do jornal. Acho que era de uma banda gringa... Socorro!",
    askedBy: "saudade_infinita",
    time: "há 8 horas",
    answers: [
      { author: "dj_memoria", text: "Se for a do refrigerante, era um hit dance gringo que tocou o ano inteiro. Tenta lembrar se tinha uma parte só com palmas.", votes: 7, time: "há 6 horas", best: false }
    ]
  },
  {
    id: 4,
    title: "Por que a internet discada caía quando alguém ligava pro telefone?",
    category: "Computadores",
    details: "Minha mãe sempre desligava a internet sem querer quando atendia o telefone. Era só comigo ou acontecia com todo mundo?",
    askedBy: "curioso_2005",
    time: "ontem",
    answers: [
      { author: "professora_lu", text: "Acontecia com todo mundo! A discada usava a mesma linha do telefone: quando chegava uma chamada, a conexão de dados era interrompida. Por isso existia o famoso 'oi' no meio do download.", votes: 48, time: "ontem", best: true },
      { author: "modem_velho", text: "E se alguém pegasse o telefone no meio, ainda fazia um barulho estranho antes de cair. Saudades do barulho de conexão.", votes: 19, time: "ontem", best: false }
    ]
  },
  {
    id: 5,
    title: "Qual lado venceu a final da Copa de 2002 e quem fez os gols?",
    category: "Futebol",
    details: "Estou montando um quiz retrô e preciso confirmar o placar e os artilheiros da final.",
    askedBy: "quiz_do_ze",
    time: "ontem",
    answers: [
      { author: "pentacampeao", text: "Brasil 2 x 0 Alemanha, os dois gols do Ronaldo Fenômeno no segundo tempo, em Yokohama. O penta veio com aquela campanha histórica.", votes: 37, time: "ontem", best: true }
    ]
  },
  {
    id: 6,
    title: "Como gravava música do rádio pra fita sem pegar o chiado do DJ?",
    category: "Música",
    details: "Tenho um toca-fitas antigo e quero gravar umas músicas que tocam na rádio local. Tem macete?",
    askedBy: "fita_k7",
    time: "há 2 dias",
    answers: [
      { author: "radio_amelia", text: "O macete era deixar o dedo no play e REC esperando a música começar, e soltar o pause na hora certa. E torcer pro locutor não falar no começo nem no fim.", votes: 22, time: "há 1 dia", best: true },
      { author: "colecionador_k7", text: "E gravar no volume certinho: vermelho estourando demais distorce, baixo demais fica chiado puro.", votes: 11, time: "há 1 dia", best: false }
    ]
  }
];

var MOCK_TOP = [
  ["pc_do_bairro", "1.240 pts"],
  ["retro_gamer_br", "1.105 pts"],
  ["professora_lu", "980 pts"],
  ["pentacampeao", "875 pts"],
  ["dj_memoria", "640 pts"]
];

var QUESTIONS = MOCK_QUESTIONS.slice();

var state = {
  category: "Todas",
  filter: "",
  openId: null,
  myQuestions: 0,
  myAnswers: 0,
  points: 0,
  loginMode: "enter",
  pendingAction: ""
};

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function initial(name) {
  var t = String(name || "?").trim();
  return (t.charAt(0) || "?").toUpperCase();
}

function timeAgo(iso) {
  var diff = Date.now() - new Date(iso).getTime();
  var min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return "há " + min + " min";
  var h = Math.floor(min / 60);
  if (h < 24) return "há " + h + " h";
  var d = Math.floor(h / 24);
  if (d === 1) return "ontem";
  return "há " + d + " dias";
}

function countByCategory(cat) {
  return QUESTIONS.filter(function (q) { return q.category === cat; }).length;
}

function renderCategories() {
  var list = document.getElementById("respCatList");
  var cats = [["Todas", "#5f01d1"]].concat(CATEGORIES);
  list.innerHTML = cats.map(function (c) {
    var n = c[0] === "Todas" ? QUESTIONS.length : countByCategory(c[0]);
    return '<button class="cat' + (state.category === c[0] ? " on" : "") + '" type="button" role="tab" aria-selected="' +
      (state.category === c[0]) + '" data-cat="' + esc(c[0]) + '">' +
      '<span class="ico" style="--ico:' + c[1] + '" aria-hidden="true">' + esc(c[0].charAt(0)) + "</span>" +
      '<span class="cat-label">' + esc(c[0]) + '</span><span class="cat-count">' + n + '</span><span class="chev" aria-hidden="true">›</span>' +
      "</button>";
  }).join("");
  document.getElementById("respCatCount").textContent = QUESTIONS.length + " perguntas";
}

function bestAnswer(q) {
  for (var i = 0; i < q.answers.length; i++) {
    if (q.answers[i].best) return q.answers[i];
  }
  return null;
}

function filteredQuestions() {
  var f = state.filter.trim().toLowerCase();
  return QUESTIONS.filter(function (q) {
    if (state.category !== "Todas" && q.category !== state.category) return false;
    if (!f) return true;
    return (q.title + " " + q.details + " " + q.askedBy).toLowerCase().indexOf(f) >= 0;
  });
}

function renderQuestions() {
  var list = document.getElementById("questionList");
  var items = filteredQuestions();
  document.getElementById("respListMeta").textContent = items.length + (items.length === 1 ? " pergunta" : " perguntas");
  document.getElementById("respEmpty").hidden = items.length > 0;
  list.innerHTML = items.map(function (q) {
    var best = bestAnswer(q);
    var preview = best ? best.text : q.details;
    var photo =
      q.avatarUrl ||
      (loginUser && loginUser.id && q.authorId === loginUser.id ? loginUser.avatar_url : null);
    return '<li class="resp-q">' +
      '<div class="resp-q-head">' +
      '<span class="resp-q-avatar" aria-hidden="true">' +
      (photo
        ? '<img src="' + esc(photo) + '" alt="" width="34" height="34" style="width:34px;height:34px;object-fit:cover;display:block">'
        : esc(initial(q.askedBy))) +
      "</span>" +
      '<span class="resp-q-author">' + esc(q.askedBy) + "</span>" +
      "</div>" +
      '<button type="button" class="resp-q-title" data-open="' + esc(q.id) + '">' + esc(q.title) + "</button>" +
      (preview ? '<p class="resp-q-preview">' + esc(preview) + "</p>" : "") +
      '<div class="resp-meta">' +
      '<span class="resp-cat-tag">' + esc(q.category) + "</span>" +
      "<span>" + esc(q.time) + "</span>" +
      "<span>" + q.answers.length + (q.answers.length === 1 ? " resposta" : " respostas") + "</span>" +
      (best ? '<span class="resp-best-tag">com melhor resposta</span>' : "") +
      "</div></li>";
  }).join("");
}

function renderTop() {
  var top = MOCK_TOP;
  if (REMOTE) {
    var counts = {};
    QUESTIONS.forEach(function (q) {
      q.answers.forEach(function (a) {
        counts[a.author] = (counts[a.author] || 0) + 1;
      });
    });
    var ranked = Object.keys(counts).map(function (name) {
      return [name, counts[name] * 10 + " pts"];
    }).sort(function (a, b) { return parseInt(b[1], 10) - parseInt(a[1], 10); }).slice(0, 5);
    if (ranked.length) top = ranked;
    else top = [];
  }
  document.getElementById("respTop").innerHTML = top.length
    ? top.map(function (t) {
        return "<li><b>" + esc(t[0]) + "</b><span>" + esc(t[1]) + "</span></li>";
      }).join("")
    : '<li style="list-style:none">Ninguém pontuou ainda.</li>';
}

function recomputeStats() {
  if (REMOTE && loginUser && loginUser.id) {
    var mq = 0;
    var ma = 0;
    QUESTIONS.forEach(function (q) {
      if (q.authorId === loginUser.id) mq++;
      q.answers.forEach(function (a) {
        if (a.authorId === loginUser.id) ma++;
      });
    });
    state.myQuestions = mq;
    state.myAnswers = ma;
    state.points = mq * 5 + ma * 10;
  }
  document.getElementById("statQuestions").textContent = state.myQuestions;
  document.getElementById("statAnswers").textContent = state.myAnswers;
  document.getElementById("statPoints").textContent = state.points;
}

function renderAnswers(q) {
  var list = document.getElementById("answerList");
  document.getElementById("respAnswerCount").textContent =
    q.answers.length + (q.answers.length === 1 ? " resposta" : " respostas");
  if (!q.answers.length) {
    list.innerHTML = '<li class="resp-empty">Ninguém respondeu ainda. Seja a primeira pessoa!</li>';
    return;
  }
  var mine = loginUser && q.authorId && loginUser.id === q.authorId;
  list.innerHTML = q.answers.map(function (a, i) {
    var ownPhoto = loginUser && loginUser.id && a.authorId === loginUser.id && loginUser.avatar_url;
    return '<li class="resp-a' + (a.best ? " best" : "") + '">' +
      '<span class="resp-a-avatar" aria-hidden="true">' +
      (ownPhoto
        ? '<img src="' +
          esc(loginUser.avatar_url) +
          '" alt="" width="34" height="34" style="width:34px;height:34px;object-fit:cover;display:block">'
        : esc(initial(a.author))) +
      "</span>" +
      '<div class="resp-a-body">' +
      '<div class="resp-a-head"><b>' + esc(a.author) + "</b><span>" + esc(a.time) + "</span>" +
      (a.best ? '<span class="resp-best-tag">Melhor resposta</span>' : "") +
      "</div>" +
      '<p class="resp-a-text">' + esc(a.text) + "</p>" +
      (mine && !a.best && a.id ? '<button type="button" class="link-button" data-best="' + esc(a.id) + '">Marcar como melhor</button>' : "") +
      "</div>" +
      '<div class="resp-votes">' +
      '<button type="button" class="resp-vote-btn" data-vote="1" data-idx="' + i + '" aria-label="Votar positivo">▲</button>' +
      '<span class="resp-vote-count" data-count="' + i + '">' + a.votes + "</span>" +
      '<button type="button" class="resp-vote-btn" data-vote="-1" data-idx="' + i + '" aria-label="Votar negativo">▼</button>' +
      "</div></li>";
  }).join("");
}

function openQuestion(id) {
  var q = null;
  for (var i = 0; i < QUESTIONS.length; i++) {
    if (String(QUESTIONS[i].id) === String(id)) q = QUESTIONS[i];
  }
  if (!q) return;
  state.openId = q.id;
  document.getElementById("listView").hidden = true;
  document.getElementById("detailView").hidden = false;
  document.getElementById("respDetailTitle").textContent = q.title;
  document.getElementById("respDetailMeta").textContent = q.category;
  document.getElementById("respQMeta").textContent =
    "Perguntado por " + q.askedBy + " · " + q.time + " · " + q.category;
  document.getElementById("respQDetails").textContent = q.details || "";
  document.getElementById("respQDetails").style.display = q.details ? "" : "none";
  renderAnswers(q);
  document.getElementById("detailView").scrollIntoView({ block: "start" });
}

function closeQuestion() {
  state.openId = null;
  document.getElementById("detailView").hidden = true;
  document.getElementById("listView").hidden = false;
  renderQuestions();
  renderCategories();
}

function findOpen() {
  for (var i = 0; i < QUESTIONS.length; i++) {
    if (String(QUESTIONS[i].id) === String(state.openId)) return QUESTIONS[i];
  }
  return null;
}

function setMyName(name) {
  if (!name || name === "Anônimo") return;
  document.getElementById("respMyName").textContent = name;
  document.getElementById("respAvatarInitial").textContent = initial(name);
}

var loginUser = loadUser();

function loadUser() {
  try {
    return JSON.parse(localStorage.getItem("yc.respostas.user") || "null");
  } catch (e) {
    return null;
  }
}

function saveUser(u) {
  loginUser = u;
  try {
    if (u && !u.id) localStorage.setItem("yc.respostas.user", JSON.stringify(u));
    else localStorage.removeItem("yc.respostas.user");
  } catch (e) {}
  updateLoginUI();
}

function userFromAuth(user) {
  if (!user) return null;
  var meta = user.user_metadata || {};
  return {
    id: user.id,
    email: user.email,
    name: meta.name || String(user.email || "").split("@")[0] || "Visitante"
  };
}

function updateLoginUI() {
  var btn = document.getElementById("loginBtn");
  var out = document.getElementById("logoutBtn");
  if (!btn) return;
  if (loginUser) {
    btn.textContent = "Olá, " + loginUser.name;
    out.hidden = false;
    setMyName(loginUser.name);
    var an = document.getElementById("askName");
    var rn = document.getElementById("ansName");
    if (an && !an.value) an.value = loginUser.name;
    if (rn && !rn.value) rn.value = loginUser.name;
  } else {
    btn.textContent = "Entrar";
    out.hidden = true;
    document.getElementById("respMyName").textContent = "Visitante";
    document.getElementById("respAvatarInitial").textContent = "V";
  }
  var avImg = document.getElementById("respAvatarImg");
  var avIni = document.getElementById("respAvatarInitial");
  if (avImg && avIni) {
    var av = loginUser && loginUser.avatar_url;
    avImg.src = av || "";
    avImg.hidden = !av;
    avIni.hidden = !!av;
  }
  recomputeStats();
}

function setLoginMode(create) {
  state.loginMode = create ? "create" : "enter";
  document.getElementById("loginNameWrap").hidden = !create;
  document.getElementById("tabEnter").classList.toggle("on", !create);
  document.getElementById("tabCreate").classList.toggle("on", create);
  document.getElementById("tabEnter").setAttribute("aria-selected", String(!create));
  document.getElementById("tabCreate").setAttribute("aria-selected", String(create));
  document.getElementById("loginSubmit").textContent = create ? "Criar conta" : "Entrar";
  document.getElementById("loginTitle").textContent = create ? "Criar sua conta" : "Entrar no Yahoo! Core";
  loginError("");
}

function loginError(msg) {
  var el = document.getElementById("loginError");
  el.textContent = msg;
  el.hidden = !msg;
}

function openLogin() {
  document.getElementById("loginOverlay").hidden = false;
  setTimeout(function () {
    document.getElementById("loginEmail").focus();
  }, 50);
}

function closeLogin() {
  document.getElementById("loginOverlay").hidden = true;
}

function requireLogin(action) {
  if (loginUser) return true;
  state.pendingAction = action || "";
  openLogin();
  return false;
}

function fileToSquareDataURL(file) {
  return new Promise(function (resolve) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var size = 256;
      var canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      var cx = canvas.getContext("2d");
      var side = Math.min(img.width, img.height);
      cx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

async function refreshProfile() {
  if (!sb || !loginUser || !loginUser.id) return;
  try {
    var res = await sb.from("profiles").select("display_name,avatar_url").eq("id", loginUser.id).maybeSingle();
    if (res.data) {
      if (res.data.display_name) loginUser.name = res.data.display_name;
      if (res.data.avatar_url) loginUser.avatar_url = res.data.avatar_url;
      updateLoginUI();
    }
  } catch (e) {}
}

var avatarById = {};

function mapAnswerRow(r) {
  var votes = 0;
  (r.votes || []).forEach(function (v) {
    votes += v.value || 0;
    if (loginUser && loginUser.id && v.user_id === loginUser.id) myVotes[r.id] = v.value;
  });
  return {
    id: r.id,
    author: r.author_name || "Anônimo",
    authorId: r.author_id,
    avatarUrl: avatarById[r.author_id] || null,
    text: r.body || "",
    votes: votes,
    time: timeAgo(r.created_at),
    best: !!r.is_best
  };
}

function mapQuestionRow(r) {
  return {
    id: r.id,
    title: r.title || "",
    details: r.body || "",
    category: r.category || "Outros",
    askedBy: r.author_name || "Anônimo",
    authorId: r.author_id,
    avatarUrl: avatarById[r.author_id] || null,
    time: timeAgo(r.created_at),
    answers: (r.answers || []).map(mapAnswerRow)
  };
}

async function loadRemote() {
  if (!sb) return false;
  try {
    var res = await sb
      .from("questions")
      .select("id,title,body,category,author_id,author_name,created_at,answers(id,body,author_id,author_name,is_best,created_at,votes(value,user_id))")
      .order("created_at", { ascending: false })
      .order("created_at", { foreignTable: "answers", ascending: true });
    if (res.error) return false;
    myVotes = {};
    avatarById = {};
    try {
      var profs = await sb.from("profiles").select("id,avatar_url");
      if (!profs.error && profs.data) {
        profs.data.forEach(function (p) {
          if (p.avatar_url) avatarById[p.id] = p.avatar_url;
        });
      }
    } catch (e) {}
    QUESTIONS = (res.data || []).map(mapQuestionRow);
    REMOTE = true;
    return true;
  } catch (e) {
    return false;
  }
}

async function refreshAll() {
  await loadRemote();
  renderCategories();
  renderQuestions();
  renderTop();
  recomputeStats();
  var q = findOpen();
  if (q) renderAnswers(q);
}

function resumePending() {
  if (state.pendingAction === "ask") {
    document.getElementById("askForm").hidden = false;
    document.getElementById("askTitle").focus();
  } else if (state.pendingAction === "answer") {
    document.getElementById("ansText").focus();
  }
  state.pendingAction = "";
}

async function init() {
  var sel = document.getElementById("askCategory");
  sel.innerHTML = CATEGORIES.map(function (c) {
    return '<option value="' + esc(c[0]) + '">' + esc(c[0]) + "</option>";
  }).join("");

  document.getElementById("respCatList").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-cat]");
    if (!btn) return;
    state.category = btn.getAttribute("data-cat");
    renderCategories();
    renderQuestions();
  });

  document.getElementById("respFilter").addEventListener("input", function (e) {
    state.filter = e.target.value;
    renderQuestions();
  });

  document.getElementById("questionList").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-open]");
    if (btn) openQuestion(btn.getAttribute("data-open"));
  });

  document.getElementById("respBack").addEventListener("click", closeQuestion);

  document.getElementById("askToggle").addEventListener("click", function () {
    if (!requireLogin("ask")) return;
    var form = document.getElementById("askForm");
    form.hidden = !form.hidden;
    if (!form.hidden) document.getElementById("askTitle").focus();
  });

  document.getElementById("askForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var title = document.getElementById("askTitle").value.trim();
    if (!title) return;
    var name = document.getElementById("askName").value.trim() || (loginUser && loginUser.name) || "Anônimo";
    var category = document.getElementById("askCategory").value;
    var details = document.getElementById("askDetails").value.trim();

    if (sb && REMOTE && loginUser && loginUser.id) {
      var ins = await sb
        .from("questions")
        .insert({ title: title, body: details, category: category, author_id: loginUser.id, author_name: name })
        .select("id,title,body,category,author_id,author_name,created_at,answers(id,body,author_id,author_name,is_best,created_at,votes(value,user_id))")
        .single();
      if (ins.error) {
        loginError(ins.error.message);
        openLogin();
        return;
      }
      QUESTIONS.unshift(mapQuestionRow(ins.data));
    } else {
      QUESTIONS.unshift({
        id: Date.now(),
        title: title,
        category: category,
        details: details,
        askedBy: name,
        authorId: loginUser && loginUser.id,
        time: "agora",
        answers: []
      });
      state.myQuestions++;
      state.points += 5;
    }
    setMyName(name);
    e.target.reset();
    document.getElementById("askForm").hidden = true;
    state.category = "Todas";
    state.filter = "";
    document.getElementById("respFilter").value = "";
    renderCategories();
    renderQuestions();
    renderTop();
    recomputeStats();
    openQuestion(QUESTIONS[0].id);
  });

  document.getElementById("answerForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!requireLogin("answer")) return;
    var q = findOpen();
    if (!q) return;
    var text = document.getElementById("ansText").value.trim();
    if (!text) return;
    var name = document.getElementById("ansName").value.trim() || (loginUser && loginUser.name) || "Anônimo";

    if (sb && REMOTE && loginUser && loginUser.id) {
      var ins = await sb
        .from("answers")
        .insert({ question_id: q.id, body: text, author_id: loginUser.id, author_name: name })
        .select("id,body,author_id,author_name,is_best,created_at,votes(value,user_id)")
        .single();
      if (ins.error) {
        loginError(ins.error.message);
        openLogin();
        return;
      }
      q.answers.push(mapAnswerRow(ins.data));
    } else {
      q.answers.push({ author: name, text: text, votes: 0, time: "agora", best: false });
      state.myAnswers++;
      state.points += 10;
    }
    setMyName(name);
    e.target.reset();
    if (loginUser) {
      var rn = document.getElementById("ansName");
      if (rn) rn.value = loginUser.name;
    }
    renderAnswers(q);
    renderTop();
    recomputeStats();
  });

  document.getElementById("answerList").addEventListener("click", async function (e) {
    var bestBtn = e.target.closest("[data-best]");
    if (bestBtn) {
      var q0 = findOpen();
      if (!q0 || !REMOTE || !sb) return;
      var aid = bestBtn.getAttribute("data-best");
      var u1 = await sb.from("answers").update({ is_best: false }).eq("question_id", q0.id).eq("is_best", true);
      if (!u1.error) {
        await sb.from("answers").update({ is_best: true }).eq("id", aid);
      }
      q0.answers.forEach(function (a) {
        a.best = String(a.id) === String(aid);
      });
      renderAnswers(q0);
      return;
    }

    var btn = e.target.closest("[data-vote]");
    if (!btn) return;
    if (!requireLogin("")) return;
    var q = findOpen();
    if (!q) return;
    var idx = parseInt(btn.getAttribute("data-idx"), 10);
    var a = q.answers[idx];
    var clicked = parseInt(btn.getAttribute("data-vote"), 10);

    if (sb && REMOTE && loginUser && loginUser.id && a.id) {
      var prev = myVotes[a.id] || 0;
      var next = prev === clicked ? 0 : clicked;
      if (next === 0) {
        await sb.from("votes").delete().eq("answer_id", a.id).eq("user_id", loginUser.id);
      } else {
        await sb.from("votes").upsert(
          { answer_id: a.id, user_id: loginUser.id, value: next },
          { onConflict: "answer_id,user_id" }
        );
      }
      myVotes[a.id] = next;
      a.votes += next - prev;
    } else {
      a.votes += clicked;
    }
    var span = document.querySelector('[data-count="' + idx + '"]');
    if (span) span.textContent = a.votes;
  });

  document.getElementById("respAvatarBox").addEventListener("click", function (e) {
    if (!loginUser) {
      e.preventDefault();
      requireLogin("");
    }
  });

  document.getElementById("avatarInput").addEventListener("change", async function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file || !loginUser) return;
    var dataUrl = await fileToSquareDataURL(file);
    e.target.value = "";
    if (!dataUrl) return;
    loginUser = Object.assign({}, loginUser, { avatar_url: dataUrl });
    if (sb && loginUser.id) {
      try {
        await sb.from("profiles").update({ avatar_url: dataUrl }).eq("id", loginUser.id);
      } catch (err) {}
    } else {
      try {
        localStorage.setItem("yc.respostas.user", JSON.stringify(loginUser));
      } catch (err) {}
    }
    updateLoginUI();
    var qNow = findOpen();
    if (qNow) renderAnswers(qNow);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Backspace") return;
    var t = e.target;
    var tag = (t && t.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
    e.preventDefault();
  });

  document.getElementById("loginBtn").addEventListener("click", function () {
    if (!loginUser) openLogin();
  });

  document.getElementById("logoutBtn").addEventListener("click", async function () {
    if (sb) {
      try {
        await sb.auth.signOut();
      } catch (e) {}
    }
    saveUser(null);
    await refreshAll();
  });

  document.getElementById("loginClose").addEventListener("click", closeLogin);

  document.getElementById("loginOverlay").addEventListener("click", function (e) {
    if (e.target === e.currentTarget) closeLogin();
  });

  document.getElementById("tabEnter").addEventListener("click", function () {
    setLoginMode(false);
  });

  document.getElementById("tabCreate").addEventListener("click", function () {
    setLoginMode(true);
  });

  document.getElementById("loginForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var email = document.getElementById("loginEmail").value.trim();
    var pass = document.getElementById("loginPass").value;
    if (email.indexOf("@") < 0) {
      loginError("Digite um e-mail válido.");
      return;
    }
    if (pass.length < 6) {
      loginError("A senha precisa de pelo menos 6 caracteres.");
      return;
    }

    if (sb) {
      try {
        if (state.loginMode === "create") {
          var name = document.getElementById("loginName").value.trim() || email.split("@")[0];
          var su = await sb.auth.signUp({
            email: email,
            password: pass,
            options: { data: { name: name } }
          });
          if (su.error) {
            loginError(/already/i.test(su.error.message) ? "Esse e-mail já tem conta. Tente entrar." : su.error.message);
            return;
          }
          if (!su.data.session) {
            loginError("Conta criada! Confirme seu e-mail e depois entre.");
            return;
          }
          saveUser(userFromAuth(su.data.user));
        } else {
          var si = await sb.auth.signInWithPassword({ email: email, password: pass });
          if (si.error) {
            loginError(/invalid/i.test(si.error.message) ? "E-mail ou senha incorretos." : si.error.message);
            return;
          }
          saveUser(userFromAuth(si.data.user));
        }
      } catch (err) {
        loginError("Não deu pra entrar agora. Tente de novo.");
        return;
      }
    } else {
      var lname =
        state.loginMode === "create"
          ? document.getElementById("loginName").value.trim() || email.split("@")[0]
          : email.split("@")[0];
      saveUser({ name: lname, email: email });
    }

    e.target.reset();
    closeLogin();
    await refreshAll();
    resumePending();
  });

  setLoginMode(false);

  if (sb) {
    try {
      var sess = await sb.auth.getSession();
      if (sess.data && sess.data.session && sess.data.session.user) {
        loginUser = userFromAuth(sess.data.session.user);
        refreshProfile();
      }
    } catch (e) {}
    sb.auth.onAuthStateChange(async function (_event, session) {
      var nu = session && session.user ? userFromAuth(session.user) : null;
      var changed = (!!nu !== !!loginUser) || (nu && loginUser && nu.id !== loginUser.id);
      loginUser = nu;
      updateLoginUI();
      if (nu) refreshProfile();
      if (changed) await refreshAll();
    });
  }

  updateLoginUI();
  await refreshAll();

  if (new URLSearchParams(location.search).has("login")) openLogin();
}

init();
