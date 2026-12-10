/**
 * Páginas da versão oficial do agendamento (barbearias e consultórios de odontologia que fecharam com a GBL), em
 * /s/<código>:
 *   /agendar      o cliente agenda de verdade (as mesmas etapas da demonstração, sem os avisos de demonstração)
 *   /painel       o painel do dono, com senha (ou a página de entrar)
 *   /privacidade  o que a página guarda e para quê
 * Mesmo tema, fontes e ícone do site da empresa. Sem faixa da GBL e sem nada de exemplo: os dados vêm da conta
 * (src/agenda/contas.js). Sem estilo nem script em linha (mesma política de segurança das prévias).
 * No consultório (conta.nicho = 'odontologia'), as palavras mudam (consulta, paciente, atendimento) e o rodapé
 * mostra o responsável técnico e o CRO informados pela GBL na ativação.
 */
const pagina = require('../site/pagina');
const temas = require('../site/temas');
const pj = require('../site/projeto');
const { icone } = require('../site/icones');
const M = require('./motor');
const paginas = require('./paginas');

const esc = pagina.esc;
// O resumo ao lado das etapas (o agendar.js o preenche); na odontologia, dentro do trilho com o quadro do consultório
const RESUMO = '<aside class="ag-resumo" id="ag-resumo" aria-label="Resumo do agendamento"></aside>';

/** "da <nome>" com a preposição do nome: "do Studio...", "da Barbearia...", "de Dom..." (src/site/criativo/comum.js) */
const daEmpresa = (nome) => `${require('../site/criativo/comum').artigoDoNome(nome).de} ${esc(nome)}`;

/** Endereços dos arquivos: os do sistema (fontes, estilos) e os desta barbearia (tema e ícone). */
function rotasOficiais(codigo) {
  return {
    css: '/p/arquivos/v2/site.css', js: '/p/arquivos/v2/site.js', tema: `/s/${codigo}/tema.css`, icone: `/s/${codigo}/icone.svg`,
    fonteHtml: (a) => `/p/arquivos/${a}`, fonteCss: (a) => `/p/arquivos/${a}`, foto: () => ''
  };
}
/** O contexto do site (nome, tema, endereço) a partir do visual da conta. */
const contexto = (visual) => pagina.contexto(visual, { modo: 'oficial', rotas: rotasOficiais(visual.previa.slug) });
/** O tema (cores e fontes) e o ícone desta barbearia. */
const css = (visual) => pagina.css(visual, { rotas: rotasOficiais(visual.previa.slug) });
const iconeSvg = (visual) => pagina.iconeSvg(visual);

