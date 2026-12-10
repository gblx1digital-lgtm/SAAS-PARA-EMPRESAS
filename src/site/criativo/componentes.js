/**
 * Peças do motor novo, comuns aos nichos: cabeçalho, primeira dobra, título de seção, os desenhos de cada família de
 * seção (oferta, sobre, processo, equipe, galeria, convite, dúvidas, localização e final), rodapé e a barra do
 * celular. Só HTML: o desenho de cada peça está em src/site/criativo.css e os valores de cada site (cores, fontes,
 * cantos, respiro, movimento...) em src/site/criativo/tokens.js.
 *
 * Cada peça recebe o conteúdo pronto do adaptador do nicho (src/site/criativo/<nicho>.js): textos, fotos (com o selo
 * "Imagem ilustrativa" nas do banco), botões e os blocos próprios do nicho. As marcas que o script das páginas
 * (site.js e odontologia-navegador.js) e a conferência no navegador procuram continuam em todas: #topo, .logo,
 * #menu-btn, #nav[data-espiao], .hero#inicio com .hero-rotulo, .hero-tit, .hero-sub e .acoes, .btn, .barra-agendar,
 * .faq details, #mapa e #mapa-carregar, .foto, [data-janela], [data-abas], [data-car], #final e .rv.
 *
 * Os nomes de classe do motor (c-...) só ganham nomes novos, nunca mudam: o estilo exclusivo da IA se refere a eles.
 * Sem estilo em linha (a política de segurança das páginas proíbe).
 */
const P = require('../pagina');

const { esc, comDestaque } = P;
const dois = (n) => String(n).padStart(2, '0');
// O nome da empresa em letra enorme (capa de revista e rodapé gigante): o tamanho acompanha o comprimento do nome
const comprimento = (nome) => (String(nome).length > 24 ? ' nome-longo' : String(nome).length > 14 ? ' nome-medio' : '');

// ─── Fotos ────────────────────────────────────────────────────────────────────
/**
 * Uma foto do adaptador: { img(opts) → <img>, selo(cls) → o selo "Imagem ilustrativa" (nada nas fotos reais),
 * legenda (o crédito do Google, em <figcaption>), banco, foco, deitada, prop (largura sobre altura; 0 sem ela) }.
 * figura(): a foto numa moldura (o selo por cima, fora do movimento do parallax).
 */
function figura(f, { cls = '', sizes = '100vw', eager = false, max, alt, paralaxe = 0, semLegenda = false } = {}) {
  if (!f) return '';
  const img = f.img({ cls: f.foco, sizes, eager, max, alt });
  const dentro = paralaxe ? `<span class="c-foto-in c-par" data-parallax="${paralaxe}">${img}</span>` : `<span class="c-foto-in">${img}</span>`;
  return `<figure class="c-foto${f.banco ? ' c-ilus' : ''}${cls ? ` ${cls}` : ''}">${dentro}${semLegenda ? '' : f.legenda || ''}${f.selo('')}</figure>`;
}
/**
 * A largura (em vw) do arquivo de uma foto recortada numa moldura de proporção fixa: a largura da moldura, maior quando
 * a foto é mais deitada que a moldura (ela cobre a moldura pela altura e aparece mais larga que ela). f.prop: largura
 * sobre altura da foto (sem ela, 3:2). Usada nas peças revistas, para o navegador escolher um arquivo que não fica esticado.
 */
const vwNaMoldura = (f, largura, moldura) => `${Math.min(300, Math.ceil(largura * Math.max(1, ((f && f.prop) || 1.5) / moldura)))}vw`;

// ─── Botões ───────────────────────────────────────────────────────────────────
/**
 * Botão (link): tipo cor, linha ou claro; grande: btn-lg. marca: o atributo que marca o convite para a medição no
 * navegador quando o endereço não diz (a pizzaria: o pedido fica na própria página, em #pedido); só valores fixos do
 * adaptador, nunca texto da empresa.
 */
function botao(m, { href, texto, tipo = 'cor', grande = false, cls = '', seta = true, ico = '', marca = '' }) {
  return `<a class="btn btn-${tipo}${grande ? ' btn-lg' : ''}${cls ? ` ${cls}` : ''}" href="${esc(href)}"${marca ? ` ${marca}` : ''}>${ico ? m.ic(ico) : ''}<span>${esc(texto)}</span>${seta ? m.ic('seta') : ''}</a>`;
}
/**
 * O convite principal (agendar, pedir, reservar...) e o secundário do adaptador (WhatsApp, ligar, mapa ou âncora).
 * m.cta: { href, texto, marca (opcional: o atributo do convite, como em botao), ico (opcional: o ícone da barra do
 * celular; sem ele, o calendário) }.
 */
const principal = (m, { tipo = 'cor', grande = true, cls = 'c-btn-principal', texto } = {}) => botao(m, { href: m.cta.href, texto: texto || m.cta.texto, tipo, grande, cls, marca: m.cta.marca });

// ─── Título de seção ──────────────────────────────────────────────────────────
/**
 * O título de cada seção (um dos 6 padrões, pela classe st-... do html): o número da seção, o rótulo, o título (o
 * *trecho* vira destaque) e o texto. lado: o que vai ao lado do título (as setas do carrossel).
 */
function cabeca({ id, rotulo = '', titulo = '', texto = '', n = 0, cls = '', lado = '' }) {
  return `<div class="c-cab${cls ? ` ${cls}` : ''} rv">
        <span class="c-num" aria-hidden="true">${dois(n || 1)}</span>
        <div class="c-cab-in">
          ${rotulo ? `<p class="c-rot">${esc(rotulo)}</p>` : ''}
          <h2 id="${esc(id)}" class="c-h2">${comDestaque(titulo)}</h2>
          ${texto ? `<p class="c-cab-txt">${esc(texto)}</p>` : ''}
        </div>${lado ? `\n        ${lado}` : ''}
      </div>`;
}

/**
 * A seção: família (oferta, sobre...), desenho, tom do fundo (base, alt, escuro, cor), id, o rótulo da estrutura de
 * hoje (data-arte: a conferência e a correção automática usam) e o do motor novo (data-c).
 */
function secao({ familia, desenho, tom = 'base', id = '', arte = '', titId = '', corpo, cls = '', larga = false }) {
  const classes = ['c-sec', `c-${familia}`, `c-${familia}--${desenho}`, `t-${tom}`, cls].filter(Boolean).join(' ');
  return `<section class="${classes}"${id ? ` id="${esc(id)}"` : ''}${titId ? ` aria-labelledby="${esc(titId)}"` : ''}${arte ? ` data-arte="${esc(arte)}"` : ''} data-c="${esc(`${familia}:${desenho}`)}">
    <div class="c-wrap${larga ? ' c-wrap-larga' : ''}">
      ${corpo}
    </div>
  </section>`;
}

// ─── Cabeçalho ────────────────────────────────────────────────────────────────
/**
 * m.topo: { nome, marca (o símbolo do logo), links [[href, texto]], info [html] (faixa de informações), contato (html,
 * no menu aberto) }. desenho: barra, centralizado, minimo, transparente, faixa_info ou flutuante.
 */
