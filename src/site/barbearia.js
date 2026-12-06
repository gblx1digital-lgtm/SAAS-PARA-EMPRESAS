/**
 * Site das barbearias (só este nicho: os outros continuam em src/site/pagina.js, sem mudança).
 *
 * Usa o mesmo projeto da IA (textos, fotos, paleta, fontes, abertura e cantos), com um visual próprio:
 * - IDENTIDADE: cinco linguagens (luxo, contemporânea, clássica, urbana e minimalista), pelo começo de
 *   direcao.estilo ou, sem ela, pelo par de fontes. A identidade muda os botões, a lista de serviços, a
 *   galeria, a forma da foto da abertura, o monograma do logo e o movimento. Paleta, fontes, abertura e
 *   cantos continuam vindo da IA: o resultado varia de uma barbearia para outra (não é um modelo fixo);
 * - abertura: cena (imersiva), recorte (dividida), editorial, mosaico e marca (tipográfica, sem foto);
 * - serviços com ícone, descrição, duração e valor e o "Agendar" de cada um (o cartão inteiro clica e
 *   abre o agendamento com o serviço escolhido). Na demonstração, a duração é estimada e o valor fica
 *   "a definir", com um aviso; no site exportado sem agenda, nada de duração nem de valor (não inventa);
 * - equipe (na demonstração, os profissionais de exemplo, sem foto de pessoa);
 * - galeria sem foto repetida (a da abertura e a do Sobre ficam de fora; quase iguais saem pela
 *   assinatura dHash), com as abas Cortes e Ambiente quando há fotos das duas;
 * - agende online com os próximos horários livres e a barra "Agendar" no celular;
 * - ritmo de fundos: seções invertidas (.bb-inv), com as cores de temas.coresInvertidas.
 *
 * Sai do site: a prévia do painel (o painel tem link próprio) e o botão flutuante do WhatsApp (o WhatsApp
 * fica para dúvidas, em Dúvidas e Contato). Sem estilo nem script em linha. CSS em src/site/barbearia.css.
 */
const P = require('./pagina');
const pj = require('./projeto');
const temas = require('./temas');
const { icone } = require('./icones');
const M = require('../agenda/motor');
const exemplo = require('../agenda/exemplo');

const { esc, LARGURAS } = P;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const corpoIcone = (n) => icone(n).replace(/^<svg[^>]*>|<\/svg>$/g, '');

// ─── Identidades ──────────────────────────────────────────────────────────────
// servicos: lista de serviços; galeria: arranjo das fotos (o CSS faz o resto, por html.id-<identidade>)
const IDENTIDADES = {
  luxo: { nome: 'luxo', servicos: 'carta', galeria: 'editorial' },
  contemporanea: { nome: 'contemporânea', servicos: 'cartoes', galeria: 'grade' },
  classica: { nome: 'clássica', servicos: 'categorias', galeria: 'moldura' },
  urbana: { nome: 'urbana', servicos: 'numerada', galeria: 'justa' },
  minimalista: { nome: 'minimalista', servicos: 'filetes', galeria: 'quadrados' }
};
// Outras palavras que a IA (ou o projeto padrão) usa para o estilo; "jovem" fica pela fonte
const APELIDOS = {
  moderna: 'contemporanea', moderno: 'contemporanea', contemporaneo: 'contemporanea', tradicional: 'classica', classico: 'classica',
  urbano: 'urbana', minimal: 'minimalista', luxuosa: 'luxo', luxuoso: 'luxo', sofisticada: 'luxo', sofisticado: 'luxo'
};
const PELA_FONTE = { sofisticado: 'luxo', urbano: 'urbana', contemporaneo: 'contemporanea', clinico: 'minimalista' };

/** Identidade da barbearia: a primeira das 3 primeiras palavras do estilo que for uma identidade; senão, pela fonte. */
function identidadeDe(d) {
  const palavras = (semAcento(d && d.estilo).match(/[a-z]+/g) || []).slice(0, 3);
  for (const p of palavras) {
    if (IDENTIDADES[p]) return p;
    if (APELIDOS[p]) return APELIDOS[p];
  }
  return PELA_FONTE[d && d.fontes] || 'classica';
}

/** Tamanho do título da abertura pela quantidade de letras (no celular, até 3 linhas). */
function classeTitulo(titulo) {
  const n = String(titulo || '').replace(/\*/g, '').trim().length;
  return n <= 16 ? 'tit-curto' : n <= 30 ? 'tit-medio' : n <= 46 ? 'tit-longo' : 'tit-extra';
}