function cabeca(c, { titulo, script = '', extra = '' }) {
  const preload = paginas.fonteDoTitulo(c);
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  const codigo = c.pv.slug;
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="same-origin">
<title>${esc(titulo)}</title>
<meta name="theme-color" content="${esc(cores.v.fundo)}">
<link rel="preload" href="${esc(c.r.fonteHtml(preload))}" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/s/${esc(codigo)}/icone.svg" type="image/svg+xml">
<link rel="stylesheet" href="/p/arquivos/v2/site.css">
<link rel="stylesheet" href="${esc(paginas.rota('agenda.css'))}">
<link rel="stylesheet" href="/s/${esc(codigo)}/tema.css">${extra}
${script ? `<script src="${esc(paginas.rota(script))}" defer></script>\n` : ''}</head>`;
}
function classes(c, extra) {
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  return [`cantos-${c.d.cantos}`, `base-${cores.base}`, `par-${c.d.fontes}`, extra].join(' ');
}
/** Para onde o logo leva: o site da empresa (se a GBL informou) ou a própria página de agendamento. */
const inicioDe = (conta) => conta.siteUrl || `/s/${conta.codigo}/agendar`;
/** Conta de consultório de odontologia? */
const ehOd = (conta) => Boolean(conta && conta.nicho === 'odontologia');
/** "Responsável técnico: Dra. Ana Lima · CRO-SP 12345" em HTML, com o CRO sem quebrar no meio (só no consultório, com os dois informados). */
function linhaRt(conta) {
  const k = ehOd(conta) && conta.consultorio ? conta.consultorio : null;
  if (!k || !k.responsavel || !k.cro) return '';
  return `Responsável técnico: ${esc(k.responsavel)} · <span class="of-cro">${esc(k.cro)}</span>`;
}
// logo: o desenho no lugar do ícone do nicho (o monograma do consultório na página de agendamento da odontologia)
function marca(c, href, rotulo, logo = '') {
  return `<a class="logo${c.n.length > 26 ? ' logo-longo' : ''}" href="${esc(href)}" aria-label="${esc(`${c.n}, ${rotulo}`)}">${logo || `<span class="logo-marca">${icone(c.seg.icone)}</span>`}<span class="logo-nome">${esc(c.n)}</span></a>`;
}
/** "Segunda a sexta: 09:00 às 19:00" a partir do horário que o dono salvou (sem horário confirmado, nada). */
function linhasDoHorario(db) {
  const cf = (db && db.config) || {};
  if (cf.horarioConfirmado === false) return [];
  const f = cf.funcionamento || {};
  const texto = (k) => {
    const faixas = M.normalizar(f[k] || f[String(k)]);
    return faixas.length ? faixas.map(x => `${M.hhmm(x[0])} às ${M.hhmm(x[1])}`).join(', ') : 'Fechado';
  };
  const ordem = [1, 2, 3, 4, 5, 6, 0];
  const linhas = [];
  for (const k of ordem) {
    const t = texto(k);
    const ultima = linhas[linhas.length - 1];
    if (ultima && ultima.t === t) ultima.ate = k; else linhas.push({ de: k, ate: k, t });
  }
  return linhas.map(l => ({ dia: l.de === l.ate ? M.DIAS_TXT[l.de] : `${M.DIAS_TXT[l.de]} a ${M.DIAS_TXT[l.ate].toLowerCase()}`, horas: l.t }));
}
function rodape(c, conta, db, logo = '') {
  const ano = new Date().getUTCFullYear();
  const horario = linhasDoHorario(db);
  return `<footer class="rodape ag-rodape">
  <div class="wrap">
    <div class="rodape-in">
      <div class="rodape-marca">${marca(c, inicioDe(conta), 'página inicial', logo)}<p>${esc(c.endereco)}</p></div>
      ${horario.length ? `<div><h2 class="rodape-tit">Horário</h2>${horario.map(h => `<p>${esc(h.dia)}: ${esc(h.horas)}</p>`).join('')}</div>` : ''}
    </div>
    <div class="rodape-base"><p>© ${ano} ${esc(pj.comPonto(c.n))} <a href="/s/${esc(conta.codigo)}/privacidade">Privacidade</a></p>${linhaRt(conta) ? `<p class="of-rt">${linhaRt(conta)}</p>` : ''}</div>
  </div>
</footer>`;
}
const mapaDe = (conta) => (/^https:\/\//i.test(String(conta.empresa && conta.empresa.mapa || '')) ? conta.empresa.mapa : '');

// ─── /s/<código>/agendar ─────────────────────────────────────────────────────
/** previaDono: a agenda está fechada, mas quem abriu é o dono (ou a GBL): mostra a página com um aviso. */
function paginaAgendar(visual, { conta, publico, previaDono = false }) {
  const c = contexto(visual);
  const cod = conta.codigo;
  const od = ehOd(conta);
  const dados = {
    base: publico, oficial: true, api: `/s/${cod}/api`, mapa: mapaDe(conta), icones: paginas.iconesPara(publico),
    rotas: { site: inicioDe(conta), agendar: `/s/${cod}/agendar`, privacidade: `/s/${cod}/privacidade` }
  };
  // Odontologia: o monograma no logo e o quadro ao lado das etapas, só com texto (src/site/odontologia.js e odontologia-agenda.css)
  const ag = od ? require('../site/odontologia').agendamento(visual, c, { rt: conta.consultorio }) : { classes: '', logo: '', quadro: '' };
  const extra = od ? `\n<link rel="stylesheet" href="${esc(paginas.rota('odontologia-agenda.css'))}">` : '';
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, od ? `pg-agendar ${ag.classes}` : 'pg-agendar')}">
${cabeca(c, { titulo: `${od ? 'Agendar consulta' : 'Agendar horário'} · ${c.n}`, script: 'oficial-agendar.js', extra })}
<body class="ag-corpo" data-modo="oficial" data-pagina="agendar" data-nome="${esc(c.n)}"${od ? ' data-nicho="odontologia"' : ''}>
<a class="pular" href="#ag-tela">Pular para o agendamento</a>
<header class="topo topo-solido ag-topo" id="topo">
  <div class="wrap topo-in">
    ${marca(c, inicioDe(conta), 'página inicial', ag.logo)}
    <nav class="ag-nav" aria-label="Agendamento">
      <a class="btn btn-linha btn-sm" href="#consultar" id="ag-meus">${icone('calendario')}<span>Meus agendamentos</span></a>
    </nav>
  </div>
</header>
${previaDono ? `<div class="ag-aviso of-previa" role="note"><div class="wrap">${icone('info')}<p><strong>Agenda fechada para ${od ? 'pacientes' : 'clientes'}.</strong> Só quem entrou no painel vê esta página. Um agendamento feito aqui entra na agenda de verdade: cancele depois do teste.</p></div></div>` : ''}
<main id="conteudo" class="ag">
  <div class="wrap ag-grade">
    <div class="ag-principal">
      <header class="ag-cab">
        <p class="rotulo">Agendamento online</p>
        <h1 class="ag-h1">${od ? 'Agende sua consulta' : 'Agende seu horário'}</h1>
        <p class="ag-sub">${icone('local')}<span>${esc(c.n)}${c.endereco ? ` · ${esc(c.endereco)}` : ''}</span></p>
      </header>
      <ol class="ag-progresso" id="ag-progresso" aria-label="Etapas do agendamento"></ol>
      <div class="ag-tela" id="ag-tela" tabindex="-1">
        <p class="ag-carregando">${icone('relogio')}<span>Carregando os horários livres…</span></p>
        <noscript><p class="ag-erro-geral">Para agendar, ative o JavaScript do navegador.</p></noscript>
      </div>
      <p class="ag-nota of-privacidade">${icone('cadeado')}<span>${od
    ? 'Seu nome e seu WhatsApp são usados só pelo consultório, para cuidar da sua consulta. Não pedimos informações de saúde.'
    : `Seu nome e seu WhatsApp vão só para a ${esc(c.n)}, para cuidar do seu agendamento.`} <a href="/s/${esc(cod)}/privacidade">Como seus dados são usados</a></span></p>
    </div>
    ${ag.quadro ? `<div class="od-trilho">\n      ${RESUMO}\n      ${ag.quadro}\n    </div>` : RESUMO}
  </div>
</main>
<div class="ag-barra" id="ag-barra" hidden></div>
<p class="sr" id="ag-anuncio" aria-live="polite"></p>
${rodape(c, conta, publico, ag.logo)}
<dialog class="ag-dialogo" id="ag-dialogo" aria-labelledby="ag-dialogo-tit"></dialog>
<script type="application/json" id="agenda-dados">${paginas.jsonSeguro(dados)}</script>
</body>
</html>`;
}

