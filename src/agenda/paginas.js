/**
 * Páginas da demonstração do agendamento (barbearias e consultórios de odontologia): /p/<código>/agendar (o cliente
 * agenda em etapas) e /p/<código>/painel (o painel do dono). Mesmo tema, fontes e ícone do site da empresa.
 * As telas são as mesmas nos dois nichos; no consultório, as palavras mudam (paciente, atendimento, consultório).
 *
 * - O HTML traz os dados iniciais (src/agenda/exemplo.js) num bloco JSON; o resto roda no navegador,
 *   com o mesmo motor de horários (src/agenda/motor.js) e os dados guardados só no aparelho (demo-loja.js).
 * - Sem estilo nem script em linha (a política de segurança das prévias não permite): os scripts são pacotes
 *   servidos pelo sistema (motor + loja + tela), com a versão no endereço para o cache não segurar o antigo.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pagina = require('../site/pagina');
const pj = require('../site/projeto');
const temas = require('../site/temas');
const { icone } = require('../site/icones');
const tratamentos = require('../site/odontologia-tratamentos');
const exemplo = require('./exemplo');

const esc = pagina.esc;
// O resumo ao lado das etapas (o agendar.js o preenche); na odontologia, dentro do trilho com o quadro do consultório
const RESUMO = '<aside class="ag-resumo" id="ag-resumo" aria-label="Resumo do agendamento"></aside>';
const AQUI = __dirname;

// ─── Pacotes (scripts e estilos) ──────────────────────────────────────────────
const JS = 'application/javascript; charset=utf-8';
const CSS = 'text/css; charset=utf-8';
const PACOTES = {
  'agendar.js': { tipo: JS, partes: ['motor.js', 'demo-loja.js', 'comum.js', 'agendar.js'] },
  'painel.js': { tipo: JS, partes: ['motor.js', 'demo-loja.js', 'comum.js', 'painel.js'] },
  // Versão oficial: as mesmas telas com a loja do servidor (oficial-loja.js, o único arquivo com acesso à rede)
  'oficial-agendar.js': { tipo: JS, partes: ['motor.js', 'oficial-loja.js', 'comum.js', 'agendar.js'] },
  'oficial-painel.js': { tipo: JS, partes: ['motor.js', 'oficial-loja.js', 'comum.js', 'painel.js'] },
  'agenda.css': { tipo: CSS, partes: ['agenda.css'] },
  // Estilo do site das barbearias (src/site/barbearia.css): com a versão no endereço, como os outros
  'barbearia.css': { tipo: CSS, partes: ['../site/barbearia.css'] },
  // Estilo e script do site da odontologia (src/site/odontologia.css e odontologia-navegador.js; o site.js dos outros não muda)
  'odontologia.css': { tipo: CSS, partes: ['../site/odontologia.css'] },
  'odontologia.js': { tipo: JS, partes: ['../site/odontologia-navegador.js'] },
  // Acabamento da página de agendamento da odontologia (monograma e quadro ao lado); o agenda.css não muda
  'odontologia-agenda.css': { tipo: CSS, partes: ['../site/odontologia-agenda.css'] },
  // Estilo das páginas do motor de direção criativa (src/site/criativo.css): só os sites com projeto.criativo o carregam
  'criativo.css': { tipo: CSS, partes: ['../site/criativo.css'] },
  // Motor novo nos outros nichos: o estilo próprio da barbearia (serviços com duração e valor, equipe) e o script das
  // peças (abas, carrossel, "Aberto agora": o mesmo arquivo da odontologia, com outro nome no site exportado)
  'criativo-barbearia.css': { tipo: CSS, partes: ['../site/criativo-barbearia.css'] },
  // A pizzaria no motor novo: o formulário do pedido e os selos de entrega e retirada (src/site/criativo-pizzaria.css)
  'criativo-pizzaria.css': { tipo: CSS, partes: ['../site/criativo-pizzaria.css'] },
  // A pizzaria com os pedidos online (a marca dos pedidos no DNA): a seção do pedido online e os botões "Pedir"
  'criativo-pedidos.css': { tipo: CSS, partes: ['../site/criativo-pedidos.css'] },
  'criativo.js': { tipo: JS, partes: ['../site/odontologia-navegador.js'] },
  // Pedidos online das pizzarias (src/pedidos): o cardápio, a finalização e o acompanhamento num pacote, o painel em
  // outro; as peças comuns do agendamento (datas, fuso, WhatsApp, janela e avisos) vão junto
  'pedidos.js': { tipo: JS, partes: ['motor.js', '../pedidos/motor.js', '../pedidos/demo-loja.js', 'comum.js', '../pedidos/cardapio.js'] },
  'pedidos-painel.js': { tipo: JS, partes: ['motor.js', '../pedidos/motor.js', '../pedidos/demo-loja.js', 'comum.js', '../pedidos/painel.js'] },
  'pedidos.css': { tipo: CSS, partes: ['../pedidos/pedidos.css'] }
};
const cache = new Map();
/** Conteúdo do pacote (lido uma vez por processo) e a versão (pedaço do hash do conteúdo). */
function pacote(nome) {
  const def = PACOTES[nome];
  if (!def) return null;
  // Fora de produção, refaz quando um dos arquivos muda (em produção os arquivos não mudam com o sistema no ar)
  const assinatura = process.env.NODE_ENV === 'production' ? '' : def.partes.map(p => fs.statSync(path.join(AQUI, p)).mtimeMs).join(',');
  const atual = cache.get(nome);
  if (!atual || atual.assinatura !== assinatura) {
    const partes = def.partes.map(p => fs.readFileSync(path.join(AQUI, p), 'utf8'));
    const conteudo = def.tipo === CSS ? partes.join('\n') : partes.join('\n;\n');
    cache.set(nome, { conteudo, tipo: def.tipo, assinatura, versao: crypto.createHash('sha1').update(conteudo).digest('hex').slice(0, 10) });
  }
  return cache.get(nome);
}
const rota = (nome) => `/p/arquivos/v2/${nome}?v=${pacote(nome).versao}`;