// Palavras que não entram no monograma (o nicho, artigos e preposições)
const FORA_DO_MONOGRAMA = new Set(['barbearia', 'barbearias', 'barbershop', 'barber', 'barbers', 'barbeiro', 'barbeiros', 'shop', 'studio', 'estudio',
  'salao', 'club', 'clube', 'hair', 'cabeleireiro', 'cabelereiro', 'the', 'and', 'by', 'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'em', 'ltda', 'me', 'cia']);
/**
 * Monograma do logo: as iniciais do nome (sem "Barbearia", "Barber"...). "TG Barbershop" → "TG"; "Dom Bigode" → "DB".
 * fora e reserva: as palavras que não entram e a letra sem nome (a odontologia usa as suas).
 */
function monograma(nome, { fora = FORA_DO_MONOGRAMA, reserva = 'B' } = {}) {
  const palavras = String(nome || '').split(/[\s\-–—_/|·.,&+]+/).map(p => p.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  const proprias = palavras.filter(p => !fora.has(semAcento(p)));
  const base = proprias.length ? proprias : palavras;
  if (!base.length) return reserva;
  const p0 = base[0];
  if (base.length === 1) {
    if (/^[\p{Lu}\d]{2,3}$/u.test(p0)) return p0;
    if (/^\d+$/.test(p0)) return p0.slice(0, 4);
    return p0.charAt(0).toUpperCase();
  }
  return `${p0.charAt(0)}${base[1].charAt(0)}`.toUpperCase();
}

// ─── Fotos: cada uma aparece uma vez só ───────────────────────────────────────
/**
 * Diferença entre duas assinaturas: dHash (16 letras hexadecimais = 64 bits) + cor média (6 letras, RRGGBB).
 * Conta os bits diferentes do dHash; cores médias muito diferentes = fotos diferentes (fotos lisas têm o
 * mesmo dHash). Sem assinatura: "diferentes".
 */
function distancia(a, b) {
  const ok = (x) => /^[0-9a-f]{16}([0-9a-f]{6})?$/.test(x || '');
  if (!ok(a) || !ok(b)) return 64;
  if (a.length === 22 && b.length === 22) {
    const canal = (x, i) => parseInt(x.slice(16 + i * 2, 18 + i * 2), 16);
    const dc = Math.hypot(canal(a, 0) - canal(b, 0), canal(a, 1) - canal(b, 1), canal(a, 2) - canal(b, 2));
    if (dc > 48) return 64;
  }
  let d = 0;
  for (let i = 0; i < 16; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}
const QUASE_IGUAIS = 10;

/** Composição da abertura: a escolha da IA, com as fotos que existem. */
function composicaoDe(c) {
  const ab = c.d.abertura;
  if (!c.capa || ab === 'tipografica') return 'marca';
  if (ab === 'imersiva') return 'cena';
  if (ab === 'editorial') return 'editorial';
  if (ab === 'mosaico') return 'mosaico';
  return 'recorte';
}

/**
 * Onde cada foto entra: abertura (capa e, no mosaico e no editorial, as extras), Sobre, galeria e final.
 * Nenhuma foto aparece duas vezes. A galeria precisa de 3 fotos: com 3 livres, ficam todas na galeria
 * e o Sobre sai sem foto; com 4 ou mais, o Sobre leva uma (a marcada "sobre" ou do ambiente).
 */
function fotosDoSite(c, comp, { comGaleria = true } = {}) {
  const dh = (f) => ((c.pv.fotos || [])[f.k] || {}).dh;
  const unicas = [];
  for (const f of [c.capa, ...c.usaveis.filter(x => x !== c.capa)].filter(Boolean)) {
    if (unicas.some(u => distancia(dh(u), dh(f)) <= QUASE_IGUAIS)) continue;
    unicas.push(f);
  }
  let livres = unicas.filter(f => f !== c.capa);
  const tirar = (f) => { livres = livres.filter(x => x !== f); return f; };
  const hero = [];
  if (comp === 'mosaico') for (const f of livres.slice(0, 2)) hero.push(tirar(f));
  if (comp === 'editorial' && livres.length >= (comGaleria ? 5 : 2)) hero.push(tirar(livres.find(f => f.uso === 'ambiente') || livres[livres.length - 1]));
  const candidata = livres.find(f => f.uso === 'sobre') || livres.find(f => f.uso === 'ambiente') || livres.find(f => f.uso === 'galeria') || livres[0];
  let sobre = null;
  if (candidata && (!comGaleria || livres.length >= 4 || livres.length < 3)) sobre = tirar(candidata);
  // múltiplo de 3 (3, 6 ou 9): as grades fecham sem foto sobrando; a que sobra pode ir para o final
  const galeria = comGaleria && livres.length >= 3 ? livres.slice(0, Math.min(9, livres.length - (livres.length % 3))) : [];
  const final = livres.find(f => !galeria.includes(f)) || null;
  return { hero, sobre, galeria, final };
}

// ─── Peças ────────────────────────────────────────────────────────────────────
const destino = (c) => c.urlAgendar || `#${c.idForm}`;
/** Botão de agendar (o mesmo texto e formato em todo o site: o teste procura "Agendar horário"). */
const cta = (c, texto, cls) => `<a class="${cls}" href="${esc(destino(c))}"><span>${esc(texto || c.t.abertura.cta)}</span>${icone('seta')}</a>`;
const tomDe = (c, tom) => (tom === 'alt' ? 'secao-alt' : tom === 'inv' ? `bb-inv bb-inv-${c.bb.invBase}` : '');
const comTom = (c, tom) => { const t = tomDe(c, tom); return t ? ` ${t}` : ''; };
const imgDentro = (c, f, opts) => `<span class="bb-foto-in">${P.img(c, f, opts)}</span>`;

/**
 * "Agendar" de cada serviço: o agendamento com o serviço já escolhido (na demonstração, o da prévia; no site oficial
 * com a versão oficial ativa, o de verdade). Sem agendamento online (site exportado sem a versão oficial), o formulário.
 */
function agendarItem(c, i, k) {
  if (c.agenda) return `<a class="item-agendar" href="${esc(`${c.urlAgendar}?servico=${i.id || `s${k + 1}`}`)}" aria-label="${esc(`Agendar: ${i.nome}`)}"><span>Agendar</span>${icone('seta')}</a>`;
  return `<a class="item-agendar" href="#${esc(c.idForm)}" aria-label="${esc(`Agendar: ${i.nome}`)}" data-servico="${esc(i.nome)}"><span>Agendar</span>${icone('seta')}</a>`;
}

// ─── Topo ─────────────────────────────────────────────────────────────────────
function topo(c, links, transparente) {
  const mono = c.bb.mono;
  return `<header class="topo bb-topo ${transparente ? 'topo-transparente' : 'topo-solido'}" id="topo">
  <div class="wrap topo-in">
    <a class="logo${c.n.length > 26 ? ' logo-longo' : c.n.length > 17 ? ' logo-medio' : ''}" href="#inicio" aria-label="${esc(c.n)}, início"><span class="logo-marca bb-mono mono-n${Math.min(4, mono.length)}" aria-hidden="true">${esc(mono)}</span><span class="logo-nome">${esc(c.n)}</span></a>
    <nav class="nav" id="nav" aria-label="Menu principal" data-espiao>
      <ul>${links.map(([href, txt]) => `<li><a href="${esc(href)}">${esc(txt)}</a></li>`).join('')}</ul>
      ${cta(c, c.t.abertura.cta, 'btn btn-cor btn-sm nav-cta')}
    </nav>
    <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="nav" aria-label="Abrir menu">${icone('menu', 'ico i-abrir')}${icone('fechar', 'ico i-fechar')}</button>
  </div>
</header>`;
}

// ─── Abertura ─────────────────────────────────────────────────────────────────
function selos(c) {
  const itens = [];
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
  if (lugar) itens.push(`${icone('local')}<span>${esc(lugar)}</span>`);
  if (c.agenda) itens.push(`${icone('calendario')}<span>Agendamento online</span>`);
  return itens.length ? `<ul class="bb-selos">${itens.map(i => `<li>${i}</li>`).join('')}</ul>` : '';
}
function textoDaAbertura(c, { claro = false, linha = false } = {}) {
  const t = c.t.abertura;
  const rotulo = t.rotulo ? `<p class="rotulo hero-rotulo">${esc(t.rotulo)}</p>` : '';
  const titulo = `<h1 id="hero-tit" class="hero-tit ${classeTitulo(t.titulo)}">${P.comDestaque(t.titulo)}</h1>`;
  const sub = `<p class="hero-sub">${esc(t.subtitulo)}</p>`;
  const nomeCat = String(c.t.catalogo.rotulo || c.seg.catalogo).toLowerCase();
  const acoes = `<div class="acoes">${cta(c, t.cta, `btn ${claro ? 'btn-claro' : 'btn-cor'} btn-lg`)}<a class="btn ${claro ? 'btn-vidro' : 'btn-linha'} btn-lg" href="#catalogo"><span>Ver ${esc(nomeCat)}</span></a></div>`;
  return `<div class="hero-txt">${rotulo}${titulo}${linha ? `<div class="hero-linha">${sub}${acoes}</div>` : `${sub}${acoes}`}${selos(c)}</div>`;
}

/** Emblema da abertura sem foto: anel com o nome, o monograma e a tesoura (desenho, sem foto de ninguém). */
function emblema(c) {
  const mono = c.bb.mono;
  const nome = c.n.toUpperCase();
  const cidade = String(c.l.city || '').toUpperCase();
  let anel = [nome, cidade].filter(Boolean).join(' · ');
  for (let i = 0; anel.length < 46 && i < 8; i++) anel = `${anel} · ${nome}`;
  const tamanho = [0, 168, 128, 100, 82][Math.min(4, mono.length)];
  return `<svg class="bb-emblema" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
        <circle class="e-anel" cx="200" cy="200" r="196"/>
        <circle class="e-disco" cx="200" cy="200" r="146"/>
        <path id="bb-arco" d="M200,200 m-172,0 a172,172 0 1,1 344,0 a172,172 0 1,1 -344,0" fill="none"/>
        <text class="e-txt" font-size="19"><textPath href="#bb-arco" textLength="1068" lengthAdjust="spacing">${esc(`${anel} · `)}</textPath></text>
        <text class="e-mono" x="200" y="196" text-anchor="middle" dominant-baseline="central" font-size="${tamanho}">${esc(mono)}</text>
        <g class="e-ico" transform="translate(182 282) scale(1.5)" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${corpoIcone('tesoura')}</g>
      </svg>`;
}
/** Faixa listrada de barbearia (desenho), nas cores da marca. */
const listras = () => `<svg class="bb-listras" aria-hidden="true" focusable="false"><defs><pattern id="bb-listra" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="l1" width="9" height="28"/><rect class="l2" x="14" width="9" height="28"/></pattern></defs><rect width="100%" height="100%" fill="url(#bb-listra)"/></svg>`;

function abertura(c) {
  const comp = c.bb.comp;
  const foco = { centro: 'foco-centro', topo: 'foco-topo', baixo: 'foco-baixo', esquerda: 'foco-esquerda', direita: 'foco-direita' }[c.d.foco] || 'foco-centro';
  const extras = c.bb.fotos.hero;
  if (comp === 'cena') {
    return `<section class="hero hero-imersiva bb-cena" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia">${P.img(c, c.capa, { cls: `hero-img ${foco}`, eager: true, sizes: '100vw' })}</div>
    <div class="wrap hero-in">${textoDaAbertura(c, { claro: true })}</div>
  </section>`;
  }
  if (comp === 'recorte') {
    return `<section class="hero bb-recorte" id="inicio" aria-labelledby="hero-tit">
    <div class="bb-recorte-grade">
      <figure class="hero-foto bb-recorte-foto">${imgDentro(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 960px) 50vw, 100vw' })}</figure>
      <div class="bb-recorte-txt">${textoDaAbertura(c)}</div>
    </div>
  </section>`;
  }
  if (comp === 'editorial') {
    const mini = extras[0];
    return `<section class="hero bb-editorial" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap">
      ${textoDaAbertura(c, { linha: true })}
      <figure class="hero-foto bb-ed-foto">${imgDentro(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 1240px) 1200px, 100vw' })}${mini ? `<span class="bb-ed-mini">${P.img(c, mini, { sizes: '(min-width: 768px) 300px, 1px' })}</span>` : ''}</figure>
    </div>
  </section>`;
  }
  if (comp === 'mosaico') {
    return `<section class="hero bb-mosaico" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap bb-mosaico-in">
      ${textoDaAbertura(c)}
      <div class="bb-colagem">
        <figure class="bb-c1">${P.img(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 960px) 32vw, 62vw' })}</figure>
        ${extras.map((f, i) => `<figure class="bb-c${i + 2}">${P.img(c, f, { sizes: '(min-width: 960px) 24vw, 46vw' })}</figure>`).join('')}
      </div>
    </div>
  </section>`;
  }
  // Marca: sem foto boa, o emblema e a faixa listrada
  return `<section class="hero bb-marca" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap hero-in">
      <div class="bb-emblema-caixa" aria-hidden="true">${emblema(c)}</div>
      ${textoDaAbertura(c)}
    </div>
    ${listras()}
  </section>`;
}

// ─── Seções ───────────────────────────────────────────────────────────────────
/** Fatos da ficha que interessam ao cliente da barbearia (pagamento, acessibilidade, estacionamento). */
function provas(c) {
  const fatos = pj.provasDe(c.l).filter(f => ['cartao', 'acessivel', 'carro'].includes(f.icone));
  if (fatos.length < 2) return '';
  return `<section class="bb-fatos" aria-label="Destaques">
    <div class="wrap">
      <ul class="bb-fatos-lista">${fatos.map((f, i) => `<li class="rv rv-d${(i % 4) + 1}">${icone(f.icone)}<span><strong>${esc(f.texto)}</strong>${f.detalhe ? `<small>${esc(f.detalhe)}</small>` : ''}</span></li>`).join('')}</ul>
    </div>
  </section>`;
}

const temPreco = (s) => Boolean(s) && s.preco !== null && s.preco !== undefined && s.preco !== '' && isFinite(s.preco) && Number(s.preco) >= 0;
function itemServico(c, i, k, n, s, lay) {
  const etq = i.origem === 'exemplo' ? '<span class="etq etq-ex">exemplo</span>' : '';
  const dur = c.agenda && s ? `<span class="bb-dur">${icone('relogio')}<span>${esc(M.textoDuracao(s.duracao))}</span></span>` : '';
  // Site oficial: o preço que a barbearia cadastrou (sem preço, "Consulte"); demonstração: a definir
  const valor = !c.agenda ? '' : c.agendaReal ? `<span class="bb-valor">${esc(temPreco(s) ? M.moeda(Number(s.preco)) : 'Consulte')}</span>` : '<span class="bb-valor">Valor a definir</span>';
  const carta = lay === 'carta' || lay === 'categorias';
  const num = lay === 'numerada' ? `<span class="bb-item-n" aria-hidden="true">${String(k + 1).padStart(2, '0')}</span>` : '';
  return `<li class="bb-item rv rv-d${(n % 3) + 1}" data-cat="${esc(i.categoria)}">${num}<span class="bb-item-ico" aria-hidden="true">${icone(i.icone)}</span>
          <div class="bb-item-corpo">
            <div class="bb-item-topo"><h3>${esc(i.nome)}</h3>${carta ? `<span class="bb-pontos" aria-hidden="true"></span>${dur}` : ''}</div>
            ${i.descricao ? `<p class="bb-item-desc">${esc(i.descricao)}</p>` : ''}
            <div class="bb-item-pe"><span class="bb-meta">${carta ? '' : dur}${valor}${etq}</span>${agendarItem(c, i, k)}</div>
          </div>
        </li>`;
}

/** Site oficial com a versão oficial: os serviços ativos e revisados da agenda de verdade, no formato do catálogo. */
function servicosDaAgenda(c) {
  const ativos = (c.demo().servicos || []).filter(s => s.ativo !== false && !s.revisar);
  const itens = ativos.map(s => ({ id: s.id, nome: s.nome, descricao: s.descricao || '', categoria: s.categoria || 'Serviços', icone: s.icone || 'tesoura', origem: 'barbearia' }));
  const categorias = [];
  for (const i of itens) if (!categorias.includes(i.categoria)) categorias.push(i.categoria);
  return { itens, categorias, dados: ativos };
}
function servicos(c, tom) {
  const real = c.agendaReal ? servicosDaAgenda(c) : null;
  const t = real ? { ...c.t.catalogo, itens: real.itens, categorias: real.categorias } : c.t.catalogo;
  const lay = c.bb.idt.servicos;
  const dados = real ? real.dados : exemplo.servicosDoSite(c.projeto);
  const cats = t.categorias.filter(cat => t.itens.some(i => i.categoria === cat));
  const comExemplo = t.itens.some(i => i.origem === 'exemplo');
  const agrupar = lay === 'categorias' && cats.length > 1;
  const filtro = !agrupar && cats.length > 1 && t.itens.length > 6
    ? `<div class="filtro rv" role="group" aria-label="Filtrar por categoria"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Todos</button>${cats.map(cat => `<button type="button" class="filtro-btn" aria-pressed="false" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>`
    : '';
  const lista = (pares) => `<ul class="bb-lista bb-l-${lay}">${pares.map(([i, k], n) => itemServico(c, i, k, n, dados[k], lay)).join('')}</ul>`;
  const pares = t.itens.map((i, k) => [i, k]);
  const corpo = agrupar
    ? `<div class="bb-grupos">${cats.map(cat => `<div class="bb-grupo" data-cat="${esc(cat)}"><h3 class="bb-grupo-tit rv">${esc(cat)}</h3>${lista(pares.filter(([i]) => i.categoria === cat))}</div>`).join('')}</div>`
    : lista(pares);
  const nota = real
    ? `<p class="bb-nota rv">${icone('info')}<span>Valores e horários podem mudar: o agendamento online mostra sempre os atuais.</span></p>`
    : c.agenda
    ? `<p class="bb-nota rv">${icone('info')}<span>Demonstração: as durações são estimadas e os valores ficam a definir pela barbearia.${comExemplo ? ' Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar.' : ''} No site oficial entram os serviços, os tempos e os preços da barbearia.</span></p>`
    : comExemplo ? `<p class="bb-nota rv">${icone('info')}<span>Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar. No site oficial entram os serviços reais da barbearia.</span></p>` : '';
  return `<section class="secao bb-servicos${comTom(c, tom)}" id="catalogo" aria-labelledby="cat-tit">
    <div class="wrap">
      ${P.cabeca(c, t, { id: 'cat-tit', texto: t.texto })}
      ${filtro}
      ${corpo}
      ${nota}
      <div class="acoes rv">${cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}</div>
    </div>
  </section>`;
}

/** Sobre, com os diferenciais (os benefícios do projeto) logo abaixo. */
function sobre(c, tom) {
  const t = c.t.sobre;
  const b = c.t.beneficios;
  const foto = c.bb.fotos.sobre;
  const difs = b.itens.length ? `<div class="bb-difs">
        ${b.titulo ? `<h3 class="bb-difs-tit rv">${esc(b.titulo)}</h3>` : ''}
        <ul class="bb-difs-lista n${b.itens.length}">${b.itens.map((x, i) => `<li class="rv rv-d${i + 1}"><span class="bb-dif-ico">${icone(x.icone)}</span><h4>${esc(x.titulo)}</h4><p>${esc(x.texto)}</p></li>`).join('')}</ul>
      </div>` : '';
  const texto = `${t.rotulo ? `<p class="rotulo rv">${esc(t.rotulo)}</p>` : ''}
          <h2 id="sobre-tit" class="rv">${esc(t.titulo)}</h2>
          <p class="bb-sobre-p rv">${esc(t.texto)}</p>
          ${t.destaque ? `<p class="bb-destaque rv">${esc(t.destaque)}</p>` : ''}`;
  if (foto) {
    return `<section class="secao bb-sobre${comTom(c, tom)}" id="sobre" aria-labelledby="sobre-tit">
    <div class="wrap">
      <div class="bb-sobre-grade">
        <figure class="bb-sobre-fig rv"><span class="bb-par" data-parallax="0.06">${P.img(c, foto, { sizes: '(min-width: 960px) 46vw, 100vw' })}</span>${foto.autor ? `<figcaption>Foto: ${esc(foto.autor)} · Google Maps</figcaption>` : ''}</figure>
        <div class="bb-sobre-txt">${texto}</div>
      </div>
      ${difs}
    </div>
  </section>`;
  }
  return `<section class="secao bb-sobre bb-sobre-sem-foto${comTom(c, tom)}" id="sobre" aria-labelledby="sobre-tit">
    <div class="wrap">
      <div class="bb-sobre-txt">${texto}</div>
      ${difs}
    </div>
  </section>`;
}

function galeria(c, tom) {
  const fotos = c.bb.fotos.galeria;
  if (fotos.length < 3) return '';
  // Projeto sem os textos da galeria (a IA não escolheu a seção, mas há fotos): título neutro
  const t = { rotulo: c.t.galeria.rotulo || 'Galeria', titulo: c.t.galeria.titulo || 'Fotos da barbearia' };
  const lay = c.bb.idt.galeria;
  const CAT = { corte: 'Cortes', ambiente: 'Ambiente' };
  const abas = fotos.filter(f => f.uso === 'corte').length >= 2 && fotos.filter(f => f.uso === 'ambiente').length >= 2;
  const filtro = abas
    ? '<div class="filtro rv" role="group" aria-label="Filtrar as fotos"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Todas</button><button type="button" class="filtro-btn" aria-pressed="false" data-cat="Cortes">Cortes</button><button type="button" class="filtro-btn" aria-pressed="false" data-cat="Ambiente">Ambiente</button></div>'
    : '';
  // Contemporânea: no celular, as fotos deslizam para o lado (sem revelação por item: as de fora da tela não apareceriam)
  const carrossel = lay === 'grade';
  const sizes = lay === 'editorial' ? '(min-width: 960px) 44vw, 100vw' : lay === 'justa' ? '(min-width: 960px) 25vw, 50vw' : carrossel ? '(min-width: 768px) 33vw, 78vw' : '(min-width: 960px) 33vw, 50vw';
  const itens = fotos.map((f, i) => `<li class="g-item${carrossel ? '' : ` rv rv-d${(i % 3) + 1}`}"${abas ? ` data-cat="${esc(CAT[f.uso] || '')}"` : ''}><button class="foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${P.img(c, f, { sizes })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button></li>`).join('');
  return `<section class="secao secao-galeria bb-galeria${comTom(c, tom)}" id="fotos" aria-labelledby="fotos-tit">
    <div class="wrap">
      ${P.cabeca(c, t, { id: 'fotos-tit' })}
      ${filtro}
      <ul class="galeria bb-gal-${lay}${carrossel ? ' galeria-carrossel rv' : ''}"${carrossel ? ' aria-label="Fotos (no celular, deslize para o lado)"' : ''}>${itens}</ul>
      ${c.creditos.length ? `<p class="creditos">Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
    </div>
  </section>`;
}

/**
 * Equipe, com a inicial no lugar da foto: na demonstração, os profissionais de exemplo (os mesmos do agendamento);
 * no site oficial, a equipe que a barbearia cadastrou na versão oficial.
 */
function equipe(c, tom) {
  const profs = c.demo().profissionais.filter(p => p.ativo !== false);
  if (!profs.length) return '';
  return `<section class="secao bb-equipe${comTom(c, tom)}" id="equipe" aria-labelledby="equipe-tit">
    <div class="wrap">
      ${P.cabeca(c, { rotulo: 'Equipe', titulo: 'Escolha quem vai te atender' }, { id: 'equipe-tit', texto: 'Agende com o profissional da sua preferência ou com o primeiro disponível.' })}
      <ul class="bb-equipe-lista">${profs.map((p, i) => `<li class="bb-prof rv rv-d${(i % 3) + 1}">
          <span class="bb-prof-av" aria-hidden="true">${esc(p.iniciais || p.nome.charAt(0))}</span>
          <h3>${esc(p.nome)}${p.exemplo ? ' <span class="etq etq-ex">exemplo</span>' : ''}</h3>
          ${(p.especialidades || []).length ? `<ul class="bb-prof-esp">${p.especialidades.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
          ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}
          <a class="btn btn-linha btn-sm bb-prof-agendar" href="${esc(`${c.urlAgendar}?profissional=${p.id}`)}"><span>${esc(`Agendar com ${p.nome}`)}</span>${icone('seta')}</a>
        </li>`).join('')}</ul>
      ${profs.some(p => p.exemplo) ? `<p class="bb-nota rv">${icone('info')}<span>Profissionais de exemplo, só para a demonstração. No site oficial entram a equipe da barbearia e os horários de cada um.</span></p>` : ''}
    </div>
  </section>`;
}

/** Agende online: os passos, os botões e os próximos horários livres (cada um já abre o agendamento). */
function agende(c, tom) {
  const db = c.demo();
  // Site oficial: sem a lista de horários (o arquivo é estático; o agendamento mostra os livres na hora)
  const px = c.agendaReal ? null : exemplo.proximosHorarios(db, { agora: c.agora, max: 8 });
  const quando = px ? (px.ehHoje ? 'hoje' : M.textoData(px.data)) : '';
  const passos = [['tesoura', 'Serviço e profissional'], ['calendario', 'Dia e horário livre'], ['check', 'Confirmação na hora, com código']];
  const horas = px ? `<div class="bb-horas rv rv-d2">
        <p class="bb-horas-tit">${icone('relogio')}<span>Próximos horários livres</span></p>
        <p class="bb-horas-sub">${esc(px.servico.nome)} · ${esc(M.textoDuracao(px.servico.duracao))} · ${esc(quando)}</p>
        <ul class="agende-horas">${px.horarios.map(ini => `<li><a href="${esc(`${c.urlAgendar}?servico=${px.servico.id}&data=${px.data}&hora=${M.hhmm(ini)}`)}" aria-label="${esc(`Agendar ${px.servico.nome} ${quando} às ${M.hhmm(ini)}`)}">${M.hhmm(ini)}</a></li>`).join('')}</ul>
        <p class="bb-nota">${icone('info')}<span>Horários de exemplo: a agenda desta demonstração tem atendimentos fictícios e nenhum horário é reservado de verdade.</span></p>
      </div>` : '';
  return `<section class="secao bb-agende${comTom(c, tom)}" id="${esc(c.idForm)}" aria-labelledby="agende-tit">
    <div class="wrap bb-agende-grade${horas ? '' : ' bb-agende-so'}">
      <div class="bb-agende-txt rv">
        <p class="rotulo">Agendamento online</p>
        <h2 id="agende-tit">Agende em poucos toques</h2>
        <p class="cab-texto">Escolha o serviço, o profissional, o dia e um horário livre. A confirmação aparece na hora, sem esperar resposta.</p>
        <ol class="bb-passos">${passos.map(([ico, txt]) => `<li><span class="bb-passo-ico" aria-hidden="true">${icone(ico)}</span><span>${esc(txt)}</span></li>`).join('')}</ol>
        <div class="acoes">${cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}<a class="btn btn-linha btn-lg" href="${esc(`${c.urlAgendar}#consultar`)}"><span>Consultar meu agendamento</span></a></div>
      </div>
      ${horas}
    </div>
  </section>`;
}

function final(c, v) {
  const t = c.t.final;
  const foto = v === 'foto' ? c.bb.fotos.final : null;
  return `<section class="secao final bb-final final-${foto ? 'foto' : 'cor'}" id="final" aria-labelledby="final-tit">
    ${foto ? `<div class="faixa-midia">${P.img(c, foto, { sizes: '100vw', alt: '' })}</div>` : ''}
    <div class="wrap estreito">
      <h2 id="final-tit" class="rv">${esc(t.titulo)}</h2>
      ${t.texto ? `<p class="rv">${esc(t.texto)}</p>` : ''}
      <div class="acoes centro rv">${cta(c, t.botao, 'btn btn-claro btn-lg')}${P.botaoMapa(c, 'btn btn-vidro btn-lg')}</div>
    </div>
  </section>`;
}

function rodape(c) {
  const ano = new Date(c.agora.getTime() - 3 * 3600000).getUTCFullYear();
  const mono = c.bb.mono;
  return `<footer class="rodape">
  <div class="wrap">
    <div class="rodape-in">
      <div class="rodape-marca"><a class="logo" href="#inicio"><span class="logo-marca bb-mono mono-n${Math.min(4, mono.length)}" aria-hidden="true">${esc(mono)}</span><span class="logo-nome">${esc(c.n)}</span></a><p>${esc(c.t.seo.descricao)}</p></div>
      <div><h2 class="rodape-tit">Contato</h2><p>${esc(c.endereco)}</p>${c.telefone ? `<p>${esc(c.telefone)}</p>` : ''}<p class="rodape-links">${c.agenda ? `<a href="${esc(c.urlAgendar)}">Agendar horário</a>` : ''}${c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : ''}${c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''}</p></div>
    </div>
    <div class="rodape-base">
      <p>© ${ano} ${esc(pj.comPonto(c.n))}${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>
      ${c.creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
    </div>
  </div>
</footer>`;
}

/** Barra fixa do celular: só o agendar (o WhatsApp fica em Dúvidas e Contato). */
const barra = (c) => (c.agenda ? `<div class="barra-agendar" id="barra-agendar"><a class="btn btn-cor" href="${esc(c.urlAgendar)}">${icone('calendario')}<span>${esc(c.t.abertura.cta)}</span></a></div>` : '');

// ─── Página ───────────────────────────────────────────────────────────────────
/** Seções na ordem do projeto: os benefícios entram no Sobre; "Como funciona" sai (o Agende mostra os passos). */
function blocosDe(c) {
  const t = c.t;
  const blocos = [];
  const agendeOuForm = (s) => (c.agenda ? [{ tipo: 'equipe', id: 'equipe', nav: 'Equipe' }, { tipo: 'agende' }] : [{ tipo: 'formulario', variante: s.variante, fixo: 'alt' }]);
  for (const s of c.secoes) {
    if (s.tipo === 'catalogo') blocos.push({ tipo: 'servicos', id: 'catalogo', nav: t.catalogo.rotulo || c.seg.catalogo });
    else if (s.tipo === 'sobre') blocos.push({ tipo: 'sobre', id: 'sobre', nav: 'Sobre' });
    else if (s.tipo === 'galeria' && c.bb.fotos.galeria.length >= 3) blocos.push({ tipo: 'galeria', id: 'fotos', nav: 'Fotos' });
    else if (s.tipo === 'perguntas') blocos.push({ tipo: 'perguntas', id: 'duvidas' });
    else if (s.tipo === 'formulario') blocos.push(...agendeOuForm(s));
    else if (s.tipo === 'localizacao') blocos.push({ tipo: 'localizacao', id: 'contato', nav: 'Contato', variante: s.variante });
    else if (s.tipo === 'final') blocos.push({ tipo: 'final', variante: s.variante, fixo: 'final' });
  }
  if (!blocos.some(b => b.tipo === 'agende' || b.tipo === 'formulario')) {
    const i = blocos.findIndex(b => b.tipo === 'localizacao' || b.tipo === 'final');
    blocos.splice(i < 0 ? blocos.length : i, 0, ...agendeOuForm({ variante: 'cartao' }));
  }
  if (c.secoes.some(s => s.tipo === 'provas')) blocos.unshift({ tipo: 'provas', fixo: 'faixa' });
  // Ritmo de fundos: a seção invertida (agende; na paleta escura, também o Sobre) e as outras alternando
  const inverter = c.bb.invBase === 'claro' ? ['sobre', 'agende'] : ['agende'];
  let ultimo = 'alt';
  for (const b of blocos) {
    if (b.fixo) { b.tom = b.fixo; continue; }
    if (inverter.includes(b.tipo)) { b.tom = 'inv'; continue; }
    b.tom = ultimo === 'base' ? 'alt' : 'base';
    ultimo = b.tom;
  }
  return blocos;
}

function pagina(lead, opts = {}) {
  const c = P.contexto(lead, opts);
  const id = identidadeDe(c.d);
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  let comp = composicaoDe(c);
  const comGaleria = c.tem('galeria');
  let fotos = fotosDoSite(c, comp, { comGaleria });
  if (comp === 'mosaico' && fotos.hero.length < 2) { comp = 'recorte'; fotos = fotosDoSite(c, comp, { comGaleria }); }
  c.bb = { id, idt: IDENTIDADES[id], mono: monograma(c.n), comp, fotos, invBase: cores.base === 'escuro' ? 'claro' : 'escuro' };
  const t = c.t;
  const blocos = blocosDe(c);
  const RENDER = {
    provas: () => provas(c),
    servicos: (b) => servicos(c, b.tom),
    sobre: (b) => sobre(c, b.tom),
    galeria: (b) => galeria(c, b.tom),
    equipe: (b) => equipe(c, b.tom),
    agende: (b) => agende(c, b.tom),
    perguntas: (b) => P.perguntas(c, tomDe(c, b.tom)),
    formulario: (b) => P.formulario(c, b.variante),
    localizacao: (b) => P.localizacao(c, b.variante, tomDe(c, b.tom)),
    final: (b) => final(c, b.variante)
  };
  const secoes = blocos.map(b => RENDER[b.tipo](b)).filter(Boolean).join('\n  ');
  const links = blocos.filter(b => b.nav).map(b => [`#${b.id}`, b.nav]);
  const { preload } = temas.fontesDoPar(c.d.fontes, '');
  const tamanhos = { cena: '100vw', recorte: '(min-width: 960px) 50vw, 100vw', editorial: '(min-width: 1240px) 1200px, 100vw', mosaico: '(min-width: 960px) 32vw, 62vw' };
  const capaPreload = c.capa && comp !== 'marca'
    ? `<link rel="preload" as="image" href="${esc(c.r.foto(c.capa.k, 800))}" imagesrcset="${LARGURAS.map(w => `${esc(c.r.foto(c.capa.k, w))} ${w}w`).join(', ')}" imagesizes="${tamanhos[comp]}" fetchpriority="high">`
    : '';
  const url = c.base && !c.oficial ? `${c.base}/p/${c.pv.slug}` : '';
  const ogImg = c.base && !c.oficial && c.capa ? `${c.base}/p/${c.pv.slug}/foto/${c.capa.k}/1200` : '';
  const classes = ['bb', `id-${id}`, `comp-${comp}`, `cantos-${c.d.cantos}`, `base-${cores.base}`, `par-${c.d.fontes}`, `ab-${c.d.abertura}`, c.agenda ? 'com-agenda' : ''].filter(Boolean).join(' ');
  const cssBb = c.r.bb || require('../agenda/paginas').rota('barbearia.css');
  // Lightbox: a galeria das barbearias (sem as fotos repetidas)
  const janelas = P.janelas({ ...c, galeria: fotos.galeria, tem: (tipo) => (tipo === 'galeria' ? blocos.some(b => b.tipo === 'galeria') : c.tem(tipo)) });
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
<link rel="stylesheet" href="${esc(cssBb)}">
<script src="${esc(c.r.js)}" defer></script>
</head>
<body data-modo="${c.oficial ? 'oficial' : 'demo'}" data-nome="${esc(c.n)}"${c.oficial && c.wa ? ` data-wa="${esc(c.wa)}"` : ''}${c.oficial ? '' : ` data-previa="${esc(c.pv.slug || '')}"`}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
${P.faixaGbl(c)}
${topo(c, links, comp === 'cena')}
<main id="conteudo">
  ${abertura(c)}
  ${secoes}
</main>
${rodape(c)}
${c.agenda ? `${barra(c)}\n` : ''}${janelas}
</body>
</html>`;
}

/** CSS próprio da barbearia no tema de cada site (/p/<código>/estilo.css e tema.css do .zip): as cores da seção invertida. */
function cssTema(lead) {
  const d = lead.previa.projeto.direcao;
  return `.bb-inv{${temas.cssCores(temas.coresInvertidas(d.paleta, d.corMarca))}}\n`;
}

module.exports = { pagina, cssTema, identidadeDe, classeTitulo, monograma, fotosDoSite, distancia, QUASE_IGUAIS, composicaoDe, IDENTIDADES };