// ─── /s/<código>/painel ──────────────────────────────────────────────────────
function paginaPainel(visual, { conta, db, sessao, rev = 0 }) {
  const c = contexto(visual);
  const cod = conta.codigo;
  const od = ehOd(conta);
  const abas = od
    ? [['inicio', 'Início', 'grafico'], ['agenda', 'Agenda', 'calendario'], ['clientes', 'Pacientes', 'pessoas'], ['profissionais', 'Profissionais', 'usuario'], ['servicos', 'Atendimentos', 'dente'], ['funcionamento', 'Funcionamento', 'relogio']]
    : [['inicio', 'Início', 'grafico'], ['agenda', 'Agenda', 'calendario'], ['clientes', 'Clientes', 'pessoas'], ['profissionais', 'Profissionais', 'usuario'], ['servicos', 'Serviços', 'tesoura'], ['funcionamento', 'Funcionamento', 'relogio']];
  const casa = od ? 'Painel do consultório' : 'Painel da barbearia';
  const dados = {
    base: db, oficial: true, api: `/s/${cod}/api`, rev, mapa: mapaDe(conta), icones: paginas.iconesPara(db),
    rotas: { site: inicioDe(conta), agendar: `/s/${cod}/agendar`, painel: `/s/${cod}/painel` },
    conta: { agendaAberta: Boolean(conta.agendaAberta), situacao: conta.situacao, sessao: sessao.tipo, senhaInicial: Boolean(conta.senha && conta.senha.inicial), pendencias: M.pendencias(db) }
  };
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, 'pg-painel')}">
${cabeca(c, { titulo: `${casa} · ${c.n}`, script: 'oficial-painel.js' })}
<body class="pn-corpo" data-modo="oficial" data-pagina="painel" data-nome="${esc(c.n)}"${od ? ' data-nicho="odontologia"' : ''}>
<a class="pular" href="#pn-conteudo">Pular para o conteúdo</a>
${sessao.tipo === 'gbl' ? `<div class="of-faixa-gbl" role="note">${icone('info')}<p><strong>Acesso da GBL.</strong> O que você mudar aqui vale para ${od ? 'o consultório' : `a ${esc(c.n)}`} de verdade e fica registrado.</p></div>` : ''}
<header class="pn-topo" id="topo">
  <div class="pn-topo-in">
    ${marca(c, `/s/${cod}/agendar`, 'abrir o agendamento online')}
    <p class="pn-titulo"><span>${casa}</span></p>
    <div class="pn-topo-acoes">
      <a class="btn btn-linha btn-sm" href="/s/${esc(cod)}/agendar" target="_blank" rel="noopener">${icone('olho')}<span>${od ? 'Ver como paciente' : 'Ver como cliente'}</span></a>
      ${sessao.tipo === 'dono' ? `<button class="btn btn-linha btn-sm" type="button" id="pn-senha">${icone('cadeado')}<span>Senha</span></button>` : ''}
      ${sessao.tipo === 'dono'
    ? `<form class="of-sair" method="post" action="/s/${esc(cod)}/sair"><button class="btn btn-linha btn-sm" type="submit">${icone('anterior')}<span>Sair</span></button></form>`
    : `<a class="btn btn-linha btn-sm" href="/">${icone('anterior')}<span>Sistema da GBL</span></a>`}
    </div>
  </div>