// Ícones que as telas montam no navegador (o desenho vai junto com os dados; os dos serviços também)
const ICONES_TELA = ['check', 'seta', 'anterior', 'proxima', 'relogio', 'calendario', 'pessoas', 'usuario', 'local', 'navegar', 'info', 'alerta', 'fechar',
  'mais', 'editar', 'lixo', 'bloqueio', 'grafico', 'busca', 'baixar', 'ajustes', 'lista', 'refazer', 'copiar', 'tesoura', 'navalha', 'pente', 'bigode',
  'estrela', 'cadeado', 'conversa', 'casa', 'cartao', 'whatsapp', 'olho', 'telefone'];
const corpoIcone = (n) => icone(n).replace(/^<svg[^>]*>|<\/svg>$/g, '');
// Consultório: sem os ícones de barbearia, com o dente e os desenhos próprios da odontologia (odontologia-tratamentos.js)
const BARBEARIA_SO = ['tesoura', 'navalha', 'pente', 'bigode'];
const ICONES_TELA_OD = [...ICONES_TELA.filter(n => !BARBEARIA_SO.includes(n)), 'dente', 'prancheta'];
const corpoIconeOd = (n) => tratamentos.icone(n).replace(/^<svg[^>]*>|<\/svg>$/g, '');
/** JSON seguro dentro de <script type="application/json"> (não fecha a tag nem quebra a linha). */
const SEPARADORES = new RegExp('[' + String.fromCharCode(0x2028) + String.fromCharCode(0x2029) + ']', 'g');
const jsonSeguro = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(SEPARADORES, (c) => (c.charCodeAt(0) === 0x2028 ? '\\u2028' : '\\u2029'));

