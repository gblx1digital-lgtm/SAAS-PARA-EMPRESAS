/* Painel do dono da barbearia: indicadores do dia e da semana, agenda (dia, semana e mês) com novo agendamento,
   edição, remarcação, cancelamento, bloqueio, concluído e falta; clientes, profissionais, serviços (preços,
   durações e combos) e funcionamento (horários, regras, feriados e datas especiais).
   Tudo passa pelo motor de horários (AgendaMotor) e pela loja (AgendaLoja):
   - demonstração (demo-loja.js): dados fictícios só neste aparelho; nada é enviado para a barbearia nem para a GBL;
   - versão oficial (oficial-loja.js): os dados reais da barbearia, gravados no servidor; aqui também ficam abrir e
     fechar a agenda para os clientes, a troca de senha e a exclusão dos dados de um cliente (LGPD).
   Consultório odontológico (db.nicho 'odontologia'): o mesmo painel com o vocabulário do consultório (atendimentos,
   pacientes), sem preço nem combo, e com as solicitações que aguardam o consultório confirmar ou recusar. Depois de
   confirmar, recusar ou cancelar, o painel mostra a mensagem pronta para o consultório avisar o paciente pelo próprio
   WhatsApp (na demonstração, nada é enviado). */
(function () {
  'use strict';
  var M = window.AgendaMotor;
  var UI = window.AgendaUI;
  var Loja = window.AgendaLoja;
  var raiz = document.getElementById('pn-conteudo');
  if (!M || !UI || !Loja || !raiz) return;
  var dados = UI.dados;
  if (!dados.base) { raiz.innerHTML = '<p class="ag-erro-geral">Não foi possível carregar a agenda. Recarregue a página.</p>'; return; }

  var esc = UI.esc;
  var ico = UI.ico;
  var loja = Loja.criar(dados.base, { dono: true });
  var OFICIAL = !!loja.oficial;
  var SESSAO = (dados.conta && dados.conta.sessao) || 'dono'; // versão oficial: o dono ou a GBL
  var db = loja.carregar();
  var OD = db.nicho === 'odontologia'; // consultório: atendimentos, pacientes e solicitações a confirmar
  var tx = function (barbearia, odonto) { return OD ? odonto : barbearia; };
  var anuncio = UI.$('pn-anuncio');
  var toast = UI.$('pn-toast');
  var dlg = UI.janela(UI.$('pn-dialogo'));
  var prefs = UI.guardado((loja.oficial ? 'gbl-oficial-painel:' : 'gbl-painel:') + db.slug);
  var ABAS = ['inicio', 'agenda', 'clientes', 'profissionais', 'servicos', 'funcionamento'];
  var VISOES = ['dia', 'semana', 'mes'];
  var aba = '';
  var pendente = false; // outra aba mudou os dados enquanto o dono editava algo aqui

  var p0 = prefs.ler({}) || {};
  var ag = { visao: VISOES.indexOf(p0.visao) >= 0 ? p0.visao : 'dia', data: null, prof: String(p0.prof || ''), serv: String(p0.serv || ''), status: String(p0.status || '') };
  var buscaCliente = '';
  function guardarPrefs() { prefs.gravar({ visao: ag.visao, prof: ag.prof, serv: ag.serv, status: ag.status }); }

  // ─── Utilidades ───────────────────────────────────────────────────────────
  function agora() { return UI.agora(db); }
  function hoje() { return agora().data; }
  function profs(todos) { return (db.profissionais || []).filter(function (p) { return todos || p.ativo !== false; }); }
  function servs(todos) { return (db.servicos || []).filter(function (s) { return todos || s.ativo !== false; }); }
  function nomeProf(id) { var p = M.profissional(db, id); return p ? p.nome : 'A definir'; }
  function etqEx(sim, txt) { return sim ? ' <span class="etq etq-ex">' + esc(txt || 'exemplo') + '</span>' : ''; }
  function etqRevisar(s) { return OFICIAL && s.revisar ? ' <span class="etq etq-rev">a revisar</span>' : ''; }
  /** Situação que a tela mostra: no consultório, o pedido que passou do horário sem resposta aparece como "Não confirmado". */
  function estadoDe(x) { return OD ? M.situacaoVisivel(x, agora()) : x.status; }
  /** Nome da situação: no consultório, o concluído é "Atendido". */
  function textoEstado(e) { return OD && e === 'concluido' ? 'Atendido' : M.STATUS_TXT[e]; }
  /** Pílula do detalhe (o texto inteiro, como "Aguardando confirmação"). */
  function pilula(x) { var e = estadoDe(x); return OD ? UI.pill(e, textoEstado(e)) : UI.pill(e); }
  /** Pílula das listas: no consultório, "Aguardando" cabe ao lado do nome no celular (o detalhe diz "Aguardando confirmação"). */
  function pilulaLista(x) { var e = estadoDe(x); return OD ? UI.pill(e, e === 'pendente' ? 'Aguardando' : textoEstado(e)) : UI.pill(e); }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function hojeOuData(data) { return data === hoje() ? 'hoje' : UI.dataMini(data); }
  function avisar(texto) { UI.aviso(toast, texto); UI.anunciar(anuncio, texto); }
  /**
   * Toda mudança passa pela loja: no aparelho (demonstração) ou no servidor (versão oficial), com as regras do
   * motor. Os dados da tela passam a ser os que a loja devolveu. Enquanto uma mudança não volta, outra não sai.
   */
  var trabalhando = false;
  function executar(acao, d) {
    if (trabalhando) return new Promise(function () {}); // clique repetido: ignora
    trabalhando = true;
    return loja.executar(acao, d).then(function (r) {
      trabalhando = false;
      r = r || { ok: false, erros: ['Não foi possível salvar.'] };
      if (r.db) db = r.db;
      if (!r.erros) r.erros = [];
      return r;
    }, function () {
      trabalhando = false;
      return { ok: false, erros: ['Não foi possível salvar. Confira a internet e tente de novo.'] };
    });
  }
  function erro(texto) { UI.aviso(toast, texto, 'erro'); UI.anunciar(anuncio, texto); }
  function abre(data) { return M.faixasDaBarbearia(db, data).length > 0; }
  /** Dia que o painel mostra no início: hoje, ou o próximo dia de atendimento se hoje está fechado ou já acabou. */
  function diaDeReferencia(a) {
    var fimDoDia = function (d) { return Math.max.apply(null, [0].concat(M.faixasDaBarbearia(db, d).map(function (f) { return f[1]; }))); };
    if (abre(a.data) && a.min < fimDoDia(a.data)) return { data: a.data, ehHoje: true };
    for (var k = 1; k <= 14; k++) { var d = M.somarDias(a.data, k); if (abre(d)) return { data: d, ehHoje: false }; }
    return { data: a.data, ehHoje: true };
  }
  /** Menor duração entre os serviços ativos (uma janela livre menor que isso não serve para nada). */
  function menorDuracao() {
    var l = servs().map(function (s) { return Number(s.duracao) || 0; }).filter(function (n) { return n > 0; });
    return l.length ? Math.min.apply(null, l) : 30;
  }
  /** Janelas livres de um profissional no dia (a partir de agora, se for hoje). */
  function livresDoProf(p, data, a) {
    if (data < a.data) return [];
    var f = M.janelas(db, p, data);
    M.ocupacoes(db, p.id, data).forEach(function (o) { f = M.subtrair(f, [o.ini, o.fim]); });
    if (data === a.data) f = M.subtrair(f, [0, a.min]);
    var min = menorDuracao();
    return f.filter(function (x) { return x[1] - x[0] >= min; });
  }
  function passaFiltro(x) {
    if (ag.prof && x.profissional !== ag.prof) return false;
    if (ag.serv && x.servicos.indexOf(ag.serv) < 0) return false;
    if (ag.status === 'todos') return true;
    if (!ag.status) return x.status !== 'cancelado';
    return estadoDe(x) === ag.status;
  }
  function ordemAg(a, b) { return a.data === b.data ? a.ini - b.ini : (a.data < b.data ? -1 : 1); }
  function campo(id, rotulo, controle, o) {
    o = o || {};
    return '<div class="campo' + (o.cls ? ' ' + o.cls : '') + '"><label for="' + id + '">' + esc(rotulo) + (o.opcional ? ' <span class="opcional">(opcional)</span>' : '') + '</label>' + controle +
      (o.ajuda ? '<p class="ag-ajuda">' + o.ajuda + '</p>' : '') + '</div>';
  }
  function opcoes(lista, atual) {
    return lista.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(atual) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('');
  }
  function marcar(nome, valor, rotulo, sim, extra) {
    return '<label class="pn-marca"><input type="checkbox" name="' + esc(nome) + '" value="' + esc(valor) + '"' + (sim ? ' checked' : '') + '><span>' + rotulo + '</span>' + (extra || '') + '</label>';
  }
  /** Escolha única (consultório: um atendimento por consulta; o tipo de confirmação). */
  function radio(nome, valor, rotulo, sim) {
    return '<label class="pn-marca"><input type="radio" name="' + esc(nome) + '" value="' + esc(valor) + '"' + (sim ? ' checked' : '') + '><span>' + rotulo + '</span></label>';
  }
  /** Consultório: o atendimento é confirmado na hora ou o consultório confirma depois. */
  function seloConfirmacao(s) {
    var c = !!(s && s.confirmacao === 'consultorio');
    return '<span class="ag-conf' + (c ? ' is-consultorio' : '') + '">' + ico(c ? 'conversa' : 'check') + '<span>' + (c ? 'O consultório confirma' : 'Confirmação na hora') + '</span></span>';
  }
  function cab(rotulo, titulo, sub, acoes) {
    return '<header class="pn-cab"><div class="pn-cab-txt"><p class="rotulo">' + esc(rotulo) + '</p><h1 class="pn-h1" tabindex="-1">' + titulo + '</h1>' +
      (sub ? '<p class="pn-sub">' + sub + '</p>' : '') + '</div>' + (acoes ? '<div class="pn-cab-acoes">' + acoes + '</div>' : '') + '</header>';
  }
  function botaoNovo(extra) { return '<button type="button" class="btn btn-cor" data-acao="novo"' + (extra || '') + '>' + ico('mais') + '<span>Novo agendamento</span></button>'; }
  function botaoBloquear(extra) { return '<button type="button" class="btn btn-linha" data-acao="bloquear"' + (extra || '') + '>' + ico('bloqueio') + '<span>Bloquear horário</span></button>'; }
  var ORIGEM = { site: 'Agendado pelo site', painel: 'Criado no painel', exemplo: 'Agendamento fictício' };
  var DIAS_TXT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

  // ─── Navegação entre as seções (cada uma tem o seu endereço) ──────────────
  function abaAtual() { var h = location.hash.slice(1); return ABAS.indexOf(h) >= 0 ? h : 'inicio'; }
  window.addEventListener('hashchange', function () { if (ABAS.indexOf(location.hash.slice(1)) >= 0) pintar(true); });
  var TELAS = {};
  function lembrarFoco() {
    var a = document.activeElement;
    if (!a || a === document.body || !raiz.contains(a)) return null;
    var sel = ['data-acao', 'data-id', 'data-data', 'data-v', 'data-d', 'id', 'name'].filter(function (n) { return a.hasAttribute(n); })
      .map(function (n) { return '[' + n + '="' + String(a.getAttribute(n)).replace(/["\\]/g, '\\$&') + '"]'; }).join('');
    return sel || null;
  }
  function pintar(mover) {
    aba = abaAtual();
    pendente = false;
    UI.todos('.pn-aba').forEach(function (el) {
      if (el.getAttribute('data-aba') === aba) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    document.body.setAttribute('data-aba', aba);
    var foco = mover ? null : lembrarFoco();
    var y = window.pageYOffset;
    raiz.innerHTML = TELAS[aba]();
    depois(aba);
    if (mover) {
      var pn = document.querySelector('.pn');
      var topo = pn ? pn.getBoundingClientRect().top + window.pageYOffset : 0;
      if (window.pageYOffset > topo) window.scrollTo(0, topo);
      UI.focar(raiz.querySelector('.pn-h1'));
    } else {
      if (Math.abs(window.pageYOffset - y) > 2) window.scrollTo(0, y);
      if (foco) { var el = raiz.querySelector(foco); if (el && !el.disabled) UI.focar(el); }
    }
  }
  /** Alguém preenchendo uma janela ou um formulário da tela (filtros, data e busca não contam: só mudam o que se vê). */
  function ocupadoEditando() {
    var a = document.activeElement;
    var f = a && raiz.contains(a) && a.closest ? a.closest('form[data-form]') : null;
    return dlg.aberta() || !!(f && f.getAttribute('data-form') !== 'busca');
  }

  // ─── Início: indicadores e agenda do dia ──────────────────────────────────
  function tile(rotulo, valor, sub, ficticio) {
    return '<div class="pn-kpi"><p class="pn-kpi-rot">' + esc(rotulo) + '</p><p class="pn-kpi-v">' + esc(valor) + '</p>' +
      '<p class="pn-kpi-sub">' + sub + '</p>' + (ficticio ? '<span class="etq etq-ex pn-kpi-etq">fictício</span>' : '') + '</div>';
  }
  /** Linhas da agenda de um dia (todos os profissionais): agendamentos e janelas livres, em ordem. */
  function linhasDoDia(data, a) {
    var l = (db.agendamentos || []).filter(function (x) { return x.data === data && x.status !== 'cancelado'; })
      .map(function (x) { return { ini: x.ini, ag: x }; });
    if (data >= a.data) {
      profs().forEach(function (p) { livresDoProf(p, data, a).forEach(function (f) { l.push({ ini: f[0], fim: f[1], livre: p }); }); });
    }
    return l.sort(function (x, y) { return x.ini - y.ini || (x.livre ? 1 : 0) - (y.livre ? 1 : 0); });
  }
  function linhaDoDia(l) {
    if (l.livre) {
      return '<li class="pn-ln pn-ln-livre"><span class="pn-ln-h">' + M.hhmm(l.ini) + '</span>' +
        '<span class="pn-ln-txt"><strong>Horário disponível</strong><span>' + esc(l.livre.nome) + ' · até ' + M.hhmm(l.fim) + '</span></span>' +
        '<button type="button" class="pn-ln-acao" data-acao="novo" data-prof="' + esc(l.livre.id) + '" data-data="' + esc(l.data) + '" data-ini="' + l.ini + '" aria-label="' + esc('Agendar às ' + M.hhmm(l.ini) + ' com ' + l.livre.nome) + '">' + ico('mais') + '<span>Agendar</span></button>' +
        UI.pill('livre', 'Livre') + '</li>';
    }
    var x = l.ag;
    return '<li class="pn-ln"><button type="button" class="pn-ln-btn" data-acao="ver" data-id="' + esc(x.id) + '">' +
      '<span class="pn-ln-h">' + M.hhmm(x.ini) + '</span>' +
      '<span class="pn-ln-txt"><strong>' + esc(x.cliente.nome) + '</strong><span>' + esc(UI.nomesServicos(db, x.servicos)) + ' · ' + esc(nomeProf(x.profissional)) + '</span></span>' +
      pilulaLista(x) + '</button></li>';
  }
  /** Gráfico de colunas da semana (uma cor só: a do tema). O número fica no topo de cada coluna; a tabela repete tudo. */
  function graficoSemana(r, a) {
    var dias = [];
    for (var d = r.semana.ini; d <= r.semana.fim; d = M.somarDias(d, 1)) {
      var l = (db.agendamentos || []).filter(function (x) { return x.data === d; });
      var ativos = l.filter(function (x) { return x.status !== 'cancelado'; });
      var prev = ativos.filter(function (x) { return x.status !== 'faltou'; }).reduce(function (s, x) { var v = M.valorNoPainel(db, x); return { v: s.v + v.v, ex: s.ex || v.exemplo }; }, { v: 0, ex: false });
      dias.push({ data: d, total: ativos.length, concluidos: l.filter(function (x) { return x.status === 'concluido'; }).length,
        cancelados: l.filter(function (x) { return x.status === 'cancelado'; }).length, previsto: prev, aberto: abre(d) });
    }
    var max = Math.max.apply(null, [1].concat(dias.map(function (x) { return x.total; })));
    var ficticio = dias.some(function (x) { return x.previsto.ex; });
    var cols = dias.map(function (x) {
      var nome = UI.maiuscula(M.textoData(x.data));
      var txt = x.aberto || x.total ? UI.plural(x.total, 'agendamento', 'agendamentos') : 'fechado';
      return '<li><button type="button" class="pn-col' + (x.data === a.data ? ' is-hoje' : '') + (x.aberto || x.total ? '' : ' is-fechado') + '" data-acao="dia" data-data="' + x.data + '"' +
        ' data-dica="' + esc(x.aberto || x.total || x.cancelados ? txt + '|' + nome + '|' + (OD ? UI.plural(x.concluidos, 'atendido', 'atendidos') + ' · ' + UI.plural(x.cancelados, 'cancelado', 'cancelados') :
          UI.plural(x.concluidos, 'concluído', 'concluídos') + ' · ' + UI.plural(x.cancelados, 'cancelado', 'cancelados') + '|Previsto: ' + M.moeda(x.previsto.v) + (x.previsto.ex ? ' (fictício)' : '')) : 'Fechado|' + nome) + '"' +
        ' aria-label="' + esc(nome + ': ' + txt + '. Abrir o dia na agenda.') + '">' +
        '<span class="pn-col-trilho" aria-hidden="true"><span class="pn-col-v">' + (x.aberto || x.total ? x.total : '–') + '</span>' +
        '<span class="pn-col-barra" data-v="' + (x.total / max).toFixed(3) + '"></span></span>' +
        '<span class="pn-col-dia" aria-hidden="true">' + esc(M.DIAS_CURTOS[M.diaDaSemana(x.data)]) + '<b>' + Number(x.data.slice(8)) + '</b></span></button></li>';
    }).join('');
    var tabela = '<details class="pn-tabela"><summary>Ver os números em tabela</summary><div class="pn-tabela-rolar"><table><thead><tr><th scope="col">Dia</th><th scope="col">Agendamentos</th><th scope="col">' + tx('Concluídos', 'Atendidos') + '</th><th scope="col">Cancelados</th>' + (OD ? '' : '<th scope="col">Previsto' + (ficticio ? '<small>fictício</small>' : '') + '</th>') + '</tr></thead><tbody>' +
      dias.map(function (x) { return '<tr><th scope="row">' + esc(UI.dataMini(x.data)) + '</th><td>' + (x.aberto || x.total ? x.total : 'Fechado') + '</td><td>' + x.concluidos + '</td><td>' + x.cancelados + '</td>' + (OD ? '' : '<td>' + esc(M.moeda(x.previsto.v)) + '</td>') + '</tr>'; }).join('') +
      '</tbody></table></div></details>';
    return '<section class="pn-card pn-grafico" aria-labelledby="pn-sem-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pn-sem-tit">Agendamentos na semana</h2>' +
      '<p class="pn-card-sub">' + esc(M.dataCurta(r.semana.ini) + ' a ' + M.dataCurta(r.semana.fim)) + ' · sem os cancelados · toque num dia para abrir</p></div></div>' +
      '<div class="pn-colunas-caixa"><ol class="pn-colunas">' + cols + '</ol><div class="pn-dica" role="presentation" hidden></div></div>' + tabela + '</section>';
  }
  function rankingServicos(r) {
    if (!r.top.length) return '<p class="ag-vazio-txt">Nenhum agendamento nesta semana ainda.</p>';
    var max = r.top[0].total || 1;
    return '<ol class="pn-rank">' + r.top.map(function (t) {
      return '<li><span class="pn-rank-nome">' + esc(t.nome) + '</span><span class="pn-rank-v">' + t.total + '</span>' +
        '<span class="pn-rank-trilho" aria-hidden="true"><span class="pn-rank-barra" data-v="' + (t.total / max).toFixed(3) + '"></span></span></li>';
    }).join('') + '</ol>';
  }
  /**
   * Versão oficial: a agenda abre para os clientes só quando o dono revisou os serviços, cadastrou quem atende e
   * confirmou o horário (as mesmas pendências que o servidor confere). Aberta, dá para fechar de novo.
   */
  var IR_PARA = { servicos: ['servicos', tx('Abrir Serviços', 'Abrir Atendimentos')], profissionais: ['profissionais', 'Abrir Profissionais'], horario: ['funcionamento', 'Abrir Funcionamento'] };
  function cartaoAgendaOficial() {
    if (!OFICIAL) return '';
    var conta = (loja.conta && loja.conta()) || {};
    var urlAgendar = (dados.rotas && dados.rotas.agendar) || '';
    if (conta.situacao === 'suspensa') {
      return '<section class="pn-card of-agenda is-suspensa" aria-labelledby="of-agenda-tit"><h2 class="pn-h2" id="of-agenda-tit">' + ico('alerta') + '<span>Conta suspensa</span></h2>' +
        '<p class="pn-card-sub">O agendamento online está desligado. Fale com a GBL para reativar.</p></section>';
    }
    if (conta.agendaAberta) {
      return '<section class="pn-card of-agenda is-aberta" aria-labelledby="of-agenda-tit"><div class="of-agenda-linha"><p class="of-agenda-txt" id="of-agenda-tit">' + ico('check') +
        '<span><strong>' + tx('Agenda aberta para clientes.', 'Agenda aberta para pacientes.') + '</strong> ' + tx('Os clientes agendam pelo site', 'Os pacientes agendam pelo site') + (urlAgendar ? ': <a href="' + esc(urlAgendar) + '" target="_blank" rel="noopener">ver o agendamento online</a>' : '') + '.</span></p>' +
        '<button type="button" class="btn btn-linha btn-sm" data-acao="agenda-fechar">' + ico('cadeado') + '<span>Fechar agenda</span></button></div></section>';
    }
    var pend = M.pendencias(db);
    var tudoOk = pend.every(function (p) { return p.ok; });
    var itens = pend.map(function (p) {
      var ir = IR_PARA[p.id];
      return '<li class="' + (p.ok ? 'is-ok' : 'is-falta') + '">' + ico(p.ok ? 'check' : 'alerta') + '<span>' + esc(p.ok ? ({ servicos: tx('Serviços revisados.', 'Atendimentos revisados.'), profissionais: 'Profissional cadastrado.', horario: 'Horário confirmado.' }[p.id] || 'Pronto.') : p.texto) + '</span>' +
        (!p.ok && ir ? '<a class="btn btn-linha btn-sm" href="#' + ir[0] + '">' + esc(ir[1]) + '</a>' : '') + '</li>';
    }).join('');
    return '<section class="pn-card of-agenda is-fechada" aria-labelledby="of-agenda-tit"><h2 class="pn-h2" id="of-agenda-tit">' + tx('Agenda fechada para clientes', 'Agenda fechada para pacientes') + '</h2>' +
      '<p class="pn-card-sub">' + (tudoOk ? tx('Tudo pronto. Quando abrir, os clientes já podem agendar pelo site.', 'Tudo pronto. Quando abrir, os pacientes já podem agendar pelo site.') :
        tx('Os clientes ainda não conseguem agendar pelo site. Para abrir a agenda:', 'Os pacientes ainda não conseguem agendar pelo site. Para abrir a agenda:')) + '</p>' +
      '<ol class="of-pend">' + itens + '</ol>' +
      '<div class="of-agenda-acoes"><button type="button" class="btn btn-cor" data-acao="agenda-abrir"' + (tudoOk ? '' : ' disabled aria-describedby="of-agenda-tit"') + '>' + ico('check') + '<span>' + tx('Abrir agenda para clientes', 'Abrir agenda para pacientes') + '</span></button>' +
      (urlAgendar ? '<a class="btn btn-linha" href="' + esc(urlAgendar) + '" target="_blank" rel="noopener">' + ico('calendario') + '<span>Testar o agendamento</span></a>' : '') + '</div>' +
      '<p class="ag-ajuda">Enquanto a agenda está fechada, só quem entrou no painel consegue testar o agendamento online.</p></section>';
  }
  TELAS.inicio = function () {
    var a = agora();
    var ref = diaDeReferencia(a);
    var r = M.resumo(db, { agora: a, data: ref.data });
    var dia = ref.ehHoje ? 'hoje' : 'no dia';
    var titulo = esc(UI.maiuscula(M.textoData(ref.data)));
    var sub = (ref.ehHoje ? 'Resumo de hoje e da semana.' : tx('A barbearia não atende mais hoje: este é o próximo dia de atendimento.', 'O consultório não atende mais hoje: este é o próximo dia de atendimento.')) +
      (OFICIAL ? '' : ' Os números usam dados fictícios da demonstração.');
    var kpis = '<div class="pn-kpis">' + (OD ?
      tile('Agendamentos ' + dia, String(r.hoje), esc(r.confirmados + ' a atender · ' + r.pendentes + ' aguardando')) +
      tile('Horários livres', String(r.livres), esc(ref.ehHoje ? 'de agora até o fim do dia' : 'no dia todo')) +
      tile('Atendidos', String(r.concluidos), esc(UI.plural(r.faltas, 'falta', 'faltas') + ' · ' + UI.plural(r.cancelados, 'cancelado', 'cancelados'))) +
      tile('Solicitações', String(r.solicitacoes.length), esc(r.solicitacoes.length ? 'aguardando a sua resposta' : 'nenhuma aguardando')) :
      tile('Agendamentos ' + dia, String(r.hoje), esc(r.confirmados + ' a atender · ' + r.concluidos + ' concluídos')) +
      tile('Horários livres', String(r.livres), esc(ref.ehHoje ? 'de agora até o fim do dia' : 'no dia todo')) +
      tile('Concluídos', String(r.concluidos), esc(UI.plural(r.faltas, 'falta', 'faltas') + ' · ' + UI.plural(r.cancelados, 'cancelado', 'cancelados'))) +
      tile('Faturamento previsto', M.moeda(r.previsto.v), esc('Recebido: ' + M.moeda(r.recebido.v)), r.previsto.exemplo)) + '</div>';
    var linhas = linhasDoDia(ref.data, a);
    linhas.forEach(function (l) { l.data = ref.data; });
    var inicio = 0;
    if (ref.ehHoje) {
      var i = -1;
      for (var k = 0; k < linhas.length; k++) { if (linhas[k].ini >= a.min - 60) { i = k; break; } }
      inicio = i < 0 ? Math.max(0, linhas.length - 8) : Math.max(0, Math.min(i, linhas.length - 8));
    }
    var mostra = linhas.slice(inicio, inicio + 8);
    var lista = mostra.length ? '<ol class="pn-lns">' + mostra.map(linhaDoDia).join('') + '</ol>' :
      '<p class="ag-vazio-txt">Nenhum agendamento neste dia.</p>';
    var agenda = '<section class="pn-card pn-dia-card" aria-labelledby="pn-dia-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pn-dia-tit">' + (ref.ehHoje ? 'Agenda de hoje' : 'Agenda do dia') + '</h2>' +
      '<p class="pn-card-sub">' + esc(UI.plural(r.hoje, 'agendamento', 'agendamentos')) + (linhas.length > mostra.length ? ' · mostrando ' + mostra.length + ' de ' + linhas.length + ' linhas' : '') + '</p></div>' +
      '<button type="button" class="btn btn-linha btn-sm" data-acao="dia" data-data="' + ref.data + '">' + ico('calendario') + '<span>Agenda completa</span></button></div>' + lista +
      (OFICIAL ? '' : '<p class="pn-rodape-card">' + ico('info') + '<span>Dados fictícios para exemplificar o painel.</span></p>') + '</section>';
    var faltasSemana = (db.agendamentos || []).filter(function (x) { return x.data >= r.semana.ini && x.data <= r.semana.fim && x.status === 'faltou'; }).length;
    var semana = OD ? '<div class="pn-semana-nums">' +
      '<p><span>Agendamentos na semana</span><strong>' + r.semanaTotal + '</strong></p>' +
      '<p><span>Atendidos na semana</span><strong>' + r.semanaConcluidos + '</strong></p>' +
      '<p><span>Faltas na semana</span><strong>' + faltasSemana + '</strong></p>' +
      '<p><span>Cancelados na semana</span><strong>' + r.semanaCancelados + '</strong></p></div>' : '<div class="pn-semana-nums">' +
      '<p><span>Agendamentos na semana</span><strong>' + r.semanaTotal + '</strong></p>' +
      '<p><span>Previsto na semana' + (r.previstoSemana.exemplo ? ' (fictício)' : '') + '</span><strong>' + esc(M.moeda(r.previstoSemana.v)) + '</strong></p>' +
      '<p><span>Recebido na semana' + (r.recebidoSemana.exemplo ? ' (fictício)' : '') + '</span><strong>' + esc(M.moeda(r.recebidoSemana.v)) + '</strong></p>' +
      '<p><span>Cancelados na semana</span><strong>' + r.semanaCancelados + '</strong></p></div>';
    var top = '<section class="pn-card" aria-labelledby="pn-top-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pn-top-tit">' + tx('Serviços mais agendados', 'Atendimentos mais agendados') + '</h2><p class="pn-card-sub">Esta semana</p></div></div>' + rankingServicos(r) + '</section>';
    return cab(ref.ehHoje ? 'Hoje' : 'Próximo dia de atendimento', titulo, esc(sub), botaoNovo(' data-data="' + ref.data + '"') + botaoBloquear(' data-data="' + ref.data + '"')) +
      cartaoAgendaOficial() + kpis +'<div class="pn-inicio">' + '<div class="pn-col-a">' + (OD && r.solicitacoes.length ? cartaoSolicitacoes(r.solicitacoes) : '') + agenda +
      '</div><div class="pn-col-b">' + graficoSemana(r, a) + semana + top + (OD && !r.solicitacoes.length ? cartaoSolicitacoes([]) : '') + '</div></div>';
  };
  /** Consultório: pedidos que aguardam o consultório confirmar ou recusar (só os que ainda não chegaram no horário). */
  function cartaoSolicitacoes(l) {
    if (!l.length) {
      return '<section class="pn-card pn-sols-card is-vazio" aria-labelledby="pn-sol-tit"><h2 class="pn-h2" id="pn-sol-tit">Solicitações</h2>' +
        '<p class="pn-card-sub">Nenhum pedido aguardando. Quando um paciente pedir um atendimento que o consultório confirma, o pedido aparece aqui para você confirmar ou recusar.</p></section>';
    }
    var mostra = l.slice(0, 6);
    return '<section class="pn-card pn-sols-card" aria-labelledby="pn-sol-tit"><div class="pn-card-cab"><div><h2 class="pn-h2" id="pn-sol-tit">Solicitações aguardando</h2>' +
      '<p class="pn-card-sub">' + esc(UI.plural(l.length, 'pedido', 'pedidos') + ' para confirmar ou recusar' + (l.length > mostra.length ? ' · mostrando os ' + mostra.length + ' mais próximos' : '')) + '</p></div></div>' +
      '<ol class="pn-sols">' + mostra.map(function (x) {
        var nome = (x.cliente && x.cliente.nome) || 'Paciente';
        var quando = UI.dataMini(x.data) + ' às ' + M.hhmm(x.ini);
        return '<li class="pn-sol"><button type="button" class="pn-sol-ver" data-acao="ver" data-id="' + esc(x.id) + '">' +
          '<span class="pn-sol-quando"><strong>' + esc(UI.maiuscula(hojeOuData(x.data))) + '</strong><span>' + M.hhmm(x.ini) + '</span></span>' +
          '<span class="pn-ln-txt"><strong>' + esc(nome) + etqEx(x.origem === 'exemplo', 'fictício') + '</strong><span>' + esc(UI.nomesServicos(db, x.servicos) + ' · ' + nomeProf(x.profissional)) + '</span></span></button>' +
          '<div class="pn-sol-acoes"><button type="button" class="btn btn-cor btn-sm" data-acao="confirmar" data-id="' + esc(x.id) + '" aria-label="' + esc('Confirmar: ' + nome + ', ' + quando) + '">' + ico('check') + '<span>Confirmar</span></button>' +
          '<button type="button" class="btn btn-linha btn-sm" data-acao="recusar" data-id="' + esc(x.id) + '" aria-label="' + esc('Recusar: ' + nome + ', ' + quando) + '">' + ico('fechar') + '<span>Recusar</span></button></div></li>';
      }).join('') + '</ol>' +
      (OFICIAL ? '' : '<p class="pn-rodape-card">' + ico('info') + '<span>Pedidos fictícios: confirme ou recuse para ver como funciona.</span></p>') + '</section>';
  }

  // ─── Agenda: dia, semana e mês ────────────────────────────────────────────
  function periodo() {
    var d = ag.data || hoje();
    if (ag.visao === 'dia') return UI.maiuscula(M.textoData(d, true));
    if (ag.visao === 'semana') {
      var i = M.inicioDaSemana(d), f = M.somarDias(i, 6);
      var dm = function (x, ano) { return Number(x.slice(8)) + ' de ' + M.MESES[Number(x.slice(5, 7)) - 1] + (ano ? ' de ' + x.slice(0, 4) : ''); };
      if (i.slice(0, 4) !== f.slice(0, 4)) return 'Semana de ' + dm(i, true) + ' a ' + dm(f, true);
      if (i.slice(5, 7) !== f.slice(5, 7)) return 'Semana de ' + dm(i) + ' a ' + dm(f, true);
      return 'Semana de ' + Number(i.slice(8)) + ' a ' + dm(f, true);
    }
    return UI.maiuscula(M.MESES[Number(d.slice(5, 7)) - 1]) + ' de ' + d.slice(0, 4);
  }
  function filtrosHtml() {
    var p = [['', 'Todos']].concat(profs(true).map(function (x) { return [x.id, x.nome + (x.ativo === false ? ' (inativo)' : '')]; }));
    var s = [['', 'Todos']].concat(servs(true).map(function (x) { return [x.id, x.nome]; }));
    var st = OD ? [['', 'Ativos (sem cancelados)'], ['pendente', 'Aguardando confirmação'], ['nao_confirmado', 'Não confirmados'], ['confirmado', 'Confirmados'], ['concluido', 'Atendidos'], ['faltou', 'Não compareceu'], ['cancelado', 'Cancelados'], ['todos', 'Todos, com cancelados']] :
      [['', 'Ativos (sem cancelados)'], ['confirmado', 'Confirmados'], ['concluido', 'Concluídos'], ['faltou', 'Não compareceu'], ['cancelado', 'Cancelados'], ['todos', 'Todos, com cancelados']];
    return '<div class="pn-filtros">' +
      campo('pn-f-prof', 'Profissional', '<select id="pn-f-prof" data-filtro="prof">' + opcoes(p, ag.prof) + '</select>') +
      campo('pn-f-serv', tx('Serviço', 'Atendimento'), '<select id="pn-f-serv" data-filtro="serv">' + opcoes(s, ag.serv) + '</select>') +
      campo('pn-f-status', 'Situação', '<select id="pn-f-status" data-filtro="status">' + opcoes(st, ag.status) + '</select>') + '</div>';
  }
  function ferramentas() {
    var nomes = { dia: 'Dia', semana: 'Semana', mes: 'Mês' };
    var passo = { dia: ['Dia anterior', 'Próximo dia'], semana: ['Semana anterior', 'Próxima semana'], mes: ['Mês anterior', 'Próximo mês'] }[ag.visao];
    return '<div class="pn-ferr"><div class="pn-seg" role="group" aria-label="Visualização">' + VISOES.map(function (v) {
      return '<button type="button" data-acao="visao" data-v="' + v + '" aria-pressed="' + (ag.visao === v) + '">' + nomes[v] + '</button>';
    }).join('') + '</div>' +
      '<div class="pn-nav-data"><button type="button" class="ag-cal-nav" data-acao="navegar" data-d="-1" aria-label="' + passo[0] + '">' + ico('anterior') + '</button>' +
      '<button type="button" class="btn btn-linha btn-sm" data-acao="navegar" data-d="0">Hoje</button>' +
      '<button type="button" class="ag-cal-nav" data-acao="navegar" data-d="1" aria-label="' + passo[1] + '">' + ico('proxima') + '</button>' +
      '<label class="pn-ir"><span class="sr">Ir para a data</span><input type="date" id="pn-ir-data" value="' + esc(ag.data || hoje()) + '"></label></div></div>';
  }
  function itemAgendamento(x, compacto) {
    var cls = 'pn-item pn-st-' + estadoDe(x);
    if (compacto) {
      return '<li><button type="button" class="pn-mini ' + cls + '" data-acao="ver" data-id="' + esc(x.id) + '"><span class="pn-mini-h">' + M.hhmm(x.ini) + '</span>' +
        '<span class="pn-mini-txt">' + esc(x.cliente.nome) + '</span><span class="sr">, ' + esc(UI.nomesServicos(db, x.servicos)) + ', ' + esc(textoEstado(estadoDe(x))) + '</span></button></li>';
    }
    return '<li><button type="button" class="' + cls + '" data-acao="ver" data-id="' + esc(x.id) + '">' +
      '<span class="pn-item-h">' + M.hhmm(x.ini) + '<small>' + M.hhmm(x.fim) + '</small></span>' +
      '<span class="pn-item-txt"><strong>' + esc(x.cliente.nome) + '</strong><span>' + esc(UI.nomesServicos(db, x.servicos)) + '</span></span>' + pilulaLista(x) + '</button></li>';
  }
  function colunaDoDia(p, data, a) {
    var dia = M.diaDaSemana(data);
    var jan = M.janelas(db, p, data);
    var nota = '';
    if (!abre(data)) nota = tx('Barbearia fechada', 'Consultório fechado');
    else if (p.ativo === false) nota = 'Profissional inativo';
    else if (!jan.length) nota = (p.folgas || []).indexOf(dia) >= 0 ? 'Folga' : 'Férias ou sem expediente';
    var itens = [];
    (db.agendamentos || []).forEach(function (x) { if (x.profissional === p.id && x.data === data && passaFiltro(x)) itens.push({ t: 'ag', ini: x.ini, x: x }); });
    ((db.config && db.config.bloqueios) || []).forEach(function (b) {
      if ((!b.profissional || b.profissional === p.id) && b.data === data) itens.push({ t: 'bl', ini: M.paraMin(b.ini), fim: M.paraMin(b.fim), b: b });
    });
    if (jan.length) {
      (p.intervalos || []).forEach(function (iv) {
        if (iv.dias && iv.dias.length && iv.dias.indexOf(dia) < 0) return;
        var ini = M.paraMin(iv.ini), fim = M.paraMin(iv.fim);
        if (M.interseccao([[ini, fim]], M.faixasDaBarbearia(db, data)).length) itens.push({ t: 'iv', ini: ini, fim: fim, nome: iv.nome || 'Intervalo' });
      });
    }
    var livres = !ag.serv && (!ag.status || ag.status === 'todos') ? livresDoProf(p, data, a) : [];
    livres.forEach(function (f) { itens.push({ t: 'livre', ini: f[0], fim: f[1] }); });
    if (data === a.data && jan.length) itens.push({ t: 'agora', ini: a.min });
    var peso = { agora: 0, bl: 1, iv: 2, ag: 3, livre: 4 };
    itens.sort(function (x, y) { return x.ini - y.ini || peso[x.t] - peso[y.t]; });
    var nAg = itens.filter(function (i) { return i.t === 'ag' && i.x.status !== 'cancelado'; }).length;
    var horas = jan.length ? M.hhmm(jan[0][0]) + '–' + M.hhmm(jan[jan.length - 1][1]) : '';
    var corpo = itens.map(function (i) {
      if (i.t === 'ag') return itemAgendamento(i.x);
      if (i.t === 'agora') return '<li class="pn-agora"><span>Agora · ' + M.hhmm(i.ini) + '</span></li>';
      if (i.t === 'iv') return '<li class="pn-item pn-iv"><span class="pn-item-h">' + M.hhmm(i.ini) + '<small>' + M.hhmm(i.fim) + '</small></span><span class="pn-item-txt"><strong>' + esc(i.nome) + '</strong></span></li>';
      if (i.t === 'bl') {
        return '<li class="pn-item pn-bl"><span class="pn-item-h">' + M.hhmm(i.ini) + '<small>' + M.hhmm(i.fim) + '</small></span><span class="pn-item-txt"><strong>Bloqueado</strong>' +
          '<span>' + esc(i.b.motivo || 'Sem motivo informado') + (i.b.profissional ? '' : ' · todos') + '</span></span>' +
          '<button type="button" class="pn-ln-acao" data-acao="desbloquear" data-id="' + esc(i.b.id) + '" aria-label="' + esc('Desbloquear ' + M.hhmm(i.ini) + ' a ' + M.hhmm(i.fim)) + '">' + ico('fechar') + '<span>Desbloquear</span></button></li>';
      }
      return '<li class="pn-item pn-livre"><span class="pn-item-h">' + M.hhmm(i.ini) + '<small>' + M.hhmm(i.fim) + '</small></span><span class="pn-item-txt"><strong>Livre</strong><span>' + esc(M.textoDuracao(i.fim - i.ini)) + ' livres</span></span>' +
        '<button type="button" class="pn-ln-acao" data-acao="novo" data-prof="' + esc(p.id) + '" data-data="' + data + '" data-ini="' + i.ini + '" aria-label="' + esc('Agendar às ' + M.hhmm(i.ini) + ' com ' + p.nome) + '">' + ico('mais') + '<span>Agendar</span></button></li>';
    }).join('');
    return '<section class="pn-prof-col" aria-labelledby="pn-col-' + esc(p.id) + '"><header class="pn-prof-cab">' + UI.avatar(p, 'ag-av-p') +
      '<div><h3 id="pn-col-' + esc(p.id) + '">' + esc(p.nome) + etqEx(p.exemplo) + '</h3><p>' + esc(nota || (UI.plural(nAg, 'agendamento', 'agendamentos') + ' · ' + horas)) + '</p></div></header>' +
      (corpo ? '<ol class="pn-itens">' + corpo + '</ol>' : '<p class="pn-col-vazio">' + esc(nota ? 'Sem atendimento neste dia.' : 'Nenhum agendamento com esses filtros.') + '</p>') + '</section>';
  }
  function visaoDia(data, a) {
    var lista = profs(true).filter(function (p) { return ag.prof ? p.id === ag.prof : (p.ativo !== false || (db.agendamentos || []).some(function (x) { return x.profissional === p.id && x.data === data && x.status !== 'cancelado'; })); });
    var fer = M.feriadoDe(db, data), esp = M.especialDe(db, data);
    var aviso = !abre(data) ? '<p class="ag-alerta">' + ico('info') + '<span>' + esc(esp ? 'Fechado: ' + (esp.nome || 'data especial') : fer ? 'Feriado: ' + fer.nome : tx('A barbearia não abre neste dia da semana.', 'O consultório não atende neste dia da semana.')) + '</span></p>' :
      esp ? '<p class="ag-sucesso">' + ico('info') + '<span>' + esc('Data especial: ' + (esp.nome || 'horário diferente')) + '</span></p>' : '';
    var doDia = (db.agendamentos || []).filter(function (x) { return x.data === data && passaFiltro(x); });
    var nAtivos = doDia.filter(function (x) { return x.status !== 'cancelado'; }).length;
    var resumoTxt = UI.plural(nAtivos, 'agendamento', 'agendamentos') + (data >= a.data && abre(data) ? ' · ' + UI.plural(M.livresNoDia(db, data, a, ag.prof || undefined), 'horário livre', 'horários livres') : '');
    return aviso + '<p class="pn-periodo-sub">' + esc(resumoTxt) + '</p><div class="pn-dia pn-dia-' + Math.min(lista.length, 4) + '">' + lista.map(function (p) { return colunaDoDia(p, data, a); }).join('') + '</div>';
  }
  function visaoSemana(data, a) {
    var ini = M.inicioDaSemana(data);
    var dias = [];
    for (var k = 0; k < 7; k++) dias.push(M.somarDias(ini, k));
    return '<div class="pn-semana">' + dias.map(function (d) {
      var l = (db.agendamentos || []).filter(function (x) { return x.data === d && passaFiltro(x); }).sort(ordemAg);
      var fer = M.feriadoDe(db, d);
      var fechado = !abre(d);
      var n = l.filter(function (x) { return x.status !== 'cancelado'; }).length;
      return '<section class="pn-sem-dia' + (d === a.data ? ' is-hoje' : '') + (fechado ? ' is-fechado' : '') + '" aria-label="' + esc(UI.maiuscula(M.textoData(d))) + '">' +
        '<header><button type="button" data-acao="dia" data-data="' + d + '"><span>' + esc(M.DIAS_CURTOS[M.diaDaSemana(d)]) + '</span><strong>' + Number(d.slice(8)) + '</strong></button>' +
        '<span class="pn-sem-n">' + (fechado && !l.length ? esc(fer ? 'Feriado' : 'Fechado') : UI.plural(n, 'agend.', 'agend.')) + '</span></header>' +
        (l.length ? '<ol class="pn-minis">' + l.map(function (x) { return itemAgendamento(x, true); }).join('') + '</ol>' : '<p class="pn-col-vazio">' + (fechado ? esc(fer ? fer.nome : 'Fechado') : 'Sem agendamentos') + '</p>') + '</section>';
    }).join('') + '</div>';
  }
  function visaoMes(data, a) {
    var ano = Number(data.slice(0, 4)), mes = Number(data.slice(5, 7));
    var primeiro = data.slice(0, 7) + '-01';
    var vazios = '';
    for (var k = 0; k < M.diaDaSemana(primeiro); k++) vazios += '<span class="pn-mes-vazio" aria-hidden="true"></span>';
    var dias = [];
    for (var d = primeiro; d.slice(0, 7) === primeiro.slice(0, 7); d = M.somarDias(d, 1)) dias.push(d);
    var contagem = dias.map(function (d) { return (db.agendamentos || []).filter(function (x) { return x.data === d && passaFiltro(x); }).length; });
    var max = Math.max.apply(null, [1].concat(contagem));
    return '<div class="pn-mes"><div class="pn-mes-sem" aria-hidden="true">' + M.DIAS_CURTOS.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
      '<div class="pn-mes-dias">' + vazios + dias.map(function (d, i) {
        var n = contagem[i];
        var fer = M.feriadoDe(db, d);
        var fechado = !abre(d);
        var txt = fechado && !n ? (fer ? 'Feriado' : 'Fechado') : UI.plural(n, 'agendamento', 'agendamentos');
        return '<button type="button" class="pn-mes-dia' + (d === a.data ? ' is-hoje' : '') + (fechado ? ' is-fechado' : '') + (d < a.data ? ' is-passado' : '') + '" data-acao="dia" data-data="' + d + '"' +
          ' aria-label="' + esc(UI.maiuscula(M.textoData(d)) + ': ' + txt + (fer ? ' (' + fer.nome + ')' : '')) + '">' +
          '<span class="pn-mes-n">' + Number(d.slice(8)) + '</span>' +
          (fechado && !n ? '<span class="pn-mes-c pn-mes-off" aria-hidden="true">' + esc(fer ? 'Feriado' : 'Fechado') + '</span>' :
            '<span class="pn-mes-c" aria-hidden="true"><b>' + n + '</b><small>agend.</small></span><span class="pn-mes-trilho" aria-hidden="true"><span class="pn-mes-barra" data-v="' + (n / max).toFixed(3) + '"></span></span>') + '</button>';
      }).join('') + '</div></div><p class="ag-nota">' + ico('info') + '<span>Toque num dia para ver a agenda completa dele. ' + esc(M.MESES[mes - 1].charAt(0).toUpperCase() + M.MESES[mes - 1].slice(1) + ' de ' + ano) + '.</span></p>';
  }
  TELAS.agenda = function () {
    var a = agora();
    // Abre no mesmo dia do Início: hoje ou, com o dia de hoje encerrado, o próximo dia de atendimento ("Hoje" volta a hoje)
    if (!ag.data) ag.data = diaDeReferencia(a).data;
    var data = ag.data;
    var corpo = ag.visao === 'dia' ? visaoDia(data, a) : ag.visao === 'semana' ? visaoSemana(data, a) : visaoMes(data, a);
    var extra = ag.visao === 'dia' ? ' data-data="' + data + '"' + (ag.prof ? ' data-prof="' + esc(ag.prof) + '"' : '') : '';
    return cab('Agenda', 'Agenda', tx('Toque num agendamento para concluir, marcar falta, remarcar, editar ou cancelar.', 'Toque num agendamento para confirmar ou recusar um pedido, marcar como atendido ou falta, remarcar ou cancelar.'), botaoNovo(extra) + botaoBloquear(extra)) +
      ferramentas() + filtrosHtml() + '<h2 class="pn-periodo" id="pn-periodo" aria-live="polite">' + esc(periodo()) + '</h2>' + corpo;
  };
  function navegar(d) {
    var base = ag.data || hoje();
    if (d === 0) ag.data = hoje();
    else if (ag.visao === 'dia') ag.data = M.somarDias(base, d);
    else if (ag.visao === 'semana') ag.data = M.somarDias(base, 7 * d);
    else {
      var ano = Number(base.slice(0, 4)), mes = Number(base.slice(5, 7)) + d;
      if (mes < 1) { mes = 12; ano--; }
      if (mes > 12) { mes = 1; ano++; }
      ag.data = ano + '-' + M.pad(mes) + '-01';
    }
    pintar(false);
    UI.anunciar(anuncio, periodo());
  }
  function irParaDia(data) {
    if (!M.dataValida(data)) return;
    ag.data = data;
    ag.visao = 'dia';
    guardarPrefs();
    if (abaAtual() === 'agenda') pintar(true); else location.hash = 'agenda';
  }

  // ─── Detalhes de um agendamento ───────────────────────────────────────────
  function linhaDl(rotulo, valor) { return '<div class="ag-rev-l"><dt>' + esc(rotulo) + '</dt><dd><div class="ag-rev-v">' + valor + '</div></dd></div>'; }
  function historicoHtml(x) {
    var nomes = { criado: 'Criado', remarcado: 'Remarcado', editado: 'Editado', cancelado: 'Cancelado', concluido: 'Concluído', faltou: 'Não compareceu', confirmado: 'Reativado', 'dados-removidos': 'Dados do cliente removidos' };
    if (OD) { nomes.concluido = 'Atendido'; nomes.solicitado = 'Solicitado'; nomes.confirmacao = 'Confirmado'; nomes.recusado = 'Recusado'; nomes['dados-removidos'] = 'Dados do paciente removidos'; }
    var l = (x.historico || []).slice().reverse().slice(0, 6);
    if (!l.length) return '';
    return '<ul class="pn-hist">' + l.map(function (h) {
      var quando = '';
      try { quando = new Date(h.em).toLocaleString('pt-BR', { timeZone: db.config.fuso, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { quando = ''; }
      return '<li><strong>' + esc(nomes[h.acao] || h.acao) + '</strong> ' + esc((h.por === 'dono' ? tx('pela barbearia', 'pelo consultório') : tx('pelo cliente', 'pelo paciente')) + (quando ? ' · ' + quando : '') + (h.de ? ' · antes: ' + h.de : '') + (h.motivo ? ' · motivo: ' + h.motivo : '')) + '</li>';
    }).join('') + '</ul>';
  }
  function abrirJanela(html) {
    dlg.abrir(html, { aoFechar: function () { if (pendente) pintar(false); } });
  }
  function abrirDetalhe(id) {
    var x = M.agendamento(db, id);
    if (!x) return;
    var a = agora();
    var vp = M.valorNoPainel(db, x);
    var c = x.cliente || {};
    var p = M.profissional(db, x.profissional);
    var valor = x.valor !== null && x.valor !== undefined ? '<strong>' + esc(M.moeda(x.valor)) + '</strong>' :
      'O cliente vê: valor definido pela barbearia' + (vp.v > 0 || vp.exemplo ? '<span>Para os números do painel: ' + esc(M.moeda(vp.v)) + (vp.exemplo ? ' (fictício)' : '') + '</span>' :
        '<span>Sem preço cadastrado: fica fora do faturamento do painel.</span>');
    var sx = estadoDe(x);
    var linhas = linhaDl(tx('Serviços', 'Atendimento'), esc(UI.nomesServicos(db, x.servicos)) + '<span>' + esc(M.textoDuracao(x.fim - x.ini) + (OD ? (M.pedeConfirmacao(db, x.servicos) ? ' · o consultório confirma' : ' · confirmação na hora') : '')) + '</span>') +
      linhaDl('Data e horário', '<strong>' + esc(UI.maiuscula(M.textoData(x.data, true))) + '</strong><span>' + M.hhmm(x.ini) + ' às ' + M.hhmm(x.fim) + '</span>') +
      linhaDl('Profissional', esc(p ? p.nome : 'A definir') + (x.escolhaAutomatica ? '<span>' + tx('O cliente escolheu "qualquer profissional"', 'O paciente escolheu "primeiro profissional disponível"') + '</span>' : '')) +
      (OD ? '' : linhaDl('Valor', valor)) +
      linhaDl(tx('Cliente', 'Paciente'), esc(c.nome) + '<span>' + esc(c.whats ? M.formatarWhats(c.whats) : (x.origem === 'exemplo' ? tx('Cliente fictício, sem WhatsApp', 'Paciente fictício, sem WhatsApp') : 'Sem WhatsApp')) + '</span>' + (c.obs ? '<span>Obs.: ' + esc(c.obs) + '</span>' : '')) +
      linhaDl('Histórico', historicoHtml(x) || '—');
    var passou = x.data < a.data || (x.data === a.data && x.ini <= a.min);
    var acoes = [];
    var notaSol = '';
    if (OD && sx === 'pendente') {
      // O pedido aguarda o consultório: confirmar, recusar ou ajustar o horário antes
      notaSol = '<p class="ag-nota pn-nota-sol">' + ico('relogio') + '<span>Este pedido aguarda o consultório. Confirme ou recuse: o paciente vê a resposta ao consultar o código.</span></p>';
      acoes.push('<button type="button" class="btn btn-cor" data-acao="confirmar" data-id="' + esc(x.id) + '">' + ico('check') + '<span>Confirmar</span></button>');
      acoes.push('<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="recusar" data-id="' + esc(x.id) + '">' + ico('fechar') + '<span>Recusar</span></button>');
      acoes.push('<button type="button" class="btn btn-linha" data-acao="editar" data-id="' + esc(x.id) + '">' + ico('refazer') + '<span>Remarcar ou editar</span></button>');
    } else if (x.status === 'confirmado' || sx === 'nao_confirmado') {
      if (sx === 'nao_confirmado') notaSol = '<p class="ag-nota pn-nota-sol">' + ico('alerta') + '<span>O horário chegou sem o consultório confirmar o pedido. Registre se o paciente veio ou cancele.</span></p>';
      if (x.data <= a.data) {
        acoes.push('<button type="button" class="btn btn-cor" data-acao="status" data-status="concluido" data-id="' + esc(x.id) + '">' + ico('check') + '<span>' + tx('Concluído', 'Atendido') + '</span></button>');
        acoes.push('<button type="button" class="btn btn-linha" data-acao="status" data-status="faltou" data-id="' + esc(x.id) + '">' + ico('alerta') + '<span>Não compareceu</span></button>');
      }
      if (!passou) {
        acoes.push('<button type="button" class="btn btn-linha" data-acao="editar" data-id="' + esc(x.id) + '">' + ico('refazer') + '<span>Remarcar ou editar</span></button>');
      }
      acoes.push('<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="cancelar" data-id="' + esc(x.id) + '">' + ico('fechar') + '<span>Cancelar</span></button>');
    } else {
      acoes.push('<button type="button" class="btn btn-linha" data-acao="status" data-status="confirmado" data-id="' + esc(x.id) + '">' + ico('refazer') + '<span>' + (x.status === 'cancelado' ? 'Reativar' : 'Voltar para confirmado') + '</span></button>');
    }
    acoes.push('<button type="button" class="btn btn-linha" data-acao="cliente" data-chave="' + esc(chaveCliente(c)) + '">' + ico('usuario') + '<span>' + tx('Ver cliente', 'Ver paciente') + '</span></button>');
    abrirJanela('<div class="pn-dlg-topo">' + pilula(x) + '<span class="ag-cod">Código <strong>' + esc(M.codigoTexto(x.codigo)) + '</strong></span><span class="pn-origem">' + esc(ORIGEM[x.origem] || '') + '</span></div>' +
      '<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + esc(c.nome || 'Agendamento') + '</h2>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' + notaSol + '<dl class="ag-rev pn-rev">' + linhas + '</dl><div class="pn-dlg-acoes">' + acoes.join('') + '</div>');
  }
  function mudarStatus(id, status) {
    return executar('status', { id: id, status: status }).then(function (r) {
      if (!r.ok) { if (dlg.aberta() && UI.$('pn-form-erro')) mostrarErroForm(r.erros); else erro(r.erros.join(' ')); return; }
      avisar((OD ? { concluido: 'Marcado como atendido.', faltou: 'Marcado: o paciente não compareceu.', confirmado: 'Agendamento de volta para confirmado.' } :
        { concluido: 'Marcado como concluído.', faltou: 'Marcado: o cliente não compareceu.', confirmado: 'Agendamento de volta para confirmado.' })[status]);
      dlg.fechar();
      pintar(false);
    });
  }
  function perguntarCancelar(id) {
    var x = M.agendamento(db, id);
    if (!x) return;
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Cancelar o agendamento?</h2>' +
      '<p class="ag-dlg-txt"><strong>' + esc(x.cliente.nome) + '</strong> · ' + esc(UI.nomesServicos(db, x.servicos)) + '<br>' + esc(UI.maiuscula(M.textoData(x.data))) + ', às ' + M.hhmm(x.ini) + ' com ' + esc(nomeProf(x.profissional)) + '.</p>' +
      '<form data-form="cancelar" data-id="' + esc(id) + '" novalidate>' + campo('pn-motivo', 'Motivo', '<input id="pn-motivo" name="motivo" maxlength="140" autocomplete="off">', { opcional: true }) +
      '<p class="ag-dlg-txt ag-suave">O horário fica livre na agenda e no agendamento online. ' +
      (OD ? (OFICIAL ? 'O paciente não recebe mensagem automática: depois de cancelar, o painel mostra a mensagem pronta para você avisá-lo pelo WhatsApp.' : 'Na demonstração, nenhuma mensagem é enviada ao paciente.') :
        (OFICIAL ? 'O cliente não recebe mensagem automática: avise-o, se precisar.' : 'Na demonstração, nenhuma mensagem é enviada ao cliente.')) + '</p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Manter</button><button type="submit" class="btn ag-btn-perigo-cheio">' + ico('fechar') + '<span>Sim, cancelar</span></button></div></form>');
  }

  // ─── Consultório: confirmar ou recusar a solicitação e avisar o paciente ──
  function confirmarSolicitacao(id) {
    return executar('confirmar', { id: id }).then(function (r) {
      if (!r.ok) { if (dlg.aberta() && UI.$('pn-form-erro')) mostrarErroForm(r.erros); else erro(r.erros.join(' ')); pintar(false); return; }
      var x = r.agendamento;
      if (dlg.aberta()) dlg.fechar();
      avisar('Consulta confirmada: ' + ((x.cliente && x.cliente.nome) || 'paciente') + ', ' + UI.dataMini(x.data) + ' às ' + M.hhmm(x.ini) + '.');
      pintar(false);
      abrirAvisoPaciente(x, 'confirmado');
    });
  }
  function perguntarRecusar(id) {
    var x = M.agendamento(db, id);
    if (!x) return;
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Recusar a solicitação?</h2>' +
      '<p class="ag-dlg-txt"><strong>' + esc(x.cliente.nome) + '</strong> · ' + esc(UI.nomesServicos(db, x.servicos)) + '<br>' + esc(UI.maiuscula(M.textoData(x.data))) + ', às ' + M.hhmm(x.ini) + ' com ' + esc(nomeProf(x.profissional)) + '.</p>' +
      '<form data-form="recusar" data-id="' + esc(id) + '" novalidate><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      campo('pn-motivo', 'Motivo', '<input id="pn-motivo" name="motivo" maxlength="140" autocomplete="off">', { opcional: true, ajuda: 'Fica só no histórico do painel.' }) +
      '<p class="ag-dlg-txt ag-suave">O horário fica livre na agenda e no agendamento online, e o paciente vê que o consultório não pôde confirmar. ' +
      (OFICIAL ? 'Depois, o painel mostra a mensagem pronta para você avisá-lo pelo WhatsApp.' : 'Na demonstração, nenhuma mensagem é enviada ao paciente.') + '</p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn ag-btn-perigo-cheio">' + ico('fechar') + '<span>Sim, recusar</span></button></div></form>');
  }
  function recusarSolicitacao(f) {
    return executar('recusar', { id: f.getAttribute('data-id'), motivo: f.elements.motivo.value }).then(function (r) {
      if (!r.ok) return mostrarErroForm(r.erros);
      dlg.fechar();
      avisar('Solicitação recusada. O horário ficou livre.');
      pintar(false);
      abrirAvisoPaciente(r.agendamento, 'recusado');
    });
  }
  /** Mensagem pronta para o consultório avisar o paciente pelo próprio WhatsApp (o sistema não envia nada sozinho). */
  function mensagemPaciente(x, tipo) {
    var casa = (db.empresa && db.empresa.nome) || 'o consultório';
    var primeiro = String((x.cliente && x.cliente.nome) || '').trim().split(/\s+/)[0] || '';
    var oi = 'Olá' + (primeiro ? ', ' + primeiro : '') + '! Mensagem de ' + casa + ': ';
    var quando = M.textoData(x.data) + ', às ' + M.hhmm(x.ini);
    var atend = UI.nomesServicos(db, x.servicos);
    var p = M.profissional(db, x.profissional);
    var link = '';
    try { link = new URL((dados.rotas && dados.rotas.agendar) || '', location.href).href; } catch (e) { link = ''; }
    if (tipo === 'confirmado') return oi + 'sua consulta está confirmada. ' + atend + ', ' + quando + (p && profs().length > 1 ? ', com ' + p.nome : '') + '. Código: ' + M.codigoTexto(x.codigo) + '.';
    var outro = link ? ' Para escolher outro horário: ' + link : ' Fale com a gente para escolher outro horário.';
    if (tipo === 'recusado') return oi + 'não conseguimos confirmar o horário que você pediu (' + atend + ', ' + quando + ').' + outro;
    return oi + 'sua consulta de ' + quando + ' (' + atend + ') foi cancelada.' + outro;
  }
  function abrirAvisoPaciente(x, tipo) {
    if (!x) return;
    var c = x.cliente || {};
    var whats = M.normalizarWhats(c.whats);
    var msg = mensagemPaciente(x, tipo);
    var tit = { confirmado: 'Consulta confirmada', recusado: 'Solicitação recusada', cancelado: 'Consulta cancelada' }[tipo] || 'Avisar o paciente';
    var nota = '', botao = '';
    if (!whats) {
      nota = '<p class="ag-nota">' + ico('info') + '<span>' + esc(x.origem === 'exemplo' ? 'Paciente fictício, sem WhatsApp. Com um paciente de verdade, o botão "Avisar pelo WhatsApp" abre o WhatsApp do consultório com esta mensagem pronta.' :
        'Este paciente não informou WhatsApp. Se precisar, avise por telefone.') + '</span></p>';
    } else if (OFICIAL) {
      botao = '<a class="btn btn-cor" href="https://wa.me/55' + esc(whats) + '?text=' + esc(encodeURIComponent(msg)) + '" target="_blank" rel="noopener">' + ico('whatsapp') + '<span>Avisar pelo WhatsApp</span></a>';
    } else {
      botao = '<button type="button" class="btn btn-cor" data-acao="avisar-demo">' + ico('whatsapp') + '<span>Avisar pelo WhatsApp</span></button>';
    }
    abrirJanela('<div class="pn-dlg-topo">' + pilula(x) + '<span class="ag-cod">Código <strong>' + esc(M.codigoTexto(x.codigo)) + '</strong></span></div>' +
      '<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + esc(tit) + '</h2>' +
      '<p class="ag-dlg-txt">O sistema não manda mensagem sozinho: ' + (OFICIAL ? 'o botão abre o WhatsApp do consultório com o texto pronto, para você conferir e enviar.' : 'na versão oficial, o botão abre o WhatsApp do consultório com o texto pronto. Na demonstração, nada é enviado.') + '</p>' +
      '<figure class="pn-msg"><figcaption>Mensagem para ' + esc(c.nome || 'o paciente') + '</figcaption><p>' + esc(msg) + '</p></figure>' + nota +
      '<p class="ag-sucesso pn-msg-demo" id="pn-msg-demo" hidden>' + ico('info') + '<span>Demonstração: nada foi enviado. No painel oficial, este botão abre o WhatsApp do consultório com a mensagem pronta, e é o consultório quem envia.</span></p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Fechar</button>' + botao + '</div>');
  }

  // ─── Novo agendamento, remarcar e editar (o motor confere tudo) ───────────
  var form = null; // { id, servicos, profissional, data, ini }
  function abrirForm(id, preset) {
    preset = preset || {};
    var x = id ? M.agendamento(db, id) : null;
    form = {
      id: id || null,
      servicos: x ? x.servicos.slice() : [],
      profissional: x ? (x.escolhaAutomatica ? 'qualquer' : x.profissional) : (preset.prof || 'qualquer'),
      data: x ? x.data : (preset.data && preset.data >= hoje() ? preset.data : hoje()),
      ini: x ? x.ini : (preset.ini !== undefined && preset.ini !== null && preset.ini !== '' ? Number(preset.ini) : null)
    };
    if (!x && preset.prof) {
      var p = M.profissional(db, preset.prof);
      var primeiro = servs().filter(function (s) { return p && M.faz(p, s); })[0];
      if (primeiro) form.servicos = [primeiro.id];
    }
    var c = x ? x.cliente : { nome: '', whats: '', obs: '' };
    var lista = servs().concat(x ? M.servicosDe(db, x.servicos).filter(function (s) { return s.ativo === false; }) : []);
    var marcas = lista.map(function (s) {
      return (OD ? radio : marcar)('servico', s.id, esc(s.nome) + ' <small>' + esc(M.textoDuracao(s.duracao)) + '</small>', form.servicos.indexOf(s.id) >= 0);
    }).join('');
    var maxData = M.somarDias(hoje(), 366);
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (x ? 'Remarcar ou editar' : 'Novo agendamento') + '</h2>' +
      (x ? '<p class="ag-dlg-txt">Agora: ' + esc(UI.maiuscula(UI.dataMini(x.data))) + ' às ' + M.hhmm(x.ini) + ' com ' + esc(nomeProf(x.profissional)) + ' · código ' + esc(M.codigoTexto(x.codigo)) + '</p>' : '') +
      '<form class="pn-form" data-form="agendamento" novalidate><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<fieldset class="pn-grupo"><legend>' + tx('Serviços', 'Atendimento') + '</legend><div class="pn-marcas" id="pn-servicos">' + marcas + '</div><p class="ag-ajuda" id="pn-servicos-total"></p></fieldset>' +
      '<div class="pn-form-2">' + campo('pn-f-pro', 'Profissional', '<select id="pn-f-pro" name="profissional"></select>') +
      campo('pn-f-data', 'Data', '<input type="date" id="pn-f-data" name="data" min="' + hoje() + '" max="' + maxData + '" value="' + esc(form.data) + '" required>') + '</div>' +
      campo('pn-f-hora', 'Horário livre', '<select id="pn-f-hora" name="ini"></select>', { ajuda: '<span id="pn-hora-ajuda"></span>' }) +
      '<fieldset class="pn-grupo"><legend>' + tx('Cliente', 'Paciente') + '</legend><div class="pn-form-2">' +
      campo('pn-f-nome', 'Nome', '<input id="pn-f-nome" name="nome" maxlength="80" autocomplete="off" required value="' + esc(c.nome) + '">') +
      campo('pn-f-whats', 'WhatsApp', '<input id="pn-f-whats" name="whats" type="tel" inputmode="tel" maxlength="20" autocomplete="off" placeholder="(11) 98765-4321" value="' + esc(c.whats ? M.formatarWhats(c.whats) : '') + '">', { opcional: true }) + '</div>' +
      (OD ? '' : campo('pn-f-obs', 'Observação', '<textarea id="pn-f-obs" name="obs" rows="2" maxlength="200">' + esc(c.obs || '') + '</textarea>', { opcional: true })) + '</fieldset>' +
      '<p class="ag-nota">' + ico('cadeado') + '<span>' + (OD ? (x ? '' : 'Criado pelo consultório, o agendamento já entra como confirmado. ') +
        (OFICIAL ? 'O paciente não recebe mensagem automática: passe o dia, o horário e o código a ele, se precisar.' : 'Demonstração: fica só neste aparelho. Nenhuma mensagem é enviada ao paciente.') :
        (OFICIAL ? 'Fica salvo na agenda da barbearia. O cliente não recebe mensagem automática: passe o dia, o horário e o código a ele, se precisar.' :
        'Demonstração: fica só neste aparelho. Nenhuma mensagem é enviada ao cliente.')) + '</span></p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn btn-cor">' + ico('check') + '<span>' + (x ? 'Salvar mudanças' : 'Salvar agendamento') + '</span></button></div></form>');
    UI.mascaraWhats(UI.$('pn-f-whats'));
    atualizarForm();
  }
  /** Profissionais que fazem os serviços marcados e os horários livres do dia (sem colidir com o próprio agendamento). */
  function atualizarForm() {
    if (!form) return;
    var selPro = UI.$('pn-f-pro'), selHora = UI.$('pn-f-hora');
    if (!selPro || !selHora) return;
    var aptos = M.profissionaisAptos(db, form.servicos);
    if (form.profissional !== 'qualquer' && !aptos.some(function (p) { return p.id === form.profissional; })) form.profissional = 'qualquer';
    selPro.innerHTML = opcoes([['qualquer', tx('Qualquer disponível', 'Primeiro disponível')]].concat(aptos.map(function (p) { return [p.id, p.nome]; })), form.profissional);
    var total = UI.$('pn-servicos-total');
    var dur = M.duracaoTotal(db, form.servicos);
    if (total) total.textContent = form.servicos.length ? 'Duração: ' + M.textoDuracao(dur) + (form.servicos.length && !aptos.length ? tx(' · nenhum profissional faz todos esses serviços juntos', ' · nenhum profissional faz esse atendimento') : '') : tx('Marque pelo menos um serviço.', 'Escolha o atendimento.');
    var ajuda = UI.$('pn-hora-ajuda');
    var g = form.servicos.length && M.dataValida(form.data) ? M.horariosLivres(db, { data: form.data, servicos: form.servicos, profissional: form.profissional, agora: agora(), porDono: true, ignorar: form.id }) : [];
    if (form.ini !== null && !g.some(function (s) { return s.ini === form.ini; })) form.ini = g.length ? g[0].ini : null;
    if (form.ini === null && g.length) form.ini = g[0].ini;
    selHora.innerHTML = g.length ? g.map(function (s) {
      var quem = form.profissional === 'qualquer' ? ' · ' + s.profissionais.map(nomeProf).join(', ') : '';
      return '<option value="' + s.ini + '"' + (s.ini === form.ini ? ' selected' : '') + '>' + M.hhmm(s.ini) + ' às ' + M.hhmm(s.fim) + esc(quem) + '</option>';
    }).join('') : '<option value="">Sem horário livre</option>';
    selHora.disabled = !g.length;
    if (ajuda) {
      var s = M.situacaoDoDia(db, { data: form.data, servicos: form.servicos, profissional: form.profissional, agora: agora(), porDono: true, ignorar: form.id });
      ajuda.textContent = !form.servicos.length ? tx('Escolha os serviços para ver os horários.', 'Escolha o atendimento para ver os horários.') : g.length ? UI.plural(g.length, 'horário livre', 'horários livres') + ' neste dia.' : (s.motivo || 'Nenhum horário livre neste dia.') + ' Escolha outra data.';
    }
  }
  function enviarForm(f) {
    var erroEl = UI.$('pn-form-erro');
    var cliente = { nome: f.elements.nome.value, whats: f.elements.whats.value, obs: f.elements.obs ? f.elements.obs.value : '' };
    var pedido = { servicos: form.servicos.slice(), profissional: form.profissional, data: form.data, ini: form.ini, cliente: cliente };
    var editando = form.id;
    if (editando) pedido.id = editando;
    return executar(editando ? 'remarcar' : 'agendar', pedido).then(function (r) {
      if (!r.ok) {
        erroEl.innerHTML = ico('alerta') + '<span>' + (r.erros.length ? r.erros : ['Não foi possível salvar.']).map(esc).join('<br>') + '</span>';
        erroEl.hidden = false;
        UI.focar(erroEl);
        atualizarForm();
        return;
      }
      var x = r.agendamento;
      avisar(editando ? 'Agendamento atualizado: ' + UI.dataMini(x.data) + ' às ' + M.hhmm(x.ini) + '.' : 'Agendamento criado: ' + UI.dataMini(x.data) + ' às ' + M.hhmm(x.ini) + ' com ' + nomeProf(x.profissional) + '.');
      form = null;
      dlg.fechar();
      if (abaAtual() === 'agenda' && ag.visao === 'dia') ag.data = x.data;
      pintar(false);
    });
  }

  // ─── Bloquear horário ─────────────────────────────────────────────────────
  function abrirBloqueio(preset) {
    preset = preset || {};
    var pro = [['', 'Todos os profissionais']].concat(profs().map(function (p) { return [p.id, p.nome]; }));
    var ini = preset.ini !== undefined && preset.ini !== '' && preset.ini !== null ? M.hhmm(Number(preset.ini)) : '';
    var fim = ini ? M.hhmm(Math.min(1440, Number(preset.ini) + 60)) : '';
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Bloquear horário</h2><p class="ag-dlg-txt">O horário bloqueado some do agendamento online. Bom para compromissos, cursos ou manutenção.</p>' +
      '<form class="pn-form" data-form="bloqueio" novalidate><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="pn-form-2">' + campo('pn-b-pro', 'Profissional', '<select id="pn-b-pro" name="profissional">' + opcoes(pro, preset.prof || '') + '</select>') +
      campo('pn-b-data', 'Data', '<input type="date" id="pn-b-data" name="data" min="' + hoje() + '" value="' + esc(preset.data && preset.data >= hoje() ? preset.data : hoje()) + '" required>') + '</div>' +
      '<div class="pn-form-2">' + campo('pn-b-ini', 'Das', '<input type="time" id="pn-b-ini" name="ini" step="900" value="' + ini + '" required>') +
      campo('pn-b-fim', 'Até', '<input type="time" id="pn-b-fim" name="fim" step="900" value="' + fim + '" required>') + '</div>' +
      campo('pn-b-motivo', 'Motivo', '<input id="pn-b-motivo" name="motivo" maxlength="80" autocomplete="off" placeholder="' + tx('Ex.: consulta médica', 'Ex.: curso') + '">', { opcional: true }) +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn btn-cor">' + ico('bloqueio') + '<span>Bloquear</span></button></div></form>');
  }
  function enviarBloqueio(f) {
    var erroEl = UI.$('pn-form-erro');
    var b = { profissional: f.elements.profissional.value || null, data: f.elements.data.value, ini: f.elements.ini.value, fim: f.elements.fim.value, motivo: f.elements.motivo.value };
    return executar('bloquear', b).then(function (r) {
      if (!r.ok) {
        erroEl.innerHTML = ico('alerta') + '<span>' + r.erros.map(esc).join('<br>') + '</span>';
        erroEl.hidden = false;
        UI.focar(erroEl);
        return;
      }
      avisar('Horário bloqueado: ' + UI.dataMini(b.data) + ', ' + M.hhmm(r.bloqueio.ini) + ' às ' + M.hhmm(r.bloqueio.fim) + '.');
      dlg.fechar();
      pintar(false);
    });
  }

  // ─── Clientes ─────────────────────────────────────────────────────────────
  function chaveCliente(c) { var w = M.normalizarWhats(c && c.whats); return w || ('nome:' + String((c && c.nome) || '').replace(/\s+/g, ' ').trim().toLowerCase()); }
  function listaClientes() {
    var termo = semAcento(buscaCliente).trim();
    var digitos = buscaCliente.replace(/\D/g, '');
    var todos = M.clientes(db);
    var l = todos.filter(function (c) { return !termo || semAcento(c.nome).indexOf(termo) >= 0 || (digitos.length >= 3 && c.whats && c.whats.indexOf(digitos) >= 0); });
    var a = agora();
    var itens = l.map(function (c) {
      var prox = c.agendamentos.filter(function (x) { return (OD ? M.vivo(x) : x.status === 'confirmado') && M.minutosAte(a, x.data, x.ini) >= 0; })[0];
      var partes = [OD ? UI.plural(c.visitas, 'atendimento', 'atendimentos') : UI.plural(c.visitas, 'visita', 'visitas')];
      if (c.ultima) partes.push('última: ' + UI.dataMini(c.ultima.data));
      if (c.faltas) partes.push(UI.plural(c.faltas, 'falta', 'faltas'));
      return '<li><button type="button" class="pn-cli" data-acao="cliente" data-chave="' + esc(c.chave) + '"><span class="ag-av ag-av-todos pn-cli-av" aria-hidden="true">' + esc(UI.iniciais(c.nome)) + '</span>' +
        '<span class="pn-cli-txt"><strong>' + esc(c.nome) + etqEx(c.exemplo, 'fictício') + '</strong><span>' + esc(c.whats ? M.formatarWhats(c.whats) : 'Sem WhatsApp') + ' · ' + esc(partes.join(' · ')) + '</span></span>' +
        (prox ? '<span class="pn-cli-prox"><small>Próximo</small>' + esc(hojeOuData(prox.data)) + ' · ' + M.hhmm(prox.ini) + '</span>' : '') + ico('proxima', 'ico pn-cli-seta') + '</button></li>';
    }).join('');
    return '<p class="pn-periodo-sub">' + esc(l.length === todos.length ? UI.plural(todos.length, tx('cliente', 'paciente'), tx('clientes', 'pacientes')) : l.length + ' de ' + todos.length + tx(' clientes', ' pacientes')) + '</p>' +
      (itens ? '<ul class="pn-clis">' + itens + '</ul>' : '<p class="ag-vazio-txt">' + tx('Nenhum cliente encontrado.', 'Nenhum paciente encontrado.') + '</p>');
  }
  TELAS.clientes = function () {
    return (OD ? cab('Pacientes', 'Pacientes', 'Montado a partir dos agendamentos: quem vem, quantas vezes e quando volta. Só nome e WhatsApp, nenhuma informação de saúde.' +
      (OFICIAL ? ' Se um paciente pedir, você pode excluir os dados dele.' : ' Na demonstração, os pacientes de exemplo são fictícios e não têm telefone.'), botaoNovo()) :
      cab('Clientes', 'Clientes', 'Montado a partir dos agendamentos: quem vem, quantas vezes e quando volta.' +
      (OFICIAL ? ' Se um cliente pedir, você pode excluir os dados dele.' : ' Na demonstração, os clientes de exemplo são fictícios e não têm telefone.'), botaoNovo())) +
      '<form class="pn-busca" role="search" data-form="busca" novalidate><label class="sr" for="pn-busca">' + tx('Buscar cliente', 'Buscar paciente') + '</label>' + ico('busca') +
      '<input type="search" id="pn-busca" placeholder="Buscar por nome ou WhatsApp" value="' + esc(buscaCliente) + '" autocomplete="off"></form>' +
      '<div id="pn-clientes-lista">' + listaClientes() + '</div>';
  };
  function abrirCliente(chave) {
    var c = M.clientes(db).filter(function (x) { return x.chave === chave; })[0];
    if (!c) { erro(tx('Cliente não encontrado.', 'Paciente não encontrado.')); return; }
    var hist = c.agendamentos.slice().sort(function (a, b) { return ordemAg(b, a); });
    var proximas = c.agendamentos.filter(function (x) { return M.vivo(x) && M.minutosAte(agora(), x.data, x.ini) >= 0; }).length;
    var gasto = c.agendamentos.filter(function (x) { return x.status === 'concluido'; }).reduce(function (s, x) { var v = M.valorNoPainel(db, x); return { v: s.v + v.v, ex: s.ex || v.exemplo }; }, { v: 0, ex: false });
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + esc(c.nome) + '</h2>' +
      '<p class="ag-dlg-txt">' + esc(c.whats ? M.formatarWhats(c.whats) : 'Sem WhatsApp') + (c.exemplo ? tx(' · cliente fictício', ' · paciente fictício') : '') + '</p>' +
      '<div class="pn-cli-nums"><p><strong>' + c.visitas + '</strong><span>' + (OD ? (c.visitas === 1 ? 'atendimento' : 'atendimentos') : (c.visitas === 1 ? 'visita' : 'visitas')) + '</span></p><p><strong>' + c.faltas + '</strong><span>' + (c.faltas === 1 ? 'falta' : 'faltas') + '</span></p>' +
      (OD ? '<p><strong>' + proximas + '</strong><span>' + (proximas === 1 ? 'agendamento futuro' : 'agendamentos futuros') + '</span></p></div>' :
        '<p><strong>' + esc(M.moeda(gasto.v)) + '</strong><span>em atendimentos' + (gasto.ex ? ' (fictício)' : '') + '</span></p></div>') +
      '<h3 class="pn-h3">Histórico</h3><ul class="pn-cli-hist">' + hist.map(function (x) {
        return '<li><button type="button" class="pn-cli-ag" data-acao="ver" data-id="' + esc(x.id) + '"><span><strong>' + esc(UI.maiuscula(UI.dataMini(x.data))) + ' · ' + M.hhmm(x.ini) + '</strong>' +
          '<span>' + esc(UI.nomesServicos(db, x.servicos)) + ' · ' + esc(nomeProf(x.profissional)) + '</span></span>' + pilulaLista(x) + '</button></li>';
      }).join('') + '</ul>' +
      '<div class="ag-dlg-acoes">' + (OFICIAL ? '<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="cliente-excluir" data-chave="' + esc(c.chave) + '">' + ico('lixo') + '<span>' + tx('Excluir dados do cliente', 'Excluir dados do paciente') + '</span></button>' : '') +
      '<button type="button" class="btn btn-linha" data-fechar>Fechar</button></div>');
  }
  /** LGPD: o cliente pediu para apagar os dados. Nome, WhatsApp e observações saem; os horários ficam como "Cliente removido". */
  function perguntarExcluirCliente(chave) {
    var c = M.clientes(db).filter(function (x) { return x.chave === chave; })[0];
    if (!c) { erro(tx('Cliente não encontrado.', 'Paciente não encontrado.')); return; }
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Excluir os dados de ' + esc(c.nome) + '?</h2>' +
      '<p class="ag-dlg-txt">' + tx('Use quando o cliente pedir. O nome, o WhatsApp e as observações saem de ', 'Use quando o paciente pedir. O nome e o WhatsApp saem de ') + esc(UI.plural(c.agendamentos.length, 'agendamento', 'agendamentos')) +
      tx('. Os horários continuam na agenda como "Cliente removido". Não dá para desfazer.', '. Os horários continuam na agenda como "Paciente removido". Não dá para desfazer.') + '</p>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Manter</button><button type="button" class="btn ag-btn-perigo-cheio" data-acao="cliente-excluir-sim" data-chave="' + esc(chave) + '">' + ico('lixo') + '<span>Sim, excluir os dados</span></button></div>');
  }
  function excluirCliente(chave) {
    return executar('cliente-excluir', { chave: chave }).then(function (r) {
      if (!r.ok) { if (UI.$('pn-form-erro')) mostrarErroForm(r.erros); else erro(r.erros.join(' ')); return; }
      dlg.fechar();
      avisar(tx('Dados do cliente excluídos. Os horários ficaram na agenda como "Cliente removido".', 'Dados do paciente excluídos. Os horários ficaram na agenda como "Paciente removido".'));
      pintar(false);
    });
  }

  // ─── Profissionais ────────────────────────────────────────────────────────
  function resumoHorario(p) {
    var f = (db.config && db.config.funcionamento) || {};
    var dias = [];
    for (var d = 0; d < 7; d++) { if ((f[d] || []).length && (p.folgas || []).indexOf(d) < 0) dias.push(d); }
    var txtDias = dias.length ? dias.map(function (d) { return M.DIAS_CURTOS[d]; }).join(', ') : 'nenhum dia';
    var proprio = p.horarios && p.horarios[dias[0]] && p.horarios[dias[0]].length ? M.hhmm(p.horarios[dias[0]][0][0]) + '–' + M.hhmm(p.horarios[dias[0]][0][1]) : tx('horário da barbearia', 'horário do consultório');
    return txtDias + ' · ' + proprio;
  }
  TELAS.profissionais = function () {
    var a = agora();
    var cards = profs(true).map(function (p) {
      var servicosP = servs(true).filter(function (s) { return M.faz(p, s); });
      var iv = (p.intervalos || [])[0];
      var futuros = (db.agendamentos || []).filter(function (x) { return x.profissional === p.id && (OD ? M.vivo(x) : x.status === 'confirmado') && M.minutosAte(a, x.data, x.ini) >= 0; }).length;
      var ferias = (p.ferias || []).filter(function (f) { return f.fim >= a.data; });
      return '<article class="pn-card pn-pro' + (p.ativo === false ? ' is-inativo' : '') + '"><header class="pn-pro-cab">' + UI.avatar(p) +
        '<div><h2 class="pn-h2">' + esc(p.nome) + etqEx(p.exemplo) + (p.ativo === false ? ' <span class="etq">inativo</span>' : '') + '</h2><p>' + esc((p.especialidades || []).join(' · ') || tx('Sem especialidades cadastradas', 'Sem áreas de atuação cadastradas')) + '</p></div></header>' +
        '<dl class="pn-pro-dl">' + (OD ? '<div><dt>CRO</dt><dd>' + esc(p.cro || 'Não informado') + '</dd></div>' : '') + '<div><dt>Atende</dt><dd>' + esc(resumoHorario(p)) + '</dd></div>' +
        '<div><dt>Intervalo</dt><dd>' + esc(iv ? (iv.nome || 'Intervalo') + ' ' + M.hhmm(M.paraMin(iv.ini)) + '–' + M.hhmm(M.paraMin(iv.fim)) : 'Sem intervalo') + '</dd></div>' +
        '<div><dt>Folga</dt><dd>' + esc((p.folgas || []).length ? p.folgas.map(function (d) { return M.DIAS[d]; }).join(', ') : 'Sem folga fixa') + '</dd></div>' +
        (ferias.length ? '<div><dt>Férias</dt><dd>' + esc(ferias.map(function (f) { return M.dataCurta(f.ini) + ' a ' + M.dataCurta(f.fim); }).join(', ')) + '</dd></div>' : '') +
        '<div><dt>' + tx('Serviços', 'Atendimentos') + '</dt><dd>' + esc(servicosP.map(function (s) { return s.nome; }).join(', ') || 'Nenhum') + '</dd></div>' +
        '<div><dt>Próximos</dt><dd>' + esc(OD ? UI.plural(futuros, 'agendamento', 'agendamentos') : UI.plural(futuros, 'agendamento confirmado', 'agendamentos confirmados')) + '</dd></div></dl>' +
        '<div class="pn-card-acoes"><button type="button" class="btn btn-linha btn-sm" data-acao="prof-editar" data-id="' + esc(p.id) + '">' + ico('editar') + '<span>Editar</span></button>' +
        '<button type="button" class="btn btn-linha btn-sm" data-acao="dia" data-data="' + a.data + '" data-prof="' + esc(p.id) + '">' + ico('calendario') + '<span>Agenda</span></button></div></article>';
    }).join('');
    return cab('Equipe', 'Profissionais', tx('Quem atende, em que horários e quais serviços faz. O agendamento online mostra para cada serviço só quem faz.', 'Quem atende, em que horários e quais atendimentos faz. O agendamento online mostra, para cada atendimento, só quem faz.'),
      '<button type="button" class="btn btn-cor" data-acao="prof-editar" data-id="">' + ico('mais') + '<span>Novo profissional</span></button>') +
      (cards ? '<div class="pn-grade-cards">' + cards + '</div>' : '<p class="ag-vazio-txt">' + tx('Nenhum profissional cadastrado ainda. Cadastre quem atende e os serviços que cada um faz', 'Nenhum profissional cadastrado ainda. Cadastre quem atende e os atendimentos que cada um faz') + (OFICIAL ? tx(': sem isso, a agenda não abre para os clientes.', ': sem isso, a agenda não abre para os pacientes.') : '.') + '</p>') +
      (OFICIAL ? '' : '<p class="ag-nota">' + ico('info') + '<span>' + tx('Os profissionais marcados como exemplo são fictícios. No painel oficial, a barbearia cadastra a própria equipe.', 'Os profissionais marcados como exemplo são fictícios. No painel oficial, o consultório cadastra a própria equipe.') + '</span></p>');
  };
  function abrirProf(id) {
    var p = id ? M.profissional(db, id) : null;
    var novo = !p;
    p = p || { nome: '', especialidades: [], cor: (profs(true).length % 6) + 1, servicos: servs().map(function (s) { return s.id; }), horarios: null, intervalos: [], folgas: [], ferias: [], ativo: true };
    var iv = (p.intervalos || [])[0];
    var diaRef = [0, 1, 2, 3, 4, 5, 6].filter(function (d) { return p.horarios && p.horarios[d] && p.horarios[d].length; })[0];
    var hp = diaRef !== undefined ? p.horarios[diaRef][0] : null;
    var cores = [1, 2, 3, 4, 5, 6].map(function (n) {
      return '<label class="pn-cor"><input type="radio" name="cor" value="' + n + '"' + (Number(p.cor) === n ? ' checked' : '') + '><span class="ag-av cor-' + n + '" aria-hidden="true">' + esc(UI.iniciais((OD ? M.semTitulo(p.nome) : p.nome) || 'A')) + '</span><span class="sr">Cor ' + n + '</span></label>';
    }).join('');
    var marcasServ = servs(true).filter(function (s) { return !(s.itens || []).length; }).map(function (s) {
      return marcar('servicos', s.id, esc(s.nome) + (s.ativo === false ? ' <small>(inativo)</small>' : ''), (p.servicos || []).indexOf(s.id) >= 0);
    }).join('');
    var folgas = [0, 1, 2, 3, 4, 5, 6].map(function (d) { return marcar('folgas', d, DIAS_TXT[d], (p.folgas || []).indexOf(d) >= 0); }).join('');
    var ferias = (p.ferias || []).map(function (f, i) { return marcar('ferias-remover', i, 'Remover férias de ' + esc(M.dataCurta(f.ini)) + ' a ' + esc(M.dataCurta(f.fim)), false); }).join('');
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (novo ? 'Novo profissional' : 'Editar ' + esc(p.nome)) + '</h2>' +
      '<form class="pn-form" data-form="prof" data-id="' + esc(id || '') + '" novalidate><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="pn-form-2">' + campo('pn-p-nome', 'Nome', '<input id="pn-p-nome" name="nome" maxlength="40" required autocomplete="off" value="' + esc(p.nome) + '">') +
      campo('pn-p-esp', tx('Especialidades', 'Áreas de atuação'), '<input id="pn-p-esp" name="especialidades" maxlength="80" autocomplete="off" placeholder="' + tx('Ex.: Degradê, Barba', 'Ex.: Clínica geral, Ortodontia') + '" value="' + esc((p.especialidades || []).join(', ')) + '">', { opcional: true }) + '</div>' +
      (OD ? campo('pn-p-cro', 'CRO', '<input id="pn-p-cro" name="cro" maxlength="24" autocomplete="off" placeholder="Ex.: SP 12345" value="' + esc(p.cro || '') + '">',
        { opcional: true, ajuda: 'A sigla do estado e o número do registro no conselho, como SP 12345.' }) : '') +
      '<fieldset class="pn-grupo"><legend>Cor do avatar</legend><div class="pn-cores">' + cores + '</div></fieldset>' +
      '<fieldset class="pn-grupo"><legend>' + tx('Serviços que faz', 'Atendimentos que faz') + '</legend><div class="pn-marcas">' + marcasServ + '</div>' + (OD ? '' : '<p class="ag-ajuda">Combos valem para quem faz todos os serviços incluídos.</p>') + '</fieldset>' +
      '<fieldset class="pn-grupo"><legend>Horário</legend>' + marcar('proprio', '1', tx('Horário diferente do da barbearia', 'Horário diferente do horário do consultório'), !!hp) +
      '<div class="pn-form-2">' + campo('pn-p-ent', 'Entra às', '<input type="time" id="pn-p-ent" name="entra" step="900" value="' + (hp ? M.hhmm(hp[0]) : '') + '">') +
      campo('pn-p-sai', 'Sai às', '<input type="time" id="pn-p-sai" name="sai" step="900" value="' + (hp ? M.hhmm(hp[1]) : '') + '">') + '</div>' +
      '<div class="pn-form-2">' + campo('pn-p-ai', 'Intervalo (almoço) das', '<input type="time" id="pn-p-ai" name="almocoIni" step="900" value="' + (iv ? M.hhmm(M.paraMin(iv.ini)) : '') + '">', { opcional: true }) +
      campo('pn-p-af', 'até', '<input type="time" id="pn-p-af" name="almocoFim" step="900" value="' + (iv ? M.hhmm(M.paraMin(iv.fim)) : '') + '">', { opcional: true }) + '</div></fieldset>' +
      '<fieldset class="pn-grupo"><legend>Folga fixa</legend><div class="pn-marcas pn-marcas-dias">' + folgas + '</div></fieldset>' +
      '<fieldset class="pn-grupo"><legend>Férias</legend>' + (ferias ? '<div class="pn-marcas">' + ferias + '</div>' : '') +
      '<div class="pn-form-2">' + campo('pn-p-fi', 'De', '<input type="date" id="pn-p-fi" name="feriasIni">', { opcional: true }) + campo('pn-p-ff', 'Até', '<input type="date" id="pn-p-ff" name="feriasFim">', { opcional: true }) + '</div></fieldset>' +
      marcar('ativo', '1', 'Ativo: aparece no agendamento online', p.ativo !== false) +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar</span></button></div></form>');
  }
  function valoresMarcados(f, nome) { return UI.todos('input[name="' + nome + '"]:checked', f).map(function (i) { return i.value; }); }
  function mostrarErroForm(lista) {
    var el = UI.$('pn-form-erro');
    if (!el) return;
    el.innerHTML = ico('alerta') + '<span>' + lista.map(esc).join('<br>') + '</span>';
    el.hidden = false;
    UI.focar(el);
  }
  function enviarProf(f) {
    var id = f.getAttribute('data-id');
    var d = {
      id: id || '', nome: f.elements.nome.value, especialidades: f.elements.especialidades.value, cro: f.elements.cro ? f.elements.cro.value : '',
      cor: (f.querySelector('input[name="cor"]:checked') || {}).value, servicos: valoresMarcados(f, 'servicos'),
      proprio: f.elements.proprio.checked, entra: f.elements.entra.value, sai: f.elements.sai.value,
      almocoIni: f.elements.almocoIni.value, almocoFim: f.elements.almocoFim.value,
      folgas: valoresMarcados(f, 'folgas').map(Number), feriasRemover: valoresMarcados(f, 'ferias-remover').map(Number),
      feriasIni: f.elements.feriasIni.value, feriasFim: f.elements.feriasFim.value, ativo: f.elements.ativo.checked
    };
    return executar('profissional', d).then(function (r) {
      if (!r.ok) return mostrarErroForm(r.erros);
      avisar(id ? 'Profissional atualizado.' : 'Profissional cadastrado.');
      if (r.aviso) erro(r.aviso);
      dlg.fechar();
      pintar(false);
    });
  }

  // ─── Serviços ─────────────────────────────────────────────────────────────
  TELAS.servicos = function () {
    var cats = [];
    var semCat = tx('Serviços', 'Atendimentos');
    servs(true).forEach(function (s) { var c = s.categoria || semCat; if (cats.indexOf(c) < 0) cats.push(c); });
    var grupos = cats.map(function (cat) {
      var itens = servs(true).filter(function (s) { return (s.categoria || semCat) === cat; }).map(function (s) {
        var quem = profs().filter(function (p) { return M.faz(p, s); }).map(function (p) { return p.nome; });
        var preco = UI.temPreco(s) ? '<strong>' + esc(M.moeda(Number(s.preco))) + '</strong>' : '<span class="pn-sem-preco">Sem preço: o cliente vê "valor definido pela barbearia"</span>';
        return '<li class="pn-serv' + (s.ativo === false ? ' is-inativo' : '') + '"><span class="ag-op-ico" aria-hidden="true">' + ico(s.icone || tx('tesoura', 'dente')) + '</span>' +
          '<div class="pn-serv-txt"><h3 class="pn-h3">' + esc(s.nome) + etqEx(s.exemplo) + etqRevisar(s) + (s.ativo === false && !(OFICIAL && s.revisar) ? ' <span class="etq">inativo</span>' : '') + '</h3>' +
          (s.descricao ? '<p>' + esc(s.descricao) + '</p>' : '') + ((s.itens || []).length ? '<p class="ag-op-inclui">Combo: inclui ' + esc(UI.nomesServicos(db, s.itens)) + '</p>' : '') +
          '<p class="pn-serv-meta"><span>' + ico('relogio') + esc(M.textoDuracao(s.duracao)) + '</span>' + (OD ? seloConfirmacao(s) : '<span>' + preco + '</span>' +
          (!UI.temPreco(s) && s.precoExemplo ? '<span>Painel: ' + esc(M.moeda(s.precoExemplo)) + ' (fictício)</span>' : '')) + '</p>' +
          '<p class="pn-serv-quem">' + ico('pessoas') + '<span>' + esc(quem.length ? quem.join(', ') : tx('Nenhum profissional ativo faz este serviço', 'Nenhum profissional ativo faz este atendimento')) + '</span></p></div>' +
          '<button type="button" class="btn btn-linha btn-sm" data-acao="serv-editar" data-id="' + esc(s.id) + '">' + ico('editar') + '<span>Editar</span></button></li>';
      }).join('');
      return '<section class="pn-card"><h2 class="pn-h2">' + esc(cat) + '</h2><ul class="pn-servs">' + itens + '</ul></section>';
    }).join('');
    if (OD) {
      return cab('Catálogo', 'Atendimentos', 'Nome, duração e confirmação de cada atendimento. "Confirmação na hora": o horário já fica confirmado quando o paciente agenda. "O consultório confirma": o pedido chega como solicitação, e você confirma ou recusa no Início.',
        '<button type="button" class="btn btn-cor" data-acao="serv-editar" data-id="">' + ico('mais') + '<span>Novo atendimento</span></button>') +
        (OFICIAL && servs(true).some(function (s) { return s.revisar; }) ? '<p class="of-aviso">' + ico('info') + '<span>Os atendimentos marcados "a revisar" vieram do site e estão desligados. Abra cada um, confira a duração e o tipo de confirmação, deixe "Ativo" marcado e salve para ele aparecer no agendamento online. O que o consultório não faz pode ficar desligado.</span></p>' : '') +
        (grupos ? '<div class="pn-servicos">' + grupos + '</div>' : '<p class="ag-vazio-txt">Nenhum atendimento cadastrado ainda.</p>') +
        (OFICIAL ? '' : '<p class="ag-nota">' + ico('info') + '<span>Os atendimentos marcados como exemplo e as durações são fictícios. Na versão oficial, o consultório confere cada um (duração e tipo de confirmação) antes de abrir a agenda.</span></p>');
    }
    return cab('Catálogo', 'Serviços', 'Nome, tempo e preço de cada serviço. O preço que você digitar aqui aparece no agendamento online; sem preço, o cliente vê "valor definido pela barbearia".',
      '<button type="button" class="btn btn-cor" data-acao="serv-editar" data-id="">' + ico('mais') + '<span>Novo serviço</span></button>' +
      '<button type="button" class="btn btn-linha" data-acao="serv-editar" data-id="" data-combo="1">' + ico('mais') + '<span>Novo combo</span></button>') +
      (OFICIAL && servs(true).some(function (s) { return s.revisar; }) ? '<p class="of-aviso">' + ico('info') + '<span>Os serviços marcados "a revisar" vieram do site e estão desligados. Abra cada um, confira a duração e o preço, deixe "Ativo" marcado e salve para ele aparecer no agendamento online. O que a barbearia não faz pode ficar desligado.</span></p>' : '') +
      (grupos ? '<div class="pn-servicos">' + grupos + '</div>' : '<p class="ag-vazio-txt">Nenhum serviço cadastrado ainda.</p>');
  };
  function abrirServ(id, combo) {
    var s = id ? M.servico(db, id) : null;
    var novo = !s;
    s = s || { nome: '', descricao: '', categoria: combo ? 'Combos' : '', duracao: combo ? 60 : 30, preco: null, itens: [], ativo: true };
    var ehCombo = !OD && (combo || (s.itens || []).length > 0);
    var duracoes = [];
    for (var m = 5; m <= 240; m += 5) duracoes.push([m, M.textoDuracao(m)]);
    if (duracoes.every(function (d) { return d[0] !== Number(s.duracao); })) duracoes.push([Number(s.duracao), M.textoDuracao(s.duracao)]);
    var cats = [];
    servs(true).forEach(function (x) { if (x.categoria && cats.indexOf(x.categoria) < 0) cats.push(x.categoria); });
    var simples = servs(true).filter(function (x) { return !(x.itens || []).length && x.id !== id; });
    var quem = profs(true).map(function (p) { return marcar('profs', p.id, esc(p.nome), novo ? !ehCombo : (p.servicos || []).indexOf(s.id) >= 0); }).join('');
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + (novo ? (ehCombo ? 'Novo combo' : tx('Novo serviço', 'Novo atendimento')) : 'Editar ' + esc(s.nome)) + '</h2>' +
      '<form class="pn-form" data-form="serv" data-id="' + esc(id || '') + '" novalidate><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      campo('pn-s-nome', 'Nome', '<input id="pn-s-nome" name="nome" maxlength="60" required autocomplete="off" value="' + esc(s.nome) + '">') +
      campo('pn-s-desc', 'Descrição', '<textarea id="pn-s-desc" name="descricao" rows="2" maxlength="160">' + esc(s.descricao || '') + '</textarea>', { opcional: true }) +
      '<div class="pn-form-2">' + campo('pn-s-cat', 'Categoria', '<input id="pn-s-cat" name="categoria" maxlength="30" list="pn-s-cats" autocomplete="off" value="' + esc(s.categoria || '') + '"><datalist id="pn-s-cats">' + cats.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>', { opcional: true }) +
      campo('pn-s-dur', 'Duração', '<select id="pn-s-dur" name="duracao">' + opcoes(duracoes, Number(s.duracao)) + '</select>') + '</div>' +
      (OD ? '<fieldset class="pn-grupo"><legend>Confirmação</legend><div class="pn-marcas pn-marcas-col">' +
        radio('confirmacao', 'automatica', '<strong>Confirmação na hora</strong><small>O horário já fica confirmado quando o paciente agenda.</small>', s.confirmacao !== 'consultorio') +
        radio('confirmacao', 'consultorio', '<strong>O consultório confirma</strong><small>O pedido chega como solicitação, para você confirmar ou recusar.</small>', s.confirmacao === 'consultorio') + '</div></fieldset>' :
      campo('pn-s-preco', 'Preço', '<input id="pn-s-preco" name="preco" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="Ex.: 45,00" value="' + (UI.temPreco(s) ? esc(String(s.preco).replace('.', ',')) : '') + '">',
        { opcional: true, ajuda: 'Com preço, o cliente vê o valor no agendamento. Vazio: "valor definido pela barbearia".' })) +
      (ehCombo ? '<fieldset class="pn-grupo"><legend>O combo inclui</legend><div class="pn-marcas">' + simples.map(function (x) { return marcar('itens', x.id, esc(x.nome) + ' <small>' + esc(M.textoDuracao(x.duracao)) + '</small>', (s.itens || []).indexOf(x.id) >= 0); }).join('') + '</div>' +
        '<p class="ag-ajuda">Quem faz todos os serviços incluídos também faz o combo.</p></fieldset>' :
        '<fieldset class="pn-grupo"><legend>Quem faz</legend><div class="pn-marcas">' + quem + '</div></fieldset>') +
      // Versão oficial: o serviço "a revisar" (veio do site, desligado) abre com "Ativo" marcado: conferir e salvar liga
      (OFICIAL && s.revisar ? '<p class="of-aviso">' + ico('info') + '<span>' + tx('Veio do site e está desligado. Confira a duração e o preço: ao salvar com "Ativo" marcado, ele aparece no agendamento online.',
        'Veio do site e está desligado. Confira a duração e o tipo de confirmação: ao salvar com "Ativo" marcado, ele aparece no agendamento online.') + '</span></p>' : '') +
      marcar('ativo', '1', 'Ativo: aparece no agendamento online', s.ativo !== false || Boolean(OFICIAL && s.revisar)) +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar</span></button></div></form>');
    var f = document.querySelector('form[data-form="serv"]');
    if (f) f.setAttribute('data-combo', ehCombo ? '1' : '');
  }
  function enviarServ(f) {
    var id = f.getAttribute('data-id');
    var d = {
      id: id || '', combo: f.getAttribute('data-combo') === '1', nome: f.elements.nome.value, descricao: f.elements.descricao.value,
      categoria: f.elements.categoria.value, duracao: f.elements.duracao.value, preco: f.elements.preco ? f.elements.preco.value : '',
      itens: valoresMarcados(f, 'itens'), profs: valoresMarcados(f, 'profs'), ativo: f.elements.ativo.checked
    };
    if (OD) d.confirmacao = (f.querySelector('input[name="confirmacao"]:checked') || {}).value || 'automatica';
    return executar('servico', d).then(function (r) {
      if (!r.ok) return mostrarErroForm(r.erros);
      avisar(id ? tx('Serviço atualizado.', 'Atendimento atualizado.') + ' O agendamento online já mostra a mudança.' : tx('Serviço cadastrado.', 'Atendimento cadastrado.') + ' Ele já aparece no agendamento online.');
      dlg.fechar();
      pintar(false);
    });
  }

  // ─── Funcionamento ────────────────────────────────────────────────────────
  function linhaDiaSemana(d) {
    var f = M.normalizar(((db.config && db.config.funcionamento) || {})[d] || []);
    var aberto = f.length > 0;
    var abreEm = aberto ? M.hhmm(f[0][0]) : '';
    var fecha = aberto ? M.hhmm(f[f.length - 1][1]) : '';
    var pausa = f.length > 1 ? [M.hhmm(f[0][1]), M.hhmm(f[1][0])] : ['', ''];
    return '<div class="pn-dia-sem" role="group" aria-labelledby="pn-dn-' + d + '"><p class="pn-dia-nome" id="pn-dn-' + d + '">' + DIAS_TXT[d] + '</p>' + marcar('aberto-' + d, '1', 'Aberto', aberto) +
      '<div class="pn-horas">' + campo('pn-h-a' + d, 'Abre', '<input type="time" id="pn-h-a' + d + '" name="abre-' + d + '" step="900" value="' + abreEm + '">') +
      campo('pn-h-f' + d, 'Fecha', '<input type="time" id="pn-h-f' + d + '" name="fecha-' + d + '" step="900" value="' + fecha + '">') +
      campo('pn-h-pi' + d, 'Pausa das', '<input type="time" id="pn-h-pi' + d + '" name="pausaIni-' + d + '" step="900" value="' + pausa[0] + '">', { opcional: true }) +
      campo('pn-h-pf' + d, 'até', '<input type="time" id="pn-h-pf' + d + '" name="pausaFim-' + d + '" step="900" value="' + pausa[1] + '">', { opcional: true }) + '</div></div>';
  }
  TELAS.funcionamento = function () {
    var c = db.config;
    var a = agora();
    var ordemDias = [1, 2, 3, 4, 5, 6, 0];
    var regras = '<div class="pn-regras">' +
      campo('pn-r-int', 'Intervalo entre atendimentos', '<select id="pn-r-int" name="intervaloMin">' + opcoes([[0, 'Sem intervalo'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min']], Number(c.intervaloMin) || 0) + '</select>') +
      campo('pn-r-passo', 'Horários de quanto em quanto tempo', '<select id="pn-r-passo" name="passoMin">' + opcoes([[10, 'A cada 10 min'], [15, 'A cada 15 min'], [20, 'A cada 20 min'], [30, 'A cada 30 min'], [60, 'A cada 1h']], Number(c.passoMin) || 15) + '</select>') +
      campo('pn-r-ant', 'Antecedência mínima', '<select id="pn-r-ant" name="antecedenciaMin">' + opcoes([[0, 'Sem antecedência'], [30, '30 min'], [60, '1 hora'], [120, '2 horas'], [180, '3 horas'], [720, '12 horas'], [1440, '1 dia']], Number(c.antecedenciaMin) || 0) + '</select>') +
      campo('pn-r-hor', 'Agenda aberta para os próximos', '<select id="pn-r-hor" name="horizonteDias">' + opcoes([[7, '7 dias'], [15, '15 dias'], [30, '30 dias'], [60, '60 dias'], [90, '90 dias']], Number(c.horizonteDias) || 30) + '</select>') +
      campo('pn-r-can', 'Cancelar ou remarcar pelo site até', '<select id="pn-r-can" name="cancelamentoHoras">' + opcoes([[0, 'A qualquer momento antes'], [1, '1 hora antes'], [2, '2 horas antes'], [3, '3 horas antes'], [6, '6 horas antes'], [12, '12 horas antes'], [24, '24 horas antes']], Number(c.cancelamentoHoras) || 0) + '</select>') +
      '</div>' + (OD ? '' : marcar('multiplos', '1', 'O cliente pode escolher mais de um serviço no mesmo agendamento', c.multiplos !== false)) +
      marcar('clienteCancela', '1', tx('O cliente pode cancelar pelo site', 'O paciente pode cancelar pelo site'), c.clienteCancela !== false) +
      marcar('clienteRemarca', '1', tx('O cliente pode remarcar pelo site', 'O paciente pode remarcar pelo site'), c.clienteRemarca !== false);
    var feriados = (c.feriados || []).filter(function (f) { return f.data >= a.data; }).sort(function (x, y) { return x.data < y.data ? -1 : 1; });
    var especiais = (c.especiais || []).filter(function (e) { return e.data >= a.data; }).sort(function (x, y) { return x.data < y.data ? -1 : 1; });
    var bloqueios = (c.bloqueios || []).filter(function (b) { return b.data >= a.data; }).sort(function (x, y) { return x.data === y.data ? M.paraMin(x.ini) - M.paraMin(y.ini) : (x.data < y.data ? -1 : 1); });
    var lista = function (itens, vazio) { return itens.length ? '<ul class="pn-datas">' + itens.join('') + '</ul>' : '<p class="ag-vazio-txt">' + vazio + '</p>'; };
    var listaFer = lista(feriados.slice(0, 8).map(function (f) {
      return '<li><span><strong>' + esc(UI.maiuscula(UI.dataMini(f.data))) + '</strong> ' + esc(f.nome) + (f.nacional === false ? '' : '') + '</span><button type="button" class="pn-ln-acao" data-acao="feriado-remover" data-data="' + f.data + '" aria-label="' + esc('Remover ' + f.nome + ' (' + UI.dataMini(f.data) + ')') + '">' + ico('lixo') + '<span>Remover</span></button></li>';
    }), 'Nenhum feriado cadastrado.') + (feriados.length > 8 ? '<p class="pn-card-sub">E mais ' + UI.plural(feriados.length - 8, 'feriado cadastrado', 'feriados cadastrados') + ' depois desses.</p>' : '');
    var listaEsp = lista(especiais.map(function (e) {
      var horas = M.normalizar(e.faixas).map(function (f) { return M.hhmm(f[0]) + '–' + M.hhmm(f[1]); }).join(', ') || 'fechado';
      return '<li><span><strong>' + esc(UI.maiuscula(UI.dataMini(e.data))) + '</strong> ' + esc((e.nome || 'Data especial') + ' · ' + horas) + '</span><button type="button" class="pn-ln-acao" data-acao="especial-remover" data-data="' + e.data + '" aria-label="' + esc('Remover a data especial de ' + UI.dataMini(e.data)) + '">' + ico('lixo') + '<span>Remover</span></button></li>';
    }), 'Nenhuma data especial.');
    var listaBl = lista(bloqueios.map(function (b) {
      return '<li><span><strong>' + esc(UI.maiuscula(UI.dataMini(b.data))) + '</strong> ' + esc(M.hhmm(M.paraMin(b.ini)) + '–' + M.hhmm(M.paraMin(b.fim)) + ' · ' + (b.profissional ? nomeProf(b.profissional) : 'todos') + (b.motivo ? ' · ' + b.motivo : '')) + '</span>' +
        '<button type="button" class="pn-ln-acao" data-acao="desbloquear" data-id="' + esc(b.id) + '" aria-label="' + esc('Remover o bloqueio de ' + UI.dataMini(b.data)) + '">' + ico('lixo') + '<span>Remover</span></button></li>';
    }), 'Nenhum horário bloqueado.');
    var algumDia = [0, 1, 2, 3, 4, 5, 6].some(function (k) { return M.normalizar((c.funcionamento || {})[k]).length; });
    var subFunc = OFICIAL ?
      (c.horarioConfirmado === false ? (algumDia ? ' O horário abaixo veio do Google: confira, ajuste o que mudou e salve para confirmar.' : ' Preencha o horário de atendimento de cada dia e salve.') : '') :
      (db.exemplo && db.exemplo.horario ? ' O horário abaixo é um exemplo: a empresa não tem horário no Google.' : tx(' O horário veio do Google da barbearia; ajuste se mudou.', ' O horário veio do Google do consultório; ajuste se mudou.'));
    return cab('Configurações', 'Funcionamento', 'Horário de cada dia, regras do agendamento online, feriados e datas especiais.' + subFunc) +
      '<form class="pn-card pn-form" data-form="funcionamento" novalidate><h2 class="pn-h2">Horário de atendimento</h2><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="pn-dias-sem">' + ordemDias.map(linhaDiaSemana).join('') + '</div>' +
      '<h2 class="pn-h2 pn-h2-meio">Regras do agendamento online</h2>' + regras +
      '<div class="pn-form-fim"><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Salvar funcionamento</span></button></div></form>' +
      '<div class="pn-func-listas">' +
      '<section class="pn-card"><h2 class="pn-h2">Feriados</h2><p class="pn-card-sub">Fechado nesses dias. Os nacionais já vêm cadastrados; ' + tx('remova se a barbearia abrir.', 'remova se o consultório atender.') + '</p>' + listaFer +
      '<form class="pn-form pn-form-linha" data-form="feriado" novalidate>' + campo('pn-fe-data', 'Data', '<input type="date" id="pn-fe-data" name="data" min="' + a.data + '" required>') +
      campo('pn-fe-nome', 'Nome', '<input id="pn-fe-nome" name="nome" maxlength="50" autocomplete="off" placeholder="Ex.: aniversário da cidade" required>') +
      '<button type="submit" class="btn btn-linha">' + ico('mais') + '<span>Adicionar</span></button></form></section>' +
      '<section class="pn-card"><h2 class="pn-h2">Datas especiais</h2><p class="pn-card-sub">Um dia com horário diferente (ou fechado), como véspera de feriado.</p>' + listaEsp +
      '<form class="pn-form" data-form="especial" novalidate>' + campo('pn-es-data', 'Data', '<input type="date" id="pn-es-data" name="data" min="' + a.data + '" required>') +
      campo('pn-es-nome', 'Nome', '<input id="pn-es-nome" name="nome" maxlength="50" autocomplete="off" placeholder="Ex.: véspera de Natal">', { opcional: true }) +
      marcar('fechado', '1', 'Fechado o dia todo', false) +
      '<div class="pn-form-2">' + campo('pn-es-a', 'Abre', '<input type="time" id="pn-es-a" name="abre" step="900">') + campo('pn-es-f', 'Fecha', '<input type="time" id="pn-es-f" name="fecha" step="900">') + '</div>' +
      '<button type="submit" class="btn btn-linha">' + ico('mais') + '<span>Adicionar data especial</span></button></form></section>' +
      '<section class="pn-card"><h2 class="pn-h2">Horários bloqueados</h2><p class="pn-card-sub">Compromissos e pausas que tiram o horário do agendamento online.</p>' + listaBl +
      '<button type="button" class="btn btn-linha" data-acao="bloquear">' + ico('bloqueio') + '<span>Bloquear horário</span></button></section></div>';
  };
  function enviarFuncionamento(f) {
    var d = { dias: {}, multiplos: f.elements.multiplos ? f.elements.multiplos.checked : false };
    for (var k = 0; k < 7; k++) {
      d.dias[k] = { aberto: f.elements['aberto-' + k].checked, abre: f.elements['abre-' + k].value, fecha: f.elements['fecha-' + k].value,
        pausaIni: f.elements['pausaIni-' + k].value, pausaFim: f.elements['pausaFim-' + k].value };
    }
    ['intervaloMin', 'passoMin', 'antecedenciaMin', 'horizonteDias', 'cancelamentoHoras'].forEach(function (c) { d[c] = f.elements[c].value; });
    ['clienteCancela', 'clienteRemarca'].forEach(function (c) { if (f.elements[c]) d[c] = f.elements[c].checked; });
    return executar('funcionamento', d).then(function (r) {
      if (!r.ok) return mostrarErroForm(r.erros);
      avisar('Funcionamento salvo. O agendamento online já segue o novo horário.');
      pintar(false);
    });
  }
  function enviarFeriado(f) {
    var data = f.elements.data.value;
    return executar('feriado', { data: data, nome: f.elements.nome.value }).then(function (r) {
      if (!r.ok) return erro(r.erros.join(' '));
      avisar('Feriado adicionado: ' + UI.dataMini(data) + '.');
      if (r.aviso) erro(r.aviso);
      pintar(false);
    });
  }
  function enviarEspecial(f) {
    var data = f.elements.data.value;
    var d = { data: data, nome: f.elements.nome.value, fechado: f.elements.fechado.checked, abre: f.elements.abre.value, fecha: f.elements.fecha.value };
    return executar('especial', d).then(function (r) {
      if (!r.ok) return erro(r.erros.join(' '));
      avisar('Data especial salva: ' + UI.dataMini(data) + '.');
      pintar(false);
    });
  }

  // ─── Depois de montar cada tela ───────────────────────────────────────────
  function depois(id) {
    UI.todos('[data-v]', raiz).forEach(function (el) { el.style.setProperty('--v', el.getAttribute('data-v')); });
    if (id === 'inicio') ligarDicas();
  }
  /** Dica (tooltip) das colunas do gráfico: no mouse e no foco do teclado; a tabela tem os mesmos números. */
  function ligarDicas() {
    var caixa = raiz.querySelector('.pn-colunas-caixa');
    var dica = raiz.querySelector('.pn-dica');
    if (!caixa || !dica) return;
    var mostrar = function (b) {
      var partes = String(b.getAttribute('data-dica') || '').split('|');
      dica.textContent = '';
      partes.forEach(function (t, i) {
        var el = document.createElement(i === 0 ? 'strong' : 'span');
        el.textContent = t;
        dica.appendChild(el);
      });
      dica.hidden = false;
      var rb = b.getBoundingClientRect(), rc = caixa.getBoundingClientRect();
      var w = dica.offsetWidth;
      var x = rb.left - rc.left + rb.width / 2;
      x = Math.max(w / 2, Math.min(rc.width - w / 2, x));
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

  // ─── Ações ────────────────────────────────────────────────────────────────
  function restaurarPerguntar() {
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Restaurar o exemplo?</h2>' +
      '<p class="ag-dlg-txt">Apaga o que foi feito neste aparelho (' + tx('agendamentos de teste, preços, profissionais e horários', 'agendamentos de teste, atendimentos, profissionais e horários') + ') e volta aos dados fictícios de hoje.</p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Manter como está</button><button type="button" class="btn btn-cor" data-acao="restaurar-sim">' + ico('refazer') + '<span>Restaurar</span></button></div>');
  }
  // ─── Versão oficial: abrir e fechar a agenda, trocar a senha ──────────────
  function mudarAgenda(abrir) {
    return executar(abrir ? 'agenda-abrir' : 'agenda-fechar', {}).then(function (r) {
      if (!r.ok) { if (dlg.aberta() && UI.$('pn-form-erro')) mostrarErroForm(r.erros); else erro(r.erros.join(' ')); pintar(false); return; }
      dlg.fechar();
      avisar(abrir ? tx('Agenda aberta: os clientes já podem agendar pelo site.', 'Agenda aberta: os pacientes já podem agendar pelo site.') :
        tx('Agenda fechada: os clientes não agendam mais pelo site.', 'Agenda fechada: os pacientes não agendam mais pelo site.') + ' Os agendamentos feitos continuam valendo.');
      pintar(false);
    });
  }
  function perguntarFecharAgenda() {
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">' + tx('Fechar a agenda para clientes?', 'Fechar a agenda para pacientes?') + '</h2>' +
      '<p class="ag-dlg-txt">' + tx('Os clientes', 'Os pacientes') + ' deixam de agendar pelo site até você abrir de novo. Os agendamentos já feitos continuam valendo, e você segue usando o painel normalmente.</p>' +
      '<div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Manter aberta</button><button type="button" class="btn ag-btn-perigo-cheio" data-acao="agenda-fechar-sim">' + ico('cadeado') + '<span>Sim, fechar</span></button></div>');
  }
  function abrirSenha() {
    var conta = (loja.conta && loja.conta()) || {};
    abrirJanela('<h2 class="ag-dlg-tit" id="pn-dialogo-tit">Trocar a senha do painel</h2>' +
      (conta.senhaInicial ? '<p class="of-aviso">' + ico('info') + '<span>Você ainda usa a senha que a GBL passou. Troque por uma que só você saiba.</span></p>' : '') +
      '<form class="pn-form" data-form="senha" novalidate><div class="ag-alerta" id="pn-form-erro" role="alert" hidden></div>' +
      '<input type="text" class="sr" name="usuario" autocomplete="username" value="' + esc(db.slug || '') + '" tabindex="-1" aria-hidden="true" readonly>' +
      campo('pn-se-atual', 'Senha atual', '<input type="password" id="pn-se-atual" name="atual" autocomplete="current-password" maxlength="200" required>') +
      campo('pn-se-nova', 'Nova senha', '<input type="password" id="pn-se-nova" name="nova" autocomplete="new-password" minlength="10" maxlength="200" required aria-describedby="pn-se-ajuda">', { ajuda: '<span id="pn-se-ajuda">Pelo menos 10 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.</span>' }) +
      campo('pn-se-conf', 'Repita a nova senha', '<input type="password" id="pn-se-conf" name="confirma" autocomplete="new-password" maxlength="200" required>') +
      marcar('mostrar', '1', 'Mostrar as senhas', false) +
      '<p class="ag-nota">' + ico('cadeado') + '<span>Os outros aparelhos saem do painel e vão precisar da senha nova. Este continua dentro.</span></p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Voltar</button><button type="submit" class="btn btn-cor">' + ico('check') + '<span>Trocar senha</span></button></div></form>');
  }
  function enviarSenha(f) {
    var atual = f.elements.atual.value, nova = f.elements.nova.value, conf = f.elements.confirma.value;
    if (!atual || !nova) { mostrarErroForm(['Preencha a senha atual e a nova.']); return Promise.resolve(); }
    if (nova.length < 10) { mostrarErroForm(['A nova senha precisa ter pelo menos 10 caracteres.']); return Promise.resolve(); }
    if (nova !== conf) { mostrarErroForm(['As duas senhas novas não são iguais.']); return Promise.resolve(); }
    return loja.trocarSenha(atual, nova).then(function (r) {
      if (!r.ok) return mostrarErroForm(r.erros && r.erros.length ? r.erros : ['Não foi possível trocar a senha.']);
      var conta = loja.conta && loja.conta();
      if (conta) conta.senhaInicial = false;
      dlg.fechar();
      avisar('Senha trocada. Os outros aparelhos saíram do painel.');
      pintar(false);
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-acao]');
    if (!b) {
      if (e.target.closest('#pn-restaurar')) restaurarPerguntar();
      if (OFICIAL && SESSAO === 'dono' && e.target.closest('#pn-senha')) { if (dlg.aberta()) dlg.fechar(); abrirSenha(); }
      return;
    }
    var acao = b.getAttribute('data-acao');
    var id = b.getAttribute('data-id');
    var preset = { prof: b.getAttribute('data-prof') || '', data: b.getAttribute('data-data') || '', ini: b.getAttribute('data-ini') };
    if (acao === 'novo') { if (dlg.aberta()) dlg.fechar(); return abrirForm(null, preset); }
    if (acao === 'bloquear') { if (dlg.aberta()) dlg.fechar(); return abrirBloqueio(preset); }
    if (acao === 'ver') { if (dlg.aberta()) dlg.fechar(); return abrirDetalhe(id); }
    if (acao === 'editar') { dlg.fechar(); return abrirForm(id); }
    if (acao === 'status') return mudarStatus(id, b.getAttribute('data-status'));
    if (acao === 'cancelar') { dlg.fechar(); return perguntarCancelar(id); }
    if (OD && acao === 'confirmar') return confirmarSolicitacao(id);
    if (OD && acao === 'recusar') { if (dlg.aberta()) dlg.fechar(); return perguntarRecusar(id); }
    if (OD && acao === 'avisar-demo') { var nd = UI.$('pn-msg-demo'); if (nd) { nd.hidden = false; UI.anunciar(anuncio, nd.textContent); } return; }
    if (acao === 'cliente') { dlg.fechar(); return abrirCliente(b.getAttribute('data-chave')); }
    if (acao === 'desbloquear') {
      return executar('desbloquear', { id: id }).then(function (r) { if (r.ok) { avisar('Horário desbloqueado.'); pintar(false); } else if (r.erros.length) erro(r.erros.join(' ')); });
    }
    if (acao === 'visao') { ag.visao = b.getAttribute('data-v'); guardarPrefs(); pintar(false); UI.anunciar(anuncio, 'Visualização: ' + b.textContent + '. ' + periodo()); return; }
    if (acao === 'navegar') return navegar(Number(b.getAttribute('data-d')));
    if (acao === 'dia') {
      if (b.getAttribute('data-prof')) { ag.prof = b.getAttribute('data-prof'); }
      return irParaDia(b.getAttribute('data-data'));
    }
    if (acao === 'prof-editar') return abrirProf(id);
    if (acao === 'serv-editar') return abrirServ(id, b.getAttribute('data-combo') === '1');
    if (acao === 'feriado-remover' || acao === 'especial-remover') {
      return executar(acao, { data: b.getAttribute('data-data') }).then(function (r) {
        if (!r.ok) return erro(r.erros.join(' '));
        avisar(acao === 'feriado-remover' ? 'Feriado removido: o dia segue o horário normal.' : 'Data especial removida.');
        pintar(false);
      });
    }
    if (OFICIAL && acao === 'agenda-abrir') return mudarAgenda(true);
    if (OFICIAL && acao === 'agenda-fechar') return perguntarFecharAgenda();
    if (OFICIAL && acao === 'agenda-fechar-sim') return mudarAgenda(false);
    if (OFICIAL && acao === 'cliente-excluir') { dlg.fechar(); return perguntarExcluirCliente(b.getAttribute('data-chave')); }
    if (OFICIAL && acao === 'cliente-excluir-sim') return excluirCliente(b.getAttribute('data-chave'));
    if (acao === 'restaurar-sim') {
      db = loja.restaurar(); // volta a ser o exemplo do dia (sem marcar como mudado pelo dono)
      ag.data = null;
      dlg.fechar();
      avisar('Exemplo restaurado.');
      pintar(true);
    }
  });
  function cancelarAgendamento(f) {
    return executar('cancelar', { id: f.getAttribute('data-id'), motivo: f.elements.motivo.value }).then(function (r) {
      dlg.fechar();
      if (!r.ok) return erro(r.erros.join(' '));
      avisar('Agendamento cancelado. O horário ficou livre.');
      pintar(false);
      if (OD && r.agendamento) abrirAvisoPaciente(r.agendamento, 'cancelado');
    });
  }
  var ENVIOS = { agendamento: enviarForm, bloqueio: enviarBloqueio, prof: enviarProf, serv: enviarServ, funcionamento: enviarFuncionamento, feriado: enviarFeriado, especial: enviarEspecial, cancelar: cancelarAgendamento };
  if (OFICIAL && SESSAO === 'dono') ENVIOS.senha = enviarSenha;
  if (OD) ENVIOS.recusar = recusarSolicitacao;
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    var enviar = ENVIOS[f.getAttribute('data-form')];
    if (!enviar) return;
    var p = enviar(f);
    // Enquanto a mudança não volta (versão oficial: o servidor grava antes), o botão fica esperando
    var botao = f.querySelector('button[type="submit"]');
    if (!p || !botao || !loja.oficial) return;
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    var fim = function () { botao.disabled = false; botao.removeAttribute('aria-busy'); };
    p.then(fim, fim);
  });
  function limparErroForm(t) {
    var el = UI.$('pn-form-erro');
    if (el && !el.hidden && t.closest && t.closest('#pn-dialogo form, form[data-form="funcionamento"]')) el.hidden = true;
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    limparErroForm(t);
    if (t.matches('[data-filtro]')) { ag[t.getAttribute('data-filtro')] = t.value; guardarPrefs(); pintar(false); return; }
    if (t.name === 'mostrar' && t.closest('form[data-form="senha"]')) {
      UI.todos('input[name="atual"], input[name="nova"], input[name="confirma"]', t.form).forEach(function (i) { i.type = t.checked ? 'text' : 'password'; });
      return;
    }
    if (t.id === 'pn-ir-data') { if (M.dataValida(t.value)) { ag.data = t.value; pintar(false); UI.anunciar(anuncio, periodo()); } return; }
    if (!form || !t.closest('form[data-form="agendamento"]')) return;
    if (t.name === 'servico' && OD) form.servicos = [t.value]; // consultório: um atendimento por consulta
    else if (t.name === 'servico') {
      var s = M.servico(db, t.value);
      if (t.checked && s) {
        var combo = M.servicosDe(db, form.servicos).filter(function (x) { return (x.itens || []).indexOf(s.id) >= 0; })[0];
        if (combo) {
          t.checked = false;
          var tot = UI.$('pn-servicos-total');
          if (tot) tot.textContent = s.nome + ' já está incluído em ' + combo.nome + '.';
          UI.anunciar(anuncio, s.nome + ' já está incluído em ' + combo.nome + '.');
          return;
        }
        form.servicos = form.servicos.filter(function (x) { return (s.itens || []).indexOf(x) < 0; }).concat([s.id]);
        UI.todos('input[name="servico"]', t.form).forEach(function (i) { i.checked = form.servicos.indexOf(i.value) >= 0; });
      } else {
        form.servicos = form.servicos.filter(function (x) { return x !== t.value; });
      }
    }
    if (t.name === 'profissional') form.profissional = t.value;
    if (t.name === 'data') form.data = t.value;
    if (t.name === 'ini') { form.ini = t.value === '' ? null : Number(t.value); return; }
    atualizarForm();
  });
  document.addEventListener('input', function (e) {
    limparErroForm(e.target);
    if (e.target.id !== 'pn-busca') return;
    buscaCliente = e.target.value;
    var l = UI.$('pn-clientes-lista');
    if (l) l.innerHTML = listaClientes();
  });

  // ─── Outra aba (o agendamento do cliente) mudou os dados ──────────────────
  /** Versão oficial: agendamentos feitos pelo site desde a última atualização (aviso de "novo agendamento"). */
  function novosPeloSite(antes, depois) {
    var vistos = {};
    ((antes && antes.agendamentos) || []).forEach(function (x) { vistos[x.id] = 1; });
    return ((depois && depois.agendamentos) || []).filter(function (x) { return !vistos[x.id] && x.origem === 'site' && (x.status === 'confirmado' || (OD && x.status === 'pendente')); });
  }
  loja.aoMudar(function (novo) {
    var novos = OFICIAL ? novosPeloSite(db, novo) : [];
    db = novo;
    if (novos.length === 1) {
      var n1 = novos[0];
      avisar((n1.status === 'pendente' ? 'Nova solicitação pelo site: ' : 'Novo agendamento pelo site: ') + ((n1.cliente && n1.cliente.nome) || tx('cliente', 'paciente')) + ', ' + UI.dataMini(n1.data) + ' às ' + M.hhmm(n1.ini) + '.');
    } else if (novos.length > 1) {
      avisar(novos.length + ' novos agendamentos pelo site.');
    }
    if (ocupadoEditando() || aba === 'funcionamento') { pendente = true; return; }
    pintar(false);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || ocupadoEditando()) return;
    db = loja.carregar();
    if (aba !== 'funcionamento') pintar(false);
  });
  // O relógio anda: o início e a agenda se atualizam a cada minuto (sem atrapalhar quem está editando)
  setInterval(function () {
    if (document.visibilityState !== 'visible' || ocupadoEditando() || (aba !== 'inicio' && aba !== 'agenda')) return;
    pintar(false);
  }, 60000);

  pintar(false);
})();