</header>
<div class="pn">
  <nav class="pn-abas" aria-label="Seções do painel">
    <ul>${abas.map(([id, nome, ico]) => `<li><a class="pn-aba" href="#${id}" data-aba="${id}">${icone(ico)}<span>${esc(nome)}</span></a></li>`).join('')}</ul>
  </nav>
  <main class="pn-conteudo" id="pn-conteudo" tabindex="-1">
    <p class="ag-carregando">${icone('relogio')}<span>Carregando a agenda…</span></p>
    <noscript><p class="ag-erro-geral">Para usar o painel, ative o JavaScript do navegador.</p></noscript>
  </main>
</div>
<p class="sr" id="pn-anuncio" aria-live="polite"></p>
<div class="pn-aviso-flutuante" id="pn-toast" role="status" aria-live="polite" hidden></div>
<dialog class="ag-dialogo pn-dialogo" id="pn-dialogo" aria-labelledby="pn-dialogo-tit"></dialog>
<script type="application/json" id="agenda-dados">${paginas.jsonSeguro(dados)}</script>
</body>
</html>`;
}

// ─── Entrar no painel (formulário simples: funciona sem JavaScript) ──────────
const ERROS_ENTRAR = {
  senha: 'Senha incorreta. Confira e tente de novo.',
  limite: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
  suspensa: 'O painel desta barbearia está suspenso. Fale com a GBL.',
  saiu: ''
};
const ERROS_ENTRAR_OD = { ...ERROS_ENTRAR, suspensa: 'O painel deste consultório está suspenso. Fale com a GBL.' };
function paginaEntrar(visual, { conta, erro = '' }) {
  const c = contexto(visual);
  const cod = conta.codigo;
  const od = ehOd(conta);
  const msg = (od ? ERROS_ENTRAR_OD : ERROS_ENTRAR)[erro] || '';
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, 'pg-entrar')}">
${cabeca(c, { titulo: `Entrar no painel · ${c.n}` })}
<body class="of-corpo" data-modo="oficial" data-pagina="entrar" data-nome="${esc(c.n)}"${od ? ' data-nicho="odontologia"' : ''}>
<main class="of-entrar" id="conteudo">
  <div class="of-cartao">
    ${marca(c, `/s/${cod}/agendar`, 'abrir o agendamento online')}
    <p class="rotulo">${od ? 'Painel do consultório' : 'Painel da barbearia'}</p>
    <h1 class="of-h1">Entrar</h1>
    <p class="of-sub">${od ? 'Agenda, solicitações, pacientes, atendimentos e horários do consultório.' : `Agenda, clientes, serviços e horários ${daEmpresa(c.n)}.`}</p>
    ${msg ? `<p class="ag-alerta" role="alert">${icone('alerta')}<span>${esc(msg)}</span></p>` : ''}
    ${erro === 'saiu' ? `<p class="ag-sucesso" role="status">${icone('check')}<span>Você saiu do painel neste aparelho.</span></p>` : ''}
    <form class="ag-form of-form" method="post" action="/s/${esc(cod)}/entrar">
      <input type="text" name="usuario" value="${esc(cod)}" autocomplete="username" hidden>
      <div class="campo"><label for="of-senha">Senha</label><input id="of-senha" name="senha" type="password" autocomplete="current-password" maxlength="200" required${msg && erro !== 'saiu' ? ' aria-invalid="true"' : ''}></div>
      <button type="submit" class="btn btn-cor btn-bloco">${icone('cadeado')}<span>Entrar</span></button>
    </form>
    <p class="ag-nota">${icone('info')}<span>Esqueceu a senha? Peça uma nova para a GBL. A senha antiga para de valer em todos os aparelhos.</span></p>
  </div>
</main>
</body>
</html>`;
}