/** Os desenhos dos ícones que a tela usa (os de sempre e os dos serviços da barbearia ou dos atendimentos do consultório). */
function iconesPara(db) {
  if (db.nicho === 'odontologia') {
    const nomes = new Set([...ICONES_TELA_OD, ...(db.servicos || []).map(s => s.icone).filter(Boolean)]);
    return Object.fromEntries([...nomes].map(n => [n, corpoIconeOd(n)]));
  }
  const nomes = new Set([...ICONES_TELA, ...(db.servicos || []).map(s => s.icone).filter(Boolean)]);
  return Object.fromEntries([...nomes].map(n => [n, corpoIcone(n)]));
}
/** Consultório de odontologia? (as páginas falam em consulta, paciente e consultório) */
const ehOd = (c) => c.seg.site === 'odontologia';
/**
 * Peças 3 (src/site/criativo/tokens.js comPecas3): o monograma do site também no logo do painel, o da barbearia no
 * agendamento e no painel, e o da pizzaria nas páginas dos pedidos (src/pedidos/paginas.js), como no site; o tema desses
 * sites desenha o monograma cheio na cor da marca. Os outros sites ficam com o logo de sempre: ''.
 */
const pecas3De = (lead) => require('../site/criativo/tokens').comPecas3(require('../site/criativo/dna').criativoDe(lead.previa.projeto));
function logoComoNoSite(lead, c) {
  if (!pecas3De(lead)) return '';
  const od = require('../site/odontologia');
  if (ehOd(c)) return od.agendamento(lead, c).logo;
  if (c.seg.site === 'barbearia') return od.interno.logoMono(require('../site/barbearia').monograma(c.n));
  if (lead.segment === 'pizzaria') return od.interno.logoMono(require('../site/criativo/pizzaria').monograma(c.n));
  return '';
}
/** "na <nome>", como sempre; com as peças 3, com o artigo do nome ("no Studio X", "em Dom Barber"; src/site/criativo/comum.js) */
function naEmpresa(lead, c) {
  if (!pecas3De(lead)) return `na ${esc(c.n)}`;
  const ar = require('../site/criativo/comum').artigoDoNome(c.n);
  return `${ar.a === 'o' ? 'no' : ar.a === 'a' ? 'na' : 'em'} ${esc(c.n)}`;
}

/** Dados que a página entrega para a tela: o banco inicial da demonstração, os ícones e os endereços. */
function dadosDaPagina(lead, { agora = new Date() } = {}) {
  const slug = lead.previa.slug;
  const db = exemplo.demonstracao(lead, { agora });
  const mapa = /^https:\/\//i.test(String(lead.mapsUrl || '')) ? String(lead.mapsUrl) : '';
  return {
    base: db,
    rotas: { site: `/p/${slug}`, agendar: `/p/${slug}/agendar`, painel: `/p/${slug}/painel` },
    mapa,
    icones: iconesPara(db)
  };
}

