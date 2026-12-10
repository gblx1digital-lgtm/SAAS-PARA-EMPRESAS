/**
 * Páginas da demonstração dos pedidos online (pizzarias do motor novo com a marca dos pedidos no DNA):
 * - /p/<código>/cardapio: o cardápio com busca e categorias, a personalização de cada pizza (tamanho, meio a meio,
 *   massa, borda, adicionais, ingredientes) e o carrinho (ao lado no computador; no celular, a barra fixa embaixo);
 * - /p/<código>/finalizar: a finalização em 4 etapas (como receber, seus dados, pagamento e revisão);
 * - /p/<código>/acompanhar: o pedido feito (número, código e as etapas) e "Meus pedidos";
 * - /p/<código>/painel: o painel da pizzaria (pedidos, cardápio, opções, combos e cupons, entrega e pagamento,
 *   horários e vendas), separado do site.
 *
 * Mesmo tema, fontes e moldura das páginas do agendamento (src/agenda/paginas.js). O HTML traz os dados iniciais
 * (src/pedidos/exemplo.js) num bloco JSON; o resto roda no navegador, com o motor dos pedidos e os dados guardados só
 * no aparelho (src/pedidos/demo-loja.js). Sem estilo nem script em linha (a política de segurança das prévias).
 */
const pagina = require('../site/pagina');
const { icone } = require('../site/icones');
const AP = require('../agenda/paginas');
const P = require('./motor');
const exemplo = require('./exemplo');

const esc = pagina.esc;
// Ícones que as telas montam no navegador
const ICONES = ['check', 'seta', 'anterior', 'proxima', 'relogio', 'calendario', 'pessoas', 'usuario', 'local', 'navegar', 'info', 'alerta', 'fechar',
  'mais', 'menos', 'editar', 'lixo', 'grafico', 'busca', 'ajustes', 'lista', 'refazer', 'copiar', 'estrela', 'cadeado', 'conversa', 'casa', 'cartao',
  'whatsapp', 'olho', 'telefone', 'bloqueio', 'pizza', 'doce', 'bebida', 'moto', 'sacola', 'garfo', 'fogo', 'carrinho', 'recibo', 'cupom', 'dinheiro', 'pix', 'presente', 'raio'];
const corpoIcone = (n) => icone(n).replace(/^<svg[^>]*>|<\/svg>$/g, '');
const ICONES_TELA = Object.fromEntries(ICONES.map(n => [n, corpoIcone(n)]));

// Os outros bairros da cidade que o sistema conhece (de outras empresas buscadas no Google), por cidade, por 10 minutos
const cacheBairros = new Map();
function bairrosDaCidade(lead) {
  const cidade = `${String(lead.city || '').toLowerCase()}|${String(lead.uf || '').toLowerCase()}`;
  if (!lead.city) return [];
  const atual = cacheBairros.get(cidade);
  if (atual && Date.now() - atual.em < 600000) return atual.lista;
  let lista = [];
  try {
    const contagem = new Map();
    for (const l of require('../leads').all()) {
      if (`${String(l.city || '').toLowerCase()}|${String(l.uf || '').toLowerCase()}` !== cidade || !l.bairro) continue;
      const b = String(l.bairro).trim();
      if (b.length < 3 || b.length > 50 || /\d{3,}/.test(b)) continue;
      contagem.set(b, (contagem.get(b) || 0) + 1);
    }
    lista = [...contagem.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(x => x[0]).slice(0, 12);
  } catch (e) { lista = []; }
  cacheBairros.set(cidade, { em: Date.now(), lista });
  return lista;
}

// ─── As fotos dos sabores (só as autorizadas pela pizzaria) ──────────────────
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const GENERICAS = new Set(['pizza', 'pizzas', 'sabor', 'sabores', 'com', 'sem', 'de', 'da', 'do', 'das', 'dos', 'e', 'molho', 'especial', 'tradicional',
  'casa', 'grande', 'media', 'broto', 'familia', 'massa', 'borda', 'lata', 'litro', 'litros']);
const palavrasDoSabor = (nome) => semAcento(nome).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GENERICAS.has(w));
/**
 * As fotos dos sabores no cardápio do pedido: só as autorizadas pela pizzaria, aprovadas e que estão no site, de produto
 * (a categoria ou a função "cardápio") e com nota 6 ou mais, quando a análise viu o sabor com clareza: todas as palavras
 * do nome do sabor nos itens vistos com confiança alta ou no texto alternativo (ex.: "pizza de calabresa com cebola" para
 * a Calabresa). Cada foto num sabor só e cada sabor com uma foto só (o nome mais completo primeiro). Sem análise clara, o
 * sabor fica com o ícone: nunca a foto de outro sabor. As fotos do Google nunca entram (a IA não vê as fotos do Google).
 * Devolve { [id do produto]: { src, srcset, alt, w, h } }.
 */