// ─── Agenda fechada, conta suspensa, arquivo danificado ──────────────────────
function paginaAviso(visual, { conta, titulo, texto, mostrarContato = true }) {
  const c = contexto(visual);
  const tel = c.telefone && c.tel ? `<p><a class="btn btn-cor" href="${esc(c.tel)}">${icone('telefone')}<span>${ehOd(conta) ? 'Ligar para o consultório' : 'Ligar para a barbearia'}</span></a></p>` : '';
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, 'pg-entrar')}">
${cabeca(c, { titulo: `${titulo} · ${c.n}` })}
<body class="of-corpo" data-modo="oficial" data-pagina="aviso" data-nome="${esc(c.n)}"${ehOd(conta) ? ' data-nicho="odontologia"' : ''}>
<main class="of-entrar" id="conteudo">
  <div class="of-cartao">
    ${marca(c, inicioDe(conta), 'página inicial')}
    <h1 class="of-h1">${esc(titulo)}</h1>
    <p class="of-sub">${texto}</p>
    ${mostrarContato ? `${c.endereco ? `<p class="ag-nota">${icone('local')}<span>${esc(c.endereco)}</span></p>` : ''}${tel}` : ''}
  </div>
</main>
</body>
</html>`;
}
/** Sem conta com esse código: página neutra (não diz se o código já existiu). */
function paginaNaoEncontrada() {
  return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow, noarchive">
<title>Agenda não encontrada</title><link rel="stylesheet" href="/p/arquivos/v2/site.css"></head>
<body class="pg-aviso"><main class="aviso"><h1>Agenda não encontrada</h1><p>Confira o link que você recebeu.</p></main></body></html>`;
}