// ─── Moldura comum (cabeça, faixa da GBL, topo e rodapé) ─────────────────────
/** A fonte do título para pré-carregar: a da direção criativa (o tema.css do motor novo declara as fontes dela) ou a do par de hoje. */
function fonteDoTitulo(c) {
  const dna = require('../site/criativo/pagina').dnaDe(c.l);
  return dna ? require('../site/criativo/fontes').fontesDe(dna.tipografia, dna.detalhe, '').preload : temas.fontesDoPar(c.d.fontes, '').preload;
}
function cabeca(c, { titulo, script, tema = '', extra = '' }) {
  const preload = fonteDoTitulo(c);
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  const slug = c.pv.slug;
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>${esc(titulo)}</title>
<meta name="theme-color" content="${esc(cores.v.fundo)}">
<link rel="preload" href="${esc(c.r.fonteHtml(preload))}" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/p/${esc(slug)}/icone.svg" type="image/svg+xml">
<link rel="stylesheet" href="/p/arquivos/v2/site.css">
<link rel="stylesheet" href="${esc(rota('agenda.css'))}">
<link rel="stylesheet" href="/p/${esc(slug)}/tema.css${tema}">${extra}
<script src="${esc(rota(script))}" defer></script>
</head>`;
}
function classes(c, extra) {
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  return [`cantos-${c.d.cantos}`, `base-${cores.base}`, `par-${c.d.fontes}`, extra].join(' ');
}
// logo: o desenho no lugar do ícone do nicho (o monograma do consultório na página de agendamento da odontologia)
function marca(c, href, logo = '') {
  return `<a class="logo${c.n.length > 26 ? ' logo-longo' : ''}" href="${esc(href)}" aria-label="${esc(c.n)}, voltar ao site">${logo || `<span class="logo-marca">${icone(c.seg.icone)}</span>`}<span class="logo-nome">${esc(c.n)}</span></a>`;
}
// semHorario (o agendamento dos sites com as peças 3): o horário de funcionamento fica só no cartão de localização do
// site (a quinta rodada, para 10 no comercial: "tirar o horário do rodapé do agendamento")
function rodape(c, logo = '', { semHorario = false } = {}) {
  const ano = new Date().getUTCFullYear();
  return `<footer class="rodape ag-rodape">
  <div class="wrap">
    <div class="rodape-in">
      <div class="rodape-marca">${marca(c, `/p/${c.pv.slug}`, logo)}<p>${esc(c.endereco)}</p></div>
      ${semHorario ? '' : `<div><h2 class="rodape-tit">Horário</h2>${c.horario.length ? c.horario.map(h => `<p>${esc(h.dia.charAt(0).toUpperCase() + h.dia.slice(1))}: ${esc(h.horas)}</p>`).join('') : '<p>Horário de exemplo nesta demonstração.</p>'}</div>`}
    </div>
    <div class="rodape-base"><p>© ${ano} ${esc(pj.comPonto(c.n))} Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.</p></div>
  </div>
</footer>`;
}

// ─── /p/<código>/agendar ─────────────────────────────────────────────────────
function paginaAgendar(lead, { agora = new Date() } = {}) {
  const c = pagina.contexto(lead, { modo: 'demo', agora });
  const slug = c.pv.slug;
  const dados = dadosDaPagina(lead, { agora });
  const od = ehOd(c);
  // Odontologia: o monograma da clínica no logo e o quadro ao lado das etapas (src/site/odontologia.js e odontologia-agenda.css)
  const ag = od ? require('../site/odontologia').agendamento(lead, c) : { classes: '', logo: logoComoNoSite(lead, c), quadro: '' };
  const extra = od ? `\n<link rel="stylesheet" href="${esc(rota('odontologia-agenda.css'))}">` : '';
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, od ? `pg-agendar ${ag.classes}` : 'pg-agendar')}">
${cabeca(c, { titulo: `${od ? 'Agendar consulta' : 'Agendar horário'} · ${c.n}`, script: 'agendar.js', extra })}
<body class="ag-corpo" data-modo="demo" data-previa="${esc(slug)}" data-pagina="agendar" data-nome="${esc(c.n)}"${od ? ' data-nicho="odontologia"' : ''}>
<a class="pular" href="#ag-tela">Pular para o agendamento</a>
${pagina.faixaGbl(c)}
<header class="topo topo-solido ag-topo" id="topo">
  <div class="wrap topo-in">
    ${marca(c, `/p/${slug}`, ag.logo)}
    <nav class="ag-nav" aria-label="Agendamento">
      <a class="btn btn-linha btn-sm" href="#consultar" id="ag-meus">${icone('calendario')}<span>Meus agendamentos</span></a>
    </nav>
  </div>
</header>
<div class="ag-aviso" role="note"><div class="wrap">${icone('info')}<p><strong>Demonstração:</strong> o agendamento funciona de verdade, mas nenhum horário é reservado ${od ? 'no consultório' : naEmpresa(lead, c)} e nada é enviado. Os dados ficam só neste aparelho.</p></div></div>
<main id="conteudo" class="ag">
  <div class="wrap ag-grade">
    <div class="ag-principal">
      <header class="ag-cab">
        <p class="rotulo">Agendamento online</p>
        <h1 class="ag-h1">${od ? 'Agende sua consulta' : 'Agende seu próximo corte'}</h1>
        <p class="ag-sub">${icone('local')}<span>${esc(c.n)}${c.endereco ? ` · ${esc(c.endereco)}` : ''}</span></p>
      </header>
      <ol class="ag-progresso" id="ag-progresso" aria-label="Etapas do agendamento"></ol>
      <div class="ag-tela" id="ag-tela" tabindex="-1">
        <p class="ag-carregando">${icone('relogio')}<span>Carregando os horários livres…</span></p>
        <noscript><p class="ag-erro-geral">Para agendar, ative o JavaScript do navegador.</p></noscript>
      </div>
    </div>
    ${ag.quadro ? `<div class="od-trilho">\n      ${RESUMO}\n      ${ag.quadro}\n    </div>` : RESUMO}
  </div>
</main>
<div class="ag-barra" id="ag-barra" hidden></div>
<p class="sr" id="ag-anuncio" aria-live="polite"></p>
${rodape(c, ag.logo, { semHorario: pecas3De(lead) })}
<dialog class="ag-dialogo" id="ag-dialogo" aria-labelledby="ag-dialogo-tit"></dialog>
<script type="application/json" id="agenda-dados">${jsonSeguro(dados)}</script>
</body>
</html>`;
}

