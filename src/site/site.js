/* Sites da GBL: menu, rolagem (revelação, topo inteligente, parallax), filtro do catálogo, fotos ampliadas,
   carrossel, mapa no clique, formulário e, na demonstração, a janela que mostra como a mensagem chegaria
   (nada sai do navegador). Sem JS, todo o conteúdo continua visível. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var corpo = document.body;
  var oficial = corpo.getAttribute('data-modo') === 'oficial';
  var nome = corpo.getAttribute('data-nome') || '';
  var wa = corpo.getAttribute('data-wa') || '';
  var reduzido = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var todos = function (sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); };

  // ── Revelação ao rolar: o que já está na tela aparece na hora (sem piscar) ──
  var rvs = todos('.rv');
  var alturaTela = window.innerHeight || 800;
  rvs.forEach(function (el) { if (el.getBoundingClientRect().top < alturaTela * 0.92) el.classList.add('visivel'); });
  doc.classList.add('js');
  if ('IntersectionObserver' in window && !reduzido) {
    // A margem pode vir do CSS do site (--c-rv-margem: com as peças 3, o bloco começa a aparecer bem antes de entrar na
    // tela e já entra inteiro; a quinta rodada: "os blocos aparecem em média 138 ms depois de entrar na tela")
    var margem = '';
    try { margem = (getComputedStyle(doc).getPropertyValue('--c-rv-margem') || '').trim(); } catch (e) { margem = ''; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); } });
    // (um pouco antes de entrar na tela: o bloco aparece logo ao entrar, sem o vazio de esperar ele subir 6%)
    }, { rootMargin: '0px 0px ' + (/^\d{1,2}%$/.test(margem) ? margem : '8%') + ' 0px', threshold: 0 });
    rvs.forEach(function (el) { if (!el.classList.contains('visivel')) io.observe(el); });
  } else {
    rvs.forEach(function (el) { el.classList.add('visivel'); });
  }

  // ── Menu do celular ──
  var topo = document.getElementById('topo');
  var btn = document.getElementById('menu-btn');
  var nav = document.getElementById('nav');
  function fecharMenu() {
    if (!nav || !nav.classList.contains('aberto')) return;
    nav.classList.remove('aberto');
    if (topo) topo.classList.remove('aberto');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Abrir menu');
  }
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var aberto = nav.classList.toggle('aberto');
      if (topo) topo.classList.toggle('aberto', aberto);
      btn.setAttribute('aria-expanded', aberto ? 'true' : 'false');
      btn.setAttribute('aria-label', aberto ? 'Fechar menu' : 'Abrir menu');
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) fecharMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharMenu(); });
  }

  // ── Topo inteligente, botão flutuante e parallax da abertura ──
  var transparente = topo && topo.classList.contains('topo-transparente');
  var hero = document.querySelector('.hero');
  var final = document.getElementById('final');
  // Botão flutuante do WhatsApp e, no site com agendamento online, a barra "Agendar" do celular
  var flutuantes = [].slice.call(document.querySelectorAll('.flutuante, .barra-agendar'));
  var midia = document.querySelector('.hero-midia');
  // Parallax moderado das fotos marcadas com data-parallax (só a partir de 768 px e sem movimento reduzido)
  var paralaxe = reduzido ? [] : todos('[data-parallax]');
  var ultimo = window.pageYOffset || 0;
  var agendado = false;
  function aoRolar() {
    agendado = false;
    var y = window.pageYOffset || 0;
    var fimHero = hero ? hero.offsetTop + hero.offsetHeight * 0.6 : 400;
    if (topo) {
      if (transparente) topo.classList.toggle('fixo', y > 60);
      var menuAberto = nav && nav.classList.contains('aberto');
      if (y > ultimo + 6 && y > fimHero && !menuAberto) topo.classList.add('oculto');
      else if (y < ultimo - 6 || y <= fimHero) topo.classList.remove('oculto');
    }
    if (flutuantes.length) {
      var mostra = y > fimHero;
      if (mostra && final && final.getBoundingClientRect().top < window.innerHeight * 0.9) mostra = false;
      flutuantes.forEach(function (f) { f.classList.toggle('visivel', mostra); });
    }
    if (midia && !reduzido && window.innerWidth >= 768 && y < window.innerHeight * 1.2) {
      midia.style.transform = 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0)';
    }
    if (paralaxe.length && window.innerWidth >= 768) {
      var alt = window.innerHeight;
      paralaxe.forEach(function (el) {
        var r = el.parentNode.getBoundingClientRect();
        if (r.bottom < 0 || r.top > alt) return;
        var k = Number(el.getAttribute('data-parallax')) || 0.06;
        var desloc = Math.max(-1, Math.min(1, (r.top + r.height / 2 - alt / 2) / alt)) * k * r.height;
        el.style.transform = 'translate3d(0,' + desloc.toFixed(1) + 'px,0)';
      });
    }
    ultimo = y;
  }
  window.addEventListener('scroll', function () {
    if (!agendado) { agendado = true; window.requestAnimationFrame(aoRolar); }
  }, { passive: true });
  aoRolar();

  // ── Filtro do catálogo ──
  todos('.filtro').forEach(function (f) {
    var secao = f.closest('section');
    f.addEventListener('click', function (e) {
      var b = e.target.closest('.filtro-btn');
      if (!b) return;
      var cat = b.getAttribute('data-cat');
      todos('.filtro-btn', f).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      todos('[data-cat]', secao).forEach(function (el) {
        if (el.classList.contains('filtro-btn')) return;
        var mostra = cat === '*' || el.getAttribute('data-cat') === cat;
        el.classList.toggle('escondido', !mostra);
        if (mostra) {
          el.classList.remove('entrando');
          void el.offsetWidth;
          el.classList.add('entrando', 'visivel');
          todos('.rv', el).forEach(function (r) { r.classList.add('visivel'); });
        }
      });
    });
  });

  // ── Fotos ampliadas (setas, teclado e deslize) ──
  var fotos = todos('.foto');
  var lb = document.getElementById('lightbox');
  var atual = 0;
  var lista = fotos;
  // Só as fotos que estão à mostra (as abas da galeria escondem algumas)
  function visiveis() { return fotos.filter(function (f) { return !f.closest('.escondido'); }); }
  function mostrarFoto(i) {
    if (!lb || !lista.length) return;
    atual = (i + lista.length) % lista.length;
    var f = lista[atual];
    var im = document.getElementById('lb-img');
    im.src = f.getAttribute('data-full');
    im.alt = (f.querySelector('img') || {}).alt || '';
    document.getElementById('lb-leg').textContent = f.getAttribute('data-leg') || '';
  }
  if (lb && typeof lb.showModal === 'function') {
    fotos.forEach(function (f) { f.addEventListener('click', function () { lista = visiveis(); mostrarFoto(lista.indexOf(f)); lb.showModal(); }); });
    document.getElementById('lb-ant').addEventListener('click', function () { mostrarFoto(atual - 1); });
    document.getElementById('lb-prox').addEventListener('click', function () { mostrarFoto(atual + 1); });
    document.getElementById('lb-fechar').addEventListener('click', function () { lb.close(); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') mostrarFoto(atual - 1);
      if (e.key === 'ArrowRight') mostrarFoto(atual + 1);
    });
    var x0 = null;
    lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) mostrarFoto(atual + (dx < 0 ? 1 : -1));
      x0 = null;
    }, { passive: true });
  }

  // ── Menu: a seção que está na tela fica marcada (nav com data-espiao) ──
  var espiao = document.querySelector('nav[data-espiao]');
  if (espiao && 'IntersectionObserver' in window) {
    var links = todos('a[href^="#"]', espiao);
    var alvos = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var marcar = function (id) { links.forEach(function (a) { if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); };
    var vistas = {};
    var obs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { vistas[e.target.id] = e.isIntersecting; });
      var ativo = '';
      alvos.forEach(function (s) { if (s && vistas[s.id] && !ativo) ativo = s.id; });
      marcar(ativo);
    }, { rootMargin: '-45% 0px -50% 0px' });
    alvos.forEach(function (s) { if (s) obs.observe(s); });
  }

  // ── "Agendar" de um serviço no site sem agendamento online: já escolhe o serviço no formulário ──
  todos('[data-servico]').forEach(function (a) {
    a.addEventListener('click', function () {
      var sel = document.getElementById('f-motivo');
      var nomeServ = a.getAttribute('data-servico');
      if (!sel) return;
      for (var i = 0; i < sel.options.length; i++) if (sel.options[i].text === nomeServ) { sel.selectedIndex = i; break; }
    });
  });

  // ── Carrossel ──
  var carrossel = document.getElementById('carrossel');
  todos('[data-carrossel]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!carrossel) return;
      carrossel.scrollBy({ left: Number(b.getAttribute('data-carrossel')) * carrossel.clientWidth * 0.8, behavior: reduzido ? 'auto' : 'smooth' });
    });
  });

  // ── Mapa: só carrega quando a pessoa pede ──
  var mapa = document.getElementById('mapa');
  var carregar = document.getElementById('mapa-carregar');
  if (mapa && carregar) {
    carregar.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = mapa.getAttribute('data-src');
      f.title = mapa.getAttribute('data-titulo') || 'Mapa';
      f.loading = 'lazy';
      f.referrerPolicy = 'no-referrer-when-downgrade';
      mapa.innerHTML = '';
      mapa.appendChild(f);
    });
  }

  // ── Janela de demonstração (nada é enviado) ──
  var demo = document.getElementById('demo');
  var demoTit = document.getElementById('demo-tit');
  var tituloPadrao = demoTit ? demoTit.textContent : '';
  var notaEl = document.getElementById('demo-nota');
  var notaPadrao = notaEl ? notaEl.textContent : '';
  var quemAbriu = null;
  function hora() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function abrirDemo(op) {
    if (!demo) return;
    quemAbriu = document.activeElement;
    demo.classList.toggle('ligar', !!op.ligar);
    demoTit.textContent = op.titulo || tituloPadrao;
    document.getElementById('demo-msg').textContent = op.msg || '';
    document.getElementById('demo-hora').textContent = hora();
    notaEl.textContent = op.nota || notaPadrao;
    if (typeof demo.showModal === 'function') demo.showModal(); else demo.setAttribute('open', '');
  }
  function fecharDemo() {
    if (!demo) return;
    if (typeof demo.close === 'function') demo.close(); else demo.removeAttribute('open');
  }
  if (demo) {
    document.getElementById('demo-fechar').addEventListener('click', fecharDemo);
    document.getElementById('demo-ok').addEventListener('click', fecharDemo);
    demo.addEventListener('click', function (e) { if (e.target === demo) fecharDemo(); });
    demo.addEventListener('close', function () { if (quemAbriu && quemAbriu.focus) quemAbriu.focus(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-demo]');
    if (!b || oficial) return;
    e.preventDefault();
    if (b.getAttribute('data-demo') === 'ligar') {
      abrirDemo({ ligar: true, titulo: b.getAttribute('data-demo-tit') || ('No site oficial, este botão liga para a ' + nome), nota: 'Telefone: ' + (b.getAttribute('data-tel') || '') + '. Nada foi feito: é só uma demonstração.' });
    } else {
      // O título com o artigo certo e quem fala com a empresa vem da página (data-demo-tit), quando ela manda
      abrirDemo({ titulo: b.getAttribute('data-demo-tit') || ('Assim o cliente fala com a ' + nome + ' pelo WhatsApp'), msg: b.getAttribute('data-msg') || ('Olá! Vim pelo site da ' + nome + '.') });
    }
  });

  // ── Formulário: monta a mensagem (demonstração: mostra; oficial: abre o WhatsApp) ──
  var form = document.getElementById('form-acao');
  if (form) {
    var entrega = form.querySelector('[name="entrega"]');
    var campoEnd = document.getElementById('campo-endereco');
    if (entrega && campoEnd && entrega.tagName === 'SELECT') {
      var atualizar = function () { campoEnd.hidden = entrega.value !== 'Entrega'; };
      entrega.addEventListener('change', atualizar);
      atualizar();
    }
    var v = function (n) { var c = form.querySelector('[name="' + n + '"]'); return c ? String(c.value || '').trim() : ''; };
    var MSG = {
      pedido: function () {
        var l = ['Olá! Quero fazer um pedido.', 'Nome: ' + v('nome'), 'Pedido: ' + v('pedido')];
        l.push(v('entrega') === 'Entrega' ? 'Entrega no endereço: ' + v('endereco') : 'Vou retirar no local.');
        return l;
      },
      agendamento: function () {
        var motivo = form.querySelector('[name="motivo"]');
        var l = ['Olá! Gostaria de agendar um horário.', 'Nome: ' + v('nome'), ((motivo && motivo.getAttribute('data-rotulo')) || 'Motivo') + ': ' + v('motivo')];
        if (v('dia')) l.push('Melhor dia: ' + v('dia'));
        if (v('periodo')) l.push('Período: ' + v('periodo'));
        return l;
      },
      orcamento: function () { return ['Olá! Gostaria de um orçamento.', 'Nome: ' + v('nome'), 'Serviço: ' + v('servico'), 'Detalhes: ' + v('detalhes')]; },
      reserva: function () {
        var d = v('data');
        var dataBr = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(8, 10) + '/' + d.slice(5, 7) : d;
        var l = ['Olá! Gostaria de fazer uma reserva.', 'Nome: ' + v('nome'), 'Data: ' + dataBr];
        if (v('horario')) l.push('Horário: ' + v('horario'));
        l.push('Pessoas: ' + v('pessoas'));
        return l;
      },
      contato: function () {
        var l = ['Olá! Vim pelo site.', 'Nome: ' + v('nome')];
        if (v('assunto')) l.push('Assunto: ' + v('assunto'));
        l.push(v('mensagem'));
        return l;
      }
    };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var primeiro = null;
      todos('[data-obrigatorio]', form).forEach(function (c) {
        var vazio = !String(c.value || '').trim() && !c.closest('[hidden]');
        var erro = document.getElementById('e-' + c.name);
        if (erro) erro.hidden = !vazio;
        c.setAttribute('aria-invalid', vazio ? 'true' : 'false');
        if (vazio && !primeiro) primeiro = c;
      });
      if (primeiro) { primeiro.focus(); return; }
      var acao = form.getAttribute('data-acao') || 'contato';
      var linhas = (MSG[acao] || MSG.contato)();
      if (v('obs')) linhas.push('Observação: ' + v('obs'));
      var texto = linhas.join('\n');
      if (!oficial) { abrirDemo({ msg: texto }); return; }
      var ok = document.getElementById('form-ok');
      if (!wa) {
        if (ok) { ok.textContent = 'Falta configurar o número de WhatsApp da empresa (atributo data-wa no <body>).'; ok.hidden = false; }
        return;
      }
      var url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(texto);
      var link = document.getElementById('form-link');
      if (link) link.href = url;
      if (ok) ok.hidden = false;
      window.open(url, '_blank', 'noopener');
    });
  }
})();
