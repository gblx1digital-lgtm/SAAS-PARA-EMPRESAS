/* Pedidos online da pizzaria (cliente): o cardápio (busca, categorias, personalização e carrinho), a finalização em 4
   etapas (como receber, seus dados, pagamento e revisão) e o acompanhamento do pedido. A página diz qual é a tela
   (body[data-pagina]: cardapio, finalizar ou acompanhar).
   Todo preço sai do motor dos pedidos (PedidosMotor), pelas regras da pizzaria, e é conferido de novo ao enviar.
   Na demonstração, os dados ficam só neste aparelho (demo-loja.js) e nada é enviado nem cobrado. */
(function () {
  'use strict';
  var A = window.AgendaMotor;
  var P = window.PedidosMotor;
  var UI = window.AgendaUI;
  var Loja = window.PedidosLoja;
  var corpo = document.body;
  var PAGINA = corpo.getAttribute('data-pagina');
  if (!A || !P || !UI || !Loja) return;
  var dados = UI.dados;
  var esc = UI.esc;
  var ico = UI.ico;
  if (!dados.base) {
    var t0 = UI.$('pd-lista') || UI.$('pd-tela');
    if (t0) t0.innerHTML = '<p class="ag-erro-geral">Não foi possível carregar o cardápio. Recarregue a página.</p>';
    return;
  }
  var loja = Loja.criar(dados.base);
  var db = loja.carregar();
  var rotas = dados.rotas || {};
  var DEMO = !loja.oficial;
  var dlg = UI.janela(UI.$('pd-dialogo'));
  var anuncio = UI.$('pd-anuncio');
  var toast = UI.$('pd-toast');
  var meus = UI.guardado((DEMO ? 'gbl-pedidos-meus:' : 'gbl-pedidos-oficial-meus:') + db.slug);
  var carrinho = loja.carrinho.ler();
  var nomePizzaria = function () { return (db.empresa && db.empresa.nome) || corpo.getAttribute('data-nome') || 'pizzaria'; };
  var moeda = P.moeda;

  // ─── Peças comuns ─────────────────────────────────────────────────────────
  function etqEx(sim, txt) { return sim ? ' <span class="etq etq-ex">' + esc(txt || 'exemplo') + '</span>' : ''; }
  function avisar(texto, tipo) { UI.aviso(toast, texto, tipo); UI.anunciar(anuncio, texto); }
  function agora() { return A.agoraNoFuso((db.config && db.config.fuso) || 'America/Sao_Paulo'); }
  function contas(extra) {
    extra = extra || {};
    return P.totais(db, { itens: carrinho.itens, recebimento: extra.recebimento, bairro: extra.bairro, cupom: carrinho.cupom });
  }
  function salvarCarrinho() { carrinho = loja.carrinho.gravar(carrinho); atualizarContador(); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function hhmm(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '';
    return A.hhmm(A.agoraNoFuso(db.config.fuso, t).min);
  }
  function dataHora(p) {
    var hoje = agora().data;
    return (p.data === hoje ? 'hoje' : UI.dataMini(p.data)) + ' às ' + A.hhmm(p.min);
  }
  /** Os itens que mudaram de preço ou saíram do cardápio somem do carrinho? Não: ficam com o aviso, e a finalização trava. */
  function atualizarContador() {
    var t = contas();
    var qtd = t.qtd;
    var b = UI.$('pd-qtd');
    if (b) { b.hidden = !qtd; b.textContent = String(qtd); }
    var barra = UI.$('pd-barra');
    if (barra && PAGINA === 'cardapio') {
      if (!qtd) { barra.hidden = true; corpo.classList.remove('com-barra'); return; }
      barra.innerHTML = '<div class="ag-barra-in"><p class="ag-barra-txt"><strong>' + esc(plural(qtd, 'item', 'itens')) + ' · ' + esc(moeda(t.subtotal)) + '</strong><span>' + esc(textoEntrega()) + '</span></p>' +
        '<button class="btn btn-cor pd-ver-carrinho" type="button" data-acao="ver-carrinho">' + ico('carrinho') + '<span>Ver carrinho</span></button></div>';
      barra.hidden = false;
      corpo.classList.add('com-barra');
    }
  }
  function textoEntrega() {
    var c = db.config;
    var formas = P.recebimentos(db);
    if (formas.indexOf('entrega') >= 0) {
      var taxas = (c.entrega.bairros || []).filter(function (b) { return b.ativo !== false; }).map(function (b) { return Number(b.taxa) || 0; });
      return taxas.length ? 'Entrega a partir de ' + moeda(Math.min.apply(null, taxas)) : 'Entrega calculada na finalização';
    }
    return formas.indexOf('retirada') >= 0 ? 'Retirada na pizzaria' : 'Para comer no local';
  }
  function situacaoLoja() {
    var el = UI.$('pd-loja');
    if (!el) return;
    var s = P.situacaoDaLoja(db, agora());
    el.hidden = false;
    el.className = 'pd-loja ' + (s.aberta ? 'is-aberta' : 'is-fechada');
    el.querySelector('span').textContent = P.textoDaLoja(s);
  }

  // ─── Cartão do produto no cardápio ───────────────────────────────────────
  function categorias() {
    return (db.categorias || []).filter(function (c) { return (db.produtos || []).some(function (p) { return p.categoria === c.id; }); });
  }
  function produtosDe(cat) { return (db.produtos || []).filter(function (p) { return p.categoria === cat.id; }); }
  function precoTexto(p) {
    var v = P.aPartirDe(db, p);
    if (v === null) return '';
    var varios = p.tipo === 'pizza' ? P.tamanhosDoSabor(db, p).length > 1 : (p.opcoes || []).length > 1;
    return (varios ? 'a partir de ' : '') + moeda(v);
  }
  function cartao(p) {
    var off = p.disponivel === false;
    var ing = p.tipo === 'pizza' && (p.ingredientes || []).length ? p.ingredientes.join(', ') : '';
    var desc = p.descricao || ing;
    return '<li class="pd-item' + (off ? ' is-off' : '') + (p.destaque ? ' is-destaque' : '') + '" data-busca="' + esc(P.semAcento(p.nome + ' ' + desc + ' ' + ing)) + '">' +
      '<button class="pd-item-btn" type="button" data-acao="produto" data-tipo="' + (p.tipo === 'pizza' ? 'pizza' : 'outro') + '" data-id="' + esc(p.id) + '"' + (off ? ' aria-disabled="true"' : '') + '>' +
      (p.foto ? '<span class="pd-item-foto"><img src="' + esc(p.foto.src) + '" srcset="' + esc(p.foto.srcset) + '" sizes="96px" width="' + Number(p.foto.w) + '" height="' + Number(p.foto.h) + '" alt="' + esc(p.foto.alt) + '" loading="lazy" decoding="async"></span>'
        : '<span class="pd-item-ico" aria-hidden="true">' + ico(p.icone || (p.tipo === 'pizza' ? 'pizza' : 'bebida')) + '</span>') +
      '<span class="pd-item-txt"><span class="pd-item-nome">' + esc(p.nome) + etqEx(p.exemplo) + (p.destaque ? ' <span class="etq pd-etq-destaque">da casa</span>' : '') + '</span>' +
      (desc ? '<span class="pd-item-desc">' + esc(desc) + '</span>' : '') +
      '<span class="pd-item-pe"><span class="pd-item-preco">' + (off ? 'Indisponível no momento' : esc(precoTexto(p))) + '</span>' +
      (off ? '' : '<span class="pd-item-mais">' + ico('mais') + '<span>Adicionar</span></span>') + '</span></span></button></li>';
  }
  function cartaoCombo(k) {
    var off = k.disponivel === false;
    return '<li class="pd-item pd-item-combo' + (off ? ' is-off' : '') + '" data-busca="' + esc(P.semAcento(k.nome + ' ' + k.descricao + ' combo')) + '">' +
      '<button class="pd-item-btn" type="button" data-acao="combo" data-tipo="combo" data-id="' + esc(k.id) + '"' + (off ? ' aria-disabled="true"' : '') + '>' +
      '<span class="pd-item-ico" aria-hidden="true">' + ico('presente') + '</span>' +
      '<span class="pd-item-txt"><span class="pd-item-nome">' + esc(k.nome) + etqEx(k.exemplo) + '</span>' +
      (k.descricao ? '<span class="pd-item-desc">' + esc(k.descricao) + '</span>' : '') +
      '<span class="pd-item-pe"><span class="pd-item-preco">' + (off ? 'Indisponível no momento' : esc(moeda(Number(k.preco)))) + '</span>' +
      (off ? '' : '<span class="pd-item-mais">' + ico('mais') + '<span>Montar combo</span></span>') + '</span></span></button></li>';
  }
  function montarCardapio() {
    var lista = UI.$('pd-lista');
    var cats = categorias();
    var combos = (db.combos || []);
    var secoes = [];
    var nav = [];
    var notaDosTamanhos = false; // a regra dos tamanhos vai só na primeira seção de pizzas (repetir em cada uma vira ruído)
    if (combos.length) {
      nav.push('<a class="pd-cat" href="#cat-combos" data-cat="combos">Combos</a>');
      secoes.push('<section class="pd-sec" id="cat-combos" aria-labelledby="cat-combos-tit"><h2 class="pd-sec-tit" id="cat-combos-tit">' + ico('presente') + '<span>Combos</span></h2><ul class="pd-itens">' + combos.map(cartaoCombo).join('') + '</ul></section>');
    }
    cats.forEach(function (c) {
      var id = 'cat-' + c.id;
      nav.push('<a class="pd-cat" href="#' + id + '" data-cat="' + esc(c.id) + '">' + esc(c.nome) + '</a>');
      var prods = produtosDe(c);
      var pizzas = c.tipo === 'pizza';
      var comNota = pizzas && !notaDosTamanhos;
      if (comNota) notaDosTamanhos = true;
      secoes.push('<section class="pd-sec" id="' + id + '" aria-labelledby="' + id + '-tit"><h2 class="pd-sec-tit" id="' + id + '-tit">' + ico(pizzas ? 'pizza' : (prods[0] && prods[0].icone) || 'bebida') + '<span>' + esc(c.nome) + '</span>' +
        '<small>' + esc(plural(prods.length, 'item', 'itens')) + '</small></h2>' +
        (comNota ? '<p class="pd-sec-nota">' + esc(textoTamanhos()) + '</p>' : '') +
        '<ul class="pd-itens">' + prods.map(cartao).join('') + '</ul></section>');
    });
    var nota = DEMO ? '<p class="ag-nota ag-nota-demo pd-nota-demo">' + ico('info') + '<span>Cardápio de demonstração: os sabores citados pela pizzaria aparecem sem etiqueta; os marcados como <strong>exemplo</strong>, os preços, os tamanhos, as bordas e os adicionais são fictícios. No site oficial entram o cardápio e os preços da ' + esc(nomePizzaria()) + ', que ela atualiza no painel.</span></p>' : '';
    lista.innerHTML = secoes.join('') + '<p class="pd-sem-resultado" id="pd-sem-resultado" hidden>Nada encontrado. Tente outro nome.</p>' + nota;
    UI.$('pd-cats').innerHTML = nav.join('');
    filtrar();
  }
  function textoTamanhos() {
    var ts = (db.tamanhos || []).filter(function (t) { return t.ativo !== false; });
    var dividir = ts.filter(function (t) { return t.sabores > 1; });
    var regra = (db.config.cobranca === 'media') ? 'a média dos sabores' : 'o sabor mais caro';
    return ts.map(function (t) { return t.nome; }).join(', ') + (dividir.length ? '. Dá para dividir em até ' + Math.max.apply(null, dividir.map(function (t) { return t.sabores; })) + ' sabores (vale ' + regra + ').' : '.');
  }
  function filtrar() {
    var campo = UI.$('pd-busca');
    var q = P.semAcento(campo ? campo.value : '').trim();
    var algum = false;
    UI.todos('.pd-sec').forEach(function (s) {
      var vis = 0;
      UI.todos('.pd-item', s).forEach(function (li) { var ok = !q || li.getAttribute('data-busca').indexOf(q) >= 0; li.hidden = !ok; if (ok) vis++; });
      s.hidden = !vis;
      if (vis) algum = true;
    });
    var sem = UI.$('pd-sem-resultado');
    if (sem) sem.hidden = algum;
  }

  // ─── Personalização (a janela de cada produto) ───────────────────────────
  var esc2 = function (s) { return esc(s).replace(/"/g, '&quot;'); };
  var ed = null; // a linha em edição: { indice (no carrinho) | null, linha }
  function linhaNova(tipo, id) {
    if (tipo === 'combo') {
      return { tipo: 'combo', combo: id, sabores: [], massa: null, borda: null, adicionais: [], sem: {}, obs: '', qtd: 1 };
    }
    var p = P.produto(db, id);
    if (!p) return null;
    if (p.tipo !== 'pizza') return { tipo: 'outro', produto: p.id, opcao: (p.opcoes && p.opcoes.length === 1) ? p.opcoes[0].id : null, obs: '', qtd: 1 };
    // O tamanho que sai mais: o grande (ou o maior em que o sabor existe)
    var ts = P.tamanhosDoSabor(db, p);
    var t = ts.filter(function (x) { return /grande/i.test(x.nome); })[0] || ts[ts.length - 1] || null;
    var massas = (db.massas || []).filter(function (m) { return m.ativo !== false; });
    return { tipo: 'pizza', tamanho: t ? t.id : null, sabores: [p.id], massa: massas.length ? massas[0].id : null, borda: null, adicionais: [], sem: {}, obs: '', qtd: 1 };
  }
  function abrirProduto(tipo, id, indice) {
    var base = indice !== undefined && indice !== null ? JSON.parse(JSON.stringify(carrinho.itens[indice] || null)) : linhaNova(tipo, id);
    if (!base) return;
    if (base.tipo === 'pizza' || base.tipo === 'combo') { base.sem = base.sem || {}; base.adicionais = base.adicionais || []; }
    ed = { indice: indice === undefined ? null : indice, linha: base };
    var x = base.tipo === 'combo' ? P.combo(db, base.combo) : P.produto(db, base.tipo === 'pizza' ? base.sabores[0] : base.produto);
    if (!x) return;
    if (x.disponivel === false && ed.indice === null) { avisar(x.nome + ' está indisponível no momento.', 'erro'); return; }
    dlg.abrir(htmlDialogo(x), { cls: 'pd-dlg-produto', aoFechar: function () { ed = null; } });
    ligarDialogo();
    atualizarDialogo();
  }
  function htmlDialogo(x) {
    var l = ed.linha;
    var titulo = l.tipo === 'combo' ? x.nome : l.tipo === 'pizza' ? 'Pizza de ' + x.nome.charAt(0).toLowerCase() + x.nome.slice(1) : x.nome;
    var desc = x.descricao || (x.ingredientes || []).join(', ');
    var h = '<form class="pd-form-item" id="pd-form-item" novalidate>' +
      '<div class="pd-dlg-cab">' + (x.foto && l.tipo !== 'combo' ? '<span class="pd-dlg-foto"><img src="' + esc(x.foto.src) + '" srcset="' + esc(x.foto.srcset) + '" sizes="120px" width="' + Number(x.foto.w) + '" height="' + Number(x.foto.h) + '" alt="' + esc(x.foto.alt) + '"></span>'
        : '<span class="pd-dlg-ico" aria-hidden="true">' + ico(l.tipo === 'combo' ? 'presente' : x.icone || 'pizza') + '</span>') + '<div>' +
      '<h2 class="ag-dlg-tit" id="pd-dlg-tit">' + esc(l.tipo === 'pizza' ? x.nome : titulo) + etqEx(x.exemplo) + '</h2>' +
      (desc ? '<p class="ag-dlg-txt">' + esc(desc) + '</p>' : '') + '</div></div>';
    if (l.tipo === 'outro') {
      var ops = (x.opcoes || []);
      if (ops.length > 1) h += grupo('opcao', 'Escolha a opção', ops.map(function (o) { return radio('opcao', o.id, o.nome, moeda(Number(o.preco)), l.opcao === o.id); }).join(''));
    } else {
      if (l.tipo === 'pizza') h += grupo('tamanho', 'Tamanho', '<div class="pd-ops pd-ops-tam" id="pd-g-tamanho"></div>');
      else {
        var tc = P.tamanho(db, x.tamanho);
        h += '<p class="pd-combo-info">' + ico('pizza') + '<span>Pizza ' + esc(tc ? tc.nome.toLowerCase() : '') + (tc ? ' · ' + plural(tc.fatias, 'fatia', 'fatias') : '') + ' · até ' + plural(Math.min(x.sabores, tc ? tc.sabores : 1), 'sabor', 'sabores') + '</span></p>';
        h += '<ul class="pd-combo-inclui">' + (x.inclui || []).map(function (i) { var p = P.produto(db, i.produto); var o = p ? (p.opcoes || []).filter(function (op) { return op.id === i.opcao; })[0] : null; return p ? '<li>' + ico(p.icone || 'bebida') + '<span>' + esc((i.qtd > 1 ? i.qtd + ' × ' : '') + p.nome + (o && o.nome ? ' ' + o.nome : '')) + ' (incluído)</span></li>' : ''; }).join('') + '</ul>';
      }
      h += '<div id="pd-g-sabores"></div>';
      var massas = (db.massas || []).filter(function (m) { return m.ativo !== false; });
      if (massas.length > 1) h += grupo('massa', 'Massa', '<div class="pd-ops" id="pd-g-massa"></div>');
      if ((db.bordas || []).some(function (b) { return b.ativo !== false; })) h += grupo('borda', 'Borda recheada', '<div class="pd-ops" id="pd-g-borda"></div>', true);
      if ((db.adicionais || []).some(function (a) { return a.ativo !== false; })) h += grupo('adicionais', 'Adicionais', '<div class="pd-ops pd-ops-check" id="pd-g-adicionais"></div>', true);
      h += '<div id="pd-g-sem"></div>';
    }
    h += '<div class="campo pd-obs"><label for="pd-obs">Observação <span class="opcional">(opcional)</span></label><textarea id="pd-obs" maxlength="' + P.MAX_OBS + '" rows="2" placeholder="' + (l.tipo === 'outro' ? 'Ex.: bem gelado' : 'Ex.: bem assada, cortar em 12 pedaços') + '">' + esc(l.obs || '') + '</textarea></div>' +
      '<p class="pd-erros" id="pd-erros" role="alert" hidden></p>' +
      '<div class="pd-dlg-pe"><div class="pd-qtd-ctrl" role="group" aria-label="Quantidade"><button type="button" class="pd-q" data-q="-1" aria-label="Diminuir a quantidade">' + ico('menos') + '</button><output id="pd-q" aria-live="polite">' + l.qtd + '</output><button type="button" class="pd-q" data-q="1" aria-label="Aumentar a quantidade">' + ico('mais') + '</button></div>' +
      '<button class="btn btn-cor btn-lg pd-add" type="submit" id="pd-add"><span id="pd-add-txt">' + (ed.indice !== null ? 'Salvar' : 'Adicionar') + '</span><span class="pd-add-v" id="pd-add-v"></span></button></div>' +
      '</form>';
    return h;
  }
  function grupo(id, titulo, conteudo, opcional) {
    return '<fieldset class="pd-grupo" id="pd-f-' + id + '"><legend class="pd-grupo-tit">' + esc(titulo) + (opcional ? ' <span class="opcional">(opcional)</span>' : '') + '</legend>' + conteudo + '</fieldset>';
  }
  function radio(nome, valor, rotulo, preco, marcado, extra, desab) {
    return '<label class="pd-op' + (desab ? ' is-off' : '') + '"><input type="radio" name="' + nome + '" value="' + esc2(valor) + '"' + (marcado ? ' checked' : '') + (desab ? ' disabled' : '') + '>' +
      '<span class="pd-op-txt"><span class="pd-op-nome">' + esc(rotulo) + '</span>' + (extra ? '<span class="pd-op-sub">' + esc(extra) + '</span>' : '') + '</span>' +
      (preco ? '<span class="pd-op-preco">' + esc(preco) + '</span>' : '') + '</label>';
  }
  function check(nome, valor, rotulo, preco, marcado, desab, extra) {
    return '<label class="pd-op pd-op-check' + (desab ? ' is-off' : '') + '"><input type="checkbox" name="' + nome + '" value="' + esc2(valor) + '"' + (marcado ? ' checked' : '') + (desab ? ' disabled' : '') + '>' +
      '<span class="pd-op-txt"><span class="pd-op-nome">' + esc(rotulo) + '</span>' + (extra ? '<span class="pd-op-sub">' + extra + '</span>' : '') + '</span>' + (preco ? '<span class="pd-op-preco">' + esc(preco) + '</span>' : '') + '</label>';
  }
  /** O tamanho em que as escolhas acontecem (o da pizza ou o do combo). */
  function tamanhoAtual() {
    var l = ed.linha;
    if (l.tipo === 'combo') { var k = P.combo(db, l.combo); return k ? k.tamanho : null; }
    return l.tamanho;
  }
  function maxSabores() {
    var l = ed.linha;
    var t = P.tamanho(db, tamanhoAtual());
    if (!t) return 1;
    if (l.tipo === 'combo') { var k = P.combo(db, l.combo); return Math.max(1, Math.min(t.sabores, k ? k.sabores : 1)); }
    return Math.max(1, t.sabores);
  }
  /** Os grupos que dependem do tamanho e dos sabores (preços por tamanho, sabores permitidos, ingredientes). */
  function atualizarDialogo() {
    var l = ed.linha;
    var tam = tamanhoAtual();
    var x;
    if (l.tipo === 'pizza') {
      var principal = P.produto(db, l.sabores[0]);
      var gt = UI.$('pd-g-tamanho');
      if (gt) {
        gt.innerHTML = (db.tamanhos || []).filter(function (t) { return t.ativo !== false; }).map(function (t) {
          var v = principal ? P.precoDoSabor(principal, t.id) : null;
          return radio('tamanho', t.id, t.nome, v === null ? 'Não tem' : moeda(v), l.tamanho === t.id, plural(t.fatias, 'fatia', 'fatias') + ' · ' + (t.sabores > 1 ? 'até ' + t.sabores + ' sabores' : '1 sabor'), v === null);
        }).join('');
      }
    }
    // Sabores: os disponíveis nesse tamanho (no combo, os das categorias do combo)
    var gs = UI.$('pd-g-sabores');
    if (gs && l.tipo !== 'outro') {
      var max = maxSabores();
      var cmb = l.tipo === 'combo' ? P.combo(db, l.combo) : null;
      var lista = tam ? P.saboresPara(db, tam, cmb) : [];
      // Os sabores escolhidos que não servem mais (outro tamanho) saem, menos o primeiro da pizza (o do cartão)
      l.sabores = l.sabores.filter(function (id) { return lista.some(function (p) { return p.id === id; }); }).slice(0, max);
      var regra = db.config.cobranca === 'media' ? 'o preço é a média dos sabores' : 'vale o preço do sabor mais caro';
      var titulo = l.tipo === 'combo' ? (max > 1 ? 'Escolha até ' + max + ' sabores' : 'Escolha o sabor') : max > 1 ? 'Quer dividir? Escolha até ' + max + ' sabores' : 'Sabor';
      // Com um sabor só, tocar em outro troca o sabor; com mais, os outros travam quando chega no máximo
      var cheio = max > 1 && l.sabores.length >= max;
      var busca = lista.length > 8 ? '<label class="pd-busca pd-busca-sabor"><span class="sr">Buscar sabor</span>' + ico('busca') + '<input type="search" id="pd-busca-sabor" placeholder="Buscar sabor" autocomplete="off"></label>' : '';
      gs.innerHTML = grupo('sabores', titulo, (max > 1 && l.tipo === 'pizza' ? '<p class="pd-grupo-dica">' + esc(l.sabores.length > 1 ? 'Meio a meio: ' + regra + '.' : 'Pizza de mais de um sabor: ' + regra + '.') + '</p>' : '') + busca +
        '<div class="pd-ops pd-ops-check pd-ops-sabores" id="pd-ops-sabores">' + lista.map(function (p) {
          var marc = l.sabores.indexOf(p.id) >= 0;
          var v = P.precoDoSabor(p, tam);
          return check('sabor', p.id, p.nome, l.tipo === 'combo' ? '' : moeda(v), marc, !marc && cheio, (p.exemplo ? '<span class="etq etq-ex">exemplo</span> ' : '') + esc((p.ingredientes || []).join(', ')));
        }).join('') + '</div>' + (l.sabores.length ? '' : '<p class="pd-grupo-dica">Escolha pelo menos um sabor.</p>'));
    }
    var gm = UI.$('pd-g-massa');
    if (gm) gm.innerHTML = (db.massas || []).filter(function (m) { return m.ativo !== false; }).map(function (m) { return radio('massa', m.id, m.nome, Number(m.preco) > 0 ? '+ ' + moeda(Number(m.preco)) : '', l.massa === m.id); }).join('');
    var gb = UI.$('pd-g-borda');
    if (gb) {
      var bordas = (db.bordas || []).filter(function (b) { return b.ativo !== false && P.precoDaBorda(b, tam) !== null; });
      if (l.borda && !bordas.some(function (b) { return b.id === l.borda; })) l.borda = null;
      gb.innerHTML = radio('borda', '', 'Sem borda recheada', '', !l.borda) + bordas.map(function (b) { return radio('borda', b.id, b.nome, '+ ' + moeda(P.precoDaBorda(b, tam)), l.borda === b.id); }).join('');
    }
    var ga = UI.$('pd-g-adicionais');
    if (ga) {
      var cheios = l.adicionais.length >= P.MAX_ADICIONAIS;
      ga.innerHTML = (db.adicionais || []).filter(function (a) { return a.ativo !== false; }).map(function (a) { var m = l.adicionais.indexOf(a.id) >= 0; return check('adicional', a.id, a.nome, '+ ' + moeda(Number(a.preco)), m, !m && cheios); }).join('');
    }
    // Ingredientes que dá para tirar, de cada sabor escolhido
    var gx = UI.$('pd-g-sem');
    if (gx) {
      var comRemoviveis = l.sabores.map(function (id) { return P.produto(db, id); }).filter(function (p) { return p && (p.removiveis || []).length; });
      Object.keys(l.sem).forEach(function (id) { if (l.sabores.indexOf(id) < 0) delete l.sem[id]; });
      gx.innerHTML = comRemoviveis.length ? grupo('sem', 'Tirar ingredientes', comRemoviveis.map(function (p) {
        return '<div class="pd-sem-sabor">' + (comRemoviveis.length > 1 || l.sabores.length > 1 ? '<p class="pd-sem-nome">' + esc(p.nome) + '</p>' : '') + '<div class="pd-chips">' + p.removiveis.map(function (ing) {
          var m = (l.sem[p.id] || []).indexOf(ing) >= 0;
          return '<label class="pd-chip"><input type="checkbox" name="sem" value="' + esc2(ing) + '" data-sabor="' + esc2(p.id) + '"' + (m ? ' checked' : '') + '><span>Sem ' + esc(ing) + '</span></label>';
        }).join('') + '</div></div>';
      }).join(''), true) : '';
    }
    x = P.precoDaLinha(db, l);
    var v = UI.$('pd-add-v');
    if (v) v.textContent = x.linha ? moeda(x.total) : '';
    var q = UI.$('pd-q');
    if (q) q.textContent = String(l.qtd);
    var bAdd = UI.$('pd-add');
    if (bAdd) bAdd.setAttribute('aria-disabled', x.ok ? 'false' : 'true');
    return x;
  }
  function ligarDialogo() {
    var f = UI.$('pd-form-item');
    if (!f) return;
    var l = ed.linha;
    f.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !ed) return;
      if (el.name === 'tamanho') { l.tamanho = el.value; atualizarDialogo(); }
      else if (el.name === 'opcao') { l.opcao = el.value; atualizarDialogo(); }
      else if (el.name === 'sabor') {
        if (el.checked) {
          if (maxSabores() === 1) l.sabores = [el.value];
          else if (l.sabores.indexOf(el.value) < 0) l.sabores.push(el.value);
        } else l.sabores = l.sabores.filter(function (s) { return s !== el.value; });
        var foco = el.value;
        atualizarDialogo();
        var de = document.querySelector('#pd-ops-sabores input[value="' + foco.replace(/"/g, '') + '"]');
        if (de) de.focus();
      } else if (el.name === 'massa') { l.massa = el.value || null; atualizarDialogo(); }
      else if (el.name === 'borda') { l.borda = el.value || null; atualizarDialogo(); }
      else if (el.name === 'adicional') {
        if (el.checked) { if (l.adicionais.indexOf(el.value) < 0) l.adicionais.push(el.value); }
        else l.adicionais = l.adicionais.filter(function (a) { return a !== el.value; });
        var fa = el.value;
        atualizarDialogo();
        var da = document.querySelector('#pd-g-adicionais input[value="' + fa.replace(/"/g, '') + '"]');
        if (da) da.focus();
      } else if (el.name === 'sem') {
        var s = el.getAttribute('data-sabor');
        var atual = l.sem[s] || [];
        l.sem[s] = el.checked ? atual.concat([el.value]) : atual.filter(function (x) { return x !== el.value; });
        if (!l.sem[s].length) delete l.sem[s];
        atualizarDialogo();
      }
      esconderErros();
    });
    f.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'pd-obs') l.obs = e.target.value;
      if (e.target && e.target.id === 'pd-busca-sabor') {
        var q = P.semAcento(e.target.value).trim();
        UI.todos('#pd-ops-sabores .pd-op').forEach(function (op) { op.hidden = Boolean(q) && P.semAcento(op.textContent).indexOf(q) < 0; });
      }
    });
    f.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-q]');
      if (!b) return;
      l.qtd = Math.max(1, Math.min(P.MAX_QTD, (Number(l.qtd) || 1) + Number(b.getAttribute('data-q'))));
      atualizarDialogo();
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var x = atualizarDialogo();
      if (!x.ok) { mostrarErros(x.erros); return; }
      if (ed.indice !== null) carrinho.itens[ed.indice] = x.linha;
      else carrinho.itens.push(x.linha);
      var editou = ed.indice !== null;
      salvarCarrinho();
      dlg.fechar();
      montarCarrinho();
      avisar(editou ? 'Item atualizado no carrinho.' : x.titulo + ' no carrinho.');
      pulsar();
    });
  }
  function mostrarErros(l) {
    var el = UI.$('pd-erros');
    if (!el) return;
    el.innerHTML = ico('alerta') + '<span>' + esc(l[0] || 'Confira as escolhas.') + '</span>';
    el.hidden = false;
    UI.anunciar(anuncio, l[0] || '');
  }
  function esconderErros() { var el = UI.$('pd-erros'); if (el) el.hidden = true; }
  function pulsar() {
    var b = UI.$('pd-topo-carrinho');
    if (!b || UI.reduzido) return;
    b.classList.remove('is-pulso');
    void b.offsetWidth;
    b.classList.add('is-pulso');
  }

  // ─── Carrinho ─────────────────────────────────────────────────────────────
  function htmlLinhas(t, editavel) {
    return '<ol class="pd-linhas">' + t.linhas.map(function (l, i) {
      var nome = l.titulo || 'Item';
      return '<li class="pd-linha' + (l.ok ? '' : ' is-erro') + '">' +
        '<div class="pd-linha-topo"><span class="pd-linha-qtd">' + (l.linha ? l.linha.qtd : 1) + '×</span><div class="pd-linha-txt"><strong>' + esc(nome) + '</strong>' +
        (l.detalhes.length ? '<span>' + l.detalhes.map(esc).join('<br>') + '</span>' : '') +
        (!l.ok ? '<em class="pd-linha-erro">' + ico('alerta') + esc(l.erros[0] || 'Item indisponível.') + '</em>' : '') + '</div>' +
        '<span class="pd-linha-v">' + (l.ok ? esc(moeda(l.total)) : '—') + '</span></div>' +
        (editavel ? '<div class="pd-linha-acoes">' +
          '<div class="pd-qtd-ctrl pd-qtd-mini" role="group" aria-label="Quantidade de ' + esc(nome) + '"><button type="button" class="pd-q" data-acao="qtd" data-i="' + i + '" data-d="-1" aria-label="Diminuir">' + ico('menos') + '</button><output>' + (l.linha ? l.linha.qtd : 1) + '</output><button type="button" class="pd-q" data-acao="qtd" data-i="' + i + '" data-d="1" aria-label="Aumentar">' + ico('mais') + '</button></div>' +
          (l.linha && l.linha.tipo !== 'outro' || (l.linha && P.produto(db, l.linha.produto) && (P.produto(db, l.linha.produto).opcoes || []).length > 1) ? '<button type="button" class="ag-link pd-link" data-acao="editar" data-i="' + i + '">' + ico('editar') + '<span>Editar</span></button>' : '') +
          '<button type="button" class="ag-link pd-link pd-link-perigo" data-acao="remover" data-i="' + i + '">' + ico('lixo') + '<span>Remover</span></button></div>' : '') +
        '</li>';
    }).join('') + '</ol>';
  }
  function htmlTotais(t, o) {
    o = o || {};
    var linhas = ['<div class="pd-tot-l"><span>Subtotal</span><span>' + esc(moeda(t.subtotal)) + '</span></div>'];
    if (o.recebimento === 'entrega') linhas.push('<div class="pd-tot-l"><span>Entrega' + (o.bairroNome ? ' · ' + esc(o.bairroNome) : '') + '</span><span>' + (o.bairroNome ? (t.taxa > 0 ? esc(moeda(t.taxa)) : 'Grátis') : 'escolha o bairro') + '</span></div>');
    else if (o.recebimento) linhas.push('<div class="pd-tot-l"><span>' + esc(P.RECEBIMENTOS[o.recebimento].nome) + '</span><span>sem taxa</span></div>');
    else if (P.recebimentos(db).indexOf('entrega') >= 0) linhas.push('<div class="pd-tot-l pd-tot-suave"><span>Entrega</span><span>na finalização</span></div>');
    if (t.desconto > 0) linhas.push('<div class="pd-tot-l pd-tot-desc"><span>Desconto' + (t.cupom && t.cupom.codigo ? ' (' + esc(t.cupom.codigo) + ')' : '') + '</span><span>− ' + esc(moeda(t.desconto)) + '</span></div>');
    linhas.push('<div class="pd-tot-l pd-tot-total"><span>Total</span><span>' + esc(moeda(t.total)) + '</span></div>');
    return '<div class="pd-totais">' + linhas.join('') + '</div>';
  }
  function htmlCupom(t) {
    if (!(db.cupons || []).some(function (c) { return c.ativo !== false; }) && !carrinho.cupom) return '';
    if (carrinho.cupom && t.cupom && t.cupom.ok) {
      return '<div class="pd-cupom-ok">' + ico('cupom') + '<span><strong>' + esc(t.cupom.codigo) + '</strong> ' + esc(t.cupom.descricao || '') + '</span><button type="button" class="ag-link pd-link" data-acao="tirar-cupom">Tirar</button></div>';
    }
    return '<form class="pd-cupom" data-form="cupom" novalidate><label for="pd-cupom-in">Cupom de desconto</label><div class="pd-cupom-linha"><input id="pd-cupom-in" name="cupom" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Código" value="' + esc2(carrinho.cupom || '') + '"><button class="btn btn-linha" type="submit">Aplicar</button></div>' +
      (carrinho.cupom && t.cupom && !t.cupom.ok ? '<p class="pd-cupom-erro" role="alert">' + esc(t.cupom.motivo) + '</p>' : '') +
      (DEMO ? '<p class="pd-cupom-dica">Para testar: ' + (db.cupons || []).filter(function (c) { return c.ativo !== false; }).slice(0, 2).map(function (c) { return '<button type="button" class="pd-cupom-ex" data-acao="usar-cupom" data-c="' + esc2(c.codigo) + '">' + esc(c.codigo) + '</button>'; }).join(' ') + ' <span class="etq etq-ex">exemplo</span></p>' : '') + '</form>';
  }
  function htmlCarrinho() {
    var t = contas();
    if (!t.linhas.length) {
      return '<div class="pd-car-cab"><h2 class="pd-car-tit">' + ico('carrinho') + '<span>Seu pedido</span></h2></div><div class="pd-vazio">' + ico('pizza') + '<p><strong>O carrinho está vazio.</strong><br>Escolha um sabor no cardápio para começar.</p></div>';
    }
    var invalidos = t.linhas.some(function (l) { return !l.ok; });
    return '<div class="pd-car-cab"><h2 class="pd-car-tit">' + ico('carrinho') + '<span>Seu pedido</span></h2><span class="pd-car-n">' + esc(plural(t.qtd, 'item', 'itens')) + '</span></div>' +
      htmlLinhas(t, true) + htmlCupom(t) + htmlTotais(t) +
      (invalidos ? '<p class="ag-alerta pd-alerta">' + ico('alerta') + '<span>Algum item do carrinho mudou no cardápio. Edite ou remova para continuar.</span></p>' : '') +
      '<a class="btn btn-cor btn-lg btn-bloco pd-finalizar-btn' + (invalidos ? ' is-off' : '') + '" href="' + esc(rotas.finalizar) + '"' + (invalidos ? ' aria-disabled="true" data-acao="bloqueado"' : '') + ' data-agendar>' + '<span>Finalizar pedido</span>' + ico('seta') + '</a>' +
      '<p class="pd-car-nota">' + ico('cadeado') + '<span>' + (DEMO ? 'Pagamento na entrega ou na retirada. Na demonstração, nada é cobrado.' : 'Pagamento na entrega ou na retirada.') + '</span></p>';
  }
  function montarCarrinho() {
    var el = UI.$('pd-carrinho');
    if (el) el.innerHTML = htmlCarrinho();
    if (dlg.aberta() && dlg.el.classList.contains('pd-dlg-carrinho')) {
      var c = dlg.el.querySelector('.pd-carrinho-dlg');
      if (c) c.innerHTML = htmlCarrinho();
    }
    atualizarContador();
  }
  /** No celular, o carrinho abre numa folha (no computador, ele já está ao lado do cardápio). */
  function abrirCarrinho() {
    var lateral = UI.$('carrinho');
    if (lateral && window.matchMedia && window.matchMedia('(min-width: 960px)').matches) { UI.rolarAte(lateral, 90); UI.focar(lateral); return; }
    dlg.abrir('<h2 class="sr" id="pd-dlg-tit">Carrinho</h2><div class="pd-carrinho pd-carrinho-dlg">' + htmlCarrinho() + '</div>', { cls: 'pd-dlg-carrinho' });
  }
  function acaoCarrinho(b) {
    var a = b.getAttribute('data-acao');
    var i = Number(b.getAttribute('data-i'));
    if (a === 'qtd') {
      var l = carrinho.itens[i];
      if (!l) return;
      var n = (Number(l.qtd) || 1) + Number(b.getAttribute('data-d'));
      if (n < 1) { carrinho.itens.splice(i, 1); avisar('Item removido do carrinho.'); }
      else l.qtd = Math.min(P.MAX_QTD, n);
      salvarCarrinho();
      montarCarrinho();
    } else if (a === 'remover') {
      carrinho.itens.splice(i, 1);
      salvarCarrinho();
      montarCarrinho();
      avisar('Item removido do carrinho.');
    } else if (a === 'editar') {
      dlg.fechar();
      abrirProduto(null, null, i);
    } else if (a === 'tirar-cupom') {
      carrinho.cupom = '';
      salvarCarrinho();
      montarCarrinho();
    } else if (a === 'usar-cupom') {
      carrinho.cupom = b.getAttribute('data-c');
      salvarCarrinho();
      montarCarrinho();
    }
  }

  // ─── Cardápio: início ─────────────────────────────────────────────────────
  function iniciarCardapio() {
    situacaoLoja();
    montarCardapio();
    montarCarrinho();
    var busca = UI.$('pd-busca');
    if (busca) busca.addEventListener('input', filtrar);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-acao]');
      if (!b) return;
      var a = b.getAttribute('data-acao');
      if (a === 'produto' || a === 'combo') {
        if (b.getAttribute('aria-disabled') === 'true') { avisar('Esse item está indisponível no momento.', 'erro'); return; }
        abrirProduto(a === 'combo' ? 'combo' : 'produto', b.getAttribute('data-id'));
      } else if (a === 'ver-carrinho') abrirCarrinho();
      else if (a === 'bloqueado') { e.preventDefault(); avisar('Edite ou remova o item que mudou no cardápio.', 'erro'); }
      else acaoCarrinho(b);
    });
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (!f || f.getAttribute('data-form') !== 'cupom') return;
      e.preventDefault();
      carrinho.cupom = String((f.querySelector('input') || {}).value || '').trim().toUpperCase();
      salvarCarrinho();
      montarCarrinho();
      var t = contas();
      if (t.cupom && t.cupom.ok) avisar('Cupom aplicado.');
    });
    var topoCar = UI.$('pd-topo-carrinho');
    if (topoCar) topoCar.addEventListener('click', function (e) { e.preventDefault(); abrirCarrinho(); });
    // A categoria que está na tela fica marcada (e visível na faixa das categorias)
    var cats = UI.$('pd-cats');
    if (window.IntersectionObserver && cats) {
      var ativa = null;
      var obs = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (!en.isIntersecting) return;
          var id = en.target.id;
          if (ativa === id) return;
          ativa = id;
          UI.todos('.pd-cat', cats).forEach(function (a) {
            var m = a.getAttribute('href') === '#' + id;
            a.classList.toggle('is-atual', m);
            if (m) { try { cats.scrollTo({ left: a.offsetLeft - 16, behavior: UI.reduzido ? 'auto' : 'smooth' }); } catch (x) { cats.scrollLeft = a.offsetLeft - 16; } }
          });
        });
      }, { rootMargin: '-35% 0px -60% 0px' });
      UI.todos('.pd-sec').forEach(function (s) { obs.observe(s); });
    }
    // Vindo do site: ?item=p3 abre o sabor; ?combo=k1 o combo; #carrinho o carrinho
    var q = {};
    String(location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
    if (q.item && P.produto(db, q.item)) abrirProduto('produto', q.item);
    else if (q.combo && P.combo(db, q.combo)) abrirProduto('combo', q.combo);
    else if (location.hash === '#carrinho' && carrinho.itens.length) abrirCarrinho();
    // O endereço volta a ser o do cardápio: recarregar a página não abre o mesmo item de novo
    if (q.item || q.combo) { try { history.replaceState(null, '', location.pathname + (location.hash === '#carrinho' ? '' : location.hash)); } catch (e) { /* navegador antigo */ } }
    loja.aoMudar(function (novo) { db = novo; situacaoLoja(); montarCardapio(); montarCarrinho(); });
    setInterval(situacaoLoja, 60000);
  }

  // ─── Finalização ──────────────────────────────────────────────────────────
  var ETAPAS = [{ id: 'receber', nome: 'Receber' }, { id: 'dados', nome: 'Seus dados' }, { id: 'pagamento', nome: 'Pagamento' }, { id: 'revisao', nome: 'Revisão' }];
  var fin = null;
  var finGuardado = UI.guardado('gbl-finalizar:' + db.slug, true);
  function novoFin() {
    var formas = P.recebimentos(db);
    return { etapa: 'receber', recebimento: formas.length === 1 ? formas[0] : '', endereco: { rua: '', numero: '', complemento: '', bairro: '', referencia: '' }, cliente: { nome: '', whats: '' }, pagamento: { forma: '', troco: false, trocoPara: '' }, erros: {} };
  }
  function guardarFin() { finGuardado.gravar({ recebimento: fin.recebimento, endereco: fin.endereco, cliente: fin.cliente, pagamento: fin.pagamento, etapa: fin.etapa }); }
  function bairroNome() { var b = P.bairro(db, fin.endereco.bairro); return b ? b.nome : ''; }
  function contasFin() { return contas({ recebimento: fin.recebimento, bairro: fin.recebimento === 'entrega' ? fin.endereco.bairro : null }); }
  function pedidoFin() {
    return {
      itens: carrinho.itens, recebimento: fin.recebimento, endereco: fin.recebimento === 'entrega' ? fin.endereco : null,
      cliente: { nome: fin.cliente.nome, whats: fin.cliente.whats },
      pagamento: { forma: fin.pagamento.forma, trocoPara: fin.pagamento.forma === 'dinheiro' && fin.pagamento.troco ? fin.pagamento.trocoPara : null }, cupom: carrinho.cupom
    };
  }
  /** Os erros de uma etapa (pelo mesmo conferidor do envio), sem os das outras. */
  function errosDaEtapa(id) {
    var v = P.validarPedido(db, pedidoFin(), { agora: agora(), demo: DEMO });
    var campos = {};
    var gerais = [];
    Object.keys(v.campos).forEach(function (k) {
      var daEtapa = id === 'receber' ? (k === 'recebimento' || k.indexOf('endereco.') === 0) : id === 'dados' ? k.indexOf('cliente.') === 0 : id === 'pagamento' ? k.indexOf('pagamento.') === 0 : true;
      if (daEtapa) campos[k] = v.campos[k];
    });
    if (id === 'receber' && v.totais.minimo) gerais.push('O pedido mínimo para entrega é ' + moeda(v.totais.minimo.valor) + '. Faltam ' + moeda(v.totais.minimo.falta) + ': volte ao cardápio para completar' + (P.recebimentos(db).length > 1 ? ' ou escolha outra forma de receber.' : '.'));
    if (id === 'revisao') gerais = v.erros.filter(function (e) { return Object.keys(v.campos).map(function (k) { return v.campos[k]; }).indexOf(e) < 0; });
    return { campos: campos, gerais: gerais, ok: !Object.keys(campos).length && !gerais.length, v: v };
  }
  function ordem(id) { for (var i = 0; i < ETAPAS.length; i++) if (ETAPAS[i].id === id) return i; return 0; }
  function liberada(id) {
    for (var i = 0; i < ordem(id); i++) if (!errosDaEtapa(ETAPAS[i].id).ok) return false;
    return true;
  }
  function progresso() {
    var el = UI.$('pd-progresso');
    if (!el) return;
    var atual = ordem(fin.etapa);
    el.innerHTML = ETAPAS.map(function (e, i) {
      var cls = i < atual ? 'is-feito' : i === atual ? 'is-atual' : '';
      var miolo = '<span class="ag-pg-n">' + (i < atual ? ico('check') : String(i + 1)) + '</span><span class="ag-pg-nome">' + esc(e.nome) + '</span>';
      return '<li class="ag-pg ' + cls + '"' + (i === atual ? ' aria-current="step"' : '') + '>' + (i < atual ? '<button type="button" data-ir="' + e.id + '" aria-label="Voltar para ' + esc(e.nome) + '">' + miolo + '</button>' : '<span class="ag-pg-in">' + miolo + '</span>') + '</li>';
    }).join('');
  }
  function campoTxt(id, rotulo, valor, o) {
    o = o || {};
    var erro = fin.erros[o.chave || id];
    return '<div class="campo' + (o.cls ? ' ' + o.cls : '') + (erro ? ' tem-erro' : '') + '"><label for="' + id + '">' + esc(rotulo) + (o.opcional ? ' <span class="opcional">(opcional)</span>' : '') + '</label>' +
      '<input id="' + id + '" name="' + (o.nome || id) + '" value="' + esc2(valor || '') + '"' + (o.attrs || '') + (erro ? ' aria-invalid="true" aria-describedby="' + id + '-erro"' : '') + '>' +
      (erro ? '<p class="erro" id="' + id + '-erro">' + esc(erro) + '</p>' : '') + '</div>';
  }
  function telaReceber() {
    var formas = P.recebimentos(db);
    var c = db.config;
    var h = '<div class="ag-etapa-cab"><p class="ag-passo">Etapa 1 de 4</p><h2 class="ag-h2" tabindex="-1">Como você quer receber?</h2></div>' +
      '<div class="pd-receber" role="radiogroup" aria-label="Como receber">' + formas.map(function (r) {
        var R = P.RECEBIMENTOS[r];
        var sub = r === 'entrega' ? textoEntrega() : r === 'retirada' ? (db.empresa.endereco ? 'Em ' + db.empresa.endereco.split(' - ')[0] : R.texto) : R.texto;
        var tempo = c.tempos && c.tempos[r === 'local' ? 'retirada' : r] ? ' · cerca de ' + c.tempos[r === 'local' ? 'retirada' : r] + ' min' : '';
        return '<label class="pd-rec' + (fin.recebimento === r ? ' is-sel' : '') + '"><input type="radio" name="recebimento" value="' + r + '"' + (fin.recebimento === r ? ' checked' : '') + '><span class="pd-rec-ico" aria-hidden="true">' + ico(R.icone) + '</span><span class="pd-rec-txt"><strong>' + esc(R.nome) + '</strong><span>' + esc(sub + tempo) + '</span></span><span class="pd-rec-marca" aria-hidden="true">' + ico('check') + '</span></label>';
      }).join('') + '</div>';
    if (fin.erros.recebimento) h += '<p class="erro pd-erro-geral">' + esc(fin.erros.recebimento) + '</p>';
    if (fin.recebimento === 'entrega') {
      var bairros = (c.entrega.bairros || []).filter(function (b) { return b.ativo !== false; });
      var eb = fin.erros['endereco.bairro'];
      h += '<fieldset class="pd-endereco"><legend class="pd-grupo-tit">Endereço da entrega</legend><div class="pd-end-grade">' +
        campoTxt('pd-rua', 'Rua', fin.endereco.rua, { chave: 'endereco.rua', cls: 'pd-c-rua', attrs: ' autocomplete="address-line1" maxlength="90"' }) +
        campoTxt('pd-numero', 'Número', fin.endereco.numero, { chave: 'endereco.numero', cls: 'pd-c-num', attrs: ' inputmode="numeric" maxlength="12"' }) +
        campoTxt('pd-complemento', 'Complemento', fin.endereco.complemento, { opcional: true, cls: 'pd-c-comp', attrs: ' autocomplete="address-line2" maxlength="60" placeholder="Apto, bloco, casa"' }) +
        '<div class="campo pd-c-bairro' + (eb ? ' tem-erro' : '') + '"><label for="pd-bairro">Bairro</label><select id="pd-bairro" name="bairro"' + (eb ? ' aria-invalid="true" aria-describedby="pd-bairro-erro"' : '') + '><option value="">Escolha o bairro</option>' +
        bairros.map(function (b) { return '<option value="' + esc2(b.id) + '"' + (fin.endereco.bairro === b.id ? ' selected' : '') + '>' + esc(b.nome + ' · ' + (Number(b.taxa) > 0 ? moeda(Number(b.taxa)) : 'grátis')) + '</option>'; }).join('') + '</select>' +
        (eb ? '<p class="erro" id="pd-bairro-erro">' + esc(eb) + '</p>' : '') + '<p class="ag-ajuda">Seu bairro não está na lista? A pizzaria ainda não entrega nele' + (formas.indexOf('retirada') >= 0 ? ': escolha a retirada.' : '.') + (DEMO ? ' <span class="etq etq-ex">bairros e taxas de exemplo</span>' : '') + '</p></div>' +
        campoTxt('pd-referencia', 'Ponto de referência', fin.endereco.referencia, { opcional: true, cls: 'pd-c-ref', attrs: ' maxlength="80"' }) +
        '</div></fieldset>';
    }
    return h;
  }
  function telaDados() {
    return '<div class="ag-etapa-cab"><button class="ag-voltar" type="button" data-ir="receber">' + ico('anterior') + '<span>Voltar</span></button><p class="ag-passo">Etapa 2 de 4</p><h2 class="ag-h2" tabindex="-1">Seus dados</h2><p class="ag-dica">Só o necessário para a pizzaria ' + (fin.recebimento === 'entrega' ? 'entregar' : 'separar') + ' o seu pedido e falar com você se precisar.</p></div>' +
      '<div class="pd-dados">' + campoTxt('pd-nome', 'Seu nome', fin.cliente.nome, { chave: 'cliente.nome', attrs: ' autocomplete="name" maxlength="80"' }) +
      campoTxt('pd-whats', 'WhatsApp com DDD', fin.cliente.whats, { chave: 'cliente.whats', attrs: ' type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(11) 98765-4321" maxlength="16"' }) + '</div>' +
      (DEMO ? '<p class="ag-nota ag-nota-demo">' + ico('info') + '<span>Demonstração: use um nome e um número de teste. Os dados ficam só neste aparelho.</span></p>' : '');
  }
  function telaPagamento() {
    var formas = P.formasDePagamento(db);
    var ex = (db.exemplo && db.exemplo.pagamentos) || [];
    var t = contasFin();
    var onde = P.ONDE_PAGA[fin.recebimento] || 'na entrega';
    var h = '<div class="ag-etapa-cab"><button class="ag-voltar" type="button" data-ir="dados">' + ico('anterior') + '<span>Voltar</span></button><p class="ag-passo">Etapa 3 de 4</p><h2 class="ag-h2" tabindex="-1">Pagamento</h2><p class="ag-dica">Você paga ' + esc(onde) + '. Nada é cobrado pelo site.</p></div>' +
      '<div class="pd-ops pd-pagamentos" role="radiogroup" aria-label="Forma de pagamento">' + formas.map(function (f) {
        return '<label class="pd-op pd-op-pag"><input type="radio" name="forma" value="' + f + '"' + (fin.pagamento.forma === f ? ' checked' : '') + '><span class="pd-op-ico" aria-hidden="true">' + ico(P.PAGAMENTOS[f].icone) + '</span><span class="pd-op-txt"><span class="pd-op-nome">' + esc(P.PAGAMENTOS[f].nome) + (DEMO && ex.indexOf(f) >= 0 ? ' <span class="etq etq-ex">exemplo</span>' : '') + '</span><span class="pd-op-sub">' + esc(f === 'pix' ? 'A pizzaria passa a chave ' + onde : 'Pagamento ' + onde) + '</span></span></label>';
      }).join('') + '</div>';
    if (fin.erros['pagamento.forma']) h += '<p class="erro pd-erro-geral">' + esc(fin.erros['pagamento.forma']) + '</p>';
    if (fin.pagamento.forma === 'dinheiro') {
      h += '<div class="pd-troco"><label class="pd-chip pd-chip-grande"><input type="checkbox" id="pd-troco-sim"' + (fin.pagamento.troco ? ' checked' : '') + '><span>Preciso de troco</span></label>' +
        (fin.pagamento.troco ? campoTxt('pd-troco', 'Troco para quanto?', fin.pagamento.trocoPara, { chave: 'pagamento.trocoPara', attrs: ' inputmode="decimal" placeholder="Ex.: ' + esc2(moeda(Math.ceil((t.total + 0.01) / 50) * 50)) + '"' }) : '') + '</div>';
    }
    return h;
  }
  function telaRevisao() {
    var t = contasFin();
    var g = errosDaEtapa('revisao');
    var R = P.RECEBIMENTOS[fin.recebimento] || { nome: '' };
    var end = fin.recebimento === 'entrega' ? [fin.endereco.rua + ', ' + fin.endereco.numero, fin.endereco.complemento, bairroNome(), fin.endereco.referencia ? 'Referência: ' + fin.endereco.referencia : ''].filter(Boolean).join(' · ') : '';
    var pg = P.PAGAMENTOS[fin.pagamento.forma] || { nome: '' };
    var item = function (rot, txt, ir) { return '<div class="ag-rev-l pd-rev-l"><dt>' + esc(rot) + '</dt><dd>' + txt + '</dd><dd class="pd-rev-alt"><button type="button" class="ag-link" data-ir="' + ir + '">Alterar</button></dd></div>'; };
    return '<div class="ag-etapa-cab"><button class="ag-voltar" type="button" data-ir="pagamento">' + ico('anterior') + '<span>Voltar</span></button><p class="ag-passo">Etapa 4 de 4</p><h2 class="ag-h2" tabindex="-1">Confira o pedido</h2></div>' +
      (g.gerais.length ? '<div class="ag-alerta" role="alert">' + ico('alerta') + '<span>' + g.gerais.map(esc).join('<br>') + '</span></div>' : '') +
      '<dl class="pd-rev">' +
      item(R.nome, esc(fin.recebimento === 'entrega' ? end : fin.recebimento === 'retirada' ? 'Na pizzaria: ' + (db.empresa.endereco || '') : 'No salão da pizzaria'), 'receber') +
      item('Cliente', esc(fin.cliente.nome + ' · ' + A.formatarWhats(fin.cliente.whats)), 'dados') +
      item('Pagamento', esc(pg.nome + ' ' + (P.ONDE_PAGA[fin.recebimento] || '') + (fin.pagamento.forma === 'dinheiro' && fin.pagamento.troco && fin.pagamento.trocoPara ? ' · troco para ' + moeda(P.lerValor(fin.pagamento.trocoPara)) : '')), 'pagamento') +
      '</dl>' +
      '<div class="pd-rev-itens"><div class="pd-rev-itens-cab"><h3 class="pn-h3">Itens</h3><a class="ag-link" href="' + esc(rotas.cardapio) + '#carrinho">Alterar itens</a></div>' + htmlLinhas(t, false) + '</div>' +
      htmlTotais(t, { recebimento: fin.recebimento, bairroNome: bairroNome() }) +
      '<button class="btn btn-cor btn-lg btn-bloco pd-enviar" type="button" id="pd-enviar"' + (g.ok ? '' : ' aria-disabled="true"') + '>' + ico('check') + '<span>' + (DEMO ? 'Enviar pedido (demonstração)' : 'Enviar pedido') + ' · ' + esc(moeda(t.total)) + '</span></button>' +
      '<p class="pd-car-nota">' + ico('info') + '<span>' + (DEMO ? 'Demonstração: o pedido aparece no painel da pizzaria neste aparelho. Nada é enviado nem cobrado.' : 'A pizzaria confirma o pedido e você acompanha cada etapa pelo código.') + '</span></p>';
  }
  function resumoFin() {
    var el = UI.$('pd-resumo');
    if (!el) return;
    var t = contasFin();
    el.innerHTML = '<div class="pd-resumo-in"><h2 class="pd-car-tit">' + ico('recibo') + '<span>Resumo</span></h2>' + htmlLinhas(t, false) + htmlTotais(t, { recebimento: fin.recebimento, bairroNome: fin.recebimento === 'entrega' ? bairroNome() : '' }) + '</div>';
    var barra = UI.$('pd-barra');
    if (barra) {
      var ult = fin.etapa === 'revisao';
      barra.innerHTML = '<div class="ag-barra-in"><p class="ag-barra-txt"><strong>Total ' + esc(moeda(t.total)) + '</strong><span>' + esc(plural(t.qtd, 'item', 'itens')) + (fin.recebimento ? ' · ' + esc(P.RECEBIMENTOS[fin.recebimento].nome) : '') + '</span></p>' +
        (ult ? '' : '<button class="btn btn-cor ag-continuar" type="button" data-acao="continuar"><span>Continuar</span>' + ico('seta') + '</button>') + '</div>';
      barra.hidden = ult;
      corpo.classList.toggle('com-barra', !ult);
    }
  }
  function telaFin(focar) {
    var tela = UI.$('pd-tela');
    corpo.setAttribute('data-etapa', fin.etapa);
    progresso();
    var html = fin.etapa === 'receber' ? telaReceber() : fin.etapa === 'dados' ? telaDados() : fin.etapa === 'pagamento' ? telaPagamento() : telaRevisao();
    var botao = fin.etapa === 'revisao' ? '' : '<div class="ag-acoes pd-acoes"><button class="btn btn-cor btn-lg ag-continuar" type="button" data-acao="continuar"><span>Continuar</span>' + ico('seta') + '</button></div>';
    tela.innerHTML = '<form class="pd-fin-form" id="pd-fin-form" novalidate>' + html + botao + '</form>';
    resumoFin();
    if (focar) { var h = tela.querySelector('.ag-h2'); UI.focar(h); UI.rolarAte(UI.$('pd-progresso') || tela, 90); }
    var w = UI.$('pd-whats');
    if (w) UI.mascaraWhats(w);
  }
  function lerCampos() {
    var v = function (id) { var el = UI.$(id); return el ? el.value : null; };
    if (v('pd-rua') !== null) fin.endereco.rua = v('pd-rua');
    if (v('pd-numero') !== null) fin.endereco.numero = v('pd-numero');
    if (v('pd-complemento') !== null) fin.endereco.complemento = v('pd-complemento');
    if (v('pd-bairro') !== null) fin.endereco.bairro = v('pd-bairro');
    if (v('pd-referencia') !== null) fin.endereco.referencia = v('pd-referencia');
    if (v('pd-nome') !== null) fin.cliente.nome = v('pd-nome');
    if (v('pd-whats') !== null) fin.cliente.whats = v('pd-whats');
    if (v('pd-troco') !== null) fin.pagamento.trocoPara = v('pd-troco');
    guardarFin();
  }
  function continuar() {
    lerCampos();
    var e = errosDaEtapa(fin.etapa);
    fin.erros = e.campos;
    if (!e.ok) {
      telaFin(false);
      var primeiro = document.querySelector('#pd-tela [aria-invalid="true"]') || document.querySelector('#pd-tela .erro');
      if (primeiro) { UI.rolarAte(primeiro, 140); if (primeiro.focus) primeiro.focus(); }
      var msg = e.gerais[0] || e.campos[Object.keys(e.campos)[0]] || 'Confira os dados.';
      if (e.gerais.length && !Object.keys(e.campos).length) avisar(msg, 'erro'); else UI.anunciar(anuncio, msg);
      return;
    }
    fin.etapa = ETAPAS[Math.min(ETAPAS.length - 1, ordem(fin.etapa) + 1)].id;
    guardarFin();
    history.pushState({ etapa: fin.etapa }, '', '#' + fin.etapa);
    telaFin(true);
  }
  function ir(id) {
    lerCampos();
    if (!liberada(id)) return;
    fin.etapa = id;
    fin.erros = {};
    guardarFin();
    history.pushState({ etapa: id }, '', '#' + id);
    telaFin(true);
  }
  var enviando = false;
  function enviar() {
    if (enviando) return;
    lerCampos();
    var g = errosDaEtapa('revisao');
    if (!g.ok) { telaFin(false); avisar(g.gerais[0] || 'Confira o pedido.', 'erro'); return; }
    enviando = true;
    var b = UI.$('pd-enviar');
    if (b) { b.setAttribute('aria-busy', 'true'); b.querySelector('span').textContent = 'Enviando…'; }
    loja.executar('pedir', pedidoFin()).then(function (r) {
      enviando = false;
      if (r.db) db = r.db;
      if (!r.ok) {
        fin.erros = r.campos || {};
        telaFin(false);
        avisar((r.erros && r.erros[0]) || 'Não foi possível enviar o pedido.', 'erro');
        return;
      }
      var l = meus.ler([]) || [];
      l.unshift({ id: r.pedido.id, codigo: r.pedido.codigo, whats: r.pedido.cliente.whats });
      meus.gravar(l.slice(0, 20));
      carrinho = { itens: [], cupom: '' };
      loja.carrinho.limpar();
      finGuardado.apagar();
      location.href = rotas.acompanhar + '#' + r.pedido.codigo;
    }, function () {
      enviando = false;
      avisar('Não foi possível enviar o pedido. Confira a internet e tente de novo.', 'erro');
      telaFin(false);
    });
  }
  function iniciarFinalizar() {
    var tela = UI.$('pd-tela');
    if (!carrinho.itens.length) {
      corpo.setAttribute('data-etapa', 'vazio');
      UI.$('pd-progresso').hidden = true;
      tela.innerHTML = '<div class="ag-vazio pd-vazio-fin">' + ico('carrinho') + '<div><p><strong>O carrinho está vazio.</strong></p><p class="ag-vazio-txt">Escolha os sabores no cardápio e volte aqui para finalizar.</p><p><a class="btn btn-cor" href="' + esc(rotas.cardapio) + '">Ver o cardápio</a></p></div></div>';
      var r = UI.$('pd-resumo'); if (r) r.hidden = true;
      return;
    }
    fin = novoFin();
    var g = finGuardado.ler(null);
    if (g && typeof g === 'object') {
      if (P.recebimentos(db).indexOf(g.recebimento) >= 0) fin.recebimento = g.recebimento;
      ['endereco', 'cliente', 'pagamento'].forEach(function (k) { if (g[k] && typeof g[k] === 'object') Object.keys(fin[k]).forEach(function (c) { if (c in g[k]) fin[k][c] = g[k][c]; }); });
    }
    var alvo = String(location.hash || '').slice(1);
    fin.etapa = ordem(alvo) >= 0 && ETAPAS.some(function (e) { return e.id === alvo; }) && liberada(alvo) ? alvo : 'receber';
    history.replaceState({ etapa: fin.etapa }, '', '#' + fin.etapa);
    telaFin(false);
    window.addEventListener('popstate', function (e) {
      var id = (e.state && e.state.etapa) || String(location.hash || '').slice(1) || 'receber';
      if (!ETAPAS.some(function (x) { return x.id === id; }) || !liberada(id)) id = 'receber';
      lerCampos();
      fin.etapa = id;
      fin.erros = {};
      telaFin(true);
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-acao], [data-ir]');
      if (!b) return;
      if (b.hasAttribute('data-ir')) { e.preventDefault(); ir(b.getAttribute('data-ir')); return; }
      var a = b.getAttribute('data-acao');
      if (a === 'continuar') { e.preventDefault(); continuar(); }
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('#pd-enviar')) { e.preventDefault(); enviar(); }
    });
    document.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !el.closest || !el.closest('#pd-tela')) return;
      if (el.name === 'recebimento') { lerCampos(); fin.recebimento = el.value; fin.erros = {}; guardarFin(); telaFin(false); var x = document.querySelector('input[name="recebimento"][value="' + el.value + '"]'); if (x) x.focus(); }
      else if (el.name === 'forma') { lerCampos(); fin.pagamento.forma = el.value; fin.erros = {}; guardarFin(); telaFin(false); var y = document.querySelector('input[name="forma"][value="' + el.value + '"]'); if (y) y.focus(); }
      else if (el.id === 'pd-troco-sim') { lerCampos(); fin.pagamento.troco = el.checked; guardarFin(); telaFin(false); var z = UI.$(el.checked ? 'pd-troco' : 'pd-troco-sim'); if (z) z.focus(); }
      else if (el.id === 'pd-bairro') { lerCampos(); resumoFin(); }
      else lerCampos();
    });
    document.addEventListener('submit', function (e) { if (e.target && e.target.id === 'pd-fin-form') { e.preventDefault(); if (fin.etapa === 'revisao') enviar(); else continuar(); } });
  }

  // ─── Acompanhamento ───────────────────────────────────────────────────────
  function doAparelho() { return (meus.ler([]) || []).filter(function (x) { return x && x.codigo; }); }
  function pedidoPorCodigo(codigo) {
    var c = String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    var meu = doAparelho().filter(function (x) { return x.codigo === c; })[0];
    if (!meu) return null;
    return (db.pedidos || []).filter(function (p) { return p.codigo === c; })[0] || null;
  }
  function htmlPedido(p) {
    var c = P.paraCliente(db, p);
    var R = P.RECEBIMENTOS[c.recebimento] || { nome: '' };
    var pg = P.PAGAMENTOS[c.pagamento.forma] || { nome: '' };
    var cancelado = c.status === 'cancelado';
    var fim = c.status === 'entregue';
    var cab = cancelado ? 'Pedido cancelado' : fim ? (c.recebimento === 'entrega' ? 'Pedido entregue' : 'Pedido concluído') : c.status === 'aguardando' ? 'Pedido enviado!' : c.statusTexto;
    var sub = cancelado ? (c.motivo ? 'Motivo: ' + c.motivo : 'A pizzaria cancelou este pedido.') : c.status === 'aguardando' ? 'Aguardando a pizzaria confirmar. Esta tela atualiza sozinha.' : fim ? 'Bom apetite!' : 'A pizzaria confirmou o seu pedido.';
    var etapas = '<ol class="pd-etapas' + (cancelado ? ' is-cancelado' : '') + '">' + c.etapas.map(function (e) {
      return '<li class="pd-et' + (e.feito ? ' is-feito' : '') + (e.atual ? ' is-atual' : '') + '"><span class="pd-et-marca" aria-hidden="true">' + (e.feito ? ico('check') : '') + '</span><span class="pd-et-txt"><strong>' + esc(e.texto) + '</strong>' + (e.em && e.feito ? '<span>' + esc(hhmm(e.em)) + '</span>' : '') + '</span></li>';
    }).join('') + '</ol>';
    var end = c.recebimento === 'entrega' && c.endereco ? [c.endereco.rua + ', ' + c.endereco.numero, c.endereco.complemento, c.endereco.bairroNome].filter(Boolean).join(' · ') : c.recebimento === 'retirada' ? 'Retirada: ' + (db.empresa.endereco || '') : 'No salão da pizzaria';
    return '<article class="pd-acomp' + (cancelado ? ' is-cancelado' : '') + '" data-status="' + esc(c.status) + '">' +
      '<header class="pd-acomp-cab"><span class="pd-acomp-ico" aria-hidden="true">' + ico(cancelado ? 'alerta' : fim ? 'check' : 'recibo') + '</span><div><p class="rotulo">Pedido nº ' + esc(String(c.numero)) + '</p><h1 class="ag-h1 pd-acomp-tit" tabindex="-1">' + esc(cab) + '</h1><p class="pd-acomp-sub">' + esc(sub) + '</p></div></header>' +
      '<div class="pd-acomp-codigo"><span>Código para acompanhar</span><strong>' + esc(P.codigoTexto(c.codigo)) + '</strong><button type="button" class="btn btn-linha btn-sm" data-acao="copiar" data-c="' + esc2(P.codigoTexto(c.codigo)) + '">' + ico('copiar') + '<span>Copiar</span></button></div>' +
      '<div class="pd-acomp-grade"><section class="pd-acomp-sec" aria-labelledby="pd-et-tit"><h2 class="pn-h2" id="pd-et-tit">Situação: ' + UI.pill(cancelado ? 'cancelado' : fim ? 'concluido' : c.status === 'aguardando' ? 'faltou' : 'confirmado', c.statusTexto) + '</h2>' + etapas +
      ((db.config.tempos || {})[c.recebimento === 'entrega' ? 'entrega' : 'retirada'] && !cancelado && !fim ? '<p class="pd-tempo">' + ico('relogio') + '<span>Tempo médio informado pela pizzaria: cerca de ' + esc(String(db.config.tempos[c.recebimento === 'entrega' ? 'entrega' : 'retirada'])) + ' minutos.</span></p>' : '') + '</section>' +
      '<section class="pd-acomp-sec" aria-labelledby="pd-it-tit"><h2 class="pn-h2" id="pd-it-tit">Itens</h2>' + htmlLinhas({ linhas: c.itens.map(function (i) { return { ok: true, titulo: i.titulo, detalhes: i.detalhes || [], total: i.total, linha: i, erros: [] }; }) }, false) +
      htmlTotais({ subtotal: c.subtotal, taxa: c.taxa, desconto: c.desconto, total: c.total, cupom: c.cupom }, { recebimento: c.recebimento, bairroNome: c.endereco ? c.endereco.bairroNome : '' }) + '</section>' +
      '<section class="pd-acomp-sec pd-acomp-info" aria-labelledby="pd-in-tit"><h2 class="pn-h2" id="pd-in-tit">Entrega e pagamento</h2><dl class="pd-info">' +
      '<div><dt>' + ico(R.icone || 'sacola') + esc(R.nome) + '</dt><dd>' + esc(end) + '</dd></div>' +
      '<div><dt>' + ico(pg.icone || 'cartao') + 'Pagamento</dt><dd>' + esc(pg.nome + ' ' + (P.ONDE_PAGA[c.recebimento] || '') + (c.pagamento.trocoPara ? ' · troco para ' + moeda(c.pagamento.trocoPara) : '')) + '</dd></div>' +
      '<div><dt>' + ico('relogio') + 'Feito</dt><dd>' + esc(dataHora(p)) + '</dd></div></dl></section></div>' +
      '<div class="pd-acomp-acoes">' +
      (!cancelado && !fim ? '<button class="btn btn-linha" type="button" data-acao="resumo-whats">' + ico('whatsapp') + '<span>Enviar resumo pelo WhatsApp</span></button>' : '') +
      (c.status === 'aguardando' ? '<button class="btn btn-linha ag-btn-perigo" type="button" data-acao="cancelar-pedido" data-id="' + esc2(c.id) + '">' + ico('fechar') + '<span>Cancelar pedido</span></button>' : '') +
      '<a class="btn btn-cor" href="' + esc(rotas.cardapio) + '">' + ico('pizza') + '<span>Fazer outro pedido</span></a></div>' +
      (DEMO ? '<p class="ag-nota ag-nota-demo pd-nota-painel">' + ico('info') + '<span>Para testar como a pizzaria recebe: abra o <a href="' + esc(rotas.painel) + '" target="_blank" rel="noopener">painel de pedidos (demonstração)</a> neste aparelho, confirme e avance o pedido. Esta tela acompanha cada mudança.</span></p>' : '') +
      '</article>';
  }
  function htmlMeus() {
    var l = doAparelho().map(function (x) { return (db.pedidos || []).filter(function (p) { return p.codigo === x.codigo; })[0]; }).filter(Boolean);
    var lista = l.length ? '<ul class="pd-meus">' + l.map(function (p) {
      return '<li><a class="pd-meu" href="#' + esc(p.codigo) + '"><span class="pd-meu-n">nº ' + esc(String(p.numero)) + '</span><span class="pd-meu-txt"><strong>' + esc(p.itens.map(function (i) { return i.titulo; }).join(' + ')) + '</strong><span>' + esc(dataHora(p) + ' · ' + moeda(p.total)) + '</span></span>' + UI.pill(p.status === 'cancelado' ? 'cancelado' : p.status === 'entregue' ? 'concluido' : p.status === 'aguardando' ? 'faltou' : 'confirmado', P.textoStatus(p)) + '</a></li>';
    }).join('') + '</ul>' : '<div class="ag-vazio">' + ico('recibo') + '<div><p><strong>Nenhum pedido feito neste aparelho.</strong></p><p class="ag-vazio-txt">Quando você fizer um pedido, ele aparece aqui para acompanhar.</p><p><a class="btn btn-cor" href="' + esc(rotas.cardapio) + '">Ver o cardápio</a></p></div></div>';
    return '<header class="ag-cab"><p class="rotulo">Meus pedidos</p><h1 class="ag-h1" tabindex="-1">Acompanhe o seu pedido</h1></header>' + lista +
      '<form class="pd-consultar" id="pd-consultar" novalidate><h2 class="pn-h2">Fez o pedido em outro aparelho?</h2><p class="ag-dica">Informe o código do pedido e o WhatsApp usado nele.</p><div class="pd-consultar-grade">' +
      '<div class="campo"><label for="pd-c-codigo">Código do pedido</label><input id="pd-c-codigo" autocomplete="off" autocapitalize="characters" maxlength="8" placeholder="ABC-123"></div>' +
      '<div class="campo"><label for="pd-c-whats">WhatsApp</label><input id="pd-c-whats" type="tel" inputmode="tel" placeholder="(11) 98765-4321" maxlength="16"></div>' +
      '<button class="btn btn-cor" type="submit">' + ico('busca') + '<span>Consultar</span></button></div><p class="erro" id="pd-c-erro" hidden></p></form>';
  }
  var ultimoStatus = '';
  function telaAcompanhar(focar) {
    var tela = UI.$('pd-tela');
    var cod = String(location.hash || '').slice(1);
    var p = cod ? pedidoPorCodigo(cod) : null;
    corpo.setAttribute('data-etapa', p ? 'acompanhar' : 'meus');
    tela.innerHTML = p ? htmlPedido(p) : htmlMeus();
    if (p && ultimoStatus && ultimoStatus !== p.status + p.pago) UI.anunciar(anuncio, 'Pedido nº ' + p.numero + ': ' + P.textoStatus(p) + '.');
    ultimoStatus = p ? p.status + p.pago : '';
    if (focar) UI.focar(tela.querySelector('.ag-h1'));
    var w = UI.$('pd-c-whats');
    if (w) UI.mascaraWhats(w);
  }
  function resumoWhats(p) {
    var c = P.paraCliente(db, p);
    var R = P.RECEBIMENTOS[c.recebimento];
    var pg = P.PAGAMENTOS[c.pagamento.forma] || { nome: '' };
    var l = ['Olá! Fiz o pedido nº ' + c.numero + ' pelo site (código ' + P.codigoTexto(c.codigo) + ').', ''];
    c.itens.forEach(function (i) { l.push(i.qtd + '× ' + i.titulo + ' — ' + moeda(i.total)); (i.detalhes || []).forEach(function (d) { l.push('   ' + d); }); });
    l.push('', 'Total: ' + moeda(c.total) + ' (' + pg.nome + ' ' + (P.ONDE_PAGA[c.recebimento] || '') + ')', R ? R.nome + (c.endereco ? ': ' + [c.endereco.rua + ', ' + c.endereco.numero, c.endereco.complemento, c.endereco.bairroNome].filter(Boolean).join(', ') : '') : '');
    return l.join('\n');
  }
  function iniciarAcompanhar() {
    telaAcompanhar(false);
    window.addEventListener('hashchange', function () { telaAcompanhar(true); });
    var recarregar = function () { db = loja.carregar(); telaAcompanhar(false); };
    loja.aoMudar(recarregar);
    setInterval(function () { if (!document.hidden && corpo.getAttribute('data-etapa') === 'acompanhar') recarregar(); }, 5000);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-acao]');
      if (!b) return;
      var a = b.getAttribute('data-acao');
      var p = pedidoPorCodigo(String(location.hash || '').slice(1));
      if (a === 'copiar') { UI.copiar(b.getAttribute('data-c')).then(function (ok) { avisar(ok ? 'Código copiado.' : 'Não foi possível copiar.', ok ? 'ok' : 'erro'); }); }
      else if (a === 'resumo-whats' && p) {
        dlg.abrir('<h2 class="ag-dlg-tit" id="pd-dlg-tit">' + (DEMO ? 'Assim o resumo chega no WhatsApp da pizzaria' : 'Resumo do pedido') + '</h2>' +
          '<pre class="pd-whats-msg">' + esc(resumoWhats(p)) + '</pre>' +
          '<p class="ag-dlg-txt">' + (DEMO ? 'Demonstração: nada foi enviado. No site oficial, este botão abre o WhatsApp da pizzaria com o resumo pronto (o pedido já chegou pelo site: o WhatsApp é só para conversar).' : '') + '</p>' +
          '<div class="ag-dlg-acoes"><button class="btn btn-cor" type="button" data-fechar>Entendi</button></div>');
      } else if (a === 'cancelar-pedido' && p) {
        dlg.abrir('<h2 class="ag-dlg-tit" id="pd-dlg-tit">Cancelar o pedido nº ' + esc(String(p.numero)) + '?</h2><p class="ag-dlg-txt">Dá para cancelar enquanto a pizzaria não confirmou.</p>' +
          '<div class="ag-dlg-acoes"><button class="btn btn-linha" type="button" data-fechar>Voltar</button><button class="btn ag-btn-perigo-cheio" type="button" data-acao="cancelar-sim">Cancelar pedido</button></div>');
      } else if (a === 'cancelar-sim' && p) {
        var meu = doAparelho().filter(function (x) { return x.codigo === p.codigo; })[0] || {};
        loja.executar('cancelar', { id: p.id, codigo: p.codigo, whats: meu.whats || (p.cliente && p.cliente.whats), motivo: 'Cancelado pelo cliente.' }).then(function (r) {
          if (r.db) db = r.db;
          dlg.fechar();
          if (!r.ok) { avisar(r.erros[0] || 'Não foi possível cancelar.', 'erro'); return; }
          avisar('Pedido cancelado.');
          telaAcompanhar(true);
        });
      }
    });
    document.addEventListener('submit', function (e) {
      if (!e.target || e.target.id !== 'pd-consultar') return;
      e.preventDefault();
      var cod = UI.$('pd-c-codigo').value;
      var w = UI.$('pd-c-whats').value;
      loja.buscar(cod, w).then(function (r) {
        var err = UI.$('pd-c-erro');
        if (!r.ok) { err.textContent = r.erros[0]; err.hidden = false; UI.anunciar(anuncio, r.erros[0]); return; }
        if (r.db) db = r.db;
        var l = meus.ler([]) || [];
        if (!l.some(function (x) { return x.codigo === r.pedido.codigo; })) l.unshift({ id: r.pedido.id, codigo: r.pedido.codigo, whats: r.pedido.cliente.whats });
        meus.gravar(l.slice(0, 20));
        location.hash = r.pedido.codigo;
      });
    });
  }

  atualizarContador();
  if (PAGINA === 'cardapio') iniciarCardapio();
  else if (PAGINA === 'finalizar') iniciarFinalizar();
  else if (PAGINA === 'acompanhar') iniciarAcompanhar();
})();
