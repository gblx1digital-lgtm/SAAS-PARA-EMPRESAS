/* Crédito das fotos do Google nos sites (as regras do Google Maps Platform): "Google Maps", quem publicou cada foto (com
 * o link do perfil) e o link para denunciar a foto. Os dados chegam ao vivo do servidor, num bloco de dados da própria
 * página (#gbl-google-fotos): nada fica guardado.
 * - O crédito fica por cima da foto, na parte que aparece (as molduras cortam a foto; o efeito de profundidade mexe na
 *   foto, não no crédito), num lugar livre: sem cobrir texto, botão, ícone, outra foto ou outro crédito. Não muda o
 *   desenho da página nem empurra nada.
 * - Numa foto estreita, o crédito quebra em duas linhas. Numa foto pequena demais para isso, fica numa linha só, com um
 *   botão que abre o crédito inteiro (com os links).
 * - A foto que já tem legenda ("Foto: … · Google Maps") ganha o link do perfil na legenda, e o link para denunciar fica
 *   num selo por cima da foto (a legenda não muda de tamanho).
 * - Na foto ampliada, a legenda ganha os links. */
(function () {
  'use strict';
  var bloco = document.getElementById('gbl-google-fotos');
  if (!bloco) return;
  var dados;
  try { dados = (JSON.parse(bloco.textContent || '{}') || {}).f || {}; } catch (e) { return; }
  var RE = /^\/p\/[^\/?#]+\/foto\/(\d+)\/\d+$/;
  var MARGEM = 8;
  var PASSO = 16;
  // O que o selo não cobre: fotos e ícones, botões e links, e qualquer texto da página
  var MIDIA = { IMG: 1, VIDEO: 1, CANVAS: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, svg: 1, SVG: 1 };
  var ACAO = { A: 1, BUTTON: 1, INPUT: 1, SELECT: 1, TEXTAREA: 1, SUMMARY: 1 };

  function infoDe(img) {
    var m = RE.exec(String(img.getAttribute('src') || ''));
    var x = m && dados[m[1]];
    if (!x) return null;
    return { autores: (x.a || []).filter(function (a) { return a && a[0]; }), denunciar: x.d || '' };
  }
  function link(texto, href) {
    if (!/^https:\/\//i.test(String(href || ''))) return document.createTextNode(texto);
    var a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    a.textContent = texto;
    return a;
  }
  function autores(info, el, comLinks) {
    info.autores.forEach(function (a, i) {
      if (i) el.appendChild(document.createTextNode(', '));
      el.appendChild(comLinks ? link(a[0], a[1]) : document.createTextNode(a[0]));
    });
  }
  function limpar(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function nomes(info) { return info.autores.map(function (a) { return a[0]; }).join(', '); }

  // ── A legenda de uma foto que já tem "Foto: … · Google Maps": o nome de quem publicou vira link ──
  function legendaDe(img) {
    var fig = img.closest('figure');
    var cap = fig && fig.querySelector('figcaption');
    return cap && /Google Maps/.test(cap.textContent || '') && !cap.querySelector('a') ? cap : null;
  }
  function comLinksNaLegenda(cap, info) {
    if (!info.autores.length) return;
    limpar(cap);
    cap.classList.add('gbl-leg');
    cap.appendChild(document.createTextNode('Foto: '));
    autores(info, cap, true);
    cap.appendChild(document.createTextNode(' · Google Maps'));
  }

  // ── Onde o selo mora: o elemento da foto que não se mexe com a rolagem (o efeito de profundidade mexe só na foto) ──
  function anfitriao(img) {
    var h = img.parentElement;
    while (h && h !== document.body && (h.tagName === 'PICTURE' || h.hasAttribute('data-parallax') || h.classList.contains('hero-midia'))) h = h.parentElement;
    if (!h || h === document.body) return null;
    if (getComputedStyle(h).position === 'static') {
      // Só vira "relative" se nada lá dentro se posiciona por um elemento mais acima (o desenho não muda)
      var dentro = h.querySelectorAll('*');
      for (var i = 0; i < dentro.length; i++) {
        var p = getComputedStyle(dentro[i]).position;
        if (p === 'absolute' || p === 'fixed') { var o = img.offsetParent; return o && o !== document.body && o !== document.documentElement ? o : null; }
      }
      h.classList.add('gbl-host');
    }
    return h;
  }

  // ── O selo: um elemento próprio (o estilo da página não pega nele) ──
  function selo(info, semLinks, comDenuncia, semAutores) {
    var c = document.createElement('gbl-selo');
    c.className = 'gbl-gm';
    var t = document.createElement('gbl-txt');
    t.className = 'gbl-txt';
    t.appendChild(document.createTextNode('Google Maps'));
    if (info.autores.length && !semAutores) {
      t.appendChild(document.createTextNode(' · Foto: '));
      autores(info, t, !semLinks);
    }
    if (comDenuncia && info.denunciar && !semLinks) {
      t.appendChild(document.createTextNode(' · '));
      t.appendChild(link('Denunciar', info.denunciar));
    }
    c.appendChild(t);
    c.title = 'Foto do Google Maps' + (info.autores.length ? ', publicada por ' + nomes(info) : '');
    return c;
  }
  // O botão que abre o crédito inteiro de uma foto pequena
  function botao(item) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'gbl-abrir';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-label', 'Ver o crédito da foto');
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      alternar(item, !item.aberto);
    });
    return b;
  }
  function alternar(item, abrir) {
    if (abrir) itens.forEach(function (o) { if (o !== item && o.aberto) alternar(o, false); });
    item.aberto = abrir;
    item.selo.classList.toggle('gbl-aberto', abrir);
    if (item.botao) {
      item.botao.setAttribute('aria-expanded', String(abrir));
      item.botao.setAttribute('aria-label', abrir ? 'Fechar o crédito da foto' : 'Ver o crédito da foto');
    }
    posicionar(item, abrir ? null : ultimo);
  }
  // O botão fica no selo desde a primeira vez (o foco não se perde); fora do modo compacto, ele não aparece
  function usarModo(item, modo) {
    var c = item.selo;
    if (item.modo === modo) return;
    item.modo = modo;
    c.classList.toggle('gbl-quebra', modo === 'quebra');
    c.classList.toggle('gbl-compacto', modo === 'compacto');
    if (modo === 'compacto' && !item.botao) {
      item.botao = botao(item);
      c.insertBefore(item.botao, c.firstChild);
    }
    if (modo !== 'compacto' && item.aberto) {
      item.aberto = false;
      c.classList.remove('gbl-aberto');
      item.botao.setAttribute('aria-expanded', 'false');
    }
  }
  function medir(c) {
    c.style.width = '';
    c.style.left = '0px';
    c.style.top = '0px';
    return c.getBoundingClientRect();
  }
  // A régua: uma cópia do texto do selo, fora da tela, para medir sem mexer no selo de verdade
  var regua = null;
  function medirTexto(item, livre, classe) {
    if (!regua) {
      regua = document.createElement('gbl-selo');
      regua.setAttribute('aria-hidden', 'true');
      regua.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none';
      document.body.appendChild(regua);
    }
    regua.className = 'gbl-gm' + (classe ? ' ' + classe : '');
    regua.style.maxWidth = livre + 'px';
    if (regua.firstChild) regua.removeChild(regua.firstChild);
    var t = regua.appendChild(item.selo.querySelector('.gbl-txt').cloneNode(true));
    var r = regua.getBoundingClientRect();
    // O texto corta dentro dele mesmo (google-credito.css): é nele que se vê se o texto cabe
    return { cabe: t.scrollWidth <= t.clientWidth + 1, altura: r.height };
  }
  /** Numa linha; se não cabe, em até duas linhas; se ainda assim cobre demais a foto, numa linha com o botão "+". */
  function escolherModo(item, livre, altura) {
    item.selo.style.maxWidth = livre + 'px';
    if (!item.comLinks || medirTexto(item, livre, '').cabe) return usarModo(item, 'linha');
    var q = medirTexto(item, livre, 'gbl-quebra');
    usarModo(item, q.altura <= 40 && q.altura <= altura * 0.3 ? 'quebra' : 'compacto');
  }

  // ── A parte da foto que aparece: as molduras cortam a foto; um carrossel não (a pessoa rola até a foto) ──
  function caixaVisivel(img) {
    var r = img.getBoundingClientRect();
    var L = r.left, T = r.top, R = r.right, B = r.bottom;
    // Acima de um carrossel, o que corta não vale para a foto: ela anda dentro do carrossel
    var rolaX = false, rolaY = false;
    for (var e = img.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      var cs = getComputedStyle(e);
      var cortaX = !rolaX && (cs.overflowX === 'hidden' || cs.overflowX === 'clip');
      var cortaY = !rolaY && (cs.overflowY === 'hidden' || cs.overflowY === 'clip');
      if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') rolaX = true;
      if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') rolaY = true;
      if (!cortaX && !cortaY) continue;
      var q = e.getBoundingClientRect();
      if (cortaX) { L = Math.max(L, q.left); R = Math.min(R, q.right); }
      if (cortaY) { T = Math.max(T, q.top); B = Math.min(B, q.bottom); }
    }
    if (!rolaX) { L = Math.max(L, 0); R = Math.min(R, document.documentElement.clientWidth); }
    return { left: L, top: T, right: R, bottom: B };
  }

  // ── O que há na página: os textos, botões, ícones e fotos, e as caixas com fundo (cada um com a parte que aparece e
  //    com o pedaço da página que rola junto com ele) ──
  var INF = 1e9;
  // Uma caixa de cor (um cartão): os véus e degradês por cima da foto não contam, o selo pode ficar sobre eles
  function opaco(cs) {
    var c = cs.backgroundColor || '';
    if (!c || c === 'transparent') return false;
    var m = /\/\s*([\d.]+%?)\s*\)$/.exec(c) || /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+%?)\s*\)$/.exec(c);
    return !m || parseFloat(m[1]) / (m[1].indexOf('%') >= 0 ? 100 : 1) >= 0.5;
  }
  function obstaculos() {
    var lista = [];
    var info = new Map();
    var raiz = { ctx: null, filhos: null, fixo: false, selo: false, corte: { l: 0, t: -INF, r: document.documentElement.clientWidth, b: INF } };
    var els = document.body.getElementsByTagName('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var pai = info.get(el.parentElement) || raiz;
      var cs = getComputedStyle(el);
      var rx = /auto|scroll/.test(cs.overflowX), ry = /auto|scroll/.test(cs.overflowY);
      var cx = /hidden|clip/.test(cs.overflowX), cy = /hidden|clip/.test(cs.overflowY);
      // Um elemento que gruda ao rolar (sticky) leva junto o que está dentro dele; um carrossel também
      var ctx = cs.position === 'sticky' ? el : pai.filhos;
      var c = pai.corte;
      var r = null;
      var corte = c;
      if (rx || ry || cx || cy) {
        // O que corta o que está dentro (dentro de um carrossel, o que corta acima dele não vale: a pessoa rola)
        r = el.getBoundingClientRect();
        corte = {
          l: rx ? -INF : cx ? Math.max(c.l, r.left) : c.l,
          r: rx ? INF : cx ? Math.min(c.r, r.right) : c.r,
          t: ry ? -INF : cy ? Math.max(c.t, r.top) : c.t,
          b: ry ? INF : cy ? Math.min(c.b, r.bottom) : c.b
        };
      }
      var d = {
        ctx: ctx,
        filhos: rx || ry ? el : ctx,
        fixo: pai.fixo || cs.position === 'fixed',
        selo: pai.selo || el.classList.contains('gbl-gm'),
        corte: corte
      };
      info.set(el, d);
      // O que flutua na tela (fixo) muda de lugar sobre a página ao rolar: não serve de referência
      if (d.fixo || d.selo || cs.display === 'none' || cs.visibility === 'hidden') continue;
      var midia = MIDIA[el.tagName] === 1;
      var util = midia || ACAO[el.tagName] === 1 || el.getAttribute('role') === 'button';
      for (var n = el.firstChild; !util && n; n = n.nextSibling) util = n.nodeType === 3 && /\S/.test(n.nodeValue);
      var fundo = !util && opaco(cs);
      if (!util && !fundo) continue;
      r = r || el.getBoundingClientRect();
      var v = { left: Math.max(r.left, c.l), top: Math.max(r.top, c.t), right: Math.min(r.right, c.r), bottom: Math.min(r.bottom, c.b) };
      if (v.right - v.left < 2 || v.bottom - v.top < 2) continue;
      lista.push({ el: el, r: v, ctx: d.ctx, midia: midia, fundo: fundo });
    }
    return { lista: lista, info: info, selos: [] };
  }
  function cruza(a, b) { return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }
  function perto(item, vis, obst) {
    var area = (vis.right - vis.left) * (vis.bottom - vis.top);
    var r = [];
    for (var i = 0; i < obst.lista.length; i++) {
      var o = obst.lista[i];
      if (o.ctx !== item.ctx || o.el === item.img || o.el.contains(item.img) || !cruza(o.r, vis)) continue;
      // Uma camada (sem ser foto) por cima da foto inteira não conta: o selo fica por cima dela
      if (!o.midia && (o.r.right - o.r.left) * (o.r.bottom - o.r.top) >= area * 0.6) continue;
      // Uma caixa com fundo só esconde a foto se vem depois dela na página (a de antes fica por baixo da foto)
      if (o.fundo && !(item.img.compareDocumentPosition(o.el) & 4)) continue;
      r.push(o.r);
    }
    obst.selos.forEach(function (s) { if (s.item !== item && s.ctx === item.ctx && cruza(s.r, vis)) r.push(s.r); });
    return r;
  }
  function sobreposicao(c, rs) {
    var s = 0;
    for (var i = 0; i < rs.length; i++) {
      var w = Math.min(c.right, rs[i].right) - Math.max(c.left, rs[i].left);
      var h = Math.min(c.bottom, rs[i].bottom) - Math.max(c.top, rs[i].top);
      if (w > 1 && h > 1) s += w * h;
    }
    return s;
  }

  /** Põe o selo no lugar livre da foto (primeiro os cantos: embaixo à direita, embaixo à esquerda, em cima...). */
  function posicionar(item, obst) {
    var c = item.selo;
    var vis = caixaVisivel(item.img);
    var L = vis.left, T = vis.top, R = vis.right, B = vis.bottom;
    if (R - L < 40 || B - T < 30) { c.classList.remove('gbl-pronto'); return null; }
    var livre = Math.floor(R - L - 2 * MARGEM);
    if (item.aberto) c.style.maxWidth = livre + 'px';
    else escolherModo(item, livre, B - T);
    var m = medir(c);
    var cw = Math.min(Math.ceil(m.width), livre), ch = Math.ceil(m.height);
    var xR = Math.floor(R - MARGEM - cw), xL = Math.ceil(L + MARGEM);
    var yT = Math.ceil(T + MARGEM), yB = Math.max(yT, Math.floor(B - MARGEM - ch));
    var x = xR, y = yB;
    if (item.aberto) {
      // O crédito aberto cresce a partir do canto onde o selo estava
      x = xL;
      y = item.canto === 'cima' ? yT : Math.max(yT, Math.floor(B - MARGEM - ch));
    } else if (obst) {
      var rs = perto(item, vis, obst);
      var cands = [[xR, yB], [xL, yB], [xR, yT], [xL, yT]];
      var xx, yy;
      for (xx = xR - PASSO; xx > xL; xx -= PASSO) cands.push([xx, yB]);
      for (xx = xR - PASSO; xx > xL; xx -= PASSO) cands.push([xx, yT]);
      for (yy = yB - PASSO; yy > yT; yy -= PASSO) cands.push([xR, yy]);
      for (yy = yB - PASSO; yy > yT; yy -= PASSO) cands.push([xL, yy]);
      var melhor = Infinity;
      for (var i = 0; i < cands.length && melhor > 0; i++) {
        var s = sobreposicao({ left: cands[i][0], top: cands[i][1], right: cands[i][0] + cw, bottom: cands[i][1] + ch }, rs);
        if (s < melhor) { melhor = s; x = cands[i][0]; y = cands[i][1]; }
      }
      item.canto = y + ch / 2 < (T + B) / 2 ? 'cima' : 'baixo';
    }
    var host = item.host;
    var hr = host.getBoundingClientRect();
    var cs = getComputedStyle(host);
    c.style.width = cw + 'px';
    c.style.left = Math.round(x - hr.left - (parseFloat(cs.borderLeftWidth) || 0) + host.scrollLeft) + 'px';
    c.style.top = Math.round(y - hr.top - (parseFloat(cs.borderTopWidth) || 0) + host.scrollTop) + 'px';
    c.classList.add('gbl-pronto');
    return { left: x, top: y, right: x + cw, bottom: y + ch };
  }

  var itens = [];
  var ultimo = null;
  var imgs = document.querySelectorAll('img[src]');
  for (var i = 0; i < imgs.length; i++) {
    var img = imgs[i];
    if (img.id === 'lb-img') continue;
    var info = infoDe(img);
    if (!info) continue;
    var dentroDeBotao = Boolean(img.closest('button, a'));
    // A foto que abre ampliada já mostra o link para denunciar na legenda da foto ampliada
    var ampliada = Boolean(img.closest('.foto'));
    var cap = legendaDe(img);
    if (cap) {
      comLinksNaLegenda(cap, info);
      // A legenda fica do mesmo tamanho: o link para denunciar a foto vai num selo por cima da foto
      if (ampliada || dentroDeBotao || !info.denunciar) continue;
    }
    var host = anfitriao(img);
    if (!host) continue;
    var c = selo(info, dentroDeBotao, !ampliada, Boolean(cap));
    host.appendChild(c);
    itens.push({ img: img, selo: c, host: host, comLinks: !dentroDeBotao, modo: 'linha', aberto: false, botao: null, canto: 'baixo', ctx: null });
  }
  if (!itens.length) return;

  function tudo() {
    var obst = obstaculos();
    itens.forEach(function (it) { var d = obst.info.get(it.img); it.ctx = d ? d.ctx : null; });
    itens.forEach(function (it) {
      var r = posicionar(it, obst);
      if (r && !it.aberto) obst.selos.push({ r: r, ctx: it.ctx, item: it });
    });
    ultimo = obst;
  }
  var espera = 0;
  function depois() { clearTimeout(espera); espera = setTimeout(tudo, 120); }
  tudo();
  window.addEventListener('load', tudo);
  window.addEventListener('resize', depois);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(depois);
  // A página que se mexe sozinha (as seções aparecendo ao rolar, um conteúdo novo): o selo procura o lugar de novo
  document.addEventListener('transitionend', depois, true);
  document.addEventListener('animationend', depois, true);
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(depois);
    ro.observe(document.body);
    itens.forEach(function (it) { ro.observe(it.img); ro.observe(it.host); });
  }
  if ('MutationObserver' in window) {
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var alvo = ms[i].target.nodeType === 1 ? ms[i].target : ms[i].target.parentElement;
        if (alvo === document.body) {
          // A régua entra uma vez no fim da página: não é uma mudança da página
          if (ms[i].removedNodes.length || [].some.call(ms[i].addedNodes, function (n) { return n !== regua; })) return depois();
        } else if (alvo && !alvo.closest('.gbl-gm')) return depois();
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  // O crédito aberto fecha com um toque fora dele ou com Esc
  document.addEventListener('click', function (e) {
    itens.forEach(function (o) { if (o.aberto && !o.selo.contains(e.target)) alternar(o, false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    itens.forEach(function (o) {
      if (!o.aberto) return;
      var dentro = o.selo.contains(document.activeElement);
      alternar(o, false);
      if (dentro && o.botao) o.botao.focus();
    });
  });
})();

// ── A foto ampliada: quem publicou (com o link do perfil), "Google Maps" e o link para denunciar a foto ──
(function () {
  'use strict';
  var bloco = document.getElementById('gbl-google-fotos');
  var lbImg = document.getElementById('lb-img');
  var lbLeg = document.getElementById('lb-leg');
  if (!bloco || !lbImg || !lbLeg || !('MutationObserver' in window)) return;
  var dados;
  try { dados = (JSON.parse(bloco.textContent || '{}') || {}).f || {}; } catch (e) { return; }
  var RE = /^\/p\/[^\/?#]+\/foto\/(\d+)\/\d+$/;
  function link(texto, href) {
    if (!/^https:\/\//i.test(String(href || ''))) return document.createTextNode(texto);
    var a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    a.textContent = texto;
    return a;
  }
  new MutationObserver(function () {
    var m = RE.exec(String(lbImg.getAttribute('src') || ''));
    var x = m && dados[m[1]];
    if (!x) return;
    var autores = (x.a || []).filter(function (a) { return a && a[0]; });
    while (lbLeg.firstChild) lbLeg.removeChild(lbLeg.firstChild);
    lbLeg.classList.add('gbl-leg');
    if (autores.length) {
      lbLeg.appendChild(document.createTextNode('Foto: '));
      autores.forEach(function (a, i) {
        if (i) lbLeg.appendChild(document.createTextNode(', '));
        lbLeg.appendChild(link(a[0], a[1]));
      });
      lbLeg.appendChild(document.createTextNode(' · '));
    }
    lbLeg.appendChild(document.createTextNode('Google Maps'));
    if (x.d) {
      lbLeg.appendChild(document.createTextNode(' · '));
      lbLeg.appendChild(link('Denunciar a foto', x.d));
    }
  }).observe(lbImg, { attributes: true, attributeFilter: ['src'] });
})();