function fotosDosSabores(lead, produtos) {
  let aprovadas = [];
  let doSite = [];
  try {
    aprovadas = require('../fotos-reais').aprovadas(lead);
    doSite = require('../site/fotos-vivo').doSite(lead);
  } catch (e) { return {}; }
  const noSite = new Set(doSite.filter(f => f && f.real).map(f => f.real));
  const fotos = aprovadas.filter(f => noSite.has(f.id) && f.analise && (f.categoria === 'produtos' || f.funcao === 'cardapio') && f.analise.qualidade && f.analise.qualidade.nota >= 6);
  if (!fotos.length) return {};
  const textoDa = (f) => semAcento([f.alt, ...(f.analise.ve || []).filter(v => v.confianca === 'alta').map(v => v.item)].join(' | '));
  const pares = [];
  for (const p of produtos) {
    const palavras = palavrasDoSabor(p.nome);
    if (!palavras.length) continue;
    for (const f of fotos) {
      const t = textoDa(f);
      if (palavras.every(w => new RegExp(`(^|[^a-z0-9])${w}`).test(t))) pares.push({ p, f, peso: palavras.length });
    }
  }
  pares.sort((a, b) => b.peso - a.peso);
  const usadas = new Set();
  const r = {};
  const slug = lead.previa.slug;
  for (const { p, f } of pares) {
    if (r[p.id] || usadas.has(f.id)) continue;
    usadas.add(f.id);
    const larguras = (f.larguras || [480, 800]).filter(w => w <= 800);
    const ws = larguras.length ? larguras : [480];
    r[p.id] = {
      src: `/p/${slug}/a/${f.id}-${ws[0]}.webp`, srcset: ws.map(w => `/p/${slug}/a/${f.id}-${w}.webp ${w}w`).join(', '),
      alt: f.alt || `Foto de ${p.nome}`, w: f.w || 800, h: f.h || 600
    };
  }
  return r;
}

/** Os dados que a página entrega para a tela: o banco da demonstração, os ícones e os endereços. */
function dadosDaPagina(lead, { agora = new Date(), bairros } = {}) {
  const slug = lead.previa.slug;
  const base = exemplo.demonstracao(lead, { agora, bairros: bairros || bairrosDaCidade(lead).filter(b => b !== lead.bairro) });
  // As fotos dos sabores (só as autorizadas pela pizzaria, quando a análise viu o sabor com clareza)
  const fotos = fotosDosSabores(lead, base.produtos);
  for (const p of base.produtos) if (fotos[p.id]) p.foto = fotos[p.id];
  return {
    base,
    rotas: { site: `/p/${slug}`, cardapio: `/p/${slug}/cardapio`, finalizar: `/p/${slug}/finalizar`, acompanhar: `/p/${slug}/acompanhar`, painel: `/p/${slug}/painel` },
    demo: true,
    icones: ICONES_TELA
  };
}

// ─── Moldura comum ────────────────────────────────────────────────────────────
function cabeca(c, titulo, script, tema = '') {
  return AP.cabeca(c, { titulo, script, tema, extra: `\n<link rel="stylesheet" href="${esc(AP.rota('pedidos.css'))}">` });
}
const botaoCarrinho = (slug) => `<a class="btn btn-cor btn-sm pd-topo-carrinho" href="/p/${esc(slug)}/cardapio#carrinho" id="pd-topo-carrinho">${icone('carrinho')}<span>Carrinho</span><b class="pd-qtd" id="pd-qtd" hidden>0</b></a>`;
function topo(c, { carrinho = true, meus = true, logo = '' } = {}) {
  const slug = c.pv.slug;
  return `<header class="topo topo-solido ag-topo pd-topo" id="topo">
  <div class="wrap topo-in">
    ${AP.marca(c, `/p/${slug}`, logo)}
    <nav class="ag-nav pd-nav" aria-label="Pedido">
      ${meus ? `<a class="btn btn-linha btn-sm" href="/p/${esc(slug)}/acompanhar">${icone('recibo')}<span>Meus pedidos</span></a>` : ''}
      ${carrinho ? botaoCarrinho(slug) : ''}
    </nav>
  </div>
</header>`;
}
function aviso(c, texto) {
  return `<div class="ag-aviso pd-aviso" role="note"><div class="wrap">${icone('info')}<p>${texto}</p></div></div>`;
}
const AVISO_DEMO = (c) => `<strong>Demonstração:</strong> o pedido funciona de verdade, mas nada é enviado à pizzaria e nada é cobrado. Os preços e os itens marcados como <em>exemplo</em> são fictícios. Os dados ficam só neste aparelho.`;
const dadosJson = (dados) => `<script type="application/json" id="agenda-dados">${AP.jsonSeguro(dados)}</script>`;
const corpo = (c, pagina2, extra = '') => `class="ag-corpo pd-corpo" data-modo="demo" data-previa="${esc(c.pv.slug)}" data-pagina="${pagina2}" data-nome="${esc(c.n)}" data-nicho="pizzaria"${extra}`;

