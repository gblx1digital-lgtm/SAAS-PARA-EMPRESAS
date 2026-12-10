/**
 * Motor dos pedidos online das pizzarias: funções puras, que rodam no navegador (demonstração, dados no próprio
 * aparelho) e no Node (testes e, depois, a versão oficial no servidor). Usa do motor de horários (src/agenda/motor.js)
 * só as datas, o fuso e o WhatsApp.
 *
 * Valores em reais com centavos (54.9); as contas são feitas em centavos inteiros (sem erro de arredondamento).
 * "agora" = { data: 'AAAA-MM-DD', min } no fuso da pizzaria (AgendaMotor.agoraNoFuso).
 *
 * Banco (db):
 * - config: fuso, funcionamento { 0..6: [[ini, fim]] } (0 = domingo), pausado (a pizzaria fechou os pedidos agora),
 *   confirmacao ('manual': o pedido chega "Aguardando confirmação"; 'automatica': já confirmado), cobranca (pizza de
 *   mais de um sabor: 'maior' = o preço do sabor mais caro; 'media' = a média dos sabores), entrega { ativa, bairros
 *   [{ id, nome, taxa }], minimo, gratisAcima }, retirada { ativa }, local { ativa }, pagamentos { pix, dinheiro,
 *   credito, debito, vale } e tempos { entrega, retirada } (minutos; null = não mostra estimativa nenhuma)
 * - tamanhos [{ id, nome, fatias, sabores (máximo), ativo }], massas [{ id, nome, preco, ativo }],
 *   bordas [{ id, nome, precos { tamanho: valor }, ativo }], adicionais [{ id, nome, preco, ativo }]
 * - categorias [{ id, nome, tipo: 'pizza' | 'outro' }]
 * - produtos [{ id, categoria, tipo: 'pizza' | 'outro', nome, descricao, ingredientes, removiveis,
 *   precos { tamanho: valor } (pizza; sem o tamanho = não tem nele), opcoes [{ id, nome, preco }] (outro),
 *   disponivel, exemplo, origem ('citado' | 'exemplo'), destaque, icone }]
 * - combos [{ id, nome, descricao, preco, tamanho, sabores, categorias (de onde saem os sabores), inclui [{ produto,
 *   opcao, qtd }], disponivel, exemplo }]
 * - cupons [{ id, codigo, tipo: 'percentual' | 'valor' | 'entrega', valor, minimo, ativo, exemplo }]
 * - pedidos [{ id, numero, codigo, criadoEm, data, min, itens, subtotal, taxa, desconto, total, cupom, recebimento
 *   ('entrega' | 'retirada' | 'local'), endereco { rua, numero, complemento, bairro, bairroNome, referencia },
 *   cliente { nome, whats }, pagamento { forma, trocoPara }, pago, status, historico, origem ('site' | 'painel' |
 *   'exemplo'), motivo }]
 *
 * Itens do carrinho e do pedido (a "linha"):
 * - pizza: { tipo: 'pizza', tamanho, sabores [produtos], massa, borda, adicionais [ids], sem { produto: [ingredientes] }, obs, qtd }
 * - outro: { tipo: 'outro', produto, opcao, obs, qtd }
 * - combo: { tipo: 'combo', combo, sabores, massa, borda, adicionais, sem, obs, qtd }
 *
 * Regra de ouro: o preço é sempre calculado aqui, pelas regras da pizzaria, e conferido de novo no momento de gravar
 * (criarPedido não confia no total que a tela mostrou). Nada de pagamento aprovado: o pagamento fica "a receber" até
 * a pizzaria marcar que recebeu.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('../agenda/motor'));
  else raiz.PedidosMotor = fabrica(raiz.AgendaMotor);
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';

  var VERSAO = 1;
  var lista = function (v) { return Array.isArray(v) ? v : []; };
  var limpa = function (s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max); };
  var semAcento = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  function mais(o, extra) {
    var r = {};
    Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; });
    Object.keys(extra || {}).forEach(function (k) { r[k] = extra[k]; });
    return r;
  }

  // ─── Dinheiro ───────────────────────────────────────────────────────────────
  /** 54.9 → 5490 (null/vazio → null). */
  function centavos(v) {
    if (v === null || v === undefined || v === '' || !isFinite(v)) return null;
    return Math.round(Number(v) * 100);
  }
  function reais(c) { return Math.round(c) / 100; }
  var temValor = function (v) { return v !== null && v !== undefined && v !== '' && isFinite(v) && Number(v) >= 0; };
  var moeda = function (v) { return A.moeda(v); };
  /** "R$ 45,90", "45,9", "45" → 45.9 (vazio ou inválido → null). */
  function lerValor(txt) {
    if (typeof txt === 'number') return isFinite(txt) && txt >= 0 ? Math.round(txt * 100) / 100 : null;
    var s = String(txt == null ? '' : txt).replace(/[^\d,.]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var v = Number(s);
    return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  }

  // ─── Textos fixos ───────────────────────────────────────────────────────────
  var RECEBIMENTOS = {
    entrega: { nome: 'Entrega', icone: 'moto', texto: 'No seu endereço' },
    retirada: { nome: 'Retirada', icone: 'sacola', texto: 'Você retira na pizzaria' },
    local: { nome: 'Comer no local', icone: 'garfo', texto: 'Você come no salão' }
  };
  var PAGAMENTOS = {
    pix: { nome: 'Pix', icone: 'pix' },
    dinheiro: { nome: 'Dinheiro', icone: 'dinheiro' },
    credito: { nome: 'Cartão de crédito', icone: 'cartao' },
    debito: { nome: 'Cartão de débito', icone: 'cartao' },
    vale: { nome: 'Vale-refeição', icone: 'cartao' }
  };
  // Onde o pagamento acontece (nunca online: sem integração de pagamento, nada é cobrado pelo site)
  var ONDE_PAGA = { entrega: 'na entrega', retirada: 'na retirada', local: 'no local' };
  var STATUS = ['aguardando', 'confirmado', 'preparo', 'pronto', 'saiu', 'entregue', 'cancelado'];
  var STATUS_TXT = {
    aguardando: 'Aguardando confirmação', confirmado: 'Confirmado', preparo: 'Em preparação', pronto: 'Pronto para retirada',
    saiu: 'Saiu para entrega', entregue: 'Entregue', cancelado: 'Cancelado'
  };
  /** As etapas de cada pedido, pela forma de receber. */
  function fluxo(p) {
    var r = p && p.recebimento;
    if (r === 'entrega') return ['aguardando', 'confirmado', 'preparo', 'saiu', 'entregue'];
    return ['aguardando', 'confirmado', 'preparo', 'pronto', 'entregue'];
  }
  /** O nome da situação para este pedido ("Pronto para servir" no salão, "Retirado" na retirada...). */
  function textoStatus(p, status) {
    var s = status || (p && p.status);
    var r = p && p.recebimento;
    if (s === 'pronto' && r === 'local') return 'Pronto para servir';
    if (s === 'entregue' && r === 'retirada') return 'Retirado';
    if (s === 'entregue' && r === 'local') return 'Servido';
    return STATUS_TXT[s] || s;
  }
  /** A próxima etapa (para o botão do painel) ou null no fim e no cancelado. */
  function proximoStatus(p) {
    var f = fluxo(p);
    var i = f.indexOf(p.status);
    return i >= 0 && i < f.length - 1 ? f[i + 1] : null;
  }
  var ABERTOS = ['aguardando', 'confirmado', 'preparo', 'pronto', 'saiu'];
  var emAberto = function (p) { return ABERTOS.indexOf(p.status) >= 0; };
  /** Confirmado pela pizzaria (da confirmação em diante, sem os cancelados). */
  var confirmado = function (p) { return p.status !== 'cancelado' && p.status !== 'aguardando'; };

  // ─── Buscas ─────────────────────────────────────────────────────────────────
  function porId(l, id) { return lista(l).filter(function (x) { return x && x.id === id; })[0] || null; }
  var produto = function (db, id) { return porId(db.produtos, id); };
  var tamanho = function (db, id) { return porId(db.tamanhos, id); };
  var massa = function (db, id) { return porId(db.massas, id); };
  var borda = function (db, id) { return porId(db.bordas, id); };
  var adicional = function (db, id) { return porId(db.adicionais, id); };
  var combo = function (db, id) { return porId(db.combos, id); };
  var categoria = function (db, id) { return porId(db.categorias, id); };
  var bairro = function (db, id) { return porId(((db.config || {}).entrega || {}).bairros, id); };
  var pedido = function (db, id) { return porId(db.pedidos, id); };
  var ativo = function (x) { return Boolean(x) && x.ativo !== false; };
  var disponivel = function (x) { return Boolean(x) && x.disponivel !== false; };
  function cupomPorCodigo(db, codigo) {
    var c = String(codigo || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!c) return null;
    return lista(db.cupons).filter(function (x) { return String(x.codigo || '').toUpperCase() === c; })[0] || null;
  }
  /** O preço do sabor no tamanho (null: o sabor não é feito nesse tamanho). */
  function precoDoSabor(p, tam) { var v = p && p.precos ? p.precos[tam] : null; return temValor(v) ? Number(v) : null; }
  function precoDaBorda(b, tam) { var v = b && b.precos ? b.precos[tam] : null; return temValor(v) ? Number(v) : null; }
  /** O menor preço do produto (o "a partir de" do cardápio), ou null. */
  function aPartirDe(db, p) {
    if (!p) return null;
    var vals = [];
    if (p.tipo === 'pizza') lista(db.tamanhos).filter(ativo).forEach(function (t) { var v = precoDoSabor(p, t.id); if (v !== null) vals.push(v); });
    else lista(p.opcoes).forEach(function (o) { if (temValor(o.preco)) vals.push(Number(o.preco)); });
    return vals.length ? Math.min.apply(null, vals) : null;
  }
  /** Os tamanhos em que o sabor é feito (ativos e com preço). */
  function tamanhosDoSabor(db, p) { return lista(db.tamanhos).filter(function (t) { return ativo(t) && precoDoSabor(p, t.id) !== null; }); }
  /** Os sabores que podem entrar numa pizza deste tamanho (ou do combo): disponíveis e com preço nele. */
  function saboresPara(db, tam, cmb) {
    var cats = cmb && lista(cmb.categorias).length ? cmb.categorias : null;
    return lista(db.produtos).filter(function (p) {
      return p.tipo === 'pizza' && disponivel(p) && precoDoSabor(p, tam) !== null && (!cats || cats.indexOf(p.categoria) >= 0);
    });
  }

  // ─── Preço de uma linha do carrinho ─────────────────────────────────────────
  var MAX_QTD = 20;
  var MAX_ADICIONAIS = 6;
  var MAX_OBS = 140;
  function inteiro(v, padrao) { var n = Math.floor(Number(v)); return isFinite(n) ? n : padrao; }
  /** As escolhas da pizza conferidas (sabores, massa, borda, adicionais, sem). Devolve { erros, partes, linha }. */
  function conferirPizza(db, l, tam, maxSabores, cmb) {
    var erros = [];
    var sabores = lista(l.sabores).map(String);
    var t = tamanho(db, tam);
    if (!sabores.length) erros.push('Escolha pelo menos um sabor.');
    if (sabores.length > maxSabores) erros.push(maxSabores === 1 ? 'Esse tamanho é de um sabor só.' : 'Esse tamanho aceita até ' + maxSabores + ' sabores.');
    if (sabores.filter(function (s, i) { return sabores.indexOf(s) !== i; }).length) erros.push('O mesmo sabor foi escolhido duas vezes.');
    var permitidos = saboresPara(db, tam, cmb);
    var precos = [];
    sabores.forEach(function (id) {
      var p = produto(db, id);
      if (!p || p.tipo !== 'pizza') { erros.push('Um dos sabores não existe mais no cardápio.'); return; }
      if (!disponivel(p)) { erros.push(p.nome + ' está indisponível no momento.'); return; }
      if (permitidos.indexOf(p) < 0) { erros.push(p.nome + (cmb ? ' não faz parte deste combo.' : ' não é feita no tamanho ' + (t ? t.nome : tam) + '.')); return; }
      precos.push(centavos(precoDoSabor(p, tam)));
    });
    var m = l.massa ? massa(db, l.massa) : null;
    if (l.massa && !ativo(m)) erros.push('Esse tipo de massa não está disponível.');
    var b = l.borda ? borda(db, l.borda) : null;
    if (l.borda && (!ativo(b) || precoDaBorda(b, tam) === null)) erros.push('Essa borda não está disponível nesse tamanho.');
    var ads = lista(l.adicionais).map(String);
    if (ads.length > MAX_ADICIONAIS) erros.push('Escolha até ' + MAX_ADICIONAIS + ' adicionais.');
    var adCent = 0;
    ads.forEach(function (id, i) {
      var a = adicional(db, id);
      if (ads.indexOf(id) !== i) erros.push('Um adicional foi escolhido duas vezes.');
      else if (!ativo(a)) erros.push('Um dos adicionais não está mais disponível.');
      else adCent += centavos(a.preco) || 0;
    });
    // Ingredientes que o cliente tirou: só os removíveis de cada sabor escolhido
    var sem = {};
    var semBruto = l.sem && typeof l.sem === 'object' ? l.sem : {};
    Object.keys(semBruto).forEach(function (id) {
      var p = produto(db, id);
      var tirar = lista(semBruto[id]).map(function (x) { return limpa(x, 40); }).filter(Boolean);
      if (!tirar.length) return;
      if (!p || sabores.indexOf(id) < 0) return; // sabor que saiu da pizza: a escolha some junto
      var pode = lista(p.removiveis);
      var fora = tirar.filter(function (x) { return pode.indexOf(x) < 0; });
      if (fora.length) erros.push('Não dá para tirar ' + fora[0] + ' da ' + p.nome + '.');
      else sem[id] = tirar.filter(function (x, i) { return tirar.indexOf(x) === i; });
    });
    return {
      erros: erros, precos: precos, massaCent: m ? centavos(m.preco) || 0 : 0, bordaCent: b ? centavos(precoDaBorda(b, tam)) || 0 : 0, adCent: adCent,
      linha: { sabores: sabores, massa: m ? m.id : null, borda: b ? b.id : null, adicionais: ads, sem: sem },
      m: m, b: b
    };
  }
  /** A cobrança dos sabores (a regra da pizzaria): o mais caro ou a média, em centavos. */
  function cobrarSabores(db, precos) {
    if (!precos.length) return 0;
    if (((db.config || {}).cobranca) === 'media') return Math.round(precos.reduce(function (s, v) { return s + v; }, 0) / precos.length);
    return Math.max.apply(null, precos);
  }
  /**
   * Confere uma linha do carrinho e calcula o preço pelas regras da pizzaria. Devolve { ok, erros, linha (só os campos
   * esperados), unitario, total (reais), titulo, detalhes [frases], partes { sabores, massa, borda, adicionais } }.
   */
  function precoDaLinha(db, bruta) {
    var l = bruta && typeof bruta === 'object' ? bruta : {};
    var erros = [];
    var qtd = inteiro(l.qtd, 1);
    if (qtd < 1 || qtd > MAX_QTD) erros.push('A quantidade vai de 1 a ' + MAX_QTD + '.');
    var obs = limpa(l.obs, MAX_OBS);
    if (String(l.obs || '').length > MAX_OBS) erros.push('A observação pode ter até ' + MAX_OBS + ' letras.');
    var r = { ok: false, erros: erros, linha: null, unitario: 0, total: 0, titulo: '', detalhes: [], partes: {} };
    var detalhes = [];
    var unit = 0;
    if (l.tipo === 'pizza') {
      var t = tamanho(db, l.tamanho);
      if (!ativo(t)) { erros.push('Escolha o tamanho da pizza.'); return r; }
      var cp = conferirPizza(db, l, t.id, Math.max(1, inteiro(t.sabores, 1)), null);
      erros.push.apply(erros, cp.erros);
      var sab = cobrarSabores(db, cp.precos);
      unit = sab + cp.massaCent + cp.bordaCent + cp.adCent;
      var nomes = cp.linha.sabores.map(function (id) { var p = produto(db, id); return p ? p.nome : ''; }).filter(Boolean);
      r.titulo = 'Pizza ' + t.nome.toLowerCase() + (nomes.length > 1 ? ' · ' + (nomes.length === 2 ? 'meio a meio' : nomes.length + ' sabores') : '');
      var fracao = { 2: '½ ', 3: '⅓ ', 4: '¼ ' }[nomes.length] || '';
      detalhes.push(nomes.length > 1 ? nomes.map(function (n) { return fracao + n; }).join(' · ') : (nomes[0] || ''));
      r.linha = mais({ tipo: 'pizza', tamanho: t.id }, cp.linha);
      r.partes = { sabores: reais(sab), massa: reais(cp.massaCent), borda: reais(cp.bordaCent), adicionais: reais(cp.adCent) };
      descreverEscolhas(db, cp, detalhes);
    } else if (l.tipo === 'combo') {
      var c = combo(db, l.combo);
      if (!c) { erros.push('Esse combo não existe mais.'); return r; }
      if (!disponivel(c)) erros.push(c.nome + ' está indisponível no momento.');
      var tc = tamanho(db, c.tamanho);
      if (!tc) { erros.push('O tamanho da pizza do combo não existe mais.'); return r; }
      var cc = conferirPizza(db, l, tc.id, Math.max(1, Math.min(inteiro(c.sabores, 1), inteiro(tc.sabores, 1))), c);
      erros.push.apply(erros, cc.erros);
      lista(c.inclui).forEach(function (x) {
        var p = produto(db, x.produto);
        if (!p || !disponivel(p)) erros.push('Um item do combo está indisponível no momento.');
      });
      unit = (centavos(c.preco) || 0) + cc.massaCent + cc.bordaCent + cc.adCent;
      var ns = cc.linha.sabores.map(function (id) { var p = produto(db, id); return p ? p.nome : ''; }).filter(Boolean);
      r.titulo = c.nome;
      detalhes.push('Pizza ' + tc.nome.toLowerCase() + ': ' + (ns.join(' · ') || 'escolha os sabores'));
      lista(c.inclui).forEach(function (x) {
        var p = produto(db, x.produto);
        var o = p ? porId(p.opcoes, x.opcao) : null;
        if (p) detalhes.push((x.qtd > 1 ? x.qtd + ' × ' : '') + p.nome + (o && o.nome ? ' ' + o.nome : ''));
      });
      r.linha = mais({ tipo: 'combo', combo: c.id }, cc.linha);
      r.partes = { combo: reais(centavos(c.preco) || 0), massa: reais(cc.massaCent), borda: reais(cc.bordaCent), adicionais: reais(cc.adCent) };
      descreverEscolhas(db, cc, detalhes);
    } else if (l.tipo === 'outro') {
      var p = produto(db, l.produto);
      if (!p || p.tipo === 'pizza') { erros.push('Esse item não existe mais no cardápio.'); return r; }
      if (!disponivel(p)) erros.push(p.nome + ' está indisponível no momento.');
      var ops = lista(p.opcoes).filter(function (o) { return temValor(o.preco) && o.ativo !== false; });
      var o = porId(ops, l.opcao) || (ops.length === 1 ? ops[0] : null);
      if (!o) { erros.push('Escolha a opção de ' + p.nome + '.'); return r; }
      unit = centavos(o.preco) || 0;
      r.titulo = p.nome + (o.nome ? ' · ' + o.nome : '');
      r.linha = { tipo: 'outro', produto: p.id, opcao: o.id };
      r.partes = { item: reais(unit) };
    } else {
      erros.push('Item inválido.');
      return r;
    }
    if (obs) detalhes.push('Obs.: ' + obs);
    r.linha.obs = obs;
    r.linha.qtd = Math.max(1, Math.min(MAX_QTD, qtd));
    r.unitario = reais(unit);
    r.total = reais(unit * r.linha.qtd);
    r.detalhes = detalhes.filter(Boolean);
    r.ok = !erros.length;
    return r;
  }
  function descreverEscolhas(db, cp, detalhes) {
    // A massa só aparece quando não é a de sempre (a primeira ativa, sem custo): "Massa tradicional" em todo item é ruído
    var padrao = lista(db.massas).filter(ativo)[0];
    if (cp.m && (cp.m !== padrao || cp.massaCent > 0)) detalhes.push('Massa ' + cp.m.nome.toLowerCase());
    if (cp.b) detalhes.push('Borda de ' + cp.b.nome.toLowerCase());
    var ads = cp.linha.adicionais.map(function (id) { var a = adicional(db, id); return a ? a.nome : ''; }).filter(Boolean);
    if (ads.length) detalhes.push('Adicionais: ' + ads.join(', '));
    Object.keys(cp.linha.sem).forEach(function (id) {
      var p = produto(db, id);
      if (p) detalhes.push((cp.linha.sabores.length > 1 ? p.nome + ' sem ' : 'Sem ') + cp.linha.sem[id].join(', '));
    });
  }

  // ─── Carrinho, entrega e cupom ──────────────────────────────────────────────
  var MAX_LINHAS = 30;
  /** As formas de receber que a pizzaria oferece (na ordem de sempre). */
  function recebimentos(db) {
    var c = db.config || {};
    return ['entrega', 'retirada', 'local'].filter(function (r) { return c[r] && c[r].ativa; });
  }
  function formasDePagamento(db) {
    var p = (db.config || {}).pagamentos || {};
    return Object.keys(PAGAMENTOS).filter(function (k) { return p[k]; });
  }
  /** A taxa de entrega do bairro (com a entrega grátis acima de um valor, quando a pizzaria tem). */
  function taxaDeEntrega(db, bairroId, subtotalCent) {
    var e = (db.config || {}).entrega || {};
    var b = bairro(db, bairroId);
    if (!b) return { ok: false, erro: 'Escolha o bairro da entrega.' };
    if (b.ativo === false) return { ok: false, erro: 'A pizzaria não está entregando em ' + b.nome + ' agora.' };
    var gratis = centavos(e.gratisAcima);
    if (gratis !== null && gratis > 0 && subtotalCent >= gratis) return { ok: true, taxaCent: 0, gratis: true, bairro: b };
    return { ok: true, taxaCent: centavos(b.taxa) || 0, gratis: false, bairro: b };
  }
  /** O cupom vale neste pedido? Devolve { ok, motivo, cupom, descontoCent, entregaGratis }. */
  function conferirCupom(db, codigo, ctx) {
    var c = cupomPorCodigo(db, codigo);
    if (!c || c.ativo === false) return { ok: false, motivo: 'Cupom não encontrado ou fora da validade.' };
    var minimo = centavos(c.minimo);
    if (minimo && ctx.subtotalCent < minimo) return { ok: false, cupom: c, motivo: 'Esse cupom vale para pedidos a partir de ' + moeda(reais(minimo)) + '.' };
    if (c.tipo === 'entrega') {
      if (ctx.recebimento && ctx.recebimento !== 'entrega') return { ok: false, cupom: c, motivo: 'Esse cupom é de entrega grátis: vale só na entrega.' };
      return { ok: true, cupom: c, descontoCent: 0, entregaGratis: true };
    }
    if (c.tipo === 'percentual') {
      var pct = Math.max(0, Math.min(100, Number(c.valor) || 0));
      return { ok: true, cupom: c, descontoCent: Math.round(ctx.subtotalCent * pct / 100), entregaGratis: false };
    }
    var v = centavos(c.valor) || 0;
    return { ok: true, cupom: c, descontoCent: Math.min(v, ctx.subtotalCent), entregaGratis: false };
  }
  /**
   * As contas do carrinho: cada linha conferida, o subtotal, a taxa de entrega, o desconto do cupom e o total.
   * o: { itens, recebimento, bairro, cupom }. Devolve { linhas: [precoDaLinha + indice], subtotal, taxa, desconto,
   * total, erros (do carrinho), cupom { ok, motivo, codigo, tipo }, minimo { falta } , taxaErro, gratis }.
   */
  function totais(db, o) {
    o = o || {};
    var itens = lista(o.itens).slice(0, MAX_LINHAS);
    var linhas = itens.map(function (l, i) { var r = precoDaLinha(db, l); r.indice = i; return r; });
    var subtotalCent = linhas.reduce(function (s, l) { return s + (l.ok ? centavos(l.total) : 0); }, 0);
    var erros = [];
    if (lista(o.itens).length > MAX_LINHAS) erros.push('O carrinho tem itens demais. Divida em dois pedidos.');
    var taxaCent = 0;
    var taxaErro = '';
    var gratis = false;
    var e = (db.config || {}).entrega || {};
    var minimo = null;
    if (o.recebimento === 'entrega' && o.bairro) {
      var t = taxaDeEntrega(db, o.bairro, subtotalCent);
      if (t.ok) { taxaCent = t.taxaCent; gratis = t.gratis; } else taxaErro = t.erro;
    }
    if (o.recebimento === 'entrega') {
      var min = centavos(e.minimo);
      if (min && subtotalCent < min) minimo = { valor: reais(min), falta: reais(min - subtotalCent) };
    }
    var cupom = null;
    var descontoCent = 0;
    if (o.cupom) {
      var c = conferirCupom(db, o.cupom, { subtotalCent: subtotalCent, recebimento: o.recebimento });
      cupom = { ok: c.ok, motivo: c.motivo || '', codigo: c.cupom ? c.cupom.codigo : String(o.cupom).toUpperCase(), tipo: c.cupom ? c.cupom.tipo : '' };
      if (c.ok) {
        descontoCent = c.descontoCent || 0;
        if (c.entregaGratis && o.recebimento === 'entrega') { descontoCent += taxaCent; cupom.entregaGratis = true; }
        cupom.descricao = descreverCupom(c.cupom);
      }
    }
    var totalCent = Math.max(0, subtotalCent + taxaCent - descontoCent);
    return {
      linhas: linhas, subtotal: reais(subtotalCent), taxa: reais(taxaCent), desconto: reais(descontoCent), total: reais(totalCent),
      erros: erros, cupom: cupom, minimo: minimo, taxaErro: taxaErro, gratis: gratis, qtd: linhas.reduce(function (s, l) { return s + (l.linha ? l.linha.qtd : 0); }, 0)
    };
  }
  function descreverCupom(c) {
    if (!c) return '';
    var min = temValor(c.minimo) && Number(c.minimo) > 0 ? ' em pedidos a partir de ' + moeda(Number(c.minimo)) : '';
    if (c.tipo === 'entrega') return 'Entrega grátis' + min;
    if (c.tipo === 'percentual') return (Number(c.valor) || 0) + '% de desconto' + min;
    return moeda(Number(c.valor) || 0) + ' de desconto' + min;
  }

  // ─── Funcionamento ──────────────────────────────────────────────────────────
  function faixasDoDia(db, data) { return lista(((db.config || {}).funcionamento || {})[A.diaDaSemana(data)]); }
  /**
   * A pizzaria está recebendo pedidos agora? { aberta, pausada, faixa: [ini, fim] (a de agora), abre: { data, min } (a
   * próxima abertura, até 7 dias à frente), fecha: min }.
   */
  function situacaoDaLoja(db, agora) {
    var c = db.config || {};
    var hoje = faixasDoDia(db, agora.data);
    var faixa = hoje.filter(function (f) { return agora.min >= f[0] && agora.min < f[1]; })[0] || null;
    var abre = null;
    for (var d = 0; d <= 7 && !abre; d++) {
      var data = A.somarDias(agora.data, d);
      var prox = faixasDoDia(db, data).filter(function (f) { return d > 0 || f[0] > agora.min; })[0];
      if (prox) abre = { data: data, min: prox[0], hoje: d === 0, amanha: d === 1 };
    }
    return { aberta: Boolean(faixa) && !c.pausado, pausada: Boolean(c.pausado), faixa: faixa, fecha: faixa ? faixa[1] : null, abre: abre };
  }
  /** "Aberto agora · até 23:30", "Fechado agora · abre hoje às 18:00", "Fechado agora · abre sexta às 18:00". */
  function textoDaLoja(s) {
    if (s.aberta) return 'Aberto agora' + (s.fecha !== null && s.fecha < 1440 ? ' · até ' + A.hhmm(s.fecha) : '');
    var pre = s.pausada ? 'Pedidos pausados' : 'Fechado agora';
    if (!s.abre) return pre;
    var quando = s.abre.hoje ? 'hoje' : s.abre.amanha ? 'amanhã' : A.DIAS[A.diaDaSemana(s.abre.data)].replace('-feira', '');
    return pre + ' · abre ' + quando + ' às ' + A.hhmm(s.abre.min);
  }

  // ─── Pedido ─────────────────────────────────────────────────────────────────
  var LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function novoCodigo(db, aleatorio) {
    var rnd = aleatorio || Math.random;
    for (var n = 0; n < 50; n++) {
      var c = '';
      for (var i = 0; i < 6; i++) c += LETRAS.charAt(Math.floor(rnd() * LETRAS.length) % LETRAS.length);
      if (!lista(db.pedidos).some(function (p) { return p.codigo === c; })) return c;
    }
    return String(Date.now()).slice(-6);
  }
  /** O id do pedido: o número (único no banco), o instante e um sorteio. */
  function novoId(db, numero, aleatorio) {
    var base = 'pd' + numero + '-' + Date.now().toString(36) + Math.floor((aleatorio || Math.random)() * 1e9).toString(36);
    var id = base;
    for (var n = 2; lista(db.pedidos).some(function (p) { return p.id === id; }); n++) id = base + '-' + n;
    return id;
  }
  var codigoLimpo = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  function codigoTexto(c) { var s = codigoLimpo(c); return s.length === 6 ? s.slice(0, 3) + '-' + s.slice(3) : s; }
  var marca = function (o) { return (o && o.instante) || new Date().toISOString(); };
  function proximoNumero(db) {
    var maior = lista(db.pedidos).reduce(function (m, p) { return Math.max(m, Number(p.numero) || 0); }, 0);
    return Math.max(maior + 1, Number(db.seq) || 0, 101);
  }

  /** Confere o endereço da entrega. Devolve { erros: { campo: frase }, endereco }. */
  function validarEndereco(db, e) {
    e = e && typeof e === 'object' ? e : {};
    var end = { rua: limpa(e.rua, 90), numero: limpa(e.numero, 12), complemento: limpa(e.complemento, 60), bairro: String(e.bairro || ''), referencia: limpa(e.referencia, 80) };
    var erros = {};
    if ((end.rua.match(/[A-Za-zÀ-ÿ]/g) || []).length < 3) erros.rua = 'Informe a rua.';
    if (!end.numero) erros.numero = 'Informe o número (ou "s/n").';
    var b = bairro(db, end.bairro);
    if (!b) erros.bairro = 'Escolha o bairro.';
    else end.bairroNome = b.nome;
    return { erros: erros, endereco: end };
  }
  /**
   * Confere um pedido inteiro, como a pizzaria vai receber: os itens (de novo, pelas regras atuais), a forma de
   * receber, o endereço e a taxa, o pedido mínimo, o cupom, o cliente, o pagamento (e o troco) e o horário.
   * pedido: { itens, recebimento, endereco, cliente { nome, whats }, pagamento { forma, trocoPara }, cupom }.
   * o: { agora, demo (a demonstração aceita pedido com a pizzaria fechada), porDono }. Devolve { ok, erros [frases],
   * campos { campo: frase }, totais }.
   */
  function validarPedido(db, ped, o) {
    o = o || {};
    ped = ped && typeof ped === 'object' ? ped : {};
    var erros = [];
    var campos = {};
    var itens = lista(ped.itens);
    if (!itens.length) erros.push('O carrinho está vazio.');
    var rec = String(ped.recebimento || '');
    var formas = recebimentos(db);
    if (formas.indexOf(rec) < 0) { campos.recebimento = 'Escolha como quer receber o pedido.'; erros.push(campos.recebimento); }
    var end = null;
    if (rec === 'entrega') {
      var ve = validarEndereco(db, ped.endereco);
      end = ve.endereco;
      Object.keys(ve.erros).forEach(function (k) { campos['endereco.' + k] = ve.erros[k]; erros.push(ve.erros[k]); });
    }
    var t = totais(db, { itens: itens, recebimento: rec, bairro: end && end.bairro, cupom: ped.cupom });
    t.linhas.forEach(function (l) { if (!l.ok) erros.push((l.titulo ? l.titulo + ': ' : '') + (l.erros[0] || 'item inválido.')); });
    erros.push.apply(erros, t.erros);
    if (rec === 'entrega' && t.taxaErro && !campos['endereco.bairro']) { campos['endereco.bairro'] = t.taxaErro; erros.push(t.taxaErro); }
    if (t.minimo) erros.push('O pedido mínimo para entrega é ' + moeda(t.minimo.valor) + '. Faltam ' + moeda(t.minimo.falta) + '.');
    if (ped.cupom && t.cupom && !t.cupom.ok) { campos.cupom = t.cupom.motivo; erros.push(t.cupom.motivo); }
    // Cliente: nome e WhatsApp (o mesmo conferidor do agendamento)
    var vc = A.validarCliente(ped.cliente, { whatsObrigatorio: !o.porDono, porDono: o.porDono });
    Object.keys(vc.erros).forEach(function (k) { if (k !== 'obs') { campos['cliente.' + k] = vc.erros[k]; erros.push(vc.erros[k]); } });
    // Pagamento: uma das formas que a pizzaria aceita (sempre pago na entrega, na retirada ou no local)
    var pg = ped.pagamento && typeof ped.pagamento === 'object' ? ped.pagamento : {};
    var forma = String(pg.forma || '');
    if (formasDePagamento(db).indexOf(forma) < 0) { campos['pagamento.forma'] = 'Escolha a forma de pagamento.'; erros.push(campos['pagamento.forma']); }
    var troco = null;
    if (forma === 'dinheiro' && pg.trocoPara !== undefined && pg.trocoPara !== null && pg.trocoPara !== '') {
      troco = lerValor(pg.trocoPara);
      if (troco === null || centavos(troco) < centavos(t.total)) { campos['pagamento.trocoPara'] = 'O troco precisa ser para um valor igual ou maior que o total (' + moeda(t.total) + ').'; erros.push(campos['pagamento.trocoPara']); }
    }
    // Horário: a versão oficial só recebe com a pizzaria aberta; a demonstração deixa testar a qualquer hora
    if (!o.demo && !o.porDono && o.agora) {
      var s = situacaoDaLoja(db, o.agora);
      if (!s.aberta) erros.push(s.pausada ? 'A pizzaria pausou os pedidos pelo site agora. Tente de novo em instantes.' : 'A pizzaria está fechada agora. ' + textoDaLoja(s) + '.');
    }
    return { ok: !erros.length, erros: erros, campos: campos, totais: t, endereco: end, cliente: vc.cliente, troco: troco };
  }
  /**
   * Grava o pedido depois de conferir tudo de novo. o: { agora, demo, porDono, origem, aleatorio, instante }.
   * Devolve { ok: true, pedido } ou { ok: false, erros, campos }.
   */
  function criarPedido(db, ped, o) {
    o = o || {};
    if (!o.agora) o = mais(o, { agora: A.agoraNoFuso((db.config || {}).fuso) });
    var v = validarPedido(db, ped, o);
    if (!v.ok) return { ok: false, erros: v.erros, campos: v.campos, totais: v.totais };
    var t = v.totais;
    var auto = ((db.config || {}).confirmacao) === 'automatica' || o.porDono;
    var em = marca(o);
    var numero = proximoNumero(db);
    var p = {
      id: novoId(db, numero, o.aleatorio), numero: numero, codigo: novoCodigo(db, o.aleatorio), criadoEm: em, data: o.agora.data, min: o.agora.min,
      itens: t.linhas.map(function (l) { return mais(l.linha, { titulo: l.titulo, detalhes: l.detalhes, unitario: l.unitario, total: l.total }); }),
      subtotal: t.subtotal, taxa: t.taxa, desconto: t.desconto, total: t.total,
      cupom: t.cupom && t.cupom.ok ? { codigo: t.cupom.codigo, descricao: t.cupom.descricao } : null,
      recebimento: ped.recebimento, endereco: v.endereco, cliente: { nome: v.cliente.nome, whats: v.cliente.whats },
      pagamento: { forma: ped.pagamento.forma, trocoPara: v.troco }, pago: false,
      status: auto ? 'confirmado' : 'aguardando', origem: o.origem || (o.porDono ? 'painel' : 'site'),
      historico: [{ em: em, status: 'recebido', por: o.porDono ? 'pizzaria' : 'cliente' }].concat(auto ? [{ em: em, status: 'confirmado', por: 'pizzaria' }] : [])
    };
    if (!Array.isArray(db.pedidos)) db.pedidos = [];
    db.pedidos.push(p);
    db.seq = p.numero + 1;
    return { ok: true, pedido: p };
  }
  /** Muda a situação de um pedido (só a pizzaria). Só para a próxima etapa do fluxo dele, ou para cancelado. */
  function mudarStatus(db, d, o) {
    var p = pedido(db, d && d.id);
    if (!p) return { ok: false, erros: ['Pedido não encontrado.'] };
    var novo = String(d.status || '');
    if (novo === 'cancelado') return cancelarPedido(db, d, o);
    if (p.status === 'cancelado' || p.status === 'entregue') return { ok: false, erros: ['Esse pedido já foi encerrado.'] };
    var f = fluxo(p);
    if (f.indexOf(novo) < 0) return { ok: false, erros: ['Situação inválida para esse pedido.'] };
    if (f.indexOf(novo) <= f.indexOf(p.status)) return { ok: false, erros: ['O pedido já passou dessa etapa.'] };
    p.status = novo;
    (p.historico = lista(p.historico)).push({ em: marca(o), status: novo, por: 'pizzaria' });
    return { ok: true, pedido: p };
  }
  /** Cancela: a pizzaria, a qualquer momento antes da entrega; o cliente, só enquanto aguarda a confirmação. */
  function cancelarPedido(db, d, o) {
    o = o || {};
    var p = pedido(db, d && d.id);
    if (!p) return { ok: false, erros: ['Pedido não encontrado.'] };
    if (p.status === 'cancelado') return { ok: false, erros: ['Esse pedido já foi cancelado.'] };
    if (p.status === 'entregue') return { ok: false, erros: ['Esse pedido já foi entregue.'] };
    if (!o.porDono) {
      if (p.status !== 'aguardando') return { ok: false, erros: ['A pizzaria já confirmou o pedido. Para cancelar, fale com a pizzaria.'] };
      if (!(A.normalizarWhats(d.whats) && A.normalizarWhats(d.whats) === A.normalizarWhats(p.cliente && p.cliente.whats) && codigoLimpo(d.codigo) === p.codigo)) return { ok: false, erros: ['Não foi possível cancelar: confira o código e o WhatsApp.'] };
    }
    p.status = 'cancelado';
    p.motivo = limpa(d.motivo, 140);
    (p.historico = lista(p.historico)).push({ em: marca(o), status: 'cancelado', por: o.porDono ? 'pizzaria' : 'cliente', motivo: p.motivo });
    return { ok: true, pedido: p };
  }
  /** O pagamento recebido (ou desfeito) pela pizzaria. Nada é cobrado pelo site. */
  function marcarPagamento(db, d, o) {
    var p = pedido(db, d && d.id);
    if (!p) return { ok: false, erros: ['Pedido não encontrado.'] };
    if (p.status === 'cancelado' && d.pago) return { ok: false, erros: ['Pedido cancelado não recebe pagamento.'] };
    p.pago = Boolean(d.pago);
    (p.historico = lista(p.historico)).push({ em: marca(o), status: p.pago ? 'pago' : 'nao_pago', por: 'pizzaria' });
    return { ok: true, pedido: p };
  }
  /** Acha o pedido pelo código e pelo WhatsApp (os dois precisam bater). */
  function buscarPedido(db, codigo, whats) {
    var c = codigoLimpo(codigo);
    var w = A.normalizarWhats(whats);
    if (c.length !== 6 || !w) return null;
    return lista(db.pedidos).filter(function (p) { return p.codigo === c && A.normalizarWhats(p.cliente && p.cliente.whats) === w; })[0] || null;
  }
  /** O pedido como o cliente vê (sem nada do painel): os itens, as contas, a situação e as etapas. */
  function paraCliente(db, p) {
    if (!p) return null;
    var f = fluxo(p);
    var i = f.indexOf(p.status);
    var quando = {};
    lista(p.historico).forEach(function (h) { if (!quando[h.status]) quando[h.status] = h.em; });
    return {
      id: p.id, numero: p.numero, codigo: p.codigo, criadoEm: p.criadoEm, status: p.status, statusTexto: textoStatus(p), recebimento: p.recebimento,
      itens: p.itens, subtotal: p.subtotal, taxa: p.taxa, desconto: p.desconto, total: p.total, cupom: p.cupom, endereco: p.endereco,
      pagamento: p.pagamento, cliente: { nome: p.cliente.nome }, motivo: p.status === 'cancelado' ? p.motivo || '' : '',
      etapas: f.map(function (s, k) { return { status: s, texto: k === 0 ? 'Pedido recebido' : textoStatus(p, s), feito: p.status !== 'cancelado' && k <= i, atual: k === i, em: k === 0 ? p.criadoEm : quando[s] || '' }; })
    };
  }

  // ─── Painel: números e vendas ──────────────────────────────────────────────
  /** Os números de um dia: pedidos, em aberto, previsto, confirmado, recebido, ticket médio. */
  function numerosDoDia(db, data) {
    var doDia = lista(db.pedidos).filter(function (p) { return p.data === data; });
    var validos = doDia.filter(function (p) { return p.status !== 'cancelado'; });
    var soma = function (l) { return reais(l.reduce(function (s, p) { return s + (centavos(p.total) || 0); }, 0)); };
    var conf = validos.filter(confirmado);
    return {
      data: data, pedidos: validos.length, cancelados: doDia.length - validos.length, abertos: doDia.filter(emAberto).length,
      aguardando: doDia.filter(function (p) { return p.status === 'aguardando'; }).length,
      previsto: soma(validos), confirmado: soma(conf), recebido: soma(validos.filter(function (p) { return p.pago; })),
      ticket: validos.length ? reais(Math.round(validos.reduce(function (s, p) { return s + (centavos(p.total) || 0); }, 0) / validos.length)) : 0
    };
  }
  /** As vendas dos últimos dias (de hoje para trás) e os mais pedidos do período. */
  function vendas(db, o) {
    var dias = Math.max(1, Math.min(60, (o && o.dias) || 7));
    var hoje = o && o.agora ? o.agora.data : A.agoraNoFuso((db.config || {}).fuso).data;
    var linhas = [];
    for (var d = dias - 1; d >= 0; d--) linhas.push(numerosDoDia(db, A.somarDias(hoje, -d)));
    var desde = A.somarDias(hoje, -(dias - 1));
    var contagem = {};
    lista(db.pedidos).filter(function (p) { return p.status !== 'cancelado' && p.data >= desde && p.data <= hoje; }).forEach(function (p) {
      lista(p.itens).forEach(function (l) {
        var nomes = l.tipo === 'outro' ? [(produto(db, l.produto) || {}).nome] : lista(l.sabores).map(function (id) { return (produto(db, id) || {}).nome; });
        if (l.tipo === 'combo') nomes = [(combo(db, l.combo) || {}).nome];
        nomes.filter(Boolean).forEach(function (n) { contagem[n] = (contagem[n] || 0) + (Number(l.qtd) || 1); });
      });
    });
    var mais = Object.keys(contagem).map(function (n) { return { nome: n, qtd: contagem[n] }; }).sort(function (a, b) { return b.qtd - a.qtd || (a.nome < b.nome ? -1 : 1); }).slice(0, 8);
    var tot = function (k) { return reais(linhas.reduce(function (s, l) { return s + (centavos(l[k]) || 0); }, 0)); };
    var n = linhas.reduce(function (s, l) { return s + l.pedidos; }, 0);
    return {
      dias: linhas, maisPedidos: mais,
      total: { pedidos: n, previsto: tot('previsto'), confirmado: tot('confirmado'), recebido: tot('recebido'), ticket: n ? reais(Math.round(centavos(tot('previsto')) / n)) : 0 }
    };
  }

  // ─── Painel: cadastros ──────────────────────────────────────────────────────
  var MAX = { produtos: 200, categorias: 30, tamanhos: 8, massas: 10, bordas: 20, adicionais: 40, combos: 30, cupons: 50, bairros: 120, ingredientes: 20 };
  function novoIdDe(l, prefixo) {
    var n = lista(l).length + 1;
    while (porId(l, prefixo + n)) n++;
    return prefixo + n;
  }
  function textoObrigatorio(v, max, nome) {
    var s = limpa(v, max);
    return (s.match(/[A-Za-zÀ-ÿ0-9]/g) || []).length >= 2 ? s : { erro: 'Informe ' + nome + '.' };
  }
  /** Lista de ingredientes ("mussarela, tomate e manjericão" ou uma lista) → ['mussarela', 'tomate', 'manjericão']. */
  function ingredientesDe(v) {
    var l = Array.isArray(v) ? v : String(v || '').split(/\s*,\s*|\s+e\s+|;|\n/);
    var vistos = [];
    l.map(function (x) { return limpa(x, 40).replace(/\.$/, ''); }).filter(Boolean).forEach(function (x) { if (vistos.indexOf(x) < 0) vistos.push(x); });
    return vistos.slice(0, MAX.ingredientes);
  }
  function salvarProduto(db, d) {
    d = d || {};
    var p = d.id ? produto(db, d.id) : null;
    if (d.id && !p) return { ok: false, erros: ['Produto não encontrado.'] };
    var nome = textoObrigatorio(d.nome, 60, 'o nome');
    if (nome.erro) return { ok: false, erros: [nome.erro], campos: { nome: nome.erro } };
    var cat = categoria(db, d.categoria);
    if (!cat) return { ok: false, erros: ['Escolha a categoria.'], campos: { categoria: 'Escolha a categoria.' } };
    var tipo = cat.tipo === 'pizza' ? 'pizza' : 'outro';
    var novo = {
      id: p ? p.id : novoIdDe(db.produtos, 'p'), categoria: cat.id, tipo: tipo, nome: nome, descricao: limpa(d.descricao, 160),
      disponivel: d.disponivel !== false, exemplo: false, origem: p ? p.origem : 'pizzaria', destaque: Boolean(d.destaque), icone: (p && p.icone) || (tipo === 'pizza' ? 'pizza' : 'bebida')
    };
    if (tipo === 'pizza') {
      var precos = {};
      lista(db.tamanhos).forEach(function (t) { var v = lerValor(d.precos && d.precos[t.id]); if (v !== null) precos[t.id] = v; });
      if (!Object.keys(precos).length) return { ok: false, erros: ['Informe o preço em pelo menos um tamanho.'], campos: { precos: 'Informe o preço em pelo menos um tamanho.' } };
      novo.precos = precos;
      novo.ingredientes = ingredientesDe(d.ingredientes);
      novo.removiveis = ingredientesDe(d.removiveis).filter(function (x) { return novo.ingredientes.indexOf(x) >= 0; });
    } else {
      var ops = lista(d.opcoes).map(function (o, i) { return { id: limpa(o.id, 12) || 'o' + (i + 1), nome: limpa(o.nome, 40), preco: lerValor(o.preco) }; }).filter(function (o) { return o.preco !== null; }).slice(0, 8);
      if (!ops.length) return { ok: false, erros: ['Informe o preço.'], campos: { opcoes: 'Informe o preço.' } };
      ops.forEach(function (o, i) { if (ops.slice(0, i).some(function (x) { return x.id === o.id; })) o.id = 'o' + (i + 1) + 'x'; });
      novo.opcoes = ops;
    }
    if (!p && lista(db.produtos).length >= MAX.produtos) return { ok: false, erros: ['O cardápio chegou ao limite de produtos.'] };
    if (p) Object.keys(novo).forEach(function (k) { p[k] = novo[k]; });
    else (db.produtos = lista(db.produtos)).push(novo);
    return { ok: true, produto: p || novo };
  }
  function removerProduto(db, d) {
    var p = produto(db, d && d.id);
    if (!p) return { ok: false, erros: ['Produto não encontrado.'] };
    if (lista(db.combos).some(function (c) { return lista(c.inclui).some(function (x) { return x.produto === p.id; }); })) return { ok: false, erros: ['Esse produto faz parte de um combo. Tire do combo antes.'] };
    db.produtos = lista(db.produtos).filter(function (x) { return x !== p; });
    return { ok: true };
  }
  function disponibilidade(db, d) {
    var tipo = d && d.tipo;
    var x = tipo === 'combo' ? combo(db, d.id) : produto(db, d && d.id);
    if (!x) return { ok: false, erros: ['Item não encontrado.'] };
    x.disponivel = Boolean(d.disponivel);
    return { ok: true };
  }
  function salvarCategoria(db, d) {
    d = d || {};
    var c = d.id ? categoria(db, d.id) : null;
    var nome = textoObrigatorio(d.nome, 40, 'o nome da categoria');
    if (nome.erro) return { ok: false, erros: [nome.erro] };
    if (c) { c.nome = nome; return { ok: true, categoria: c }; }
    if (lista(db.categorias).length >= MAX.categorias) return { ok: false, erros: ['Limite de categorias.'] };
    var nova = { id: novoIdDe(db.categorias, 'c'), nome: nome, tipo: d.tipo === 'pizza' ? 'pizza' : 'outro' };
    (db.categorias = lista(db.categorias)).push(nova);
    return { ok: true, categoria: nova };
  }
  function removerCategoria(db, d) {
    var c = categoria(db, d && d.id);
    if (!c) return { ok: false, erros: ['Categoria não encontrada.'] };
    if (lista(db.produtos).some(function (p) { return p.categoria === c.id; })) return { ok: false, erros: ['A categoria tem produtos. Mova ou remova os produtos antes.'] };
    db.categorias = lista(db.categorias).filter(function (x) { return x !== c; });
    return { ok: true };
  }
  /** Tamanhos, massas, bordas e adicionais: a lista inteira de uma vez (a tela do painel edita e salva tudo). */
  /** Um id novo e único na lista (os que vieram da tela ficam, se não repetem). */
  function idsUnicos(itens, prefixo) {
    var usados = {};
    return itens.map(function (x, i) {
      var id = x.id && !usados[x.id] ? x.id : '';
      for (var n = i + 1; !id || usados[id]; n++) id = prefixo + n;
      usados[id] = true;
      return mais(x, { id: id });
    });
  }
  /** Tamanhos, massas, bordas, adicionais e a cobrança: tudo conferido antes; com um erro, nada muda. */
  function salvarOpcoes(db, d) {
    d = d || {};
    var erros = [];
    var tams = null;
    if (d.tamanhos) {
      tams = idsUnicos(lista(d.tamanhos).slice(0, MAX.tamanhos).map(function (t) {
        var nome = limpa(t.nome, 24);
        if (!nome) erros.push('Informe o nome de cada tamanho.');
        return { id: limpa(t.id, 12), nome: nome, fatias: Math.max(1, Math.min(24, inteiro(t.fatias, 8))), sabores: Math.max(1, Math.min(4, inteiro(t.sabores, 1))), ativo: t.ativo !== false };
      }), 't');
      if (!tams.some(ativo)) erros.push('Deixe pelo menos um tamanho ativo.');
    }
    if (erros.length) return { ok: false, erros: erros.filter(function (e, i) { return erros.indexOf(e) === i; }) };
    var tamanhos = tams || lista(db.tamanhos);
    if (tams) db.tamanhos = tams;
    if (d.massas) db.massas = idsUnicos(lista(d.massas).slice(0, MAX.massas).map(function (m) { return { id: limpa(m.id, 12), nome: limpa(m.nome, 30), preco: lerValor(m.preco) || 0, ativo: m.ativo !== false }; }).filter(function (m) { return m.nome; }), 'm');
    if (d.bordas) {
      db.bordas = idsUnicos(lista(d.bordas).slice(0, MAX.bordas).map(function (b) {
        var precos = {};
        tamanhos.forEach(function (t) { var v = lerValor(b.precos && b.precos[t.id]); if (v !== null) precos[t.id] = v; });
        return { id: limpa(b.id, 12), nome: limpa(b.nome, 30), precos: precos, ativo: b.ativo !== false };
      }).filter(function (b) { return b.nome; }), 'b');
    }
    if (d.adicionais) db.adicionais = idsUnicos(lista(d.adicionais).slice(0, MAX.adicionais).map(function (a) { return { id: limpa(a.id, 12), nome: limpa(a.nome, 30), preco: lerValor(a.preco) || 0, ativo: a.ativo !== false }; }).filter(function (a) { return a.nome; }), 'a');
    if (d.cobranca) db.config.cobranca = d.cobranca === 'media' ? 'media' : 'maior';
    return { ok: true };
  }
  function salvarCombo(db, d) {
    d = d || {};
    var c = d.id ? combo(db, d.id) : null;
    if (d.id && !c) return { ok: false, erros: ['Combo não encontrado.'] };
    var nome = textoObrigatorio(d.nome, 60, 'o nome do combo');
    if (nome.erro) return { ok: false, erros: [nome.erro] };
    var preco = lerValor(d.preco);
    if (preco === null) return { ok: false, erros: ['Informe o preço do combo.'] };
    var t = tamanho(db, d.tamanho || (c && c.tamanho));
    if (!t) return { ok: false, erros: ['Escolha o tamanho da pizza do combo.'] };
    var novo = {
      id: c ? c.id : novoIdDe(db.combos, 'k'), nome: nome, descricao: limpa(d.descricao, 160), preco: preco, tamanho: t.id,
      sabores: Math.max(1, Math.min(inteiro(t.sabores, 1), inteiro(d.sabores, c ? c.sabores : 1))),
      categorias: lista(d.categorias || (c && c.categorias)).filter(function (id) { return categoria(db, id); }),
      inclui: lista(d.inclui || (c && c.inclui)).filter(function (x) { return produto(db, x.produto); }).slice(0, 4),
      disponivel: d.disponivel !== false, exemplo: false
    };
    if (c) Object.keys(novo).forEach(function (k) { c[k] = novo[k]; });
    else if (lista(db.combos).length >= MAX.combos) return { ok: false, erros: ['Limite de combos.'] };
    else (db.combos = lista(db.combos)).push(novo);
    return { ok: true, combo: c || novo };
  }
  function removerCombo(db, d) {
    var c = combo(db, d && d.id);
    if (!c) return { ok: false, erros: ['Combo não encontrado.'] };
    db.combos = lista(db.combos).filter(function (x) { return x !== c; });
    return { ok: true };
  }
  function salvarCupom(db, d) {
    d = d || {};
    var codigo = String(d.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (codigo.length < 3) return { ok: false, erros: ['O código do cupom precisa ter de 3 a 16 letras ou números.'] };
    var c = d.id ? porId(db.cupons, d.id) : null;
    var outro = cupomPorCodigo(db, codigo);
    if (outro && outro !== c) return { ok: false, erros: ['Já existe um cupom com esse código.'] };
    var tipo = ['percentual', 'valor', 'entrega'].indexOf(d.tipo) >= 0 ? d.tipo : 'percentual';
    var valor = tipo === 'entrega' ? 0 : lerValor(d.valor);
    if (tipo !== 'entrega' && !(valor > 0)) return { ok: false, erros: ['Informe o valor do desconto.'] };
    if (tipo === 'percentual' && valor > 100) return { ok: false, erros: ['O desconto vai até 100%.'] };
    var novo = { id: c ? c.id : novoIdDe(db.cupons, 'u'), codigo: codigo, tipo: tipo, valor: valor, minimo: lerValor(d.minimo), ativo: d.ativo !== false, exemplo: false };
    if (c) Object.keys(novo).forEach(function (k) { c[k] = novo[k]; });
    else if (lista(db.cupons).length >= MAX.cupons) return { ok: false, erros: ['Limite de cupons.'] };
    else (db.cupons = lista(db.cupons)).push(novo);
    return { ok: true, cupom: c || novo };
  }
  function removerCupom(db, d) {
    var c = porId(db.cupons, d && d.id);
    if (!c) return { ok: false, erros: ['Cupom não encontrado.'] };
    db.cupons = lista(db.cupons).filter(function (x) { return x !== c; });
    return { ok: true };
  }
  /** Entrega, retirada, salão, bairros, taxas, pedido mínimo, pagamentos, confirmação e tempos. */
  /** Entrega, retirada, salão, bairros, taxas, pedido mínimo, pagamentos, confirmação e tempos: com um erro, nada muda. */
  function salvarAtendimento(db, d) {
    d = d || {};
    var c = JSON.parse(JSON.stringify(db.config || {}));
    var erros = [];
    ['entrega', 'retirada', 'local'].forEach(function (r) { if (d[r] && typeof d[r].ativa === 'boolean') c[r] = mais(c[r] || {}, { ativa: d[r].ativa }); });
    if (!['entrega', 'retirada', 'local'].some(function (r) { return c[r] && c[r].ativa; })) erros.push('Deixe pelo menos uma forma de receber o pedido.');
    if (d.bairros) {
      var vistos = {};
      var bs = idsUnicos(lista(d.bairros).slice(0, MAX.bairros).map(function (b) {
        var nome = limpa(b.nome, 50);
        var chave = semAcento(nome);
        if (!nome || vistos[chave]) return null;
        vistos[chave] = true;
        return { id: limpa(b.id, 12), nome: nome, taxa: lerValor(b.taxa) || 0, ativo: b.ativo !== false };
      }).filter(Boolean), 'z');
      c.entrega = mais(c.entrega || {}, { bairros: bs });
    }
    if (c.entrega && c.entrega.ativa && !lista(c.entrega.bairros).some(ativo)) erros.push('Cadastre pelo menos um bairro de entrega.');
    if ('minimo' in d) c.entrega = mais(c.entrega || {}, { minimo: lerValor(d.minimo) });
    if ('gratisAcima' in d) c.entrega = mais(c.entrega || {}, { gratisAcima: lerValor(d.gratisAcima) });
    if (d.pagamentos) {
      var pg = {};
      Object.keys(PAGAMENTOS).forEach(function (k) { pg[k] = Boolean(d.pagamentos[k]); });
      if (!Object.keys(pg).some(function (k) { return pg[k]; })) erros.push('Deixe pelo menos uma forma de pagamento.');
      else c.pagamentos = pg;
    }
    if (d.confirmacao) c.confirmacao = d.confirmacao === 'automatica' ? 'automatica' : 'manual';
    if (d.tempos) {
      var tm = function (v) { var n = inteiro(v, NaN); return isFinite(n) && n >= 5 && n <= 240 ? n : null; };
      c.tempos = { entrega: tm(d.tempos.entrega), retirada: tm(d.tempos.retirada) };
    }
    if (erros.length) return { ok: false, erros: erros };
    db.config = c;
    return { ok: true };
  }
  function salvarFuncionamento(db, d) {
    d = d || {};
    var f = {};
    for (var dia = 0; dia < 7; dia++) {
      var faixas = lista(d.funcionamento && d.funcionamento[dia]).map(function (x) { return [A.paraMin(x[0]), A.paraMin(x[1])]; })
        .filter(function (x) { return isFinite(x[0]) && isFinite(x[1]) && x[0] >= 0 && x[1] <= 1440; })
        .map(function (x) { return x[1] <= x[0] ? [x[0], 1440] : x; });
      f[dia] = A.normalizar(faixas);
    }
    db.config.funcionamento = f;
    return { ok: true };
  }
  function pausar(db, d) { db.config.pausado = Boolean(d && d.pausado); return { ok: true }; }

  /**
   * Uma ação sobre os pedidos, a mesma no aparelho (demonstração) e no servidor (versão oficial).
   * o: { agora, porDono, demo, origem, aleatorio, instante }. O cliente só pode pedir e cancelar o próprio pedido
   * enquanto aguarda a confirmação; o resto é da pizzaria.
   */
  var ACOES = {
    pedir: function (db, d, o) { return criarPedido(db, d, o); },
    status: mudarStatus,
    cancelar: cancelarPedido,
    pagamento: marcarPagamento,
    produto: salvarProduto,
    'produto-remover': removerProduto,
    disponivel: disponibilidade,
    categoria: salvarCategoria,
    'categoria-remover': removerCategoria,
    opcoes: salvarOpcoes,
    combo: salvarCombo,
    'combo-remover': removerCombo,
    cupom: salvarCupom,
    'cupom-remover': removerCupom,
    atendimento: salvarAtendimento,
    funcionamento: salvarFuncionamento,
    pausar: pausar
  };
  var DO_CLIENTE = ['pedir', 'cancelar'];
  function executar(db, acao, dados, o) {
    o = o || {};
    if (!Object.prototype.hasOwnProperty.call(ACOES, acao)) return { ok: false, erros: ['Ação desconhecida.'] };
    if (!o.porDono && DO_CLIENTE.indexOf(acao) < 0) return { ok: false, erros: ['Só a pizzaria pode fazer isso.'] };
    if (!o.agora) o = mais(o, { agora: A.agoraNoFuso((db.config || {}).fuso) });
    var r = ACOES[acao](db, dados && typeof dados === 'object' ? dados : {}, o);
    return r || { ok: false, erros: ['Não foi possível salvar.'] };
  }

  return {
    VERSAO: VERSAO, RECEBIMENTOS: RECEBIMENTOS, PAGAMENTOS: PAGAMENTOS, ONDE_PAGA: ONDE_PAGA, STATUS: STATUS, STATUS_TXT: STATUS_TXT, MAX_QTD: MAX_QTD, MAX_OBS: MAX_OBS, MAX_ADICIONAIS: MAX_ADICIONAIS,
    centavos: centavos, reais: reais, moeda: moeda, lerValor: lerValor, temValor: temValor, semAcento: semAcento,
    fluxo: fluxo, textoStatus: textoStatus, proximoStatus: proximoStatus, emAberto: emAberto, confirmado: confirmado,
    produto: produto, tamanho: tamanho, massa: massa, borda: borda, adicional: adicional, combo: combo, categoria: categoria, bairro: bairro, pedido: pedido,
    cupomPorCodigo: cupomPorCodigo, precoDoSabor: precoDoSabor, precoDaBorda: precoDaBorda, aPartirDe: aPartirDe, tamanhosDoSabor: tamanhosDoSabor, saboresPara: saboresPara,
    precoDaLinha: precoDaLinha, cobrarSabores: cobrarSabores, recebimentos: recebimentos, formasDePagamento: formasDePagamento, taxaDeEntrega: taxaDeEntrega,
    conferirCupom: conferirCupom, descreverCupom: descreverCupom, totais: totais,
    situacaoDaLoja: situacaoDaLoja, textoDaLoja: textoDaLoja, faixasDoDia: faixasDoDia,
    validarEndereco: validarEndereco, validarPedido: validarPedido, criarPedido: criarPedido, mudarStatus: mudarStatus, cancelarPedido: cancelarPedido,
    marcarPagamento: marcarPagamento, buscarPedido: buscarPedido, paraCliente: paraCliente, codigoTexto: codigoTexto, novoCodigo: novoCodigo, proximoNumero: proximoNumero,
    numerosDoDia: numerosDoDia, vendas: vendas, ingredientesDe: ingredientesDe,
    salvarProduto: salvarProduto, removerProduto: removerProduto, disponibilidade: disponibilidade, salvarCategoria: salvarCategoria, removerCategoria: removerCategoria,
    salvarOpcoes: salvarOpcoes, salvarCombo: salvarCombo, removerCombo: removerCombo, salvarCupom: salvarCupom, removerCupom: removerCupom,
    salvarAtendimento: salvarAtendimento, salvarFuncionamento: salvarFuncionamento, pausar: pausar,
    ACOES: Object.keys(ACOES), executar: executar
  };
});
