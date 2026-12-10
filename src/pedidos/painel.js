/* Painel da pizzaria (pedidos online): o início com os números do dia, os pedidos (novos, em preparação, a caminho
   ou prontos, concluídos e cancelados, com a próxima etapa, o pagamento recebido e o cancelamento), o cardápio
   (produtos, preços por tamanho, disponibilidade e categorias), os tamanhos e as opções (massas, bordas, adicionais e
   a cobrança das pizzas de mais de um sabor), os combos e os cupons, a entrega e o pagamento (bairros e taxas, pedido
   mínimo, formas de pagamento e confirmação), os horários (e a pausa dos pedidos) e as vendas (previsto, confirmado e
   recebido, separados).
   Tudo passa pelo motor dos pedidos (PedidosMotor) e pela loja (PedidosLoja): na demonstração, dados fictícios só
   neste aparelho; nada é enviado para a pizzaria, para os clientes nem para a GBL. */
(function () {
  'use strict';
  var A = window.AgendaMotor;
  var P = window.PedidosMotor;
  var UI = window.AgendaUI;
  var Loja = window.PedidosLoja;
  var raiz = document.getElementById('pn-conteudo');
  if (!A || !P || !UI || !Loja || !raiz) return;
  var dados = UI.dados;
  if (!dados.base) { raiz.innerHTML = '<p class="ag-erro-geral">Não foi possível carregar os pedidos. Recarregue a página.</p>'; return; }
  var esc = UI.esc;
  var ico = UI.ico;
  var loja = Loja.criar(dados.base, { dono: true });
  var db = loja.carregar();
  var DEMO = !loja.oficial;
  var rotas = dados.rotas || {};
  var anuncio = UI.$('pn-anuncio');
  var toast = UI.$('pn-toast');
  var dlg = UI.janela(UI.$('pn-dialogo'));
  var prefs = UI.guardado('gbl-pedidos-painel:' + db.slug);
  var ABAS = ['inicio', 'pedidos', 'cardapio', 'opcoes', 'promocoes', 'atendimento', 'horarios', 'vendas'];
  var aba = '';
  var p0 = prefs.ler({}) || {};
  var filtro = { lista: ['abertos', 'concluidos', 'cancelados', 'todos'].indexOf(p0.lista) >= 0 ? p0.lista : 'abertos', periodo: p0.periodo === '7' ? '7' : 'hoje' };
  var periodoVendas = p0.vendas === '30' ? 30 : 7;
  var moeda = P.moeda;
  var esc2 = function (s) { return esc(s).replace(/"/g, '&quot;'); };
  function guardarPrefs() { prefs.gravar({ lista: filtro.lista, periodo: filtro.periodo, vendas: String(periodoVendas) }); }
  function agora() { return A.agoraNoFuso(db.config.fuso); }
  function hoje() { return agora().data; }
  function etqEx(sim, txt) { return sim ? ' <span class="etq etq-ex">' + esc(txt || 'exemplo') + '</span>' : ''; }
  function avisar(t) { UI.aviso(toast, t); UI.anunciar(anuncio, t); }
  function erro(t) { UI.aviso(toast, t, 'erro'); UI.anunciar(anuncio, t); }
  function plural(n, um, v) { return n + ' ' + (n === 1 ? um : v); }
  var trabalhando = false;
  function executar(acao, d) {
    if (trabalhando) return new Promise(function () {});
    trabalhando = true;
    return loja.executar(acao, d).then(function (r) {
      trabalhando = false;
      r = r || { ok: false, erros: ['Não foi possível salvar.'] };
      if (r.db) db = r.db;
      if (!r.erros) r.erros = [];
      return r;
    }, function () { trabalhando = false; return { ok: false, erros: ['Não foi possível salvar. Confira a internet e tente de novo.'] }; });
  }

  // ─── Peças ────────────────────────────────────────────────────────────────
  function cab(rotulo, titulo, sub, acoes) {
    return '<header class="pn-cab"><div class="pn-cab-txt"><p class="rotulo">' + esc(rotulo) + '</p><h1 class="pn-h1" tabindex="-1">' + esc(titulo) + '</h1>' + (sub ? '<p class="pn-sub">' + sub + '</p>' : '') + '</div>' + (acoes ? '<div class="pn-cab-acoes">' + acoes + '</div>' : '') + '</header>';
  }
  function kpi(rot, v, sub, extra) {
    return '<div class="pn-kpi' + (extra || '') + '"><p class="pn-kpi-rot">' + esc(rot) + '</p><p class="pn-kpi-v">' + esc(v) + '</p>' + (sub ? '<p class="pn-kpi-sub">' + sub + '</p>' : '') + '</div>';
  }
  /** A pílula da situação (as cores das do agendamento). */
  var COR = { aguardando: 'faltou', confirmado: 'confirmado', preparo: 'andamento', pronto: 'concluido', saiu: 'concluido', entregue: 'passado', cancelado: 'cancelado' };
  function pilula(p) { return UI.pill(COR[p.status] || 'passado', P.textoStatus(p)); }
  var ACAO_TXT = { confirmado: 'Confirmar pedido', preparo: 'Iniciar preparo', pronto: 'Pronto', saiu: 'Saiu para entrega', entregue: 'Marcar como entregue' };
  function textoAcao(p, s) {
    if (s === 'pronto') return p.recebimento === 'local' ? 'Pronto para servir' : 'Pronto para retirada';
    if (s === 'entregue') return p.recebimento === 'retirada' ? 'Marcar como retirado' : p.recebimento === 'local' ? 'Marcar como servido' : 'Marcar como entregue';
    return ACAO_TXT[s] || P.STATUS_TXT[s];
  }
  function quando(p) {
    var a = agora();
    if (p.data === a.data) {
      var m = a.min - p.min;
      return A.hhmm(p.min) + (m >= 0 && m < 90 ? ' · há ' + (m < 1 ? 'menos de 1 min' : m + ' min') : '');
    }
    return UI.dataMini(p.data) + ' · ' + A.hhmm(p.min);
  }
  function resumoItens(p) {
    return p.itens.map(function (i) { return (i.qtd > 1 ? i.qtd + '× ' : '') + i.titulo + (i.tipo !== 'outro' && i.detalhes && i.detalhes[0] ? ' (' + i.detalhes[0] + ')' : ''); }).join(' + ');
  }
  function linhaRec(p) {
    var R = P.RECEBIMENTOS[p.recebimento] || { nome: '', icone: 'sacola' };
    var end = p.recebimento === 'entrega' && p.endereco ? ' · ' + (p.endereco.bairroNome || '') : '';
    return '<span class="pd-p-rec">' + ico(R.icone) + '<span>' + esc(R.nome + end) + '</span></span>';
  }
  function linhaPag(p) {
    var pg = P.PAGAMENTOS[p.pagamento.forma] || { nome: '', icone: 'cartao' };
    return '<span class="pd-p-pag' + (p.pago ? ' is-pago' : '') + '">' + ico(p.pago ? 'check' : pg.icone) + '<span>' + esc(pg.nome) + ' · ' + (p.pago ? 'pago' : p.status === 'cancelado' ? 'sem cobrança' : 'a receber') + '</span></span>';
  }
  /** O cartão de um pedido (com a próxima etapa, o pagamento e os detalhes). */
  function cartaoPedido(p) {
    var prox = P.proximoStatus(p);
    var aberto = P.emAberto(p);
    var novo = p.status === 'aguardando';
    return '<li class="pd-pedido pd-st-' + esc(p.status) + (novo ? ' is-novo' : '') + '" data-id="' + esc2(p.id) + '">' +
      '<div class="pd-p-cab"><button type="button" class="pd-p-num" data-acao="detalhes" data-id="' + esc2(p.id) + '" aria-label="' + esc2('Ver os detalhes do pedido nº ' + p.numero) + '"><strong>nº ' + esc(String(p.numero)) + '</strong><span>' + esc(quando(p)) + '</span></button>' + pilula(p) + '</div>' +
      '<p class="pd-p-cli"><strong>' + esc(p.cliente.nome) + '</strong>' + (p.origem === 'exemplo' ? etqEx(true) : p.origem === 'site' ? ' <span class="etq pd-etq-site">pelo site</span>' : '') + '</p>' +
      '<p class="pd-p-itens">' + esc(resumoItens(p)) + '</p>' +
      '<div class="pd-p-meta">' + linhaRec(p) + linhaPag(p) + '</div>' +
      '<div class="pd-p-pe"><span class="pd-p-total">' + esc(moeda(p.total)) + '</span><div class="pd-p-acoes">' +
      (prox ? '<button type="button" class="btn btn-cor btn-sm" data-acao="avancar" data-id="' + esc2(p.id) + '" data-s="' + prox + '">' + ico(prox === 'confirmado' ? 'check' : prox === 'saiu' ? 'moto' : 'seta') + '<span>' + esc(textoAcao(p, prox)) + '</span></button>' : '') +
      (novo ? '<button type="button" class="btn btn-linha btn-sm ag-btn-perigo" data-acao="recusar" data-id="' + esc2(p.id) + '"><span>Recusar</span></button>' : '') +
      (!novo ? '<button type="button" class="btn btn-linha btn-sm" data-acao="detalhes" data-id="' + esc2(p.id) + '"><span>Detalhes</span></button>' : '') +
      (!aberto || novo ? '' : '') + '</div></div></li>';
  }
  function listaPedidos(l, vazio) {
    return l.length ? '<ol class="pd-pedidos">' + l.map(cartaoPedido).join('') + '</ol>' : '<p class="pn-col-vazio pd-vazio-lista">' + esc(vazio) + '</p>';
  }
  var ordemRecentes = function (a, b) { return a.data === b.data ? b.min - a.min || b.numero - a.numero : (a.data < b.data ? 1 : -1); };
  var ordemAntigos = function (a, b) { return a.data === b.data ? a.min - b.min || a.numero - b.numero : (a.data < b.data ? -1 : 1); };

  // ─── Início ───────────────────────────────────────────────────────────────
  function telaInicio() {
    var a = agora();
    var n = P.numerosDoDia(db, a.data);
    var s = P.situacaoDaLoja(db, a);
    var novos = db.pedidos.filter(function (p) { return p.status === 'aguardando'; }).sort(ordemAntigos);
    var andamento = db.pedidos.filter(function (p) { return P.emAberto(p) && p.status !== 'aguardando'; }).sort(ordemAntigos);
    var v = P.vendas(db, { agora: a, dias: 7 });
    var ex = DEMO && db.pedidos.some(function (p) { return p.origem === 'exemplo'; });
    return cab('Painel de pedidos', 'Hoje, ' + A.textoData(a.data), '<span class="pd-loja ' + (s.aberta ? 'is-aberta' : 'is-fechada') + '">' + ico('relogio') + '<span>' + esc(P.textoDaLoja(s)) + '</span></span>',
      '<button type="button" class="btn btn-linha" data-acao="pausar">' + ico(db.config.pausado ? 'check' : 'bloqueio') + '<span>' + (db.config.pausado ? 'Retomar pedidos pelo site' : 'Pausar pedidos pelo site') + '</span></button>') +
      '<div class="pn-kpis pd-kpis">' +
      kpi('Pedidos hoje', String(n.pedidos), n.cancelados ? plural(n.cancelados, 'cancelado', 'cancelados') : 'nenhum cancelado') +
      kpi('Em andamento', String(n.abertos), n.aguardando ? '<b class="pd-kpi-alerta">' + plural(n.aguardando, 'aguardando confirmação', 'aguardando confirmação') + '</b>' : 'nenhum esperando') +
      kpi('Faturamento previsto', moeda(n.previsto), 'confirmado: ' + esc(moeda(n.confirmado)) + (ex ? etqEx(true, 'fictício') : '')) +
      kpi('Pagamentos recebidos', moeda(n.recebido), 'ticket médio: ' + esc(moeda(n.ticket))) +
      '</div>' +
      '<div class="pd-inicio">' +
      '<section class="pn-card pd-card-novos" aria-labelledby="pd-novos-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-novos-tit">Novos pedidos ' + (novos.length ? '<span class="pd-n">' + novos.length + '</span>' : '') + '</h2><p class="pn-card-sub">' + (db.config.confirmacao === 'automatica' ? 'A confirmação está automática: os pedidos do site já chegam confirmados.' : 'Confirme para o cliente ver que a pizzaria aceitou o pedido.') + '</p></div></div>' + listaPedidos(novos, 'Nenhum pedido esperando confirmação.') + '</section>' +
      '<section class="pn-card" aria-labelledby="pd-and-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-and-tit">Em andamento</h2><p class="pn-card-sub">Avance cada pedido: o cliente acompanha as etapas pelo código.</p></div><a class="ag-link" href="#pedidos">Ver todos</a></div>' + listaPedidos(andamento, 'Nenhum pedido em andamento agora.') + '</section>' +
      '<section class="pn-card" aria-labelledby="pd-mais-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-mais-tit">Mais pedidos nos últimos 7 dias</h2><p class="pn-card-sub">Por quantidade (cada sabor de uma pizza meio a meio conta uma vez)</p></div><a class="ag-link" href="#vendas">Ver vendas</a></div>' + ranking(v.maisPedidos) + '</section>' +
      '</div>';
  }
  function ranking(l) {
    if (!l.length) return '<p class="ag-vazio-txt">Ainda sem pedidos no período.</p>';
    var max = l[0].qtd || 1;
    return '<ol class="pn-rank">' + l.map(function (t) {
      return '<li><span class="pn-rank-nome">' + esc(t.nome) + '</span><span class="pn-rank-v">' + t.qtd + '</span><span class="pn-rank-trilho" aria-hidden="true"><span class="pn-rank-barra" data-v="' + (t.qtd / max).toFixed(3) + '"></span></span></li>';
    }).join('') + '</ol>';
  }

  // ─── Pedidos ──────────────────────────────────────────────────────────────
  function telaPedidos() {
    var a = agora();
    var desde = filtro.periodo === '7' ? A.somarDias(a.data, -6) : a.data;
    var noPeriodo = db.pedidos.filter(function (p) { return p.data >= desde && p.data <= a.data; });
    var abertos = db.pedidos.filter(P.emAberto);
    var contagem = { abertos: abertos.length, concluidos: noPeriodo.filter(function (p) { return p.status === 'entregue'; }).length, cancelados: noPeriodo.filter(function (p) { return p.status === 'cancelado'; }).length, todos: noPeriodo.length };
    var seg = '<div class="pn-seg pd-seg" role="group" aria-label="Quais pedidos">' + [['abertos', 'Em aberto'], ['concluidos', 'Concluídos'], ['cancelados', 'Cancelados'], ['todos', 'Todos']].map(function (o) {
      return '<button type="button" data-acao="lista" data-v="' + o[0] + '" aria-pressed="' + (filtro.lista === o[0]) + '">' + esc(o[1]) + ' <small>' + contagem[o[0]] + '</small></button>';
    }).join('') + '</div>';
    var per = filtro.lista === 'abertos' ? '' : '<div class="pn-seg pd-seg-per" role="group" aria-label="Período">' + [['hoje', 'Hoje'], ['7', '7 dias']].map(function (o) { return '<button type="button" data-acao="periodo" data-v="' + o[0] + '" aria-pressed="' + (filtro.periodo === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    var corpo;
    if (filtro.lista === 'abertos') {
      var col = function (id, titulo, ss, vazio) {
        var l = abertos.filter(function (p) { return ss.indexOf(p.status) >= 0; }).sort(ordemAntigos);
        return '<section class="pd-coluna" aria-labelledby="pd-col-' + id + '"><h2 class="pd-coluna-tit" id="pd-col-' + id + '">' + esc(titulo) + ' <span class="pd-n">' + l.length + '</span></h2>' + listaPedidos(l, vazio) + '</section>';
      };
      corpo = '<div class="pd-quadro">' + col('novos', 'Novos', ['aguardando'], 'Nenhum pedido novo.') + col('preparo', 'Confirmados e em preparação', ['confirmado', 'preparo'], 'Nada em preparação.') + col('prontos', 'Prontos e a caminho', ['pronto', 'saiu'], 'Nenhum pedido pronto ou a caminho.') + '</div>';
    } else {
      var l = noPeriodo.filter(function (p) { return filtro.lista === 'todos' || (filtro.lista === 'concluidos' ? p.status === 'entregue' : p.status === 'cancelado'); }).sort(ordemRecentes);
      corpo = listaPedidos(l, 'Nenhum pedido aqui no período.');
    }
    return cab('Pedidos', 'Pedidos', 'Confirme, avance as etapas e marque o pagamento recebido. ' + (db.config.confirmacao === 'automatica' ? 'Os pedidos do site chegam confirmados.' : 'Os pedidos do site chegam aguardando a sua confirmação.'),
      '<a class="btn btn-linha" href="' + esc(rotas.cardapio) + '" target="_blank" rel="noopener">' + ico('carrinho') + '<span>Fazer um pedido de teste</span></a>') +
      '<div class="pn-ferr pd-ferr">' + seg + per + '</div>' + corpo;
  }
  function detalhes(p) {
    var R = P.RECEBIMENTOS[p.recebimento] || { nome: '' };
    var pg = P.PAGAMENTOS[p.pagamento.forma] || { nome: '' };
    var prox = P.proximoStatus(p);
    var end = p.recebimento === 'entrega' && p.endereco ? [p.endereco.rua + ', ' + p.endereco.numero, p.endereco.complemento, p.endereco.bairroNome, p.endereco.referencia ? 'Ref.: ' + p.endereco.referencia : ''].filter(Boolean).join(' · ') : p.recebimento === 'retirada' ? 'Retira na pizzaria' : 'Come no salão';
    var hist = (p.historico || []).map(function (h) {
      var t = h.status === 'recebido' ? 'Pedido recebido' : h.status === 'pago' ? 'Pagamento recebido' : h.status === 'nao_pago' ? 'Pagamento desmarcado' : P.textoStatus(p, h.status);
      var hora = isFinite(Date.parse(h.em)) ? A.hhmm(A.agoraNoFuso(db.config.fuso, Date.parse(h.em)).min) : '';
      return '<li><span>' + esc(hora) + '</span><strong>' + esc(t) + '</strong>' + (h.motivo ? '<em>' + esc(h.motivo) + '</em>' : '') + '</li>';
    }).join('');
    var whats = p.cliente.whats ? A.formatarWhats(p.cliente.whats) : 'sem telefone (exemplo)';
    return '<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Pedido nº ' + esc(String(p.numero)) + '</h2>' +
      '<p class="pd-dlg-sit">' + pilula(p) + '<span>' + esc(quando(p)) + ' · código ' + esc(P.codigoTexto(p.codigo)) + '</span></p>' +
      '<dl class="pd-info pd-info-dlg"><div><dt>' + ico('usuario') + 'Cliente</dt><dd>' + esc(p.cliente.nome + ' · ' + whats) + '</dd></div>' +
      '<div><dt>' + ico(R.icone || 'sacola') + esc(R.nome) + '</dt><dd>' + esc(end) + '</dd></div>' +
      '<div><dt>' + ico(pg.icone || 'cartao') + 'Pagamento</dt><dd>' + esc(pg.nome + ' ' + (P.ONDE_PAGA[p.recebimento] || '') + (p.pagamento.trocoPara ? ' · levar troco para ' + moeda(p.pagamento.trocoPara) + ' (troco de ' + moeda(Math.round((p.pagamento.trocoPara - p.total) * 100) / 100) + ')' : '')) + ' · <strong>' + (p.pago ? 'pago' : 'a receber') + '</strong></dd></div></dl>' +
      '<ol class="pd-linhas pd-linhas-dlg">' + p.itens.map(function (i) { return '<li class="pd-linha"><div class="pd-linha-topo"><span class="pd-linha-qtd">' + i.qtd + '×</span><div class="pd-linha-txt"><strong>' + esc(i.titulo) + '</strong>' + ((i.detalhes || []).length ? '<span>' + i.detalhes.map(esc).join('<br>') + '</span>' : '') + '</div><span class="pd-linha-v">' + esc(moeda(i.total)) + '</span></div></li>'; }).join('') + '</ol>' +
      '<div class="pd-totais"><div class="pd-tot-l"><span>Subtotal</span><span>' + esc(moeda(p.subtotal)) + '</span></div>' + (p.recebimento === 'entrega' ? '<div class="pd-tot-l"><span>Entrega</span><span>' + (p.taxa > 0 ? esc(moeda(p.taxa)) : 'Grátis') + '</span></div>' : '') +
      (p.desconto > 0 ? '<div class="pd-tot-l pd-tot-desc"><span>Desconto' + (p.cupom ? ' (' + esc(p.cupom.codigo) + ')' : '') + '</span><span>− ' + esc(moeda(p.desconto)) + '</span></div>' : '') + '<div class="pd-tot-l pd-tot-total"><span>Total</span><span>' + esc(moeda(p.total)) + '</span></div></div>' +
      (p.motivo ? '<p class="ag-alerta">' + ico('alerta') + '<span>Cancelado: ' + esc(p.motivo) + '</span></p>' : '') +
      '<details class="pd-hist"><summary>Histórico do pedido</summary><ol>' + hist + '</ol></details>' +
      '<div class="ag-dlg-acoes pd-dlg-acoes">' +
      (P.emAberto(p) ? '<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="' + (p.status === 'aguardando' ? 'recusar' : 'cancelar') + '" data-id="' + esc2(p.id) + '">' + ico('fechar') + '<span>' + (p.status === 'aguardando' ? 'Recusar' : 'Cancelar pedido') + '</span></button>' : '') +
      (p.status !== 'cancelado' ? '<button type="button" class="btn btn-linha" data-acao="pago" data-id="' + esc2(p.id) + '" data-v="' + (p.pago ? '0' : '1') + '">' + ico(p.pago ? 'refazer' : 'dinheiro') + '<span>' + (p.pago ? 'Desmarcar pagamento' : 'Pagamento recebido') + '</span></button>' : '') +
      '<button type="button" class="btn btn-linha" data-acao="avisar-cliente" data-id="' + esc2(p.id) + '">' + ico('whatsapp') + '<span>Avisar o cliente</span></button>' +
      (prox ? '<button type="button" class="btn btn-cor" data-acao="avancar" data-id="' + esc2(p.id) + '" data-s="' + prox + '">' + ico('seta') + '<span>' + esc(textoAcao(p, prox)) + '</span></button>' : '') +
      '</div>';
  }
  function abrirDetalhes(id) {
    var p = P.pedido(db, id);
    if (!p) return;
    dlg.abrir(detalhes(p), { cls: 'pd-dlg-pedido' });
  }
  function perguntarCancelar(id, recusar) {
    var p = P.pedido(db, id);
    if (!p) return;
    dlg.abrir('<form class="pd-form" data-form="cancelar" data-id="' + esc2(id) + '" novalidate><h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (recusar ? 'Recusar' : 'Cancelar') + ' o pedido nº ' + esc(String(p.numero)) + '?</h2>' +
      '<p class="ag-dlg-txt">O cliente vê que o pedido foi cancelado ao acompanhar pelo código. ' + (DEMO ? 'Na demonstração, ninguém é avisado.' : 'Avise o cliente pelo WhatsApp se precisar.') + '</p>' +
      '<div class="campo"><label for="pd-motivo">Motivo <span class="opcional">(opcional, o cliente vê)</span></label><select id="pd-motivo" name="motivo"><option value="">Sem motivo</option><option>Fora da área de entrega</option><option>Um sabor acabou</option><option>A pizzaria vai fechar</option><option>Pedido repetido</option><option>O cliente pediu para cancelar</option></select></div>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn ag-btn-perigo-cheio">' + ico('fechar') + '<span>' + (recusar ? 'Recusar pedido' : 'Cancelar pedido') + '</span></button></div></form>');
  }
  function mensagemCliente(p) {
    var nome = (db.empresa && db.empresa.nome) || 'pizzaria';
    var de = (document.body && document.body.getAttribute('data-de')) || 'da';
    var s = p.status;
    var txt = s === 'aguardando' ? 'recebemos o seu pedido nº ' + p.numero + ' e já vamos confirmar.' : s === 'confirmado' ? 'o seu pedido nº ' + p.numero + ' foi confirmado.' : s === 'preparo' ? 'o seu pedido nº ' + p.numero + ' já está sendo preparado.' :
      s === 'saiu' ? 'o seu pedido nº ' + p.numero + ' saiu para entrega.' : s === 'pronto' ? 'o seu pedido nº ' + p.numero + (p.recebimento === 'local' ? ' está pronto.' : ' está pronto para retirada.') : s === 'cancelado' ? 'infelizmente o pedido nº ' + p.numero + ' foi cancelado' + (p.motivo ? ' (' + p.motivo.toLowerCase() + ')' : '') + '.' : 'obrigado pelo pedido nº ' + p.numero + '!';
    return 'Olá, ' + String(p.cliente.nome).split(' ')[0] + '! Aqui é ' + de + ' ' + nome + ': ' + txt + ' Total: ' + moeda(p.total) + '.';
  }

  // ─── Cardápio ─────────────────────────────────────────────────────────────
  function precosResumo(p) {
    if (p.tipo === 'pizza') return (db.tamanhos || []).filter(function (t) { return t.ativo !== false && P.precoDoSabor(p, t.id) !== null; }).map(function (t) { return t.nome + ' ' + moeda(P.precoDoSabor(p, t.id)); }).join(' · ');
    return (p.opcoes || []).map(function (o) { return (o.nome ? o.nome + ' ' : '') + moeda(Number(o.preco)); }).join(' · ');
  }
  function interruptor(acao, id, ligado, rotulo, extra) {
    return '<label class="pd-switch"><input type="checkbox" data-acao="' + acao + '" data-id="' + esc2(id) + '"' + (extra || '') + (ligado ? ' checked' : '') + '><span class="pd-switch-trilho" aria-hidden="true"></span><span class="pd-switch-txt">' + esc(rotulo) + '</span></label>';
  }
  function telaCardapio() {
    var cats = db.categorias || [];
    var h = cab('Cardápio', 'Cardápio', 'Os preços, os ingredientes e a disponibilidade mudam na hora no site. Item indisponível continua no cardápio, sem o botão de adicionar.',
      '<button type="button" class="btn btn-linha" data-acao="categoria-nova">' + ico('mais') + '<span>Nova categoria</span></button><button type="button" class="btn btn-cor" data-acao="produto-novo">' + ico('mais') + '<span>Novo produto</span></button>');
    if (DEMO && db.exemplo && db.exemplo.precos) h += '<p class="ag-nota ag-nota-demo">' + ico('info') + '<span>Os preços e os itens marcados como <strong>exemplo</strong> são fictícios. Na versão oficial, a pizzaria cadastra o cardápio de verdade aqui, sem mexer no site.</span></p>';
    h += cats.map(function (c) {
      var prods = (db.produtos || []).filter(function (p) { return p.categoria === c.id; });
      return '<section class="pn-card pd-cat-card" aria-labelledby="pd-c-' + esc2(c.id) + '"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-c-' + esc2(c.id) + '">' + esc(c.nome) + '</h2><p class="pn-card-sub">' + (c.tipo === 'pizza' ? 'Pizzas: preço por tamanho, meio a meio e ingredientes' : 'Itens com opções e preço') + ' · ' + plural(prods.length, 'item', 'itens') + '</p></div>' +
        '<div class="pn-card-acoes"><button type="button" class="ag-link" data-acao="categoria-editar" data-id="' + esc2(c.id) + '">Renomear</button>' + (prods.length ? '' : '<button type="button" class="ag-link pd-link-perigo" data-acao="categoria-remover" data-id="' + esc2(c.id) + '">Remover</button>') + '</div></div>' +
        (prods.length ? '<ul class="pd-prods">' + prods.map(function (p) {
          return '<li class="pd-prod' + (p.disponivel === false ? ' is-off' : '') + '"><div class="pd-prod-txt"><strong>' + esc(p.nome) + etqEx(p.exemplo) + (p.destaque ? ' <span class="etq pd-etq-destaque">da casa</span>' : '') + '</strong><span>' + esc(precosResumo(p)) + '</span>' + (p.tipo === 'pizza' && (p.ingredientes || []).length ? '<span class="pd-prod-ing">' + esc(p.ingredientes.join(', ')) + '</span>' : '') + '</div>' +
            '<div class="pd-prod-acoes">' + interruptor('disponivel', p.id, p.disponivel !== false, p.disponivel === false ? 'Indisponível' : 'Disponível') +
            '<button type="button" class="btn btn-linha btn-sm" data-acao="produto-editar" data-id="' + esc2(p.id) + '">' + ico('editar') + '<span>Editar</span></button></div></li>';
        }).join('') + '</ul>' : '<p class="pn-col-vazio">Nenhum produto nesta categoria.</p>') + '</section>';
    }).join('');
    return h;
  }
  /** Os campos de preço do produto: por tamanho (pizza, com os ingredientes) ou por opção (os outros itens). */
  function htmlPrecos(p, pizza) {
    if (pizza) {
      return '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Preço por tamanho <span class="opcional">(vazio = não tem nesse tamanho)</span></legend><div class="pd-precos">' +
        (db.tamanhos || []).map(function (t) { var v = (p.precos || {})[t.id]; return '<div class="campo"><label for="pd-pr-' + esc2(t.id) + '">' + esc(t.nome) + '</label><input id="pd-pr-' + esc2(t.id) + '" name="preco:' + esc2(t.id) + '" inputmode="decimal" value="' + esc2(P.temValor(v) ? dinheiroTxt(v) : '') + '" placeholder="0,00"></div>'; }).join('') + '</div></fieldset>' +
        '<div class="campo"><label for="pd-ing">Ingredientes <span class="opcional">(separados por vírgula)</span></label><input id="pd-ing" name="ingredientes" value="' + esc2((p.ingredientes || []).join(', ')) + '" maxlength="300"></div>' +
        '<div class="campo"><label for="pd-rem">O cliente pode tirar <span class="opcional">(dos ingredientes, separados por vírgula)</span></label><input id="pd-rem" name="removiveis" value="' + esc2((p.removiveis || []).join(', ')) + '" maxlength="300"></div>';
    }
    var ops = (p.opcoes && p.opcoes.length ? p.opcoes : []).concat([{ id: '', nome: '', preco: '' }]).slice(0, 5);
    return '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Opções e preços <span class="opcional">(uma opção sem nome = preço único)</span></legend><div class="pd-opcoes-lista">' + ops.map(function (o, i) {
      return '<div class="pd-opcao-l"><div class="campo"><label for="pd-on-' + i + '">Opção ' + (i + 1) + ' <span class="opcional">(ex.: 2 litros)</span></label><input id="pd-on-' + i + '" name="op-nome:' + i + '" data-oid="' + esc2(o.id || '') + '" value="' + esc2(o.nome || '') + '" maxlength="40"></div><div class="campo"><label for="pd-op-' + i + '">Preço</label><input id="pd-op-' + i + '" name="op-preco:' + i + '" inputmode="decimal" value="' + esc2(P.temValor(o.preco) ? dinheiroTxt(o.preco) : '') + '" placeholder="0,00"></div></div>';
    }).join('') + '</div></fieldset>';
  }
  function formProduto(p) {
    var novo = !p;
    var cats = db.categorias || [];
    p = p || { id: '', nome: '', descricao: '', categoria: (cats[0] || {}).id, precos: {}, opcoes: [], ingredientes: [], removiveis: [], disponivel: true, destaque: false };
    var cat = P.categoria(db, p.categoria) || cats[0] || { tipo: 'outro' };
    return '<form class="pd-form" data-form="produto" data-id="' + esc2(p.id) + '" novalidate><h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (novo ? 'Novo produto' : 'Editar produto') + '</h2>' +
      '<div class="pd-form-grade"><div class="campo"><label for="pd-nome">Nome</label><input id="pd-nome" name="nome" value="' + esc2(p.nome) + '" maxlength="60" required></div>' +
      '<div class="campo"><label for="pd-cat">Categoria</label><select id="pd-cat" name="categoria">' + cats.map(function (c) { return '<option value="' + esc2(c.id) + '"' + (c.id === p.categoria ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="campo"><label for="pd-desc">Descrição <span class="opcional">(opcional)</span></label><textarea id="pd-desc" name="descricao" rows="2" maxlength="160">' + esc(p.descricao || '') + '</textarea></div>' +
      '<div id="pd-form-precos">' + htmlPrecos(p, cat.tipo === 'pizza') + '</div>' +
      '<div class="pd-checks"><label class="pd-chip pd-chip-grande"><input type="checkbox" name="disponivel"' + (p.disponivel !== false ? ' checked' : '') + '><span>Disponível</span></label><label class="pd-chip pd-chip-grande"><input type="checkbox" name="destaque"' + (p.destaque ? ' checked' : '') + '><span>Destaque da casa</span></label></div>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="ag-dlg-acoes">' + (novo ? '' : '<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="produto-remover" data-id="' + esc2(p.id) + '">' + ico('lixo') + '<span>Remover</span></button>') + '<button type="button" class="btn btn-linha" data-fechar>Cancelar</button><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar</span></button></div></form>';
  }
  function lerProduto(f) {
    var d = { id: f.getAttribute('data-id') || '', nome: f.elements.nome.value, categoria: f.elements.categoria.value, descricao: f.elements.descricao.value, disponivel: f.elements.disponivel.checked, destaque: f.elements.destaque.checked, precos: {}, opcoes: [] };
    UI.todos('input', f).forEach(function (el) {
      var n = el.name || '';
      if (n.indexOf('preco:') === 0) d.precos[n.slice(6)] = el.value;
      if (n.indexOf('op-nome:') === 0) {
        var i = n.slice(8);
        var preco = f.elements['op-preco:' + i];
        if (preco && String(preco.value).trim()) d.opcoes.push({ id: el.getAttribute('data-oid') || 'o' + (Number(i) + 1), nome: el.value, preco: preco.value });
      }
    });
    if (f.elements.ingredientes) d.ingredientes = f.elements.ingredientes.value;
    if (f.elements.removiveis) d.removiveis = f.elements.removiveis.value;
    return d;
  }
  function mostrarErroForm(l) {
    var e = UI.$('pn-form-erro');
    if (!e) { erro(l.join(' ')); return; }
    e.innerHTML = ico('alerta') + '<span>' + l.map(esc).join('<br>') + '</span>';
    e.hidden = false;
    UI.anunciar(anuncio, l.join(' '));
  }

  // ─── Tamanhos e opções ───────────────────────────────────────────────────
  function linhaEditavel(prefixo, i, campos, ativo) {
    return '<div class="pd-ed-l" data-i="' + i + '">' + campos.join('') + '<label class="pd-chip"><input type="checkbox" name="' + prefixo + '-ativo:' + i + '"' + (ativo !== false ? ' checked' : '') + '><span>Ativo</span></label></div>';
  }
  function inp(nome, rot, v, o) {
    o = o || {};
    var id = 'pd-' + nome.replace(/[^a-z0-9]/gi, '-');
    return '<div class="campo' + (o.cls ? ' ' + o.cls : '') + '"><label for="' + id + '">' + esc(rot) + '</label><input id="' + id + '" name="' + esc2(nome) + '" value="' + esc2(v === null || v === undefined ? '' : String(v)) + '"' + (o.attrs || '') + '></div>';
  }
  var dinheiroTxt = function (v) { return P.temValor(v) ? String(Number(v).toFixed(2)).replace('.', ',') : ''; };
  function telaOpcoes() {
    var ts = db.tamanhos || [];
    var c = db.config;
    var exemplo = 'Ex.: meio a meio de ' + moeda(54.9) + ' e ' + moeda(61.9) + ' = ' + (c.cobranca === 'media' ? moeda(58.4) : moeda(61.9));
    return cab('Tamanhos e opções', 'Tamanhos e opções', 'O que o cliente escolhe ao montar a pizza. Os preços somam no carrinho na hora.', '') +
      '<form class="pd-form pn-card pd-card-form" data-form="opcoes" novalidate>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Pizza de mais de um sabor</legend><div class="pd-ops pd-ops-2">' +
      '<label class="pd-op"><input type="radio" name="cobranca" value="maior"' + (c.cobranca !== 'media' ? ' checked' : '') + '><span class="pd-op-txt"><span class="pd-op-nome">Cobrar pelo sabor mais caro</span><span class="pd-op-sub">O mais comum nas pizzarias</span></span></label>' +
      '<label class="pd-op"><input type="radio" name="cobranca" value="media"' + (c.cobranca === 'media' ? ' checked' : '') + '><span class="pd-op-txt"><span class="pd-op-nome">Cobrar a média dos sabores</span><span class="pd-op-sub">A soma dos preços dividida pelos sabores</span></span></label></div><p class="pd-grupo-dica">' + esc(exemplo) + '</p></fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Tamanhos</legend>' + ts.map(function (t, i) {
        return linhaEditavel('tam', i, [inp('tam-nome:' + i, 'Nome', t.nome, { attrs: ' maxlength="24" data-tid="' + esc2(t.id) + '"' }), inp('tam-fatias:' + i, 'Fatias', t.fatias, { cls: 'pd-c-curto', attrs: ' inputmode="numeric"' }), inp('tam-sabores:' + i, 'Até quantos sabores', t.sabores, { cls: 'pd-c-curto', attrs: ' inputmode="numeric"' })], t.ativo);
      }).join('') + '</fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Massas <span class="opcional">(preço a mais; 0 = sem custo)</span></legend>' + (db.massas || []).concat([{ id: '', nome: '', preco: '' }]).map(function (m, i) {
        return linhaEditavel('mas', i, [inp('mas-nome:' + i, 'Massa', m.nome, { attrs: ' maxlength="30" data-xid="' + esc2(m.id) + '" placeholder="Nova massa"' }), inp('mas-preco:' + i, 'Preço a mais', dinheiroTxt(m.preco), { cls: 'pd-c-curto', attrs: ' inputmode="decimal"' })], m.ativo);
      }).join('') + '</fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Bordas recheadas <span class="opcional">(preço em cada tamanho)</span></legend>' + (db.bordas || []).concat([{ id: '', nome: '', precos: {} }]).map(function (b, i) {
        return linhaEditavel('bor', i, [inp('bor-nome:' + i, 'Borda', b.nome, { attrs: ' maxlength="30" data-xid="' + esc2(b.id) + '" placeholder="Nova borda"' })].concat(ts.map(function (t) { return inp('bor-preco:' + i + ':' + t.id, t.nome, dinheiroTxt((b.precos || {})[t.id]), { cls: 'pd-c-curto', attrs: ' inputmode="decimal"' }); })), b.ativo);
      }).join('') + '</fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Adicionais <span class="opcional">(por pizza)</span></legend>' + (db.adicionais || []).concat([{ id: '', nome: '', preco: '' }]).map(function (a, i) {
        return linhaEditavel('adi', i, [inp('adi-nome:' + i, 'Adicional', a.nome, { attrs: ' maxlength="30" data-xid="' + esc2(a.id) + '" placeholder="Novo adicional"' }), inp('adi-preco:' + i, 'Preço', dinheiroTxt(a.preco), { cls: 'pd-c-curto', attrs: ' inputmode="decimal"' })], a.ativo);
      }).join('') + '</fieldset>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div><div class="pd-form-pe"><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar tamanhos e opções</span></button></div></form>';
  }
  function lerOpcoes(f) {
    var el = f.elements;
    var linhas = function (pref) { return UI.todos('input[name^="' + pref + '-nome:"]', f).map(function (x) { return Number(x.name.split(':')[1]); }); };
    var val = function (n) { return el[n] ? el[n].value : ''; };
    var on = function (n) { return el[n] ? el[n].checked : true; };
    return {
      cobranca: (f.querySelector('input[name="cobranca"]:checked') || {}).value || 'maior',
      tamanhos: linhas('tam').map(function (i) { return { id: el['tam-nome:' + i].getAttribute('data-tid'), nome: val('tam-nome:' + i), fatias: val('tam-fatias:' + i), sabores: val('tam-sabores:' + i), ativo: on('tam-ativo:' + i) }; }),
      massas: linhas('mas').map(function (i) { return { id: el['mas-nome:' + i].getAttribute('data-xid'), nome: val('mas-nome:' + i), preco: val('mas-preco:' + i), ativo: on('mas-ativo:' + i) }; }).filter(function (x) { return String(x.nome).trim(); }),
      bordas: linhas('bor').map(function (i) {
        var precos = {};
        (db.tamanhos || []).forEach(function (t) { precos[t.id] = val('bor-preco:' + i + ':' + t.id); });
        return { id: el['bor-nome:' + i].getAttribute('data-xid'), nome: val('bor-nome:' + i), precos: precos, ativo: on('bor-ativo:' + i) };
      }).filter(function (x) { return String(x.nome).trim(); }),
      adicionais: linhas('adi').map(function (i) { return { id: el['adi-nome:' + i].getAttribute('data-xid'), nome: val('adi-nome:' + i), preco: val('adi-preco:' + i), ativo: on('adi-ativo:' + i) }; }).filter(function (x) { return String(x.nome).trim(); })
    };
  }

  // ─── Combos e cupons ─────────────────────────────────────────────────────
  function telaPromocoes() {
    var combos = db.combos || [];
    var cupons = db.cupons || [];
    return cab('Combos e cupons', 'Combos e cupons', 'O combo aparece no topo do cardápio; o cupom, o cliente digita no carrinho.', '<button type="button" class="btn btn-cor" data-acao="combo-novo">' + ico('mais') + '<span>Novo combo</span></button>') +
      '<section class="pn-card" aria-labelledby="pd-cb-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-cb-tit">Combos</h2><p class="pn-card-sub">Preço fechado: a pizza do tamanho do combo com os sabores permitidos e os itens incluídos. Borda e adicionais somam.</p></div></div>' +
      (combos.length ? '<ul class="pd-prods">' + combos.map(function (k) {
        var t = P.tamanho(db, k.tamanho);
        return '<li class="pd-prod' + (k.disponivel === false ? ' is-off' : '') + '"><div class="pd-prod-txt"><strong>' + esc(k.nome) + etqEx(k.exemplo) + '</strong><span>' + esc(moeda(Number(k.preco)) + ' · pizza ' + (t ? t.nome.toLowerCase() : '') + ' de até ' + plural(k.sabores, 'sabor', 'sabores')) + '</span>' + (k.descricao ? '<span class="pd-prod-ing">' + esc(k.descricao) + '</span>' : '') + '</div>' +
          '<div class="pd-prod-acoes">' + interruptor('disponivel-combo', k.id, k.disponivel !== false, k.disponivel === false ? 'Indisponível' : 'Disponível') + '<button type="button" class="btn btn-linha btn-sm" data-acao="combo-editar" data-id="' + esc2(k.id) + '">' + ico('editar') + '<span>Editar</span></button></div></li>';
      }).join('') + '</ul>' : '<p class="pn-col-vazio">Nenhum combo cadastrado.</p>') + '</section>' +
      '<section class="pn-card" aria-labelledby="pd-cu-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-cu-tit">Cupons</h2><p class="pn-card-sub">O cupom confere o pedido mínimo e, na entrega grátis, só vale na entrega.</p></div></div>' +
      (cupons.length ? '<ul class="pd-prods">' + cupons.map(function (u) {
        return '<li class="pd-prod' + (u.ativo === false ? ' is-off' : '') + '"><div class="pd-prod-txt"><strong class="pd-cupom-cod">' + esc(u.codigo) + etqEx(u.exemplo) + '</strong><span>' + esc(P.descreverCupom(u)) + '</span></div><div class="pd-prod-acoes">' + interruptor('cupom-ativo', u.id, u.ativo !== false, u.ativo === false ? 'Inativo' : 'Ativo') +
          '<button type="button" class="btn btn-linha btn-sm ag-btn-perigo" data-acao="cupom-remover" data-id="' + esc2(u.id) + '">' + ico('lixo') + '<span>Remover</span></button></div></li>';
      }).join('') + '</ul>' : '<p class="pn-col-vazio">Nenhum cupom cadastrado.</p>') +
      '<form class="pd-form pd-cupom-novo" data-form="cupom" novalidate><h3 class="pn-h3">Novo cupom</h3><div class="pd-form-grade pd-form-4">' +
      inp('cupom-codigo', 'Código', '', { attrs: ' maxlength="16" autocapitalize="characters" placeholder="Ex.: SEXTOU"' }) +
      '<div class="campo"><label for="pd-cupom-tipo">Tipo</label><select id="pd-cupom-tipo" name="cupom-tipo"><option value="percentual">% de desconto</option><option value="valor">R$ de desconto</option><option value="entrega">Entrega grátis</option></select></div>' +
      inp('cupom-valor', 'Valor', '', { attrs: ' inputmode="decimal" placeholder="10"' }) + inp('cupom-minimo', 'Pedido mínimo', '', { attrs: ' inputmode="decimal" placeholder="opcional"' }) +
      '</div><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div><div class="pd-form-pe"><button type="submit" class="btn btn-cor">' + ico('mais') + '<span>Criar cupom</span></button></div></form></section>';
  }
  function formCombo(k) {
    var novo = !k;
    var ts = (db.tamanhos || []).filter(function (t) { return t.ativo !== false; });
    k = k || { id: '', nome: '', descricao: '', preco: '', tamanho: (ts.filter(function (t) { return t.sabores > 1; })[0] || ts[0] || {}).id, sabores: 2, categorias: [], inclui: [] };
    var catsPizza = (db.categorias || []).filter(function (c) { return c.tipo === 'pizza'; });
    var outros = (db.produtos || []).filter(function (p) { return p.tipo === 'outro'; });
    var inc = (k.inclui || [])[0] || { produto: '', opcao: '' };
    return '<form class="pd-form" data-form="combo" data-id="' + esc2(k.id) + '" novalidate><h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (novo ? 'Novo combo' : 'Editar combo') + '</h2>' +
      '<div class="pd-form-grade">' + inp('k-nome', 'Nome', k.nome, { attrs: ' maxlength="60"' }) + inp('k-preco', 'Preço', dinheiroTxt(k.preco), { attrs: ' inputmode="decimal" placeholder="0,00"' }) + '</div>' +
      '<div class="campo"><label for="pd-k-desc">Descrição <span class="opcional">(opcional)</span></label><textarea id="pd-k-desc" name="k-desc" rows="2" maxlength="160">' + esc(k.descricao || '') + '</textarea></div>' +
      '<div class="pd-form-grade"><div class="campo"><label for="pd-k-tam">Tamanho da pizza</label><select id="pd-k-tam" name="k-tam">' + ts.map(function (t) { return '<option value="' + esc2(t.id) + '"' + (t.id === k.tamanho ? ' selected' : '') + '>' + esc(t.nome) + '</option>'; }).join('') + '</select></div>' +
      inp('k-sabores', 'Até quantos sabores', k.sabores, { attrs: ' inputmode="numeric"' }) + '</div>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Sabores de quais categorias <span class="opcional">(nenhuma marcada = todas)</span></legend><div class="pd-chips">' + catsPizza.map(function (c) { return '<label class="pd-chip"><input type="checkbox" name="k-cat" value="' + esc2(c.id) + '"' + ((k.categorias || []).indexOf(c.id) >= 0 ? ' checked' : '') + '><span>' + esc(c.nome) + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<div class="campo"><label for="pd-k-inc">Item incluído <span class="opcional">(opcional)</span></label><select id="pd-k-inc" name="k-inc"><option value="">Nenhum</option>' + outros.map(function (p) { return (p.opcoes || []).map(function (o) { var v = p.id + '|' + o.id; return '<option value="' + esc2(v) + '"' + (inc.produto === p.id && inc.opcao === o.id ? ' selected' : '') + '>' + esc(p.nome + (o.nome ? ' · ' + o.nome : '')) + '</option>'; }).join(''); }).join('') + '</select></div>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="ag-dlg-acoes">' + (novo ? '' : '<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="combo-remover" data-id="' + esc2(k.id) + '">' + ico('lixo') + '<span>Remover</span></button>') + '<button type="button" class="btn btn-linha" data-fechar>Cancelar</button><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar</span></button></div></form>';
  }

  // ─── Entrega e pagamento ─────────────────────────────────────────────────
  function telaAtendimento() {
    var c = db.config;
    var bairros = (c.entrega.bairros || []).concat([{ id: '', nome: '', taxa: '' }]);
    var ex = (db.exemplo && db.exemplo.pagamentos) || [];
    return cab('Entrega e pagamento', 'Entrega e pagamento', 'Como o cliente recebe, onde a pizzaria entrega, as taxas e como o cliente paga. O site segue o que está aqui.', '') +
      '<form class="pd-form pn-card pd-card-form" data-form="atendimento" novalidate>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Como o cliente recebe</legend><div class="pd-switches">' +
      ['entrega', 'retirada', 'local'].map(function (r) { return '<label class="pd-switch"><input type="checkbox" name="rec-' + r + '"' + (c[r] && c[r].ativa ? ' checked' : '') + '><span class="pd-switch-trilho" aria-hidden="true"></span><span class="pd-switch-txt">' + ico(P.RECEBIMENTOS[r].icone) + esc(P.RECEBIMENTOS[r].nome) + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Bairros e taxas de entrega' + etqEx(DEMO && db.exemplo && db.exemplo.bairros, 'taxas de exemplo') + '</legend>' + bairros.map(function (b, i) {
        return linhaEditavel('bai', i, [inp('bai-nome:' + i, 'Bairro', b.nome, { attrs: ' maxlength="50" data-xid="' + esc2(b.id) + '" placeholder="Novo bairro"' }), inp('bai-taxa:' + i, 'Taxa', dinheiroTxt(b.taxa), { cls: 'pd-c-curto', attrs: ' inputmode="decimal"' })], b.ativo);
      }).join('') + '<div class="pd-form-grade">' + inp('minimo', 'Pedido mínimo para entrega', dinheiroTxt(c.entrega.minimo), { attrs: ' inputmode="decimal" placeholder="sem mínimo"' }) + inp('gratis', 'Entrega grátis acima de', dinheiroTxt(c.entrega.gratisAcima), { attrs: ' inputmode="decimal" placeholder="não oferece"' }) + '</div></fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Formas de pagamento <span class="opcional">(na entrega, na retirada ou no local)</span></legend><div class="pd-chips">' + Object.keys(P.PAGAMENTOS).map(function (k) {
        return '<label class="pd-chip pd-chip-grande"><input type="checkbox" name="pg-' + k + '"' + (c.pagamentos[k] ? ' checked' : '') + '><span>' + esc(P.PAGAMENTOS[k].nome) + (DEMO && ex.indexOf(k) >= 0 ? ' (exemplo)' : '') + '</span></label>';
      }).join('') + '</div><p class="pd-grupo-dica">Pagamento online não aparece: ele só existe com uma integração de pagamento contratada e configurada.</p></fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Confirmação dos pedidos do site</legend><div class="pd-ops pd-ops-2">' +
      '<label class="pd-op"><input type="radio" name="confirmacao" value="manual"' + (c.confirmacao !== 'automatica' ? ' checked' : '') + '><span class="pd-op-txt"><span class="pd-op-nome">A pizzaria confirma cada pedido</span><span class="pd-op-sub">O cliente vê "Aguardando confirmação" até você confirmar</span></span></label>' +
      '<label class="pd-op"><input type="radio" name="confirmacao" value="automatica"' + (c.confirmacao === 'automatica' ? ' checked' : '') + '><span class="pd-op-txt"><span class="pd-op-nome">Confirmar automaticamente</span><span class="pd-op-sub">O pedido já chega confirmado</span></span></label></div></fieldset>' +
      '<fieldset class="pd-grupo"><legend class="pd-grupo-tit">Tempo médio <span class="opcional">(só aparece para o cliente se você preencher)</span></legend><div class="pd-form-grade">' +
      inp('tempo-entrega', 'Entrega (minutos)', c.tempos && c.tempos.entrega, { attrs: ' inputmode="numeric" placeholder="não mostrar"' }) + inp('tempo-retirada', 'Retirada (minutos)', c.tempos && c.tempos.retirada, { attrs: ' inputmode="numeric" placeholder="não mostrar"' }) + '</div></fieldset>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div><div class="pd-form-pe"><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar entrega e pagamento</span></button></div></form>';
  }
  function lerAtendimento(f) {
    var el = f.elements;
    var linhas = UI.todos('input[name^="bai-nome:"]', f).map(function (x) { return Number(x.name.split(':')[1]); });
    var pg = {};
    Object.keys(P.PAGAMENTOS).forEach(function (k) { pg[k] = el['pg-' + k].checked; });
    return {
      entrega: { ativa: el['rec-entrega'].checked }, retirada: { ativa: el['rec-retirada'].checked }, local: { ativa: el['rec-local'].checked },
      bairros: linhas.map(function (i) { return { id: el['bai-nome:' + i].getAttribute('data-xid'), nome: el['bai-nome:' + i].value, taxa: el['bai-taxa:' + i].value, ativo: el['bai-ativo:' + i].checked }; }).filter(function (b) { return String(b.nome).trim(); }),
      minimo: el.minimo.value, gratisAcima: el.gratis.value, pagamentos: pg,
      confirmacao: (f.querySelector('input[name="confirmacao"]:checked') || {}).value, tempos: { entrega: el['tempo-entrega'].value, retirada: el['tempo-retirada'].value }
    };
  }

  // ─── Horários ─────────────────────────────────────────────────────────────
  function telaHorarios() {
    var f = db.config.funcionamento || {};
    var ordemDias = [1, 2, 3, 4, 5, 6, 0];
    return cab('Horários', 'Horários', 'O site mostra "Aberto agora" ou quando abre. Na versão oficial, fora do horário o site não recebe pedidos.', '<button type="button" class="btn btn-linha" data-acao="pausar">' + ico(db.config.pausado ? 'check' : 'bloqueio') + '<span>' + (db.config.pausado ? 'Retomar pedidos pelo site' : 'Pausar pedidos agora') + '</span></button>') +
      (DEMO && db.exemplo && db.exemplo.horario ? '<p class="ag-nota ag-nota-demo">' + ico('info') + '<span>Horário de exemplo: o Google não informa o horário desta pizzaria.</span></p>' : '') +
      '<form class="pd-form pn-card pd-card-form" data-form="horarios" novalidate><div class="pd-horas">' + ordemDias.map(function (d) {
        var faixas = f[d] || [];
        var aberto = faixas.length > 0;
        var fx = faixas.concat([[null, null]]).slice(0, 2);
        return '<div class="pd-hora-dia' + (aberto ? '' : ' is-fechado') + '"><label class="pd-switch"><input type="checkbox" name="aberto:' + d + '"' + (aberto ? ' checked' : '') + '><span class="pd-switch-trilho" aria-hidden="true"></span><span class="pd-switch-txt">' + esc(A.DIAS_TXT[d]) + '</span></label><div class="pd-hora-faixas">' +
          fx.map(function (x, i) {
            return '<div class="pd-faixa"><label class="sr" for="pd-h-' + d + '-' + i + '-a">' + esc(A.DIAS_TXT[d]) + ': abre</label><input type="time" id="pd-h-' + d + '-' + i + '-a" name="abre:' + d + ':' + i + '" value="' + (x[0] !== null ? A.hhmm(x[0]) : '') + '" step="900"><span aria-hidden="true">às</span><label class="sr" for="pd-h-' + d + '-' + i + '-f">' + esc(A.DIAS_TXT[d]) + ': fecha</label><input type="time" id="pd-h-' + d + '-' + i + '-f" name="fecha:' + d + ':' + i + '" value="' + (x[1] !== null ? (x[1] >= 1440 ? '23:59' : A.hhmm(x[1])) : '') + '" step="900"></div>';
          }).join('') + '</div></div>';
      }).join('') + '</div><p class="pd-grupo-dica">Para um segundo turno no mesmo dia, preencha a segunda linha. Fechando depois da meia-noite, use 23:59.</p>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div><div class="pd-form-pe"><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar horários</span></button></div></form>';
  }
  function lerHorarios(f) {
    var el = f.elements;
    var func = {};
    for (var d = 0; d < 7; d++) {
      func[d] = [];
      if (!el['aberto:' + d].checked) continue;
      for (var i = 0; i < 2; i++) {
        var a = el['abre:' + d + ':' + i].value;
        var b = el['fecha:' + d + ':' + i].value;
        if (a && b) func[d].push([a, b === '23:59' ? '24:00' : b]);
      }
    }
    return { funcionamento: func };
  }

  // ─── Vendas ───────────────────────────────────────────────────────────────
  function telaVendas() {
    var a = agora();
    var v = P.vendas(db, { agora: a, dias: periodoVendas });
    var ex = DEMO && db.pedidos.some(function (p) { return p.origem === 'exemplo'; });
    var max = Math.max.apply(null, [1].concat(v.dias.map(function (x) { return x.previsto; })));
    var cols = v.dias.map(function (x) {
      var nome = UI.maiuscula(A.textoData(x.data));
      return '<li><button type="button" class="pn-col' + (x.data === a.data ? ' is-hoje' : '') + (x.pedidos ? '' : ' is-fechado') + '" data-dica="' + esc2(moeda(x.previsto) + '|' + nome + '|' + plural(x.pedidos, 'pedido', 'pedidos') + ' · ' + plural(x.cancelados, 'cancelado', 'cancelados') + '|Confirmado: ' + moeda(x.confirmado) + ' · recebido: ' + moeda(x.recebido)) + '" aria-label="' + esc2(nome + ': ' + moeda(x.previsto) + ' previstos, ' + plural(x.pedidos, 'pedido', 'pedidos')) + '">' +
        '<span class="pn-col-trilho" aria-hidden="true"><span class="pn-col-v">' + (x.pedidos ? esc(String(Math.round(x.previsto))) : '–') + '</span><span class="pn-col-barra" data-v="' + (x.previsto / max).toFixed(3) + '"></span></span>' +
        '<span class="pn-col-dia" aria-hidden="true">' + esc(A.DIAS_CURTOS[A.diaDaSemana(x.data)]) + '<b>' + Number(x.data.slice(8)) + '</b></span></button></li>';
    }).join('');
    var seg = '<div class="pn-seg" role="group" aria-label="Período">' + [[7, '7 dias'], [30, '30 dias']].map(function (o) { return '<button type="button" data-acao="vendas" data-v="' + o[0] + '" aria-pressed="' + (periodoVendas === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    var grafico = periodoVendas === 7 ? '<div class="pn-colunas-caixa"><ol class="pn-colunas">' + cols + '</ol><div class="pn-dica" role="presentation" hidden></div></div>' : '';
    var tabela = '<details class="pn-tabela"' + (periodoVendas === 30 ? ' open' : '') + '><summary>Ver os números em tabela</summary><div class="pn-tabela-rolar"><table><thead><tr><th scope="col">Dia</th><th scope="col">Pedidos</th><th scope="col">Previsto</th><th scope="col">Confirmado</th><th scope="col">Recebido</th><th scope="col">Cancelados</th></tr></thead><tbody>' +
      v.dias.slice().reverse().map(function (x) { return '<tr><th scope="row">' + esc(UI.dataMini(x.data)) + '</th><td>' + x.pedidos + '</td><td>' + esc(moeda(x.previsto)) + '</td><td>' + esc(moeda(x.confirmado)) + '</td><td>' + esc(moeda(x.recebido)) + '</td><td>' + x.cancelados + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
    return cab('Vendas', 'Vendas', 'Previsto, confirmado e recebido ficam separados: só conta como recebido o pagamento que você marcou.', seg) +
      '<div class="pn-kpis pd-kpis pd-kpis-5">' + kpi('Pedidos', String(v.total.pedidos), 'sem os cancelados') + kpi('Faturamento previsto', moeda(v.total.previsto), 'todos os pedidos válidos' + (ex ? etqEx(true, 'fictício') : '')) +
      kpi('Confirmado', moeda(v.total.confirmado), 'aceitos pela pizzaria') + kpi('Recebido', moeda(v.total.recebido), 'pagamentos marcados') + kpi('Ticket médio', moeda(v.total.ticket), 'por pedido') + '</div>' +
      '<section class="pn-card pn-grafico" aria-labelledby="pd-v-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-v-tit">Faturamento previsto por dia</h2><p class="pn-card-sub">' + (periodoVendas === 7 ? 'Em reais, sem os cancelados · passe o mouse ou o foco num dia para ver os detalhes' : 'Os últimos 30 dias, do mais recente para o mais antigo') + '</p></div></div>' + grafico + tabela + '</section>' +
      '<section class="pn-card" aria-labelledby="pd-vr-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pd-vr-tit">Mais pedidos</h2><p class="pn-card-sub">No período, por quantidade</p></div></div>' + ranking(v.maisPedidos) + '</section>';
  }

  // ─── Montagem, abas e eventos ────────────────────────────────────────────
  var TELAS = { inicio: telaInicio, pedidos: telaPedidos, cardapio: telaCardapio, opcoes: telaOpcoes, promocoes: telaPromocoes, atendimento: telaAtendimento, horarios: telaHorarios, vendas: telaVendas };
  function contadores() {
    var n = db.pedidos.filter(function (p) { return p.status === 'aguardando'; }).length;
    UI.todos('[data-n]').forEach(function (b) {
      var v = b.getAttribute('data-n') === 'pedidos' ? n : 0;
      b.hidden = !v;
      b.textContent = String(v);
    });
  }
  function pintar(focar) {
    var id = ABAS.indexOf(String(location.hash || '').slice(1)) >= 0 ? String(location.hash).slice(1) : 'inicio';
    var mudou = id !== aba;
    aba = id;
    document.body.setAttribute('data-aba', id);
    UI.todos('.pn-aba').forEach(function (a) { if (a.getAttribute('data-aba') === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var y = window.pageYOffset;
    raiz.innerHTML = TELAS[id]();
    UI.todos('[data-v]', raiz).forEach(function (el) { if (/^[\d.]+$/.test(el.getAttribute('data-v'))) el.style.setProperty('--v', el.getAttribute('data-v')); });
    ligarDicas();
    contadores();
    if (focar && mudou) { UI.focar(raiz.querySelector('.pn-h1')); window.scrollTo(0, 0); } else if (!mudou) window.scrollTo(0, y);
  }
  function ligarDicas() {
    var caixa = raiz.querySelector('.pn-colunas-caixa');
    var dica = raiz.querySelector('.pn-dica');
    if (!caixa || !dica) return;
    var mostrar = function (b) {
      dica.textContent = '';
      String(b.getAttribute('data-dica') || '').split('|').forEach(function (t, i) { var el = document.createElement(i === 0 ? 'strong' : 'span'); el.textContent = t; dica.appendChild(el); });
      dica.hidden = false;
      var rb = b.getBoundingClientRect(), rc = caixa.getBoundingClientRect();
      var w = dica.offsetWidth;
      var x = Math.max(w / 2, Math.min(rc.width - w / 2, rb.left - rc.left + rb.width / 2));
      dica.style.setProperty('--x', x + 'px');
    };
    var esconder = function () { dica.hidden = true; };
    UI.todos('.pn-col', caixa).forEach(function (b) {
      b.addEventListener('pointerenter', function () { mostrar(b); });
      b.addEventListener('focus', function () { mostrar(b); });
      b.addEventListener('pointerleave', esconder);
      b.addEventListener('blur', esconder);
    });
  }
  function depoisDe(r, ok, manterJanela) {
    if (!r.ok) { if (dlg.aberta() && UI.$('pn-form-erro')) mostrarErroForm(r.erros); else erro(r.erros.join(' ')); return false; }
    if (!manterJanela) dlg.fechar();
    if (ok) avisar(ok);
    pintar(false);
    return true;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-acao]');
    if (!b || b.tagName === 'INPUT') return;
    var a = b.getAttribute('data-acao');
    var id = b.getAttribute('data-id');
    if (a === 'avancar') {
      var s = b.getAttribute('data-s');
      executar('status', { id: id, status: s }).then(function (r) { var p = P.pedido(db, id); depoisDe(r, p ? 'Pedido nº ' + p.numero + ': ' + P.textoStatus(p) + '.' : ''); });
    } else if (a === 'detalhes') abrirDetalhes(id);
    else if (a === 'recusar' || a === 'cancelar') perguntarCancelar(id, a === 'recusar');
    else if (a === 'pago') executar('pagamento', { id: id, pago: b.getAttribute('data-v') === '1' }).then(function (r) { if (depoisDe(r, b.getAttribute('data-v') === '1' ? 'Pagamento marcado como recebido.' : 'Pagamento desmarcado.', true)) abrirDetalhes(id); });
    else if (a === 'avisar-cliente') {
      var p = P.pedido(db, id);
      if (!p) return;
      dlg.abrir('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Avisar o cliente</h2><pre class="pd-whats-msg">' + esc(mensagemCliente(p)) + '</pre><p class="ag-dlg-txt">' + (DEMO ? 'Demonstração: nada é enviado. Na versão oficial, este botão abre o WhatsApp da pizzaria com a mensagem pronta para o cliente; quem envia é a pizzaria.' : '') + '</p><div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-acao="detalhes" data-id="' + esc2(id) + '">Voltar ao pedido</button><button type="button" class="btn btn-cor" data-fechar>Entendi</button></div>');
    } else if (a === 'lista') { filtro.lista = b.getAttribute('data-v'); guardarPrefs(); pintar(false); }
    else if (a === 'periodo') { filtro.periodo = b.getAttribute('data-v'); guardarPrefs(); pintar(false); }
    else if (a === 'vendas') { periodoVendas = Number(b.getAttribute('data-v')) === 30 ? 30 : 7; guardarPrefs(); pintar(false); }
    else if (a === 'pausar') executar('pausar', { pausado: !db.config.pausado }).then(function (r) { depoisDe(r, db.config.pausado ? 'Pedidos pelo site pausados: o cardápio avisa que a pizzaria não está recebendo pedidos agora.' : 'Pedidos pelo site retomados.'); });
    else if (a === 'produto-novo') dlg.abrir(formProduto(null), { cls: 'pd-dlg-form' });
    else if (a === 'produto-editar') dlg.abrir(formProduto(P.produto(db, id)), { cls: 'pd-dlg-form' });
    else if (a === 'produto-remover') executar('produto-remover', { id: id }).then(function (r) { depoisDe(r, 'Produto removido do cardápio.'); });
    else if (a === 'categoria-nova' || a === 'categoria-editar') {
      var c = a === 'categoria-editar' ? P.categoria(db, id) : null;
      dlg.abrir('<form class="pd-form" data-form="categoria" data-id="' + esc2(c ? c.id : '') + '" novalidate><h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (c ? 'Renomear categoria' : 'Nova categoria') + '</h2>' + inp('cat-nome', 'Nome', c ? c.nome : '', { attrs: ' maxlength="40"' }) +
        (c ? '' : '<div class="pd-ops pd-ops-2"><label class="pd-op"><input type="radio" name="cat-tipo" value="pizza" checked><span class="pd-op-txt"><span class="pd-op-nome">Pizzas</span><span class="pd-op-sub">Preço por tamanho e meio a meio</span></span></label><label class="pd-op"><input type="radio" name="cat-tipo" value="outro"><span class="pd-op-txt"><span class="pd-op-nome">Outros itens</span><span class="pd-op-sub">Bebidas, porções, sobremesas</span></span></label></div>') +
        '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div><div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Cancelar</button><button type="submit" class="btn btn-cor">Salvar</button></div></form>');
    } else if (a === 'categoria-remover') executar('categoria-remover', { id: id }).then(function (r) { depoisDe(r, 'Categoria removida.'); });
    else if (a === 'combo-novo') dlg.abrir(formCombo(null), { cls: 'pd-dlg-form' });
    else if (a === 'combo-editar') dlg.abrir(formCombo(P.combo(db, id)), { cls: 'pd-dlg-form' });
    else if (a === 'combo-remover') executar('combo-remover', { id: id }).then(function (r) { depoisDe(r, 'Combo removido.'); });
    else if (a === 'cupom-remover') executar('cupom-remover', { id: id }).then(function (r) { depoisDe(r, 'Cupom removido.'); });
    else if (a === 'restaurar-sim') { db = loja.restaurar(); dlg.fechar(); avisar('Exemplo restaurado.'); pintar(false); }
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el || el.tagName !== 'INPUT' || !el.getAttribute('data-acao')) return;
    var a = el.getAttribute('data-acao');
    var id = el.getAttribute('data-id');
    if (a === 'disponivel' || a === 'disponivel-combo') executar('disponivel', { id: id, tipo: a === 'disponivel-combo' ? 'combo' : 'produto', disponivel: el.checked }).then(function (r) { depoisDe(r, el.checked ? 'Disponível no cardápio.' : 'Marcado como indisponível no cardápio.'); });
    else if (a === 'cupom-ativo') {
      var u = (db.cupons || []).filter(function (x) { return x.id === id; })[0];
      if (u) executar('cupom', { id: u.id, codigo: u.codigo, tipo: u.tipo, valor: u.valor, minimo: u.minimo, ativo: el.checked }).then(function (r) { depoisDe(r, el.checked ? 'Cupom ativado.' : 'Cupom desativado.'); });
    }
  });
  document.addEventListener('change', function (e) {
    // No formulário do produto, trocar a categoria troca os campos de preço (pizza por tamanho; outros, por opção)
    var el = e.target;
    if (!el || el.name !== 'categoria' || !el.form || el.form.getAttribute('data-form') !== 'produto') return;
    var cat = P.categoria(db, el.value);
    var id = el.form.getAttribute('data-id');
    var atual = id ? P.produto(db, id) : null;
    var alvo = UI.$('pd-form-precos');
    if (alvo) alvo.innerHTML = htmlPrecos(atual || {}, Boolean(cat && cat.tipo === 'pizza'));
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    var tipo = f && f.getAttribute('data-form');
    if (!tipo) return;
    e.preventDefault();
    if (tipo === 'cancelar') {
      var id = f.getAttribute('data-id');
      executar('cancelar', { id: id, motivo: f.elements.motivo.value }).then(function (r) { var p = P.pedido(db, id); depoisDe(r, p ? 'Pedido nº ' + p.numero + ' cancelado.' : 'Pedido cancelado.'); });
    } else if (tipo === 'produto') {
      var d = lerProduto(f);
      var novoProd = !d.id;
      executar('produto', d).then(function (r) { depoisDe(r, novoProd ? 'Produto criado: já aparece no cardápio.' : 'Produto salvo: o cardápio já mostra a mudança.'); });
    } else if (tipo === 'categoria') {
      var tp = f.querySelector('input[name="cat-tipo"]:checked');
      executar('categoria', { id: f.getAttribute('data-id'), nome: f.elements['cat-nome'].value, tipo: tp ? tp.value : '' }).then(function (r) { depoisDe(r, 'Categoria salva.'); });
    } else if (tipo === 'opcoes') executar('opcoes', lerOpcoes(f)).then(function (r) { depoisDe(r, 'Tamanhos e opções salvos: o cardápio já usa os novos preços.'); });
    else if (tipo === 'combo') {
      var el = f.elements;
      var inc = String(el['k-inc'].value || '').split('|');
      executar('combo', {
        id: f.getAttribute('data-id'), nome: el['k-nome'].value, preco: el['k-preco'].value, descricao: el['k-desc'].value, tamanho: el['k-tam'].value, sabores: el['k-sabores'].value,
        categorias: UI.todos('input[name="k-cat"]:checked', f).map(function (x) { return x.value; }), inclui: inc[0] ? [{ produto: inc[0], opcao: inc[1], qtd: 1 }] : []
      }).then(function (r) { depoisDe(r, 'Combo salvo.'); });
    } else if (tipo === 'cupom') {
      var x = f.elements;
      executar('cupom', { codigo: x['cupom-codigo'].value, tipo: x['cupom-tipo'].value, valor: x['cupom-valor'].value, minimo: x['cupom-minimo'].value, ativo: true }).then(function (r) { depoisDe(r, 'Cupom criado.'); });
    } else if (tipo === 'atendimento') executar('atendimento', lerAtendimento(f)).then(function (r) { depoisDe(r, 'Entrega e pagamento salvos: a finalização do pedido já segue o novo cadastro.'); });
    else if (tipo === 'horarios') executar('funcionamento', lerHorarios(f)).then(function (r) { depoisDe(r, 'Horários salvos.'); });
  });
  var restaurar = UI.$('pn-restaurar');
  if (restaurar) restaurar.addEventListener('click', function () {
    dlg.abrir('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Restaurar o exemplo?</h2><p class="ag-dlg-txt">Apaga o que foi feito neste aparelho (pedidos de teste, preços, cardápio, entrega e horários) e volta aos dados fictícios de hoje.</p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Manter como está</button><button type="button" class="btn btn-cor" data-acao="restaurar-sim">' + ico('refazer') + '<span>Restaurar</span></button></div>');
  });
  // Um pedido feito no cardápio (outra aba) aparece aqui na hora, com o aviso
  loja.aoMudar(function (novo) {
    var antes = {};
    db.pedidos.forEach(function (p) { antes[p.id] = true; });
    db = novo;
    var chegaram = db.pedidos.filter(function (p) { return !antes[p.id]; });
    if (chegaram.length) avisar('Novo pedido pelo site: nº ' + chegaram[chegaram.length - 1].numero + '.');
    if (!dlg.aberta()) pintar(false);
    else contadores();
  });
  window.addEventListener('hashchange', function () { if (dlg.aberta()) dlg.fechar(); pintar(true); });
  // Os minutos de cada pedido ("há 3 min") e a situação da pizzaria andam sozinhos
  setInterval(function () { if (!dlg.aberta() && !document.hidden && (aba === 'inicio' || aba === 'pedidos')) pintar(false); }, 60000);
  pintar(false);
})();