/** O que a pizzaria oferece, em selos (como recebe, taxa e pedido mínimo): o cabeçalho do cardápio. */
function selos(db) {
  const c = db.config;
  const l = [];
  const bairros = (c.entrega.bairros || []).filter(b => b.ativo !== false);
  if (c.entrega.ativa) {
    const menor = bairros.length ? Math.min(...bairros.map(b => Number(b.taxa) || 0)) : null;
    l.push([icone('moto'), `Entrega${menor !== null ? ` · taxa a partir de ${P.moeda(menor)}` : ''}`]);
  }
  if (c.retirada.ativa) l.push([icone('sacola'), 'Retirada na pizzaria']);
  if (c.local.ativa) l.push([icone('garfo'), 'Para comer no local']);
  if (c.entrega.ativa && P.temValor(c.entrega.minimo) && Number(c.entrega.minimo) > 0) l.push([icone('info'), `Pedido mínimo para entrega: ${P.moeda(Number(c.entrega.minimo))}`]);
  return l.map(([i, t]) => `<li>${i}<span>${esc(t)}</span></li>`).join('');
}

// ─── /p/<código>/cardapio ────────────────────────────────────────────────────
function paginaCardapio(lead, { agora = new Date() } = {}) {
  const c = pagina.contexto(lead, { modo: 'demo', agora });
  const logo = AP.logoComoNoSite(lead, c);
  const dados = dadosDaPagina(lead, { agora });
  const t = (c.t && c.t.catalogo) || {};
  return `<!doctype html>
<html lang="pt-BR" class="${AP.classes(c, 'pg-pedidos pg-cardapio')}">
${cabeca(c, `Cardápio e pedido online · ${c.n}`, 'pedidos.js')}
<body ${corpo(c, 'cardapio')}>
<a class="pular" href="#pd-menu">Pular para o cardápio</a>
${pagina.faixaGbl(c)}
${topo(c, { carrinho: true, logo })}
${aviso(c, AVISO_DEMO(c))}
<main id="conteudo" class="pd pd-cardapio">
  <header class="pd-cab">
    <div class="wrap pd-cab-in">
      <p class="rotulo">Cardápio e pedido online</p>
      <h1 class="pd-h1">${esc(t.titulo || 'Cardápio')}</h1>
      <p class="pd-sub">Escolha os sabores, monte a pizza do seu jeito e finalize em poucos toques.</p>
      <ul class="pd-selos" id="pd-selos"><li class="pd-loja" id="pd-loja" hidden>${icone('relogio')}<span></span></li>${selos(dados.base)}</ul>
    </div>
  </header>
  <div class="wrap pd-grade">
    <div class="pd-principal" id="pd-menu" tabindex="-1">
      <div class="pd-ferramentas" id="pd-ferramentas">
        <label class="pd-busca"><span class="sr">Buscar no cardápio</span>${icone('busca')}<input type="search" id="pd-busca" placeholder="Buscar sabor, bebida…" autocomplete="off" enterkeyhint="search"></label>
        <nav class="pd-cats" id="pd-cats" aria-label="Categorias do cardápio"></nav>
      </div>
      <div class="pd-lista" id="pd-lista">
        <p class="ag-carregando">${icone('relogio')}<span>Carregando o cardápio…</span></p>
        <noscript><p class="ag-erro-geral">Para montar o pedido, ative o JavaScript do navegador.</p></noscript>
      </div>
    </div>
    <aside class="pd-lateral" id="carrinho" aria-label="Carrinho" tabindex="-1">
      <div class="pd-carrinho" id="pd-carrinho"></div>
    </aside>
  </div>
</main>
<div class="ag-barra pd-barra" id="pd-barra" hidden></div>
<p class="sr" id="pd-anuncio" aria-live="polite"></p>
<div class="pn-aviso-flutuante pd-toast" id="pd-toast" role="status" aria-live="polite" hidden></div>
${AP.rodape(c, logo)}
<dialog class="ag-dialogo pd-dialogo" id="pd-dialogo" aria-labelledby="pd-dlg-tit"></dialog>
${dadosJson(dados)}
</body>
</html>`;
}