// ─── /s/<código>/privacidade ─────────────────────────────────────────────────
function paginaPrivacidade(visual, { conta }) {
  if (ehOd(conta)) return privacidadeOd(visual, { conta });
  const c = contexto(visual);
  const cod = conta.codigo;
  const n = esc(c.n);
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, 'pg-entrar')}">
${cabeca(c, { titulo: `Privacidade · ${c.n}` })}
<body class="of-corpo" data-modo="oficial" data-pagina="privacidade" data-nome="${n}">
<main class="of-texto" id="conteudo">
  ${marca(c, `/s/${cod}/agendar`, 'abrir o agendamento online')}
  <h1 class="of-h1">Como seus dados são usados</h1>
  <p class="of-sub">Agendamento online ${daEmpresa(c.n)}.</p>
  <h2 class="of-h2">O que pedimos</h2>
  <p>Para agendar: seu nome, seu WhatsApp e, se você quiser, uma observação para o atendimento. Nada além disso.</p>
  <h2 class="of-h2">Para que</h2>
  <p>Só para o seu agendamento: a barbearia vê quem vem, em que horário e para qual serviço, e pode falar com você sobre ele. O sistema não usa seus dados para propaganda nem os passa para outras empresas.</p>
  <h2 class="of-h2">Quem vê</h2>
  <p>A ${n}, no painel dela (com senha). A GBL, que mantém o sistema, pode acessar para dar suporte técnico. Outras pessoas que agendam veem apenas que o horário está ocupado, sem nome nem telefone.</p>
  <h2 class="of-h2">No seu aparelho</h2>
  <p>Esta página guarda no seu navegador o código dos agendamentos que você fez aqui, para mostrar em "Meus agendamentos". Não usamos cookies de propaganda nem de rastreamento.</p>
  <h2 class="of-h2">Seus direitos</h2>
  <p>Pela página, com o código e o WhatsApp, você consulta o agendamento e, quando a barbearia permite, cancela ou remarca. Você também pode pedir à barbearia para ver, corrigir ou apagar seus dados. Quando ela apaga, o horário continua na agenda como "Cliente removido".</p>
  <p class="of-voltar"><a class="btn btn-cor" href="/s/${esc(cod)}/agendar">${icone('calendario')}<span>Voltar para o agendamento</span></a></p>
</main>
</body>
</html>`;
}

/** A privacidade do consultório: só nome e WhatsApp, nenhuma informação de saúde. */
function privacidadeOd(visual, { conta }) {
  const c = contexto(visual);
  const cod = conta.codigo;
  const n = esc(c.n);
  const rt = linhaRt(conta);
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, 'pg-entrar')}">
${cabeca(c, { titulo: `Privacidade · ${c.n}` })}
<body class="of-corpo" data-modo="oficial" data-pagina="privacidade" data-nome="${n}" data-nicho="odontologia">
<main class="of-texto" id="conteudo">
  ${marca(c, `/s/${cod}/agendar`, 'abrir o agendamento online')}
  <h1 class="of-h1">Como seus dados são usados</h1>
  <p class="of-sub">Agendamento online de consultas · ${n}.</p>
  <h2 class="of-h2">O que pedimos</h2>
  <p>Para agendar: seu nome e seu WhatsApp. Nada além disso. Esta página não pede informações de saúde, exames, fotos nem histórico médico: o que for preciso para o seu atendimento é conversado no consultório.</p>
  <h2 class="of-h2">Para que</h2>
  <p>Só para a sua consulta: o consultório vê quem vem, em que horário e para qual atendimento, e pode falar com você sobre ele, por exemplo para confirmar uma solicitação. O sistema não usa seus dados para propaganda nem os passa para outras empresas.</p>
  <h2 class="of-h2">Quem vê</h2>
  <p>O consultório, no painel dele (com senha). A GBL, que mantém o sistema, pode acessar para dar suporte técnico. Outras pessoas que agendam veem apenas que o horário está ocupado, sem nome nem telefone.</p>
  <h2 class="of-h2">No seu aparelho</h2>
  <p>Esta página guarda no seu navegador o código dos agendamentos que você fez aqui, para mostrar em "Meus agendamentos". Não usamos cookies de propaganda nem de rastreamento.</p>
  <h2 class="of-h2">Seus direitos</h2>
  <p>Pela página, com o código e o WhatsApp, você consulta o agendamento e, quando o consultório permite, cancela ou remarca. Você também pode pedir ao consultório para ver, corrigir ou apagar seus dados. Quando ele apaga, o horário continua na agenda como "Paciente removido".</p>
  ${rt ? `<p class="of-rt">${rt}</p>` : ''}
  <p class="of-voltar"><a class="btn btn-cor" href="/s/${esc(cod)}/agendar">${icone('calendario')}<span>Voltar para o agendamento</span></a></p>
</main>
</body>
</html>`;
}

module.exports = { paginaAgendar, paginaPainel, paginaEntrar, paginaAviso, paginaNaoEncontrada, paginaPrivacidade, css, iconeSvg, rotasOficiais, linhasDoHorario };