// ─── /p/<código>/painel ──────────────────────────────────────────────────────
function paginaPainel(lead, { agora = new Date() } = {}) {
  const c = pagina.contexto(lead, { modo: 'demo', agora });
  const slug = c.pv.slug;
  const dados = dadosDaPagina(lead, { agora });
  const od = ehOd(c);
  const abas = od
    ? [['inicio', 'Início', 'grafico'], ['agenda', 'Agenda', 'calendario'], ['clientes', 'Pacientes', 'pessoas'], ['profissionais', 'Profissionais', 'usuario'], ['servicos', 'Atendimentos', 'dente'], ['funcionamento', 'Funcionamento', 'relogio']]
    : [['inicio', 'Início', 'grafico'], ['agenda', 'Agenda', 'calendario'], ['clientes', 'Clientes', 'pessoas'], ['profissionais', 'Profissionais', 'usuario'], ['servicos', 'Serviços', 'tesoura'], ['funcionamento', 'Funcionamento', 'relogio']];
  const casa = od ? 'Painel do consultório' : 'Painel da barbearia';
  return `<!doctype html>
<html lang="pt-BR" class="${classes(c, 'pg-painel')}">
${cabeca(c, { titulo: `${casa} · ${c.n}`, script: 'painel.js', tema: '?pg=painel' })}
<body class="pn-corpo" data-modo="demo" data-previa="${esc(slug)}" data-pagina="painel" data-nome="${esc(c.n)}"${od ? ' data-nicho="odontologia"' : ''}>
<a class="pular" href="#pn-conteudo">Pular para o conteúdo</a>
${pagina.faixaGbl(c)}
<header class="pn-topo" id="topo">
  <div class="pn-topo-in">
    ${marca(c, `/p/${slug}`, logoComoNoSite(lead, c))}
    <p class="pn-titulo"><span>${casa}</span><span class="pn-selo">Demonstração</span></p>
    <div class="pn-topo-acoes">
      <a class="btn btn-linha btn-sm" href="/p/${esc(slug)}/agendar" target="_blank" rel="noopener">${icone('olho')}<span>${od ? 'Ver como paciente' : 'Ver como cliente'}</span></a>
      <button class="btn btn-linha btn-sm" type="button" id="pn-restaurar">${icone('refazer')}<span>Restaurar exemplo</span></button>
    </div>
  </div>
</header>
<div class="pn-aviso" role="note">${icone('info')}<p><strong>Painel de demonstração com dados fictícios.</strong> Tudo o que você mudar fica só neste aparelho. Na versão oficial, o painel tem login com senha e os agendamentos dos ${od ? 'pacientes' : 'clientes'} chegam de verdade.</p></div>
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
<script type="application/json" id="agenda-dados">${jsonSeguro(dados)}</script>
</body>
</html>`;
}

module.exports = { paginaAgendar, paginaPainel, pacote, rota, dadosDaPagina, PACOTES, jsonSeguro, iconesPara, fonteDoTitulo, cabeca, classes, marca, rodape, logoComoNoSite };
