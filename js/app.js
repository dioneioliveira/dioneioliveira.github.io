(function () {
  "use strict";

  var S = window.SITE || {};
  var C = S.canal || {};

  // Escolhas do painel de administração (admin.html), carregadas por js/carregar.js
  (function aplicarPainel() {
    var A = window.SITE_ADMIN || {}, AU = window.AUTO || (window.AUTO = {});
    function lista(x) { return Array.isArray(x) ? x : []; }
    var semVideo = {}; lista(A.ocultarVideos).forEach(function (id) { semVideo[id] = true; });
    var fora = function (v) { return v && !semVideo[v.id]; };
    if (S.videos) S.videos = S.videos.filter(fora);
    if (AU.videos) AU.videos = AU.videos.filter(fora);
    if (AU.shorts) AU.shorts = AU.shorts.filter(fora);
    var semLugar = {}; lista(A.ocultarLugares).forEach(function (n) { semLugar[n] = true; });
    var lugarOk = function (m) { if (semLugar[m.nome]) return false; if (m.videos) m.videos = m.videos.filter(function (id) { return !semVideo[id]; }); return true; };
    if (S.mapa) S.mapa = S.mapa.filter(lugarOk);
    if (AU.mapa) AU.mapa = AU.mapa.filter(lugarOk);
    var semProduto = {}; lista(A.ocultarProdutos).forEach(function (id) { semProduto[String(id)] = true; });
    if (AU.shopee && AU.shopee.itens) AU.shopee.itens = AU.shopee.itens.filter(function (it) { return !semProduto[String(it.id)]; });
    if (A.sorteio && typeof A.sorteio === "object") S.sorteio = Object.assign({}, S.sorteio || {}, A.sorteio);
    var secoes = lista(A.ocultarSecoes).filter(function (id) { return /^[a-z0-9-]+$/.test(id); });
    if (secoes.length) {
      var st = document.createElement("style");
      st.textContent = secoes.map(function (id) { return "#" + id + ',a[href="#' + id + '"]{display:none!important}'; }).join("");
      document.head.appendChild(st);
    }
  })();
  var T = S.temporada || {};
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                           */
  /* ------------------------------------------------------------------ */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function fmtInt(n) { return Math.round(n).toLocaleString("pt-BR"); }
  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso.length <= 10 ? iso + "T12:00:00" : iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(/\./g, "");
  }
  function fmtViews(n) {
    if (n == null) return "";
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",") + " mi views";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(".", ",").replace(",0", "") + " mil views";
    return n + " views";
  }
  // Imagens: o pacote de visualização pode trocar os endereços por cópias embutidas.
  function asset(path) { return (window.ASSETS && window.ASSETS[path]) || path; }
  function thumbUrl(id) { return (window.THUMBS && window.THUMBS[id]) || "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; }
  function frameUrl(id, n) { return (window.THUMBS && window.THUMBS[id + "_" + n]) || "https://i.ytimg.com/vi/" + id + "/hq" + n + ".jpg"; }
  function watchUrl(id) { return "https://www.youtube.com/watch?v=" + encodeURIComponent(id); }
  function playlistUrl(id) { return "https://www.youtube.com/playlist?list=" + encodeURIComponent(id); }

  var videos = (S.videos || []).slice();

  // Dados da atualização automática (js/auto.js, a cada 2 dias) por cima do config.js
  var AUTO = window.AUTO || {};
  if (AUTO.inscritos) { C.inscritos = AUTO.inscritos; C.inscritosData = AUTO.inscritosData || C.inscritosData; }
  if (AUTO.videosPublicados) C.videosPublicados = AUTO.videosPublicados;
  if (AUTO.videos && AUTO.videos.length) {
    var doConfig = {};
    videos.forEach(function (v) { doConfig[v.id] = v; });
    var recentes = AUTO.videos.map(function (a) {
      var base = doConfig[a.id];
      // Vídeo já cadastrado no config mantém título e categoria escolhidos; o resto vem do YouTube
      return base
        ? Object.assign({}, base, { data: a.data || base.data, views: a.views != null ? a.views : base.views })
        : { id: a.id, titulo: a.titulo, categoria: guessCategory(a.titulo), data: a.data, views: a.views };
    });
    var vistos = {};
    recentes.forEach(function (v) { vistos[v.id] = true; });
    videos = recentes.concat(videos.filter(function (v) { return !vistos[v.id]; }));
  }
  function findVideo(id) {
    for (var i = 0; i < videos.length; i++) if (videos[i].id === id) return videos[i];
    for (var j = 0; j < (S.videos || []).length; j++) if (S.videos[j].id === id) return S.videos[j];
    for (var k = 0; k < (AUTO.shorts || []).length; k++) if (AUTO.shorts[k].id === id) return AUTO.shorts[k];
    return { id: id, titulo: "Vídeo no YouTube", categoria: "" };
  }
  var PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>';
  function thumbHTML(id, extra) {
    return '<div class="thumb">' + (extra || "") + '<img src="' + esc(thumbUrl(id)) + '" alt="" loading="lazy"></div>';
  }

  // No arquivo HTML único, as imagens da pasta assets vêm embutidas
  if (window.ASSETS) $all('img[src^="assets/"]').forEach(function (img) { img.src = asset(img.getAttribute("src")); });

  /* ------------------------------------------------------------------ */
  /* Textos do canal                                                       */
  /* ------------------------------------------------------------------ */
  var subUrl = (C.url || "https://www.youtube.com") + "?sub_confirmation=1";
  $("#subBtn").href = subUrl;
  $("#topSub").href = subUrl;
  $("#igBtn").href = C.instagram || "#";
  $("#igHandle").textContent = C.handle || "";
  $("#heroSub").textContent = C.descricao || "";
  $("#allVideos").href = (C.url || "") + "/videos";
  if (C.temas && C.temas.length) $("#heroKicker").innerHTML = C.temas.map(esc).join(" <i></i> ");
  $("#year").textContent = "© " + new Date().getFullYear() + " DYOLIVEIRAYT";

  /* ------------------------------------------------------------------ */
  /* Hero: paisagem em neon vermelho, brasas subindo e moto na serra       */
  /* ------------------------------------------------------------------ */
  var heroCanvas = $("#heroCanvas"), heroSection = $(".hero");
  var hero = (function () {
    var ctx = heroCanvas.getContext("2d");
    var W = 0, H = 0, running = false, visible = true, t0 = performance.now();
    function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
    var r = rng(20260706);
    function ridge(base, amp) {
      var w = [1, 2, 3, 5].map(function (k) { return { f: (0.8 + r()) * k * 6.283, p: r() * 6.283, a: amp / (k * 1.2) }; });
      return function (x) { var y = base; for (var i = 0; i < 4; i++) y += w[i].a * Math.sin(w[i].f * x + w[i].p); return y; };
    }
    var back = ridge(0.62, 0.08), mid = ridge(0.74, 0.05), front = ridge(0.9, 0.025);
    var pines = [];
    for (var i = 0; i < 22; i++) pines.push({ x: r(), s: 0.6 + r() * 0.7, layer: r() > 0.5 ? 1 : 0 });
    var embers = [];
    for (var e = 0; e < 70; e++) embers.push(newEmber(true));
    function newEmber(anywhere) {
      return { x: Math.random(), y: anywhere ? Math.random() : 1.02, v: 0.0006 + Math.random() * 0.0016, s: 0.6 + Math.random() * 2.2, w: Math.random() * 6.28, hot: Math.random() > 0.7 };
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = heroCanvas.clientWidth; H = heroCanvas.clientHeight;
      heroCanvas.width = Math.round(W * dpr); heroCanvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // a pista da moto fica na borda de cima dos quadros de inscritos, sempre visível
      var st = document.querySelector(".stats");
      trilhoY = st ? st.getBoundingClientRect().top - heroSection.getBoundingClientRect().top - 2 : H * 0.6;
      draw(performance.now());
    }
    var trilhoY = 0;
    function line(fn, fill, stroke, glow) {
      ctx.beginPath(); ctx.moveTo(0, H);
      for (var x = 0; x <= W; x += 5) ctx.lineTo(x, fn(x / W) * H);
      ctx.lineTo(W, H); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.save(); ctx.shadowColor = "#FF1A1A"; ctx.shadowBlur = glow; ctx.strokeStyle = stroke; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var x2 = 0; x2 <= W; x2 += 5) { var y2 = fn(x2 / W) * H; if (x2 === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2); }
      ctx.stroke(); ctx.restore();
    }
    function pine(x, g, h, col) {
      ctx.save(); ctx.strokeStyle = col; ctx.shadowColor = "#FF1A1A"; ctx.shadowBlur = 8; ctx.lineWidth = 1.4; ctx.fillStyle = "#050505";
      ctx.beginPath();
      for (var k = 0; k < 3; k++) {
        var top = g - h + k * h * 0.25, wdt = h * (0.16 + k * 0.08);
        ctx.moveTo(x, top); ctx.lineTo(x + wdt, top + h * 0.38); ctx.lineTo(x - wdt, top + h * 0.38); ctx.closePath();
      }
      ctx.fill(); ctx.stroke(); ctx.restore();
    }
    // Moto de velocross real (imagem com a placa 17); enquanto não carrega, usa o desenho em linhas
    // Três imagens geradas no Higgsfield: 17 andando, 17 saltando e 12 (Gustavo)
    var MOTOS = {};
    [["p17", "assets/moto-velocross.png"], ["salto", "assets/moto-velocross-salto.png"], ["p12", "assets/moto-velocross-12.png"]].forEach(function (m) {
      var im = new Image(); im.onload = function () { MOTOS[m[0]] = im; }; im.src = asset(m[1]);
    });
    function bike(x, y, s, ang, qual) {
      var motoImg = MOTOS[qual] || MOTOS.p17;
      if (motoImg) {
        var h = s * 2.1, w = h * motoImg.naturalWidth / motoImg.naturalHeight;
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.shadowColor = "rgba(255,26,26,.85)"; ctx.shadowBlur = 16;
        ctx.drawImage(motoImg, -w / 2, -h, w, h);
        ctx.restore();
        return;
      }
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = "#FFFFFF"; ctx.shadowColor = "#FF1A1A"; ctx.shadowBlur = 14; ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = "round"; ctx.lineJoin = "round";
      var rr = s * 0.32;
      ctx.beginPath(); ctx.arc(-s * 0.62, -rr, rr, 0, 6.283); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 0.62, -rr, rr, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = "#FF2A2A";
      ctx.beginPath();
      ctx.moveTo(-s * 0.62, -rr); ctx.lineTo(-s * 0.1, -s * 0.72); ctx.lineTo(s * 0.35, -s * 0.72); ctx.lineTo(s * 0.62, -rr);
      ctx.moveTo(-s * 0.1, -s * 0.72); ctx.lineTo(s * 0.08, -rr * 1.1); ctx.lineTo(s * 0.35, -s * 0.72);
      ctx.moveTo(s * 0.32, -s * 0.95); ctx.lineTo(s * 0.62, -rr);
      ctx.moveTo(-s * 0.05, -s * 0.78); ctx.lineTo(s * 0.05, -s * 1.22); ctx.lineTo(s * 0.32, -s * 0.98);
      ctx.stroke();
      ctx.fillStyle = "#FF2A2A"; ctx.beginPath(); ctx.arc(s * 0.1, -s * 1.38, s * 0.17, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    function draw(t) {
      if (!W) return;
      ctx.clearRect(0, 0, W, H);
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#070707"); bg.addColorStop(0.55, "#120203"); bg.addColorStop(1, "#070707");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

      // sol vermelho, como no logo
      var sx = W * (W < 980 ? 0.5 : 0.74), sy = H * 0.6, sr = Math.min(W, H) * 0.22;
      var g = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.4);
      g.addColorStop(0, "rgba(225,6,19,.55)"); g.addColorStop(1, "rgba(225,6,19,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#8E020A"; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(7,7,7,.55)";
      for (var b = 0; b < 5; b++) ctx.fillRect(sx - sr, sy - sr * 0.1 + b * sr * 0.2, sr * 2, sr * 0.05 + b * 1.5);

      // cortes diagonais do banner
      ctx.save(); ctx.globalAlpha = 0.5;
      var sl = ctx.createLinearGradient(0, 0, W * 0.25, 0);
      sl.addColorStop(0, "rgba(225,6,19,.55)"); sl.addColorStop(1, "rgba(225,6,19,0)");
      ctx.fillStyle = sl;
      ctx.beginPath(); ctx.moveTo(0, H * 0.08); ctx.lineTo(W * 0.22, H * 0.02); ctx.lineTo(0, H * 0.3); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, H * 0.36); ctx.lineTo(W * 0.14, H * 0.3); ctx.lineTo(0, H * 0.46); ctx.closePath(); ctx.fill();
      ctx.restore();

      line(back, "#0A0A0A", "rgba(255,42,42,.55)", 8);
      pines.forEach(function (p) { if (p.layer === 0) pine(p.x * W, back(p.x) * H + 4, H * 0.1 * p.s, "rgba(255,42,42,.6)"); });
      line(mid, "#080808", "rgba(255,42,42,.8)", 12);
      pines.forEach(function (p) { if (p.layer === 1) pine(p.x * W, mid(p.x) * H + 4, H * 0.15 * p.s, "#FF2A2A"); });
      line(front, "#070707", "#FF2A2A", 16);

      // brasas subindo
      embers.forEach(function (em) {
        if (!reduceMotion) { em.y -= em.v; em.x += Math.sin(t * 0.001 + em.w) * 0.0004; }
        if (em.y < -0.02) Object.assign(em, newEmber(false));
        ctx.globalAlpha = Math.max(0, Math.min(1, em.y * 1.4));
        ctx.fillStyle = em.hot ? "#FFB347" : "#FF2A2A";
        ctx.shadowColor = "#FF2A2A"; ctx.shadowBlur = 6;
        ctx.fillRect(em.x * W, em.y * H, em.s, em.s);
      });
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;

      // pista em neon e moto de velocross (placa 17) atravessando com um salto na rampa
      var j0 = 0.32, j1 = 0.52, rampX = j0 * W;
      ctx.save();
      ctx.strokeStyle = "rgba(255,42,42,.55)"; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -((t || 0) * 0.05) % 18;
      ctx.beginPath(); ctx.moveTo(0, trilhoY); ctx.lineTo(W, trilhoY); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#3A1A10"; ctx.strokeStyle = "#FF2A2A"; ctx.shadowColor = "#FF1A1A"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(rampX - 46, trilhoY); ctx.lineTo(rampX, trilhoY - 16); ctx.lineTo(rampX + 4, trilhoY); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      var cycle = 9000, ride = 6000, bt = reduceMotion ? 2400 : (t - t0) % cycle;
      if (bt < ride) {
        var u = bt / ride, bx = -0.08 + u * 1.16;
        var fy = function (x) { return trilhoY + Math.sin(x * 40) * 1.2; };
        var lift = 0;
        if (bx > j0 && bx < j1) lift = Math.sin((bx - j0) / (j1 - j0) * Math.PI) * Math.min(H * 0.12, 95);
        var ang = lift ? -0.32 * Math.cos((bx - j0) / (j1 - j0) * Math.PI) : 0;
        var s = Math.min(34, Math.max(24, W * 0.022));
        if (!lift && !reduceMotion) {
          ctx.fillStyle = "rgba(190,120,70,.55)";
          for (var d = 0; d < 4; d++) { ctx.beginPath(); ctx.arc(bx * W - s * (1.35 + d * 0.35), fy(bx) - 3 - Math.random() * 8, 1.5 + Math.random() * 2.5, 0, 6.283); ctx.fill(); }
        }
        // alterna os pilotos a cada passagem: 17 (com a imagem de salto na rampa) e 12
        var volta = Math.floor(Math.max(0, (t || 0) - t0) / cycle) % 2;
        bike(bx * W, fy(bx) - lift, s, ang, volta ? "p12" : (lift > 6 ? "salto" : "p17"));
      }
    }
    function loop(t) { if (!running) return; draw(t); requestAnimationFrame(loop); }
    function start() { if (!running && visible && !reduceMotion) { running = true; requestAnimationFrame(loop); } }
    function stop() { running = false; }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); else stop(); }).observe(heroSection);
    }
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
    return { resize: resize, start: start, jump: function () { t0 = performance.now(); } };
  })();
  var resizeT;
  window.addEventListener("resize", function () { clearTimeout(resizeT); resizeT = setTimeout(hero.resize, 150); });

  /* ------------------------------------------------------------------ */
  /* Contador de inscritos                                                 */
  /* ------------------------------------------------------------------ */
  var MILESTONES = [
    [1000, "1 mil"], [5000, "5 mil"], [10000, "10 mil"], [25000, "25 mil"], [50000, "50 mil"],
    [100000, "100 mil · Placa de Prata"], [250000, "250 mil"], [500000, "500 mil"], [1000000, "1 milhão · Placa de Ouro"]
  ];
  var odo = $("#odometer"), currentSubs = null;
  function renderOdometer(n) {
    var str = fmtInt(n), want = str.replace(/\d/g, "d");
    var shape = $all(".odo-digit, .odo-sep", odo).map(function (e) { return e.classList.contains("odo-sep") ? "." : "d"; }).join("");
    if (shape !== want) {
      odo.innerHTML = str.split("").map(function (ch) {
        if (!/\d/.test(ch)) return '<span class="odo-sep">' + ch + "</span>";
        var strip = ""; for (var d = 0; d <= 9; d++) strip += "<span>" + d + "</span>";
        return '<span class="odo-digit"><span class="odo-strip">' + strip + "</span></span>";
      }).join("");
      void odo.offsetHeight;
    }
    var digits = str.replace(/\D/g, "").split("");
    $all(".odo-strip", odo).forEach(function (s, i) { s.style.transform = "translateY(-" + (digits[i] * 1.05) + "em)"; });
    odo.setAttribute("aria-label", str + " inscritos");
  }
  function renderMilestone(n) {
    var from = 0, goal = MILESTONES[MILESTONES.length - 1];
    for (var i = 0; i < MILESTONES.length; i++) if (n < MILESTONES[i][0]) { goal = MILESTONES[i]; from = i ? MILESTONES[i - 1][0] : 0; break; }
    var pct = Math.max(0, Math.min(1, (n - from) / (goal[0] - from)));
    $("#msFrom").textContent = fmtInt(from);
    $("#msGoal").textContent = goal[1];
    $("#msFill").style.width = (pct * 100).toFixed(1) + "%";
    var left = goal[0] - n;
    $("#msNote").innerHTML = left > 0
      ? "Faltam <strong>" + fmtInt(left) + " inscritos</strong> para os " + esc(goal[1].split(" ·")[0]) + ". Bora acelerar essa meta!"
      : "Meta batida! Valeu, família.";
  }
  function setSubs(n, live) {
    var prev = currentSubs; currentSubs = n;
    renderOdometer(n); renderMilestone(n);
    var st = $("#counterStatus");
    st.textContent = live ? "ao vivo" : "registro de " + (C.inscritosData || "");
    st.classList.toggle("live", !!live);
    if (prev != null && live) MILESTONES.forEach(function (m) { if (prev < m[0] && n >= m[0]) confetti(); });
  }
  var hasApi = !!(C.apiKey && C.channelId);
  function fetchStats() {
    return fetch("https://www.googleapis.com/youtube/v3/channels?part=statistics&id=" + encodeURIComponent(C.channelId) + "&key=" + encodeURIComponent(C.apiKey))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var it = j.items && j.items[0];
        if (!it || it.statistics.hiddenSubscriberCount) throw new Error("canal não encontrado ou contagem oculta");
        setSubs(Number(it.statistics.subscriberCount), true);
        var vc = $("#tileVideos"); if (vc) vc.textContent = fmtInt(Number(it.statistics.videoCount));
      });
  }
  renderOdometer(0);
  setTimeout(function () {
    if (hasApi) {
      fetchStats().catch(function (e) { console.warn("[contador] usando o último registro:", e.message); setSubs(C.inscritos || 0, false); });
      setInterval(function () { fetchStats().catch(function () {}); }, Math.max(30, C.atualizarACadaSegundos || 60) * 1000);
    } else setSubs(C.inscritos || 0, false);
  }, 300);
  $("#msFlag").addEventListener("click", function () { confetti(); });

  var pilots = (S.equipe || []).filter(function (m) { return m.numero; });
  $("#statTiles").innerHTML =
    '<div class="tile"><span class="label">Vídeos publicados</span><b id="tileVideos">' + fmtInt(C.videosPublicados || videos.length) + "</b></div>" +
    '<div class="tile"><span class="label">Playlists</span><b>' + (S.playlists || []).length + "</b></div>" +
    pilots.slice(0, 2).map(function (p) {
      return '<div class="tile tile-plate"><span class="label">Piloto</span><b>' + esc(p.numero) + '</b><span class="name">' + esc(p.nome) + "</span></div>";
    }).join("");

  /* ------------------------------------------------------------------ */
  /* Equipe                                                                */
  /* ------------------------------------------------------------------ */
  $("#crew").innerHTML = (S.equipe || []).map(function (m) {
    var initials = m.nome.split(" ").map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    var avatar = m.foto
      ? '<span class="avatar"><img src="' + esc(asset(m.foto)) + '" alt="Foto de ' + esc(m.nome) + '" loading="lazy">' +
        (m.numero ? '<b class="avatar-num">' + esc(m.numero) + "</b>" : "") + "</span>"
      : m.numero ? '<span class="plate">' + esc(m.numero) + "</span>" : '<span class="plate initials">' + esc(initials) + "</span>";
    return '<article class="member">' + avatar + '<div class="member-txt"><h3>' + esc(m.nome) +
      (m.apelido ? ' <small>“' + esc(m.apelido) + "”</small>" : "") +
      "</h3><p>" + esc(m.papel) + "</p></div></article>";
  }).join("");

  /* ------------------------------------------------------------------ */
  /* Desafio 2027: contagem e cartões (dados em config.js → desafio2027)   */
  /* ------------------------------------------------------------------ */
  (function () {
    var D = S.desafio2027 || {}, sec = $("#desafio2027");
    if (!sec) return;
    var itens = D.itens || [];
    if (!itens.length) {
      sec.hidden = true;
      var link = $('.nav a[href="#desafio2027"]'); if (link) link.hidden = true;
      return;
    }
    $("#desafioLead").textContent = D.lead || "";
    $("#desafioSub").href = subUrl;

    // Contagem: antes de 2027 mostra os dias que faltam; durante o ano, o dia do desafio; depois, o total
    var DIA = 86400000, box = $("#desafioContagem");
    var ini = Date.parse(D.inicio || "2027-01-01T00:00:00-03:00"), fim = Date.parse(D.fim || "2028-01-01T00:00:00-03:00");
    if (isNaN(ini) || isNaN(fim) || fim <= ini) { box.hidden = true; } else {
      var agora = Date.now(), total = Math.round((fim - ini) / DIA), num, rotulo, legenda;
      if (agora < ini) {
        num = Math.ceil((ini - agora) / DIA); rotulo = "Contagem regressiva"; legenda = num === 1 ? "dia para começar" : "dias para começar";
      } else if (agora < fim) {
        num = Math.floor((agora - ini) / DIA) + 1; rotulo = "Desafio em andamento"; legenda = "dia de " + total;
      } else {
        num = total; rotulo = "Desafio concluído"; legenda = "dias de aventura";
      }
      box.innerHTML = '<span class="label">' + rotulo + "</span><b>" + num + '</b><span class="ch-count-sub">' + legenda + "</span>";
    }

    // Barra de progresso da meta (ex.: 1.000 km no Strava). O total vem de AUTO.strava.km
    function barraMeta(m) {
      if (!m || !(m.valor > 0)) return "";
      var st = (window.AUTO && window.AUTO.strava) || {}, un = m.unidade || "km";
      var fmt = function (n) { return n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }); };
      var feito = Math.max(0, Number(st.km) || 0), pct = Math.min(100, feito / m.valor * 100);
      var ini = Date.parse(D.inicio || "2027-01-01T00:00:00-03:00"), fim = Date.parse(D.fim || "2028-01-01T00:00:00-03:00");
      var agora = Date.now(), esperado = agora <= ini ? 0 : agora >= fim ? m.valor : m.valor * (agora - ini) / (fim - ini);
      var situacao;
      if (feito >= m.valor) situacao = "Meta batida!";
      else if (agora < ini) situacao = "Começa em 1º de janeiro";
      else { var dif = feito - esperado; situacao = Math.abs(dif) < 1 ? "Bem no ritmo" : dif > 0 ? fmt(dif) + " " + un + " adiantado" : fmt(-dif) + " " + un + " atrasado"; }
      var marca = esperado > 0 && esperado < m.valor ? '<i class="ch-ritmo" style="left:' + (esperado / m.valor * 100).toFixed(2) + '%" title="Onde era para estar hoje"></i>' : "";
      return '<div class="ch-meta"><div class="ch-meta-top"><b>' + fmt(feito) + " " + esc(un) + "</b><span>de " + fmt(m.valor) + " " + esc(un) + " · " + Math.floor(pct) + "%</span></div>" +
        '<div class="ch-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + m.valor + '" aria-valuenow="' + Math.round(feito) + '"><span style="width:' + pct.toFixed(2) + '%"></span>' + marca + "</div>" +
        '<div class="ch-meta-bot"><span>' + esc(situacao) + "</span>" + (m.fonte === "strava" ? "<span>Strava" + (st.atualizado ? " · atualizado em " + esc(st.atualizado) : "") + "</span>" : "") + "</div></div>";
    }

    // Caixinha dos desafios que são um evento: pendente ou concluído
    function caixinha(it) {
      var ok = it.feito === true;
      return '<div class="ch-check' + (ok ? " is-done" : "") + '"><span class="ch-box" role="checkbox" aria-checked="' + ok + '" aria-disabled="true" aria-label="' + (ok ? "Concluído" : "Pendente") + '"></span>' +
        '<span class="ch-check-txt"><b>' + (ok ? "Concluído" : "Pendente") + "</b>" + (it.data ? "<small>Data: " + esc(it.data) + "</small>" : "") + "</span></div>";
    }

    $("#desafioLista").innerHTML = itens.map(function (it) {
      var tem = it.meta && it.meta.valor > 0, evento = !tem && ("feito" in it || it.data);
      return '<li class="challenge' + (it.destaque ? " challenge-feature" : "") + (it.imagem ? "" : " no-art") + '">' +
        (it.imagem ? '<div class="ch-art"><img src="' + esc(it.imagem) + '" alt="" loading="lazy" decoding="async"></div>' : "") +
        '<div class="ch-body"><span class="ch-kind">' + esc(it.tipo) + "</span><h3>" + esc(it.nome) + "</h3>" +
        (it.detalhe ? "<p>" + esc(it.detalhe) + "</p>" : "") +
        (tem ? barraMeta(it.meta) : "") + (evento ? caixinha(it) : "") +
        (it.serie || it.video
          ? '<div class="ch-foot">' + (it.serie ? '<span class="ch-status">Série no canal</span>' : "") +
            (it.video ? '<button type="button" class="ep-btn" data-video="' + esc(it.video) + '">▶ Ver no vídeo</button>' : "") + "</div>"
          : "") +
        "</div></li>";
    }).join("");
  })();

  /* ------------------------------------------------------------------ */
  /* Roleta da aventura: sorteia o tema do próximo vídeo                   */
  /* ------------------------------------------------------------------ */
  (function () {
    var opts = (S.roleta || []).filter(function (o) { return o.nome && o.peso > 0; });
    var canvas = $("#wheelCanvas");
    if (!opts.length || !canvas) { var sec = $("#roleta"); if (sec) sec.hidden = true; return; }
    var ctx = canvas.getContext("2d");
    var TAU = Math.PI * 2;
    var total = opts.reduce(function (t, o) { return t + o.peso; }, 0);
    function aleatorio() {
      if (window.crypto && window.crypto.getRandomValues) { var u = new Uint32Array(1); window.crypto.getRandomValues(u); return u[0] / 4294967296; }
      return Math.random();
    }
    // Cada atividade entra duas vezes (ou o número em "vezes"), em posições sorteadas e nunca lado a lado com ela mesma
    function vezes(o) { return Math.max(1, Math.round(o.vezes || 2)); }
    function embaralhar() {
      var lista = [], tent = 0, ok;
      opts.forEach(function (o, i) { for (var n = 0; n < vezes(o); n++) lista.push(i); });
      do {
        for (var j = lista.length - 1; j > 0; j--) { var r = Math.floor(aleatorio() * (j + 1)), x = lista[j]; lista[j] = lista[r]; lista[r] = x; }
        ok = lista.every(function (v, k) { return v !== lista[(k + 1) % lista.length]; });
      } while (!ok && ++tent < 500);
      return lista;
    }
    var acc = 0;
    var slices = embaralhar().map(function (i) {
      var o = opts[i], a0 = acc / total * TAU; acc += o.peso / vezes(o);
      return { o: o, i: i, a0: a0, a1: acc / total * TAU };
    });
    var bloqueadas = store("dy-roleta-off") || [];
    var rot = 0, spinning = false, girou = false, lastIdx = -1, som = store("dy-roleta-som") !== false;
    var audio = null;
    var ARTE = window.ROLETA_ARTE || null;
    function ico(o) { return ARTE ? ARTE.iconeSVG(o) : ""; }
    function opPorNome(n) { for (var i = 0; i < opts.length; i++) if (opts[i].nome === n) return opts[i]; return { nome: n }; }

    function luminance(hex) {
      var h = hex.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&");
      var n = parseInt(h, 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    }
    function idxAt(angleFromTop) {
      var a = ((angleFromTop % TAU) + TAU) % TAU;
      for (var i = 0; i < slices.length; i++) if (a >= slices[i].a0 && a < slices[i].a1) return i;
      return slices.length - 1;
    }
    function draw(t) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var size = canvas.clientWidth || 360;
      if (canvas.width !== Math.round(size * dpr)) { canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var c = size / 2, R = c - 14;
      ctx.clearRect(0, 0, size, size);
      // aro externo com lâmpadas
      ctx.beginPath(); ctx.arc(c, c, c - 2, 0, TAU); ctx.fillStyle = "#0B0B0B"; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = "#E10613"; ctx.shadowColor = "#FF2A2A"; ctx.shadowBlur = 16; ctx.stroke(); ctx.shadowBlur = 0;
      // fatias
      slices.forEach(function (sl) {
        var a0 = -Math.PI / 2 + sl.a0 + rot, a1 = -Math.PI / 2 + sl.a1 + rot;
        ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, a0, a1); ctx.closePath();
        ctx.fillStyle = sl.o.cor || "#E10613"; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.stroke();
        var mid = (a0 + a1) / 2, ang = sl.a1 - sl.a0;
        var corTxt = luminance(sl.o.cor || "#E10613") > 0.6 ? "#0A0A0A" : "#FFFFFF";
        ctx.save(); ctx.translate(c, c); ctx.rotate(mid);
        // selo com o ícone, perto da borda
        var br = Math.min(R * 0.085, Math.sin(ang / 2) * R * 0.8 * 0.85), bx = R * 0.8;
        if (ARTE && window.Path2D && br > 6) {
          ctx.beginPath(); ctx.arc(bx, 0, br, 0, TAU);
          ctx.fillStyle = "rgba(0,0,0,.32)"; ctx.fill();
          ctx.lineWidth = 1.5; ctx.strokeStyle = corTxt; ctx.stroke();
          var isz = br * 1.25;
          ctx.save(); ctx.translate(bx, 0); ctx.rotate(Math.PI / 2); ctx.translate(-isz / 2, -isz / 2); ctx.scale(isz / 24, isz / 24);
          ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = corTxt;
          ctx.stroke(new Path2D(ARTE.iconeDe(sl.o))); ctx.restore();
        }
        // nome em direção ao centro (quebra em duas linhas quando é comprido)
        ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillStyle = corTxt;
        var fim = R * 0.8 - br - 6, comeco = R * 0.27, maxW = fim - comeco;
        var largura = Math.sin(ang / 2) * (comeco + maxW / 2) * 2;
        var txt = sl.o.nome.toUpperCase(), linhas = [txt];
        var fs = Math.min(size * 0.042, largura * 0.62);
        var fonte = function () { ctx.font = "italic 800 " + fs + "px Kanit, 'Arial Black', sans-serif"; };
        fonte();
        if (ctx.measureText(txt).width > maxW && txt.indexOf(" ") > 0 && largura > fs * 2.1) {
          var meio = txt.lastIndexOf(" ", Math.ceil(txt.length / 2) + 2);
          if (meio < 1) meio = txt.indexOf(" ");
          linhas = [txt.slice(0, meio), txt.slice(meio + 1)];
          fs = Math.min(fs, largura * 0.42); fonte();
        }
        var maior = function () { return Math.max.apply(null, linhas.map(function (l) { return ctx.measureText(l).width; })); };
        while (maior() > maxW && fs > 8) { fs -= 0.5; fonte(); }
        linhas.forEach(function (l, k) { ctx.fillText(l, fim, (k - (linhas.length - 1) / 2) * fs * 1.05); });
        ctx.restore();
      });
      // lâmpadas piscando no aro
      var n = 28, blink = Math.floor((t || 0) / (spinning ? 90 : 600)) % 2;
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU, on = (i % 2) === blink;
        ctx.beginPath(); ctx.arc(c + Math.cos(a) * (c - 8), c + Math.sin(a) * (c - 8), 3.2, 0, TAU);
        ctx.fillStyle = on ? "#FFE680" : "#5A1A1A"; if (on) { ctx.shadowColor = "#FFD21F"; ctx.shadowBlur = 8; }
        ctx.fill(); ctx.shadowBlur = 0;
      }
      // miolo
      ctx.beginPath(); ctx.arc(c, c, R * 0.2, 0, TAU); ctx.fillStyle = "#0B0B0B"; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = "#E10613"; ctx.stroke();
    }
    function somCtx() {
      try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); return audio; } catch (e) { return null; }
    }
    // Rufar de tambor: ruído em batidas rápidas que vão diminuindo junto com a roda
    var rufar = null;
    function iniciarRufar(dur) {
      var ac = som && somCtx(); if (!ac) return;
      var len = Math.ceil(ac.sampleRate * 0.05), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      var filtro = ac.createBiquadFilter(); filtro.type = "bandpass"; filtro.frequency.value = 1800; filtro.Q.value = 0.8;
      var ganho = ac.createGain(); ganho.gain.value = 0.35; filtro.connect(ganho); ganho.connect(ac.destination);
      var t = ac.currentTime, fim = t + dur / 1000;
      while (t < fim) {
        var p = (t - ac.currentTime) / (dur / 1000), intervalo = 0.045 + p * p * 0.12;
        var src = ac.createBufferSource(); src.buffer = buf; var g = ac.createGain(); g.gain.value = 0.9 - p * 0.6;
        src.connect(g); g.connect(filtro); src.start(t); t += intervalo;
      }
      rufar = ganho;
    }
    // Fanfarra do resultado: acorde de "metais" subindo
    function fanfarra(triste) {
      var ac = som && somCtx(); if (!ac) return;
      var notas = triste ? [392, 349, 294] : [523, 659, 784, 1047], t = ac.currentTime + 0.05;
      notas.forEach(function (f, k) {
        var o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
        o.type = "sawtooth"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 2400;
        var ini = t + k * (triste ? 0.22 : 0.12), dur = k === notas.length - 1 ? 0.9 : 0.2;
        g.gain.setValueAtTime(0.0001, ini); g.gain.exponentialRampToValueAtTime(0.12, ini + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ini + dur);
        o.connect(lp); lp.connect(g); g.connect(ac.destination); o.start(ini); o.stop(ini + dur + 0.05);
      });
    }
    function tick() {
      if (!som) return;
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = "square"; o.frequency.value = 1400;
        g.gain.setValueAtTime(0.06, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.04);
        o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.05);
      } catch (e) { /* sem som, tudo bem */ }
    }
    function liberada(o) { return bloqueadas.indexOf(o.nome) < 0; }
    // Sorteia só entre as atividades liberadas; as bloqueadas continuam na roda, mas a roda nunca para nelas
    function sortear() {
      var livres = opts.filter(liberada);
      if (!livres.length) return -1;
      var tot = livres.reduce(function (t, o) { return t + o.peso; }, 0), alvo = aleatorio() * tot, soma = 0;
      for (var i = 0; i < livres.length; i++) { soma += livres[i].peso; if (alvo < soma) return opts.indexOf(livres[i]); }
      return opts.indexOf(livres[livres.length - 1]);
    }
    function renderAllow() {
      $("#wheelAllow").innerHTML = opts.map(function (o) {
        var on = liberada(o);
        return '<button type="button" class="allow-chip" aria-pressed="' + on + '" data-nome="' + esc(o.nome) + '" style="--cor:' + esc(o.cor) + '">' +
          '<span class="allow-ico">' + ico(o) + "</span>" + esc(o.nome) + '<span class="allow-state">' + (on ? "Liberada" : "Bloqueada") + "</span></button>";
      }).join("");
      var n = opts.filter(liberada).length;
      $("#wheelAllowCount").textContent = n + " de " + opts.length;
    }
    function renderHistory() {
      var h = store("dy-roleta") || [];
      $("#wheelHistory").innerHTML = h.length ? h.map(function (x) {
        var d = new Date(x.quando);
        return "<li>" + ico(opPorNome(x.nome)) + "<strong>" + esc(x.nome) + "</strong><span>" + esc(d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })) + "</span></li>";
      }).join("") : '<li class="empty">Nenhum giro ainda.</li>';
    }
    function spin() {
      if (spinning) return;
      if (som) { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume && audio.resume(); } catch (e) {} }
      var k = sortear();
      if (k < 0) {
        $("#wheelResultName").textContent = "Tudo bloqueado";
        $("#wheelResultMsg").textContent = "Libere pelo menos uma atividade em \"Atividades liberadas hoje\" para girar.";
        $("#wheelAllowBox").open = true;
        return;
      }
      var dela = slices.filter(function (x) { return x.i === k; });
      var sl = dela[Math.floor(aleatorio() * dela.length)], w = sl.a1 - sl.a0;
      var dentro = sl.a0 + w * (0.15 + 0.7 * Math.random()); // nunca para em cima da linha
      var atual = ((rot % TAU) + TAU) % TAU;
      var delta = ((-dentro - atual) % TAU + TAU) % TAU;
      var voltas = reduceMotion ? 1 : 5 + Math.floor(Math.random() * 3);
      var from = rot, to = rot + voltas * TAU + delta;
      var dur = reduceMotion ? 1200 : 5200 + Math.random() * 1200, t0 = performance.now();
      iniciarRufar(dur);
      spinning = true; girou = true;
      var btn = $("#wheelSpin"); btn.disabled = true; btn.textContent = "...";
      $("#wheelResult").classList.remove("show");
      var cena = $("#wheelScene"); cena.hidden = true; cena.classList.remove("show"); $("#wheelSceneArt").innerHTML = "";
      $("#wheelResultName").textContent = "Girando...";
      $("#wheelResultMsg").textContent = "Segura a emoção!";
      (function frame(now) {
        var p = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - p, 4); // desacelera no final, como uma roleta de verdade
        rot = from + (to - from) * e;
        var i = idxAt(-rot);
        if (i !== lastIdx) { lastIdx = i; tick(); var pt = $(".wheel-pointer"); pt.classList.remove("hit"); void pt.offsetWidth; pt.classList.add("hit"); }
        draw(now);
        if (p < 1) return requestAnimationFrame(frame);
        spinning = false; btn.disabled = false; btn.textContent = "Girar";
        var o = sl.o;
        $("#wheelResultName").innerHTML = ico(o) + esc(o.nome);
        if (ARTE) {
          $("#wheelSceneArt").innerHTML = ARTE.cenaSVG(o);
          $("#wheelSceneName").innerHTML = ico(o) + esc(o.nome);
          $("#wheelSceneMsg").textContent = o.frase || "";
          var cenaEl = $("#wheelScene"); cenaEl.style.setProperty("--cor", o.cor || "#E10613");
          cenaEl.style.setProperty("--cor-ico", luminance(o.cor || "#E10613") < 0.3 ? "#FF2A2A" : (o.cor || "#E10613"));
          cenaEl.hidden = false; void cenaEl.offsetWidth; cenaEl.classList.add("show");
        }
        $("#wheelResultMsg").textContent = o.frase || "";
        $("#wheelResult").style.setProperty("--cor", o.cor || "#E10613");
        $("#wheelResult").style.setProperty("--cor-ico", luminance(o.cor || "#E10613") < 0.3 ? "#FF2A2A" : (o.cor || "#E10613"));
        $("#wheelResult").classList.add("show");
        var h = store("dy-roleta") || [];
        h.unshift({ nome: o.nome, quando: new Date().toISOString() });
        store("dy-roleta", h.slice(0, 8)); renderHistory();
        fanfarra(/^nada/i.test(o.nome));
        if (!/^nada/i.test(o.nome)) confetti();
      })(t0);
    }
    // Modo telão: roleta em tela cheia para gravar, com fundo verde opcional
    var secao = $("#roleta");
    function telao(ligar) {
      secao.classList.toggle("telao", ligar);
      document.body.classList.toggle("em-telao", ligar);
      if (ligar) {
        if (secao.requestFullscreen) secao.requestFullscreen().catch(function () {});
      } else {
        secao.classList.remove("verde");
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
      }
      setTimeout(function () { draw(performance.now()); }, 60);
    }
    $("#wheelTelao").addEventListener("click", function () { telao(true); });
    $("#telaoSair").addEventListener("click", function () { telao(false); });
    $("#telaoVerde").addEventListener("click", function () {
      var on = secao.classList.toggle("verde");
      this.textContent = on ? "Fundo escuro" : "Fundo verde";
    });
    document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && secao.classList.contains("telao")) telao(false); });
    document.addEventListener("keydown", function (e) {
      if (!secao.classList.contains("telao")) return;
      if (e.key === "Escape") telao(false);
      if (e.key === " " || e.code === "Space") { e.preventDefault(); spin(); }
    });
    $("#wheelSpin").addEventListener("click", spin);
    $("#wheelAgain").addEventListener("click", spin);
    $("#wheelClose").addEventListener("click", function () { var c = $("#wheelScene"); c.classList.remove("show"); c.hidden = true; });
    canvas.addEventListener("click", spin);
    $("#wheelClear").addEventListener("click", function () { store("dy-roleta", []); renderHistory(); });
    var sb = $("#wheelSound");
    function syncSom() { sb.textContent = "Som: " + (som ? "ligado" : "desligado"); sb.setAttribute("aria-pressed", String(som)); }
    sb.addEventListener("click", function () { som = !som; store("dy-roleta-som", som); syncSom(); });
    $("#wheelAllow").addEventListener("click", function (e) {
      var b = e.target.closest(".allow-chip"); if (!b || spinning) return;
      var nome = b.getAttribute("data-nome"), pos = bloqueadas.indexOf(nome);
      if (pos < 0) bloqueadas.push(nome); else bloqueadas.splice(pos, 1);
      store("dy-roleta-off", bloqueadas); renderAllow();
    });
    $("#wheelAllowAll").addEventListener("click", function () { bloqueadas = []; store("dy-roleta-off", bloqueadas); renderAllow(); });
    syncSom(); renderAllow(); renderHistory();
    // giro "de vitrine" ocioso, bem devagar, enquanto ninguém gira
    var visivel = false;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visivel = es[0].isIntersecting; }).observe(canvas);
    var idle = function (now) {
      if (!spinning && !girou && !reduceMotion && visivel && !document.hidden) { rot += 0.0015; draw(now); } // depois do giro, fica parada no resultado
      requestAnimationFrame(idle);
    };
    draw(0);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(0); });
    window.addEventListener("resize", function () { draw(performance.now()); });
    requestAnimationFrame(idle);
  })();

  /* ------------------------------------------------------------------ */
  /* Temporada: Rumo ao Pódio                                              */
  /* ------------------------------------------------------------------ */
  $("#seasonTitle").innerHTML = esc(T.titulo || "Rumo ao Pódio").replace(/(\S+)$/, "<em>$1</em>") +
    (T.subtitulo ? '<span style="display:block;font-size:.42em;color:var(--muted);margin-top:.4em">' + esc(T.subtitulo) + "</span>" : "");
  $("#seasonLead").textContent = T.descricao || "";
  if (T.destaque) {
    var dv = findVideo(T.destaque);
    $("#seasonFeature").outerHTML = '<button type="button" class="season-feature video" data-video="' + esc(dv.id) + '">' +
      thumbHTML(dv.id, '<span class="play" style="opacity:1;background:transparent"><span style="width:80px;height:56px;box-shadow:var(--glow)">' + PLAY + "</span></span>") +
      '<div class="meta"><span class="cat">Episódio em destaque</span><span>' + esc(fmtDate(dv.data)) + "</span></div><h3>" + esc(dv.titulo) + "</h3></button>";
  }
  var nx = T.proxima || {};
  var hasDate = nx.data && !isNaN(new Date(nx.data));
  $("#nextRace").innerHTML = '<span class="label" style="color:#FF8A8A">Próxima largada</span><h3>' + esc(nx.nome || "Próxima etapa") + "</h3>" +
    (hasDate
      ? "<p>" + esc(nx.local || "") + (nx.local ? " · " : "") + esc(new Date(nx.data).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" })) + "</p>" +
        '<div class="countdown" id="countdown" role="timer">' + ["dias", "horas", "min", "seg"].map(function (u) { return '<div class="cd"><b data-u="' + u + '">00</b><span>' + u + "</span></div>"; }).join("") + "</div>"
      : "<p>Data a confirmar. Os avisos de corrida saem primeiro no Instagram " + esc(C.handle || "") + ".</p>") +
    (T.playlist ? '<a class="btn btn-ghost" style="justify-self:start" href="' + esc(playlistUrl(T.playlist)) + '" target="_blank" rel="noopener">Ver a playlist</a>' : "");
  if (hasDate) {
    var target = new Date(nx.data).getTime();
    var tick = function () {
      var diff = Math.max(0, target - Date.now());
      var parts = { dias: Math.floor(diff / 864e5), horas: Math.floor(diff / 36e5) % 24, min: Math.floor(diff / 6e4) % 60, seg: Math.floor(diff / 1e3) % 60 };
      $all("#countdown b").forEach(function (b) { var v = parts[b.dataset.u]; b.textContent = v < 10 ? "0" + v : v; });
    };
    tick(); setInterval(tick, 1000);
  }
  $("#partners").innerHTML = '<span class="label">Parceiros e pista</span><ul>' + (T.parceiros || []).map(function (p) {
    return "<li>" + (p.url ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.nome) + "</a>" : "<span>" + esc(p.nome) + "</span>") + "</li>";
  }).join("") + "</ul>";
  $("#timeline").innerHTML = (T.diario || []).map(function (id, i) {
    var v = findVideo(id);
    return '<li><button type="button" class="tl-btn" data-video="' + esc(id) + '"><span class="tl-n">#' + (i + 1 < 10 ? "0" : "") + (i + 1) +
      (v.data ? " · " + esc(fmtDate(v.data)) : "") + "</span>" + thumbHTML(id) + "<h4>" + esc(v.titulo) + "</h4></button></li>";
  }).join("");
  var tl = $("#timeline");
  requestAnimationFrame(function () { tl.scrollLeft = tl.scrollWidth; });

  /* ------------------------------------------------------------------ */
  /* Placar da temporada: posições e melhores voltas por etapa             */
  /* ------------------------------------------------------------------ */
  (function () {
    var linhas = (T.placar || []).filter(function (l) { return l.etapa && l.piloto; });
    if (!linhas.length) return;
    $("#placar").hidden = false; $("#navPlacar").hidden = false;
    var pilotos = (S.equipe || []).filter(function (m) { return m.numero; });
    var CORES = { "17": "#E10613", "12": "#FF8A00" };
    function cor(n, i) { return CORES[n] || ["#E10613", "#FF8A00", "#3FA4DB", "#3FA34D"][i % 4]; }
    function seg(t) { if (!t) return null; var p = String(t).split(":"); return p.length > 1 ? (+p[0]) * 60 + parseFloat(p[1]) : parseFloat(p[0]); }
    function fmtSeg(x) { var m = Math.floor(x / 60), r = x - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); }
    var etapas = [];
    linhas.forEach(function (l) { if (etapas.indexOf(l.etapa) < 0) etapas.push(l.etapa); });
    var numeros = [];
    linhas.forEach(function (l) { var n = String(l.piloto); if (numeros.indexOf(n) < 0) numeros.push(n); });
    function nome(n) { var p = pilotos.filter(function (x) { return x.numero === n; })[0]; return p ? p.nome : "Piloto " + n; }
    function de(n) { return linhas.filter(function (l) { return String(l.piloto) === n; }); }

    $("#placarCards").innerHTML = numeros.map(function (n, i) {
      var ls = de(n), pos = ls.map(function (l) { return l.posicao; }).filter(Boolean);
      var melhorPos = pos.length ? Math.min.apply(null, pos) : null;
      var voltas = ls.map(function (l) { return seg(l.melhorVolta); }).filter(function (x) { return x; });
      var melhorVolta = voltas.length ? Math.min.apply(null, voltas) : null;
      var podios = pos.filter(function (x) { return x <= 3; }).length;
      return '<div class="placar-card" style="--cor:' + cor(n, i) + '"><span class="plate">' + esc(n) + "</span><div><h3>" + esc(nome(n)) + "</h3><dl>" +
        "<div><dt>Etapas</dt><dd>" + ls.length + "</dd></div>" +
        "<div><dt>Melhor posição</dt><dd>" + (melhorPos ? melhorPos + "º" : "–") + "</dd></div>" +
        "<div><dt>Pódios</dt><dd>" + podios + "</dd></div>" +
        "<div><dt>Melhor volta</dt><dd>" + (melhorVolta ? fmtSeg(melhorVolta) : "–") + "</dd></div></dl></div></div>";
    }).join("");

    var modo = "posicao";
    function grafico() {
      var svg = $("#placarSvg"), W = 640, H = 300, m = { l: 52, r: 18, t: 18, b: 44 };
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      var valor = function (l) { return modo === "posicao" ? l.posicao : seg(l.melhorVolta); };
      var vals = linhas.map(valor).filter(function (x) { return x; });
      if (!vals.length) { svg.innerHTML = '<text x="' + W / 2 + '" y="' + H / 2 + '" text-anchor="middle" fill="#A6A6A6" font-size="14">Sem dados de ' + (modo === "posicao" ? "posição" : "volta") + " ainda.</text>"; $("#placarLegenda").innerHTML = ""; return; }
      var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
      if (modo === "posicao") { min = 1; max = Math.max(max, 3); } else { var folga = Math.max(0.5, (max - min) * 0.15); min -= folga; max += folga; }
      // posição e tempo: quanto menor, melhor, então o melhor fica em cima
      var y = function (v) { return m.t + (v - min) / (max - min || 1) * (H - m.t - m.b); };
      var x = function (i) { return etapas.length === 1 ? (W + m.l - m.r) / 2 : m.l + i * (W - m.l - m.r) / (etapas.length - 1); };
      var g = "";
      var ticks = [];
      if (modo === "posicao") { for (var p = 1; p <= max; p++) if (max <= 12 || p % 2 === 1) ticks.push(p); }
      else { for (var k = 0; k <= 4; k++) ticks.push(min + k * (max - min) / 4); }
      ticks.forEach(function (t) {
        g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="#262626"/>' +
          '<text x="' + (m.l - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end" fill="#A6A6A6" font-size="11" font-family="DM Mono, monospace">' + (modo === "posicao" ? t + "º" : fmtSeg(t)) + "</text>";
      });
      if (modo === "posicao") g += '<rect x="' + m.l + '" y="' + (y(1) - 6) + '" width="' + (W - m.l - m.r) + '" height="' + (y(3) - y(1) + 12) + '" fill="rgba(255,210,31,.06)"/><text x="' + (W - m.r - 4) + '" y="' + (y(1) - 8 + 4) + '" text-anchor="end" fill="#FFD21F" font-size="10" font-family="DM Mono, monospace">PÓDIO</text>';
      etapas.forEach(function (e, i) { g += '<text x="' + x(i) + '" y="' + (H - m.b + 20) + '" text-anchor="middle" fill="#A6A6A6" font-size="11" font-family="DM Mono, monospace">' + esc(e) + "</text>"; });
      numeros.forEach(function (n, k) {
        var pts = etapas.map(function (e, i) { var l = de(n).filter(function (z) { return z.etapa === e; })[0]; var v = l && valor(l); return v ? [x(i), y(v), v, l] : null; }).filter(Boolean);
        if (!pts.length) return;
        var c = cor(n, k);
        g += '<polyline fill="none" stroke="' + c + '" stroke-width="3" stroke-linejoin="round" points="' + pts.map(function (p) { return p[0] + "," + p[1]; }).join(" ") + '"/>';
        pts.forEach(function (p, j) {
          var ult = j === pts.length - 1;
          g += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (ult ? 7 : 5) + '" fill="' + (ult ? c : "#070707") + '" stroke="' + c + '" stroke-width="2.5"><title>' + esc(nome(n) + " · " + p[3].etapa + ": " + (modo === "posicao" ? p[2] + "º" : fmtSeg(p[2]))) + "</title></circle>";
          if (ult) g += '<text x="' + (p[0] + (p[0] > W - 80 ? -10 : 10)) + '" y="' + (p[1] - 10) + '" text-anchor="' + (p[0] > W - 80 ? "end" : "start") + '" fill="' + c + '" font-size="12" font-weight="800" font-family="Kanit, sans-serif" font-style="italic">' + (modo === "posicao" ? p[2] + "º" : fmtSeg(p[2])) + "</text>";
        });
      });
      svg.innerHTML = g;
      $("#placarLegenda").innerHTML = numeros.map(function (n, k) { return '<span><i style="background:' + cor(n, k) + '"></i>' + esc(n + " · " + nome(n)) + "</span>"; }).join("") +
        '<span class="nota">' + (modo === "posicao" ? "Mais alto = melhor colocação" : "Mais alto = volta mais rápida") + "</span>";
    }
    $("#placarModo").addEventListener("click", function (e) {
      var b = e.target.closest("[data-modo]"); if (!b) return;
      modo = b.getAttribute("data-modo");
      $all("#placarModo .chip").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      grafico();
    });
    grafico();
    $("#placarTabela").innerHTML = "<thead><tr><th>Etapa</th><th>Data</th><th>Local</th><th>Piloto</th><th>Posição</th><th>Melhor volta</th><th></th></tr></thead><tbody>" +
      linhas.map(function (l) {
        return "<tr><td>" + esc(l.etapa) + "</td><td>" + esc(fmtDate(l.data || "")) + "</td><td>" + esc(l.local || "") + "</td><td><b>" + esc(l.piloto) + "</b> " + esc(nome(String(l.piloto))) +
          '</td><td><span class="pos' + (l.posicao <= 3 ? " pos-" + l.posicao : "") + '">' + (l.posicao ? l.posicao + "º" : "–") + "</span></td><td>" + esc(l.melhorVolta || "–") + "</td><td>" +
          (l.video ? '<button type="button" class="link-btn" data-video="' + esc(l.video) + '">▶ Vídeo</button>' : "") + "</td></tr>";
      }).join("") + "</tbody>";
  })();

  /* ------------------------------------------------------------------ */
  /* Vídeos                                                                */
  /* ------------------------------------------------------------------ */
  var videoFilter = store("dy-vfilter") || "Todos";
  function videoCard(v, feat) {
    var info = '<div class="meta"><span class="cat">' + esc(v.categoria) + "</span>" + (v.data ? "<span>" + esc(fmtDate(v.data)) + "</span>" : "") +
      (v.views != null ? "<span>" + esc(fmtViews(v.views)) + "</span>" : "") + "</div>";
    var th = thumbHTML(v.id, '<span class="play"><span>' + PLAY + "</span></span>");
    if (feat) return '<button type="button" class="video video-feat" data-video="' + esc(v.id) + '">' + th +
      '<div class="feat-text"><span class="feat-tag">Mais recente</span><h3>' + esc(v.titulo) + "</h3>" + info + "</div></button>";
    return '<button type="button" class="video" data-video="' + esc(v.id) + '">' + th + "<h3>" + esc(v.titulo) + "</h3>" + info + "</button>";
  }
  function renderVideos() {
    var cats = ["Todos"];
    videos.forEach(function (v) { if (v.categoria && cats.indexOf(v.categoria) < 0) cats.push(v.categoria); });
    if (cats.indexOf(videoFilter) < 0) videoFilter = "Todos";
    $("#videoFilters").innerHTML = cats.map(function (c) {
      return '<button type="button" class="chip" aria-pressed="' + (c === videoFilter) + '" data-f="' + esc(c) + '">' + esc(c) + "</button>";
    }).join("");
    var list = videos.filter(function (v) { return videoFilter === "Todos" || v.categoria === videoFilter; });
    $("#videoFeature").innerHTML = list.length ? videoCard(list[0], true) : "";
    $("#videoGrid").innerHTML = list.slice(1, 13).map(function (v) { return videoCard(v); }).join("");
  }
  $("#videoFilters").addEventListener("click", function (e) {
    var b = e.target.closest(".chip"); if (!b) return;
    videoFilter = b.dataset.f; store("dy-vfilter", videoFilter); renderVideos();
  });
  renderVideos();

  // Qualquer elemento com data-video abre o player
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-video]"); if (!b) return;
    e.preventDefault();
    openVideo(findVideo(b.getAttribute("data-video")));
  });
  function openVideo(v) {
    var embed = window.location.protocol !== "file:" && !window.NO_EMBED;
    var media = embed
      ? '<div class="modal-media"><iframe src="https://www.youtube-nocookie.com/embed/' + esc(v.id) + '?autoplay=1&rel=0" title="' + esc(v.titulo) +
        '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>'
      : '<div class="modal-media"><img src="' + esc(thumbUrl(v.id)) + '" alt=""></div>';
    openModal(media + '<div class="modal-text"><div class="meta"><span class="cat">' + esc(v.categoria || "") + "</span>" +
      (v.data ? "<span>" + esc(fmtDate(v.data)) + "</span>" : "") + '</div><h3 id="modalTitle">' + esc(v.titulo) + "</h3>" +
      '<p><a class="btn btn-red" href="' + esc(watchUrl(v.id)) + '" target="_blank" rel="noopener">Assistir no YouTube</a></p></div>');
  }

  function guessCategory(title) {
    var t = title.toLowerCase();
    if (/velocross|motocross|moto|corrida|pista|largada|gate|treino|minimoto/.test(t)) return "Velocross";
    if (/camping|acamp|barraca|colch/.test(t)) return "Camping";
    if (/trilha|tr4|off.?road|pesca/.test(t)) return "Trilha";
    if (/cachoeira|aventura|drift|sandboard|skim|kart|quadri/.test(t)) return "Aventura";
    return "Vlog";
  }
  function fetchVideos() {
    var base = "https://www.googleapis.com/youtube/v3/";
    fetch(base + "playlistItems?part=snippet&maxResults=25&playlistId=UU" + C.channelId.slice(2) + "&key=" + encodeURIComponent(C.apiKey))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.items || !j.items.length) throw new Error("sem vídeos");
        var fresh = j.items.map(function (it) {
          var sn = it.snippet;
          return { id: sn.resourceId.videoId, titulo: sn.title, categoria: guessCategory(sn.title), data: sn.publishedAt.slice(0, 10) };
        });
        return fetch(base + "videos?part=statistics,contentDetails&id=" + fresh.map(function (v) { return v.id; }).join(",") + "&key=" + encodeURIComponent(C.apiKey))
          .then(function (r) { return r.json(); })
          .then(function (d) {
            var info = {};
            (d.items || []).forEach(function (it) { info[it.id] = it; });
            videos = fresh.filter(function (v) {
              var it = info[v.id]; if (!it) return true;
              v.views = Number(it.statistics.viewCount);
              var m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(it.contentDetails.duration || "");
              var secs = m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 999;
              return secs > 70; // deixa os Shorts de fora
            });
            renderVideos();
          });
      })
      .catch(function (e) { console.warn("[vídeos] usando a lista do config.js:", e.message); });
  }
  if (hasApi && C.buscarVideosRecentes) fetchVideos();

  /* ------------------------------------------------------------------ */
  /* Shorts: carrossel vertical, vindo da atualização automática           */
  /* ------------------------------------------------------------------ */
  var shorts = (AUTO.shorts || []).slice(0, 12);
  function tituloShort(t) { return (t || "").replace(/#\S+/g, "").replace(/@\S+/g, "").replace(/\s+/g, " ").trim() || "Short do canal"; }
  if (shorts.length) {
    $("#shorts").hidden = false;
    $("#shortsTrilho").innerHTML = shorts.map(function (v) {
      return '<button type="button" class="short" data-short="' + esc(v.id) + '">' +
        '<span class="short-capa"><img src="https://i.ytimg.com/vi/' + esc(v.id) + '/oardefault.jpg" alt="" loading="lazy" onload="if(this.naturalWidth<400&&!this.dataset.troca){this.dataset.troca=1;this.src=this.src.replace(\'oardefault\',\'hqdefault\')}"></span>' +
        '<span class="short-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg></span>' +
        '<span class="short-info"><b>' + esc(tituloShort(v.titulo)) + "</b>" + (v.views != null ? "<small>" + esc(fmtViews(v.views)) + "</small>" : "") + "</span></button>";
    }).join("");
    $("#shortsTrilho").addEventListener("click", function (e) {
      var b = e.target.closest("[data-short]"); if (!b) return;
      var id = b.getAttribute("data-short"), v = shorts.filter(function (x) { return x.id === id; })[0] || {};
      openModal('<div class="modal-media modal-vertical"><iframe src="https://www.youtube-nocookie.com/embed/' + esc(id) + '?autoplay=1&rel=0" title="' + esc(tituloShort(v.titulo)) +
        '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><div class="modal-text"><h3 id="modalTitle">' + esc(tituloShort(v.titulo)) +
        '</h3><p><a class="btn btn-red" href="https://www.youtube.com/shorts/' + esc(id) + '" target="_blank" rel="noopener">Ver no YouTube</a></p></div>');
    });
    var trilho = $("#shortsTrilho");
    var passo = function () { return Math.max(200, trilho.clientWidth * 0.8); };
    $("#shortsAnt").addEventListener("click", function () { trilho.scrollBy({ left: -passo(), behavior: reduceMotion ? "auto" : "smooth" }); });
    $("#shortsProx").addEventListener("click", function () { trilho.scrollBy({ left: passo(), behavior: reduceMotion ? "auto" : "smooth" }); });
  } else {
    var ns = $("#navShorts"); if (ns) ns.hidden = true;
  }

  /* ------------------------------------------------------------------ */
  /* Faixa "Vídeo novo": aparece até 7 dias depois do último vídeo         */
  /* ------------------------------------------------------------------ */
  (function () {
    var v = videos[0];
    if (!v || !v.data) return;
    var dias = (Date.now() - new Date(v.data + "T12:00:00").getTime()) / 864e5;
    if (dias > 7 || store("dy-novo-fechado") === v.id) return;
    $("#novoVideoTitulo").textContent = v.titulo;
    $("#novoVideo").hidden = false;
    $("#novoVideoLink").addEventListener("click", function () { openVideo(v); });
    $("#novoVideoFechar").addEventListener("click", function () { $("#novoVideo").hidden = true; store("dy-novo-fechado", v.id); });
  })();

  /* ------------------------------------------------------------------ */
  /* Playlists                                                             */
  /* ------------------------------------------------------------------ */
  $("#seriesCards").innerHTML = (S.series || []).map(function (sr) {
    var url = sr.playlist ? playlistUrl(sr.playlist) : "";
    var cor = /^#[0-9a-f]{3,8}$/i.test(sr.cor || "") ? sr.cor : "";
    var capa = '<img src="' + esc(asset(sr.capa)) + '" alt="Capa da série ' + esc(sr.titulo) + '" loading="lazy" width="1280" height="720">' + (sr.novo ? '<span class="serie-novo">Nova série</span>' : "");
    return '<article class="serie"' + (cor ? ' style="--serie-cor:' + cor + '"' : "") + ">" +
      (url ? '<a class="serie-capa" href="' + esc(url) + '" target="_blank" rel="noopener">' + capa + "</a>" : '<div class="serie-capa">' + capa + "</div>") +
      '<div class="serie-txt"><span class="serie-tema">' + esc(sr.tema || "") + "</span><h3>" + esc(sr.titulo) + (sr.subtitulo ? "<small>" + esc(sr.subtitulo) + "</small>" : "") + "</h3>" +
      (sr.descricao ? "<p>" + esc(sr.descricao) + "</p>" : "") +
      ((sr.meta || []).length ? '<div class="serie-meta">' + sr.meta.map(function (m) { return "<span>" + esc(m) + "</span>"; }).join("") + "</div>" : "") +
      '<div class="serie-acoes">' + (url ? '<a class="btn btn-red btn-small" href="' + esc(url) + '" target="_blank" rel="noopener">Assistir episódios</a>' : '<span class="btn btn-small btn-ghost" aria-disabled="true">Episódios em breve</span>') +
      (sr.link ? '<a class="btn btn-small btn-ghost" href="' + esc(sr.link) + '">' + (sr.link.charAt(0) === "#" ? "Ver no site" : "Saiba mais") + "</a>" : "") + "</div></div></article>";
  }).join("");
  $("#playlists").innerHTML = (S.playlists || []).map(function (p) {
    return '<a class="pl" href="' + esc(playlistUrl(p.id)) + '" target="_blank" rel="noopener"><b>' + esc(p.nome) +
      '</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg></a>';
  }).join("");

  /* ------------------------------------------------------------------ */
  /* Fotos                                                                 */
  /* ------------------------------------------------------------------ */
  var fotos = S.fotos || [];
  function fotoSrc(f) { return f.src ? asset(f.src) : frameUrl(f.video, f.quadro || 1); }
  $("#gallery").innerHTML = fotos.map(function (f, i) {
    return '<button type="button" class="photo" data-f="' + esc(f.formato || "natural") + '" data-i="' + i + '" style="--d:' + (i * 90) + 'ms"><div class="ph"><img src="' + esc(fotoSrc(f)) +
      '" alt="' + esc(f.legenda) + '" loading="lazy"></div><span class="cap">' + esc(f.legenda) + "</span></button>";
  }).join("");
  // Efeito cascata: as fotos entram uma depois da outra quando o álbum aparece na tela
  var gal = $("#gallery");
  if (!reduceMotion && "IntersectionObserver" in window) {
    gal.classList.add("cascade");
    var abrirGaleria = function () { gal.classList.add("in"); };
    var ioGal = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { abrirGaleria(); ioGal.disconnect(); } }, { rootMargin: "0px 0px -10% 0px" });
    ioGal.observe(gal);
    setTimeout(abrirGaleria, 6000); // garantia: nunca deixa fotos escondidas
  }
  $("#gallery").addEventListener("click", function (e) {
    var b = e.target.closest(".photo"); if (!b) return;
    var f = fotos[Number(b.dataset.i)];
    openModal('<div class="modal-media photo-view"><img src="' + esc(fotoSrc(f)) + '" alt="' + esc(f.legenda) + '"></div><div class="modal-text"><h3 id="modalTitle">' + esc(f.legenda) + "</h3>" +
      (f.video ? '<p><button type="button" class="btn btn-red" data-video="' + esc(f.video) + '">Ver o vídeo desse momento</button></p>' : "") + "</div>");
  });

  /* ------------------------------------------------------------------ */
  /* Campings                                                              */
  /* ------------------------------------------------------------------ */
  $("#campGrid").innerHTML = (S.campings || []).map(function (c) {
    var cover = (c.videos && c.videos[0]) ? c.videos[0].id : "";
    return '<article class="camp">' + (c.src ? '<div class="thumb"><img src="' + esc(asset(c.src)) + '" alt="" loading="lazy"></div>' : cover ? thumbHTML(cover) : "") +
      '<div class="camp-body"><div><h3>' + esc(c.nome) + '</h3><div class="camp-loc">' + esc(c.local) + "</div></div>" +
      '<div class="tags">' + (c.tags || []).map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div>" +
      "<p>" + esc(c.texto) + '</p><div class="camp-foot">' + (c.videos || []).map(function (v) {
        return '<button type="button" class="ep-btn" data-video="' + esc(v.id) + '">▶ ' + esc(v.rotulo) + "</button>";
      }).join("") +
      (c.mapa ? '<a class="map-link" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.mapa) + '" target="_blank" rel="noopener">Ver no mapa →</a>' : "") +
      "</div></div></article>";
  }).join("");

  /* ------------------------------------------------------------------ */
  /* Mapa das aventuras (Leaflet + OpenStreetMap)                          */
  /* ------------------------------------------------------------------ */
  (function () {
    // Lugares do config.js + os que a atualização automática achou nos vídeos novos (📍 na descrição ou "em <Lugar>" no título).
    // Se um lugar automático fica a menos de 3 km de um do config.js, os vídeos dele entram nesse marcador.
    function km(a, b) { var dy = (a.lat - b.lat) * 111, dx = (a.lng - b.lng) * 111 * Math.cos(a.lat * Math.PI / 180); return Math.sqrt(dx * dx + dy * dy); }
    var lugares = (S.mapa || []).filter(function (m) { return typeof m.lat === "number" && typeof m.lng === "number"; })
      .map(function (m) { var c = {}; for (var k in m) c[k] = m[k]; c.videos = (m.videos || []).slice(); return c; });
    (AUTO.mapa || []).forEach(function (a) {
      if (typeof a.lat !== "number" || typeof a.lng !== "number") return;
      var perto = null;
      lugares.forEach(function (m) { if (!perto && km(m, a) < 3) perto = m; });
      if (perto) (a.videos || []).forEach(function (id) { if (perto.videos.indexOf(id) < 0) perto.videos.push(id); });
      else lugares.push(a);
    });
    var el = $("#mapaAventuras");
    if (!el) return;
    if (!lugares.length) { $("#mapa").hidden = true; return; }
    var CORES = { camping: "#E10613", velocross: "#FFD21F", trilha: "#3FA34D", cachoeira: "#3FA4DB", passeio: "#1F8A4C", corrida: "#FF8A00" };
    var ICO = { camping: "barraca", velocross: "moto", trilha: "bussola", cachoeira: "cachoeira", passeio: "bussola", corrida: "corrida" };
    function svgIco(tipo) {
      return window.ROLETA_ARTE ? window.ROLETA_ARTE.iconeSVG({ nome: "", icone: ICO[tipo] || "bussola" }, "#fff") : "";
    }
    $("#mapaLista").innerHTML = lugares.map(function (m, i) {
      return '<li><button type="button" data-lugar="' + i + '"><span class="mapa-num" style="background:' + (CORES[m.tipo] || "#E10613") + '">' + svgIco(m.tipo) +
        '</span><span><b>' + esc(m.nome) + "</b><small>" + esc(m.local || "") + "</small></span></button></li>";
    }).join("");
    if (!window.L) { el.innerHTML = '<p class="mapa-erro">Não foi possível carregar o mapa agora. A lista ao lado mostra os lugares.</p>'; return; }
    var mapa = L.map(el, { scrollWheelZoom: false, attributionControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(mapa);
    var marcadores = lugares.map(function (m) {
      var icone = L.divIcon({ className: "mapa-pino", html: '<span style="--cor:' + (CORES[m.tipo] || "#E10613") + '">' + svgIco(m.tipo) + "</span>", iconSize: [38, 46], iconAnchor: [19, 44], popupAnchor: [0, -40] });
      var vids = (m.videos || []).map(function (id) {
        var v = findVideo(id);
        return '<button type="button" class="mapa-video" data-video="' + esc(id) + '"><img src="' + esc(thumbUrl(id)) + '" alt=""><span>' + esc(v.titulo) + "</span></button>";
      }).join("");
      var foto = m.foto ? '<img class="mapa-foto" src="' + esc(asset(m.foto)) + '" alt="' + esc(m.nome) + '">' : "";
      var html = '<div class="mapa-pop"><strong>' + esc(m.nome) + "</strong><small>" + esc(m.local || "") + "</small>" + (m.texto ? "<p>" + esc(m.texto) + "</p>" : "") + foto + vids +
        '<a href="https://www.google.com/maps/search/?api=1&query=' + m.lat + "," + m.lng + '" target="_blank" rel="noopener">Como chegar →</a></div>';
      return L.marker([m.lat, m.lng], { icon: icone, title: m.nome }).addTo(mapa).bindPopup(html, { maxWidth: 260 });
    });
    mapa.fitBounds(L.latLngBounds(lugares.map(function (m) { return [m.lat, m.lng]; })).pad(0.35), { maxZoom: 10 });
    $("#mapaLista").addEventListener("click", function (e) {
      var b = e.target.closest("[data-lugar]"); if (!b) return;
      var i = +b.getAttribute("data-lugar");
      mapa.flyTo([lugares[i].lat, lugares[i].lng], 11, { duration: reduceMotion ? 0 : 1 });
      setTimeout(function () { marcadores[i].openPopup(); }, reduceMotion ? 0 : 1050);
    });
    el.addEventListener("click", function () { mapa.scrollWheelZoom.enable(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { if (es[0].isIntersecting) mapa.invalidateSize(); }).observe(el);
  })();

  /* ------------------------------------------------------------------ */
  /* Checklist                                                             */
  /* ------------------------------------------------------------------ */
  var checks = store("dy-checklist") || {}, groups = S.checklist || {}, total = 0, wasDone = false;
  $("#checkCols").innerHTML = Object.keys(groups).map(function (g, gi) {
    return "<div><h4>" + esc(g) + "</h4>" + groups[g].map(function (item, ii) {
      total++;
      var id = "chk-" + gi + "-" + ii, k = g + "|" + item;
      return '<label class="check" for="' + id + '"><input type="checkbox" id="' + id + '" data-k="' + esc(k) + '"' + (checks[k] ? " checked" : "") + "><span>" + esc(item) + "</span></label>";
    }).join("") + "</div>";
  }).join("");
  function updateChecks(celebrate) {
    var done = $all("#checkCols input:checked").length, full = total > 0 && done === total;
    $("#checkCount").textContent = full ? "Tudo pronto! Bora pra estrada." : done + "/" + total + " itens no carro";
    $("#checkFill").style.width = (total ? done / total * 100 : 0) + "%";
    $("#checklist").classList.toggle("done", full);
    if (full && !wasDone && celebrate) confetti();
    wasDone = full;
  }
  $("#checkCols").addEventListener("change", function (e) {
    var k = e.target.dataset.k; if (!k) return;
    if (e.target.checked) checks[k] = 1; else delete checks[k];
    store("dy-checklist", checks); updateChecks(true);
  });
  $("#checkReset").addEventListener("click", function () {
    checks = {}; store("dy-checklist", checks);
    $all("#checkCols input").forEach(function (i) { i.checked = false; });
    updateChecks(false);
  });
  updateChecks(false);

  /* ------------------------------------------------------------------ */
  /* Garagem                                                               */
  /* ------------------------------------------------------------------ */
  $("#prodGrid").innerHTML = (S.garagem || []).map(function (p) {
    return '<article class="prod">' + (p.src ? '<div class="thumb"><img src="' + esc(asset(p.src)) + '" alt="" loading="lazy"></div>' : thumbHTML(p.video)) +
      '<div class="prod-body"><span class="prod-cat">' + esc(p.categoria) + "</span><h3>" + esc(p.nome) + "</h3><p>" + esc(p.texto) + '</p><div class="prod-foot">' +
      (p.video ? '<button type="button" class="ep-btn" data-video="' + esc(p.video) + '">▶ Ver no vídeo</button>' : "") +
      (p.link ? '<a class="prod-buy" href="' + esc(p.link) + '" target="_blank" rel="noopener sponsored">Ver na loja</a>' : "") +
      "</div></div></article>";
  }).join("");

  /* ------------------------------------------------------------------ */
  /* Loja da família: links da Shopee e do Mercado Livre                   */
  /* ------------------------------------------------------------------ */
  var LOJAS = {
    shopee: { nome: "Shopee", classe: "buy-shopee", rotulo: "Comprar na Shopee" },
    mercadolivre: { nome: "Mercado Livre", classe: "buy-ml", rotulo: "Comprar no Mercado Livre" }
  };
  var loja = S.loja || {};
  function safeUrl(u) { return typeof u === "string" && /^https:\/\//i.test(u.trim()) ? u.trim() : ""; }
  function fmtPreco(n) { return n ? "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ""; }
  function categoriaPeloNome(t) {
    t = (t || "").toLowerCase();
    if (/barraca|colch|camping|acamp|lampi|lanterna|mesa|cadeira|fogareiro|imperme|saco de dormir/.test(t)) return "Camping";
    if (/moto|velocross|trilha|enduro|guid|capacete|luva|bota|óculos|oculos/.test(t)) return "Moto";
    if (/camis|short|bermuda|cal[cç]a|jaqueta|bon[eé]/.test(t)) return "Roupas";
    return "Outros";
  }
  function nomeCurto(t) {
    t = (t || "").replace(/\s+/g, " ").trim();
    if (t.length <= 60) return t;
    return t.slice(0, 60).replace(/\s+\S*$/, "") + "…";
  }
  // Vitrine da Shopee (atualizada a cada 2 dias em js/auto.js) + ajustes do config
  var ajustes = loja.ajustes || {};
  var daVitrine = ((AUTO.shopee && AUTO.shopee.itens) || []).map(function (it) {
    var a = ajustes[it.id] || {};
    if (a.ocultar) return null;
    return {
      nome: a.nome || nomeCurto(it.nome), categoria: a.categoria || categoriaPeloNome(it.nome),
      porque: a.porque || "", imagem: a.imagem || it.imagem, video: a.video || "",
      preco: a.preco || fmtPreco(it.preco), shopee: it.link, mercadolivre: a.mercadolivre || ""
    };
  }).filter(Boolean);
  var shopItems = (loja.produtos || []).concat(daVitrine).filter(function (p) { return p.nome && (safeUrl(p.shopee) || safeUrl(p.mercadolivre)); });
  if (shopItems.length) {
    $("#loja").hidden = false;
    $("#navLoja").hidden = false;
    var shopCat = "Todos", shopStore = "todas";
    var cats = ["Todos"];
    shopItems.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) < 0) cats.push(p.categoria); });
    var stores = Object.keys(LOJAS).filter(function (k) { return shopItems.some(function (p) { return safeUrl(p[k]); }); });

    var renderShop = function () {
      $("#shopCats").innerHTML = cats.length > 2 ? cats.map(function (c) {
        return '<button type="button" class="chip" aria-pressed="' + (c === shopCat) + '" data-cat="' + esc(c) + '">' + esc(c) + "</button>";
      }).join("") : "";
      $("#shopStores").innerHTML = stores.length > 1 ? ["todas"].concat(stores).map(function (k) {
        return '<button type="button" class="chip chip-store' + (k !== "todas" ? " " + LOJAS[k].classe : "") + '" aria-pressed="' + (k === shopStore) + '" data-store="' + k + '">' +
          (k === "todas" ? "Todas as lojas" : LOJAS[k].nome) + "</button>";
      }).join("") : "";
      var list = shopItems.filter(function (p) {
        return (shopCat === "Todos" || p.categoria === shopCat) && (shopStore === "todas" || safeUrl(p[shopStore]));
      });
      $("#shopGrid").innerHTML = list.map(function (p) {
        var img = p.imagem ? '<div class="shop-img"><img src="' + esc(asset(p.imagem)) + '" alt="' + esc(p.nome) + '" loading="lazy"></div>'
          : p.video ? thumbHTML(p.video) : '<div class="shop-img shop-img-empty"><span>' + esc(p.nome) + "</span></div>";
        var botoes = Object.keys(LOJAS).filter(function (k) { return safeUrl(p[k]); }).map(function (k) {
          return '<a class="buy ' + LOJAS[k].classe + '" href="' + esc(safeUrl(p[k])) + '" target="_blank" rel="noopener sponsored">' + LOJAS[k].rotulo + "</a>";
        }).join("");
        return '<article class="shop-card">' + img + '<div class="shop-body">' +
          (p.categoria ? '<span class="prod-cat">' + esc(p.categoria) + "</span>" : "") +
          "<h3>" + esc(p.nome) + "</h3>" + (p.porque ? "<p>" + esc(p.porque) + "</p>" : "") +
          (p.preco ? '<span class="shop-price">' + esc(p.preco) + "</span>" : "") +
          '<div class="shop-buy">' + botoes + "</div>" +
          (p.video ? '<button type="button" class="link-btn" data-video="' + esc(p.video) + '">Ver no vídeo</button>' : "") +
          "</div></article>";
      }).join("") || '<p class="sec-lead">Nenhum produto nesse filtro.</p>';
    };
    $("#shopCats").addEventListener("click", function (e) { var b = e.target.closest("[data-cat]"); if (b) { shopCat = b.dataset.cat; renderShop(); } });
    $("#shopStores").addEventListener("click", function (e) { var b = e.target.closest("[data-store]"); if (b) { shopStore = b.dataset.store; renderShop(); } });
    renderShop();
    var precoData = AUTO.shopee && AUTO.shopee.atualizado ? "Preços conferidos em " + AUTO.shopee.atualizado + " e podem mudar na loja." : "Preços e estoque podem mudar na loja.";
    $("#shopNote").innerHTML = esc(loja.afiliado
      ? "Todos os links desta loja são de afiliado: você paga o mesmo preço e o canal ganha uma pequena comissão, que ajuda a manter os vídeos. " + precoData
      : precoData) +
      (safeUrl(loja.vitrineShopee) ? ' <a class="shop-all" href="' + esc(safeUrl(loja.vitrineShopee)) + '" target="_blank" rel="noopener sponsored">Ver a vitrine completa na Shopee →</a>' : "");
  }

  /* ------------------------------------------------------------------ */
  /* Blog                                                                  */
  /* ------------------------------------------------------------------ */
  var posts = S.blog || [];
  $("#blogGrid").innerHTML = posts.map(function (p, i) {
    return '<button type="button" class="post" data-i="' + i + '"><div class="meta"><span class="cat">' + esc(p.categoria) + "</span><span>" + esc(fmtDate(p.data)) +
      "</span></div><h3>" + esc(p.titulo) + "</h3><p>" + esc(p.resumo) + '</p><span class="post-more">Ler · ' + esc(p.leitura) + "</span></button>";
  }).join("");
  $("#blogGrid").addEventListener("click", function (e) {
    var b = e.target.closest(".post"); if (!b) return;
    var p = posts[Number(b.dataset.i)];
    openModal('<article class="article"><div class="meta"><span class="cat">' + esc(p.categoria) + "</span><span>" + esc(fmtDate(p.data)) + " · " + esc(p.autor) +
      '</span></div><h3 id="modalTitle">' + esc(p.titulo) + "</h3>" + (p.texto || []).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("") + "</article>");
  });

  /* ------------------------------------------------------------------ */
  /* Sorteio para inscritos (dados em config.js → sorteio)                  */
  /* Participa quem é inscrito e comenta a cidade no vídeo do sorteio.      */
  /* ------------------------------------------------------------------ */
  (function () {
    var st = S.sorteio || {};
    if (!st.aberto) return;
    var sec = $("#sorteio"); if (!sec) return;
    sec.hidden = false; $("#navSorteio").hidden = false;
    var vid = st.video || (videos[0] && videos[0].id) || "";
    var v = vid ? findVideo(vid) : null;
    if (st.titulo) $("#sorteioTitulo").innerHTML = esc(st.titulo).replace(/(\S+)$/, "<em>$1</em>");
    if (st.premio) $("#sorteioPremio").textContent = st.premio;
    if (st.premioImagem) { var im = $("#sorteioPremioImg"); im.src = asset(st.premioImagem); im.alt = st.premio || "Prêmio"; im.hidden = false; }
    var canalUrl = "https://www.youtube.com/" + (C.handle || "@dyoliveirayt");
    $("#sorteioInscrever").href = canalUrl + "?sub_confirmation=1";
    if (vid) {
      $("#sorteioThumb").setAttribute("data-video", vid);
      $("#sorteioThumbImg").src = thumbUrl(vid);
      $("#sorteioVTitulo").textContent = v ? v.titulo : "";
      $("#sorteioComentar").href = "https://www.youtube.com/watch?v=" + encodeURIComponent(vid);
    } else { $(".sorteio-video").hidden = true; }
    var fmtData = function (d) { return d.toLocaleString("pt-BR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) + " (Brasília)"; };
    var fim = st.encerra ? new Date(st.encerra) : null, res = st.resultado ? new Date(st.resultado) : null;
    var prazoTxt = fim && !isNaN(fim) ? fmtData(fim) : "data a anunciar";
    var resTxt = res && !isNaN(res) ? fmtData(res) : (fim && !isNaN(fim) ? "logo após o encerramento" : "a anunciar");
    $("#sorteioPrazo").textContent = prazoTxt;
    var dias = st.diasParaResponder || 7;
    var regras = [
      "Seja <b>inscrito no canal " + esc(C.handle || "@dyoliveirayt") + "</b> no YouTube e ative o <b>sininho 🔔 (todas as notificações)</b>, para receber o aviso se você ganhar.",
      "Assista ao <b>vídeo do sorteio</b> e <b>comente a cidade de onde você assiste</b> (ex.: “Assisto de Joinville - SC”).",
      "Vale <b>1 comentário por pessoa</b>. Comentários até <b>" + esc(prazoTxt) + "</b>.",
      "O sorteio é feito entre os comentários válidos de quem é inscrito. Resultado: <b>" + esc(resTxt) + "</b>.",
      "O ganhador é avisado <b>pelo YouTube</b>: com uma <b>resposta no próprio comentário</b> e uma <b>publicação na aba Comunidade</b> do canal.",
      "O ganhador tem <b>" + dias + " dias</b> para responder ao comentário. Se não responder, sorteamos outro participante."
    ].concat(st.regrasExtras || []);
    $("#sorteioRegras").innerHTML = regras.map(function (r) { return "<li>" + r + "</li>"; }).join("");
    if (fim && !isNaN(fim)) {
      var box = $("#sorteioCont");
      var tick = function () {
        var ms = fim - Date.now();
        if (ms <= 0) { $("#sorteioPrazoRotulo").textContent = "Comentários encerrados em"; box.hidden = true;
          $("#sorteioComentar").textContent = "Ver o vídeo do sorteio"; $("#sorteioTitulo").innerHTML = "Sorteio <em>encerrado</em>"; return false; }
        var d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
        box.innerHTML = [[d, "dias"], [h, "horas"], [m, "min"]].map(function (x) { return "<div><b>" + x[0] + "</b><small>" + x[1] + "</small></div>"; }).join("");
        box.hidden = false; return true;
      };
      if (tick()) setInterval(tick, 30000);
    }
  })();

  /* ------------------------------------------------------------------ */
  /* Mural de recados (Supabase via REST, sem biblioteca)        */
  /* ------------------------------------------------------------------ */
  (function () {
    var URL_SB = C.supabaseUrl, KEY = C.supabaseKey;
    var mural = $("#mural");
    if (!URL_SB || !KEY) { mural.hidden = true; return; }
    function api(caminho, opcoes) {
      opcoes = opcoes || {};
      var h = { apikey: KEY, "Content-Type": "application/json" };
      if (opcoes.prefer) h.Prefer = opcoes.prefer;
      return fetch(URL_SB + "/rest/v1/" + caminho, { method: opcoes.method || "GET", headers: h, body: opcoes.body ? JSON.stringify(opcoes.body) : undefined })
        .then(function (r) {
          if (r.ok) return r.status === 204 || r.status === 201 ? null : r.json();
          return r.json().catch(function () { return {}; }).then(function (e) { var err = new Error(e.message || ("Erro " + r.status)); err.code = e.code; throw err; });
        });
    }
    function tempo(iso) {
      var d = (Date.now() - new Date(iso).getTime()) / 1000;
      if (d < 3600) return "há " + Math.max(1, Math.round(d / 60)) + " min";
      if (d < 86400) return "há " + Math.round(d / 3600) + " h";
      return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
    }

    // Mural: lista os aprovados e envia novos (entram como não aprovados)
    function carregarMural() {
      api("dy_recados?select=nome,cidade,mensagem,criado_em&order=criado_em.desc&limit=30").then(function (lista) {
        $("#muralLista").innerHTML = lista.length ? lista.map(function (r, i) {
          return '<blockquote class="recado" style="--rot:' + ((i % 5) - 2) * 0.6 + 'deg"><p>' + esc(r.mensagem) + "</p><footer><b>" + esc(r.nome) + "</b>" +
            (r.cidade ? " · " + esc(r.cidade) : "") + "<span>" + esc(tempo(r.criado_em)) + "</span></footer></blockquote>";
        }).join("") : '<p class="mural-vazio">Seja o primeiro a deixar um recado para a família!</p>';
      }).catch(function () { $("#muralLista").innerHTML = '<p class="mural-vazio">Não foi possível carregar os recados agora. Tente de novo mais tarde.</p>'; });
    }
    carregarMural();
    var msg = $("#muralMsg");
    msg.addEventListener("input", function () { $("#muralConta").textContent = msg.value.length + "/280"; });
    $("#muralForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var nome = $("#muralNome").value.trim(), cidade = $("#muralCidade").value.trim(), texto = msg.value.trim(), fb = $("#muralFeedback");
      if (nome.length < 2) { fb.textContent = "Escreve teu nome (pelo menos 2 letras)."; $("#muralNome").focus(); return; }
      if (texto.length < 3) { fb.textContent = "O recado precisa ter pelo menos 3 letras."; msg.focus(); return; }
      if (store("dy-recado-enviado") && Date.now() - store("dy-recado-enviado") < 60000) { fb.textContent = "Calma! Espera um minutinho para mandar outro recado."; return; }
      var btn = $("#muralEnviar"); btn.disabled = true; fb.textContent = "Enviando...";
      api("dy_recados", { method: "POST", prefer: "return=minimal", body: { nome: nome, cidade: cidade || null, mensagem: texto } }).then(function () {
        store("dy-recado-enviado", Date.now());
        $("#muralForm").reset(); $("#muralConta").textContent = "0/280";
        fb.textContent = "Recado enviado! Ele aparece aqui assim que a família ler. Valeu pelo salve!";
      }).catch(function () { fb.textContent = "Não deu para enviar agora. Confere a internet e tenta de novo."; })
        .then(function () { btn.disabled = false; });
    });

  })();

  /* ------------------------------------------------------------------ */
  /* Contato                                                               */
  /* ------------------------------------------------------------------ */
  var contact = C.emailParcerias || C.handle || "";
  $("#contactText").textContent = contact;
  $("#socials").innerHTML = (S.redes || []).map(function (r) { return '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.nome) + "</a>"; }).join("");
  $("#copyContact").addEventListener("click", function () {
    var msg = $("#copyMsg");
    var fallback = function () {
      var range = document.createRange(); range.selectNodeContents($("#contactText"));
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      msg.textContent = "Selecionado. Use Ctrl+C para copiar.";
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(contact).then(function () { msg.textContent = "Copiado."; }, fallback);
    else fallback();
  });

  /* ------------------------------------------------------------------ */
  /* Modal                                                                 */
  /* ------------------------------------------------------------------ */
  var modal = $("#modal"), lastFocus = null;
  function openModal(html) {
    lastFocus = document.activeElement;
    $("#modalBody").innerHTML = html;
    modal.hidden = false; document.body.style.overflow = "hidden";
    $(".modal-close", modal).focus();
  }
  function closeModal() {
    modal.hidden = true; $("#modalBody").innerHTML = ""; document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  modal.addEventListener("click", function (e) { if (e.target.hasAttribute("data-close")) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  /* ------------------------------------------------------------------ */
  /* Confete com bandeira quadriculada                                     */
  /* ------------------------------------------------------------------ */
  function confetti() {
    if (reduceMotion) return;
    var cv = document.createElement("canvas"); cv.className = "confetti"; document.body.appendChild(cv);
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    var ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
    var cols = ["#E10613", "#FF2A2A", "#FFFFFF", "#FFD21F", "#111111"], ps = [];
    for (var i = 0; i < 170; i++) ps.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 15 - 4, s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: cols[i % cols.length], chk: i % 8 === 0 });
    var start = performance.now();
    (function step(t) {
      ctx.clearRect(0, 0, W, H);
      ps.forEach(function (p) {
        p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        if (p.chk) { for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) { ctx.fillStyle = (a + b) % 2 ? "#111" : "#fff"; ctx.fillRect(-9 + a * 6, -9 + b * 6, 6, 6); } }
        else { ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
        ctx.restore();
      });
      if (t - start < 3500) requestAnimationFrame(step); else cv.remove();
    })(start);
  }

  /* ------------------------------------------------------------------ */
  /* Navegação: seção ativa e moto na barra de progresso                   */
  /* ------------------------------------------------------------------ */
  var navLinks = $all(".nav a");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) navLinks.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $all("main section[id]").forEach(function (s) { io.observe(s); });
  }
  var trackBike = $("#trackBike"), lastY = window.scrollY, wheelieT, andandoT;
  function onScroll() {
    var max = document.documentElement.scrollHeight - innerHeight;
    trackBike.style.setProperty("--p", (max > 0 ? Math.min(1, window.scrollY / max) : 0).toFixed(4));
    var dy = window.scrollY - lastY; lastY = window.scrollY;
    if (!dy) return;
    // a moto vira para o lado em que a página está indo, treme, solta poeira e empina se for rápido
    trackBike.classList.toggle("volta", dy < 0);
    if (!reduceMotion) {
      trackBike.classList.add("andando"); clearTimeout(andandoT);
      andandoT = setTimeout(function () { trackBike.classList.remove("andando"); }, 220);
    }
    if (Math.abs(dy) > 40) { trackBike.classList.add("wheelie"); clearTimeout(wheelieT); wheelieT = setTimeout(function () { trackBike.classList.remove("wheelie"); }, 300); }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Segredo: digite "vrum" em qualquer lugar da página.
  var typed = "";
  document.addEventListener("keydown", function (e) {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    typed = (typed + (e.key || "")).slice(-4).toLowerCase();
    if (typed === "vrum") { hero.jump(); window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); confetti(); }
  });

  /* ------------------------------------------------------------------ */
  /* App no celular: service worker e botão "Instalar app"                 */
  /* ------------------------------------------------------------------ */
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(function () { /* sem app offline, tudo bem */ });
  }
  var pedidoInstalar = null, btnApp = $("#instalarApp");
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); pedidoInstalar = e; btnApp.hidden = false; });
  btnApp.addEventListener("click", function () {
    if (!pedidoInstalar) return;
    pedidoInstalar.prompt();
    pedidoInstalar.userChoice.then(function () { pedidoInstalar = null; btnApp.hidden = true; });
  });
  window.addEventListener("appinstalled", function () { btnApp.hidden = true; });

  hero.resize();
  hero.start();
})();
