/**
 * Monta o HTML do site de cada empresa a partir do PROJETO (src/site/projeto.js), com os componentes
 * e variantes da biblioteca (CSS em src/site/estilo.css, script em src/site/site.js).
 *
 * Dois modos:
 * - demo (a prévia em /p/<código>): botões de WhatsApp, ligar e formulários abrem uma janela de
 *   demonstração ("assim o pedido chega no WhatsApp da empresa"). Nenhum dado sai do navegador e não
 *   há link de WhatsApp nem de telefone da empresa no HTML. Faixa discreta "demonstração não oficial GBL".
 * - oficial (exportação para o domínio definitivo): ações reais, sem a faixa da GBL, indexável.
 *
 * Sem estilo nem script em linha (a política de segurança das prévias não permite).
 */
const regras = require('../ia-regras');
const intel = require('../intel');
const temas = require('./temas');
const pj = require('./projeto');
const { icone } = require('./icones');
const M = require('../agenda/motor');
const exemplo = require('../agenda/exemplo');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LARGURAS = [480, 800, 1200];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const brt = (d) => new Date(d.getTime() - 3 * 3600000);
const dataCurta = (iso) => { const d = brt(new Date(iso)); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
const seguro = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
const maiuscula = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
/** Título com *destaque* (depois de escapar). */
const comDestaque = (s) => esc(s).replace(/\*([^*]{1,60})\*/, '<em>$1</em>').replace(/\*/g, '');
const ID_FORM = { pedido: 'pedido', agendamento: 'agendar', orcamento: 'orcamento', reserva: 'reserva', contato: 'mensagem' };

function linhasHorario(l) {
  return (l.hours || []).map(h => {
    const i = String(h).indexOf(':');
    return i > 0 ? { dia: h.slice(0, i).trim(), horas: h.slice(i + 1).trim() } : { dia: String(h), horas: '' };
  });
}

/** Rotas dos arquivos: na prévia (servidas pelo sistema) ou na exportação (arquivos relativos). */
function rotasPrevia(slug) {
  return {
    css: '/p/arquivos/v2/site.css', js: '/p/arquivos/v2/site.js', tema: `/p/${slug}/estilo.css`, icone: `/p/${slug}/icone.svg`,
    fonteHtml: (a) => `/p/arquivos/${a}`, fonteCss: (a) => `/p/arquivos/${a}`,
    foto: (k, w) => `/p/${slug}/foto/${k}/${w}`
  };
}
const ROTAS_EXPORTACAO = {
  css: 'assets/site.css', js: 'assets/site.js', tema: 'assets/tema.css', icone: 'assets/icone.svg',
  fonteHtml: (a) => `assets/${a}`, fonteCss: (a) => a,
  foto: (k, w) => `fotos/foto-${k + 1}-${w}.jpg`
};

/** Tudo o que as seções precisam, calculado uma vez. */
function contexto(lead, { base = '', agora = new Date(), modo = 'demo', rotas } = {}) {
  const l = lead;
  const pv = l.previa || {};
  const projeto = pv.projeto;
  const t = projeto.textos;
  const d = projeto.direcao;
  const acao = projeto.analise.acao;
  const seg = pj.segmentoDe(l);
  const n = regras.nomeCurto(l.name);
  const oficial = modo === 'oficial';
  const r = rotas || rotasPrevia(pv.slug);
  // Fotos: previa.fotos[k] ↔ número n = k + 1 no projeto
  const fotos = (pv.fotos || []).map((f, k) => {
    const g = (l.photos || [])[f.i] || {};
    const proj = d.fotos.find(x => x.n === k + 1) || { uso: 'galeria', alt: '' };
    const w = Number(f.w || g.width) || 1600;
    const h = Number(f.h || g.height) || 1200;
    return { k, n: k + 1, w, h, uso: proj.uso, alt: proj.alt || `Foto ${k + 1} de ${n}`, autor: f.autor || '' };
  });
  const usaveis = fotos.filter(f => f.uso !== 'nao_usar');
  const capa = d.capa ? fotos[d.capa - 1] || null : null;
  const fotoSobre = fotos.find(f => f.uso === 'sobre') || usaveis.find(f => f !== capa) || capa;
  const galeria = usaveis.filter(f => f.uso === 'galeria' || f.uso === 'sobre');
  const digitos = String(l.phone || '').replace(/\D/g, '');
  const wa = l.mobile && digitos ? `55${digitos}` : '';
  const horario = linhasHorario(l);
  const hoje = DIAS[brt(agora).getUTCDay()];
  const contato = pv.contato || {};
  // Agendamento online (barbearia, só na demonstração por enquanto): os botões de agendar vão para a página de agendamento
  const agenda = !oficial && Boolean(seg.agenda) && Boolean(pv.slug);
  let banco = null;
  return {
    l, pv, projeto, t, d, acao, at: pj.ACAO_TXT[acao], seg, n, oficial, r, base, agora,
    fotos, usaveis, capa, fotoSobre, galeria, wa, telefone: l.phone || '', tel: digitos ? `tel:+55${digitos}` : '',
    mapa: seguro(l.mapsUrl), endereco: l.address || [l.bairro, l.city, l.uf].filter(Boolean).join(', '),
    insta: seguro(intel.instagramOf(l)), horario, hoje, hojeLinha: horario.find(h => h.dia.toLowerCase().startsWith(hoje)),
    notaOk: pj.notaBoa(l), nota: pj.notaTxt(l), avaliacoes: Number(l.ratingCount || 0).toLocaleString('pt-BR'),
    idForm: ID_FORM[acao] || 'mensagem', msgPadrao: `Olá! Vim pelo site da ${n}.`, publico: pj.publicoDe(l),
    primeiroNome: String(contato.nome || '').trim().split(/\s+/)[0], contatoGbl: contato.wa || '',
    creditos: [...new Set(usaveis.map(f => f.autor).filter(Boolean))],
    secoes: projeto.secoes, tem: (tipo) => projeto.secoes.some(s => s.tipo === tipo),
    agenda, urlAgendar: agenda ? `/p/${pv.slug}/agendar` : '', urlPainel: agenda ? `/p/${pv.slug}/painel` : '',
    // Dados da demonstração (os mesmos que a página de agendamento e o painel carregam), montados só se precisar
    demo: () => banco || (banco = exemplo.demonstracao(l, { agora }))
  };
}

// ─── Peças ────────────────────────────────────────────────────────────────────
/** <img> responsiva de uma foto (srcset com 480/800/1200, largura e altura para não pular). */
function img(c, f, { sizes = '100vw', cls = '', eager = false, alt } = {}) {
  if (!f) return '';
  const altura = Math.round(800 * f.h / f.w);
  return `<img${cls ? ` class="${cls}"` : ''} src="${esc(c.r.foto(f.k, 800))}" srcset="${LARGURAS.map(w => `${esc(c.r.foto(f.k, w))} ${w}w`).join(', ')}" sizes="${esc(sizes)}" width="800" height="${altura}" alt="${esc(alt == null ? f.alt : alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="${eager ? 'sync' : 'async'}">`;
}

/** Botão de WhatsApp: na demonstração abre a janela; no oficial, o WhatsApp de verdade. */
function botaoWhats(c, { cls = 'btn btn-wa', texto = 'WhatsApp', msg, ico = true, oculto = false } = {}) {
  const corpo = `${ico ? icone('whatsapp') : ''}<span${oculto ? ' class="sr"' : ''}>${esc(texto)}</span>`;
  if (c.oficial) {
    if (c.wa) return `<a class="${cls}" href="https://wa.me/${esc(c.wa)}?text=${esc(encodeURIComponent(msg || c.msgPadrao))}" target="_blank" rel="noopener">${corpo}</a>`;
    if (c.tel) return `<a class="${cls}" href="${esc(c.tel)}">${ico ? icone('telefone') : ''}<span>Ligar</span></a>`;
    return '';
  }
  return `<button class="${cls}" type="button" data-demo="whatsapp" data-msg="${esc(msg || c.msgPadrao)}">${corpo}</button>`;
}
function botaoLigar(c, { cls = 'btn btn-linha' } = {}) {
  if (!c.telefone) return '';
  const corpo = `${icone('telefone')}<span>Ligar</span>`;
  if (c.oficial) return c.tel ? `<a class="${cls}" href="${esc(c.tel)}">${corpo}</a>` : '';
  return `<button class="${cls}" type="button" data-demo="ligar" data-tel="${esc(c.telefone)}">${corpo}</button>`;
}
const botaoMapa = (c, cls = 'btn btn-linha') => (c.mapa ? `<a class="${cls}" href="${esc(c.mapa)}" target="_blank" rel="noopener">${icone('navegar')}<span>Como chegar</span></a>` : '');
const botaoInsta = (c, cls = 'btn btn-linha') => (c.insta ? `<a class="${cls}" href="${esc(c.insta)}" target="_blank" rel="noopener">${icone('instagram')}<span>Instagram</span></a>` : '');
const ctaForm = (c, texto, cls = 'btn btn-cor') => `<a class="${cls}" href="${c.agenda ? esc(c.urlAgendar) : `#${c.idForm}`}"><span>${esc(texto || c.t.abertura.cta)}</span>${icone('seta')}</a>`;
/** "Agendar" de cada serviço do catálogo (já abre o agendamento com o serviço escolhido: s1, s2... na ordem do catálogo). */
function agendarItem(c, i) {
  if (!c.agenda) return '';
  const k = c.t.catalogo.itens.indexOf(i);
  if (k < 0) return '';
  return `<a class="item-agendar" href="${esc(`${c.urlAgendar}?servico=s${k + 1}`)}" aria-label="${esc(`Agendar: ${i.nome}`)}"><span>Agendar</span>${icone('seta')}</a>`;
}
const cabeca = (c, cab, { id, centro = false, texto = '', claro = false } = {}) => `<div class="cab${centro ? ' cab-centro' : ''} rv">
      ${cab.rotulo ? `<p class="rotulo${claro ? ' rotulo-claro' : ''}">${esc(cab.rotulo)}</p>` : ''}
      <h2 id="${id}">${esc(cab.titulo)}</h2>
      ${texto ? `<p class="cab-texto">${esc(texto)}</p>` : ''}
    </div>`;

function selo(c, cls = 'selo') {
  if (!c.notaOk) return '';
  return `<p class="${cls}">${estrelas(Number(c.l.rating))}<span><strong>${esc(c.nota)}</strong> no Google · ${esc(c.avaliacoes)} avaliações</span></p>`;
}
function estrelas(nota) {
  const cheias = Math.round(Number(nota) || 0);
  return `<span class="estrelas" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= cheias ? 'cheia' : 'vazia'}">${icone('estrela')}</span>`).join('')}</span>`;
}

// ─── Topo e abertura ──────────────────────────────────────────────────────────
function navLinks(c) {
  const t = c.t;
  const links = [];
  for (const s of c.secoes) {
    if (s.tipo === 'catalogo') links.push(['#catalogo', t.catalogo.rotulo || c.seg.catalogo]);
    if (s.tipo === 'sobre') links.push(['#sobre', 'Sobre']);
    if (s.tipo === 'galeria') links.push(['#fotos', 'Fotos']);
    if (s.tipo === 'avaliacoes') links.push(['#avaliacoes', 'Avaliações']);
    if (s.tipo === 'perguntas') links.push(['#duvidas', 'Dúvidas']);
    if (s.tipo === 'localizacao') links.push(['#contato', 'Contato']);
  }
  return links;
}

function topo(c) {
  const transparente = c.d.topo === 'transparente' && c.d.abertura === 'imersiva' && c.capa;
  const nome = c.n.length > 26 ? ' logo-longo' : '';
  return `<header class="topo ${transparente ? 'topo-transparente' : 'topo-solido'}" id="topo">
  <div class="wrap topo-in">
    <a class="logo${nome}" href="#inicio" aria-label="${esc(c.n)}, início"><span class="logo-marca">${icone(c.seg.icone)}</span><span class="logo-nome">${esc(c.n)}</span></a>
    <nav class="nav" id="nav" aria-label="Menu principal">
      <ul>${navLinks(c).map(([href, txt]) => `<li><a href="${esc(href)}">${esc(txt)}</a></li>`).join('')}</ul>
      ${ctaForm(c, c.t.abertura.cta, 'btn btn-cor btn-sm nav-cta')}
    </nav>
    <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="nav" aria-label="Abrir menu">${icone('menu', 'ico i-abrir')}${icone('fechar', 'ico i-fechar')}</button>
  </div>