function topo(m, desenho) {
  const t = m.topo;
  const transparente = desenho === 'transparente';
  const tamanho = t.nome.length > 26 ? ' logo-longo' : t.nome.length > 17 ? ' logo-medio' : '';
  const info = desenho === 'faixa_info' && t.info.length
    ? `<div class="c-topo-info"><div class="c-wrap c-topo-info-in">${t.info.map(x => `<span>${x}</span>`).join('')}</div></div>\n  ` : '';
  return `<header class="topo c-topo c-topo--${desenho} t-base ${transparente ? 'topo-transparente' : 'topo-solido'}" id="topo">
  ${info}<div class="c-wrap c-topo-in">
    <a class="logo c-logo${tamanho}" href="#inicio" aria-label="${esc(t.nome)}, início">${t.marca}<span class="logo-nome">${esc(t.nome)}</span></a>
    <nav class="nav c-nav" id="nav" aria-label="Menu principal" data-espiao>
      <ul class="c-nav-lista">${t.links.map(([href, txt]) => `<li><a href="${esc(href)}">${esc(txt)}</a></li>`).join('')}</ul>
      ${botao(m, { href: m.cta.href, texto: m.cta.texto, cls: 'c-nav-cta', seta: false, marca: m.cta.marca })}
      ${t.contato ? `<div class="c-nav-contato">${t.contato}</div>` : ''}
    </nav>
    <button class="menu-btn c-menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="nav" aria-label="Abrir menu">${m.ic('menu', 'ico i-abrir')}${m.ic('fechar', 'ico i-fechar')}</button>
  </div>
</header>`;
}

// ─── Primeira dobra ───────────────────────────────────────────────────────────
/** Tamanho do título principal pela quantidade de letras (no celular, até 3 ou 4 linhas). */
function tamanhoDoTitulo(titulo) {
  const n = String(titulo || '').replace(/\*/g, '').trim().length;
  return n <= 18 ? 'h-curto' : n <= 32 ? 'h-medio' : n <= 48 ? 'h-longo' : 'h-extra';
}

/**
 * O texto da primeira dobra: rótulo, título (h1), subtítulo, o convite principal e o secundário e os selos (lugar,
 * agendamento online, "Aberto agora"). m.abertura: { rotulo, titulo, subtitulo }.
 */
function textoDaDobra(m, { cls = '', extra = '', semSelos = false } = {}) {
  const t = m.abertura;
  return `<div class="hero-txt c-dobra-txt${cls ? ` ${cls}` : ''}">
        ${t.rotulo ? `<p class="hero-rotulo c-dobra-rot">${esc(t.rotulo)}</p>` : ''}
        <h1 id="hero-tit" class="hero-tit c-dobra-tit ${tamanhoDoTitulo(t.titulo)}">${comDestaque(t.titulo)}</h1>
        <p class="hero-sub c-dobra-sub">${esc(t.subtitulo)}</p>
        <div class="acoes c-dobra-acoes">${principal(m)}${m.secundario || ''}</div>
        ${extra}${semSelos ? '' : m.selos || ''}
      </div>`;
}

// sizes das fotos da primeira dobra (a foto deitada recortada numa caixa alta precisa de um arquivo mais largo)
const TAM = {
  cheia: '(min-aspect-ratio: 4/3) 100vw, 135vh',
  dividida: '(min-width: 960px) 72vw, 100vw',
  larga: '(min-width: 1440px) 1440px, 100vw',
  moldura: '(min-width: 960px) 56vw, 100vw',
  arco: '(min-width: 960px) 62vw, 120vw',
  colagem: '(min-width: 960px) 46vw, 80vw',
  colagemMini: '(min-width: 960px) 26vw, 46vw',
  assimetrica: '(min-width: 960px) 70vw, 100vw',
  letreiro: '(min-width: 960px) 64vw, 100vw'
};

// sizes da foto principal de cada primeira dobra (o preload da página usa o mesmo)
const TAM_DOBRA = {
  ponta: TAM.cheia, revista: TAM.cheia, cartao: TAM.cheia, dividida: TAM.dividida, editorial: TAM.larga, colagem: TAM.colagem,
  moldura: TAM.moldura, arco: TAM.arco, panoramica: '100vw', assimetrica: TAM.assimetrica, letreiro: TAM.letreiro
};
// Sites com as fotos reais (fotos: 2, sempre com a foto no alto no celular: src/site/criativo-movel.css): até 959 px, a
// foto do arco tem no máximo 78% da largura e 340 px, num recorte 4:3. Mesmo uma foto bem deitada (16:9) cabe em 100vw
// e, a partir de 480 px, em 460 px: com o tamanho certo, o celular não baixa um arquivo maior do que mostra (a foto do
// Google vem do Google a cada visita). Os sites feitos antes ficam com o de sempre (as travas).
const TAM_FOTOS2 = { arco: '(min-width: 960px) 62vw, (min-width: 480px) 460px, 100vw' };
/** sizes da foto principal da primeira dobra: o mesmo na foto e no preload da página. */
const tamanhoDaDobra = (dobra, fotos2 = false) => (fotos2 && TAM_FOTOS2[dobra]) || TAM_DOBRA[dobra] || '100vw';