// ─── /p/<código>/finalizar ───────────────────────────────────────────────────
function paginaFinalizar(lead, { agora = new Date() } = {}) {
  const c = pagina.contexto(lead, { modo: 'demo', agora });
  const logo = AP.logoComoNoSite(lead, c);
  const dados = dadosDaPagina(lead, { agora });
  return `<!doctype html>
<html lang="pt-BR" class="${AP.classes(c, 'pg-pedidos pg-finalizar')}">
${cabeca(c, `Finalizar pedido · ${c.n}`, 'pedidos.js')}
<body ${corpo(c, 'finalizar')}>
<a class="pular" href="#pd-tela">Pular para a finalização</a>
${pagina.faixaGbl(c)}
${topo(c, { carrinho: false, logo })}
${aviso(c, '<strong>Demonstração:</strong> ao enviar, o pedido aparece no painel da pizzaria neste aparelho. Nada é enviado à pizzaria, nada é cobrado e nenhuma mensagem sai.')}
<main id="conteudo" class="ag pd pd-finalizar">
  <div class="wrap ag-grade">
    <div class="ag-principal">
      <header class="ag-cab">
        <a class="ag-voltar" href="/p/${esc(c.pv.slug)}/cardapio">${icone('anterior')}<span>Voltar ao cardápio</span></a>
        <p class="rotulo">Finalizar pedido</p>
        <h1 class="ag-h1">Quase lá</h1>
        <p class="ag-sub">${icone('local')}<span>${esc(c.n)}${c.endereco ? ` · ${esc(c.endereco)}` : ''}</span></p>
      </header>
      <ol class="ag-progresso pd-progresso" id="pd-progresso" aria-label="Etapas da finalização"></ol>
      <div class="ag-tela" id="pd-tela" tabindex="-1">
        <p class="ag-carregando">${icone('relogio')}<span>Carregando o seu pedido…</span></p>
        <noscript><p class="ag-erro-geral">Para finalizar o pedido, ative o JavaScript do navegador.</p></noscript>
      </div>
    </div>
    <aside class="ag-resumo pd-resumo" id="pd-resumo" aria-label="Resumo do pedido"></aside>
  </div>
</main>
<div class="ag-barra pd-barra" id="pd-barra" hidden></div>
<p class="sr" id="pd-anuncio" aria-live="polite"></p>
<div class="pn-aviso-flutuante pd-toast" id="pd-toast" role="status" aria-live="polite" hidden></div>
${AP.rodape(c, logo)}
<dialog class="ag-dialogo pd-dialogo" id="pd-dialogo" aria-labelledby="pd-dlg-tit"></dialog>
${dadosJson(dados)}
</body>
</html>`;
}

// ─── /p/<código>/acompanhar ──────────────────────────────────────────────────
function paginaAcompanhar(lead, { agora = new Date() } = {}) {
  const c = pagina.contexto(lead, { modo: 'demo', agora });
  const logo = AP.logoComoNoSite(lead, c);
  const dados = dadosDaPagina(lead, { agora });
  return `<!doctype html>
<html lang="pt-BR" class="${AP.classes(c, 'pg-pedidos pg-acompanhar')}">
${cabeca(c, `Acompanhar pedido · ${c.n}`, 'pedidos.js')}
<body ${corpo(c, 'acompanhar')}>
<a class="pular" href="#pd-tela">Pular para o pedido</a>
${pagina.faixaGbl(c)}
${topo(c, { carrinho: true, meus: false, logo })}
${aviso(c, '<strong>Demonstração:</strong> a situação do pedido muda quando a pizzaria atualiza no painel (abra o painel de demonstração neste aparelho para testar). Nada é enviado à pizzaria.')}
<main id="conteudo" class="ag pd pd-acompanhar">
  <div class="wrap pd-acomp-wrap">
    <div class="ag-tela" id="pd-tela" tabindex="-1">
      <p class="ag-carregando">${icone('relogio')}<span>Carregando o pedido…</span></p>
      <noscript><p class="ag-erro-geral">Para acompanhar o pedido, ative o JavaScript do navegador.</p></noscript>
    </div>
  </div>
</main>
<p class="sr" id="pd-anuncio" aria-live="polite"></p>
<div class="pn-aviso-flutuante pd-toast" id="pd-toast" role="status" aria-live="polite" hidden></div>
${AP.rodape(c, logo)}
<dialog class="ag-dialogo pd-dialogo" id="pd-dialogo" aria-labelledby="pd-dlg-tit"></dialog>
${dadosJson(dados)}
</body>
</html>`;
}