</header>`;
}

function acoesAbertura(c, claro = false) {
  const t = c.t;
  const segundo = c.tem('catalogo')
    ? `<a class="btn ${claro ? 'btn-vidro' : 'btn-linha'}" href="#catalogo"><span>Ver ${esc(String(t.catalogo.rotulo || c.seg.catalogo).toLowerCase())}</span></a>`
    : botaoMapa(c, `btn ${claro ? 'btn-vidro' : 'btn-linha'}`);
  return `<div class="acoes">${ctaForm(c, t.abertura.cta, `btn ${claro ? 'btn-claro' : 'btn-cor'} btn-lg`)}${segundo}</div>`;
}
function metaAbertura(c) {
  const itens = [];
  if (c.hojeLinha && c.hojeLinha.horas) itens.push(`${icone('relogio')}<span>Hoje: ${esc(c.hojeLinha.horas)}</span>`);
  if (c.l.bairro || c.l.city) itens.push(`${icone('local')}<span>${esc([c.l.bairro, c.l.city].filter(Boolean).join(', '))}</span>`);
  return itens.length ? `<ul class="meta">${itens.map(i => `<li>${i}</li>`).join('')}</ul>` : '';
}
const FOCO = { centro: 'foco-centro', topo: 'foco-topo', baixo: 'foco-baixo', esquerda: 'foco-esquerda', direita: 'foco-direita' };

function abertura(c) {
  const t = c.t.abertura;
  const v = c.d.abertura;
  const foco = FOCO[c.d.foco] || 'foco-centro';
  const titulo = `<h1 id="hero-tit" class="hero-tit">${comDestaque(t.titulo)}</h1>`;
  const rotulo = t.rotulo ? `<p class="rotulo hero-rotulo">${esc(t.rotulo)}</p>` : '';
  const sub = `<p class="hero-sub">${esc(t.subtitulo)}</p>`;
  if (v === 'imersiva' && c.capa) {
    return `<section class="hero hero-imersiva" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia">${img(c, c.capa, { cls: `hero-img ${foco}`, eager: true, sizes: '100vw' })}</div>
    <div class="wrap hero-in">
      <div class="hero-txt">${rotulo}${titulo}${sub}${acoesAbertura(c, true)}${selo(c, 'selo selo-claro')}</div>
    </div>
  </section>`;
  }
  if (v === 'dividida' && c.capa) {
    return `<section class="hero hero-dividida" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap hero-in">
      <div class="hero-txt">${rotulo}${titulo}${sub}${acoesAbertura(c)}${selo(c)}</div>
      <figure class="hero-foto">${img(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 960px) 50vw, 100vw' })}</figure>
    </div>
  </section>`;
  }
  if (v === 'editorial' && c.capa) {
    return `<section class="hero hero-editorial" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap">
      <div class="hero-txt">${rotulo}${titulo}
        <div class="hero-linha">${sub}${acoesAbertura(c)}</div>
      </div>
      <figure class="hero-foto">${img(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 1240px) 1200px, 100vw' })}</figure>
      <div class="hero-rodape">${selo(c)}${metaAbertura(c)}</div>
    </div>
  </section>`;
  }
  if (v === 'mosaico' && c.capa) {
    const outras = c.usaveis.filter(f => f !== c.capa).slice(0, 2);
    return `<section class="hero hero-mosaico" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap hero-in">
      <div class="hero-txt">${rotulo}${titulo}${sub}${acoesAbertura(c)}${selo(c)}</div>
      <div class="hero-grade">
        <figure class="m1">${img(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 960px) 30vw, 60vw' })}</figure>
        ${outras.map((f, i) => `<figure class="m${i + 2}">${img(c, f, { sizes: '(min-width: 960px) 20vw, 40vw' })}</figure>`).join('')}
      </div>
    </div>
  </section>`;
  }
  // Tipográfica: sem foto, com composição gráfica (ilustrativa) nas cores da marca
  return `<section class="hero hero-tipografica" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-deco" aria-hidden="true">
      <svg viewBox="0 0 600 600" class="deco">
        <circle class="d1" cx="420" cy="230" r="190"/>
        <circle class="d2" cx="170" cy="470" r="90"/>
        <circle class="d3" cx="420" cy="230" r="250" fill="none"/>
        <g class="d4" transform="translate(250 60) scale(14)" fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round">${icone(c.seg.icone).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>
      </svg>
    </div>
    <div class="wrap hero-in">
      <div class="hero-txt">${rotulo}${titulo}${sub}${acoesAbertura(c)}${selo(c)}${metaAbertura(c)}</div>
    </div>
  </section>`;
}

// ─── Seções ───────────────────────────────────────────────────────────────────
function provas(c, v) {
  const fatos = pj.provasDe(c.l);
  if (v === 'numeros' && c.notaOk) {
    const abertos = c.horario.filter(h => h.horas && !/fechad/i.test(h.horas)).length;
    const nums = [
      [c.nota, 'nota no Google', 'de 5 estrelas'],
      [c.avaliacoes, 'avaliações', 'de clientes no Google'],
      abertos ? [String(abertos), abertos === 1 ? 'dia por semana' : 'dias por semana', 'de atendimento'] : null
    ].filter(Boolean);
    const extra = fatos.filter(f => f.icone !== 'estrela' && f.icone !== 'local').slice(0, 2);
    return `<section class="provas provas-numeros" aria-label="Destaques">
    <div class="wrap">
      <ul class="numeros">${nums.map(([num, rot, det], i) => `<li class="rv rv-d${i + 1}"><strong>${esc(num)}</strong><span>${esc(rot)}</span><small>${esc(det)}</small></li>`).join('')}
      ${extra.map((f, i) => `<li class="rv rv-d${nums.length + i + 1} numero-fato">${icone(f.icone)}<span>${esc(f.texto)}</span><small>${esc(f.detalhe)}</small></li>`).join('')}</ul>
    </div>
  </section>`;
  }
  return `<section class="provas provas-faixa" aria-label="Destaques">
    <div class="wrap">
      <ul class="fatos">${fatos.map((f, i) => `<li class="rv rv-d${(i % 4) + 1}">${icone(f.icone)}<span><strong>${esc(f.texto)}</strong>${f.detalhe ? `<small>${esc(f.detalhe)}</small>` : ''}</span></li>`).join('')}</ul>
    </div>
  </section>`;
}

function catalogo(c, v) {
  const t = c.t.catalogo;
  const cats = t.categorias.length ? t.categorias : [c.seg.categorias[0]];
  const comida = c.acao === 'pedido' || c.acao === 'reserva';
  const temExemplo = t.itens.some(i => i.origem === 'exemplo');
  // "citado" (item real, sem elogio claro) não leva etiqueta
  const etiqueta = (i) => (i.origem === 'elogiado' ? `<span class="etq etq-fav">Elogiado pelos ${c.publico}</span>`
    : i.origem === 'exemplo' ? '<span class="etq etq-ex">exemplo</span>' : '');
  // Com o agendamento online: a etiqueta e o "Agendar" lado a lado, num rodapé do item (sem ele, só a etiqueta, como antes)
  const pe = (i) => (c.agenda ? `<div class="item-pe">${etiqueta(i)}${agendarItem(c, i)}</div>` : etiqueta(i));
  const filtro = cats.length > 1 && (v === 'cardapio' || v === 'cartoes')
    ? `<div class="filtro rv" role="group" aria-label="Filtrar por categoria"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Tudo</button>${cats.map(cat => `<button type="button" class="filtro-btn" aria-pressed="false" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>`
    : '';
  let corpo;
  if (v === 'cardapio') {
    corpo = `<div class="cardapio">${cats.map(cat => {
      const itens = t.itens.filter(i => i.categoria === cat);
      if (!itens.length) return '';
      return `<div class="grupo" data-cat="${esc(cat)}">${cats.length > 1 ? `<h3 class="grupo-tit rv">${esc(cat)}</h3>` : ''}
        <ul class="pratos">${itens.map((i, k) => `<li class="prato rv rv-d${(k % 3) + 1}"><div class="prato-topo"><h4>${esc(i.nome)}</h4><span class="prato-linha" aria-hidden="true"></span>${etiqueta(i)}</div><p>${esc(i.descricao)}</p>${agendarItem(c, i)}</li>`).join('')}</ul></div>`;
    }).join('')}</div>`;
  } else if (v === 'cartoes') {
    corpo = `<ul class="cartoes">${t.itens.map((i, k) => `<li class="cartao rv rv-d${(k % 3) + 1}" data-cat="${esc(i.categoria)}"><span class="cartao-ico">${icone(i.icone)}</span>${cats.length > 1 ? `<span class="cartao-cat">${esc(i.categoria)}</span>` : ''}<h3>${esc(i.nome)}</h3><p>${esc(i.descricao)}</p>${pe(i)}</li>`).join('')}</ul>`;
  } else if (v === 'editorial') {
    corpo = `<ol class="lista-num">${t.itens.map((i, k) => `<li class="rv rv-d${(k % 2) + 1}"><span class="lista-n" aria-hidden="true">${String(k + 1).padStart(2, '0')}</span><div><h3>${esc(i.nome)} ${etiqueta(i)}</h3><p>${esc(i.descricao)}</p>${agendarItem(c, i)}</div></li>`).join('')}</ol>`;
  } else {
    corpo = `<ul class="servicos">${t.itens.map((i, k) => `<li class="servico rv rv-d${(k % 3) + 1}"><span class="servico-ico">${icone(i.icone)}</span><div><h3>${esc(i.nome)}</h3><p>${esc(i.descricao)}</p>${pe(i)}</div></li>`).join('')}</ul>`;
  }
  const nomeLista = comida ? 'o cardápio' : `a lista de ${String(t.rotulo || c.seg.catalogo).toLowerCase()}`;
  const aviso = temExemplo
    ? `<p class="aviso-ex rv">${icone('info')}<span>Os itens marcados como <strong>exemplo</strong> mostram como ${esc(nomeLista)} vai ficar. No site oficial entram ${comida ? 'os pratos, as fotos e os preços reais' : 'os serviços reais, com as informações da empresa'}.</span></p>`
    : '';
  return `<section class="secao secao-catalogo cat-${v}" id="catalogo" aria-labelledby="cat-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'cat-tit', texto: t.texto })}
      ${filtro}
      ${corpo}
      ${aviso}
      <div class="acoes rv">${ctaForm(c, c.t.abertura.cta)}</div>
    </div>
  </section>`;
}

function beneficios(c, v) {
  const t = c.t.beneficios;
  if (v === 'numerada') {
    return `<section class="secao secao-alt ben-numerada" id="diferenciais" aria-labelledby="ben-tit">
    <div class="wrap duas">
      <div class="fixa">${cabeca(c, t, { id: 'ben-tit' })}</div>
      <ol class="ben-lista">${t.itens.map((b, i) => `<li class="rv"><span class="ben-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(b.titulo)}</h3><p>${esc(b.texto)}</p></div></li>`).join('')}</ol>
    </div>
  </section>`;
  }
  if (v === 'faixa') {
    return `<section class="secao secao-escura ben-faixa" id="diferenciais" aria-labelledby="ben-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'ben-tit', claro: true })}
      <ul class="ben-faixa-lista">${t.itens.map((b, i) => `<li class="rv rv-d${i + 1}"><span class="ben-ico">${icone(b.icone)}</span><h3>${esc(b.titulo)}</h3><p>${esc(b.texto)}</p></li>`).join('')}</ul>
    </div>
  </section>`;
  }
  return `<section class="secao secao-alt ben-icones" id="diferenciais" aria-labelledby="ben-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'ben-tit', centro: true })}
      <ul class="ben-grade n${t.itens.length}">${t.itens.map((b, i) => `<li class="rv rv-d${i + 1}"><span class="ben-ico">${icone(b.icone)}</span><h3>${esc(b.titulo)}</h3><p>${esc(b.texto)}</p></li>`).join('')}</ul>
    </div>
  </section>`;
}

function passos(c, v) {
  const t = c.t.passos;
  return `<section class="secao passos-${v}" id="como-funciona" aria-labelledby="passos-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'passos-tit', centro: true })}
      <ol class="passos">${t.itens.map((s, i) => `<li class="passo rv rv-d${i + 1}"><span class="passo-n" aria-hidden="true">${i + 1}</span><h3>${esc(s.titulo)}</h3><p>${esc(s.texto)}</p></li>`).join('')}</ol>
      <div class="acoes centro rv">${ctaForm(c, c.t.abertura.cta)}</div>
    </div>
  </section>`;
}

function sobre(c, v) {
  const t = c.t.sobre;
  const foto = c.fotoSobre;
  if (v === 'faixa' && foto) {
    return `<section class="secao sobre-faixa" id="sobre" aria-labelledby="sobre-tit">
    <div class="faixa-midia">${img(c, foto, { sizes: '100vw', alt: '' })}</div>
    <div class="wrap">
      <div class="faixa-caixa rv">
        ${t.rotulo ? `<p class="rotulo rotulo-claro">${esc(t.rotulo)}</p>` : ''}
        <h2 id="sobre-tit">${esc(t.titulo)}</h2>
        <p>${esc(t.texto)}</p>
        ${t.destaque ? `<p class="faixa-destaque">${esc(t.destaque)}</p>` : ''}
      </div>
    </div>
  </section>`;
  }
  if (v === 'citacao' || !foto) {
    return `<section class="secao sobre-citacao" id="sobre" aria-labelledby="sobre-tit">
    <div class="wrap estreito">
      ${t.rotulo ? `<p class="rotulo rv">${esc(t.rotulo)}</p>` : ''}
      <h2 id="sobre-tit" class="rv">${esc(t.titulo)}</h2>
      ${t.destaque ? `<blockquote class="citacao rv">${icone('aspas', 'ico aspas')}<p>${esc(t.destaque)}</p><footer>${esc(c.n)}</footer></blockquote>` : ''}
      <p class="sobre-texto rv">${esc(t.texto)}</p>
    </div>
  </section>`;
  }
  return `<section class="secao sobre-lado" id="sobre" aria-labelledby="sobre-tit">
    <div class="wrap duas">
      <div class="sobre-txt">
        ${t.rotulo ? `<p class="rotulo rv">${esc(t.rotulo)}</p>` : ''}
        <h2 id="sobre-tit" class="rv">${esc(t.titulo)}</h2>
        <p class="rv">${esc(t.texto)}</p>
        ${t.destaque ? `<p class="sobre-destaque rv">${esc(t.destaque)}</p>` : ''}
        <div class="acoes rv">${ctaForm(c, c.t.abertura.cta)}</div>
      </div>
      <figure class="sobre-foto rv">${img(c, foto, { sizes: '(min-width: 960px) 45vw, 100vw' })}${foto.autor ? `<figcaption>Foto: ${esc(foto.autor)} · Google Maps</figcaption>` : ''}</figure>
    </div>
  </section>`;
}

function galeria(c, v) {
  const t = c.t.galeria;
  const fotos = c.galeria.slice(0, 9);
  if (fotos.length < 3) return '';
  const item = (f, i, sizes) => `<li class="g-item${v === 'carrossel' ? '' : ` rv rv-d${(i % 3) + 1}`}"><button class="foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${img(c, f, { sizes })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button></li>`;
  const sizes = v === 'carrossel' ? '(min-width: 960px) 40vw, 82vw' : v === 'mosaico' ? '(min-width: 960px) 33vw, 50vw' : '(min-width: 960px) 33vw, 50vw';
  const lista = `<ul class="galeria galeria-${v}" ${v === 'carrossel' ? 'id="carrossel" tabindex="0" aria-label="Fotos (deslize para o lado)"' : ''}>${fotos.map((f, i) => item(f, i, sizes)).join('')}</ul>`;
  return `<section class="secao secao-galeria" id="fotos" aria-labelledby="fotos-tit">
    <div class="wrap">
      <div class="cab-linha">${cabeca(c, t, { id: 'fotos-tit' })}${v === 'carrossel' ? `<div class="carrossel-nav"><button type="button" class="nav-btn" data-carrossel="-1" aria-label="Fotos anteriores">${icone('anterior')}</button><button type="button" class="nav-btn" data-carrossel="1" aria-label="Próximas fotos">${icone('proxima')}</button></div>` : ''}</div>
      ${lista}
      ${c.creditos.length ? `<p class="creditos">Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
    </div>
  </section>`;
}

function avaliacoes(c, v) {
  const t = c.t.avaliacoes;
  if (!t.elogios.length) return '';
  const nota = `<p class="av-fonte">${c.notaOk ? `Nota ${esc(c.nota)} com ${esc(c.avaliacoes)} avaliações no Google. ` : ''}Resumo do que os ${esc(c.publico)} mais elogiam nas avaliações.</p>`;
  if (v === 'destaque' && c.notaOk) {
    return `<section class="secao secao-alt av-destaque" id="avaliacoes" aria-labelledby="av-tit">
    <div class="wrap duas">
      <div class="av-nota rv">
        ${t.rotulo ? `<p class="rotulo">${esc(t.rotulo)}</p>` : ''}
        <h2 id="av-tit">${esc(t.titulo)}</h2>
        <p class="av-num"><strong>${esc(c.nota)}</strong><span>de 5</span></p>
        ${estrelas(Number(c.l.rating))}
        <p class="av-qtd">${esc(c.avaliacoes)} avaliações no Google</p>
      </div>
      <ul class="av-lista">${t.elogios.map((e, i) => `<li class="rv rv-d${i + 1}">${icone('aspas', 'ico aspas')}<p>${esc(e)}</p></li>`).join('')}</ul>
    </div>
    <div class="wrap">${nota}</div>
  </section>`;
  }
  return `<section class="secao secao-alt av-cartoes" id="avaliacoes" aria-labelledby="av-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'av-tit', centro: true })}
      ${selo(c, 'selo selo-centro rv')}
      <ul class="av-grade">${t.elogios.map((e, i) => `<li class="rv rv-d${i + 1}">${icone('aspas', 'ico aspas')}<p>${esc(e)}</p></li>`).join('')}</ul>
      ${nota}
    </div>
  </section>`;
}

function perguntas(c) {
  const t = c.t.perguntas;
  return `<section class="secao secao-perguntas" id="duvidas" aria-labelledby="faq-tit">
    <div class="wrap estreito">
      ${cabeca(c, t, { id: 'faq-tit', centro: true })}
      <div class="faq">${t.itens.map((q, i) => `<details class="rv"${i === 0 ? ' open' : ''}><summary><span>${esc(q.pergunta)}</span>${icone('mais', 'ico faq-ico')}</summary><div class="faq-resp"><p>${esc(q.resposta)}</p></div></details>`).join('')}</div>
      <div class="faq-mais rv"><p>Ficou com outra dúvida?</p>${botaoWhats(c, { cls: 'btn btn-linha', texto: 'Chamar no WhatsApp' })}</div>
    </div>
  </section>`;
}

// ─── Formulário (pedido, agendamento, orçamento, reserva ou contato) ────────
function campo(id, rotulo, controle, { opcional = false, erro = '' } = {}) {
  return `<div class="campo" id="campo-${id}"><label for="f-${id}">${esc(rotulo)}${opcional ? ' <span class="opcional">(opcional)</span>' : ''}</label>${controle}${erro ? `<p class="erro" id="e-${id}" hidden>${esc(erro)}</p>` : ''}</div>`;
}
const opcoes = (lista, vazia) => `${vazia ? `<option value="">${esc(vazia)}</option>` : ''}${lista.map(o => `<option>${esc(o)}</option>`).join('')}`;

function camposDoFormulario(c) {
  const itens = c.t.catalogo.itens.map(i => i.nome);
  const obrig = (id) => `data-obrigatorio aria-describedby="e-${id}"`;
  const nome = campo('nome', 'Seu nome', `<input id="f-nome" name="nome" autocomplete="name" maxlength="80" ${obrig('nome')}>`, { erro: 'Informe o seu nome.' });
  if (c.acao === 'pedido') {
    const delivery = pj.servico(c.l, 'Delivery');
    const entrega = !delivery || delivery.value;
    const ex = itens.slice(0, 2);
    return [nome,
      campo('pedido', 'O que você quer pedir?', `<textarea id="f-pedido" name="pedido" maxlength="400" rows="3" placeholder="${esc(ex.length === 2 ? `Ex.: 1 ${ex[0]} e 1 ${ex[1]}` : 'Conte o seu pedido')}" ${obrig('pedido')}></textarea>`, { erro: 'Conte o que você quer pedir.' }),
      entrega ? `<div class="campo-duplo">${campo('entrega', 'Entrega ou retirada?', `<select id="f-entrega" name="entrega">${opcoes(['Entrega', 'Retirada'])}</select>`)}${campo('endereco', 'Endereço de entrega', `<input id="f-endereco" name="endereco" maxlength="160" autocomplete="street-address" ${obrig('endereco')}>`, { erro: 'Informe o endereço.' })}</div>`
        : '<input type="hidden" name="entrega" value="Retirada">',
      campo('obs', 'Observação', '<input id="f-obs" name="obs" maxlength="200">', { opcional: true })].join('');
  }
  if (c.acao === 'agendamento') {
    const dias = c.horario.length ? c.horario.filter(h => h.horas && !/fechad/i.test(h.horas)).map(h => maiuscula(h.dia)) : DIAS.slice(1).map(maiuscula);
    const rotulo = c.seg.motivo || 'Motivo'; // "Serviço" na barbearia; a mensagem do WhatsApp usa o mesmo nome (data-rotulo)
    return [nome,
      campo('motivo', rotulo, `<select id="f-motivo" name="motivo" data-rotulo="${esc(rotulo)}" ${obrig('motivo')}>${opcoes([...itens.slice(0, 8), 'Outro'], 'Selecione')}</select>`, { erro: `Escolha o ${rotulo.toLowerCase()}.` }),
      `<div class="campo-duplo">${campo('dia', 'Melhor dia', `<select id="f-dia" name="dia">${opcoes(dias, 'Qualquer dia')}</select>`, { opcional: true })}${campo('periodo', 'Período', `<select id="f-periodo" name="periodo">${opcoes(['Manhã', 'Tarde', 'Noite'], 'Qualquer período')}</select>`, { opcional: true })}</div>`,
      campo('obs', 'Observação', '<input id="f-obs" name="obs" maxlength="200">', { opcional: true })].join('');
  }
  if (c.acao === 'orcamento') {
    return [nome,
      campo('servico', 'Serviço', `<select id="f-servico" name="servico" ${obrig('servico')}>${opcoes([...itens.slice(0, 8), 'Outro'], 'Selecione')}</select>`, { erro: 'Escolha o serviço.' }),
      campo('detalhes', 'Conte o que você precisa', `<textarea id="f-detalhes" name="detalhes" maxlength="500" rows="3" ${obrig('detalhes')}></textarea>`, { erro: 'Conte o que você precisa.' })].join('');
  }
  if (c.acao === 'reserva') {
    return [nome,
      `<div class="campo-duplo">${campo('data', 'Data', `<input id="f-data" name="data" type="date" ${obrig('data')}>`, { erro: 'Escolha a data.' })}${campo('horario', 'Horário', '<input id="f-horario" name="horario" type="time">', { opcional: true })}</div>`,
      campo('pessoas', 'Quantas pessoas?', `<select id="f-pessoas" name="pessoas" ${obrig('pessoas')}>${opcoes(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Mais de 10'], 'Selecione')}</select>`, { erro: 'Informe quantas pessoas.' }),
      campo('obs', 'Observação', '<input id="f-obs" name="obs" maxlength="200">', { opcional: true })].join('');
  }
  return [nome,
    campo('assunto', 'Assunto', `<select id="f-assunto" name="assunto">${opcoes([...itens.slice(0, 8), 'Outro'], 'Selecione')}</select>`, { opcional: true }),
    campo('mensagem', 'Mensagem', `<textarea id="f-mensagem" name="mensagem" maxlength="500" rows="3" ${obrig('mensagem')}></textarea>`, { erro: 'Escreva a sua mensagem.' })].join('');
}

function formulario(c, v) {
  const t = c.t.formulario;
  const nota = c.oficial
    ? 'Ao enviar, o WhatsApp abre com a mensagem pronta.'
    : 'Demonstração: ao enviar, você vê como a mensagem chega. Nada é enviado.';
  const form = `<form class="form rv" id="form-acao" novalidate aria-labelledby="form-tit" data-acao="${esc(c.acao)}">
        ${camposDoFormulario(c)}
        <button class="btn btn-wa btn-lg btn-bloco" type="submit">${icone('whatsapp')}<span>${esc(t.botao)}</span></button>
        <p class="form-nota">${icone(c.oficial ? 'cadeado' : 'info')}<span>${esc(nota)}</span></p>
        <p class="form-ok" id="form-ok" role="status" hidden>Abrimos o WhatsApp com a sua mensagem: é só tocar em enviar. Se não abriu, <a id="form-link" href="#" target="_blank" rel="noopener">toque aqui</a>.</p>
      </form>`;
  const lista = `<ul class="lista-check">
          <li>${icone('check')}<span>${c.acao === 'pedido' ? 'Pedido direto com a casa, sem taxa de aplicativo' : 'Resposta direta da equipe'}</span></li>
          <li>${icone('check')}<span>Mensagem pronta: é só tocar em enviar</span></li>
          <li>${icone('check')}<span>Tire qualquer dúvida na mesma conversa</span></li>
        </ul>`;
  if (v === 'lado') {
    return `<section class="secao secao-alt form-lado" id="${c.idForm}" aria-labelledby="form-tit">
    <div class="wrap duas">
      <div class="rv">
        ${t.rotulo ? `<p class="rotulo">${esc(t.rotulo)}</p>` : ''}
        <h2 id="form-tit">${esc(t.titulo)}</h2>
        ${t.texto ? `<p class="cab-texto">${esc(t.texto)}</p>` : ''}
        ${lista}
      </div>
      ${form}
    </div>
  </section>`;
  }
  return `<section class="secao secao-alt form-cartao" id="${c.idForm}" aria-labelledby="form-tit">
    <div class="wrap estreito">
      ${cabeca(c, t, { id: 'form-tit', centro: true, texto: t.texto })}
      ${form}
    </div>
  </section>`;
}

// ─── Agendamento online (barbearia) ──────────────────────────────────────────
/** No lugar do formulário do WhatsApp: como funciona, o botão e os próximos horários livres (cada um já abre o agendamento). */
function agendeOnline(c) {
  const db = c.demo();
  const px = exemplo.proximosHorarios(db, { agora: c.agora, max: 8 });
  const passos = [
    ['tesoura', 'Serviço', 'Um ou mais, com o tempo de cada um'],
    ['pessoas', 'Profissional', 'Quem você preferir ou o primeiro disponível'],
    ['calendario', 'Dia e horário', 'Só aparecem os horários livres'],
    ['check', 'Confirmação na hora', 'Com código para consultar, remarcar ou cancelar']
  ];
  const quando = px ? (px.ehHoje ? 'hoje' : M.textoData(px.data)) : '';
  const cartao = px ? `<div class="agende-cartao rv rv-d2">
        <div class="agende-cartao-topo"><span class="agende-cartao-ico">${icone('relogio')}</span><div><p class="agende-cartao-tit">Próximos horários livres</p><p class="agende-cartao-sub">${esc(px.servico.nome)} · ${esc(M.textoDuracao(px.servico.duracao))} · ${esc(quando)}</p></div></div>
        <ul class="agende-horas">${px.horarios.map(ini => `<li><a href="${esc(`${c.urlAgendar}?servico=${px.servico.id}&data=${px.data}&hora=${M.hhmm(ini)}`)}" aria-label="${esc(`Agendar ${px.servico.nome} ${quando} às ${M.hhmm(ini)}`)}">${M.hhmm(ini)}</a></li>`).join('')}</ul>
        <p class="agende-nota">${icone('info')}<span>Toque num horário para continuar. Demonstração: a agenda tem atendimentos fictícios e nenhum horário é reservado de verdade.</span></p>
      </div>` : '';
  return `<section class="secao secao-alt agende" id="${c.idForm}" aria-labelledby="agende-tit">
    <div class="wrap${cartao ? ' duas' : ''}">
      <div class="rv">
        <p class="rotulo">Agendamento online</p>
        <h2 id="agende-tit">Agende o seu horário em poucos toques</h2>
        <p class="cab-texto">Escolha o serviço, o profissional, o dia e um horário livre. A confirmação aparece na hora, sem precisar esperar resposta.</p>
        <ol class="agende-passos">${passos.map(([ico, tit, txt], i) => `<li><span class="agende-n" aria-hidden="true">${icone(ico)}</span><div><strong>${i + 1}. ${esc(tit)}</strong><span>${esc(txt)}</span></div></li>`).join('')}</ol>
        <div class="acoes">${ctaForm(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}<a class="btn btn-linha btn-lg" href="${esc(`${c.urlAgendar}#consultar`)}"><span>Consultar meu agendamento</span></a></div>
      </div>
      ${cartao}
    </div>
  </section>`;
}

/** Só na demonstração: o que o dono vê no painel (mesmos dados fictícios do painel), no modelo do pedido do cliente. */
function donoAgenda(c) {
  const pr = exemplo.previaDoPainel(c.demo(), { agora: c.agora });
  const st = { confirmado: 'Confirmado', concluido: 'Concluído', faltou: 'Não compareceu', livre: 'Livre' };
  const kpi = (rot, html) => `<div class="dono-kpi"><dt>${esc(rot)}</dt><dd>${html}</dd></div>`;
  // "R$" menor, para o valor caber numa linha só
  const dinheiro = (v) => { const m = /^(R\$)\s*(.+)$/.exec(M.moeda(v)); return m ? `<span class="dono-moeda">${m[1]}</span>${esc(m[2])}` : esc(M.moeda(v)); };
  const linhas = pr.linhas.map(l => `<li class="dono-ln dono-${l.status}"><span class="dono-h">${M.hhmm(l.ini)}</span><span class="dono-txt"><strong>${esc(l.cliente || 'Horário disponível')}</strong><small>${esc([l.servico, l.profissional].filter(Boolean).join(' · '))}</small></span><span class="dono-pill">${esc(st[l.status] || l.status)}</span></li>`).join('');
  return `<section class="secao dono" id="painel-do-dono" aria-labelledby="dono-tit">
    <div class="wrap duas">
      <div class="rv">
        <p class="rotulo">Painel da barbearia</p>
        <h2 id="dono-tit">Como o dono acompanha a agenda</h2>
        <p class="cab-texto">Cada agendamento feito pelo site entra num painel só da barbearia: a agenda do dia, da semana e do mês, por profissional, com os horários livres e os números do dia.</p>
        <ul class="lista-check">
          <li>${icone('check')}<span>Remarcar, cancelar, bloquear horários e marcar quem já foi atendido</span></li>
          <li>${icone('check')}<span>Serviços, preços, profissionais e horário de funcionamento num só lugar</span></li>
          <li>${icone('check')}<span>Histórico de cada cliente, com as visitas e as faltas</span></li>
        </ul>
        <div class="acoes"><a class="btn btn-cor btn-lg" href="${esc(c.urlPainel)}"><span>Abrir o painel de demonstração</span>${icone('seta')}</a></div>
      </div>
      <figure class="dono-painel rv rv-d2">
        <div class="dono-topo"><span class="dono-topo-ico">${icone('calendario')}</span><div><p class="dono-topo-tit">${pr.ehHoje ? 'Agenda de hoje' : 'Agenda do dia'}</p><p class="dono-topo-sub">${esc(maiuscula(M.textoData(pr.data)))}</p></div><span class="etq etq-ex">fictício</span></div>
        <dl class="dono-kpis">${kpi(pr.ehHoje ? 'Agendamentos hoje' : 'Agendamentos no dia', String(pr.agendamentos))}${kpi('Horários livres', String(pr.livres))}${kpi('Concluídos', String(pr.concluidos))}${kpi('Faturamento previsto', dinheiro(pr.previsto.v))}</dl>
        <ol class="dono-lns">${linhas}</ol>
        <figcaption>${icone('info')}<span>Dados fictícios para exemplificar o painel.</span></figcaption>
      </figure>
    </div>
  </section>`;
}

/** Barra fixa do celular: agendar (principal) e WhatsApp (dúvidas). */
function barraAgendar(c) {
  if (!c.agenda) return '';
  return `<div class="barra-agendar" id="barra-agendar"><a class="btn btn-cor" href="${esc(c.urlAgendar)}">${icone('calendario')}<span>${esc(c.t.abertura.cta)}</span></a>${botaoWhats(c, { cls: 'btn btn-linha barra-wa', texto: 'Falar no WhatsApp', oculto: true })}</div>`;
}

function localizacao(c, v) {
  const t = c.t.localizacao;
  const enderecoMapa = c.l.address || [c.n, c.l.bairro, c.l.city, c.l.uf].filter(Boolean).join(', ');
  const embed = `https://www.google.com/maps?q=${encodeURIComponent(enderecoMapa)}&output=embed`;
  const horas = c.horario.length
    ? `<table class="horarios"><caption>Horário de atendimento</caption><tbody>${c.horario.map(h => `<tr${h.dia.toLowerCase().startsWith(c.hoje) ? ' class="hoje"' : ''}><th scope="row">${esc(maiuscula(h.dia))}</th><td>${esc(h.horas)}${h.dia.toLowerCase().startsWith(c.hoje) ? ' <span class="hoje-tag">hoje</span>' : ''}</td></tr>`).join('')}</tbody></table>`
    : '<p class="suave">Consulte o horário pelo WhatsApp.</p>';
  const info = `<div class="local-linha">${icone('local')}<address>${esc(c.endereco || 'Endereço não informado')}</address></div>
        ${c.telefone ? `<div class="local-linha">${icone('telefone')}<span>${esc(c.telefone)}</span></div>` : ''}`;
  const botoes = `<div class="acoes">${botaoWhats(c, { cls: 'btn btn-wa', texto: 'WhatsApp' })}${botaoMapa(c)}${botaoLigar(c)}${botaoInsta(c)}</div>`;
  if (v === 'cartao') {
    return `<section class="secao local-cartao" id="contato" aria-labelledby="loc-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'loc-tit', centro: true })}
      <div class="local-caixa rv">
        <div class="local-col">${info}${botoes}</div>
        <div class="local-col">${horas}</div>
      </div>
    </div>
  </section>`;
  }
  return `<section class="secao local-mapa" id="contato" aria-labelledby="loc-tit">
    <div class="wrap">
      ${cabeca(c, t, { id: 'loc-tit' })}
      <div class="local">
        <div class="local-info rv">${info}${horas}${botoes}</div>
        <div class="mapa rv" id="mapa" data-src="${esc(embed)}" data-titulo="Mapa de ${esc(c.n)}">
          <div class="mapa-ph">${icone('mapa')}<p>O mapa do Google só carrega quando você pede.</p><button class="btn btn-linha btn-sm" id="mapa-carregar" type="button">Mostrar o mapa</button></div>
        </div>
      </div>
    </div>
  </section>`;
}

function final(c, v) {
  const t = c.t.final;
  const foto = v === 'foto' ? (c.galeria.find(f => f !== c.capa && f !== c.fotoSobre) || c.capa || c.fotoSobre) : null;
  return `<section class="secao final final-${foto ? 'foto' : 'cor'}" id="final" aria-labelledby="final-tit">
    ${foto ? `<div class="faixa-midia">${img(c, foto, { sizes: '100vw', alt: '' })}</div>` : ''}
    <div class="wrap estreito">
      <h2 id="final-tit" class="rv">${esc(t.titulo)}</h2>
      ${t.texto ? `<p class="rv">${esc(t.texto)}</p>` : ''}
      <div class="acoes centro rv">${ctaForm(c, t.botao, 'btn btn-claro btn-lg')}${botaoWhats(c, { cls: 'btn btn-vidro btn-lg', texto: 'WhatsApp' })}</div>
    </div>
  </section>`;
}

function rodape(c) {
  const ano = brt(c.agora).getUTCFullYear();
  return `<footer class="rodape">
  <div class="wrap">
    <div class="rodape-in">
      <div class="rodape-marca"><a class="logo" href="#inicio"><span class="logo-marca">${icone(c.seg.icone)}</span><span class="logo-nome">${esc(c.n)}</span></a><p>${esc(c.t.seo.descricao)}</p></div>
      <div><h2 class="rodape-tit">Contato</h2><p>${esc(c.endereco)}</p>${c.telefone ? `<p>${esc(c.telefone)}</p>` : ''}<p class="rodape-links">${c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : ''}${c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''}</p></div>
      <div><h2 class="rodape-tit">Horário</h2>${c.horario.length ? c.horario.map(h => `<p>${esc(maiuscula(h.dia))}: ${esc(h.horas)}</p>`).join('') : '<p>Consulte pelo WhatsApp.</p>'}</div>
    </div>
    <div class="rodape-base">
      <p>© ${ano} ${esc(c.n)}.${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>
      ${c.creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
    </div>
  </div>
</footer>`;
}

function faixaGbl(c) {
  if (c.oficial) return '';
  const gbl = c.contatoGbl ? `https://wa.me/${encodeURIComponent(c.contatoGbl)}?text=${encodeURIComponent(`Oi${c.primeiroNome ? ` ${c.primeiroNome}` : ''}! Vi a demonstração do site da ${c.n}.`)}` : '';
  return `<div class="gbl" role="note"><p><span class="gbl-marca">GBL</span> Demonstração não oficial<span class="gbl-extra"> criada para ${esc(c.n)} · válida até ${esc(dataCurta(c.pv.expiraEm))}</span></p>${gbl ? `<a href="${esc(gbl)}" target="_blank" rel="noopener">Gostou? Fale com ${esc(c.primeiroNome || 'a GBL')}</a>` : ''}</div>`;
}

function janelas(c) {
  const lightbox = c.tem('galeria') && c.galeria.length >= 3 ? `<dialog class="lightbox" id="lightbox" aria-label="Foto ampliada">
  <figure><img id="lb-img" alt=""><figcaption id="lb-leg"></figcaption></figure>
  <button class="lb-btn lb-ant" id="lb-ant" type="button" aria-label="Foto anterior">${icone('anterior')}</button>
  <button class="lb-btn lb-prox" id="lb-prox" type="button" aria-label="Próxima foto">${icone('proxima')}</button>
  <button class="lb-btn lb-fechar" id="lb-fechar" type="button" aria-label="Fechar">${icone('fechar')}</button>
</dialog>` : '';
  const demo = c.oficial ? '' : `<dialog class="demo" id="demo" aria-labelledby="demo-tit">
  <div class="demo-caixa">
    <button class="demo-fechar" id="demo-fechar" type="button" aria-label="Fechar">${icone('fechar')}</button>
    <p class="demo-rotulo">${icone('info')}Demonstração</p>
    <h2 id="demo-tit">Assim ${esc(c.at.chega)} chega no WhatsApp da ${esc(c.n)}</h2>
    <div class="demo-chat" id="demo-chat">
      <div class="demo-chat-topo"><span class="demo-avatar">${icone(c.seg.icone)}</span><span><strong>${esc(c.n)}</strong><small>WhatsApp</small></span></div>
      <div class="demo-chat-corpo"><div class="demo-balao"><p id="demo-msg"></p><span class="demo-hora" id="demo-hora"></span></div></div>
    </div>
    <p class="demo-nota" id="demo-nota">Nada foi enviado. No site oficial, este botão abre o WhatsApp da ${esc(c.n)} com a mensagem pronta.</p>
    <button class="btn btn-cor btn-bloco" id="demo-ok" type="button">Entendi</button>
  </div>
</dialog>`;
  return lightbox + demo;
}

const RENDER = { provas, catalogo, beneficios, passos, sobre, galeria, avaliacoes, perguntas, formulario, localizacao, final };

/** HTML completo do site. modo: 'demo' (prévia) ou 'oficial' (exportação). */
function pagina(lead, opts = {}) {
  const c = contexto(lead, opts);
  const t = c.t;
  const { preload } = temas.fontesDoPar(c.d.fontes, '');
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  const capaPreload = c.capa && c.d.abertura !== 'tipografica'
    ? `<link rel="preload" as="image" href="${esc(c.r.foto(c.capa.k, 800))}" imagesrcset="${LARGURAS.map(w => `${esc(c.r.foto(c.capa.k, w))} ${w}w`).join(', ')}" imagesizes="${c.d.abertura === 'imersiva' ? '100vw' : c.d.abertura === 'dividida' ? '(min-width: 960px) 50vw, 100vw' : c.d.abertura === 'mosaico' ? '(min-width: 960px) 30vw, 60vw' : '(min-width: 1240px) 1200px, 100vw'}" fetchpriority="high">`
    : '';
  const url = c.base && !c.oficial ? `${c.base}/p/${c.pv.slug}` : '';
  const ogImg = c.base && !c.oficial && c.capa ? `${c.base}/p/${c.pv.slug}/foto/${c.capa.k}/1200` : '';
  const blocos = c.secoes.map(s => {
    if (c.agenda && s.tipo === 'formulario') return `${agendeOnline(c)}\n  ${donoAgenda(c)}`;
    // "Agende online" já mostra os passos do agendamento: a seção "Como funciona" ficaria repetida
    if (c.agenda && s.tipo === 'passos') return '';
    return RENDER[s.tipo] ? RENDER[s.tipo](c, s.variante) : '';
  });
  if (c.agenda && !c.tem('formulario')) {
    // Sem a seção do formulário no projeto: as duas entram antes da localização (ou do final)
    const antes = c.secoes.findIndex(s => s.tipo === 'localizacao' || s.tipo === 'final');
    blocos.splice(antes < 0 ? blocos.length : antes, 0, `${agendeOnline(c)}\n  ${donoAgenda(c)}`);
  }
  const secoes = blocos.join('\n  ');
  const classes = [`cantos-${c.d.cantos}`, `base-${cores.base}`, `par-${c.d.fontes}`, `ab-${c.d.abertura}`, c.agenda ? 'com-agenda' : ''].filter(Boolean).join(' ');
  // Estilo das seções do agendamento (arquivo à parte: os outros nichos não carregam); a versão vem do conteúdo
  const cssAgenda = c.agenda ? require('../agenda/paginas').rota('site-agenda.css') : '';
  return `<!doctype html>
<html lang="pt-BR" class="${classes}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${c.oficial ? '<meta name="robots" content="index, follow">' : '<meta name="robots" content="noindex, nofollow, noarchive">'}
<title>${esc(t.seo.titulo || c.n)}</title>
<meta name="description" content="${esc(t.seo.descricao)}">
<meta name="theme-color" content="${esc(cores.v.fundo)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(c.oficial ? t.seo.titulo : `Demonstração do site — ${c.n}`)}">
<meta property="og:description" content="${esc(t.abertura.titulo.replace(/\*/g, ''))}. ${esc(t.abertura.subtitulo)}">
${url ? `<meta property="og:url" content="${esc(url)}">` : ''}
${ogImg ? `<meta property="og:image" content="${esc(ogImg)}">` : ''}
<link rel="preload" href="${esc(c.r.fonteHtml(preload))}" as="font" type="font/woff2" crossorigin>
${capaPreload}
<link rel="icon" href="${esc(c.r.icone)}" type="image/svg+xml">
<link rel="stylesheet" href="${esc(c.r.css)}">
<link rel="stylesheet" href="${esc(c.r.tema)}">
${cssAgenda ? `<link rel="stylesheet" href="${esc(cssAgenda)}">\n` : ''}<script src="${esc(c.r.js)}" defer></script>
</head>
<body data-modo="${c.oficial ? 'oficial' : 'demo'}" data-nome="${esc(c.n)}"${c.oficial && c.wa ? ` data-wa="${esc(c.wa)}"` : ''}${c.oficial ? '' : ` data-previa="${esc(c.pv.slug || '')}"`}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
${faixaGbl(c)}
${topo(c)}
<main id="conteudo">
  ${abertura(c)}
  ${secoes}
</main>
${rodape(c)}
${botaoWhats(c, { cls: 'flutuante', texto: 'Falar no WhatsApp', oculto: true })}
${c.agenda ? `${barraAgendar(c)}\n` : ''}${janelas(c)}
</body>
</html>`;
}

/** CSS próprio de cada site: fontes do par, cores (com contraste garantido) e ajustes do título. */
/**
 * Abertura imersiva com foto clara: o escurecido sobre a foto fica mais forte (o título branco
 * precisa de contraste). luz = brilho da parte de baixo da foto, medido ao preparar as fotos.
 */
function veuDaAbertura(luz) {
  const k = Math.max(0, Math.min(1, (Number(luz) - 0.3) / 0.5));
  if (!(k > 0)) return '';
  const a = (base, extra) => String(Math.round((base + extra * k) * 100) / 100);
  return `.hero-midia::after{background:linear-gradient(180deg,rgba(0,0,0,${a(0.58, 0.12)}) 0%,rgba(0,0,0,${a(0.42, 0.24)}) 28%,rgba(0,0,0,${a(0.58, 0.2)}) 55%,rgba(0,0,0,.88) 100%)}
@media (min-width:960px){.hero-midia::after{background:linear-gradient(180deg,rgba(0,0,0,${a(0.5, 0.15)}) 0%,rgba(0,0,0,${a(0.2, 0.4)}) 30%,rgba(0,0,0,${a(0.45, 0.3)}) 60%,rgba(0,0,0,.86) 100%)}}
`;
}

function css(lead, { rotas } = {}) {
  const pv = lead.previa || {};
  const d = pv.projeto.direcao;
  const r = rotas || rotasPrevia(pv.slug);
  const par = temas.PARES[d.fontes] || temas.PARES.editorial;
  const famTit = temas.FAMILIAS[par.tit[0]];
  const famTxt = temas.FAMILIAS[par.txt[0]];
  const { faces } = temas.fontesDoPar(d.fontes, '');
  const facesOk = faces.replace(/url\("([^"]+)"\)/g, (m, a) => `url("${r.fonteCss(a)}")`);
  const cores = temas.cores(d.paleta, d.corMarca);
  const pesoTxtForte = par.txt[1].find(([p]) => p >= 600) ? par.txt[1].find(([p]) => p >= 600)[0] : 700;
  const capa = d.abertura === 'imersiva' && d.capa ? (pv.fotos || [])[d.capa - 1] : null;
  return `${facesOk}
:root{${temas.cssCores(cores)};--f-tit:"${famTit.css}",${famTit.reserva};--f-txt:"${famTxt.css}",${famTxt.reserva};--tit-peso:${par.peso};--tit-espaco:${par.espaco};--tit-altura:${par.altura};--tit-caixa:${par.caixa ? 'uppercase' : 'none'};--tit-escala:${par.escala};--em-estilo:${par.italico ? 'italic' : 'normal'};--txt-forte:${pesoTxtForte}}
${capa ? veuDaAbertura(capa.luz) : ''}`;
}

/** Ícone da aba do navegador: o ícone do segmento sobre a cor principal do site. */
function iconeSvg(lead) {
  const d = lead.previa.projeto.direcao;
  const v = temas.cores(d.paleta, d.corMarca).v;
  const corpo = icone(pj.segmentoDe(lead).icone).replace(/^<svg[^>]*>|<\/svg>$/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${d.cantos === 'retos' ? 8 : 16}" fill="${v.primaria}"/><g transform="translate(12 12) scale(1.6667)" fill="none" stroke="${v.sobrePrimaria}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${corpo}</g></svg>`;
}

// ─── Páginas de aviso (prévia vencida, desativada ou inexistente) ─────────────
function aviso({ titulo, texto, nome = '', botao = '', link = '' }) {
  return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow, noarchive">
<title>${esc(nome ? `${nome} · ${titulo}` : titulo)}</title><link rel="stylesheet" href="/p/arquivos/v2/site.css"></head>
<body class="pg-aviso"><main class="aviso"><p class="aviso-marca">GBL</p><h1>${esc(titulo)}</h1><p>${texto}</p>
${link ? `<p><a class="btn btn-cor" href="${esc(link)}" target="_blank" rel="noopener">${esc(botao)}</a></p>` : ''}
</main></body></html>`;
}
function linkGbl(lead, frase) {
  const pv = (lead && lead.previa) || {};
  const contato = pv.contato || {};
  const primeiro = String(contato.nome || '').trim().split(/\s+/)[0];
  if (!contato.wa) return { link: '', botao: '' };
  return { link: `https://wa.me/${encodeURIComponent(contato.wa)}?text=${encodeURIComponent(`Oi${primeiro ? ` ${primeiro}` : ''}! ${frase}`)}`, botao: `Falar com ${primeiro || 'a GBL'}` };
}
function paginaExpirada(lead) {
  const n = regras.nomeCurto(lead.name);
  return aviso({ titulo: 'Esta demonstração expirou', nome: n, texto: `A demonstração do site da <strong>${esc(n)}</strong> ficou disponível por 30 dias.`, ...linkGbl(lead, `Quero ver de novo a demonstração do site da ${n}.`) });
}
function paginaDesativada(lead) {
  const n = regras.nomeCurto(lead.name);
  return aviso({ titulo: 'Demonstração indisponível', nome: n, texto: `A demonstração do site da <strong>${esc(n)}</strong> não está mais disponível.`, ...linkGbl(lead, `Vi que a demonstração do site da ${n} saiu do ar. Pode me mandar de novo?`) });
}
function paginaNaoEncontrada() {
  return aviso({ titulo: 'Demonstração não encontrada', texto: 'Confira o link que você recebeu.' });
}

module.exports = {
  veuDaAbertura, pagina, css, contexto, rotasPrevia, ROTAS_EXPORTACAO, iconeSvg, paginaExpirada, paginaDesativada, paginaNaoEncontrada, esc, LARGURAS, linhasHorario, dataCurta, faixaGbl };