/** Marcas da direção que a dobra mostra como grafismo (só desenho: aria-hidden). */
const deco = (cls, n = 3) => `<div class="hero-deco c-deco ${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<span class="c-deco-${i + 1}"></span>`).join('')}</div>`;

/**
 * O quadro do nicho por cima da foto da abertura, ou no bloco do texto, como na moldura, quando a foto que ele cobriria
 * é do Google (sites com as fotos reais: d.miniNoTexto, src/site/criativo/comum.js). Sem a marca, como sempre.
 */
const miniNaFoto = (d, onde) => (d.miniNoTexto ? '' : d.mini(onde));
const comMini = (d, o = {}) => (d.miniNoTexto ? { ...o, extra: `${o.extra || ''}${d.mini('moldura')}` } : o);

/**
 * As 12 composições. m.dobra: { capa (foto ou null), extras [fotos], veu ('veu-1'...'veu-3'), mini(onde) (o bloco do
 * nicho sobre a foto: os próximos horários), miniNoTexto (o bloco vai para o texto), fotos2 (o site com as fotos reais),
 * nome, lugar, info [html], letreiro [palavras] }.
 */
const DOBRAS = {
  // Foto de ponta a ponta, o texto embaixo sobre o véu
  ponta: (m, d) => `<section class="hero hero-imersiva c-dobra c-dobra--ponta t-foto ${d.veu}" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia c-dobra-midia">${d.capa.img({ cls: d.capa.foco, eager: true, sizes: TAM.cheia })}</div>
    ${d.capa.selo('c-selo-dobra')}
    <div class="c-wrap c-dobra-in">
      ${textoDaDobra(m)}
      ${d.mini('ponta')}
    </div>
  </section>`,
  // Texto de um lado, a foto do outro até a borda da tela
  dividida: (m, d) => `<section class="hero c-dobra c-dobra--dividida t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-dobra-grade">
      ${figura(d.capa, { cls: 'c-dobra-foto', sizes: TAM.dividida, eager: true })}
      <div class="c-dobra-lado">${textoDaDobra(m, comMini(d))}</div>
      ${miniNaFoto(d, 'dividida')}
    </div>
  </section>`,
  // Título grande na largura toda e a foto larga embaixo
  editorial: (m, d) => `<section class="hero c-dobra c-dobra--editorial t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-wrap">
      ${textoDaDobra(m, comMini(d, { cls: 'c-dobra-txt-ed' }))}
      <div class="c-dobra-ed-foto">${figura(d.capa, { cls: 'c-dobra-foto', sizes: TAM.larga, eager: true })}${miniNaFoto(d, 'editorial')}</div>
    </div>
  </section>`,
  // Só tipografia, sem foto: o título enorme e o grafismo da direção. Nos sites com a marca das peças revistas, o
  // painel com a ilustração do ramo antes do texto (d.arte: src/site/criativo/arte.js; '' nos sites feitos antes)
  tipografica: (m, d) => `<section class="hero c-dobra c-dobra--tipografica t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    ${deco('c-deco-tipo', 4)}
    <div class="c-wrap c-dobra-tipo${d.arte ? ' c-com-arte' : ''}">
      ${d.arte || ''}${textoDaDobra(m)}
      <div class="c-dobra-tipo-lado">${d.cartao || ''}${d.mini('tipografica')}</div>
    </div>
  </section>`,
  // Colagem de três fotos ao lado do texto
  colagem: (m, d) => `<section class="hero c-dobra c-dobra--colagem t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-wrap c-dobra-col">
      ${textoDaDobra(m, comMini(d))}
      <div class="c-colagem${d.capa.banco ? ' c-ilus' : ''}">
        <figure class="c-col-1">${d.capa.img({ cls: d.capa.foco, eager: true, sizes: TAM.colagem })}</figure>
        ${d.extras.slice(0, 2).map((f, i) => `<figure class="c-col-${i + 2}">${f.img({ cls: f.foco, sizes: TAM.colagemMini })}</figure>`).join('')}
        ${d.capa.banco ? d.capa.seloPlural() : ''}
        ${miniNaFoto(d, 'colagem')}
      </div>
    </div>
  </section>`,
  // A foto numa moldura (passe-partout) ao lado do texto
  moldura: (m, d) => `<section class="hero c-dobra c-dobra--moldura t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-wrap c-dobra-mold">
      <div class="c-moldura">${figura(d.capa, { cls: 'c-dobra-foto', sizes: TAM.moldura, eager: true })}</div>
      ${textoDaDobra(m, { extra: d.mini('moldura') })}
    </div>
  </section>`,
  // A foto num arco, com uma forma da cor da marca atrás
  arco: (m, d) => `<section class="hero c-dobra c-dobra--arco t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    ${deco('c-deco-arco', 2)}
    <div class="c-wrap c-dobra-arco">
      ${textoDaDobra(m, comMini(d))}
      <div class="c-arco">${figura(d.capa, { cls: 'c-dobra-foto', sizes: tamanhoDaDobra('arco', d.fotos2), eager: true })}${miniNaFoto(d, 'arco')}</div>
    </div>
  </section>`,
  // Foto de ponta a ponta e o texto num cartão por cima (o texto nunca fica direto sobre a foto)
  cartao: (m, d) => `<section class="hero c-dobra c-dobra--cartao t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia c-dobra-midia">${d.capa.img({ cls: d.capa.foco, eager: true, sizes: TAM.cheia })}</div>
    ${d.capa.selo('c-selo-dobra')}
    <div class="c-wrap c-dobra-in">
      <div class="c-dobra-cartao">${textoDaDobra(m)}</div>
      ${d.mini('cartao')}
    </div>
  </section>`,
  // O texto numa faixa e a foto panorâmica embaixo, de ponta a ponta
  panoramica: (m, d) => `<section class="hero c-dobra c-dobra--panoramica t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-wrap">${textoDaDobra(m, comMini(d, { cls: 'c-dobra-txt-pan' }))}</div>
    <div class="c-dobra-pan">${figura(d.capa, { cls: 'c-dobra-foto', sizes: '100vw', eager: true })}${miniNaFoto(d, 'panoramica')}</div>
  </section>`,
  // Foto deslocada, o texto num bloco que avança sobre ela e as informações da empresa
  assimetrica: (m, d) => `<section class="hero c-dobra c-dobra--assimetrica t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-wrap c-dobra-ass">
      ${figura(d.capa, { cls: 'c-dobra-foto', sizes: TAM.assimetrica, eager: true })}
      <div class="c-dobra-bloco">${textoDaDobra(m, d.info.length ? { extra: `<ul class="c-dobra-info">${d.info.map(x => `<li>${x}</li>`).join('')}</ul>`, semSelos: true } : {})}</div>
      ${d.mini('assimetrica')}
    </div>
  </section>`,
  // Capa de revista: o nome enorme no alto, a foto inteira e o título embaixo
  revista: (m, d) => `<section class="hero hero-imersiva c-dobra c-dobra--revista t-foto ${d.veu}" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia c-dobra-midia">${d.capa.img({ cls: d.capa.foco, eager: true, sizes: TAM.cheia })}</div>
    ${d.capa.selo('c-selo-dobra')}
    <div class="c-wrap c-dobra-in">
      <p class="c-revista-nome${comprimento(d.nome)}" aria-hidden="true">${esc(d.nome)}</p>
      ${textoDaDobra(m)}
      ${d.mini('revista')}
    </div>
  </section>`,
  // O título fixo, uma faixa com palavras em movimento contínuo (parado com "reduzir movimento") e a foto
  letreiro: (m, d) => {
    const frase = d.letreiro.map(p => `<span>${esc(p)}</span>`).join('<span class="c-let-sep">✦</span>');
    return `<section class="hero c-dobra c-dobra--letreiro t-${d.tom}" id="inicio" aria-labelledby="hero-tit">
    <div class="c-wrap c-dobra-let">
      ${textoDaDobra(m)}
      ${figura(d.capa, { cls: 'c-dobra-foto', sizes: TAM.letreiro, eager: true })}
    </div>
    <div class="hero-deco c-letreiro" aria-hidden="true"><div class="c-let-trilho"><p>${frase}<span class="c-let-sep">✦</span></p><p>${frase}<span class="c-let-sep">✦</span></p></div></div>
    ${d.mini('letreiro')}
  </section>`;
  }
};

/** A primeira dobra do desenho pedido (o adaptador já conferiu que a empresa tem as fotos que ele pede). */
const dobra = (m, desenho) => (DOBRAS[desenho] || DOBRAS.tipografica)(m, m.dobra);

// ─── Oferta (tratamentos, serviços ou cardápio) ───────────────────────────────
/**
 * Itens: { nome, etq (etiqueta "exemplo"), desc, ico (o ícone), foto, acoes (Conhecer, Agendar...), cat (a área), mais
 * (texto extra do destaque) }. s: { cab, itens, filtro, nota, cta, n (número da seção) }.
 */
const tituloItem = (x, tag = 'h3') => `<${tag} class="c-item-tit">${esc(x.nome)}${x.etq || ''}</${tag}>`;
const descItem = (x) => (x.desc ? `<p class="c-item-desc">${esc(x.desc)}</p>` : '');
const rvd = (i, n = 3) => `rv rv-d${(i % n) + 1}`;

/**
 * O arquivo de cada foto do mosaico de serviços. Peças revistas (s.pecas): pela largura da posição no computador (4, 2
 * ou 3 colunas de 6; a última sozinha na linha, as 6), no lugar de 30vw para todas menos a primeira, que deixava as de
 * 3 colunas e a última esticadas. Sem a marca, o de antes.
 */
function tamanhoNoMosaico(s, i) {
  if (!s.pecas) return { sizes: i === 0 ? '(min-width: 960px) 52vw, 100vw' : '(min-width: 960px) 30vw, 100vw', max: i === 0 ? 1200 : 800 };
  const k = i % 5;
  const ultima = i === s.itens.length - 1;
  const pc = (k === 0 || k === 3) && ultima ? 96 : k === 0 ? 62 : k >= 3 ? 46 : 30;
  return { sizes: `(min-width: 960px) ${pc}vw, 100vw`, max: pc >= 46 ? 1200 : 800 };
}

const OFERTAS = {
  lista: (s) => `<ol class="c-ofl">${s.itens.map((x, i) => `<li class="c-ofl-item ${rvd(i)}" data-cat="${esc(x.cat)}">
          <span class="c-ofl-n" aria-hidden="true">${dois(i + 1)}</span>
          <div class="c-ofl-corpo">${tituloItem(x)}${descItem(x)}${x.acoes}</div>
          ${x.foto ? figura(x.foto, { cls: 'c-ofl-foto', sizes: '(min-width: 960px) 200px, 112px', max: 800, alt: '' }) : s.reais ? '' : `<span class="c-ofl-ico" aria-hidden="true">${x.ico}</span>`}
        </li>`).join('')}</ol>`,
  cartoes: (s) => `<ul class="c-ofc n${Math.min(s.itens.length, 9)}">${s.itens.map((x, i) => `<li class="c-ofc-item ${x.foto ? 'com-foto' : 'sem-foto'} ${rvd(i)}" data-cat="${esc(x.cat)}">
          ${x.foto ? figura(x.foto, { cls: 'c-ofc-foto', sizes: '(min-width: 1100px) 400px, (min-width: 640px) 46vw, 100vw', max: 800, alt: '' }) : s.reais ? '' : `<span class="c-ofc-ico" aria-hidden="true">${x.ico}</span>`}
          <div class="c-ofc-corpo">${x.foto && !s.reais ? `<span class="c-ofc-mini" aria-hidden="true">${x.ico}</span>` : ''}${tituloItem(x)}${descItem(x)}${x.acoes}</div>
        </li>`).join('')}</ul>`,
  destaque: (s) => {
    const d = s.itens.find(x => x.destaque) || s.itens[0];
    const resto = s.itens.filter(x => x !== d);
    return `<div class="c-ofd">
        <article class="c-ofd-principal${d.foto ? ' com-foto' : ''} rv" data-cat="${esc(d.cat)}">
          ${d.foto ? figura(d.foto, { cls: 'c-ofd-foto', sizes: '(min-width: 960px) 46vw, 100vw', max: 1200, alt: '' }) : ''}
          <div class="c-ofd-corpo">${s.reais ? '' : `<span class="c-ofd-ico" aria-hidden="true">${d.ico}</span>`}${tituloItem(d)}${descItem(d)}${d.mais ? `<p class="c-ofd-mais">${esc(d.mais)}</p>` : ''}${d.acoes}</div>
        </article>
        <ul class="c-ofd-lista">${resto.map((x, i) => `<li class="c-ofd-item ${rvd(i)}" data-cat="${esc(x.cat)}">${s.reais ? '' : `<span class="c-ofd-mini" aria-hidden="true">${x.ico}</span>`}<div>${tituloItem(x)}${descItem(x)}${x.acoes}</div></li>`).join('')}</ul>
      </div>`;
  },
  // Abas por área (o odontologia-navegador.js liga as abas; sem JavaScript, as áreas aparecem em sequência)
  abas: (s) => {
    const grupos = [...new Set(s.itens.map(x => x.cat))];
    const areas = grupos.map((g, n) => ({ g, n, id: `area-${n + 1}`, lista: s.itens.filter(x => x.cat === g) }));
    const botoes = areas.map(a => `<button type="button" class="c-aba" id="aba-${a.n + 1}" data-aba="${a.id}"><span>${esc(a.g)}</span><small aria-hidden="true">${a.lista.length}</small></button>`).join('');
    const paineis = areas.map((a) => {
      const capa = a.lista.find(x => x.foto);
      return `<div class="c-aba-painel${capa || !s.reais ? '' : ' sem-foto'}" id="${a.id}">
          ${capa ? figura(capa.foto, { cls: 'c-aba-foto', sizes: '(min-width: 960px) 46vw, 100vw', max: 1200, alt: '' }) : s.reais ? '' : `<span class="c-aba-foto c-aba-sem" aria-hidden="true">${a.lista[0].ico}</span>`}
          <div class="c-aba-corpo">
            <h3 class="c-aba-tit"><span class="c-aba-n" aria-hidden="true">${dois(a.n + 1)}</span>${esc(a.g)}</h3>
            <ul class="c-aba-itens">${a.lista.map((x, i) => `<li class="c-aba-item ${rvd(i)}">${s.reais ? '' : `<span class="c-aba-ico" aria-hidden="true">${x.ico}</span>`}<div>${tituloItem(x, 'h4')}${descItem(x)}${x.acoes}</div></li>`).join('')}</ul>
          </div>
        </div>`;
    }).join('');
    return `<div class="c-abas n${areas.length}" data-abas>
        <div class="c-abas-lista od-abas-lista" data-abas-lista aria-label="Áreas">${botoes}</div>
        <div class="c-abas-paineis">${paineis}</div>
      </div>`;
  },
  // Carrossel com encaixe (as setas ficam no título: [data-car-nav]); a lista rola com o dedo, o mouse e o teclado
  carrossel: (s) => `<div class="c-car rv" data-car>
        <ul class="c-car-lista od-car-lista n${Math.min(s.itens.length, 9)}" tabindex="0" aria-label="${esc(s.rotuloCarrossel || 'Lista: role para o lado para ver todos')}">${s.itens.map(x => `<li class="c-car-item od-car-item ${x.foto ? 'com-foto' : 'sem-foto'}">
          ${x.foto ? figura(x.foto, { cls: 'c-car-foto', sizes: '(min-width: 1100px) 640px, (min-width: 422px) 560px, 140vw', max: 1200, alt: '' }) : s.reais ? '' : `<span class="c-car-foto c-car-sem" aria-hidden="true">${x.ico}</span>`}
          <div class="c-car-corpo">${tituloItem(x)}${descItem(x)}${x.acoes}</div>
        </li>`).join('')}</ul>
      </div>`,
  // Mosaico: o primeiro grande, os outros em tamanhos variados (o texto sempre numa faixa sólida, nunca sobre a foto)
  mosaico: (s) => `<ul class="c-ofm n${Math.min(s.itens.length, 9)}">${s.itens.map((x, i) => `<li class="c-ofm-item c-ofm-${(i % 5) + 1} ${x.foto ? 'com-foto' : 'sem-foto'} ${rvd(i)}" data-cat="${esc(x.cat)}">
          ${x.foto ? figura(x.foto, { cls: 'c-ofm-foto', ...tamanhoNoMosaico(s, i), alt: '' }) : s.reais ? '' : `<span class="c-ofm-ico" aria-hidden="true">${x.ico}</span>`}
          <div class="c-ofm-corpo">${tituloItem(x)}${descItem(x)}${x.acoes}</div>
        </li>`).join('')}</ul>`,
  // Tabela: nome, descrição e ações em colunas, com filetes (sem fotos)
  tabela: (s) => `<div class="c-oft" role="list">${s.itens.map((x, i) => `<div class="c-oft-linha ${rvd(i, 4)}" role="listitem" data-cat="${esc(x.cat)}">
          ${s.reais ? '' : `<span class="c-oft-ico" aria-hidden="true">${x.ico}</span>`}${tituloItem(x)}${descItem(x)}${x.acoes}
        </div>`).join('')}</div>`,
  // Índice: os nomes em letra grande; no computador, a foto do item em que o mouse ou o foco está aparece ao lado
  indice: (s) => {
    const comFoto = s.itens.filter(x => x.foto).slice(0, 12);
    return `<div class="c-ofi${comFoto.length ? ' com-visor' : ''}">
        <ol class="c-ofi-lista">${s.itens.map((x, i) => `<li class="c-ofi-item ${rvd(i, 4)}" data-cat="${esc(x.cat)}"${x.foto && comFoto.includes(x) ? ` data-visor="${comFoto.indexOf(x) + 1}"` : ''}>
          <span class="c-ofi-n" aria-hidden="true">${dois(i + 1)}</span><div class="c-ofi-corpo">${tituloItem(x)}${descItem(x)}${x.acoes}</div>
        </li>`).join('')}</ol>
        ${comFoto.length ? `<div class="c-ofi-visor" aria-hidden="true">${comFoto.map((x, i) => `<div class="c-ofi-fig c-ofi-fig-${i + 1}">${figura(x.foto, { cls: 'c-ofi-foto', sizes: '(min-width: 960px) 40vw, 100vw', max: 1200, alt: '' })}</div>`).join('')}</div>` : ''}
      </div>`;
  }
};

function oferta(m, s, desenho) {
  const lado = desenho === 'carrossel' ? s.setas || '' : '';
  const filtro = ['lista', 'cartoes'].includes(desenho) ? s.filtro || '' : '';
  const corpo = `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n, lado })}
      ${filtro}
      ${(OFERTAS[desenho] || OFERTAS.cartoes)(m && m.reais ? { ...s, reais: true } : s)}
      ${s.nota || ''}
      ${s.cta ? `<div class="acoes c-sec-acoes rv">${s.cta}</div>` : ''}`;
  return secao({ familia: 'oferta', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, corpo, larga: desenho === 'mosaico' });
}

// ─── Sobre ────────────────────────────────────────────────────────────────────
/**
 * s: { cab, texto, destaque (html), extras (html: dados legais, notas), foto, lado (o bloco do profissional), valores
 * ({ titulo, itens [{ ico, titulo, texto }] } ou null), cta }.
 */
// Peças 3 (s.numero): o número da seção também no título da clínica e no do agendamento (o título delas não é o comum)
const numeroSolto = (s) => (s.numero ? `<span class="c-num c-num-solto" aria-hidden="true">${dois(s.n || 1)}</span>` : '');
function textoSobre(s, { grande = false } = {}) {
  return `${numeroSolto(s)}${s.cab.rotulo ? `<p class="c-rot rv">${esc(s.cab.rotulo)}</p>` : ''}
          <h2 id="${esc(s.titId)}" class="c-h2 rv">${comDestaque(s.cab.titulo)}</h2>
          <p class="c-sobre-p${grande ? ' c-sobre-grande' : ''} rv">${esc(s.texto)}</p>
          ${s.destaque || ''}${s.extras || ''}`;
}
function valoresSobre(s, { numerados = false } = {}) {
  const v = s.valores;
  if (!v || !v.itens.length) return '';
  if (s.reais) numerados = true;
  const tag = v.titulo ? 'h4' : 'h3';
  return `<div class="c-valores${numerados ? ' c-valores-n' : ''}">
        ${v.titulo ? `<h3 class="c-valores-tit rv">${esc(v.titulo)}</h3>` : ''}
        <${numerados ? 'ol' : 'ul'} class="c-valores-lista n${v.itens.length}">${v.itens.map((x, i) => `<li class="${rvd(i, 4)}"><span class="c-valor-marca" aria-hidden="true">${numerados ? dois(i + 1) : x.ico}</span><${tag}>${esc(x.titulo)}</${tag}><p>${esc(x.texto)}</p></li>`).join('')}</${numerados ? 'ol' : 'ul'}>
      </div>`;
}
const acoesSobre = (s) => (s.cta ? `<div class="acoes rv">${s.cta}</div>` : '');

const SOBRES = {
  lado: (s) => `<div class="c-sobre-grade${s.foto || s.lado ? '' : ' so-texto'}">
        ${s.foto || s.lado ? `<div class="c-sobre-midia">${figura(s.foto, { cls: 'c-sobre-foto rv', sizes: '(min-width: 960px) 60vw, 100vw', max: 1200, paralaxe: s.paralaxe })}${s.lado || ''}</div>` : ''}
        <div class="c-sobre-txt">${textoSobre(s)}${acoesSobre(s)}</div>
      </div>
      ${valoresSobre(s)}`,
  faixa: (s) => `${figura(s.foto, { cls: 'c-sobre-faixa rv', sizes: '100vw', max: 1920, paralaxe: s.paralaxe })}
      <div class="c-sobre-sobe${s.lado ? ' com-lado' : ''}">
        <div class="c-sobre-cartao">${textoSobre(s)}${acoesSobre(s)}</div>
        ${s.lado || valoresSobre(s)}
      </div>
      ${s.lado ? valoresSobre(s) : ''}`,
  manifesto: (s) => `<div class="c-manifesto${s.foto || s.lado ? '' : ' so-texto'}">
        <div class="c-manifesto-txt">${textoSobre(s, { grande: true })}${acoesSobre(s)}</div>
        ${s.foto || s.lado ? `<div class="c-manifesto-lado">${figura(s.foto, { cls: 'c-sobre-foto rv', sizes: '(min-width: 960px) 40vw, 100vw', max: 1200 })}${s.lado || ''}</div>` : ''}
      </div>
      ${valoresSobre(s, { numerados: true })}`,
  // Peças revistas: o arquivo pela moldura em pé (4:5), que recorta a foto deitada pela altura e ficava esticada
  // Com a regra das fotos reais (s.reais), sem foto: nem a coluna da foto nem o bloco de cor que ficava atrás dela
  colagem: (s) => `<div class="c-sobre-col${s.reais && !s.foto && !s.lado ? ' so-texto' : ''}">
        ${s.reais && !s.foto && !s.lado ? '' : `<div class="c-sobre-col-midia">${s.foto ? figura(s.foto, { cls: 'c-sobre-foto rv', sizes: s.pecas ? `(min-width: 960px) ${vwNaMoldura(s.foto, 42, 4 / 5)}, ${vwNaMoldura(s.foto, 92, 4 / 5)}` : '(min-width: 960px) 50vw, 100vw', max: 1200 }) : ''}${s.reais && !s.foto ? '' : '<span class="c-sobre-bloco" aria-hidden="true"></span>'}${s.lado || ''}</div>`}
        <div class="c-sobre-txt">${textoSobre(s)}${acoesSobre(s)}</div>
      </div>
      ${valoresSobre(s)}`,
  valores: (s) => {
    // Peças revistas (s.pecas): a foto sai da coluna do texto, que ficava bem mais comprida que a dos valores e deixava
    // um vão ao lado deles no computador. Com os valores, a foto vira uma faixa larga embaixo das duas colunas; sem eles,
    // fica na coluna ao lado do texto. No celular, continua depois do texto, antes dos valores.
    if (s.pecas && s.foto) {
      const vals = valoresSobre(s, { numerados: true });
      return `<div class="c-sobre-val c-sobre-val--${vals ? 'faixa' : 'lado'}">
        <div class="c-sobre-txt">${textoSobre(s)}${acoesSobre(s)}${s.lado || ''}</div>
        ${figura(s.foto, { cls: 'c-sobre-foto c-sobre-val-foto rv', sizes: vals ? '(min-width: 960px) 90vw, 100vw' : '(min-width: 960px) 46vw, 100vw', max: vals ? 1920 : 1200 })}
        ${vals}
      </div>`;
    }
    return `<div class="c-sobre-val">
        <div class="c-sobre-txt">${textoSobre(s)}${acoesSobre(s)}${s.foto ? figura(s.foto, { cls: 'c-sobre-foto c-sobre-foto-baixa rv', sizes: '(min-width: 960px) 40vw, 100vw', max: 1200 }) : ''}${s.lado || ''}</div>
        ${valoresSobre(s, { numerados: true }) || '<div></div>'}
      </div>`;
  },
  tipografico: (s) => `<div class="c-sobre-tipo">
        <div class="c-sobre-tipo-cab">${numeroSolto(s)}${s.cab.rotulo ? `<p class="c-rot rv">${esc(s.cab.rotulo)}</p>` : ''}<h2 id="${esc(s.titId)}" class="c-h2 c-h2-enorme rv">${comDestaque(s.cab.titulo)}</h2></div>
        <div class="c-sobre-tipo-corpo"><p class="c-sobre-p c-sobre-grande rv">${esc(s.texto)}</p>${s.destaque || ''}${s.extras || ''}${acoesSobre(s)}</div>
        ${s.foto || s.lado ? `<div class="c-sobre-tipo-lado">${figura(s.foto, { cls: 'c-sobre-foto rv', sizes: '(min-width: 960px) 34vw, 100vw', max: 1200 })}${s.lado || ''}</div>` : ''}
      </div>
      ${valoresSobre(s)}`
};
// s.ctaNoFim (as peças 3): com a lista dos valores, o convite sai da coluna do texto e fecha a seção, depois da lista (a
// quinta rodada, fluidez: "'Agendar horário' aparece antes da lista 'Horário marcado, Pix e entrada acessível', que fica
// pendurada embaixo")
const sobre = (m, s, desenho) => {
  const fim = Boolean(s.ctaNoFim && s.cta && s.valores && s.valores.itens.length);
  const s2 = { ...s, ...(fim ? { cta: '' } : {}), ...(m && m.reais ? { reais: true } : {}) };
  const corpo = (SOBRES[desenho] || SOBRES.lado)(s2) + (fim ? `\n      <div class="acoes c-sobre-fim rv">${s.cta}</div>` : '');
  return secao({ familia: 'sobre', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, corpo, larga: desenho === 'faixa' });
};

// ─── Como funciona (processo) ─────────────────────────────────────────────────
/** s: { cab, itens [{ ico, titulo, texto, href, rotulo }], foto, cta }. */
const linkItem = (m, x) => (x.href ? `<a class="c-link" href="${esc(x.href)}"><span>${esc(x.rotulo)}</span>${m.ic('seta')}</a>` : '');
const PROCESSOS = {
  numerado: (m, s) => `<div class="c-proc-num">
        <div class="c-proc-lado">${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}${s.cta ? `<div class="acoes rv">${s.cta}</div>` : ''}</div>
        <ol class="c-proc-lista">${s.itens.map((x, i) => `<li class="${rvd(i, 4)}"><span class="c-proc-n" aria-hidden="true">${dois(i + 1)}</span><div><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p>${linkItem(m, x)}</div></li>`).join('')}</ol>
      </div>`,
  linha_tempo: (m, s) => `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n, cls: 'c-cab-centro' })}
      <ol class="c-tempo">${s.itens.map((x, i) => `<li class="${rvd(i, 2)}"><span class="c-tempo-marca" aria-hidden="true">${s.reais ? (s.semNumero ? '' : `<span class="c-marca-n">${dois(i + 1)}</span>`) : x.ico}</span><div class="c-tempo-corpo"><span class="c-tempo-n" aria-hidden="true">${dois(i + 1)}</span><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p>${linkItem(m, x)}</div></li>`).join('')}</ol>
      ${s.cta ? `<div class="acoes c-sec-acoes rv">${s.cta}</div>` : ''}`,
  cartoes: (m, s) => `<div class="c-proc-cart${s.foto ? ' com-foto' : ''}">
        ${s.foto ? figura(s.foto, { cls: 'c-proc-foto rv', sizes: '(min-width: 960px) 40vw, 100vw', max: 1200, paralaxe: s.paralaxe }) : ''}
        <div class="c-proc-corpo">
          ${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}
          <ul class="c-proc-cartoes n${s.itens.length}">${s.itens.map((x, i) => `<li class="${rvd(i, 4)}">${s.reais && s.semNumero ? '' : `<span class="c-proc-ico${s.reais ? ' c-proc-num' : ''}" aria-hidden="true">${s.reais ? dois(i + 1) : x.ico}</span>`}<h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p>${linkItem(m, x)}</li>`).join('')}</ul>
        </div>
      </div>`,
  faixa: (m, s) => `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}
      <div class="c-proc-faixa${s.foto ? ' com-foto' : ''}">
        ${s.foto ? figura(s.foto, { cls: 'c-proc-foto rv', sizes: '(min-width: 960px) 34vw, 100vw', max: 1200 }) : ''}
        <ol class="c-proc-passos n${s.itens.length}">${s.itens.map((x, i) => `<li class="${rvd(i, 4)}">${s.reais && s.semNumero ? '' : `<span class="c-proc-ico${s.reais ? ' c-proc-num' : ''}" aria-hidden="true">${s.reais ? dois(i + 1) : x.ico}</span>`}<h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p>${linkItem(m, x)}</li>`).join('')}</ol>
      </div>
      ${s.cta ? `<div class="acoes c-sec-acoes rv">${s.cta}</div>` : ''}`
};
const processo = (m, s, desenho) => secao({ familia: 'processo', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, corpo: (PROCESSOS[desenho] || PROCESSOS.cartoes)(m, m && m.reais ? { ...s, reais: true } : s) });

// ─── Equipe ───────────────────────────────────────────────────────────────────
/**
 * s: { cab, membros [{ nome, etq, cargo (html), desc, foto (retrato autorizado ou null), iniciais, acao (html) }], nota }.
 * Sem foto inventada: quem não tem retrato autorizado aparece só em tipografia.
 */
const corpoMembro = (x) => `<h3 class="c-membro-nome">${esc(x.nome)}${x.etq || ''}</h3><p class="c-membro-cargo">${x.cargo}</p>${x.desc ? `<p class="c-membro-desc">${esc(x.desc)}</p>` : ''}${x.acao}`;
const retrato = (x, sizes, reais = false) => (x.foto ? figura(x.foto, { cls: 'c-membro-foto', sizes }) : reais ? '' : `<div class="c-membro-foto c-membro-tipo" aria-hidden="true"><span>${esc(x.iniciais)}</span></div>`);
const EQUIPES = {
  placas: (s) => `<ul class="c-eq-placas n${Math.min(s.membros.length, 4)}">${s.membros.map((x, i) => `<li class="c-membro ${rvd(i)}">${x.foto ? retrato(x, '(min-width: 960px) 30vw, 100vw') : `<span class="c-membro-n" aria-hidden="true">${dois(i + 1)}</span>`}${corpoMembro(x)}</li>`).join('')}</ul>`,
  retratos: (s) => `<ul class="c-eq-retratos n${Math.min(s.membros.length, 4)}">${s.membros.map((x, i) => `<li class="c-membro${x.foto || !s.reais ? '' : ' sem-foto'} ${rvd(i)}">${retrato(x, '(min-width: 960px) 25vw, 50vw', s.reais)}<div class="c-membro-corpo">${corpoMembro(x)}</div></li>`).join('')}</ul>`,
  lista: (s) => `<ol class="c-eq-lista">${s.membros.map((x, i) => `<li class="c-membro ${rvd(i)}"><span class="c-membro-n" aria-hidden="true">${dois(i + 1)}</span><div class="c-membro-corpo">${corpoMembro(x)}</div>${x.foto ? retrato(x, '160px') : ''}</li>`).join('')}</ol>`,
  horizontais: (s) => `<ul class="c-eq-horiz">${s.membros.map((x, i) => `<li class="c-membro${x.foto || !s.reais ? '' : ' sem-foto'} ${rvd(i)}">${retrato(x, '(min-width: 960px) 240px, 40vw', s.reais)}<div class="c-membro-corpo">${corpoMembro(x)}</div></li>`).join('')}</ul>`
};
const equipe = (m, s, desenho) => secao({
  familia: 'equipe', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId,
  corpo: `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}
      ${(EQUIPES[desenho] || EQUIPES.placas)(m && m.reais ? { ...s, reais: true } : s)}
      ${s.nota || ''}`
});

// ─── Galeria (fotos reais do lugar, com a ampliação) ──────────────────────────
/** s: { cab, fotos [{ botao(sizes) → <button class="foto">... }], creditos (html), setas }. */
const GALERIAS = {
  mosaico: (s) => `<ul class="c-gal-mosaico n${s.fotos.length}">${s.fotos.map((f, i) => `<li class="c-gal-item c-gal-${(i % 6) + 1} ${rvd(i)}">${f.botao(i % 6 === 0 ? '(min-width: 960px) 50vw, 100vw' : '(min-width: 960px) 25vw, 50vw')}</li>`).join('')}</ul>`,
  carrossel: (s) => `<div class="c-car rv" data-car><ul class="c-car-lista c-gal-car od-car-lista" tabindex="0" aria-label="Fotos: role para o lado para ver todas">${s.fotos.map(f => `<li class="c-gal-item od-car-item">${f.botao('(min-width: 960px) 46vw, 86vw')}</li>`).join('')}</ul></div>`,
  // A tira rola de lado: aparece inteira (as fotos fora da tela não teriam como aparecer ao rolar a página)
  tira: (s) => `<div class="galeria-carrossel c-gal-tira-rolo rv"><ul class="c-gal-tira n${s.fotos.length}">${s.fotos.map(f => `<li class="c-gal-item">${f.botao('(min-width: 960px) 24vw, 70vw')}</li>`).join('')}</ul></div>`,
  grade: (s) => `<ul class="c-gal-grade n${s.fotos.length}">${s.fotos.map((f, i) => `<li class="c-gal-item ${rvd(i)}">${f.botao('(min-width: 960px) 33vw, 50vw')}</li>`).join('')}</ul>`
};
// s.acao (as peças 3): o convite logo embaixo das fotos, na linha dos créditos, do outro lado (a quinta rodada,
// comercial: "2,4 telas sem convite" depois da galeria)
const galeria = (m, s, desenho) => secao({
  familia: 'galeria', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, larga: desenho === 'tira' || desenho === 'mosaico',
  corpo: `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n, lado: desenho === 'carrossel' ? s.setas || '' : '' })}
      ${(GALERIAS[desenho] || GALERIAS.grade)(s)}
      ${s.acao ? `<div class="c-gal-pe">${s.creditos || ''}<div class="acoes c-gal-acao rv">${s.acao}</div></div>` : s.creditos || ''}`
});

// ─── Convite (agendar, pedir, reservar) ───────────────────────────────────────
/** s: { cab { rotulo, titulo, texto }, passos [[icone, titulo, texto]], horas (html), acoes (html) }. */
const passosConvite = (m, s) => (s.passos.length ? `<ol class="c-conv-passos">${s.passos.map(([ico, tit, txt], i) => `<li><span class="c-conv-ico${m.reais ? ' c-conv-num' : ''}" aria-hidden="true">${m.reais ? dois(i + 1) : m.ic(ico)}</span><span><strong>${esc(tit)}</strong><small>${esc(txt)}</small></span></li>`).join('')}</ol>` : '');
const textoConvite = (s, { enorme = false } = {}) => `${numeroSolto(s)}${s.cab.rotulo ? `<p class="c-rot">${esc(s.cab.rotulo)}</p>` : ''}
          <h2 id="${esc(s.titId)}" class="c-h2${enorme ? ' c-h2-enorme' : ''}">${comDestaque(s.cab.titulo)}</h2>
          ${s.cab.texto ? `<p class="c-conv-txt">${esc(s.cab.texto)}</p>` : ''}`;
const CONVITES = {
  destaque: (m, s) => `<div class="c-conv-grade${s.horas ? '' : ' so-texto'}">
        <div class="c-conv-corpo rv">${textoConvite(s)}${passosConvite(m, s)}<div class="acoes">${s.acoes}</div></div>
        ${s.horas ? `<div class="c-conv-horas rv rv-d2">${s.horas}</div>` : ''}
      </div>`,
  cartao: (m, s) => `<div class="c-conv-cartao rv">
        ${textoConvite(s)}${passosConvite(m, s)}
        ${s.horas ? `<div class="c-conv-horas">${s.horas}</div>` : ''}
        <div class="acoes">${s.acoes}</div>
      </div>`,
  dividido: (m, s) => `<div class="c-conv-div">
        <div class="c-conv-div-a rv">${textoConvite(s)}<div class="acoes">${s.acoes}</div></div>
        <div class="c-conv-div-b rv rv-d2">${passosConvite(m, s)}${s.horas || ''}</div>
      </div>`,
  tipografico: (m, s) => `<div class="c-conv-tipo rv">
        ${textoConvite(s, { enorme: true })}
        <div class="c-conv-tipo-linha">${passosConvite(m, s)}<div class="acoes">${s.acoes}</div></div>
        ${s.horas ? `<div class="c-conv-horas">${s.horas}</div>` : ''}
      </div>`
};
const convite = (m, s, desenho) => secao({ familia: 'convite', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, corpo: (CONVITES[desenho] || CONVITES.destaque)(m, s) });

/** A faixa estreita de convite entre as seções: { rotulo (html), titulo, horas (html), acao (html) }. */
const faixaConvite = (m, s) => secao({
  familia: 'faixa', desenho: 'convite', tom: s.tom || 'cor', id: s.id, arte: s.arte, titId: s.titId,
  corpo: `<div class="c-faixa-in rv">
        <div class="c-faixa-txt"><p class="c-faixa-rot">${s.rotulo}</p><h2 id="${esc(s.titId)}" class="c-faixa-tit">${esc(s.titulo)}</h2></div>
        ${s.horas || ''}
        <div class="c-faixa-acao">${s.acao}</div>
      </div>`
});

// ─── Dúvidas ──────────────────────────────────────────────────────────────────
/**
 * s: { cab, itens [{ pergunta, resposta }], mais (html: "Ficou com outra dúvida?"), maisDepois }. Sempre .faq com
 * <details>. maisDepois (as peças 3): o "Ficou com outra dúvida?" depois das perguntas, também no acordeão e no índice
 * (na coluna do título, ele vinha antes delas no celular; a quinta rodada: "'Ficou com outra dúvida?' vem antes das
 * perguntas"). No computador, ele fica embaixo das perguntas, na coluna delas (src/site/criativo-pecas3.css).
 */
const perguntas = (m, s, cls = '', { semAberta = false } = {}) => `<div class="faq c-faq${cls ? ` ${cls}` : ''}">${s.itens.map((q, i) => `<details class="rv" id="duvida-${i + 1}"${i === 0 && !semAberta ? ' open' : ''}><summary><span>${esc(q.pergunta)}</span>${m.ic('mais', 'ico faq-ico')}</summary><div class="faq-resp"><p>${esc(q.resposta)}</p></div></details>`).join('')}</div>`;
const DUVIDAS = {
  acordeao: (m, s) => `<div class="c-duv-grade">
        <div class="c-duv-lado">${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}${s.maisDepois ? '' : s.mais || ''}</div>
        ${perguntas(m, s)}${s.maisDepois ? s.mais || '' : ''}
      </div>`,
  // (as peças 3, marcadas pelo maisDepois: as perguntas duas a duas nas colunas, todas fechadas no começo; com a primeira
  // aberta, a coluna da esquerda ficava só com ela e a da direita com as outras três: a quinta rodada, fluidez)
  colunas: (m, s) => `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n, cls: 'c-cab-centro' })}
      ${perguntas(m, s, 'c-faq-colunas', { semAberta: Boolean(s.maisDepois) })}
      ${s.mais || ''}`,
  indice: (m, s) => `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}
      <div class="c-duv-indice">
        <nav class="c-duv-nav" aria-label="Perguntas"><ol>${s.itens.map((q, i) => `<li><a href="#duvida-${i + 1}">${esc(q.pergunta)}</a></li>`).join('')}</ol>${s.maisDepois ? '' : s.mais || ''}</nav>
        ${perguntas(m, s)}${s.maisDepois ? s.mais || '' : ''}
      </div>`,
  cartoes: (m, s) => `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}
      ${perguntas(m, s, 'c-faq-cartoes')}
      ${s.mais || ''}`
};
const duvidas = (m, s, desenho) => secao({ familia: 'duvidas', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, corpo: (DUVIDAS[desenho] || DUVIDAS.acordeao)(m, s) });

// ─── Localização ──────────────────────────────────────────────────────────────
/** s: { cab, linhas (html), horas (html), acoes (html), rotas (html), mapa (html: #mapa com o desenho e o "Ver mapa") }. */
const infoLocal = (s) => `<div class="c-local-info rv">${s.linhas}${s.horas}<div class="acoes">${s.acoes}</div>${s.rotas || ''}</div>`;
// Sites com as fotos reais sem a foto da fachada (src/site/criativo/comum.js mapaReal): o endereço num cartão próprio, ao
// lado das informações (src/site/criativo-fotos.css). Nos outros sites, a classe não aparece e nada muda
const semMapa = (s) => (/\bc-mapa-sem\b/.test(s.mapa || '') ? ' c-local-sem' : '');
const LOCAIS = {
  // Peças 3 sem a foto da fachada: como na dividida, os horários na coluna do cartão do endereço (o cartão do mapa,
  // esticado até a altura das informações, ocupava dois terços da largura só com o endereço e o botão)
  cartao: (s) => (s.horasAoLado && semMapa(s)
    ? `<div class="c-local-cartao c-local-sem c-local-lado-horas"><div class="c-local-info rv">${s.linhas}<div class="acoes">${s.acoes}</div>${s.rotas || ''}</div><div class="c-local-col">${s.mapa}${s.horas}</div></div>`
    : `<div class="c-local-cartao${semMapa(s)}">${s.mapa}${infoLocal(s)}</div>`),
  ponta: (s) => `<div class="c-local-ponta${semMapa(s)}">${s.mapa}${infoLocal(s)}</div>`,
  // Peças 3 (s.horasAoLado): sem a foto da fachada, os horários vão para a coluna do cartão do endereço, embaixo dele (no
  // computador, o cartão esticava até a altura das informações e virava um retângulo vazio)
  dividido: (s) => (s.horasAoLado && semMapa(s)
    ? `<div class="c-local-div c-local-sem c-local-lado-horas"><div class="c-local-info rv">${s.linhas}<div class="acoes">${s.acoes}</div>${s.rotas || ''}</div><div class="c-local-col">${s.mapa}${s.horas}</div></div>`
    : `<div class="c-local-div${semMapa(s)}">${infoLocal(s)}${s.mapa}</div>`),
  compacta: (s) => `<div class="c-local-comp${semMapa(s)}">${infoLocal(s)}${s.mapa}</div>`
};
const local = (m, s, desenho) => secao({
  familia: 'local', desenho, tom: s.tom, id: s.id, arte: s.arte, titId: s.titId, larga: desenho === 'ponta',
  corpo: `${cabeca({ id: s.titId, rotulo: s.cab.rotulo, titulo: s.cab.titulo, texto: s.cab.texto, n: s.n })}
      ${(LOCAIS[desenho] || LOCAIS.dividido)(s)}`
});

// ─── Final ────────────────────────────────────────────────────────────────────
/** s: { titulo, texto, acoes (html), foto, horas (html), veu }. id="final" (a barra do celular some perto dele). */
function final(m, s, desenho) {
  const tit = `<h2 id="final-tit" class="c-final-tit rv">${comDestaque(s.titulo)}</h2>${s.texto ? `<p class="c-final-txt rv">${esc(s.texto)}</p>` : ''}`;
  const acoes = `<div class="acoes rv">${s.acoes}</div>`;
  const fundo = s.foto ? `<div class="faixa-midia c-final-midia">${s.foto.img({ cls: s.foto.foco, sizes: '(min-aspect-ratio: 4/3) 100vw, 125vh', alt: '' })}</div>${s.foto.selo('c-selo-final')}` : '';
  const D = {
    foto: () => `<section class="c-sec c-final c-final--foto t-foto ${s.veu}" id="final" aria-labelledby="final-tit" data-arte="${esc(s.arte)}" data-c="final:foto">
    ${fundo}
    <div class="c-wrap c-final-in">${tit}${acoes}</div>
  </section>`,
    dividido: () => `<section class="c-sec c-final c-final--dividido t-${s.tom}" id="final" aria-labelledby="final-tit" data-arte="${esc(s.arte)}" data-c="final:dividido">
    <div class="c-wrap c-final-div">
      ${figura(s.foto, { cls: 'c-final-foto rv', sizes: '(min-width: 960px) 60vw, 100vw', max: 1200, alt: '' })}
      <div class="c-final-corpo">${tit}${s.horas || ''}${acoes}</div>
    </div>
  </section>`,
    cartao: () => `<section class="c-sec c-final c-final--cartao t-${s.tom}" id="final" aria-labelledby="final-tit" data-arte="${esc(s.arte)}" data-c="final:cartao">
    ${fundo}
    <div class="c-wrap c-final-in"><div class="c-final-cartao t-base rv">${tit.replace(/ class="([^"]*) rv"/g, ' class="$1"')}<div class="acoes">${s.acoes}</div></div></div>
  </section>`,
    tipografico: () => `<section class="c-sec c-final c-final--tipografico t-${s.tom}" id="final" aria-labelledby="final-tit" data-arte="${esc(s.arte)}" data-c="final:tipografico">
    ${deco('c-deco-final', 2)}
    <div class="c-wrap c-final-in">${tit.replace('c-final-tit', 'c-final-tit c-h2-enorme')}${acoes}</div>
  </section>`,
    faixa_cor: () => `<section class="c-sec c-final c-final--faixa_cor t-${s.tom}" id="final" aria-labelledby="final-tit" data-arte="${esc(s.arte)}" data-c="final:faixa_cor">
    <div class="c-wrap c-final-faixa"><div class="c-final-corpo">${tit}</div>${acoes}</div>
  </section>`
  };
  return (D[desenho] || D.faixa_cor)();
}

// ─── Rodapé e barra do celular ────────────────────────────────────────────────
/**
 * m.rodape: { marca, nome, descricao, contato [html], links [html], base [html: direitos, responsável técnico,
 * créditos das fotos] }. desenho: escuro, claro, gigante ou colunas.
 */
const TOM_RODAPE = { escuro: 'escuro', gigante: 'escuro', claro: 'base', colunas: 'alt' };
function rodape(m, desenho) {
  const r = m.rodape;
  return `<footer class="rodape c-rodape c-rodape--${desenho} t-${TOM_RODAPE[desenho] || 'escuro'}">
  <div class="c-wrap">
    ${desenho === 'gigante' ? `<p class="c-rodape-gigante${comprimento(r.nome)}" aria-hidden="true">${esc(r.nome)}</p>` : ''}
    <div class="c-rodape-in">
      <div class="c-rodape-marca"><a class="logo c-logo" href="#inicio">${r.marca}<span class="logo-nome">${esc(r.nome)}</span></a>${r.descricao ? `<p>${esc(r.descricao)}</p>` : ''}</div>
      <div class="c-rodape-col"><h2 class="c-rodape-tit">Contato</h2>${r.contato.join('')}</div>
      ${r.links.length ? `<div class="c-rodape-col"><h2 class="c-rodape-tit">Links</h2><p class="c-rodape-links">${r.links.join('')}</p></div>` : ''}
    </div>
    <div class="c-rodape-base">${r.base.join('\n      ')}</div>
  </div>
</footer>`;
}

/** A barra de ações do celular (o convite principal primeiro: a conferência procura o primeiro a.btn). */
function barra(m, desenho) {
  if (!m.barra) return '';
  const b = m.barra;
  const sec = desenho === 'dupla' || desenho === 'icones' ? b.secundario || '' : '';
  // b.texto: o rótulo curto da barra, quando o do convite quebraria em duas linhas (a pizzaria, peças 3)
  return `<div class="barra-agendar c-barra c-barra--${desenho} t-base" id="barra-agendar">${botao(m, { href: m.cta.href, texto: b.texto || m.cta.texto, ico: m.cta.ico || 'calendario', seta: false, cls: 'c-barra-btn', marca: m.cta.marca })}${sec}</div>`;
}

module.exports = {
  figura, botao, principal, cabeca, secao, topo, dobra, DOBRAS, TAM_DOBRA, tamanhoDaDobra, textoDaDobra, tamanhoDoTitulo,
  oferta, sobre, processo, equipe, galeria, convite, faixaConvite, duvidas, local, final, rodape, barra,
  OFERTAS, SOBRES, PROCESSOS, EQUIPES, GALERIAS, CONVITES, DUVIDAS, LOCAIS
};