// ─── /p/<código>/painel ──────────────────────────────────────────────────────
/**
 * A mensagem de exemplo do painel diz "Aqui é da <nome>": o nome que não pede "da" ("Forno da Vila", "Dom Forno") leva a
 * preposição certa em data-de (src/site/criativo/comum.js artigoDoNome); com "da" (Pizzaria ...), a página de sempre.
 */
function deDoNome(nome) {
  const de = require('../site/criativo/comum').artigoDoNome(nome).de;
  return de === 'da' ? '' : ` data-de="${de}"`;
}
const ABAS = [['inicio', 'Início', 'grafico'], ['pedidos', 'Pedidos', 'recibo'], ['cardapio', 'Cardápio', 'pizza'], ['opcoes', 'Tamanhos e opções', 'ajustes'],
  ['promocoes', 'Combos e cupons', 'cupom'], ['atendimento', 'Entrega e pagamento', 'moto'], ['horarios', 'Horários', 'relogio'], ['vendas', 'Vendas', 'lista']];
function paginaPainel(lead, { agora = new Date() } = {}) {
  const c = pagina.contexto(lead, { modo: 'demo', agora });
  const logo = AP.logoComoNoSite(lead, c);
  const slug = c.pv.slug;
  const dados = dadosDaPagina(lead, { agora });
  return `<!doctype html>
<html lang="pt-BR" class="${AP.classes(c, 'pg-painel pg-pedidos-painel')}">
${cabeca(c, `Painel de pedidos · ${c.n}`, 'pedidos-painel.js', '?pg=painel')}
<body class="pn-corpo pd-painel" data-modo="demo" data-previa="${esc(slug)}" data-pagina="painel" data-nome="${esc(c.n)}" data-nicho="pizzaria"${deDoNome(c.n)}>
<a class="pular" href="#pn-conteudo">Pular para o conteúdo</a>
${pagina.faixaGbl(c)}
<header class="pn-topo" id="topo">
  <div class="pn-topo-in">
    ${AP.marca(c, `/p/${slug}`, logo)}
    <p class="pn-titulo"><span>Painel de pedidos</span><span class="pn-selo">Demonstração</span></p>
    <div class="pn-topo-acoes">
      <a class="btn btn-linha btn-sm" href="/p/${esc(slug)}/cardapio" target="_blank" rel="noopener">${icone('olho')}<span>Ver como cliente</span></a>
      <button class="btn btn-linha btn-sm" type="button" id="pn-restaurar">${icone('refazer')}<span>Restaurar exemplo</span></button>
    </div>
  </div>
</header>
<div class="pn-aviso" role="note">${icone('info')}<p><strong>Painel de demonstração com dados fictícios.</strong> Tudo o que você mudar fica só neste aparelho, e nenhum cliente é avisado. Na versão oficial, o painel tem login com senha e os pedidos dos clientes chegam de verdade.</p></div>
<div class="pn">
  <nav class="pn-abas" aria-label="Seções do painel">
    <ul>${ABAS.map(([id, nome, ico]) => `<li><a class="pn-aba" href="#${id}" data-aba="${id}">${icone(ico)}<span>${esc(nome)}</span><b class="pd-aba-n" data-n="${id}" hidden></b></a></li>`).join('')}</ul>
  </nav>
  <main class="pn-conteudo" id="pn-conteudo" tabindex="-1">
    <p class="ag-carregando">${icone('relogio')}<span>Carregando os pedidos…</span></p>
    <noscript><p class="ag-erro-geral">Para usar o painel, ative o JavaScript do navegador.</p></noscript>
  </main>
</div>
<p class="sr" id="pn-anuncio" aria-live="polite"></p>
<div class="pn-aviso-flutuante" id="pn-toast" role="status" aria-live="polite" hidden></div>
<dialog class="ag-dialogo pn-dialogo" id="pn-dialogo" aria-labelledby="pn-dialogo-tit"></dialog>
${dadosJson(dados)}
</body>
</html>`;
}

module.exports = { paginaCardapio, paginaFinalizar, paginaAcompanhar, paginaPainel, dadosDaPagina, bairrosDaCidade, fotosDosSabores, ICONES, ABAS };
