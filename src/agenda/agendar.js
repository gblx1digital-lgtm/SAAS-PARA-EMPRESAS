/* Página de agendamento da barbearia: o cliente escolhe serviço, profissional, dia e horário livre, informa
   nome e WhatsApp, revisa e confirma. Depois consulta, remarca ou cancela pelo código.
   No consultório de odontologia (db.nicho = 'odontologia'), a mesma página em 6 etapas: atendimento (um só),
   profissional (só quando há mais de um), data e horário na mesma tela, nome e WhatsApp (nada de saúde), revisão e
   confirmação. O atendimento "o consultório confirma" vira uma solicitação que aguarda o consultório.
   O motor de horários (AgendaMotor) confere tudo de novo no momento de gravar. Na demonstração, os dados ficam
   só neste aparelho (demo-loja.js) e nada é enviado; na versão oficial, a loja do servidor (oficial-loja.js) só
   confirma depois que a barbearia gravou o agendamento. */
(function () {
  'use strict';
  var M = window.AgendaMotor;
  var UI = window.AgendaUI;
  var Loja = window.AgendaLoja;
  var tela = document.getElementById('ag-tela');
  if (!M || !UI || !Loja || !tela) return;
  var dados = UI.dados;
  if (!dados.base) { tela.innerHTML = '<p class="ag-erro-geral">Não foi possível carregar a agenda. Recarregue a página.</p>'; return; }

  var esc = UI.esc;
  var ico = UI.ico;
  var loja = Loja.criar(dados.base);
  var db = loja.carregar();
  var rotas = dados.rotas || {};
  var progresso = UI.$('ag-progresso');
  var resumo = UI.$('ag-resumo');
  var barra = UI.$('ag-barra');
  var anuncio = UI.$('ag-anuncio');
  var dlg = UI.janela(UI.$('ag-dialogo'));
  var prefixo = loja.oficial ? 'gbl-oficial' : 'gbl-agenda'; // a demonstração e a versão oficial não se misturam
  var meus = UI.guardado(prefixo + '-meus:' + db.slug); // agendamentos feitos neste aparelho (id e código)
  var passo = UI.guardado(prefixo + '-passo:' + db.slug, true); // o agendamento em andamento (só nesta aba)
  // Consultório de odontologia: as mesmas telas, com as palavras e as regras do consultório
  var OD = db.nicho === 'odontologia';
  var tx = function (barbearia, odonto) { return OD ? odonto : barbearia; };
  var nomeBarbearia = function () { return (db.empresa && db.empresa.nome) || document.body.getAttribute('data-nome') || tx('barbearia', 'consultório'); };
  var endereco = function () { return (db.empresa && db.empresa.endereco) || ''; };

  var ETAPAS = [
    { id: 'servico', nome: 'Serviço' }, { id: 'profissional', nome: 'Profissional' }, { id: 'data', nome: 'Data' },
    { id: 'horario', nome: 'Horário' }, { id: 'dados', nome: 'Seus dados' }, { id: 'revisao', nome: 'Revisão' }, { id: 'confirmado', nome: 'Pronto' }
  ];
  var ETAPAS_OD = [
    { id: 'servico', nome: 'Atendimento' }, { id: 'profissional', nome: 'Profissional' }, { id: 'data', nome: 'Data e horário' },
    { id: 'dados', nome: 'Seus dados' }, { id: 'revisao', nome: 'Revisão' }, { id: 'confirmado', nome: 'Confirmação' }
  ];
  /** Consultório: com um profissional só, a etapa do profissional some (ele atende tudo). */
  function montarEtapas() {
    if (!OD) return;
    var varios = (db.profissionais || []).filter(function (p) { return p.ativo !== false; }).length > 1;
    ETAPAS = ETAPAS_OD.filter(function (e) { return varios || e.id !== 'profissional'; });
  }
  montarEtapas();
  function ordem(id) { for (var i = 0; i < ETAPAS.length; i++) if (ETAPAS[i].id === id) return i; return -1; }

  // ─── O agendamento em andamento ───────────────────────────────────────────
  function novoEstado() {
    return { servicos: [], profissional: null, data: null, mes: null, ini: null, cliente: { nome: '', whats: '', obs: '' }, remarcar: null, feito: null, feitoTipo: '', liberados: {} };
  }
  var estado = novoEstado();
  (function restaurar() {
    var s = passo.ler(null);
    if (!s || s.slug !== db.slug) return;
    ['servicos', 'profissional', 'data', 'mes', 'ini', 'remarcar', 'feito', 'feitoTipo'].forEach(function (k) { if (k in s) estado[k] = s[k]; });
    if (!Array.isArray(estado.servicos)) estado.servicos = [];
    if (s.cliente) estado.cliente = { nome: String(s.cliente.nome || ''), whats: String(s.cliente.whats || ''), obs: String(s.cliente.obs || '') };
    if (s.liberados && typeof s.liberados === 'object') estado.liberados = s.liberados;
  })();
  function guardar() {
    passo.gravar({ slug: db.slug, servicos: estado.servicos, profissional: estado.profissional, data: estado.data, mes: estado.mes, ini: estado.ini,
      cliente: estado.cliente, remarcar: estado.remarcar, feito: estado.feito, feitoTipo: estado.feitoTipo, liberados: estado.liberados });
  }
  /** Começa de novo, mas continua lembrando os agendamentos que a pessoa já abriu nesta aba. */
  function recomecar() { var lib = estado.liberados; estado = novoEstado(); estado.liberados = lib; }

  var aviso = '';
  var avisoOk = '';
  // Profissional escolhido no site ("Agendar com ..."): entra já marcado quando a pessoa chega nessa etapa
  var preferido = '';
  var erroRevisao = null;
  var erroRede = false; // versão oficial: a confirmação não chegou ao servidor (o botão continua para tentar de novo)
  var focoCal = null;
  var ocupado = false;

  function situacao(data) {
    return M.situacaoDoDia(db, { data: data, servicos: estado.servicos, profissional: estado.profissional, agora: UI.agora(db), ignorar: estado.remarcar });
  }
  function gradeDoDia() {
    if (!estado.data) return [];
    return M.grade(db, { data: estado.data, servicos: estado.servicos, profissional: estado.profissional, agora: UI.agora(db), ignorar: estado.remarcar });
  }
  /** Tira do agendamento em andamento o que deixou de valer (serviço desativado no painel, horário ocupado...). */
  function ajustar() {
    if (estado.remarcar) {
      var ag = M.agendamento(db, estado.remarcar);
      if (!ag || !M.vivo(ag)) recomecar();
      else estado.servicos = ag.servicos.slice();
    }
    estado.servicos = estado.servicos.filter(function (id) { var s = M.servico(db, id); return s && s.ativo !== false; });
    if (!estado.servicos.length) estado.profissional = null;
    // Consultório sem a etapa do profissional: quem faz o atendimento já fica escolhido
    if (OD && estado.servicos.length && ordem('profissional') < 0 && (!estado.profissional || estado.profissional === 'qualquer')) {
      var unicos = M.profissionaisAptos(db, estado.servicos);
      estado.profissional = unicos.length === 1 ? unicos[0].id : unicos.length ? 'qualquer' : null;
    }
    if (estado.profissional && estado.profissional !== 'qualquer' &&
      !M.profissionaisAptos(db, estado.servicos).some(function (p) { return p.id === estado.profissional; })) estado.profissional = null;
    if (!estado.profissional) estado.data = null;
    if (estado.data && situacao(estado.data).status !== 'livre') {
      if (estado.ini !== null) aviso = 'O dia escolhido não tem mais horários livres. Escolha outro dia.';
      estado.data = null;
    }
    if (!estado.data) estado.ini = null;
    if (estado.ini !== null && !gradeDoDia().some(function (s) { return s.ini === estado.ini && s.livre; })) {
      aviso = 'O horário escolhido não está mais livre. Escolha outro horário.';
      estado.ini = null;
    }
  }
  /** A etapa mais adiante que já pode ser aberta. */
  function limite() {
    if (!estado.servicos.length) return 'servico';
    if (!estado.profissional) return OD && ordem('profissional') < 0 ? 'servico' : 'profissional';
    if (!estado.data) return 'data';
    if (estado.ini === null) return OD ? 'data' : 'horario';
    if (!estado.remarcar && !M.validarCliente(estado.cliente).ok) return 'dados';
    return 'revisao';
  }
  function liberado(id) {
    return !!estado.liberados[id] || meus.ler([]).some(function (x) { return x && x.id === id; });
  }
  function nomeProfissional() {
    if (estado.profissional === 'qualquer') return tx('Qualquer profissional', 'Primeiro profissional disponível');
    var p = estado.profissional && M.profissional(db, estado.profissional);
    return p ? p.nome : '';
  }
  function valorTexto(ids) {
    var v = M.valorTotal(db, ids || estado.servicos);
    return v === null ? 'Valor definido pela barbearia' : M.moeda(v);
  }

  // ─── Navegação (cada etapa tem o seu endereço: o botão voltar do celular funciona) ──
  var atual = '';
  function hashAtual() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; } }
  function ir(id) {
    if (hashAtual() === id) mostrar(true);
    else location.hash = id;
  }
  window.addEventListener('hashchange', function () { mostrar(true); });

  var TELAS = {};
  function mostrar(mover) {
    montarEtapas();
    ajustar();
    var h = hashAtual();
    if (OD && h === 'horario') h = 'data'; // no consultório, o horário fica na mesma tela da data
    if (h === 'consultar') return pintar('consultar', telaConsultar, mover);
    if (/^agendamento-/.test(h)) return pintar('detalhe', function () { return telaDetalhe(h.slice(12)); }, mover);
    if (ordem(h) < 0) {
      if (atual && h) return; // âncora da página (pular para o conteúdo): a etapa não muda
      h = estado.feito && M.agendamento(db, estado.feito) && !estado.servicos.length ? 'confirmado' : limite();
    }
    if (h === 'confirmado') {
      if (!estado.feito || !M.agendamento(db, estado.feito)) h = limite();
    } else if (ordem(h) > ordem(limite())) {
      h = limite();
    } else if (estado.remarcar && (h === 'servico' || h === 'dados')) {
      h = limite();
    }
    if (h !== hashAtual()) history.replaceState(null, '', '#' + h);
    pintar(h, TELAS[h], mover);
  }

  function lembrarFoco() {
    var a = document.activeElement;
    if (!a || a === document.body) return null;
    var raiz = tela.contains(a) ? tela : barra.contains(a) ? barra : resumo.contains(a) ? resumo : progresso.contains(a) ? progresso : null;
    if (!raiz) return null;
    var sel = ['data-acao', 'data-id', 'data-data', 'data-ini', 'data-d', 'data-etapa', 'id'].filter(function (n) { return a.hasAttribute(n); })
      .map(function (n) { return '[' + n + '="' + String(a.getAttribute(n)).replace(/["\\]/g, '\\$&') + '"]'; }).join('');
    return sel ? { sel: sel, raiz: raiz } : null;
  }
  function pintar(id, fn, mover) {
    var foco = mover ? null : lembrarFoco();
    atual = id;
    document.body.setAttribute('data-etapa', id);
    tela.innerHTML = fn();
    pintarProgresso(id);
    pintarResumo(id);
    pintarBarra(id);
    ligar(id);
    guardar();
    if (mover) {
      UI.rolarAte(ordem(id) >= 0 && id !== 'confirmado' ? progresso : tela, 16);
      UI.focar(tela.querySelector('h2'));
    } else if (foco) {
      var el = foco.raiz.querySelector(foco.sel);
      if (el && !el.disabled) UI.focar(el);
    }
  }

  // ─── Peças de cada tela ───────────────────────────────────────────────────
  function avisos() {
    var h = '';
    if (aviso) h += '<p class="ag-alerta" role="alert">' + ico('alerta') + '<span>' + esc(aviso) + '</span></p>';
    if (avisoOk) h += '<p class="ag-sucesso" role="status">' + ico('check') + '<span>' + esc(avisoOk) + '</span></p>';
    aviso = '';
    avisoOk = '';
    return h;
  }
  function remarcando() {
    if (!estado.remarcar) return '';
    var ag = M.agendamento(db, estado.remarcar);
    if (!ag) return '';
    return '<div class="ag-remarcando">' + ico('refazer') + '<p>Remarcando <strong>' + esc(UI.nomesServicos(db, ag.servicos)) + '</strong> de ' +
      esc(UI.dataMini(ag.data)) + ' às ' + M.hhmm(ag.ini) + ' (código ' + esc(M.codigoTexto(ag.codigo)) + ').</p>' +
      '<button type="button" class="ag-link" data-acao="desistir">Desistir</button></div>';
  }
  function cabecalho(id, titulo, dica) {
    var i = ordem(id);
    var volta = '';
    // "Voltar ao site" só quando existe um site (na versão oficial sem o endereço do site, o início é o próprio agendamento)
    if (id === 'servico' && !estado.remarcar && rotas.site && rotas.site !== rotas.agendar) volta = '<a class="ag-voltar" href="' + esc(rotas.site) + '">' + ico('anterior') + '<span>Voltar ao site</span></a>';
    else if (i > 0) volta = '<button type="button" class="ag-voltar" data-acao="voltar">' + ico('anterior') + '<span>Voltar</span></button>';
    return remarcando() + '<div class="ag-etapa-cab">' + volta + '<p class="ag-passo">Etapa ' + (i + 1) + ' de ' + ETAPAS.length + ' · ' + ETAPAS[i].nome + '</p>' +
      '<h2 class="ag-h2" tabindex="-1">' + esc(titulo) + '</h2>' + (dica ? '<p class="ag-dica">' + dica + '</p>' : '') + '</div>' + avisos();
  }
  var msg = function () { return '<p class="ag-msg" id="ag-msg" role="status" hidden></p>'; };
  function dica(texto) {
    var el = UI.$('ag-msg');
    if (el) { el.textContent = texto; el.hidden = false; }
    UI.anunciar(anuncio, texto);
  }
  var marca = function () { return '<span class="ag-op-marca" aria-hidden="true">' + ico('check') + '</span>'; };
  var etqExemplo = function (sim) { return sim ? ' <span class="etq etq-ex">exemplo</span>' : ''; };

  // ─── 1. Serviço ───────────────────────────────────────────────────────────
  function cartaoServico(s) {
    var sel = estado.servicos.indexOf(s.id) >= 0;
    var inclui = (s.itens || []).length ? '<span class="ag-op-inclui">Inclui ' + esc(UI.nomesServicos(db, s.itens)) + '</span>' : '';
    return '<button type="button" class="ag-op ag-serv" data-acao="servico" data-id="' + esc(s.id) + '" aria-pressed="' + sel + '">' +
      '<span class="ag-op-ico">' + ico(s.icone || 'tesoura') + '</span>' +
      '<span class="ag-op-txt"><span class="ag-op-nome">' + esc(s.nome) + etqExemplo(s.exemplo) + '</span>' +
      (s.descricao ? '<span class="ag-op-desc">' + esc(s.descricao) + '</span>' : '') + inclui +
      '<span class="ag-op-meta"><span>' + ico('relogio') + esc(M.textoDuracao(s.duracao)) + '</span><span>' + esc(UI.precoCliente(s)) + '</span></span></span>' + marca() + '</button>';
  }
  /** Consultório: um atendimento por vez (tocar já leva para a próxima etapa), sem preço, com o tipo de confirmação. */
  function cartaoAtendimento(s) {
    var sel = estado.servicos[0] === s.id;
    var aguarda = s.confirmacao === 'consultorio';
    return '<button type="button" class="ag-op ag-serv ag-atend" data-acao="servico" data-id="' + esc(s.id) + '" aria-pressed="' + sel + '">' +
      '<span class="ag-op-ico">' + ico(s.icone || 'dente') + '</span>' +
      '<span class="ag-op-txt"><span class="ag-op-nome">' + esc(s.nome) + etqExemplo(s.exemplo) + '</span>' +
      (s.descricao ? '<span class="ag-op-desc">' + esc(s.descricao) + '</span>' : '') +
      '<span class="ag-op-meta"><span>' + ico('relogio') + esc(M.textoDuracao(s.duracao)) + '</span>' +
      '<span class="ag-conf' + (aguarda ? ' is-consultorio' : '') + '">' + ico(aguarda ? 'conversa' : 'check') + (aguarda ? 'O consultório confirma' : 'Confirmação na hora') + '</span></span></span>' + marca() + '</button>';
  }
  TELAS.servico = function () {
    var ativos = (db.servicos || []).filter(function (s) { return s.ativo !== false; });
    var multiplos = db.config.multiplos !== false;
    var cab = OD ? cabecalho('servico', 'Escolha o atendimento', 'Toque no atendimento para ver os horários livres. Alguns são confirmados na hora; outros, o consultório confirma depois.')
      : cabecalho('servico', 'Escolha o serviço', multiplos ? 'Você pode escolher mais de um. O tempo de cada serviço é estimado.' : 'Escolha um serviço. O tempo é estimado.');
    if (!ativos.length) return cab + '<p class="ag-vazio">' + ico('info') + '<span>' + tx('A barbearia ainda não tem serviços disponíveis para agendar.', 'O consultório ainda não tem atendimentos disponíveis para agendar.') + '</span></p>';
    var cats = [];
    ativos.forEach(function (s) { var c = s.categoria || 'Serviços'; if (cats.indexOf(c) < 0) cats.push(c); });
    var grupos = cats.map(function (cat) {
      var itens = ativos.filter(function (s) { return (s.categoria || 'Serviços') === cat; });
      return (cats.length > 1 ? '<h3 class="ag-grupo">' + esc(cat) + '</h3>' : '') +
        '<div class="ag-ops" role="group" aria-label="' + esc(cat) + '">' + itens.map(OD ? cartaoAtendimento : cartaoServico).join('') + '</div>';
    }).join('');
    var nota = ativos.some(function (s) { return s.exemplo; })
      ? '<p class="ag-nota">' + ico('info') + '<span>' + tx('Os serviços marcados como <strong>exemplo</strong> mostram como a lista fica. No site oficial entram os serviços reais da barbearia.',
        'Os atendimentos marcados como <strong>exemplo</strong> mostram como a lista fica. No site oficial entram os atendimentos reais do consultório.') + '</span></p>' : '';
    if (OD && !loja.oficial && db.exemplo && db.exemplo.duracoes) {
      nota += '<p class="ag-nota">' + ico('relogio') + '<span>As durações são de exemplo. Na versão oficial, o consultório define o tempo de cada atendimento e quais são confirmados na hora.</span></p>';
    }
    return cab + grupos + nota + msg();
  };
  /** Consultório: escolhe o atendimento e segue (o profissional fica escolhido quando só um faz). */
  function escolherAtendimento(id) {
    if (estado.remarcar) return;
    var s = M.servico(db, id);
    if (!s || s.ativo === false) return;
    var aptos = M.profissionaisAptos(db, [id]);
    if (!aptos.length) { dica('Nenhum profissional faz ' + s.nome + ' no momento. Escolha outro atendimento.'); return; }
    if (estado.servicos[0] !== id) estado.ini = null;
    estado.servicos = [id];
    if (estado.profissional && estado.profissional !== 'qualquer' && !aptos.some(function (p) { return p.id === estado.profissional; })) estado.profissional = null;
    if (!estado.profissional && preferido && aptos.some(function (p) { return p.id === preferido; })) estado.profissional = preferido;
    if (!estado.profissional && aptos.length === 1) estado.profissional = aptos[0].id;
    UI.anunciar(anuncio, s.nome + ' escolhido.');
    ir(ordem('profissional') < 0 || estado.profissional ? 'data' : 'profissional');
  }
  function alternarServico(id) {
    if (estado.remarcar) return;
    var s = M.servico(db, id);
    if (!s) return;
    var i = estado.servicos.indexOf(id);
    var texto;
    if (i >= 0) {
      estado.servicos.splice(i, 1);
      texto = s.nome + ' removido.';
    } else {
      var combo = M.servicosDe(db, estado.servicos).filter(function (x) { return (x.itens || []).indexOf(id) >= 0; })[0];
      if (combo) { dica(s.nome + ' já está incluído em ' + combo.nome + '.'); return; }
      if (db.config.multiplos === false) estado.servicos = [];
      var tirados = estado.servicos.filter(function (x) { return (s.itens || []).indexOf(x) >= 0; });
      estado.servicos = estado.servicos.filter(function (x) { return tirados.indexOf(x) < 0; });
      estado.servicos.push(id);
      texto = s.nome + ' escolhido.' + (tirados.length ? ' ' + UI.nomesServicos(db, tirados) + (tirados.length > 1 ? ' já estão incluídos' : ' já está incluído') + ' no combo.' : '');
    }
    estado.ini = null;
    mostrar(false);
    if (/incluído/.test(texto)) dica(texto); else UI.anunciar(anuncio, texto + ' ' + textoTotal());
  }
  function textoTotal() {
    if (!estado.servicos.length) return 'Nenhum serviço escolhido.';
    return 'Total: ' + M.textoDuracao(M.duracaoTotal(db, estado.servicos)) + '.';
  }

  // ─── 2. Profissional ──────────────────────────────────────────────────────
  TELAS.profissional = function () {
    var aptos = M.profissionaisAptos(db, estado.servicos);
    var cab = cabecalho('profissional', 'Escolha o profissional', 'Aparecem só os profissionais que fazem <strong>' + esc(UI.nomesServicos(db, estado.servicos)) + '</strong>.');
    if (!aptos.length) {
      return cab + '<div class="ag-vazio">' + ico('info') + '<div><p>' + tx('Nenhum profissional faz todos esses serviços no mesmo atendimento.', 'Nenhum profissional faz esse atendimento no momento.') + '</p>' +
        '<button type="button" class="btn btn-linha btn-sm" data-acao="ir" data-etapa="servico">' + tx('Trocar os serviços', 'Trocar o atendimento') + '</button></div></div>';
    }
    var op = function (id, av, nome, desc, exemplo) {
      return '<button type="button" class="ag-op ag-prof" data-acao="profissional" data-id="' + esc(id) + '" aria-pressed="' + (estado.profissional === id) + '">' + av +
        '<span class="ag-op-txt"><span class="ag-op-nome">' + esc(nome) + etqExemplo(exemplo) + '</span>' + (desc ? '<span class="ag-op-desc">' + esc(desc) + '</span>' : '') + '</span>' + marca() + '</button>';
    };
    var lista = op('qualquer', UI.avatar(null), tx('Qualquer profissional disponível', 'Primeiro profissional disponível'), 'Mais opções de horário: atende quem estiver livre.', false) +
      aptos.map(function (p) { return op(p.id, UI.avatar(p), p.nome, (p.especialidades || []).join(' · ') || p.descricao, p.exemplo); }).join('');
    var nota = aptos.some(function (p) { return p.exemplo; })
      ? '<p class="ag-nota">' + ico('info') + '<span>Profissionais fictícios, só para a demonstração. No site oficial entram os profissionais ' + tx('da barbearia', 'do consultório') + '.</span></p>' : '';
    return cab + '<div class="ag-ops ag-ops-prof" role="group" aria-label="Profissionais">' + lista + '</div>' + nota + msg();
  };
  function escolherProfissional(id) {
    if (id !== 'qualquer' && !M.profissionaisAptos(db, estado.servicos).some(function (p) { return p.id === id; })) return;
    if (estado.profissional !== id) estado.ini = null;
    estado.profissional = id;
    if (estado.data && situacao(estado.data).status !== 'livre') estado.data = null;
    ir('data');
  }

  // ─── 3. Data ──────────────────────────────────────────────────────────────
  function motivoDia(d, hoje) {
    if (d.status === 'folga') {
      var p = estado.profissional !== 'qualquer' && M.profissional(db, estado.profissional);
      return p ? p.nome + ' não atende neste dia' : 'Nenhum profissional atende neste dia';
    }
    if (d.status === 'fechado') return d.motivo === 'Fechado' ? tx('A barbearia não abre neste dia', 'O consultório não atende neste dia') : d.motivo;
    if (d.status === 'lotado') return 'Todos os horários já estão ocupados';
    if (d.status === 'encerrado') return d.data === hoje ? 'Não há mais horários hoje' : 'Sem horário para essa duração';
    if (d.status === 'fora') return 'A agenda ainda não está aberta para esta data';
    if (d.status === 'passado') return 'Data que já passou';
    return d.motivo || 'Sem horários';
  }
  TELAS.data = function () {
    var agora = UI.agora(db);
    var lim = M.limites(db, agora, false);
    var base = { servicos: estado.servicos, profissional: estado.profissional, agora: agora, ignorar: estado.remarcar };
    var primeiro = M.primeiroDiaLivre(db, base);
    // Consultório: o primeiro dia livre já vem escolhido, com os horários logo abaixo do calendário
    if (OD && !estado.data && primeiro && (!estado.mes || estado.mes === primeiro.slice(0, 7))) estado.data = primeiro;
    var mesMin = agora.data.slice(0, 7);
    var mesMax = lim.maxData.slice(0, 7);
    var mes = estado.mes || (estado.data || primeiro || agora.data).slice(0, 7);
    if (mes < mesMin) mes = mesMin;
    if (mes > mesMax) mes = mesMax;
    estado.mes = mes;
    var ano = Number(mes.slice(0, 4));
    var m = Number(mes.slice(5, 7));
    var dias = M.diasDoMes(db, { ano: ano, mes: m, servicos: base.servicos, profissional: base.profissional, agora: agora, ignorar: base.ignorar });
    var livresMes = dias.filter(function (d) { return d.status === 'livre'; });
    var foco = focoCal && focoCal.slice(0, 7) === mes ? focoCal
      : estado.data && estado.data.slice(0, 7) === mes ? estado.data
        : livresMes.length ? livresMes[0].data : (mes === mesMin ? agora.data : dias[0].data);
    var quem = nomeProfissional();
    var cab = cabecalho('data', tx('Escolha a data', 'Escolha a data e o horário'), esc(UI.nomesServicos(db, estado.servicos)) + ' · ' + M.textoDuracao(M.duracaoTotal(db, estado.servicos)) + (quem ? ' · ' + esc(quem) : ''));
    var atalho = primeiro
      ? '<p class="ag-atalho">' + ico('relogio') + '<span>Primeiro dia com horário livre:</span> <button type="button" class="ag-link" data-acao="dia-atalho" data-data="' + primeiro + '">' + esc(UI.dataAmigavel(primeiro, agora.data)) + '</button></p>'
      : '<p class="ag-alerta" role="alert">' + ico('alerta') + '<span>Não há horários livres nos próximos ' + esc(db.config.horizonteDias || 30) + ' dias para essa escolha.' +
        (estado.profissional !== 'qualquer' && ordem('profissional') >= 0 ? tx(' Tente "Qualquer profissional disponível".', ' Tente "Primeiro profissional disponível".') : '') + '</span></p>';
    var vazios = '';
    for (var k = 0; k < dias[0].semana; k++) vazios += '<span class="ag-dia-vazio" aria-hidden="true"></span>';
    var botoes = dias.map(function (d) {
      var livre = d.status === 'livre';
      var hoje = d.data === agora.data;
      var sel = d.data === estado.data;
      var texto = livre ? UI.plural(d.livres, 'horário livre', 'horários livres') : motivoDia(d, agora.data);
      var cls = 'ag-dia' + (livre ? ' is-livre' : ' is-off') + (hoje ? ' is-hoje' : '') + (sel ? ' is-sel' : '') + (d.status === 'feriado' ? ' is-feriado' : '');
      return '<button type="button" class="' + cls + '" data-acao="dia" data-data="' + d.data + '" tabindex="' + (d.data === foco ? '0' : '-1') + '"' +
        (livre ? '' : ' aria-disabled="true"') + (sel ? ' aria-pressed="true"' : '') +
        ' aria-label="' + esc(UI.maiuscula(M.textoData(d.data)) + (hoje ? ' (hoje)' : '') + ': ' + texto) + '"><span>' + d.dia + '</span></button>';
    }).join('');
    var nomeMes = UI.maiuscula(M.MESES[m - 1]) + ' de ' + ano;
    var topo = '<div class="ag-cal-topo">' +
      '<button type="button" class="ag-cal-nav" data-acao="mes" data-d="-1" aria-label="Mês anterior"' + (mes <= mesMin ? ' disabled' : '') + '>' + ico('anterior') + '</button>' +
      '<h3 class="ag-cal-mes" id="ag-mes">' + esc(nomeMes) + '</h3>' +
      '<button type="button" class="ag-cal-nav" data-acao="mes" data-d="1" aria-label="Próximo mês"' + (mes >= mesMax ? ' disabled' : '') + '>' + ico('proxima') + '</button></div>';
    var semana = '<div class="ag-cal-sem" aria-hidden="true">' + M.DIAS_CURTOS.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>';
    var semLivres = livresMes.length ? '' : '<p class="ag-cal-vazio">' + ico('info') + '<span>Nenhum dia com horário livre em ' + esc(M.MESES[m - 1]) + '.</span></p>';
    var legenda = '<ul class="ag-legenda" aria-hidden="true"><li><span class="ag-lg is-livre"></span>Com horários livres</li><li><span class="ag-lg is-off"></span>Sem horários</li><li><span class="ag-lg is-hoje"></span>Hoje</li></ul>';
    return cab + atalho + '<div class="ag-cal">' + topo + semana +
      '<div class="ag-cal-dias" role="group" aria-labelledby="ag-mes">' + vazios + botoes + '</div>' + semLivres +
      '<p class="ag-cal-msg" id="ag-cal-msg" role="status"></p></div>' + legenda + (OD ? horariosDoDia() : '') +
      '<p class="ag-nota ag-nota-teclado">' + ico('info') + '<span>No teclado, use as setas para mudar de dia.</span></p>' + msg();
  };
  /** Consultório: os horários do dia escolhido, logo abaixo do calendário. */
  function horariosDoDia() {
    var abre = '<section class="ag-dia-horas" id="ag-horas" aria-labelledby="ag-horas-tit">';
    if (!estado.data) return abre + '<h3 class="ag-horas-tit" id="ag-horas-tit" tabindex="-1">Horários</h3><p class="ag-vazio-txt">Escolha um dia no calendário para ver os horários livres.</p></section>';
    var g = gradeDoDia();
    var titulo = 'Horários livres · ' + UI.maiuscula(UI.dataAmigavel(estado.data, UI.agora(db).data));
    var corpo = g.some(function (x) { return x.livre; })
      ? turnosHtml(g, 'h4') + '<ul class="ag-legenda" aria-hidden="true"><li><span class="ag-lg is-livre"></span>Livre</li><li><span class="ag-lg is-ocupado"></span>Ocupado</li></ul>'
      : '<p class="ag-vazio-txt">Não há mais horários livres neste dia. Escolha outro dia no calendário.</p>';
    return abre + '<h3 class="ag-horas-tit" id="ag-horas-tit" tabindex="-1">' + esc(titulo) + '</h3>' + corpo + '</section>';
  }
  function escolherDia(data) {
    if (!M.dataValida(data)) return;
    var s = situacao(data);
    if (s.status !== 'livre') {
      var el = UI.$('ag-cal-msg');
      var texto = UI.maiuscula(M.textoData(data)) + ': ' + motivoDia({ status: s.status, motivo: s.motivo, data: data }, UI.agora(db).data) + '.';
      if (el) el.textContent = texto;
      return;
    }
    if (estado.data !== data) estado.ini = null;
    estado.data = data;
    estado.mes = data.slice(0, 7);
    if (OD) {
      // Consultório: os horários aparecem logo abaixo do calendário, na mesma tela
      pintar('data', TELAS.data, false);
      UI.rolarAte(UI.$('ag-horas'), 16);
      UI.focar(UI.$('ag-horas-tit'));
      return;
    }
    ir('horario');
  }
  function mudarMes(d) {
    var p = String(estado.mes || UI.agora(db).data.slice(0, 7)).split('-');
    var a = Number(p[0]);
    var m = Number(p[1]) + d;
    if (m < 1) { m = 12; a--; }
    if (m > 12) { m = 1; a++; }
    estado.mes = a + '-' + M.pad(m);
    pintar('data', TELAS.data, false);
    if (!tela.contains(document.activeElement) || document.activeElement.disabled) UI.focar(tela.querySelector('.ag-dia[tabindex="0"]'));
    UI.anunciar(anuncio, UI.maiuscula(M.MESES[m - 1]) + ' de ' + a);
  }
  function moverFocoCal(data) {
    if (data.slice(0, 7) !== estado.mes) {
      var agora = UI.agora(db);
      var lim = M.limites(db, agora, false);
      if (data.slice(0, 7) < agora.data.slice(0, 7) || data.slice(0, 7) > lim.maxData.slice(0, 7)) return;
      estado.mes = data.slice(0, 7);
      focoCal = data;
      pintar('data', TELAS.data, false);
      focoCal = null;
    }
    var alvo = tela.querySelector('.ag-dia[data-data="' + data + '"]');
    if (!alvo) return;
    UI.todos('.ag-dia', tela).forEach(function (x) { x.tabIndex = -1; });
    alvo.tabIndex = 0;
    alvo.focus();
  }

  // ─── 4. Horário ───────────────────────────────────────────────────────────
  function botaoHora(s) {
    var h = M.hhmm(s.ini);
    if (!s.livre) return '<button type="button" class="ag-hora is-ocupado" disabled aria-label="' + h + ', ocupado"><span>' + h + '</span></button>';
    var sel = s.ini === estado.ini;
    return '<button type="button" class="ag-hora' + (sel ? ' is-sel' : '') + '" data-acao="hora" data-ini="' + s.ini + '" aria-pressed="' + sel + '" aria-label="' + h + ' às ' + M.hhmm(s.fim) + '"><span>' + h + '</span></button>';
  }
  TELAS.horario = function () {
    var g = gradeDoDia();
    var dur = M.duracaoTotal(db, estado.servicos);
    var quem = nomeProfissional();
    var cab = cabecalho('horario', 'Escolha o horário', '<strong>' + esc(UI.maiuscula(UI.dataAmigavel(estado.data, UI.agora(db).data))) + '</strong> · atendimento de ' +
      esc(M.textoDuracao(dur)) + (quem ? ' · ' + esc(quem) : '') + ' <button type="button" class="ag-link" data-acao="ir" data-etapa="data">Trocar a data</button>');
    if (!g.some(function (s) { return s.livre; })) {
      return cab + '<div class="ag-vazio">' + ico('relogio') + '<div><p>Não há mais horários livres neste dia.</p>' +
        '<button type="button" class="btn btn-linha btn-sm" data-acao="ir" data-etapa="data">Escolher outro dia</button></div></div>';
    }
    var turnos = turnosHtml(g);
    var legenda = '<ul class="ag-legenda" aria-hidden="true"><li><span class="ag-lg is-livre"></span>Livre</li><li><span class="ag-lg is-ocupado"></span>Ocupado</li></ul>';
    return cab + turnos + legenda + msg();
  };
  /** Horários do dia separados em manhã, tarde e noite (h: o nível do título de cada turno). */
  function turnosHtml(g, h) {
    h = h || 'h3';
    return [['Manhã', 'manhã', 0, 720], ['Tarde', 'tarde', 720, 1080], ['Noite', 'noite', 1080, 1441]].map(function (t) {
      var l = g.filter(function (s) { return s.ini >= t[2] && s.ini < t[3]; });
      if (!l.length) return '';
      var n = l.filter(function (s) { return s.livre; }).length;
      return '<div class="ag-turno"><' + h + ' class="ag-turno-tit">' + t[0] + '<span>' + (n ? UI.plural(n, 'livre', 'livres') : 'sem horários livres') + '</span></' + h + '>' +
        '<div class="ag-horas" role="group" aria-label="Horários da ' + t[1] + '">' + l.map(botaoHora).join('') + '</div></div>';
    }).join('');
  }
  function escolherHora(ini) {
    var s = gradeDoDia().filter(function (x) { return x.ini === ini; })[0];
    if (!s || !s.livre) { aviso = 'Esse horário acabou de ser ocupado. Escolha outro.'; mostrar(true); return; }
    estado.ini = ini;
    ir(estado.remarcar ? 'revisao' : 'dados');
  }

  // ─── 5. Seus dados ────────────────────────────────────────────────────────
  function campo(id, rotulo, controle, ajuda, opcional) {
    return '<div class="campo" id="ag-campo-' + id + '"><label for="ag-' + id + '">' + esc(rotulo) + (opcional ? ' <span class="opcional">(opcional)</span>' : '') + '</label>' + controle +
      (ajuda ? '<p class="ag-ajuda" id="ag-h-' + id + '">' + ajuda + '</p>' : '') + '<p class="erro" id="ag-e-' + id + '" hidden></p></div>';
  }
  TELAS.dados = function () {
    var c = estado.cliente;
    var cab = cabecalho('dados', 'Seus dados', tx('Sem cadastro e sem senha: só o nome e o WhatsApp, para a barbearia saber quem vem.', 'Sem cadastro e sem senha: só o nome e o WhatsApp, para o consultório saber quem vem.'));
    // Consultório: sem campo de observação (nenhuma informação de saúde no formulário público)
    var nota = OD
      ? (loja.oficial
        ? '<p class="ag-nota">' + ico('cadeado') + '<span>Seus dados vão só para o consultório, para cuidar do seu agendamento. Não pedimos nenhuma informação de saúde.' + (rotas.privacidade ? ' <a href="' + esc(rotas.privacidade) + '">Como seus dados são usados</a>' : '') + '</span></p>'
        : '<p class="ag-nota">' + ico('cadeado') + '<span>Demonstração: o que você digitar fica só neste aparelho. Nada é enviado ao consultório nem à GBL. Não pedimos nenhuma informação de saúde.</span></p>')
      : (loja.oficial
        ? '<p class="ag-nota">' + ico('cadeado') + '<span>Seus dados vão só para a ' + esc(nomeBarbearia()) + ', para cuidar do seu agendamento.' + (rotas.privacidade ? ' <a href="' + esc(rotas.privacidade) + '">Como seus dados são usados</a>' : '') + '</span></p>'
        : '<p class="ag-nota">' + ico('cadeado') + '<span>Demonstração: o que você digitar fica só neste aparelho. Nada é enviado para a barbearia nem para a GBL.</span></p>');
    return cab + '<form class="ag-form" id="ag-form" novalidate>' +
      campo('nome', 'Seu nome', '<input id="ag-nome" name="nome" autocomplete="name" maxlength="80" required aria-describedby="ag-e-nome" value="' + esc(c.nome) + '">') +
      campo('whats', 'WhatsApp', '<input id="ag-whats" name="whats" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" required placeholder="(11) 98765-4321" aria-describedby="ag-h-whats ag-e-whats" value="' + esc(c.whats) + '">',
        'Com DDD. Com ele e o código do agendamento você consulta, remarca ou cancela.') +
      (OD ? '' : campo('obs', 'Observação', '<textarea id="ag-obs" name="obs" maxlength="200" rows="3" placeholder="Ex.: prefiro máquina 2 nas laterais" aria-describedby="ag-h-obs ag-e-obs">' + esc(c.obs) + '</textarea>',
        '<span id="ag-obs-n">' + c.obs.length + '</span> de 200 letras', true)) +
      nota + '</form>' + msg();
  };
  function enviarDados() {
    var f = UI.$('ag-form');
    if (!f) return;
    var c = { nome: f.elements.nome.value, whats: f.elements.whats.value, obs: f.elements.obs ? f.elements.obs.value : '' };
    var v = M.validarCliente(c);
    var primeiro = null;
    ['nome', 'whats', 'obs'].filter(function (k) { return f.elements[k]; }).forEach(function (k) {
      var erro = UI.$('ag-e-' + k);
      var input = f.elements[k];
      var txt = v.erros[k] || '';
      if (erro) { erro.textContent = txt; erro.hidden = !txt; }
      input.setAttribute('aria-invalid', txt ? 'true' : 'false');
      if (txt && !primeiro) primeiro = input;
    });
    if (!v.ok) { UI.focar(primeiro); dica('Confira os campos marcados.'); return; }
    estado.cliente = { nome: v.cliente.nome, whats: M.formatarWhats(v.cliente.whats), obs: v.cliente.obs };
    ir('revisao');
  }

  // ─── 6. Revisão ───────────────────────────────────────────────────────────
  function linha(rotulo, valor, etapa) {
    return '<div class="ag-rev-l"><dt>' + esc(rotulo) + '</dt><dd><div class="ag-rev-v">' + valor + '</div>' +
      (etapa ? '<button type="button" class="ag-alterar" data-acao="ir" data-etapa="' + etapa + '">Alterar<span class="sr"> ' + esc(rotulo.toLowerCase()) + '</span></button>' : '') + '</dd></div>';
  }
  function pedidoAtual() {
    return { servicos: estado.servicos, profissional: estado.profissional, data: estado.data, ini: estado.ini, cliente: estado.cliente };
  }
  TELAS.revisao = function () {
    var agora = UI.agora(db);
    var v = M.validar(db, pedidoAtual(), { agora: agora, semCliente: !!estado.remarcar, ignorar: estado.remarcar });
    var erros = erroRevisao || (v.ok ? null : v.erros);
    var rede = erroRede && !!erroRevisao;
    erroRevisao = null;
    erroRede = false;
    var p = v.profissional ? M.profissional(db, v.profissional) : M.profissional(db, estado.profissional);
    var dur = M.duracaoTotal(db, estado.servicos);
    var cab = cabecalho('revisao', estado.remarcar ? 'Revise a remarcação' : 'Revise o seu agendamento', 'Confira tudo antes de confirmar.');
    if (OD) return cab + revisaoOd(v, erros, rede, p, dur);
    var servs = M.servicosDe(db, estado.servicos).map(function (s) { return '<li><span>' + esc(s.nome) + '</span><span>' + esc(M.textoDuracao(s.duracao)) + '</span></li>'; }).join('');
    var quem = estado.profissional === 'qualquer'
      ? 'Qualquer profissional disponível' + (p ? '<span>Atendimento com ' + esc(p.nome) + '</span>' : '')
      : esc(p ? p.nome : '');
    var c = estado.cliente;
    var linhas = [
      linha('Barbearia', '<strong>' + esc(nomeBarbearia()) + '</strong>' + (endereco() ? '<span>' + esc(endereco()) + '</span>' : '')),
      linha('Serviços', '<ul class="ag-rev-servs">' + servs + '</ul>', estado.remarcar ? '' : 'servico'),
      linha('Profissional', quem, 'profissional'),
      linha('Data', esc(UI.maiuscula(M.textoData(estado.data, true))), 'data'),
      linha('Horário', '<strong>' + M.hhmm(estado.ini) + ' às ' + M.hhmm(estado.ini + dur) + '</strong><span>Término previsto · ' + esc(M.textoDuracao(dur)) + '</span>', 'horario'),
      linha('Valor', valorTexto() === 'Valor definido pela barbearia' ? 'Valor definido pela barbearia<span>Informado no atendimento</span>' : '<strong>' + esc(valorTexto()) + '</strong>'),
      estado.remarcar ? '' : linha('Seus dados', esc(c.nome) + '<span>' + esc(M.formatarWhats(c.whats)) + '</span>' + (c.obs ? '<span>' + esc(c.obs) + '</span>' : ''), 'dados')
    ].join('');
    var antes = '';
    if (estado.remarcar) {
      var ag = M.agendamento(db, estado.remarcar);
      var pa = ag && M.profissional(db, ag.profissional);
      if (ag) antes = '<p class="ag-de-para"><span>Antes</span>' + esc(UI.maiuscula(UI.dataMini(ag.data))) + ' às ' + M.hhmm(ag.ini) + (pa ? ' com ' + esc(pa.nome) : '') + '</p>';
    }
    var horas = Number(db.config.cancelamentoHoras) || 0;
    var politica = horas > 0 ? 'Você pode cancelar ou remarcar até ' + UI.plural(horas, 'hora', 'horas') + ' antes do horário, com o código do agendamento.' : 'Você pode cancelar ou remarcar com o código do agendamento.';
    var erroHtml = erros ? '<div class="ag-alerta" role="alert">' + ico('alerta') + '<div><p>' + erros.map(esc).join('<br>') + '</p>' +
      (rede ? '' : '<button type="button" class="btn btn-linha btn-sm" data-acao="ir" data-etapa="' + (v.campos && Object.keys(v.campos).length ? 'dados' : 'horario') + '">' +
      (v.campos && Object.keys(v.campos).length ? 'Corrigir os dados' : 'Escolher outro horário') + '</button>') + '</div></div>' : '';
    var botao = erros && !rede ? '' : '<button type="button" class="btn btn-cor btn-lg btn-bloco ag-confirmar" id="ag-confirmar" data-acao="confirmar">' + ico(rede ? 'refazer' : 'check') +
      '<span>' + (rede ? 'Tentar de novo' : estado.remarcar ? 'Confirmar a remarcação' : 'Confirmar meu agendamento') + '</span></button>';
    return cab + antes + '<dl class="ag-rev">' + linhas + '</dl>' + '<p class="ag-nota">' + ico('info') + '<span>' + esc(politica) + '</span></p>' + erroHtml + botao +
      (loja.oficial ? '' : '<p class="ag-nota ag-nota-demo">' + ico('cadeado') + '<span>Demonstração: nenhum horário é reservado na barbearia e nada é enviado.</span></p>');
  };
  /** Consultório: a revisão (consultório, atendimento, profissional, data, horário e paciente, cada um com "Alterar"). */
  function revisaoOd(v, erros, rede, p, dur) {
    var s = M.servicosDe(db, estado.servicos)[0];
    var aguarda = M.pedeConfirmacao(db, estado.servicos);
    var quem = estado.profissional === 'qualquer'
      ? 'Primeiro profissional disponível' + (p ? '<span>Atendimento com ' + esc(p.nome) + '</span>' : '')
      : esc(p ? p.nome : '');
    var c = estado.cliente;
    var linhas = [
      linha('Consultório', '<strong>' + esc(nomeBarbearia()) + '</strong>' + (endereco() ? '<span>' + esc(endereco()) + '</span>' : '')),
      linha('Atendimento', '<strong>' + esc(s ? s.nome : '') + '</strong><span>' + esc(M.textoDuracao(dur)) + ' · ' + (aguarda ? 'o consultório confirma' : 'confirmação na hora') + '</span>', estado.remarcar ? '' : 'servico'),
      linha('Profissional', quem, ordem('profissional') >= 0 ? 'profissional' : ''),
      linha('Data', esc(UI.maiuscula(M.textoData(estado.data, true))), 'data'),
      linha('Horário', '<strong>' + M.hhmm(estado.ini) + ' às ' + M.hhmm(estado.ini + dur) + '</strong><span>Término previsto</span>', 'data'),
      estado.remarcar ? '' : linha('Paciente', esc(c.nome) + '<span>' + esc(M.formatarWhats(c.whats)) + '</span>', 'dados')
    ].join('');
    var antes = '';
    if (estado.remarcar) {
      var ag = M.agendamento(db, estado.remarcar);
      var pa = ag && M.profissional(db, ag.profissional);
      if (ag) antes = '<p class="ag-de-para"><span>Antes</span>' + esc(UI.maiuscula(UI.dataMini(ag.data))) + ' às ' + M.hhmm(ag.ini) + (pa ? ' com ' + esc(pa.nome) : '') + '</p>';
    }
    var horas = Number(db.config.cancelamentoHoras) || 0;
    var politica = horas > 0 ? 'Você pode cancelar ou remarcar até ' + UI.plural(horas, 'hora', 'horas') + ' antes do horário, com o código do agendamento.' : 'Você pode cancelar ou remarcar com o código do agendamento.';
    var confirma = aguarda
      ? '<p class="ag-nota ag-nota-conf">' + ico('conversa') + '<span><strong>O consultório confirma este atendimento.</strong> O horário fica reservado até a resposta, e você acompanha em Meus agendamentos, com o código.</span></p>'
      : '<p class="ag-nota ag-nota-conf">' + ico('check') + '<span><strong>Confirmação na hora:</strong> ao confirmar, o horário já fica garantido.</span></p>';
    var corrigir = v.campos && Object.keys(v.campos).length;
    var erroHtml = erros ? '<div class="ag-alerta" role="alert">' + ico('alerta') + '<div><p>' + erros.map(esc).join('<br>') + '</p>' +
      (rede ? '' : '<button type="button" class="btn btn-linha btn-sm" data-acao="ir" data-etapa="' + (corrigir ? 'dados' : 'data') + '">' + (corrigir ? 'Corrigir os dados' : 'Escolher outro horário') + '</button>') + '</div></div>' : '';
    var rotulo = rede ? 'Tentar de novo' : estado.remarcar ? 'Confirmar a remarcação' : aguarda ? 'Enviar solicitação' : 'Confirmar agendamento';
    var botao = erros && !rede ? '' : '<button type="button" class="btn btn-cor btn-lg btn-bloco ag-confirmar" id="ag-confirmar" data-acao="confirmar">' + ico(rede ? 'refazer' : 'check') + '<span>' + rotulo + '</span></button>';
    return antes + '<dl class="ag-rev">' + linhas + '</dl>' + confirma + '<p class="ag-nota">' + ico('info') + '<span>' + esc(politica) + '</span></p>' + erroHtml + botao +
      (loja.oficial ? '' : '<p class="ag-nota ag-nota-demo">' + ico('cadeado') + '<span>Demonstração: nada foi enviado ao consultório. O horário fica reservado só neste aparelho.</span></p>');
  }
  function confirmar(botao) {
    if (ocupado) return;
    ocupado = true;
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    var rotulo = botao.querySelector('span');
    if (rotulo) rotulo.textContent = 'Confirmando…';
    var remarcou = !!estado.remarcar;
    // A loja confere tudo de novo nos dados mais recentes (outra aba, o painel ou, na versão oficial, o servidor)
    // e só responde depois de gravar: a confirmação só aparece com o horário reservado de verdade
    var pedido = remarcou ? { id: estado.remarcar, data: estado.data, ini: estado.ini, profissional: estado.profissional } : pedidoAtual();
    loja.executar(remarcou ? 'remarcar' : 'agendar', pedido).then(function (r) {
      ocupado = false;
      r = r || { ok: false };
      db = r.db || loja.carregar();
      if (!r.ok) {
        // O horário acabou de ser ocupado (por outra pessoa, agora): volta para Horário, com os horários atualizados
        if (r.conflito) {
          estado.ini = null;
          aviso = (r.erros && r.erros[0]) || 'Esse horário acabou de ser ocupado. Escolha outro horário.';
          guardar();
          ir(OD ? 'data' : 'horario');
          return;
        }
        erroRevisao = r.erros && r.erros.length ? r.erros : ['Não foi possível confirmar. Tente de novo.'];
        erroRede = !!r.rede;
        mostrar(false);
        UI.focar(tela.querySelector('.ag-alerta'));
        return;
      }
      var ag = r.agendamento;
      var lista = meus.ler([]).filter(function (x) { return x && x.id !== ag.id; });
      var item = { id: ag.id, codigo: ag.codigo };
      if (r.chave) item.chave = r.chave; // versão oficial: a chave que deixa este aparelho consultar, remarcar e cancelar
      lista.unshift(item);
      meus.gravar(lista.slice(0, 30));
      recomecar();
      estado.feito = ag.id;
      estado.feitoTipo = remarcou ? 'remarcado' : 'novo';
      estado.liberados[ag.id] = true;
      history.replaceState(null, '', '#confirmado');
      mostrar(true);
    });
  }

  // ─── 7. Confirmado ────────────────────────────────────────────────────────
  /** Agenda do celular, Google Agenda e, se a barbearia deixa (e ainda dá tempo), remarcar e cancelar. */
  function acoesDoAgendamento(ag, agora) {
    var ev = UI.eventoDe(db, ag);
    var re = M.podeAlterar(db, ag, { agora: agora, acao: 'remarcar' });
    var ca = M.podeAlterar(db, ag, { agora: agora, acao: 'cancelar' });
    // A solicitação que ainda aguarda o consultório não vai para a agenda do celular (pode não ser confirmada)
    var h = '<div class="ag-acoes-ag">' + (ag.status === 'pendente' ? '' :
      '<button type="button" class="btn btn-cor" data-acao="ics" data-id="' + esc(ag.id) + '">' + ico('baixar') + '<span>Adicionar à agenda do celular</span></button>' +
      '<a class="btn btn-linha" href="' + esc(UI.linkGoogle(ev)) + '" target="_blank" rel="noopener">' + ico('calendario') + '<span>Google Agenda</span></a>');
    if (re.ok) h += '<button type="button" class="btn btn-linha" data-acao="remarcar" data-id="' + esc(ag.id) + '">' + ico('refazer') + '<span>Remarcar</span></button>';
    if (ca.ok) h += '<button type="button" class="btn btn-linha ag-btn-perigo" data-acao="cancelar" data-id="' + esc(ag.id) + '">' + ico('fechar') + '<span>Cancelar</span></button>';
    var motivos = [re, ca].filter(function (x) { return !x.ok; }).map(function (x) { return x.motivo; })
      .filter(function (m, i, l) { return m && l.indexOf(m) === i; });
    return h + '</div>' + motivos.map(function (m) { return '<p class="ag-nota">' + ico('info') + '<span>' + esc(m) + '</span></p>'; }).join('');
  }
  function linhasDoAgendamento(ag) {
    if (OD) return linhasOd(ag);
    var p = M.profissional(db, ag.profissional);
    var c = ag.cliente || {};
    var mapa = dados.mapa ? ' <a class="ag-link" href="' + esc(dados.mapa) + '" target="_blank" rel="noopener">Como chegar</a>' : '';
    var valor = ag.valor !== null && ag.valor !== undefined ? '<strong>' + esc(M.moeda(ag.valor)) + '</strong>' : 'Valor definido pela barbearia<span>Informado no atendimento</span>';
    return '<dl class="ag-rev">' +
      linha('Serviços', '<ul class="ag-rev-servs">' + M.servicosDe(db, ag.servicos).map(function (s) { return '<li><span>' + esc(s.nome) + '</span><span>' + esc(M.textoDuracao(s.duracao)) + '</span></li>'; }).join('') + '</ul>') +
      linha('Profissional', esc(p ? p.nome : 'A definir')) +
      linha('Data e horário', '<strong>' + esc(UI.maiuscula(M.textoData(ag.data, true))) + '</strong><span>' + M.hhmm(ag.ini) + ' às ' + M.hhmm(ag.fim) + ' (término previsto)</span>') +
      linha('Valor', valor) +
      (c.nome ? linha('Nome', esc(c.nome) + (c.whats ? '<span>' + esc(M.formatarWhats(c.whats)) + '</span>' : '') + (c.obs ? '<span>' + esc(c.obs) + '</span>' : '')) : '') +
      linha('Endereço', '<strong>' + esc(nomeBarbearia()) + '</strong>' + (endereco() ? '<span>' + esc(endereco()) + mapa + '</span>' : mapa)) +
      '</dl>';
  }
  /** Consultório: atendimento, profissional, data e horário, paciente e endereço (sem valor). */
  function linhasOd(ag) {
    var p = M.profissional(db, ag.profissional);
    var c = ag.cliente || {};
    var mapa = dados.mapa ? ' <a class="ag-link" href="' + esc(dados.mapa) + '" target="_blank" rel="noopener">Como chegar</a>' : '';
    return '<dl class="ag-rev">' +
      linha('Atendimento', '<strong>' + esc(UI.nomesServicos(db, ag.servicos)) + '</strong><span>' + esc(M.textoDuracao(ag.fim - ag.ini)) + '</span>') +
      linha('Profissional', esc(p ? p.nome : 'A definir')) +
      linha('Data e horário', '<strong>' + esc(UI.maiuscula(M.textoData(ag.data, true))) + '</strong><span>' + M.hhmm(ag.ini) + ' às ' + M.hhmm(ag.fim) + ' (término previsto)</span>') +
      (c.nome ? linha('Paciente', esc(c.nome) + (c.whats ? '<span>' + esc(M.formatarWhats(c.whats)) + '</span>' : '')) : '') +
      linha('Endereço', '<strong>' + esc(nomeBarbearia()) + '</strong>' + (endereco() ? '<span>' + esc(endereco()) + mapa + '</span>' : mapa)) +
      '</dl>';
  }
  /**
   * Consultório: "Seu agendamento foi confirmado!" só com o horário gravado; o atendimento que o consultório confirma
   * mostra "Solicitação recebida. Aguardando confirmação do consultório." (nunca como consulta confirmada).
   * A tela segue a situação de agora, com a mesma regra de "Meus agendamentos": quem volta a ela depois de o consultório
   * recusar ou cancelar, de ninguém confirmar a tempo ou de o horário passar vê isso, e não "confirmado".
   */
  function confirmadoOd(ag) {
    var p = M.profissional(db, ag.profissional);
    var agora = UI.agora(db);
    var s = situacaoCliente(ag, agora);
    if (s.st !== 'pendente' && s.st !== 'confirmado' && s.st !== 'andamento') return encerradoOd(ag, s, p, agora);
    var aguarda = ag.status === 'pendente';
    var remarcou = estado.feitoTipo === 'remarcado';
    var titulo = aguarda ? (remarcou ? 'Remarcação recebida.' : 'Solicitação recebida.') + ' <span>Aguardando confirmação do consultório.</span>'
      : remarcou ? 'Seu agendamento foi remarcado!' : 'Seu agendamento foi confirmado!';
    var codigo = M.codigoTexto(ag.codigo);
    return '<div class="ag-ok' + (aguarda ? ' is-aguarda' : '') + '">' +
      '<div class="ag-ok-cab"><span class="ag-ok-ico">' + ico(aguarda ? 'relogio' : 'check') + '</span>' +
      '<h2 class="ag-h2 ag-ok-tit" tabindex="-1">' + titulo + '</h2>' +
      '<p class="ag-ok-sub">' + esc(UI.maiuscula(UI.dataAmigavel(ag.data, agora.data))) + ', às ' + M.hhmm(ag.ini) + (p ? ', com ' + esc(p.nome) : '') + '.</p>' +
      (aguarda ? '<p class="ag-ok-aguarda">' + UI.pill('pendente') + '<span>O horário fica reservado para você até o consultório responder.</span></p>' : '') + '</div>' +
      avisos() +
      '<div class="ag-codigo"><div><span class="ag-codigo-rot">Código do agendamento</span><strong class="ag-codigo-txt">' + esc(codigo) + '</strong></div>' +
      '<button type="button" class="btn btn-linha btn-sm" data-acao="copiar" data-texto="' + esc(codigo) + '">' + ico('copiar') + '<span>Copiar</span></button></div>' +
      '<p class="ag-ok-guarde">' + ico('info') + '<span>' + (aguarda ? 'Guarde o código: com ele e o seu WhatsApp você acompanha a resposta do consultório e pode remarcar ou cancelar em <a href="#consultar">Meus agendamentos</a>.'
        : 'Guarde o código: com ele e o seu WhatsApp você consulta, remarca ou cancela em <a href="#consultar">Meus agendamentos</a>.') + '</span></p>' +
      linhasOd(ag) +
      acoesDoAgendamento(ag, agora) +
      '<div class="ag-fim"><a class="btn btn-linha" href="#consultar">' + ico('lista') + '<span>Meus agendamentos</span></a>' +
      '<button type="button" class="btn btn-linha" data-acao="novo">' + ico('mais') + '<span>Fazer outro agendamento</span></button>' +
      '<a class="btn btn-linha" href="' + esc(rotas.site || '/') + '">' + ico('casa') + '<span>Voltar ao início</span></a></div>' +
      (loja.oficial ? '' : '<p class="ag-nota ag-nota-demo">' + ico('cadeado') + '<span>Demonstração: este horário ficou reservado só neste aparelho. O consultório não recebeu nada e nenhuma mensagem foi enviada.</span></p>') +
      '</div>';
  }
  /**
   * Consultório: o pedido que não vale mais (recusado, cancelado ou não confirmado antes do horário) ou o horário que já
   * passou. Sem os botões da agenda do celular; "Escolher outro horário" agenda de novo o mesmo atendimento.
   */
  function encerradoOd(ag, s, p, agora) {
    var cancel = (ag.historico || []).filter(function (h) { return h && (h.acao === 'cancelado' || h.acao === 'recusado'); }).pop();
    var recusado = ag.status === 'cancelado' && (ag.recusado === true || Boolean(cancel && cancel.acao === 'recusado'));
    var passou = ag.status !== 'cancelado' && s.st !== 'nao_confirmado';
    var titulo = recusado ? 'O consultório não pôde confirmar este horário'
      : ag.status === 'cancelado' ? 'Este agendamento foi cancelado'
        : s.st === 'nao_confirmado' ? 'O consultório não confirmou esta solicitação' : 'Este horário já passou';
    // O motivo da recusa fica só no painel; o do cancelamento pelo consultório aparece, como em "Meus agendamentos"
    var nota = recusado ? 'O horário ficou livre para outra pessoa. Se ainda precisar, escolha outro horário.'
      : ag.status === 'cancelado' ? (cancel && cancel.por === 'dono' ? 'Cancelado pelo consultório' + (cancel.motivo ? ' · motivo: ' + esc(cancel.motivo) : '') + '. ' : '') +
        'O horário ficou livre para outra pessoa.'
        : s.st === 'nao_confirmado' ? 'O consultório não confirmou esta solicitação antes do horário. Se ainda precisar, escolha outro horário.'
          : 'Para voltar ao consultório, agende um novo horário.';
    return '<div class="ag-ok is-encerrado">' +
      '<div class="ag-ok-cab"><span class="ag-ok-ico">' + ico('info') + '</span>' +
      '<h2 class="ag-h2 ag-ok-tit" tabindex="-1">' + titulo + '</h2>' +
      '<p class="ag-ok-sub">' + esc(UI.maiuscula(UI.dataAmigavel(ag.data, agora.data))) + ', às ' + M.hhmm(ag.ini) + (p ? ', com ' + esc(p.nome) : '') + '.</p>' +
      '<p class="ag-ok-aguarda">' + UI.pill(s.st, s.txt) + '<span>' + nota + '</span></p></div>' +
      avisos() +
      '<p class="ag-ok-guarde">' + ico('info') + '<span>Código do agendamento: <strong>' + esc(M.codigoTexto(ag.codigo)) + '</strong></span></p>' +
      linhasOd(ag) +
      '<div class="ag-acoes-ag"><button type="button" class="btn btn-cor" data-acao="outro-horario" data-id="' + esc(ag.id) + '">' + ico('calendario') +
      '<span>' + (passou ? 'Agendar de novo' : 'Escolher outro horário') + '</span></button></div>' +
      '<div class="ag-fim"><a class="btn btn-linha" href="#consultar">' + ico('lista') + '<span>Meus agendamentos</span></a>' +
      '<a class="btn btn-linha" href="' + esc(rotas.site || '/') + '">' + ico('casa') + '<span>Voltar ao início</span></a></div>' +
      '</div>';
  }
  TELAS.confirmado = function () {
    var ag = M.agendamento(db, estado.feito);
    if (OD) return confirmadoOd(ag);
    var p = M.profissional(db, ag.profissional);
    var agora = UI.agora(db);
    var titulo = estado.feitoTipo === 'remarcado' ? 'Agendamento remarcado com sucesso!' : 'Agendamento confirmado com sucesso!';
    var codigo = M.codigoTexto(ag.codigo);
    return '<div class="ag-ok">' +
      '<div class="ag-ok-cab"><span class="ag-ok-ico">' + ico('check') + '</span>' +
      '<h2 class="ag-h2 ag-ok-tit" tabindex="-1">' + titulo + '</h2>' +
      '<p class="ag-ok-sub">' + esc(UI.maiuscula(UI.dataAmigavel(ag.data, agora.data))) + ', às ' + M.hhmm(ag.ini) + (p ? ', com ' + esc(p.nome) : '') + '.</p></div>' +
      avisos() +
      '<div class="ag-codigo"><div><span class="ag-codigo-rot">Código do agendamento</span><strong class="ag-codigo-txt">' + esc(codigo) + '</strong></div>' +
      '<button type="button" class="btn btn-linha btn-sm" data-acao="copiar" data-texto="' + esc(codigo) + '">' + ico('copiar') + '<span>Copiar</span></button></div>' +
      '<p class="ag-ok-guarde">' + ico('info') + '<span>Guarde o código: com ele e o seu WhatsApp você consulta, remarca ou cancela em <a href="#consultar">Meus agendamentos</a>.</span></p>' +
      linhasDoAgendamento(ag) +
      acoesDoAgendamento(ag, agora) +
      '<div class="ag-fim"><a class="btn btn-linha" href="#consultar">' + ico('lista') + '<span>Meus agendamentos</span></a>' +
      '<button type="button" class="btn btn-linha" data-acao="novo">' + ico('mais') + '<span>Fazer outro agendamento</span></button>' +
      '<a class="btn btn-linha" href="' + esc(rotas.site || '/') + '">' + ico('casa') + '<span>Voltar ao início</span></a></div>' +
      (loja.oficial ? '' : '<p class="ag-nota ag-nota-demo">' + ico('cadeado') + '<span>Demonstração: este horário ficou reservado só neste aparelho. A ' + esc(nomeBarbearia()) + ' não recebeu nada e nenhuma mensagem foi enviada.</span></p>') +
      '</div>';
  };

  // ─── Meus agendamentos (consultar pelo código e pelo WhatsApp) ────────────
  function situacaoCliente(ag, agora) {
    if (OD && ag.status === 'pendente') return M.situacaoVisivel(ag, agora) === 'nao_confirmado' ? { st: 'nao_confirmado', txt: 'Não confirmado' } : { st: 'pendente', txt: 'Aguardando confirmação' };
    if (OD && ag.status === 'concluido') return { st: 'concluido', txt: 'Atendido' };
    if (ag.status !== 'confirmado') return { st: ag.status, txt: M.STATUS_TXT[ag.status] || ag.status };
    if (M.minutosAte(agora, ag.data, ag.ini) <= 0) {
      return M.minutosAte(agora, ag.data, ag.fim) > 0 ? { st: 'andamento', txt: 'Em andamento' } : { st: 'passado', txt: 'Horário encerrado' };
    }
    return { st: 'confirmado', txt: 'Confirmado' };
  }
  function telaConsultar() {
    var agora = UI.agora(db);
    var meusAgs = meus.ler([]).map(function (x) { return x && M.agendamento(db, x.id); }).filter(Boolean);
    var futuro = function (a) { return M.vivo(a) && M.minutosAte(agora, a.data, a.fim) > 0; };
    meusAgs.sort(function (a, b) {
      var fa = futuro(a), fb = futuro(b);
      if (fa !== fb) return fa ? -1 : 1;
      var c = a.data === b.data ? a.ini - b.ini : (a.data < b.data ? -1 : 1);
      return fa ? c : -c;
    });
    var lista = meusAgs.length ? '<ul class="ag-meus">' + meusAgs.map(function (a) {
      var s = situacaoCliente(a, agora);
      var p = M.profissional(db, a.profissional);
      return '<li><button type="button" class="ag-meu" data-acao="ver" data-id="' + esc(a.id) + '">' +
        '<span class="ag-meu-data"><strong>' + esc(UI.dataMini(a.data)) + '</strong><span>' + M.hhmm(a.ini) + '</span></span>' +
        '<span class="ag-meu-txt"><strong>' + esc(UI.nomesServicos(db, a.servicos)) + '</strong><span>' + (p ? 'Com ' + esc(p.nome) + ' · ' : '') + 'Código ' + esc(M.codigoTexto(a.codigo)) + '</span></span>' +
        UI.pill(s.st, s.txt) + ico('proxima', 'ico ag-meu-seta') + '</button></li>';
    }).join('') + '</ul>' : '<p class="ag-vazio-txt">Nenhum agendamento feito neste aparelho ainda.</p>';
    return '<div class="ag-etapa-cab"><button type="button" class="ag-voltar" data-acao="novo">' + ico('anterior') + '<span>' + tx('Agendar um horário', 'Agendar uma consulta') + '</span></button>' +
      '<h2 class="ag-h2" tabindex="-1">Meus agendamentos</h2><p class="ag-dica">Consulte, remarque ou cancele com o código e o WhatsApp informados no agendamento.</p></div>' + avisos() +
      '<form class="ag-form ag-busca" id="ag-busca" novalidate>' +
      campo('codigo', 'Código do agendamento', '<input id="ag-codigo" name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="Ex.: K7Q-F2M" aria-describedby="ag-e-codigo">') +
      campo('bwhats', 'WhatsApp', '<input id="ag-bwhats" name="whats" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(11) 98765-4321" aria-describedby="ag-e-bwhats">') +
      '<button type="submit" class="btn btn-cor btn-bloco">' + ico('busca') + '<span>Buscar agendamento</span></button>' +
      '<p class="ag-alerta" id="ag-busca-msg" role="alert" hidden></p></form>' +
      '<section class="ag-meus-sec" aria-labelledby="ag-meus-tit"><h3 class="ag-grupo" id="ag-meus-tit">Feitos neste aparelho</h3>' + lista + '</section>';
  }
  function telaDetalhe(id) {
    var ag = M.agendamento(db, id);
    var volta = '<button type="button" class="ag-voltar" data-acao="ir" data-etapa="consultar">' + ico('anterior') + '<span>Meus agendamentos</span></button>';
    if (!ag || !liberado(id)) {
      return '<div class="ag-etapa-cab">' + volta + '<h2 class="ag-h2" tabindex="-1">Agendamento não encontrado</h2>' +
        '<p class="ag-dica">Consulte com o código e o WhatsApp informados no agendamento.</p></div>';
    }
    var agora = UI.agora(db);
    var s = situacaoCliente(ag, agora);
    var pode = M.podeAlterar(db, ag, { agora: agora });
    var cancel = (ag.historico || []).filter(function (h) { return h && (h.acao === 'cancelado' || h.acao === 'recusado'); }).pop();
    var novo = '<div class="ag-acoes-ag"><button type="button" class="btn btn-cor" data-acao="novo">' + ico('mais') + '<span>Fazer um novo agendamento</span></button></div>';
    var corpo = ag.status === 'cancelado'
      ? '<p class="ag-nota">' + ico('info') + '<span>' + (cancel && cancel.acao === 'recusado' ? 'O consultório não pôde confirmar este horário' : cancel && cancel.por === 'dono' ? tx('Cancelado pela barbearia', 'Cancelado pelo consultório') : 'Cancelado') +
        (cancel && cancel.motivo && cancel.acao !== 'recusado' ? ' · motivo: ' + esc(cancel.motivo) : '') + '. O horário ficou livre para outra pessoa.</span></p>' + novo
      : s.st === 'confirmado' ? acoesDoAgendamento(ag, agora)
        : s.st === 'pendente' ? '<p class="ag-nota ag-nota-conf">' + ico('relogio') + '<span>Aguardando a confirmação do consultório. O horário fica reservado para você até a resposta.</span></p>' + acoesDoAgendamento(ag, agora)
          : s.st === 'nao_confirmado' ? '<p class="ag-nota">' + ico('info') + '<span>O consultório não confirmou esta solicitação antes do horário. Se ainda precisar, faça um novo agendamento.</span></p>' + novo
            : '<p class="ag-nota">' + ico('info') + '<span>' + esc(pode.motivo || 'Este horário já passou.') + '</span></p>';
    return '<div class="ag-etapa-cab">' + volta + '<h2 class="ag-h2" tabindex="-1">Seu agendamento</h2></div>' + avisos() +
      '<div class="ag-detalhe"><div class="ag-detalhe-topo">' + UI.pill(s.st, s.txt) + '<span class="ag-cod">Código <strong>' + esc(M.codigoTexto(ag.codigo)) + '</strong></span></div>' +
      linhasDoAgendamento(ag) + '</div>' + corpo;
  }
  function buscarAgendamento(f) {
    var cod = f.elements.codigo.value;
    var w = f.elements.whats.value;
    var aviso2 = UI.$('ag-busca-msg');
    var mostrarErro = function (t, campoErr) {
      aviso2.innerHTML = ico('alerta') + '<span>' + esc(t) + '</span>';
      aviso2.hidden = false;
      if (campoErr) UI.focar(campoErr);
    };
    if (!cod.trim()) return mostrarErro('Informe o código do agendamento.', f.elements.codigo);
    if (!M.whatsValido(w)) return mostrarErro('Informe o WhatsApp com DDD, como (11) 98765-4321.', f.elements.whats);
    if (ocupado) return;
    ocupado = true;
    loja.consultar(cod, w).then(function (r) {
      ocupado = false;
      r = r || { ok: false };
      if (r.db) db = r.db;
      if (!r.ok || !r.agendamento) return mostrarErro((r.erros && r.erros[0]) || 'Não encontramos um agendamento com esse código e esse WhatsApp. Confira os dois.');
      estado.liberados[r.agendamento.id] = true;
      guardar();
      ir('agendamento-' + r.agendamento.id);
    });
  }

  // ─── Cancelar e remarcar ──────────────────────────────────────────────────
  function perguntarCancelar(id) {
    var ag = M.agendamento(db, id);
    if (!ag) return;
    var pode = M.podeAlterar(db, ag, { agora: UI.agora(db), acao: 'cancelar' });
    if (!pode.ok) {
      dlg.abrir('<h2 class="ag-dlg-tit" id="ag-dialogo-tit">Não dá para cancelar por aqui</h2><p class="ag-dlg-txt">' + esc(pode.motivo) + '</p>' +
        '<div class="ag-dlg-acoes"><button type="button" class="btn btn-cor" data-fechar>Entendi</button></div>');
      return;
    }
    dlg.abrir('<h2 class="ag-dlg-tit" id="ag-dialogo-tit">' + (ag.status === 'pendente' ? 'Cancelar esta solicitação?' : 'Cancelar este agendamento?') + '</h2>' +
      '<p class="ag-dlg-txt"><strong>' + esc(UI.nomesServicos(db, ag.servicos)) + '</strong><br>' + esc(UI.maiuscula(M.textoData(ag.data))) + ', às ' + M.hhmm(ag.ini) + '.</p>' +
      // No consultório, sem campo de motivo: o paciente não precisa explicar (nem contar nada de saúde) para cancelar
      (OD ? '' : '<div class="campo"><label for="ag-motivo">Motivo <span class="opcional">(opcional)</span></label><input id="ag-motivo" maxlength="140" autocomplete="off"></div>') +
      '<p class="ag-dlg-txt ag-suave">O horário fica livre para outra pessoa.</p>' +
      '<div class="ag-dlg-acoes"><button type="button" class="btn btn-linha" data-fechar>Manter o agendamento</button>' +
      '<button type="button" class="btn ag-btn-perigo-cheio" data-acao="cancelar-sim" data-id="' + esc(id) + '">' + ico('fechar') + '<span>Sim, cancelar</span></button></div>');
  }
  function cancelarDeVez(id) {
    var motivo = OD ? '' : (UI.$('ag-motivo') || {}).value || '';
    var pedido = (M.agendamento(db, id) || {}).status === 'pendente';
    if (ocupado) return;
    ocupado = true;
    loja.executar('cancelar', { id: id, motivo: motivo }).then(function (r) {
      ocupado = false;
      r = r || { ok: false };
      db = r.db || loja.carregar();
      dlg.fechar();
      if (!r.ok) { aviso = (r.erros || []).join(' ') || 'Não foi possível cancelar. Tente de novo.'; mostrar(true); return; }
      estado.liberados[id] = true;
      if (estado.feito === id) estado.feito = null;
      avisoOk = pedido ? 'Solicitação cancelada. O horário ficou livre.' : 'Agendamento cancelado. O horário ficou livre.';
      if (hashAtual() === 'agendamento-' + id) mostrar(true); else ir('agendamento-' + id);
    });
  }
  function remarcar(id) {
    var ag = M.agendamento(db, id);
    if (!ag) return;
    var pode = M.podeAlterar(db, ag, { agora: UI.agora(db), acao: 'remarcar' });
    if (!pode.ok) { aviso = pode.motivo; mostrar(true); return; }
    recomecar();
    estado.remarcar = id;
    estado.liberados[id] = true;
    estado.servicos = ag.servicos.slice();
    estado.profissional = ag.escolhaAutomatica ? 'qualquer' : ag.profissional;
    estado.cliente = { nome: ag.cliente.nome, whats: M.formatarWhats(ag.cliente.whats), obs: ag.cliente.obs || '' };
    ir('data');
  }
  /**
   * Consultório: agenda de novo o atendimento que não vale mais (recusado, cancelado, não confirmado ou que já passou):
   * o mesmo atendimento e o mesmo profissional, se ainda estão disponíveis, e o nome e o WhatsApp já preenchidos.
   */
  function outroHorario(id) {
    var ag = M.agendamento(db, id);
    recomecar();
    if (ag) {
      estado.liberados[id] = true;
      var ids = (ag.servicos || []).slice();
      var ativos = M.servicosDe(db, ids).filter(function (x) { return x.ativo !== false; });
      var aptos = ids.length && ativos.length === ids.length ? M.profissionaisAptos(db, ids) : [];
      if (aptos.length) {
        estado.servicos = ids;
        estado.profissional = ag.escolhaAutomatica ? 'qualquer' : aptos.some(function (x) { return x.id === ag.profissional; }) ? ag.profissional : null;
      }
      var c = ag.cliente || {};
      if (c.nome) estado.cliente = { nome: String(c.nome), whats: c.whats ? M.formatarWhats(c.whats) : '', obs: '' };
    }
    ir(limite());
  }
  function desistir() {
    var id = estado.remarcar;
    recomecar();
    if (id) estado.liberados[id] = true;
    ir(id ? 'agendamento-' + id : 'servico');
  }
  function voltar() {
    var i = ordem(atual);
    if (estado.remarcar && atual === 'profissional') return ir('agendamento-' + estado.remarcar);
    if (OD && estado.remarcar && atual === 'data' && ordem('profissional') < 0) return ir('agendamento-' + estado.remarcar);
    var alvo = i > 0 ? ETAPAS[i - 1].id : 'servico';
    if (estado.remarcar && alvo === 'dados') alvo = OD ? 'data' : 'horario';
    ir(alvo);
  }
  function continuar() {
    if (OD) return continuarOd();
    if (atual === 'servico') {
      if (!estado.servicos.length) return dica('Escolha pelo menos um serviço.');
      if (preferido && !estado.profissional && M.profissionaisAptos(db, estado.servicos).some(function (p) { return p.id === preferido; })) estado.profissional = preferido;
      return ir('profissional');
    }
    if (atual === 'profissional') { if (!estado.profissional) return dica('Escolha um profissional ou "Qualquer profissional disponível".'); return ir('data'); }
    if (atual === 'data') { if (!estado.data) return dica('Escolha um dia no calendário.'); return ir('horario'); }
    if (atual === 'horario') { if (estado.ini === null) return dica('Escolha um horário.'); return ir(estado.remarcar ? 'revisao' : 'dados'); }
    if (atual === 'dados') return enviarDados();
  }
  function continuarOd() {
    if (atual === 'servico') {
      if (!estado.servicos.length) return dica('Escolha o atendimento.');
      return ir(ordem('profissional') < 0 || estado.profissional ? 'data' : 'profissional');
    }
    if (atual === 'profissional') { if (!estado.profissional) return dica('Escolha um profissional ou "Primeiro profissional disponível".'); return ir('data'); }
    if (atual === 'data') {
      if (!estado.data) return dica('Escolha um dia no calendário.');
      if (estado.ini === null) { UI.rolarAte(UI.$('ag-horas'), 16); return dica('Escolha um horário.'); }
      return ir(estado.remarcar ? 'revisao' : 'dados');
    }
    if (atual === 'dados') return enviarDados();
  }

  // ─── Indicador de etapas, resumo (computador) e barra fixa (celular) ─────
  function pintarProgresso(id) {
    var i = ordem(id);
    progresso.hidden = i < 0;
    if (i < 0) { progresso.innerHTML = ''; return; }
    var lim = ordem(limite());
    if (OD) progresso.setAttribute('data-n', ETAPAS.length);
    progresso.innerHTML = ETAPAS.map(function (e, k) {
      var mantido = !!estado.remarcar && (e.id === 'servico' || e.id === 'dados');
      var feito = k < i || id === 'confirmado' || mantido;
      var cls = 'ag-pg' + (k === i ? ' is-atual' : '') + (feito && k !== i ? ' is-feito' : '');
      var marcaHtml = '<span class="ag-pg-n" aria-hidden="true">' + (feito && k !== i ? ico('check') : (k + 1)) + '</span><span class="ag-pg-nome">' + e.nome + '</span>';
      var sr = k === i ? ' (etapa atual)' : feito ? ' (feita)' : '';
      var pode = id !== 'confirmado' && k !== i && k <= lim && !mantido && e.id !== 'confirmado';
      if (pode) return '<li class="' + cls + '"><button type="button" data-acao="ir" data-etapa="' + e.id + '">' + marcaHtml + '<span class="sr">' + sr + ': voltar para esta etapa</span></button></li>';
      return '<li class="' + cls + '"' + (k === i ? ' aria-current="step"' : '') + '><span class="ag-pg-in">' + marcaHtml + '<span class="sr">' + sr + '</span></span></li>';
    }).join('');
  }
  function botaoContinuar(id) {
    var pronto = id === 'servico' ? estado.servicos.length > 0 : id === 'profissional' ? !!estado.profissional : id === 'data' ? !!estado.data && (!OD || estado.ini !== null) : id === 'horario' ? estado.ini !== null : true;
    return '<button type="button" class="btn btn-cor ag-continuar" data-acao="continuar"' + (pronto ? '' : ' aria-disabled="true"') + '><span>' + (id === 'dados' ? 'Revisar' : 'Continuar') + '</span>' + ico('seta') + '</button>';
  }
  function pintarResumo(id) {
    var mostra = ordem(id) >= 0 && id !== 'confirmado';
    resumo.hidden = !mostra;
    if (!mostra) { resumo.innerHTML = ''; return; }
    var servs = M.servicosDe(db, estado.servicos);
    var itens = servs.length
      ? servs.map(function (s) { return '<li>' + ico(s.icone || tx('tesoura', 'dente')) + '<span><strong>' + esc(s.nome) + '</strong><small>' + esc(M.textoDuracao(s.duracao)) + '</small></span></li>'; }).join('')
      : '<li class="ag-res-vazio">' + ico(tx('tesoura', 'dente')) + '<span>' + tx('Nenhum serviço escolhido', 'Nenhum atendimento escolhido') + '</span></li>';
    var quem = nomeProfissional();
    if (quem) itens += '<li>' + ico('usuario') + '<span>' + esc(quem === 'Qualquer profissional' ? 'Qualquer profissional disponível' : quem) + '</span></li>';
    if (estado.data) itens += '<li>' + ico('calendario') + '<span>' + esc(UI.maiuscula(M.textoData(estado.data))) + '</span></li>';
    if (estado.ini !== null) itens += '<li>' + ico('relogio') + '<span>' + M.hhmm(estado.ini) + ' às ' + M.hhmm(estado.ini + M.duracaoTotal(db, estado.servicos)) + '</span></li>';
    var totais = servs.length ? '<p class="ag-res-total"><span>Duração</span><strong>' + esc(M.textoDuracao(M.duracaoTotal(db, estado.servicos))) + '</strong></p>' +
      (OD ? '<p class="ag-res-total"><span>Confirmação</span><strong>' + (M.pedeConfirmacao(db, estado.servicos) ? 'Pelo consultório' : 'Na hora') + '</strong></p>'
        : '<p class="ag-res-total"><span>Valor</span><strong>' + esc(valorTexto() === 'Valor definido pela barbearia' ? 'Definido pela barbearia' : valorTexto()) + '</strong></p>') : '';
    resumo.innerHTML = '<div class="ag-res-caixa"><h2 class="ag-res-tit">' + (estado.remarcar ? 'Remarcação' : 'Seu agendamento') + '</h2>' +
      '<ul class="ag-res-lista">' + itens + '</ul>' + totais + (id === 'revisao' ? '' : botaoContinuar(id)) + '</div>';
  }
  function textoBarra() {
    var n = estado.servicos.length;
    var nomes = n === 1 ? M.servico(db, estado.servicos[0]).nome : n + ' serviços';
    var partes = [];
    if (estado.data) partes.push(UI.dataMini(estado.data) + (estado.ini !== null ? ' às ' + M.hhmm(estado.ini) : ''));
    if (nomeProfissional()) partes.push(nomeProfissional());
    var v = M.valorTotal(db, estado.servicos);
    var linha2 = partes.length ? partes.join(' · ') : v !== null ? M.moeda(v) : n > 1 ? UI.nomesServicos(db, estado.servicos) : 'Tempo estimado';
    return '<strong>' + esc(nomes) + ' · ' + esc(M.textoDuracao(M.duracaoTotal(db, estado.servicos))) + '</strong><span>' + esc(linha2) + '</span>';
  }
  function pintarBarra(id) {
    var mostra = ['servico', 'profissional', 'data', 'horario', 'dados'].indexOf(id) >= 0 && estado.servicos.length > 0;
    barra.hidden = !mostra;
    document.body.classList.toggle('com-barra', mostra);
    if (!mostra) { barra.innerHTML = ''; return; }
    barra.innerHTML = '<div class="ag-barra-in"><p class="ag-barra-txt">' + textoBarra() + '</p>' + botaoContinuar(id) + '</div>';
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { document.documentElement.style.setProperty('--barra-h', barra.offsetHeight + 'px'); });
  }

  // ─── Ligações que dependem da tela montada ────────────────────────────────
  function ligar(id) {
    if (id === 'dados') {
      var f = UI.$('ag-form');
      UI.mascaraWhats(f.elements.whats);
      f.addEventListener('input', function (e) {
        var n = e.target.name;
        if (!n) return;
        estado.cliente[n] = e.target.value;
        if (n === 'obs') { var c = UI.$('ag-obs-n'); if (c) c.textContent = e.target.value.length; }
        if (e.target.getAttribute('aria-invalid') === 'true') { e.target.setAttribute('aria-invalid', 'false'); var er = UI.$('ag-e-' + n); if (er) er.hidden = true; }
        guardar();
      });
      f.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); enviarDados(); } });
      f.addEventListener('submit', function (e) { e.preventDefault(); enviarDados(); });
    }
    if (id === 'data') {
      var grade = tela.querySelector('.ag-cal-dias');
      if (grade) {
        grade.addEventListener('keydown', function (e) {
          var b = e.target.closest('.ag-dia');
          if (!b) return;
          var d = b.getAttribute('data-data');
          var passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          var nova = null;
          if (passos[e.key] !== undefined) nova = M.somarDias(d, passos[e.key]);
          else if (e.key === 'Home') nova = M.somarDias(d, -M.diaDaSemana(d));
          else if (e.key === 'End') nova = M.somarDias(d, 6 - M.diaDaSemana(d));
          else if (e.key === 'PageUp' || e.key === 'PageDown') {
            var p = d.split('-');
            var mm = Number(p[1]) + (e.key === 'PageDown' ? 1 : -1);
            var aa = Number(p[0]) + (mm > 12 ? 1 : mm < 1 ? -1 : 0);
            mm = mm > 12 ? 1 : mm < 1 ? 12 : mm;
            nova = aa + '-' + M.pad(mm) + '-01';
          }
          if (!nova) return;
          e.preventDefault();
          moverFocoCal(nova);
        });
      }
    }
    if (id === 'consultar') {
      var busca = UI.$('ag-busca');
      UI.mascaraWhats(busca.elements.whats);
      busca.elements.codigo.addEventListener('input', function (e) {
        var v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (!(e.inputType && e.inputType.indexOf('delete') === 0)) e.target.value = v.length > 3 ? v.slice(0, 3) + '-' + v.slice(3) : v;
      });
      busca.addEventListener('submit', function (e) { e.preventDefault(); buscarAgendamento(busca); });
    }
  }

  // ─── Cliques (um só ouvinte para a página toda) ───────────────────────────
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-acao]');
    if (!b) return;
    var acao = b.getAttribute('data-acao');
    var id = b.getAttribute('data-id');
    if (b.getAttribute('aria-disabled') === 'true' && acao !== 'dia') { e.preventDefault(); if (acao === 'continuar') continuar(); return; }
    if (acao === 'servico') return OD ? escolherAtendimento(id) : alternarServico(id);
    if (acao === 'profissional') return escolherProfissional(id);
    if (acao === 'mes') return mudarMes(Number(b.getAttribute('data-d')));
    if (acao === 'dia' || acao === 'dia-atalho') return escolherDia(b.getAttribute('data-data'));
    if (acao === 'hora') return escolherHora(Number(b.getAttribute('data-ini')));
    if (acao === 'continuar') return continuar();
    if (acao === 'voltar') return voltar();
    if (acao === 'ir') return ir(b.getAttribute('data-etapa'));
    if (acao === 'confirmar') return confirmar(b);
    if (acao === 'ver') return ir('agendamento-' + id);
    if (acao === 'remarcar') return remarcar(id);
    if (acao === 'cancelar') return perguntarCancelar(id);
    if (acao === 'cancelar-sim') return cancelarDeVez(id);
    if (acao === 'desistir') return desistir();
    if (acao === 'novo') { recomecar(); return ir('servico'); }
    if (OD && acao === 'outro-horario') return outroHorario(id);
    if (acao === 'copiar') {
      return UI.copiar(b.getAttribute('data-texto') || '').then(function (ok) {
        var s = b.querySelector('span');
        if (s) s.textContent = ok ? 'Copiado' : 'Anote o código';
        UI.anunciar(anuncio, ok ? 'Código copiado.' : 'Não foi possível copiar. Anote o código.');
        setTimeout(function () { if (s) s.textContent = 'Copiar'; }, 2500);
      });
    }
    if (acao === 'ics') {
      var ag = M.agendamento(db, id);
      if (!ag) return;
      UI.baixar('agendamento-' + ag.codigo + '.ics', UI.ics(UI.eventoDe(db, ag)), 'text/calendar;charset=utf-8');
      UI.anunciar(anuncio, 'Arquivo da agenda baixado. Abra o arquivo para adicionar o horário ao calendário.');
    }
  });

  // ─── Outra aba (ou o painel do dono) mudou a agenda ───────────────────────
  loja.aoMudar(function (novo) {
    db = novo;
    if (atual === 'dados' || dlg.aberta()) return; // não atrapalha quem está digitando
    mostrar(false);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || atual === 'dados' || dlg.aberta()) return;
    db = loja.carregar();
    mostrar(false);
  });

  // ─── Início: ?servico=s2 (botão "Agendar" do serviço no site) e, opcional, &data=AAAA-MM-DD&hora=HH:MM ──
  function inicio() {
    var q = {};
    location.search.slice(1).split('&').forEach(function (par) {
      var kv = par.split('=');
      if (!kv[0]) return;
      try { q[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' ')); } catch (e) { /* parâmetro inválido */ }
    });
    var destino = '';
    var s = q.servico ? M.servico(db, q.servico) : null;
    var prof = q.profissional ? M.profissional(db, q.profissional) : null;
    if (prof && prof.ativo !== false && !s) {
      recomecar();
      preferido = prof.id;
      destino = 'servico';
      avisoOk = 'Agendando com ' + prof.nome + tx(': escolha o serviço.', ': escolha o atendimento.');
    }
    if (s && s.ativo !== false) {
      recomecar();
      estado.servicos = [s.id];
      destino = 'profissional';
      if (OD) {
        // Consultório: quando só um profissional faz o atendimento (ou a etapa não existe), ele já fica escolhido
        var aptos = M.profissionaisAptos(db, estado.servicos);
        if (aptos.length === 1) estado.profissional = aptos[0].id;
        else if (ordem('profissional') < 0 && aptos.length) estado.profissional = 'qualquer';
        if (estado.profissional) destino = 'data';
      }
      if (q.data && q.hora && M.dataValida(q.data)) {
        var ini = M.paraMin(q.hora);
        estado.profissional = OD && estado.profissional ? estado.profissional : 'qualquer';
        destino = 'data';
        if (situacao(q.data).status === 'livre') {
          estado.data = q.data;
          estado.mes = q.data.slice(0, 7);
          destino = OD ? 'data' : 'horario';
          if (gradeDoDia().some(function (x) { return x.ini === ini && x.livre; })) { estado.ini = ini; destino = 'dados'; }
          else aviso = 'Esse horário não está mais livre. Escolha outro.';
        }
      }
    }
    if (location.search) history.replaceState(null, '', location.pathname + (destino ? '#' + destino : location.hash));
    mostrar(false);
  }
  // Versão oficial: antes, busca no servidor os agendamentos feitos neste aparelho (para "Meus agendamentos")
  if (loja.pronto) loja.pronto().then(function () { db = loja.carregar(); inicio(); }, inicio);
  else inicio();
})();
