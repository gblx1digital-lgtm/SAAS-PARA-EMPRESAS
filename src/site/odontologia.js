/**
 * Site da odontologia (só este nicho: as barbearias ficam em src/site/barbearia.js e os outros em src/site/pagina.js).
 *
 * Usa o mesmo projeto da IA (textos, fotos, paleta, fontes, abertura e cantos), com um visual próprio:
 * - IDENTIDADE: sete linguagens (sofisticada, moderna, familiar, especializada, multidisciplinar, alto padrão e infantil),
 *   pelo começo de direcao.estilo ou, sem ela, pelo nome do consultório e pelo par de fontes. A identidade muda o desenho
 *   dos tratamentos, a forma das fotos, as transições entre seções, os botões e o movimento; paleta, fontes, abertura e
 *   cantos continuam vindo da IA;
 * - VARIAÇÃO por clínica (pelo código do lead, sempre a mesma): a composição da abertura, a ordem das seções principais,
 *   o lado da foto e os ornamentos. Duas clínicas da mesma identidade não ficam iguais;
 * - FOTOS em toda clínica: as do Google quando são boas; senão, imagens ilustrativas licenciadas (src/site/ilustrativas.js),
 *   sempre com o selo "Imagem ilustrativa", nunca no lugar do dentista, da equipe ou da estrutura e nunca como resultado
 *   de tratamento. Sem o banco de imagens (catálogo inválido), a abertura volta ao "painel" sem foto;
 * - abertura com o cartão dos próximos horários (miniAgenda) sobre a foto e o "Agendar avaliação" em destaque;
 * - tratamentos em vitrine com foto, ícone e categorias: "Conhecer" abre uma janela com o texto educativo da biblioteca
 *   (src/site/odontologia-tratamentos.js) e "Agendar" abre o agendamento com o atendimento já escolhido (?servico=s1...);
 * - "Para cada momento" (#experiencia): situações comuns (dor, receio, dúvidas, pouco tempo, criança) e como começar,
 *   com textos de orientação do repertório (src/site/odontologia-textos.js), sem promessa;
 * - o profissional: com o nome de um dentista na empresa, um bloco tipográfico (nome, "Dentista", o CRO no oficial), sem
 *   foto inventada nem círculo de iniciais; numa clínica, a equipe em placas (na demonstração, os de exemplo, marcados);
 * - "Sua primeira consulta", dúvidas em duas colunas, localização com o mapa ilustrado (o do Google só no clique),
 *   chamada final com foto e a barra "Agendar avaliação" no celular.
 *
 * O WhatsApp fica só para dúvidas (Dúvidas e Contato). Sem avaliações, notas ou depoimentos. Sem estilo nem script em linha.
 * CSS em src/site/odontologia.css (tudo dentro de html.od).
 *
 * ESTRUTURA PRÓPRIA (projeto.arte, src/site/odontologia-estrutura.js): as prévias novas guardam a estrutura escolhida
 * para a clínica (a composição da abertura, a ordem das seções e o módulo de cada uma). A página segue essa estrutura,
 * com os módulos novos (tratamentos em abas ou carrossel, clínica em faixa ou manifesto, "Para cada momento" em lista,
 * final dividido ou em cartão e a faixa de agendamento) e confere o conteúdo de verdade: um módulo que o site oficial
 * não consegue montar (menos tratamentos, foto que mudou) volta ao desenho de sempre. Sem projeto.arte (as prévias
 * feitas antes), a página é exatamente a de sempre.
 *
 * Site oficial (.zip, com a versão oficial ativada): o responsável técnico e o CRO informados pela GBL (opts.consultorio)
 * no rodapé, nos selos e na seção do profissional; a equipe com o CRO de cada dentista; nenhum tratamento de exemplo
 * (só os do perfil do Google e os que o consultório ligou na agenda) e "Agendar" só nos atendimentos ativos.
 */
const P = require('./pagina');
const pj = require('./projeto');
const temas = require('./temas');
const bb = require('./barbearia');
const T = require('./odontologia-tratamentos');
const TX = require('./odontologia-textos');
const il = require('./ilustrativas');
const E = require('./odontologia-estrutura');
const M = require('../agenda/motor');
const exemplo = require('../agenda/exemplo');

const { icone } = T;
const { esc, LARGURAS } = P;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ─── Identidades ──────────────────────────────────────────────────────────────
// tratamentos: desenho da vitrine; forma: recorte das fotos e transição das seções (o CSS faz o resto, por
// html.id-<identidade> e forma-<forma>); comps: composições da abertura com foto ilustrativa (a clínica pega uma das
// duas, pela variação); ordens: as duas ordens possíveis das seções principais
const IDENTIDADES = {
  sofisticada: { nome: 'estética sofisticada', tratamentos: 'lista', forma: 'arco', comps: ['arco', 'editorial'],
    ordens: [['sobre', 'tratamentos', 'experiencia'], ['tratamentos', 'sobre', 'experiencia']] },
  moderna: { nome: 'moderna', tratamentos: 'cartoes', forma: 'canto', comps: ['dividida', 'imersiva'],
    ordens: [['tratamentos', 'sobre', 'experiencia'], ['tratamentos', 'experiencia', 'sobre']] },
  familiar: { nome: 'familiar e acolhedora', tratamentos: 'cartoes', forma: 'organica', comps: ['organica', 'dividida'],
    ordens: [['tratamentos', 'experiencia', 'sobre'], ['experiencia', 'tratamentos', 'sobre']] },
  especializada: { nome: 'especializada', tratamentos: 'destaque', forma: 'canto', comps: ['editorial', 'dividida'],
    ordens: [['tratamentos', 'sobre', 'experiencia'], ['tratamentos', 'experiencia', 'sobre']] },
  multidisciplinar: { nome: 'multidisciplinar', tratamentos: 'cartoes', forma: 'canto', comps: ['mosaico', 'editorial'],
    ordens: [['tratamentos', 'experiencia', 'sobre'], ['tratamentos', 'sobre', 'experiencia']] },
  altopadrao: { nome: 'alto padrão', tratamentos: 'lista', forma: 'reta', comps: ['imersiva', 'arco'],
    ordens: [['sobre', 'tratamentos', 'experiencia'], ['tratamentos', 'sobre', 'experiencia']] },
  infantil: { nome: 'infantil', tratamentos: 'cartoes', forma: 'organica', comps: ['organica', 'dividida'],
    ordens: [['experiencia', 'tratamentos', 'sobre'], ['tratamentos', 'experiencia', 'sobre']] }
};
// Outras palavras que a IA (ou o projeto padrão) usa para o estilo
const APELIDOS = {
  estetica: 'sofisticada', sofisticado: 'sofisticada', elegante: 'sofisticada', delicada: 'sofisticada', delicado: 'sofisticada',
  moderno: 'moderna', contemporanea: 'moderna', contemporaneo: 'moderna', tecnologica: 'moderna', tecnologico: 'moderna',
  acolhedora: 'familiar', acolhedor: 'familiar', familia: 'familiar', aconchegante: 'familiar',
  especializado: 'especializada', especialista: 'especializada', tecnica: 'especializada', tecnico: 'especializada',
  multi: 'multidisciplinar', completa: 'multidisciplinar', integrada: 'multidisciplinar',
  alto: 'altopadrao', premium: 'altopadrao', luxo: 'altopadrao', luxuosa: 'altopadrao', exclusiva: 'altopadrao', exclusivo: 'altopadrao',
  kids: 'infantil', crianca: 'infantil', criancas: 'infantil', odontopediatria: 'infantil', pediatrica: 'infantil'
};
const PELA_FONTE = { sofisticado: 'sofisticada', contemporaneo: 'moderna', clinico: 'moderna', classico: 'especializada', acolhedor: 'familiar', editorial: 'familiar', infantil: 'infantil' };

/**
 * Identidade do consultório: a primeira das 3 primeiras palavras do estilo que for uma identidade; senão, pelo nome
 * ("Kids" → infantil, "Ortodontia" → especializada...) e, por fim, pelo par de fontes.
 */
function identidadeDe(d, lead) {
  const palavras = (semAcento(d && d.estilo).match(/[a-z]+/g) || []).slice(0, 3);
  for (const p of palavras) {
    if (IDENTIDADES[p]) return p;
    if (APELIDOS[p]) return APELIDOS[p];
  }
  const nome = semAcento(lead && lead.name);
  if (/kids|crianc|infantil|odontopediat|baby|bebe/.test(nome)) return 'infantil';
  if (/ortodon|\borto\b|implant|endodon/.test(nome)) return 'especializada';
  if (/integrad|multi/.test(nome)) return 'multidisciplinar';
  if (/estetic|harmoniz|lentes/.test(nome)) return 'sofisticada';
  return PELA_FONTE[d && d.fontes] || 'moderna';
}

/**
 * Variação da clínica dentro da identidade (determinística, pelo código do lead): a ordem das duas composições da
 * abertura com foto ilustrativa, a ordem das seções principais, o lado da foto (espelho) e os ornamentos (a, b ou c).
 */
function variacaoDe(chave, id) {
  const idt = IDENTIDADES[id] || IDENTIDADES.moderna;
  const h = il.pontuacao(String(chave || ''), 'variacao', id);
  return {
    comps: h & 1 ? [idt.comps[1], idt.comps[0]] : [...idt.comps],
    ordem: idt.ordens[(h >>> 1) & 1],
    espelho: Boolean((h >>> 2) & 1),
    mc: ['a', 'b', 'c'][(h >>> 3) % 3]
  };
}

// Palavras que não entram no monograma do logo (o nicho, títulos, artigos e preposições)
const FORA_DO_MONOGRAMA = new Set(('odontologia odontologica odontologico odonto odontoclinica clinica clinicas consultorio consultorios dental ' +
  'dentista dentistas dr dra doutor doutora centro instituto espaco studio estudio saude oral bucal de da do das dos e o a os as em ltda me ' +
  'eireli cia the and by').split(' '));

/** Composição da abertura com as fotos do Google: a escolha da IA; sem foto boa, o painel (o banco decide depois). */
function composicaoDe(c) {
  const ab = c.d.abertura;
  if (!c.capa || ab === 'tipografica') return 'painel';
  if (ab === 'imersiva') return 'imersiva';
  if (ab === 'editorial') return 'editorial';
  if (ab === 'mosaico') return 'mosaico';
  return 'dividida';
}
// sizes das fotos da abertura (o preload usa o mesmo)
const TAMANHOS = {
  imersiva: '100vw',
  dividida: '(min-width: 960px) 50vw, 100vw',
  arco: '(min-width: 960px) 40vw, 100vw',
  organica: '(min-width: 960px) 44vw, 100vw',
  editorial: '(min-width: 1600px) 1400px, (min-width: 1280px) 1280px, 100vw',
  mosaico: '(min-width: 960px) 32vw, 62vw'
};
// Estrutura própria: a imersiva no celular e no tablet em pé recorta a foto deitada pela altura (90% da tela), e o
// navegador precisa saber disso para escolher um arquivo que não fique esticado (as prévias antigas seguem com 100vw)
const TAMANHO_IMERSIVA_ARTE = '(min-aspect-ratio: 4/3) 100vw, 135vh';
// Estrutura própria: a foto deitada recortada numa caixa alta precisa de um arquivo mais largo que a caixa (a altura da
// caixa vezes 1,5): a dividida no computador, a foto grande do mosaico e as fotos das seções (as prévias antigas seguem
// com os tamanhos de sempre)
const TAMANHOS_ARTE = {
  imersiva: TAMANHO_IMERSIVA_ARTE,
  dividida: '(min-width: 960px) 72vw, 100vw',
  mosaico: '(min-width: 960px) 54vw, 62vw',
  sobre: '(min-width: 960px) 78vw, 100vw',
  manifesto: '(min-width: 960px) 66vw, 100vw',
  experiencia: '(min-width: 960px) 76vw, 100vw',
  abas: '(min-width: 960px) 52vw, 100vw',
  finalDividido: '(min-width: 960px) 70vw, 100vw',
  final: '(min-aspect-ratio: 4/3) 100vw, 125vh'
};
const tamanhoDaCapa = (c, comp) => (c.od.arte && TAMANHOS_ARTE[comp] ? TAMANHOS_ARTE[comp] : TAMANHOS[comp]);
/** sizes de uma foto de seção: o de sempre, ou o da estrutura própria. */
const tamanhoDe = (c, lugar, antigo) => (c.od.arte ? TAMANHOS_ARTE[lugar] : antigo);

// ─── Peças ────────────────────────────────────────────────────────────────────
// Sem agendamento online (site exportado sem a versão oficial ativa), o botão leva ao contato
const destino = (c) => c.urlAgendar || '#contato';
const cta = (c, texto, cls) => `<a class="${cls}" href="${esc(destino(c))}"><span>${esc(texto || c.t.abertura.cta)}</span>${icone('seta')}</a>`;
const tomDe = (c, tom) => (tom === 'alt' ? 'secao-alt' : tom === 'inv' ? `od-inv od-inv-${c.od.invBase}` : '');
const comTom = (c, tom) => { const t = tomDe(c, tom); return t ? ` ${t}` : ''; };
const nota = (html, cls = '') => `<p class="od-nota${cls ? ` ${cls}` : ''}">${icone('info')}<span>${html}</span></p>`;
const agendarDe = (c, extra = '') => (c.agenda ? `${c.urlAgendar}${extra}` : '#contato');
const FOCO = { centro: 'foco-centro', topo: 'foco-topo', baixo: 'foco-baixo', esquerda: 'foco-esquerda', direita: 'foco-direita' };

/** Foto do banco de imagens ilustrativas? (as do Google não têm a lista de arquivos) */
const ehBanco = (f) => Boolean(f && f.arquivos);
/**
 * Foto autorizada pelo consultório (retrato ou consultório, enviada na ficha da GBL: src/agenda/fotos-consultorio.js)?
 * Só existe no site oficial (.zip) e não leva selo: é do próprio consultório.
 */
const ehAut = (f) => Boolean(f && f.aut);
const LARGURAS_AUT = [480, 800, 1200];
/**
 * srcset de uma foto autorizada: o preparo nunca aumenta a foto, então o arquivo de uma largura maior que a foto tem a
 * largura dela (e os seguintes seriam iguais: ficam de fora).
 */
function srcsetAut(c, f) {
  const lista = [];
  for (const w of LARGURAS_AUT) {
    const real = Math.min(w, f.w);
    lista.push(`${esc(c.r.odFoto(f.id, w))} ${real}w`);
    if (real < w) break;
  }
  return lista.join(', ');
}
function imgAut(c, f, { sizes = '100vw', cls = '', eager = false, alt } = {}) {
  return `<img${cls ? ` class="${cls}"` : ''} src="${esc(c.r.odFoto(f.id, 800))}" srcset="${srcsetAut(c, f)}" sizes="${esc(sizes)}" width="800" height="${Math.round(800 * f.h / f.w)}" alt="${esc(alt == null ? f.alt : alt)}" data-autorizada="${esc(f.id)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="${eager ? 'sync' : 'async'}">`;
}
/** <img> de uma foto da página: do Google (P.img), do banco (il.img, sempre dentro de uma moldura com o selo) ou autorizada. */
const imagem = (c, f, opts = {}) => (ehBanco(f) ? il.img(c.r, f, opts) : ehAut(f) ? imgAut(c, f, opts) : P.img(c, f, opts));
const focoDe = (c, f) => (ehBanco(f) ? FOCO[f.foco] : ehAut(f) ? (f.tipo === 'retrato' ? 'foco-topo' : 'foco-centro') : FOCO[c.d.foco]) || 'foco-centro';
const imgDentro = (c, f, opts) => `<span class="od-foto-in">${imagem(c, f, opts)}</span>`;
/** Selo "Imagem ilustrativa" de uma foto do banco (nada nas fotos reais). */
const seloDe = (f, cls = '') => (ehBanco(f) ? il.selo(cls) : '');
/** Ornamento desenhado (filetes e uma onda): no bloco do profissional e nas placas da equipe. */
const ORNAMENTO = '<svg class="od-orn" viewBox="0 0 160 16" aria-hidden="true" focusable="false"><path d="M0 8H60M100 8H160"/><path d="M68 8c4-6 8-6 12 0s8 6 12 0"/></svg>';

/** Horário do consultório para o "Aberto agora" do navegador (pelo horário que o site mostra, no fuso da UF). */
function funcionamentoDoSite(c) {
  const g = exemplo.funcionamentoDoGoogle(c.horario.map(h => `${h.dia}: ${h.horas}`));
  if (g.exemplo) return null;
  const fuso = M.fusoDaUF(c.l.uf);
  const ano = Number(M.agoraNoFuso(fuso, c.agora).data.slice(0, 4));
  const feriados = [...M.feriadosNacionais(ano), ...M.feriadosNacionais(ano + 1)].map(f => f.data);
  return { faixas: g.funcionamento, fuso, feriados };
}

/** Próximos horários livres da avaliação (demonstração; o site oficial é estático e não lista horários). */
function proximos(c, max) {
  if (!c.agenda || c.agendaReal) return null;
  return exemplo.proximosHorarios(c.demo(), { agora: c.agora, max });
}
const quandoDe = (px) => (px.ehHoje ? 'hoje' : M.textoData(px.data));
const linkHora = (c, px, ini) => `${c.urlAgendar}?servico=${px.servico.id}&data=${px.data}&hora=${M.hhmm(ini)}`;
const linksDeHora = (c, px) => px.horarios.map(ini => `<li><a href="${esc(linkHora(c, px, ini))}" aria-label="${esc(`Agendar ${px.servico.nome} ${quandoDe(px)} às ${M.hhmm(ini)}`)}">${M.hhmm(ini)}</a></li>`).join('');

// ─── Topo ─────────────────────────────────────────────────────────────────────
function topo(c, links, transparente) {
  const mono = c.od.mono;
  return `<header class="topo od-topo ${transparente ? 'topo-transparente' : 'topo-solido'}" id="topo">
  <div class="wrap topo-in">
    <a class="logo${c.n.length > 26 ? ' logo-longo' : c.n.length > 17 ? ' logo-medio' : ''}" href="#inicio" aria-label="${esc(c.n)}, início">${logoMono(mono)}<span class="logo-nome">${esc(c.n)}</span></a>
    <nav class="nav" id="nav" aria-label="Menu principal" data-espiao>
      <ul>${links.map(([href, txt]) => `<li><a href="${esc(href)}">${esc(txt)}</a></li>`).join('')}</ul>
      ${cta(c, c.t.abertura.cta, 'btn btn-cor btn-sm nav-cta')}
      ${c.telefone ? `<p class="od-nav-contato">${icone('telefone')}<span>${esc(c.telefone)}</span></p>` : ''}
    </nav>
    <button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="nav" aria-label="Abrir menu">${icone('menu', 'ico i-abrir')}${icone('fechar', 'ico i-fechar')}</button>
  </div>
</header>`;
}

// ─── Abertura ─────────────────────────────────────────────────────────────────
function selos(c) {
  const itens = [];
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
  if (lugar) itens.push(`<li>${icone('local')}<span>${esc(lugar)}</span></li>`);
  if (c.agenda) itens.push(`<li>${icone('calendario')}<span>Agendamento online</span></li>`);
  if (c.rt) itens.push(`<li>${icone('escudo')}<span>${esc(c.rt.cro)}</span></li>`);
  // "Aberto agora" / "Abre às...": o navegador calcula na hora (o arquivo pode ser estático); sem JS, não aparece
  const f = funcionamentoDoSite(c);
  if (f) itens.push(`<li class="od-aberto" hidden data-funcionamento="${esc(JSON.stringify(f.faixas))}" data-fuso="${esc(f.fuso)}" data-feriados="${esc(f.feriados.join(','))}">${icone('relogio')}<span></span></li>`);
  return itens.length ? `<ul class="od-selos">${itens.join('')}</ul>` : '';
}

/**
 * Título da abertura palavra por palavra (cada uma entra com um pequeno atraso, só pelo CSS): o primeiro *trecho*
 * vira <em>, como em P.comDestaque; os outros asteriscos somem.
 */
function palavras(titulo) {
  let n = 0;
  const marcar = (txt) => String(txt).split(/(\s+)/).map(p => (!p || /^\s+$/.test(p) ? p : `<span class="od-p od-w${Math.min(12, ++n)}">${esc(p)}</span>`)).join('');
  const s = String(titulo || '');
  const m = /\*([^*]{1,60})\*/.exec(s);
  if (!m) return marcar(s.replace(/\*/g, ''));
  return `${marcar(s.slice(0, m.index).replace(/\*/g, ''))}<em>${marcar(m[1])}</em>${marcar(s.slice(m.index + m[0].length).replace(/\*/g, ''))}`;
}

function textoDaAbertura(c, { claro = false, linha = false } = {}) {
  const t = c.t.abertura;
  const rotulo = t.rotulo ? `<p class="rotulo hero-rotulo">${esc(t.rotulo)}</p>` : '';
  const titulo = `<h1 id="hero-tit" class="hero-tit od-palavras ${bb.classeTitulo(t.titulo)}">${palavras(t.titulo)}</h1>`;
  const sub = `<p class="hero-sub">${esc(t.subtitulo)}</p>`;
  const [ancora, rotuloAncora] = c.vitrine.length ? ['#catalogo', 'Conhecer tratamentos'] : ['#sobre', 'Conhecer o consultório'];
  const acoes = `<div class="acoes">${cta(c, t.cta, `btn ${claro ? 'btn-claro' : 'btn-cor'} btn-lg`)}<a class="btn ${claro ? 'btn-vidro' : 'btn-linha'} btn-lg" href="${ancora}"><span>${rotuloAncora}</span></a></div>`;
  if (linha) return `<div class="hero-txt od-ed-txt"><div class="od-ed-cab">${rotulo}${titulo}</div><div class="hero-linha">${sub}${acoes}</div>${selos(c)}</div>`;
  return `<div class="hero-txt">${rotulo}${titulo}${sub}${acoes}${selos(c)}</div>`;
}

/**
 * Cartão dos próximos horários sobre a foto da abertura: na demonstração, até 3 horários livres de exemplo (cada um
 * abre o agendamento já no horário) e "Ver todos os horários"; no site oficial com agenda, o convite para agendar;
 * sem agendamento online, nada.
 */
function miniAgenda(c, onde) {
  if (!c.agenda) return '';
  const px = proximos(c, 3);
  if (px && px.horarios.length) {
    return `<div class="od-mini od-mini-${onde}">
        <p class="od-mini-tit">${icone('relogio')}<span>${esc(TX.MINI.titulo)}</span><span class="etq etq-ex">exemplo</span></p>
        <p class="od-mini-sub">${esc(px.servico.nome)} · ${esc(quandoDe(px))}</p>
        <ul class="od-mini-horas">${linksDeHora(c, px)}</ul>
        <a class="od-mini-todos" href="${esc(c.urlAgendar)}"><span>${esc(TX.MINI.todos)}</span>${icone('seta')}</a>
      </div>`;
  }
  return `<div class="od-mini od-mini-convite od-mini-${onde}">
        <p class="od-mini-tit">${icone('calendario')}<span>${esc(TX.MINI.conviteTitulo)}</span></p>
        <p class="od-mini-sub">${esc(TX.MINI.conviteTexto)}</p>
        <a class="od-mini-todos" href="${esc(c.urlAgendar)}"><span>${esc(TX.MINI.conviteBotao)}</span>${icone('seta')}</a>
      </div>`;
}

/**
 * Abertura sem foto nenhuma (só quando o banco de imagens falta): o cartão do consultório (monograma, nome e lugar) e o
 * cartão dos próximos horários livres, sobre formas suaves nas cores da marca.
 */
function cartoesDoPainel(c) {
  const p = c.od.pessoa;
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(' · ');
  const marca = `<div class="od-cm" aria-hidden="true">
        <span class="od-cm-mono">${esc(c.od.mono)}</span>
        <span class="od-cm-nome">${esc(p ? p.completo : c.n)}</span>
        <span class="od-cm-cat">${esc(p ? 'Dentista' : 'Odontologia')}${lugar ? ` · ${esc(lugar)}` : ''}</span>
      </div>`;
  const px = proximos(c, 4);
  let horas;
  if (px && px.horarios.length) {
    horas = `<div class="od-ch">
        <p class="od-ch-tit">${icone('relogio')}<span>Próximos horários</span></p>
        <p class="od-ch-sub">${esc(px.servico.nome)} · ${esc(quandoDe(px))}</p>
        <ul class="od-ch-lista">${linksDeHora(c, px)}</ul>
        <p class="od-ch-nota">Horários de exemplo da demonstração</p>
      </div>`;
  } else if (c.agenda) {
    horas = `<div class="od-ch">
        <p class="od-ch-tit">${icone('calendario')}<span>Agendamento online</span></p>
        <p class="od-ch-sub">Escolha o atendimento, o dia e um horário livre.</p>
        <a class="btn btn-cor btn-sm od-ch-btn" href="${esc(c.urlAgendar)}"><span>Ver horários livres</span>${icone('seta')}</a>
      </div>`;
  } else {
    horas = '';
  }
  return `<div class="od-painel${horas ? '' : ' od-painel-so'}">${marca}${horas}</div>`;
}

function abertura(c) {
  const { comp, capa } = c.od;
  const banco = ehBanco(capa);
  const foco = focoDe(c, capa);
  const extras = c.od.extrasTopo;
  if (comp === 'imersiva') {
    const veu = banco ? ` od-veu-${capa.veu}` : ehAut(capa) ? ` od-veu-${veuDe(capa.luz)}` : '';
    return `<section class="hero hero-imersiva od-imersiva${veu}" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia">${imagem(c, capa, { cls: `hero-img ${foco}`, eager: true, sizes: tamanhoDaCapa(c, 'imersiva') })}</div>
    ${banco ? il.selo('od-aviso-topo') : ''}
    <div class="wrap hero-in">${textoDaAbertura(c, { claro: true })}${miniAgenda(c, 'imersiva')}</div>
  </section>`;
  }
  if (comp === 'dividida' || comp === 'arco' || comp === 'organica') {
    // Recorte da foto: o da composição (arco e orgânica) ou, na dividida, o da identidade (na estrutura própria, a
    // dividida é sempre a reta: o arco e a orgânica são escolhas à parte)
    const recorte = comp !== 'dividida' ? comp : c.od.arte ? 'reto' : ['arco', 'organica'].includes(c.od.idt.forma) ? c.od.idt.forma : 'reto';
    const bolhas = recorte === 'organica' ? '<div class="hero-deco od-bolhas" aria-hidden="true"><span class="b1"></span><span class="b2"></span><span class="b3"></span></div>' : '';
    const mini = miniAgenda(c, 'capa');
    // Retrato autorizado na abertura (só no site oficial): no celular, a moldura fica em pé para o rosto não ser cortado
    const retrato = ehAut(capa) && capa.tipo === 'retrato' ? ' od-capa-retrato' : '';
    return `<section class="hero od-dividida od-recorte-${recorte}${retrato}${mini ? ' com-mini' : ''}" id="inicio" aria-labelledby="hero-tit">
    ${bolhas}<div class="od-dividida-grade">
      <figure class="hero-foto od-capa${banco ? ' od-ilus' : ''}">${imgDentro(c, capa, { cls: foco, eager: true, sizes: tamanhoDaCapa(c, comp) })}${seloDe(capa)}${mini}</figure>
      <div class="od-dividida-txt">${textoDaAbertura(c)}</div>
    </div>
  </section>`;
  }
  if (comp === 'editorial') {
    const extra = !banco ? extras[0] : null;
    const mini = miniAgenda(c, 'editorial');
    return `<section class="hero od-editorial${mini ? ' com-mini' : ''}" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap">
      ${textoDaAbertura(c, { linha: true })}
      <figure class="hero-foto od-ed-foto${banco ? ' od-ilus' : ''}">${imgDentro(c, capa, { cls: foco, eager: true, sizes: TAMANHOS.editorial })}${extra ? `<span class="od-ed-mini">${P.img(c, extra, { sizes: '(min-width: 768px) 300px, 1px' })}</span>` : ''}${seloDe(capa)}${mini}</figure>
    </div>
  </section>`;
  }
  if (comp === 'mosaico') {
    return `<section class="hero od-mosaico" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap od-mosaico-in">
      ${textoDaAbertura(c)}
      <div class="od-colagem${banco ? ' od-ilus' : ''}">
        <figure class="od-c1">${imagem(c, capa, { cls: foco, eager: true, sizes: tamanhoDaCapa(c, 'mosaico') })}</figure>
        ${extras.map((f, i) => `<figure class="od-c${i + 2}">${imagem(c, f, { cls: focoDe(c, f), sizes: '(min-width: 960px) 24vw, 46vw' })}</figure>`).join('')}
        ${banco ? il.selo('', { plural: true }) : ''}${miniAgenda(c, 'colagem')}
      </div>
    </div>
  </section>`;
  }
  // Painel: sem foto nenhuma (reserva para quando o banco de imagens falta)
  return `<section class="hero od-painel-hero" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-deco od-formas" aria-hidden="true"><span class="f1"></span><span class="f2"></span><span class="f3"></span></div>
    <div class="wrap od-painel-grade">
      ${textoDaAbertura(c)}
      ${cartoesDoPainel(c)}
    </div>
  </section>`;
}

// ─── Tratamentos ──────────────────────────────────────────────────────────────
const ESPECIAIS = ['ortodontia', 'implantes', 'facetas', 'canal', 'harmonizacao', 'protese', 'cirurgia', 'gengiva', 'clareamento', 'infantil'];
/** O tratamento em destaque (identidade especializada): o que o nome do consultório cita ou o primeiro que não é a avaliação. */
function destaqueDe(c, itens) {
  const nome = semAcento(c.l.name);
  return itens.find(x => x.info.reconhecido && x.info.re.test(nome)) || itens.find(x => ESPECIAIS.includes(x.info.id)) ||
    itens.find(x => x.info.id !== 'avaliacao') || itens[0];
}
const iconeDo = (x) => icone(x.info.reconhecido ? x.info.icone : (x.i.icone || 'dente'));
/** A etiqueta "exemplo" (só na demonstração: o site oficial só mostra tratamentos confirmados). */
const comEtiqueta = (c, x) => (x.i.origem === 'exemplo' && !c.oficial ? ' <span class="etq etq-ex">exemplo</span>' : '');
/**
 * Os tratamentos que o site mostra, cada um com o atendimento da agenda (s1, s2... na ordem do catálogo) e o grupo da
 * biblioteca (as categorias clicáveis):
 * - demonstração: todos (os de exemplo marcados), com "Agendar" no atendimento de exemplo;
 * - site oficial: só os confirmados (do perfil do Google, ou de exemplo que o consultório ligou na agenda), com
 *   "Agendar" só quando o atendimento está ativo na agenda de verdade.
 */
function vitrineDe(c) {
  const ativos = c.agendaReal ? new Set(c.demo().servicos.filter(s => s.ativo !== false && !s.revisar).map(s => s.id)) : null;
  return c.t.catalogo.itens.map((i, k) => {
    const servico = `s${k + 1}`;
    const info = T.informacoesDe(i);
    return { i, k, info, servico, grupo: T.GRUPOS[info.grupo] || T.GRUPOS.outros, foto: null,
      agendavel: c.oficial ? Boolean(ativos && ativos.has(servico)) : c.agenda };
  }).filter(x => !c.oficial || x.i.origem !== 'exemplo' || x.agendavel);
}
function acoesDoItem(c, x) {
  const { i, k } = x;
  const saiba = `<button type="button" class="od-saiba" data-janela="tr-${k + 1}" aria-haspopup="dialog"><span>Conhecer</span><span class="sr"> o tratamento: ${esc(i.nome)}</span></button>`;
  const agendar = c.agenda && x.agendavel ? `<a class="od-agendar" href="${esc(`${c.urlAgendar}?servico=${x.servico}`)}" aria-label="${esc(`Agendar: ${i.nome}`)}"><span>Agendar</span>${icone('seta')}</a>` : '';
  return `<div class="od-trat-acoes">${saiba}${agendar}</div>`;
}
/** Foto do tratamento (do banco, com o selo; nunca de resultado) ou, sem foto, o ícone grande na cor da marca. */
function midiaDoTratamento(c, x, sizes) {
  if (x.foto) return `<figure class="od-trat-midia od-ilus">${il.img(c.r, x.foto, { sizes, max: 800, alt: '' })}${il.selo()}</figure>`;
  return `<span class="od-trat-midia od-trat-sem" aria-hidden="true">${iconeDo(x)}</span>`;
}
const TAM_TRAT = { cartoes: '(min-width: 1100px) 400px, (min-width: 640px) 46vw, 112px', lista: '(min-width: 960px) 168px, 112px' };
function itemTratamento(c, x, n, lay) {
  const numero = lay === 'lista' && c.od.id === 'altopadrao';
  return `<li class="od-trat ${x.foto ? 'com-foto' : 'sem-foto'} rv rv-d${(n % 3) + 1}" data-cat="${esc(x.grupo)}">
          ${midiaDoTratamento(c, x, TAM_TRAT[lay])}
          <div class="od-trat-corpo">
            <span class="od-trat-ico" aria-hidden="true">${numero ? `<span class="od-trat-n">${String(n + 1).padStart(2, '0')}</span>` : iconeDo(x)}</span>
            <h3>${esc(x.i.nome)}${comEtiqueta(c, x)}</h3>
            ${x.i.descricao ? `<p class="od-trat-desc">${esc(x.i.descricao)}</p>` : ''}
            ${acoesDoItem(c, x)}
          </div>
        </li>`;
}
function cartaoDestaque(c, x) {
  const midia = x.foto ? `<figure class="od-dest-midia od-ilus">${il.img(c.r, x.foto, { sizes: '(min-width: 960px) 40vw, 100vw', max: 800, alt: '' })}${il.selo()}</figure>` : '';
  return `<article class="od-trat-destaque${x.foto ? ' com-foto' : ''} rv" data-cat="${esc(x.grupo)}">
        ${midia}<div class="od-dest-corpo">
          <span class="od-trat-ico" aria-hidden="true">${iconeDo(x)}</span>
          <h3>${esc(x.i.nome)}${comEtiqueta(c, x)}</h3>
          ${x.i.descricao ? `<p class="od-trat-desc">${esc(x.i.descricao)}</p>` : ''}
          ${x.info.reconhecido && x.info.oQueE !== x.i.descricao ? `<p class="od-trat-oque">${esc(x.info.oQueE)}</p>` : ''}
          ${acoesDoItem(c, x)}
        </div>
      </article>`;
}

/** Categorias clicáveis: com 5 ou mais tratamentos em 2 a 5 grupos (e ao menos 2 grupos com mais de um tratamento). */
function filtroDe(itens) {
  const grupos = Object.values(T.GRUPOS).filter(g => itens.some(x => x.grupo === g));
  const quantos = (g) => itens.filter(x => x.grupo === g).length;
  if (itens.length < 5 || grupos.length < 2 || grupos.length > 5 || grupos.filter(g => quantos(g) >= 2).length < 2) return '';
  return `<div class="filtro od-filtro rv" role="group" aria-label="Filtrar por área"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Todos</button>${grupos.map(g => `<button type="button" class="filtro-btn" aria-pressed="false" data-cat="${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
}

/**
 * Tratamentos em abas por área (estrutura própria): no computador, as áreas numa coluna e o painel da área com a foto
 * (a do primeiro tratamento que tem uma) e a lista; no celular, as áreas rolam de lado. Sem JavaScript, todas as áreas
 * aparecem em sequência, cada uma com o seu título (o odontologia-navegador.js liga as abas: clique e setas do teclado).
 */
function abasDosTratamentos(c, itens) {
  const grupos = Object.values(T.GRUPOS).filter(g => itens.some(x => x.grupo === g));
  const areas = grupos.map((g, n) => ({ g, n, id: `area-${n + 1}`, lista: itens.filter(x => x.grupo === g) }));
  const botoes = areas.map(a => `<button type="button" class="od-aba" id="aba-${a.n + 1}" data-aba="${a.id}"><span>${esc(a.g)}</span><small aria-hidden="true">${a.lista.length}</small></button>`).join('');
  const paineis = areas.map((a) => {
    const capa = a.lista.find(x => x.foto);
    const midia = capa
      ? `<figure class="od-abas-foto od-ilus">${il.img(c.r, capa.foto, { sizes: TAMANHOS_ARTE.abas, max: 1200, alt: '' })}${il.selo()}</figure>`
      : `<span class="od-abas-foto od-abas-sem" aria-hidden="true">${iconeDo(a.lista[0])}</span>`;
    const lista = a.lista.map((x, n) => `<li class="od-trat od-aba-item rv rv-d${(n % 3) + 1}">
              <span class="od-trat-ico" aria-hidden="true">${iconeDo(x)}</span>
              <div class="od-trat-corpo">
                <h4>${esc(x.i.nome)}${comEtiqueta(c, x)}</h4>
                ${x.i.descricao ? `<p class="od-trat-desc">${esc(x.i.descricao)}</p>` : ''}
                ${acoesDoItem(c, x)}
              </div>
            </li>`).join('');
    return `<div class="od-abas-painel" id="${a.id}">
          ${midia}
          <div class="od-abas-corpo">
            <h3 class="od-abas-tit"><span class="od-abas-n" aria-hidden="true">${String(a.n + 1).padStart(2, '0')}</span>${esc(a.g)}</h3>
            <ul class="od-trats od-t-abas">${lista}</ul>
          </div>
        </div>`;
  }).join('');
  return `<div class="od-abas n${areas.length}" data-abas>
        <div class="od-abas-lista" data-abas-lista aria-label="Áreas de tratamento">${botoes}</div>
        <div class="od-abas-paineis">${paineis}</div>
      </div>`;
}

/**
 * Tratamentos em carrossel (estrutura própria): cartões altos com a foto do tratamento (ou o ícone grande), rolagem de
 * lado com encaixe e as setas no computador; no celular, o próximo cartão aparece pela metade. A lista rola sozinha
 * (sem JavaScript, com o dedo, o mouse ou o teclado), sem rolagem lateral da página.
 */
// A foto deitada (3:2) no cartão em pé (4:5) aparece recortada pela altura: 1,875 vez a largura do cartão
const TAMANHO_CARROSSEL = '(min-width: 1100px) 700px, (min-width: 422px) 600px, 143vw';
function carrosselDosTratamentos(c, itens) {
  const cartoes = itens.map((x) => `<li class="od-trat od-car-item ${x.foto ? 'com-foto' : 'sem-foto'}">
          ${x.foto ? `<figure class="od-trat-midia od-ilus">${il.img(c.r, x.foto, { sizes: TAMANHO_CARROSSEL, max: 1200, alt: '' })}${il.selo()}</figure>` : `<span class="od-trat-midia od-trat-sem" aria-hidden="true">${iconeDo(x)}</span>`}
          <div class="od-trat-corpo">
            <span class="od-trat-ico" aria-hidden="true">${iconeDo(x)}</span>
            <h3>${esc(x.i.nome)}${comEtiqueta(c, x)}</h3>
            ${x.i.descricao ? `<p class="od-trat-desc">${esc(x.i.descricao)}</p>` : ''}
            ${acoesDoItem(c, x)}
          </div>
        </li>`).join('');
  return `<div class="od-car rv" data-car>
        <ul class="od-trats od-car-lista n${Math.min(itens.length, 9)}" tabindex="0" aria-label="Tratamentos: role para o lado para ver todos">${cartoes}</ul>
      </div>`;
}
// As setas (só com JavaScript: sem ele, a lista continua rolando com o dedo, o mouse e o teclado)
const setasDoCarrossel = () => `<div class="od-car-nav" role="group" aria-label="Ver mais tratamentos" data-car-nav hidden>
        <button type="button" class="od-car-btn" data-car-ir="-1" aria-label="Tratamentos anteriores">${icone('anterior')}</button>
        <button type="button" class="od-car-btn" data-car-ir="1" aria-label="Próximos tratamentos">${icone('proxima')}</button>
      </div>`;

/**
 * Tratamentos. lay: o desenho da identidade (a página de sempre) ou o módulo da estrutura própria (lista, cartões,
 * destaque, abas ou carrossel).
 */
function tratamentos(c, tom, modulo) {
  const t = c.t.catalogo;
  const lay = modulo || c.od.idt.tratamentos;
  const itens = c.vitrine;
  if (!itens.length) return '';
  let corpo;
  let filtro = filtroDe(itens);
  let cabeca = P.cabeca(c, { rotulo: t.rotulo || 'Tratamentos', titulo: t.titulo }, { id: 'cat-tit', texto: t.texto });
  if (lay === 'abas') {
    corpo = abasDosTratamentos(c, itens);
    filtro = '';
  } else if (lay === 'carrossel') {
    corpo = carrosselDosTratamentos(c, itens);
    filtro = '';
    cabeca = `<div class="od-car-cab">${cabeca}${setasDoCarrossel()}</div>`;
  } else if (lay === 'destaque' && itens.length >= 3) {
    const d = destaqueDe(c, itens);
    corpo = `<div class="od-destaque-grade">${cartaoDestaque(c, d)}<ul class="od-trats od-t-lista">${itens.filter(x => x !== d).map((x, n) => itemTratamento(c, x, n, 'lista')).join('')}</ul></div>`;
  } else {
    const l = lay === 'destaque' ? 'cartoes' : lay;
    corpo = `<ul class="od-trats od-t-${l} n${Math.min(itens.length, 9)}">${itens.map((x, n) => itemTratamento(c, x, n, l)).join('')}</ul>`;
  }
  const comExemplo = itens.some(x => x.i.origem === 'exemplo');
  const aviso = c.oficial ? '' : nota(`Toque em <strong>Conhecer</strong> para ver o que é cada tratamento e como ele começa.${comExemplo ? ' Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar: no site oficial entram só os tratamentos que o consultório faz.' : ''}`, 'rv');
  return `<section class="secao od-tratamentos od-v-${lay}${comTom(c, tom)}" id="catalogo" aria-labelledby="cat-tit">
    <div class="wrap">
      ${cabeca}
      ${filtro}
      ${corpo}
      ${aviso}
      <div class="acoes rv">${cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}</div>
    </div>
  </section>`;
}

/** Janelas "Conhecer" (uma por tratamento): o que é, quando procurar e como começa, com o aviso e o agendar. */
function janelasDosTratamentos(c) {
  return c.vitrine.map((x) => {
    const { i, k, info } = x;
    const blocos = [['O que é', info.oQueE], ['Quando procurar', info.quando], ['Como começa', info.comeca]].filter(([, v]) => v);
    const id = `tr-${k + 1}`;
    // Sem foto, o ícone grande no alto da janela; com a regra das fotos reais (c.reais), nada no lugar da foto
    const topoJanela = x.foto
      ? `<figure class="od-janela-midia od-ilus">${il.img(c.r, x.foto, { sizes: '(min-width: 640px) 580px, 100vw', max: 800, alt: '' })}${il.selo()}</figure>`
      : c.reais ? '' : `<span class="od-janela-ico" aria-hidden="true">${icone(info.reconhecido ? info.icone : (i.icone || 'dente'))}</span>`;
    return `<dialog class="od-janela" id="${id}" aria-labelledby="${id}-tit">
  <div class="od-janela-caixa${x.foto ? ' com-foto' : ''}">
    <button class="od-fechar" type="button" data-fechar aria-label="Fechar">${icone('fechar')}</button>
    ${topoJanela}
    <p class="od-janela-rotulo">Tratamento${i.origem === 'exemplo' && !c.oficial ? ' de exemplo' : ''}</p>
    <h2 id="${id}-tit">${esc(i.nome)}</h2>
    <dl class="od-info">${blocos.map(([tit, v]) => `<div><dt>${esc(tit)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${nota(esc(T.AVISO), 'od-nota-janela')}
    <div class="od-janela-acao"><a class="btn btn-cor btn-lg btn-bloco" href="${esc(agendarDe(c, x.agendavel ? `?servico=${x.servico}` : ''))}"><span>${esc(c.t.abertura.cta)}</span>${icone('seta')}</a></div>
  </div>
</dialog>`;
  }).join('\n');
}

// ─── Sobre, profissional e equipe ────────────────────────────────────────────
function diferenciais(c) {
  const b = c.t.beneficios;
  if (!b || !b.itens.length) return '';
  return `<div class="od-difs">
        ${b.titulo ? `<h3 class="od-difs-tit rv">${esc(b.titulo)}</h3>` : ''}
        <ul class="od-difs-lista n${b.itens.length}">${b.itens.map((x, i) => `<li class="rv rv-d${(i % 4) + 1}"><span class="od-dif-ico">${icone(x.icone)}</span><h4>${esc(x.titulo)}</h4><p>${esc(x.texto)}</p></li>`).join('')}</ul>
      </div>`;
}
/** O responsável técnico é o dentista do nome da empresa? (os nomes batem, sem o título e sem "da", "dos"...) */
function rtEhAPessoa(rt, pessoa) {
  if (!rt || !pessoa) return false;
  const LIGA = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  const partes = (x) => semAcento(x).replace(/\b(dra?|dr\(a\))\.?(?=\s)/g, ' ').split(/[^a-z]+/).filter(w => w.length > 1 && !LIGA.has(w));
  const a = partes(pessoa.nome);
  const b = new Set(partes(rt.responsavel));
  return a.length > 0 && a.every(w => b.has(w));
}
/**
 * O profissional (empresa com o nome de um dentista): um bloco tipográfico com o nome em destaque, "Dentista" e o
 * agendar. Sem foto, título, formação ou frase atribuída (o monograma aparece só como grafismo de fundo, sem círculo).
 * No site oficial, com o CRO quando ele é o responsável técnico informado na ativação.
 */
function cartaoProfissional(c) {
  const p = c.od.pessoa;
  const cro = rtEhAPessoa(c.rt, p) ? c.rt.cro : '';
  const chamar = `Agendar com ${p.titulo === 'Dra.' ? 'a' : 'o'} ${p.titulo} ${p.nome.split(' ')[0]}`;
  return `<div class="od-prof rv">
          <p class="od-prof-rot"><span>Quem atende</span>${ORNAMENTO}</p>
          <p class="od-prof-nome">${esc(p.completo)}</p>
          <p class="od-prof-cargo">Dentista${cro ? ` · <span class="od-cro">${esc(cro)}</span>` : ''}</p>
          ${cta(c, chamar, 'btn od-prof-btn')}
          ${c.reais ? '' : `<span class="od-prof-fundo" aria-hidden="true">${esc(p.iniciais)}</span>`}
        </div>`;
}
/**
 * Site oficial: o responsável técnico e o CRO (quando não é o dentista do cartão), as especialidades registradas, a
 * formação e o texto que o consultório aprovou, como a GBL informou na ficha. Nada disso aparece na demonstração.
 */
function blocoRt(c) {
  const r = c.rt;
  if (!r) return '';
  const linhas = [['Especialidades registradas', r.especialidades], ['Formação', r.formacao]].filter(([, v]) => v);
  const nome = rtEhAPessoa(r, c.od.pessoa) ? '' : `<p class="od-rt-tit">Responsável técnico</p><p class="od-rt-nome"><strong>${esc(r.responsavel)}</strong><span class="od-cro">${esc(r.cro)}</span></p>`;
  const texto = r.texto ? `<p class="od-sobre-p od-rt-texto rv">${esc(r.texto)}</p>` : '';
  if (!nome && !linhas.length) return texto;
  // Retrato autorizado do responsável técnico (quando ele não é o dentista do nome da empresa, que tem o bloco próprio)
  const retrato = nome && c.od.aut ? c.od.aut.rt : null;
  const fig = retrato ? `<figure class="od-rt-retrato">${imgAut(c, retrato, { cls: 'foco-topo', sizes: '(min-width: 960px) 128px, 104px' })}</figure>` : '';
  return `${texto}<div class="od-rt rv${fig ? ' com-retrato' : ''}">${fig}${nome}${linhas.length ? `<dl class="od-rt-dl">${linhas.map(([tit, v]) => `<div><dt>${esc(tit)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div>`;
}
/**
 * Sobre: com foto real (Google), a foto grande e o texto ao lado; numa clínica sem foto real, uma imagem ilustrativa de
 * atendimento (paciente ou mãos, nunca sala vazia: pareceria a estrutura); com o nome de um dentista, o bloco dele.
 */
function sobre(c, tom) {
  const t = c.t.sobre;
  const p = c.od.pessoa;
  const real = c.od.fotos.sobre;
  const foto = real || (!p && c.od.banco ? c.od.banco.sobre : null);
  const texto = `${t.rotulo ? `<p class="rotulo rv">${esc(t.rotulo)}</p>` : ''}
          <h2 id="sobre-tit" class="rv">${esc(t.titulo)}</h2>
          <p class="od-sobre-p rv">${esc(t.texto)}</p>
          ${t.destaque ? `<p class="od-fato rv">${icone('check')}<span>${esc(t.destaque)}</span></p>` : ''}${blocoRt(c)}
          ${p && !c.oficial ? nota('Na versão oficial entram o CRO, a formação e as especialidades confirmadas pelo consultório.', 'rv') : ''}`;
  const legenda = real && real.autor ? `<figcaption>Foto: ${esc(real.autor)} · Google Maps</figcaption>` : '';
  const figura = foto ? `<figure class="od-sobre-fig rv${ehBanco(foto) ? ' od-ilus' : ''}"><span class="od-par" data-parallax="0.06">${imagem(c, foto, { cls: focoDe(c, foto), sizes: tamanhoDe(c, 'sobre', '(min-width: 960px) 44vw, 100vw'), max: 1200 })}</span>${legenda}${seloDe(foto)}</figure>` : '';
  const lado = p ? `<div class="od-sobre-lado${foto ? ' com-foto' : ''}">${figura}${cartaoProfissional(c)}</div>` : figura;
  return `<section class="secao od-sobre${p ? ' od-sobre-pessoa' : ''}${lado ? '' : ' od-sobre-so'}${comTom(c, tom)}" id="sobre" aria-labelledby="sobre-tit">
    <div class="wrap">
      <div class="od-sobre-grade">
        ${lado}
        <div class="od-sobre-txt">${texto}</div>
      </div>
      ${diferenciais(c)}
    </div>
  </section>`;
}

/**
 * "Para cada momento": situações comuns (dor, receio, entender um tratamento, pouco tempo e a primeira consulta da
 * criança) com o primeiro passo de cada uma. Orientação, não afirmação sobre o consultório (textos do repertório).
 */
/** As situações de "Para cada momento", cada uma com o link do primeiro passo (as mesmas nos dois desenhos). */
function situacoesDaPagina(c, { criancas: daFicha } = {}) {
  // (o motor novo, com as peças 3, decide pela ficha: src/site/criativo/odontologia.js criancasNaFicha)
  const criancas = typeof daFicha === 'boolean' ? daFicha : ['infantil', 'familiar'].includes(c.od.id) || c.vitrine.some(x => x.info.id === 'infantil');
  const duvidas = Boolean(c.t.perguntas && (c.t.perguntas.itens || []).length >= 2);
  const servicoDe = (ids) => { const x = ids.map(id => c.vitrine.find(v => v.info.id === id && v.agendavel)).find(Boolean); return x ? `?servico=${x.servico}` : ''; };
  const ACOES = {
    dor: () => [agendarDe(c, servicoDe(['urgencia', 'avaliacao'])), c.agenda ? 'Ver horários' : 'Falar com o consultório'],
    receio: () => (duvidas ? ['#duvidas', 'Ver dúvidas comuns'] : [agendarDe(c, servicoDe(['avaliacao'])), c.agenda ? 'Agendar avaliação' : 'Falar com o consultório']),
    entender: () => ['#catalogo', 'Ver os tratamentos'],
    rotina: () => [c.urlAgendar, 'Escolher um horário'],
    crianca: () => [agendarDe(c, servicoDe(['infantil', 'avaliacao'])), c.agenda ? 'Agendar a consulta' : 'Falar com o consultório']
  };
  return TX.situacoes({ idt: c.od.id, temVitrine: c.vitrine.length > 0, agenda: c.agenda, criancas }).map((s) => {
    const [href, rotulo] = ACOES[s.id]();
    return { ...s, href, rotulo };
  });
}
function experiencia(c, tom) {
  const cab = TX.cabecaDaExperiencia(c.od.chave, c.od.id);
  const sits = situacoesDaPagina(c);
  const foto = c.od.banco ? c.od.banco.experiencia : null;
  const cartoes = sits.map((s, i) => `<li class="od-sit rv rv-d${(i % 4) + 1}">
            <span class="od-sit-ico" aria-hidden="true">${icone(s.icone)}</span>
            <h3>${esc(s.titulo)}</h3>
            <p>${esc(s.texto)}</p>
            <a class="od-sit-link" href="${esc(s.href)}"><span>${esc(s.rotulo)}</span>${icone('seta')}</a>
          </li>`).join('');
  const figura = foto ? `<figure class="od-exp-fig od-ilus rv"><span class="od-par" data-parallax="0.08">${il.img(c.r, foto, { cls: FOCO[foto.foco], sizes: tamanhoDe(c, 'experiencia', '(min-width: 960px) 40vw, 100vw'), max: 1200 })}</span>${il.selo()}</figure>` : '';
  return `<section class="secao od-exp${foto ? '' : ' od-exp-so'}${comTom(c, tom)}" id="experiencia" aria-labelledby="exp-tit">
    <div class="wrap od-exp-grade">
      ${figura}
      <div class="od-exp-txt">
        ${P.cabeca(c, { rotulo: cab.rotulo, titulo: cab.titulo }, { id: 'exp-tit', texto: cab.texto })}
        <ul class="od-sits n${sits.length}">${cartoes}</ul>
      </div>
    </div>
  </section>`;
}

// ─── Módulos da estrutura própria: clínica e "Para cada momento" ─────────────
/** A foto do "Sobre": a real (Google ou autorizada) ou, numa clínica sem foto real, a ilustrativa de atendimento. */
const fotoDoSobre = (c) => c.od.fotos.sobre || (!c.od.pessoa && c.od.banco ? c.od.banco.sobre : null);
/** O texto do "Sobre" (o mesmo da página de sempre): rótulo, título, texto, destaque, responsável técnico e a nota. */
function textoDoSobre(c, { tit = '', txt = 'od-sobre-p' } = {}) {
  const t = c.t.sobre;
  return `${t.rotulo ? `<p class="rotulo rv">${esc(t.rotulo)}</p>` : ''}
          <h2 id="sobre-tit" class="${tit ? `${tit} ` : ''}rv">${esc(t.titulo)}</h2>
          <p class="${txt} rv">${esc(t.texto)}</p>
          ${t.destaque ? `<p class="od-fato rv">${icone('check')}<span>${esc(t.destaque)}</span></p>` : ''}${blocoRt(c)}
          ${c.od.pessoa && !c.oficial ? nota('Na versão oficial entram o CRO, a formação e as especialidades confirmadas pelo consultório.', 'rv') : ''}`;
}
const legendaDoSobre = (c) => { const real = c.od.fotos.sobre; return real && real.autor ? `<figcaption>Foto: ${esc(real.autor)} · Google Maps</figcaption>` : ''; };

/**
 * Clínica em faixa: a foto deitada de ponta a ponta (com parallax leve) e o cartão do texto sobre a borda dela; no
 * celular, a foto e depois o cartão. Ao lado do cartão (no computador), o bloco do dentista do nome ou, numa clínica,
 * os diferenciais: o espaço embaixo da foto nunca fica vazio. Com o dentista, os diferenciais vão embaixo.
 */
function clinicaFaixa(c, tom) {
  const p = c.od.pessoa;
  const foto = fotoDoSobre(c);
  const difs = diferenciais(c);
  const lado = p ? cartaoProfissional(c) : difs;
  return `<section class="secao od-sobre od-m-faixa${p ? ' od-sobre-pessoa' : ''}${comTom(c, tom)}" id="sobre" aria-labelledby="sobre-tit">
    <figure class="od-faixa-foto rv${ehBanco(foto) ? ' od-ilus' : ''}"><span class="od-par" data-parallax="0.08">${imagem(c, foto, { cls: focoDe(c, foto), sizes: '100vw', max: 1920 })}</span>${legendaDoSobre(c)}${seloDe(foto)}</figure>
    <div class="wrap">
      <div class="od-faixa-grade${p ? ' com-prof' : difs ? ' com-difs' : ''}">
        <div class="od-faixa-cartao">
          ${textoDoSobre(c)}
          <div class="acoes rv">${cta(c, c.t.abertura.cta, 'btn btn-cor')}</div>
        </div>
        ${lado}
      </div>
      ${p ? difs : ''}
    </div>
  </section>`;
}

/**
 * Clínica em manifesto: o texto da clínica em letra grande, uma foto menor ao lado (com o nome de um dentista, o bloco
 * dele) e os diferenciais numerados.
 */
function clinicaManifesto(c, tom) {
  const p = c.od.pessoa;
  const foto = fotoDoSobre(c);
  const figura = foto ? `<figure class="od-sobre-fig od-manif-fig rv${ehBanco(foto) ? ' od-ilus' : ''}"><span class="od-par" data-parallax="0.05">${imagem(c, foto, { cls: focoDe(c, foto), sizes: TAMANHOS_ARTE.manifesto, max: 1200 })}</span>${legendaDoSobre(c)}${seloDe(foto)}</figure>` : '';
  const lado = p ? `<div class="od-sobre-lado${foto ? ' com-foto' : ''}">${figura}${cartaoProfissional(c)}</div>` : figura;
  const b = c.t.beneficios;
  const difs = b && b.itens.length ? `<div class="od-manif-difs">
        ${b.titulo ? `<h3 class="od-difs-tit rv">${esc(b.titulo)}</h3>` : ''}
        <ol class="od-manif-lista n${b.itens.length}">${b.itens.map((x, i) => `<li class="rv rv-d${(i % 4) + 1}"><span class="od-manif-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>${b.titulo ? `<h4>${esc(x.titulo)}</h4>` : `<h3>${esc(x.titulo)}</h3>`}<p>${esc(x.texto)}</p></li>`).join('')}</ol>
      </div>` : '';
  return `<section class="secao od-sobre od-m-manifesto${p ? ' od-sobre-pessoa' : ''}${lado ? '' : ' od-manif-so'}${comTom(c, tom)}" id="sobre" aria-labelledby="sobre-tit">
    <div class="wrap">
      <div class="od-manif-grade">
        <div class="od-manif-txt">
          ${textoDoSobre(c, { tit: 'od-manif-tit', txt: 'od-manif-texto' })}
          <div class="acoes rv">${cta(c, c.t.abertura.cta, 'btn btn-cor')}</div>
        </div>
        ${lado ? `<div class="od-manif-lado">${lado}</div>` : ''}
      </div>
      ${difs}
    </div>
  </section>`;
}

/**
 * "Para cada momento" em lista: as situações numeradas, só tipografia (o título e o agendar ao lado, no computador).
 * A estrutura só a escolhe com seções de foto por perto.
 */
function momentosLista(c, tom) {
  const cab = TX.cabecaDaExperiencia(c.od.chave, c.od.id);
  const sits = situacoesDaPagina(c);
  const itens = sits.map((s, i) => `<li class="od-ml-item rv rv-d${(i % 4) + 1}">
            <span class="od-ml-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
            <div class="od-ml-corpo">
              <h3>${esc(s.titulo)}</h3>
              <p>${esc(s.texto)}</p>
              <a class="od-sit-link" href="${esc(s.href)}"><span>${esc(s.rotulo)}</span>${icone('seta')}</a>
            </div>
          </li>`).join('');
  return `<section class="secao od-exp od-m-mlista${comTom(c, tom)}" id="experiencia" aria-labelledby="exp-tit">
    <div class="wrap od-ml-grade">
      <div class="od-ml-lado">
        ${P.cabeca(c, { rotulo: cab.rotulo, titulo: cab.titulo }, { id: 'exp-tit', texto: cab.texto })}
        <div class="acoes rv">${cta(c, c.t.abertura.cta, 'btn btn-cor')}</div>
      </div>
      <ol class="od-ml n${sits.length}">${itens}</ol>
    </div>
  </section>`;
}

/** Equipe da clínica em placas (sem foto inventada nem círculo de iniciais): na demonstração, os de exemplo; no oficial, os cadastrados. */
/** Iniciais de um nome, sem o título (Dra. Ana Beatriz Rocha → AR). */
function iniciaisDe(nome) {
  const partes = String(nome || '').replace(/^dra?\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return `${(partes[0] || '').charAt(0)}${partes.length > 1 ? partes[partes.length - 1].charAt(0) : ''}`.toUpperCase();
}
function equipe(c, tom) {
  const profs = c.demo().profissionais.filter(p => p.ativo !== false);
  if (!profs.length) return '';
  // Site oficial: o retrato autorizado de cada profissional (só de quem continua na agenda com o mesmo nome)
  const retratoDe = (p) => (c.od.aut && c.od.aut.equipe[p.id]) || null;
  const comRetratos = profs.some(retratoDe);
  const corpo = (p) => `<h3>${esc(p.nome)}${p.exemplo ? ' <span class="etq etq-ex">exemplo</span>' : ''}</h3>
          <p class="od-membro-cargo">Dentista${p.cro ? ` · <span class="od-cro">${esc(p.cro)}</span>` : ''}</p>
          ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}
          <a class="btn btn-linha btn-sm od-membro-btn" href="${esc(agendarDe(c, `?profissional=${p.id}`))}"><span>${esc(`Agendar com ${p.nome}`)}</span>${icone('seta')}</a>`;
  const item = (p, i) => {
    const f = retratoDe(p);
    if (f) {
      return `<li class="od-membro od-placa com-retrato rv rv-d${(i % 3) + 1}">
          <figure class="od-placa-retrato">${imgAut(c, f, { cls: 'foco-topo', sizes: '(min-width: 1100px) 320px, (min-width: 768px) 45vw, 100vw' })}</figure>
          <div class="od-placa-corpo">${corpo(p)}</div>
        </li>`;
    }
    // Equipe com retratos e alguém sem: um painel tipográfico do mesmo tamanho (as iniciais grandes e o ornamento,
    // sem círculo e sem foto), para a placa não ficar vazia ao lado dos retratos
    if (comRetratos) {
      return `<li class="od-membro od-placa com-retrato rv rv-d${(i % 3) + 1}">
          <div class="od-placa-retrato od-placa-mono" aria-hidden="true"><span class="od-placa-ini">${esc(iniciaisDe(p.nome))}</span>${ORNAMENTO}</div>
          <div class="od-placa-corpo">${corpo(p)}</div>
        </li>`;
    }
    return `<li class="od-membro od-placa rv rv-d${(i % 3) + 1}">
          <span class="od-placa-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
          ${corpo(p)}
        </li>`;
  };
  return `<section class="secao od-equipe${comTom(c, tom)}" id="equipe" aria-labelledby="equipe-tit">
    <div class="wrap">
      ${P.cabeca(c, { rotulo: 'Equipe', titulo: 'Quem atende' }, { id: 'equipe-tit', texto: 'Agende com o profissional da sua preferência ou com o primeiro horário livre.' })}
      <ul class="od-equipe-lista n${Math.min(profs.length, 4)}${comRetratos ? ' com-retratos' : ''}">${profs.map(item).join('')}</ul>
      ${profs.some(p => p.exemplo) ? nota('Profissionais de exemplo, só para a demonstração. No site oficial entram os dentistas do consultório, com o CRO, e os horários de cada um.', 'rv') : ''}
    </div>
  </section>`;
}

/** Estrutura do consultório: só com 3 ou mais fotos reais (sem repetir as da abertura e do Sobre). Nunca do banco. */
function estrutura(c, tom) {
  const fotos = c.od.fotos.galeria;
  if (fotos.length < 3) return '';
  const t = { rotulo: c.t.galeria.rotulo || 'Estrutura', titulo: c.t.galeria.titulo || 'Conheça o consultório' };
  // As fotos autorizadas pelo consultório (site oficial) vêm antes das do Google, com o texto alternativo como legenda
  const itens = fotos.map((f, i) => (ehAut(f)
    ? `<li class="g-item rv rv-d${(i % 3) + 1}"><button class="foto" type="button" data-k="${esc(f.id)}" data-full="${esc(c.r.odFoto(f.id, 1200))}" data-leg="${esc(f.alt)}" aria-label="Ampliar: ${esc(f.alt)}">${imgAut(c, f, { sizes: '(min-width: 960px) 33vw, 50vw' })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button></li>`
    : `<li class="g-item rv rv-d${(i % 3) + 1}"><button class="foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${P.img(c, f, { sizes: '(min-width: 960px) 33vw, 50vw' })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button></li>`)).join('');
  return `<section class="secao secao-galeria od-estrutura${comTom(c, tom)}" id="estrutura" aria-labelledby="fotos-tit">
    <div class="wrap">
      ${P.cabeca(c, t, { id: 'fotos-tit' })}
      <ul class="galeria od-galeria n${fotos.length}">${itens}</ul>
      ${c.creditos.length ? `<p class="creditos">Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
    </div>
  </section>`;
}

// ─── Agendamento ──────────────────────────────────────────────────────────────
/** Como a confirmação funciona nos atendimentos ativos: na hora, pelo consultório ou dos dois jeitos. */
function confirmacoes(c) {
  if (!c.agenda) return '';
  const tipos = new Set(c.demo().servicos.filter(s => s.ativo !== false && !s.revisar).map(s => s.confirmacao || 'automatica'));
  if (tipos.has('automatica') && tipos.has('consultorio')) return 'mista';
  return tipos.has('consultorio') ? 'consultorio' : 'automatica';
}
function agende(c, tom) {
  const px = proximos(c, 8);
  const tipo = confirmacoes(c);
  const texto = tipo === 'mista' ? 'Escolha o atendimento, o dia e um horário livre. Alguns atendimentos são confirmados na hora; outros, depois que o consultório confirma.'
    : tipo === 'consultorio' ? 'Escolha o atendimento, o dia e um horário livre. O consultório confirma o seu horário.'
    : c.agenda ? 'Escolha o atendimento, o dia e um horário livre. A confirmação aparece na hora.'
    : 'Fale com o consultório para escolher o melhor dia e horário.';
  const passos = [
    ['calendario', 'Escolha o atendimento e o horário', c.agenda ? 'Aqui no site, em poucos toques.' : 'Pelo telefone ou pelo WhatsApp.'],
    ['check', 'Receba a confirmação', tipo === 'mista' ? 'Na hora ou, em alguns atendimentos, depois que o consultório confirmar.' : tipo === 'consultorio' ? 'Assim que o consultório confirmar o seu horário.' : 'Na hora, com o código do agendamento.'],
    ['local', 'Venha ao consultório', 'No dia e no horário marcados.']
  ];
  const horas = px && px.horarios.length ? `<div class="od-horas rv rv-d2">
        <p class="od-horas-tit">${icone('relogio')}<span>Próximos horários livres</span></p>
        <p class="od-horas-sub">${esc(px.servico.nome)} · ${esc(M.textoDuracao(px.servico.duracao))} · ${esc(quandoDe(px))}</p>
        <ul class="agende-horas">${linksDeHora(c, px)}</ul>
        ${nota('Horários de exemplo: a agenda desta demonstração tem consultas fictícias e nenhum horário é reservado de verdade.')}
      </div>` : '';
  return `<section class="secao od-agende${comTom(c, tom)}" id="${esc(c.idForm)}" aria-labelledby="agende-tit">
    <div class="wrap od-agende-grade${horas ? '' : ' od-agende-so'}">
      <div class="od-agende-txt rv">
        <p class="rotulo">${c.agenda ? 'Agendamento online' : 'Agendamento'}</p>
        <h2 id="agende-tit">Sua primeira consulta</h2>
        <p class="cab-texto">${esc(texto)}</p>
        <ol class="od-passos">${passos.map(([ico, tit, txt]) => `<li><span class="od-passo-n" aria-hidden="true">${icone(ico)}</span><span><strong>${esc(tit)}</strong><small>${esc(txt)}</small></span></li>`).join('')}</ol>
        <div class="acoes">${cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}${c.agenda ? `<a class="btn btn-linha btn-lg" href="${esc(`${c.urlAgendar}#consultar`)}"><span>Consultar meu agendamento</span></a>` : ''}</div>
      </div>
      ${horas}
    </div>
  </section>`;
}

// ─── Localização ──────────────────────────────────────────────────────────────
/**
 * Mapa ilustrado no lugar do retângulo vazio: ruas, quadras, uma praça e o pino (desenho determinístico pelo nome,
 * nas cores do tema). "Ver mapa" troca pelo mapa do Google (só carrega quando a pessoa pede).
 */
function mapaIlustrado(c) {
  const rnd = exemplo.sorteio(exemplo.hash(`mapa:${c.n}:${c.l.bairro || ''}`));
  const j = (n) => Math.round((rnd() - 0.5) * n);
  const xs = [70, 180, 300, 420, 540].map(x => x + j(36));
  const ys = [60, 150, 255, 350].map(y => y + j(30));
  // Tudo dentro da caixa (0–640 × 0–420): o desenho estica para caber no quadro, sem nada sair pelas bordas
  const ruas = [...xs.map(x => `M${x} 0V420`), ...ys.map(y => `M0 ${y}H640`)].join('');
  const a1 = 120 + j(80);
  const a2 = 300 + j(80);
  // Quadras com prédios (retângulos claros), fora da praça
  const praca = { x: xs[3] + 14, y: ys[0] + 14, w: xs[4] - xs[3] - 28, h: ys[1] - ys[0] - 28 };
  const predios = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let k = 0; k < ys.length - 1; k++) {
      if (i === 3 && k === 0) continue;
      const x0 = xs[i] + 14; const y0 = ys[k] + 14; const w = xs[i + 1] - xs[i] - 28; const h = ys[k + 1] - ys[k] - 28;
      if (w < 30 || h < 30 || rnd() < 0.25) continue;
      const meia = rnd() < 0.5;
      predios.push(`<rect x="${x0}" y="${y0}" width="${meia ? Math.round(w / 2 - 4) : w}" height="${h}" rx="6"/>`);
      if (meia) predios.push(`<rect x="${x0 + Math.round(w / 2 + 4)}" y="${y0}" width="${Math.round(w / 2 - 4)}" height="${h}" rx="6"/>`);
    }
  }
  return `<svg class="od-mapa-svg" viewBox="0 0 640 420" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <rect class="m-fundo" width="640" height="420"/>
            <g class="m-quadras">${predios.join('')}</g>
            <rect class="m-praca" x="${praca.x}" y="${praca.y}" width="${Math.max(30, praca.w)}" height="${Math.max(30, praca.h)}" rx="18"/>
            <path class="m-ruas" d="${ruas}"/>
            <path class="m-avenida" d="M0 ${a1}C220 ${a1} 420 ${a2} 640 ${a2}"/>
          </svg>`;
}

/** "Estacionamento pago no local" no lugar de "Estacionamento: Estacionamento pago no local" (o mesmo no "Acessível"). */
const fatoLinha = (f) => !f.detalhe ? f.texto : semAcento(f.detalhe).includes(semAcento(f.texto)) ? P.maiuscula(f.detalhe) : `${f.texto}: ${f.detalhe}`;
function localizacao(c, tom) {
  const t = c.t.localizacao;
  const enderecoMapa = c.l.address || [c.n, c.l.bairro, c.l.city, c.l.uf].filter(Boolean).join(', ');
  const embed = `https://www.google.com/maps?q=${encodeURIComponent(enderecoMapa)}&output=embed`;
  const google = c.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoMapa)}`;
  const waze = `https://waze.com/ul?q=${encodeURIComponent(enderecoMapa)}&navigate=yes`;
  const fatos = pj.provasDe(c.l).filter(f => ['acessivel', 'carro'].includes(f.icone));
  const horas = c.horario.length
    ? `<table class="horarios"><caption>Horário de atendimento</caption><tbody>${c.horario.map(h => { const hoje = c.hoje && h.dia.toLowerCase().startsWith(c.hoje); return `<tr${hoje ? ' class="hoje"' : ''}><th scope="row">${esc(P.maiuscula(h.dia))}</th><td>${esc(h.horas)}${hoje ? ' <span class="hoje-tag">hoje</span>' : ''}</td></tr>`; }).join('')}</tbody></table>`
    : '<p class="suave">Consulte o horário com o consultório.</p>';
  const lugar = [c.l.bairro, c.l.city].filter(Boolean).join(', ');
  return `<section class="secao od-local${comTom(c, tom)}" id="contato" aria-labelledby="loc-tit">
    <div class="wrap">
      ${P.cabeca(c, { rotulo: t.rotulo || 'Localização', titulo: t.titulo || 'Como chegar' }, { id: 'loc-tit' })}
      <div class="od-local-grade">
        <div class="od-local-info rv">
          <div class="local-linha">${icone('local')}<address>${esc(c.endereco || 'Endereço não informado')}</address></div>
          ${c.telefone ? `<div class="local-linha">${icone('telefone')}<span>${esc(c.telefone)}</span></div>` : ''}
          ${fatos.map(f => `<div class="local-linha">${icone(f.icone)}<span>${esc(fatoLinha(f))}</span></div>`).join('')}
          ${horas}
          <div class="acoes">${c.agenda ? cta(c, c.t.abertura.cta, 'btn btn-cor') : ''}${P.botaoWhats(c, { cls: 'btn btn-wa', texto: c.agenda ? 'Dúvidas no WhatsApp' : 'Conversar no WhatsApp' })}${P.botaoLigar(c)}</div>
          <div class="od-rotas"><span class="od-rotas-tit">${icone('navegar')}Como chegar</span><a class="od-rota" href="${esc(google)}" target="_blank" rel="noopener">Google Maps</a><a class="od-rota" href="${esc(waze)}" target="_blank" rel="noopener">Waze</a></div>
        </div>
        <div class="mapa od-mapa rv" id="mapa" data-src="${esc(embed)}" data-titulo="Mapa de ${esc(c.n)}">
          <div class="mapa-ph od-mapa-ph">
            ${mapaIlustrado(c)}
            <span class="od-pino" aria-hidden="true">${icone('local')}</span>
            ${lugar ? `<span class="od-mapa-rotulo">${esc(lugar)}</span>` : ''}
            <div class="od-mapa-acao">
              <button class="btn btn-cor btn-sm" id="mapa-carregar" type="button">${icone('mapa')}<span>Ver mapa</span></button>
              <p>Mapa ilustrativo. O mapa do Google só carrega quando você pede.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

/**
 * Dúvidas: nos projetos feitos antes do agendamento online, a resposta de "como agendar" falava do formulário ou do
 * WhatsApp; com o agendamento no site, vale o texto padrão da odontologia.
 */
function perguntasDoSite(c) {
  const t = c.t.perguntas;
  const como = (pj.segmentoDe(c.l).padrao || {}).comoAgendar;
  if (!t || !c.agenda || !como) return t;
  const velha = (q) => /agend|marc/i.test(q.pergunta) && /formul|whats|mensagem|telefone|liga/i.test(q.resposta);
  return { ...t, itens: (t.itens || []).map(q => (velha(q) ? { ...q, resposta: como } : q)) };
}
/** Dúvidas em duas colunas (no computador): o título e o "Ficou com outra dúvida?" ao lado, as perguntas na outra. */
function duvidas(c, tom) {
  const t = c.t.perguntas;
  return `<section class="secao secao-perguntas od-duvidas${comTom(c, tom)}" id="duvidas" aria-labelledby="faq-tit">
    <div class="wrap od-faq-grade">
      <div class="od-faq-lado">
        ${P.cabeca(c, t, { id: 'faq-tit' })}
        <div class="faq-mais rv"><p>Ficou com outra dúvida?</p>${P.botaoWhats(c, { cls: 'btn btn-linha', texto: 'Chamar no WhatsApp' })}</div>
      </div>
      <div class="faq">${t.itens.map((q, i) => `<details class="rv"${i === 0 ? ' open' : ''}><summary><span>${esc(q.pergunta)}</span>${icone('mais', 'ico faq-ico')}</summary><div class="faq-resp"><p>${esc(q.resposta)}</p></div></details>`).join('')}</div>
    </div>
  </section>`;
}

// ─── Final, rodapé e barra ────────────────────────────────────────────────────
/** Chamada final: faixa com foto (a do Google que sobrou ou uma ilustrativa, com o selo) e véu; sem foto, na cor da marca. */
/** Os textos da chamada final (projetos de antes do agendamento online: "pelo formulário" vira o texto da odontologia). */
function textoDoFinal(c) {
  const t = { ...c.t.final };
  const pd = pj.segmentoDe(c.l).padrao || {};
  if (c.agenda && pd.finalTexto && /formul|whats|mensagem/i.test(t.texto || '')) t.texto = pd.finalTexto;
  return t;
}
/** A foto da chamada final: a do Google (ou autorizada) que sobrou ou uma ilustrativa. */
const fotoDoFinal = (c) => c.od.fotos.final || (c.od.banco ? c.od.banco.final : null);
function final(c) {
  const t = textoDoFinal(c);
  const foto = fotoDoFinal(c);
  return `<section class="secao final od-final final-${foto ? 'foto' : 'cor'}" id="final" aria-labelledby="final-tit">
    ${foto ? `<div class="faixa-midia"><span class="od-par od-par-faixa" data-parallax="0.08">${imagem(c, foto, { cls: focoDe(c, foto), sizes: tamanhoDe(c, 'final', '100vw'), alt: '' })}</span></div>${seloDe(foto, 'od-aviso-final')}` : ''}
    <div class="wrap estreito">
      <h2 id="final-tit" class="rv">${esc(t.titulo)}</h2>
      ${t.texto ? `<p class="rv">${esc(t.texto)}</p>` : ''}
      <div class="acoes centro rv">${cta(c, t.botao, 'btn btn-claro btn-lg')}${P.botaoMapa(c, 'btn btn-vidro btn-lg')}</div>
    </div>
  </section>`;
}

/**
 * Final dividido (estrutura própria): a foto no recorte da identidade e, ao lado, o convite com os próximos horários
 * (na demonstração, de exemplo) e o agendar, na cor da marca. No celular, a foto e depois o texto.
 */
function finalDividido(c) {
  const t = textoDoFinal(c);
  const foto = fotoDoFinal(c);
  const px = proximos(c, 4);
  const horas = px && px.horarios.length ? `<div class="od-fd-horas rv">
          <p class="od-mini-tit">${icone('relogio')}<span>${esc(TX.MINI.titulo)}</span><span class="etq etq-ex">exemplo</span></p>
          <p class="od-mini-sub">${esc(px.servico.nome)} · ${esc(quandoDe(px))}</p>
          <ul class="od-mini-horas">${linksDeHora(c, px)}</ul>
        </div>` : '';
  return `<section class="secao final od-final od-m-fdiv final-cor" id="final" aria-labelledby="final-tit">
    <div class="wrap od-fd-grade">
      <figure class="od-fd-foto rv${ehBanco(foto) ? ' od-ilus' : ''}"><span class="od-fd-in">${imagem(c, foto, { cls: focoDe(c, foto), sizes: TAMANHOS_ARTE.finalDividido, max: 1200, alt: '' })}</span>${seloDe(foto)}</figure>
      <div class="od-fd-txt">
        <h2 id="final-tit" class="rv">${esc(t.titulo)}</h2>
        ${t.texto ? `<p class="rv">${esc(t.texto)}</p>` : ''}
        ${horas}
        <div class="acoes rv">${cta(c, t.botao, 'btn btn-claro btn-lg')}${P.botaoMapa(c, 'btn btn-vidro btn-lg')}</div>
      </div>
    </div>
  </section>`;
}

/**
 * Final em cartão (estrutura própria): a foto de ponta a ponta e um cartão claro no centro, com o título, o agendar e o
 * WhatsApp para dúvidas.
 */
function finalCartao(c) {
  const t = textoDoFinal(c);
  const foto = fotoDoFinal(c);
  return `<section class="secao final od-final od-m-fcartao final-foto" id="final" aria-labelledby="final-tit">
    <div class="faixa-midia"><span class="od-par od-par-faixa" data-parallax="0.08">${imagem(c, foto, { cls: focoDe(c, foto), sizes: TAMANHOS_ARTE.final, alt: '' })}</span></div>${seloDe(foto, 'od-aviso-final')}
    <div class="wrap">
      <div class="od-fc-cartao rv">
        <h2 id="final-tit">${esc(t.titulo)}</h2>
        ${t.texto ? `<p>${esc(t.texto)}</p>` : ''}
        <div class="acoes centro">${cta(c, t.botao, 'btn btn-cor btn-lg')}${P.botaoWhats(c, { cls: 'btn btn-linha btn-lg', texto: 'Dúvidas no WhatsApp' })}</div>
      </div>
    </div>
  </section>`;
}

/**
 * Faixa de agendamento (estrutura própria, no máximo uma): uma faixa estreita na cor da marca entre as seções, onde os
 * convites para agendar ficariam longe, com os próximos horários (na demonstração, de exemplo) e o agendar.
 */
function faixaAgenda(c) {
  if (!c.agenda) return '';
  const px = proximos(c, 4);
  const horas = px && px.horarios.length ? `<div class="od-fa-horas">
        <p class="od-fa-sub">${esc(px.servico.nome)} · ${esc(quandoDe(px))} <span class="etq etq-ex">exemplo</span></p>
        <ul class="od-mini-horas od-fa-lista">${linksDeHora(c, px)}</ul>
      </div>` : `<p class="od-fa-sub od-fa-convite">${esc(TX.FAIXA.texto)}</p>`;
  return `<section class="od-m-fagenda" id="agenda-faixa" aria-labelledby="fagenda-tit">
    <div class="wrap od-fa-in rv">
      <div class="od-fa-txt">
        <p class="od-fa-rot">${icone('calendario')}<span>${esc(TX.FAIXA.rotulo)}</span></p>
        <h2 id="fagenda-tit" class="od-fa-tit">${esc(TX.tituloDaFaixa(c.od.chave))}</h2>
      </div>
      ${horas}
      <div class="od-fa-acao">${cta(c, c.t.abertura.cta, 'btn btn-claro btn-lg')}</div>
    </div>
  </section>`;
}

function rodape(c, comIlustrativas) {
  const ano = new Date(c.agora.getTime() - 3 * 3600000).getUTCFullYear();
  const mono = c.od.mono;
  return `<footer class="rodape">
  <div class="wrap">
    <div class="rodape-in">
      <div class="rodape-marca"><a class="logo" href="#inicio">${logoMono(mono)}<span class="logo-nome">${esc(c.n)}</span></a><p>${esc(c.t.seo.descricao)}</p></div>
      <div><h2 class="rodape-tit">Contato</h2><p>${esc(c.endereco)}</p>${c.telefone ? `<p>${esc(c.telefone)}</p>` : ''}<p class="rodape-links">${c.agenda ? `<a href="${esc(c.urlAgendar)}">${esc(c.t.abertura.cta)}</a>` : ''}${c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : ''}${c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''}</p></div>
    </div>
    <div class="rodape-base">
      <p>© ${ano} ${esc(pj.comPonto(c.n))}${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>
      ${c.rt ? `<p class="od-rt-rodape">Responsável técnico: ${esc(c.rt.responsavel)} · <span class="od-cro">${esc(c.rt.cro)}</span></p>` : ''}
      ${c.creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
      ${comIlustrativas ? '<p class="od-ilus-creditos">Imagens ilustrativas: banco Pexels. Elas não mostram o consultório, a equipe nem resultados de tratamento.</p>' : ''}
    </div>
  </div>
</footer>`;
}

/** Barra fixa do celular: só o agendar (o WhatsApp fica em Dúvidas e Contato). */
const barra = (c) => (c.agenda ? `<div class="barra-agendar" id="barra-agendar"><a class="btn btn-cor" href="${esc(c.urlAgendar)}">${icone('calendario')}<span>${esc(c.t.abertura.cta)}</span></a></div>` : '');

// ─── Página ───────────────────────────────────────────────────────────────────
/**
 * Seções: as principais (tratamentos, sobre e "para cada momento") na ordem da variação da clínica ("sobre" só abre
 * a página com foto de verdade); depois equipe, estrutura, agendamento, dúvidas, contato e final. Entram só as que têm
 * conteúdo de verdade. Fundos alternados e o agendamento em destaque (seção invertida).
 */
function blocosDe(c) {
  const t = c.t;
  const principais = {
    tratamentos: c.vitrine.length ? { tipo: 'tratamentos', id: 'catalogo', nav: t.catalogo.rotulo && t.catalogo.rotulo.length <= 14 ? t.catalogo.rotulo : 'Tratamentos' } : null,
    sobre: { tipo: 'sobre', id: 'sobre', nav: 'Sobre' },
    experiencia: { tipo: 'experiencia', id: 'experiencia' }
  };
  let ordem = [...c.od.vr.ordem];
  if (ordem[0] === 'sobre' && !c.od.fotos.sobre) ordem = ['tratamentos', 'sobre', 'experiencia'];
  const blocos = ordem.map(k => principais[k]).filter(Boolean);
  if (!c.od.pessoa && c.agenda && c.demo().profissionais.some(p => p.ativo !== false)) blocos.push({ tipo: 'equipe', id: 'equipe', nav: 'Equipe' });
  if (c.od.fotos.galeria.length >= 3) blocos.push({ tipo: 'estrutura', id: 'estrutura', nav: 'Estrutura' });
  blocos.push({ tipo: 'agende', fixo: 'inv' });
  if (t.perguntas && (t.perguntas.itens || []).length >= 2) blocos.push({ tipo: 'perguntas', id: 'duvidas', nav: 'Dúvidas' });
  blocos.push({ tipo: 'localizacao', id: 'contato', nav: 'Contato' });
  blocos.push({ tipo: 'final', fixo: 'final' });
  let ultimo = 'alt';
  for (const b of blocos) {
    if (b.fixo) { b.tom = b.fixo; continue; }
    b.tom = ultimo === 'base' ? 'alt' : 'base';
    ultimo = b.tom;
  }
  return blocos;
}

// ─── Estrutura própria (projeto.arte) ─────────────────────────────────────────
/** A estrutura própria guardada no projeto ou null (as prévias de antes dela montam a página de sempre). */
/** As fotos do banco que os últimos sites mostravam quando este foi criado (só no motor de direção criativa). */
function bancoRecentesDe(projeto) {
  const dna = projeto && projeto.criativo;
  return dna && Array.isArray(dna.banco_recentes) ? dna.banco_recentes.filter(x => typeof x === 'string') : [];
}
function arteDe(projeto) {
  const a = projeto && projeto.arte;
  return a && a.versao === 1 && typeof a.topo === 'string' && Array.isArray(a.secoes) && a.secoes.length ? a : null;
}
const moduloPedido = (arte, tipo) => ((arte.secoes.find(s => s.tipo === tipo) || {}).modulo || '');
const gruposDe = (itens) => new Set(itens.map(x => x.grupo)).size;
/**
 * O módulo que a página consegue montar com o conteúdo e as fotos de verdade (o site oficial pode ter menos
 * tratamentos ou outra foto): o pedido, ou o desenho de sempre daquela seção.
 */
function moduloDaPagina(c, tipo, modulo) {
  const n = c.vitrine.length;
  if (tipo === 'tratamentos') {
    if (modulo === 'abas') return n >= 5 && gruposDe(c.vitrine) >= 2 && gruposDe(c.vitrine) <= 6 ? 'abas' : 'cartoes';
    if (modulo === 'carrossel') return n >= 4 ? 'carrossel' : 'cartoes';
    if (modulo === 'destaque') return n >= 3 ? 'destaque' : 'cartoes';
    if (modulo === 'lista') return n >= 2 ? 'lista' : 'cartoes';
    return 'cartoes';
  }
  if (tipo === 'clinica') {
    const foto = fotoDoSobre(c);
    if (modulo === 'faixa') return foto && deitada(foto) ? 'faixa' : 'lado';
    return modulo === 'manifesto' ? 'manifesto' : 'lado';
  }
  if (tipo === 'momentos') return modulo === 'lista' ? 'lista' : 'cartoes';
  if (tipo === 'final') {
    if (!fotoDoFinal(c)) return 'cor';
    return ['dividido', 'cartao'].includes(modulo) ? modulo : 'foto';
  }
  return modulo || E.CATALOGO[tipo][0];
}
// Tipo da estrutura → a seção da página (as mesmas funções da página de sempre, com os módulos novos)
const SECAO_DA_ARTE = {
  tratamentos: 'tratamentos', clinica: 'sobre', momentos: 'experiencia', equipe: 'equipe', estrutura: 'estrutura', agende: 'agende',
  faixa_agenda: 'faixa', duvidas: 'perguntas', localizacao: 'localizacao'
};
const ID_DA_ARTE = { tratamentos: 'catalogo', clinica: 'sobre', momentos: 'experiencia', equipe: 'equipe', estrutura: 'estrutura', duvidas: 'duvidas', localizacao: 'contato' };
/**
 * Seções na ordem da estrutura própria, só as que têm conteúdo de verdade. O que tem conteúdo e ficou de fora (o site
 * oficial pode ter a equipe ou a estrutura que a demonstração não tinha) entra na posição de sempre. Fundos: claro e
 * suave alternados, o agendamento invertido, a faixa de agendamento na cor da marca e o final com foto ou na cor.
 */
function blocosDaArte(c) {
  const t = c.t;
  const arte = c.od.arte;
  const tem = {
    tratamentos: c.vitrine.length > 0,
    clinica: true,
    momentos: true,
    equipe: Boolean(!c.od.pessoa && c.agenda && c.demo().profissionais.some(p => p.ativo !== false)),
    estrutura: c.od.fotos.galeria.length >= 3,
    agende: true,
    faixa_agenda: Boolean(c.agenda),
    duvidas: Boolean(t.perguntas && (t.perguntas.itens || []).length >= 2),
    localizacao: true
  };
  const ordem = [];
  for (const s of arte.secoes) if (tem[s.tipo] && !ordem.includes(s.tipo)) ordem.push(s.tipo);
  for (const tipo of E.CANONICA) {
    if (!tem[tipo] || tipo === 'faixa_agenda' || ordem.includes(tipo)) continue;
    const antes = E.CANONICA.slice(0, E.CANONICA.indexOf(tipo)).reverse().find(x => ordem.includes(x));
    ordem.splice(antes ? ordem.indexOf(antes) + 1 : 0, 0, tipo);
  }
  // A faixa de agendamento nunca abre a página, nunca encosta no agende e nunca fica logo antes do final
  const iF = ordem.indexOf('faixa_agenda');
  if (iF >= 0 && (iF === 0 || iF === ordem.length - 1 || ordem[iF - 1] === 'agende' || ordem[iF + 1] === 'agende')) ordem.splice(iF, 1);
  // A clínica só abre a página com foto real (e nunca em faixa: seriam duas fotos grandes seguidas)
  if (ordem[0] === 'clinica' && ordem.length > 1 && (!c.od.fotos.sobre || moduloDaPagina(c, 'clinica', moduloPedido(arte, 'clinica')) === 'faixa')) ordem.splice(1, 0, ordem.shift());
  const navTrat = t.catalogo.rotulo && t.catalogo.rotulo.length <= 14 ? t.catalogo.rotulo : 'Tratamentos';
  const NAV = { tratamentos: navTrat, clinica: 'Sobre', equipe: 'Equipe', estrutura: 'Estrutura', duvidas: 'Dúvidas', localizacao: 'Contato' };
  const blocos = ordem.map((tipo) => {
    const modulo = moduloDaPagina(c, tipo, moduloPedido(arte, tipo));
    const b = { tipo: SECAO_DA_ARTE[tipo], arte: `${tipo}:${modulo}`, modulo };
    if (ID_DA_ARTE[tipo]) b.id = ID_DA_ARTE[tipo];
    if (NAV[tipo]) b.nav = NAV[tipo];
    if (tipo === 'agende') b.fixo = 'inv';
    if (tipo === 'faixa_agenda') b.fixo = 'cor';
    return b;
  });
  const fim = moduloDaPagina(c, 'final', moduloPedido(arte, 'final'));
  blocos.push({ tipo: 'final', fixo: 'final', arte: `final:${fim}`, modulo: fim });
  let ultimo = 'alt';
  for (const b of blocos) {
    if (b.fixo) { b.tom = b.fixo; continue; }
    b.tom = ultimo === 'base' ? 'alt' : 'base';
    ultimo = b.tom;
  }
  return blocos;
}

/**
 * As fotos da página: as do Google como antes (bb.fotosDoSite) e, do banco de imagens ilustrativas, o que falta: a
 * abertura (sem foto boa do Google), a imagem do "Sobre" (clínica sem foto real), a de "Para cada momento", a da chamada
 * final e a de cada tratamento. Nada do banco quase igual a uma foto do Google da página.
 */
// ─── Fotos autorizadas pelo consultório (só no site oficial) ──────────────────
const ORDEM_LOCAL = ['recepcao', 'ambiente', 'sala', 'fachada', 'equipamentos'];
const deitada = (f) => f.w >= f.h * 1.15;
const COM_RETRATO = ['arco', 'organica', 'dividida'];
/** Véu da abertura imersiva pela claridade da parte de baixo da foto (1 a 3, como nas imagens do banco). */
function veuDe(luz) {
  const l = Number.isFinite(Number(luz)) ? Number(luz) : 0.5;
  return Math.max(1, Math.ceil(3 * Math.max(0, Math.min(1, (l - 0.3) / 0.5))));
}
/** As fotos autorizadas que o site oficial recebeu (src/agenda/contas.js fotosDoSite), conferidas; null sem nenhuma. */
function autorizadasDe(x) {
  const ok = (f) => Boolean(f && f.aut && /^[a-f0-9]{12}$/.test(String(f.id)) && f.w > 0 && f.h > 0);
  const a = {
    rt: x && ok(x.rt) ? x.rt : null,
    profs: (x && Array.isArray(x.profs) ? x.profs : []).filter(p => p && p.id && p.nome && ok(p.foto)),
    consultorio: (x && Array.isArray(x.consultorio) ? x.consultorio : []).filter(ok)
  };
  return a.rt || a.profs.length || a.consultorio.length ? a : null;
}
/**
 * Onde entra cada foto autorizada (cada uma uma vez só na página):
 * - abertura: o retrato do dentista do nome da empresa (nas composições arco, orgânica ou dividida da identidade) ou uma
 *   foto do consultório deitada (a recepção primeiro); o mosaico só com três fotos do consultório (senão, dividida);
 * - Sobre: o retrato do dentista do nome da empresa (se não abriu a página) ou uma foto do consultório;
 * - responsável técnico e equipe: o retrato de cada um;
 * - o que sobra do consultório vai para a Estrutura e a chamada final (fotosDaPagina).
 */
function autorizadasDaPagina(c, aut, { pessoa, vr, comp }) {
  const usadas = new Set();
  const tirar = (f) => { if (f) usadas.add(f.id); return f || null; };
  const livres = () => aut.consultorio.filter(f => !usadas.has(f.id)).sort((a, b) => ORDEM_LOCAL.indexOf(a.local) - ORDEM_LOCAL.indexOf(b.local));
  const retratoDe = (nome) => (aut.profs.find(p => rtEhAPessoa({ responsavel: p.nome }, { nome })) || {}).foto || null;
  // O retrato do dentista do nome da empresa: o do responsável técnico (quando é ele) ou o do profissional com esse nome
  const daPessoa = pessoa ? ((aut.rt && c.rt && rtEhAPessoa(c.rt, pessoa) ? aut.rt : null) || retratoDe(pessoa.nome)) : null;
  const base = comp === 'painel' ? vr.comps[0] : comp;
  let topo = null;
  let compTopo = comp;
  let extras = [];
  if (daPessoa) {
    const cp = [base, ...vr.comps].find(x => COM_RETRATO.includes(x));
    if (cp) { topo = tirar(daPessoa); compTopo = cp; }
  }
  if (!topo) {
    const lista = livres();
    const f = lista.find(deitada) || (COM_RETRATO.includes(base) ? lista[0] : null);
    if (f) {
      compTopo = base;
      if (base === 'mosaico') {
        const outras = lista.filter(x => x !== f);
        if (outras.length >= 2) extras = outras.slice(0, 2);
        else compTopo = 'dividida';
      }
      topo = tirar(f);
      extras.forEach(tirar);
    }
  }
  const sobre = (daPessoa && !usadas.has(daPessoa.id) ? tirar(daPessoa) : null)
    || tirar(livres().find(f => ['sala', 'recepcao', 'ambiente'].includes(f.local)) || livres()[0] || null);
  // Responsável técnico que não é o dentista do nome da empresa: o retrato dele (o enviado como RT ou o de profissional)
  const rt = c.rt && !rtEhAPessoa(c.rt, pessoa) ? tirar(aut.rt || retratoDe(c.rt.responsavel)) : null;
  const equipe = {};
  for (const p of aut.profs) if (!usadas.has(p.foto.id)) equipe[p.id] = tirar(p.foto);
  return { topo, compTopo, extras, sobre, rt, equipe, resto: livres() };
}

/**
 * arte: a estrutura própria (ou null, a página de sempre). Com ela, a abertura segue a composição escolhida (com a foto
 * do Google, só o recorte da dividida muda: arco, orgânica ou reta) e o banco entrega o que os módulos pedem: foto
 * deitada para a clínica em faixa, nenhuma para "Para cada momento" em lista, qualquer uma para o final dividido.
 */
function fotosDaPagina(c, { chave, id, pessoa, vr, arte = null }) {
  let comp = composicaoDe(c);
  let fotos = bb.fotosDoSite(c, comp);
  if (comp === 'mosaico' && fotos.hero.length < 2) { comp = 'dividida'; fotos = bb.fotosDoSite(c, comp); }
  if (arte && comp === 'dividida' && ['arco', 'organica'].includes(arte.topo)) comp = arte.topo;
  const mod = (tipo) => (arte ? moduloPedido(arte, tipo) : '');
  const dh = (f) => ((c.pv.fotos || [])[f.k] || {}).dh;
  // Site oficial com fotos autorizadas pelo consultório: elas vêm antes das do Google (que vão para a Estrutura)
  const vrTopo = arte ? { ...vr, comps: [...new Set([arte.topo, ...vr.comps])].filter(x => x !== 'painel') } : vr;
  const aut = c.aut ? autorizadasDaPagina(c, c.aut, { pessoa, vr: vrTopo, comp }) : null;
  if (aut) {
    const deslocadas = [];
    if (aut.topo) {
      if (comp !== 'painel' && c.capa) deslocadas.push(c.capa, ...fotos.hero);
      comp = aut.compTopo;
      fotos = { ...fotos, hero: aut.extras };
    }
    if (aut.sobre && fotos.sobre) deslocadas.push(fotos.sobre);
    // Estrutura: as do consultório que sobram, depois as do Google (múltiplo de 3, até 9); a final: uma que sobrar
    const todas = [...aut.resto, ...deslocadas, ...fotos.galeria];
    const n = todas.length >= 3 ? Math.min(9, todas.length - (todas.length % 3)) : 0;
    const sobra = todas.slice(n);
    const final = sobra.filter(ehAut).find(deitada) || sobra.find(ehAut) || fotos.final || sobra.find(f => !ehAut(f)) || null;
    fotos = { ...fotos, sobre: aut.sobre || fotos.sobre, galeria: todas.slice(0, n), final };
  }
  const dhDe = (f) => (ehAut(f) ? f.dh : dh(f));
  const evitar = (aut ? [aut.topo || (comp === 'painel' ? null : c.capa), ...fotos.hero, fotos.sobre, ...fotos.galeria, fotos.final]
    : [c.capa, ...fotos.hero, fotos.sobre, ...fotos.galeria, fotos.final]).filter(Boolean).map(dhDe).filter(Boolean);
  const topoBanco = !arte ? [...new Set([...vr.comps, 'dividida'])] : arte.topo === 'painel' ? [] : [...new Set([arte.topo, 'dividida'])];
  const banco = il.disponivel(c.r) ? il.escolher({
    chave, idt: id, pessoa: Boolean(pessoa),
    topo: comp === 'painel' ? topoBanco : [],
    extrasTopo: { mosaico: 2 },
    sobre: !pessoa && !fotos.sobre,
    sobreDeitada: mod('clinica') === 'faixa',
    experiencia: mod('momentos') !== 'lista',
    final: !fotos.final,
    finalDeitada: mod('final') !== 'dividido',
    tratamentos: c.vitrine.map(x => ({ id: x.info.id, tema: x.info.foto })),
    evitar,
    ...(arte ? { poupar: true } : {}),
    // Motor de direção criativa: as fotos do banco dos últimos sites, guardadas no DNA quando o site foi criado (a
    // página não muda depois, quando outros sites saem)
    recentes: bancoRecentesDe(c.projeto)
  }) : null;
  let capa = aut && aut.topo ? aut.topo : comp === 'painel' ? null : c.capa;
  let extrasTopo = fotos.hero;
  if (comp === 'painel' && banco && banco.topo) {
    comp = banco.comp;
    capa = banco.topo;
    extrasTopo = banco.extras;
    if (comp === 'mosaico' && extrasTopo.length < 2) comp = 'dividida';
  }
  if (banco) c.vitrine.forEach((x, n) => { x.foto = banco.tratamentos[n] || null; });
  return { comp, capa, extrasTopo, fotos, banco, aut, capaTipo: !capa ? 'nenhuma' : ehBanco(capa) ? 'banco' : ehAut(capa) ? 'autorizada' : 'google' };
}

/**
 * O contexto da página da odontologia (P.contexto com a identidade, as fotos e, quando há, a estrutura própria).
 * semArte: monta como a página de sempre (os fatos para escolher a estrutura).
 */
function contextoOd(lead, opts = {}) {
  const c = P.contexto(lead, opts);
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  const id = identidadeDe(c.d, lead);
  const pessoa = T.pessoaDe(c.n);
  const chave = String(lead.id || c.pv.slug || c.n);
  const vr = variacaoDe(chave, id);
  c.t = { ...c.t, perguntas: perguntasDoSite(c) };
  // Site oficial: o responsável técnico e o CRO da versão oficial (a exportação só sai com os dois)
  const k = opts.consultorio;
  c.rt = c.oficial && k && k.responsavel && k.cro ? k : null;
  // Site oficial: as fotos autorizadas pelo consultório na ficha (a demonstração nunca as recebe nem tem a rota delas)
  c.aut = c.oficial && c.r.odFoto ? autorizadasDe(opts.fotosAutorizadas) : null;
  c.vitrine = vitrineDe(c);
  const arte = opts.semArte ? null : arteDe(c.projeto);
  const f = fotosDaPagina(c, { chave, id, pessoa, vr, arte });
  c.od = {
    id, idt: IDENTIDADES[id], pessoa, chave, vr, comp: f.comp, capa: f.capa, extrasTopo: f.extrasTopo, capaTipo: f.capaTipo,
    fotos: f.fotos, banco: f.banco, aut: f.aut, invBase: cores.base === 'escuro' ? 'claro' : 'escuro',
    mono: monogramaDe(c.n), arte
  };
  // Com fotos autorizadas, algumas do Google podem sair da página: os créditos ficam só com as que aparecem
  if (f.aut) {
    const google = [f.capa, ...f.extrasTopo, f.fotos.sobre, ...f.fotos.galeria, f.fotos.final].filter(x => x && !ehAut(x) && !ehBanco(x));
    c.creditos = [...new Set(google.map(x => x.autor).filter(Boolean))];
  }
  return { c, cores };
}

function pagina(lead, opts = {}) {
  const { c, cores } = contextoOd(lead, opts);
  const { id, pessoa, vr, comp, arte } = c.od;
  const t = c.t;
  const blocos = arte ? blocosDaArte(c) : blocosDe(c);
  const RENDER = {
    tratamentos: (b) => tratamentos(c, b.tom, b.modulo),
    sobre: (b) => (b.modulo === 'faixa' ? clinicaFaixa(c, b.tom) : b.modulo === 'manifesto' ? clinicaManifesto(c, b.tom) : sobre(c, b.tom)),
    experiencia: (b) => (b.modulo === 'lista' ? momentosLista(c, b.tom) : experiencia(c, b.tom)),
    equipe: (b) => equipe(c, b.tom),
    estrutura: (b) => estrutura(c, b.tom),
    agende: (b) => agende(c, b.tom),
    faixa: () => faixaAgenda(c),
    perguntas: (b) => duvidas(c, b.tom),
    localizacao: (b) => localizacao(c, b.tom),
    final: (b) => (b.modulo === 'dividido' ? finalDividido(c) : b.modulo === 'cartao' ? finalCartao(c) : final(c))
  };
  // Estrutura própria: cada seção diz qual módulo é (a conferência no navegador mede por seção e a correção sabe o que trocar)
  const marcar = (rotulo, html) => (arte && html ? html.replace('<section ', `<section data-arte="${esc(rotulo)}" `) : html);
  const corpo = `${marcar(`topo:${comp}`, abertura(c))}
  ${blocos.map(b => marcar(b.arte, RENDER[b.tipo](b))).filter(Boolean).join('\n  ')}`;
  const janelasTr = janelasDosTratamentos(c);
  const comIlustrativas = /data-ilustrativa="/.test(corpo + janelasTr);
  let links = blocos.filter(b => b.nav).map(b => [`#${b.id}`, b.nav]);
  if (links.length > 5) links = links.filter(([h]) => h !== '#estrutura');
  const { preload, par: parF, arquivos: arqsF } = temas.fontesDoPar(c.d.fontes, '');
  // Além da fonte do título: o itálico do destaque do título (quando há um) e o texto, para a abertura não pular
  // quando as fontes chegam (o bloco do topo é centralizado: uma linha a mais move tudo)
  const [famTxt, [[pesoTxt, estTxt]]] = parF.txt;
  const italTit = parF.italico && /\*[^*]+\*/.test(t.abertura.titulo || '') ? parF.tit[1].find(([, e]) => e === 'italic') : null;
  const fontesExtras = [
    italTit ? `fontes/${parF.tit[0]}-${italTit[0]}-italico.woff2` : '',
    `fontes/${famTxt}-${pesoTxt}${estTxt === 'italic' ? '-italico' : ''}.woff2`
  ].filter(a => a && a !== preload && arqsF.includes(a));
  const capa = c.od.capa;
  let capaPreload = '';
  if (capa && comp !== 'painel') {
    capaPreload = ehBanco(capa)
      ? il.preload(c.r, capa, tamanhoDaCapa(c, comp))
      : ehAut(capa)
        ? `<link rel="preload" as="image" href="${esc(c.r.odFoto(capa.id, 800))}" imagesrcset="${srcsetAut(c, capa)}" imagesizes="${tamanhoDaCapa(c, comp)}" fetchpriority="high">`
        : `<link rel="preload" as="image" href="${esc(c.r.foto(capa.k, 800))}" imagesrcset="${LARGURAS.map(w => `${esc(c.r.foto(capa.k, w))} ${w}w`).join(', ')}" imagesizes="${tamanhoDaCapa(c, comp)}" fetchpriority="high">`;
  }
  const url = c.base && !c.oficial ? `${c.base}/p/${c.pv.slug}` : '';
  let ogImg = '';
  if (c.base && !c.oficial && capa) ogImg = ehBanco(capa) ? (capa.arquivos.og ? `${c.base}${il.url(c.r, capa.arquivos.og)}` : '') : `${c.base}/p/${c.pv.slug}/foto/${capa.k}/1200`;
  const classes = ['od', `id-${id}`, `comp-${comp}`, `forma-${c.od.idt.forma}`, `cantos-${c.d.cantos}`, `base-${cores.base}`, `par-${c.d.fontes}`, `ab-${c.d.abertura}`,
    pessoa ? 'od-pessoa' : 'od-clinica', c.agenda ? 'com-agenda' : '', `capa-${c.od.capaTipo}`, vr.espelho ? 'od-espelho' : '', `od-mc-${vr.mc}`, arte ? 'od-arte' : ''].filter(Boolean).join(' ');
  const pacotes = require('../agenda/paginas');
  const cssOd = c.r.od || pacotes.rota('odontologia.css');
  const jsOd = c.r.odJs || pacotes.rota('odontologia.js');
  // Lightbox: só as fotos da estrutura (sem as repetidas)
  const janelas = P.janelas({ ...c, galeria: c.od.fotos.galeria, tem: (tipo) => (tipo === 'galeria' ? blocos.some(b => b.tipo === 'estrutura') : c.tem(tipo)) });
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
${fontesExtras.map(a => `<link rel="preload" href="${esc(c.r.fonteHtml(a))}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="icon" href="${esc(c.r.icone)}" type="image/svg+xml">
<link rel="stylesheet" href="${esc(c.r.css)}">
<link rel="stylesheet" href="${esc(c.r.tema)}">
<link rel="stylesheet" href="${esc(cssOd)}">
<script src="${esc(c.r.js)}" defer></script>
<script src="${esc(jsOd)}" defer></script>
</head>
<body data-modo="${c.oficial ? 'oficial' : 'demo'}" data-nome="${esc(c.n)}"${c.oficial && c.wa ? ` data-wa="${esc(c.wa)}"` : ''}${c.oficial ? '' : ` data-previa="${esc(c.pv.slug || '')}"`}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
${P.faixaGbl(c)}
${topo(c, links, comp === 'imersiva')}
<main id="conteudo">
  ${corpo}
</main>
${rodape(c, comIlustrativas)}
${c.agenda ? `${barra(c)}\n` : ''}${janelasTr}
${janelas}
</body>
</html>`;
}

// ─── Fatos da clínica e a escolha da estrutura própria ───────────────────────
/**
 * O que a clínica tem para a estrutura própria (src/site/odontologia-estrutura.js), na demonstração: identidade,
 * tratamentos e áreas, crianças, agenda, equipe, estrutura, dúvidas e as fotos que a página pode usar (as do Google, e
 * do banco ilustrativo o que ele consegue entregar em cada lugar). lead: com a prévia e o projeto (a estrutura que ele
 * já tiver é ignorada).
 */
function fatosDaClinica(lead, opts = {}) {
  const { c } = contextoOd(lead, { ...opts, semArte: true });
  const { id, pessoa, chave } = c.od;
  let compG = composicaoDe(c);
  let g = bb.fotosDoSite(c, compG);
  if (compG === 'mosaico' && g.hero.length < 2) { compG = 'dividida'; g = bb.fotosDoSite(c, compG); }
  const capaG = compG === 'painel' ? null : c.capa;
  const dh = (f) => ((c.pv.fotos || [])[f.k] || {}).dh;
  const evitar = [capaG, ...g.hero, g.sobre, ...g.galeria, g.final].filter(Boolean).map(dh).filter(Boolean);
  const disp = il.disponivel(c.r);
  const pedir = (o) => il.escolher({ chave, idt: id, pessoa: Boolean(pessoa), extrasTopo: { mosaico: 2 }, tratamentos: c.vitrine.map(x => ({ id: x.info.id, tema: x.info.foto })), evitar, poupar: true, ...o });
  // Abertura: com a foto do Google, a composição é a dela; sem ela, as que o banco consegue montar sem deixar o final
  // sem foto (o mosaico gasta 3 e o banco de uma identidade pode ter só 3 que servem às duas)
  const topo = {};
  for (const comp of E.CATALOGO.topo) {
    if (!disp || capaG) { topo[comp] = false; continue; }
    const r = pedir({ topo: [comp], final: !g.final, finalDeitada: false });
    topo[comp] = r.comp === comp && (comp !== 'mosaico' || r.extras.length >= 2) && Boolean(g.final || r.final);
  }
  // O resto da página com a abertura que a identidade prefere (a escolha de cada lugar quase não depende dela; a
  // página confere de novo com a estrutura escolhida: estruturaDaClinica)
  const compBanco = capaG ? null : ((E.PREFERENCIAS[id] || E.PREFERENCIAS.moderna).topo.find(x => topo[x]) || null);
  const base = { topo: compBanco ? [compBanco] : [], experiencia: true, sobre: !pessoa && !g.sobre, final: !g.final };
  const deitadas = disp ? pedir({ ...base, sobreDeitada: true, finalDeitada: true }) : null;
  const quaisquer = disp ? pedir({ ...base, finalDeitada: false }) : null;
  const nome = semAcento(c.l.name);
  // Nos sites com as fotos reais, também se a foto aceita texto por cima (só a autorizada com o lado calmo)
  const fotoFato = (f) => (f ? { deitada: deitada(f), ...(c.fotos2 ? { texto: Boolean(f.real && f.lc) } : {}) } : null);
  return {
    id, chave, pessoa: Boolean(pessoa),
    nTrat: c.vitrine.length,
    grupos: gruposDe(c.vitrine),
    // um tratamento forte no nome da empresa (ortodontia, implantes...): o destaque
    destaque: c.vitrine.some(x => x.info.reconhecido && ESPECIAIS.includes(x.info.id) && x.info.re.test(nome)),
    criancas: ['infantil', 'familiar'].includes(id) || c.vitrine.some(x => x.info.id === 'infantil') || (c.l.services || []).some(x => x && x.label === 'Bom para crianças' && x.value === true),
    agenda: Boolean(c.agenda),
    equipe: Boolean(!pessoa && c.agenda && c.demo().profissionais.some(p => p.ativo !== false)),
    estrutura: g.galeria.length >= 3,
    duvidas: Boolean(c.t.perguntas && (c.t.perguntas.itens || []).length >= 2),
    clinicaAbre: Boolean(g.sobre),
    google: { capa: Boolean(capaG), comp: capaG ? compG : null, sobre: fotoFato(g.sobre), final: fotoFato(g.final) },
    banco: {
      topo,
      tratamentos: deitadas ? deitadas.tratamentos.filter(Boolean).length : 0,
      sobre: Boolean(quaisquer && quaisquer.sobre),
      sobreDeitada: Boolean(deitadas && deitadas.sobre),
      experiencia: Boolean(deitadas && deitadas.experiencia),
      final: Boolean(deitadas && deitadas.final),
      finalQualquer: Boolean(quaisquer && quaisquer.final)
    }
  };
}

/**
 * Os módulos da estrutura que a página não conseguiu montar como pedido (a foto que o módulo precisa não veio):
 * ['topo:arco', 'clinica:faixa', ...]. lead: com projeto.arte.
 */
function faltasDaArte(lead, opts = {}) {
  const { c } = contextoOd(lead, opts);
  const arte = c.od.arte;
  if (!arte) return [];
  const faltas = [];
  if (arte.topo !== 'painel' && c.od.comp !== arte.topo) faltas.push(`topo:${arte.topo}`);
  for (const tipo of ['tratamentos', 'clinica', 'momentos', 'final']) {
    const m = moduloPedido(arte, tipo);
    if (m && m !== 'cor' && moduloDaPagina(c, tipo, m) !== m) faltas.push(`${tipo}:${m}`);
  }
  return faltas;
}

/**
 * A estrutura própria da clínica para o projeto da prévia (lead.previa.projeto, sem a estrutura): o montador escolhe
 * pelos fatos e a página confere as fotos de verdade; um módulo que ficou sem a foto de que precisa sai e o montador
 * escolhe de novo (até 4 vezes). recentes: as estruturas dos últimos sites de odontologia (do mais novo ao mais velho);
 * restricoes: { evitar: ['clinica:manifesto'...], faixa: true } (a correção automática da montagem).
 * Devolve projeto.arte.
 */
function estruturaDaClinica(lead, { recentes = [], restricoes = {}, livre = false } = {}) {
  const projeto = { ...lead.previa.projeto };
  delete projeto.arte;
  const semArte = { ...lead, previa: { ...lead.previa, projeto } };
  const f = fatosDaClinica(semArte);
  const evitar = [...(restricoes.evitar || [])];
  const semFoto = [];
  let arte = null;
  for (let i = 0; i < 4; i++) {
    arte = E.montar(projeto, f, { recentes, restricoes: { ...restricoes, evitar }, livre });
    const faltam = faltasDaArte({ ...semArte, previa: { ...semArte.previa, projeto: { ...projeto, arte } } }).filter(x => !evitar.includes(x));
    if (!faltam.length) break;
    // O mosaico do banco gasta 3 fotos: quando o final fica sem a dele, sai o mosaico (a abertura continua com foto)
    if (arte.topo === 'mosaico' && !f.google.capa && faltam.some(x => x.startsWith('final:')) && !evitar.includes('topo:mosaico')) {
      evitar.push('topo:mosaico');
      semFoto.push('o final ficava sem foto com a abertura em mosaico; ela saiu');
      continue;
    }
    evitar.push(...faltam);
    semFoto.push(...faltam.map(x => `${x.replace(':', ' ')} ficou sem a foto de que precisa`));
  }
  if (semFoto.length) arte.registro.trocas = [...arte.registro.trocas, ...semFoto.map(x => `fotos: ${x}`)].slice(0, 14);
  return arte;
}

/** Monograma do logo: as iniciais do dentista do nome da empresa ou as da clínica (sem "Clínica", "Odontologia"...). */
function monogramaDe(nome) {
  const pessoa = T.pessoaDe(nome);
  return pessoa ? pessoa.iniciais : bb.monograma(nome, { fora: FORA_DO_MONOGRAMA, reserva: 'O' });
}
const logoMono = (mono) => `<span class="logo-marca od-mono mono-n${Math.min(4, mono.length)}" aria-hidden="true">${esc(mono)}</span>`;

/**
 * O que a página de agendamento da odontologia mostra do consultório (src/agenda/paginas.js e oficial-paginas.js),
 * sem mudar as etapas: o monograma do logo (com a forma da identidade do site) e o quadro ao lado das etapas, a partir
 * de 960 px, embaixo do resumo (o "Continuar" fica sempre à vista): na demonstração, a mesma foto do topo do site (com o
 * crédito do Google ou o selo "Imagem ilustrativa"); no oficial, só texto. Os dois com o nome, os passos e o endereço
 * (e, no oficial, o responsável técnico).
 * c: o contexto da página de agendamento (pagina.contexto); rt: { responsavel, cro } da versão oficial.
 * Devolve { classes, logo, quadro }.
 */
function agendamento(lead, c, { rt = null } = {}) {
  const id = identidadeDe(c.d, lead);
  const mono = monogramaDe(c.n);
  let foto = null;
  if (!c.oficial) {
    const pessoa = T.pessoaDe(c.n);
    const chave = String(lead.id || c.pv.slug || c.n);
    const cc = { ...c };
    cc.vitrine = vitrineDe(cc);
    foto = fotosDaPagina(cc, { chave, id, pessoa, vr: variacaoDe(chave, id), arte: arteDe(c.projeto) }).capa;
  }
  const real = foto && !ehBanco(foto) ? foto : null;
  const figura = foto ? `<figure class="od-agq-foto">${imagem(c, foto, { cls: focoDe(c, foto), sizes: '340px', max: 800 })}${seloDe(foto)}${real && real.autor ? `<figcaption>Foto: ${esc(real.autor)} · Google Maps</figcaption>` : ''}</figure>` : '';
  const passos = ['Escolha o atendimento', 'Escolha o dia e o horário', 'Informe seus dados'];
  const temRt = rt && rt.responsavel && rt.cro;
  const quadro = `<aside class="od-agq${foto ? ' com-foto' : ''}" aria-label="Como agendar">
        ${figura}<div class="od-agq-corpo">
          <p class="od-agq-nome">${logoMono(mono)}<span>${esc(c.n)}</span></p>
          <p class="od-agq-tit">Como agendar</p>
          <ol class="od-agq-passos">${passos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>${c.endereco ? `
          <p class="od-agq-end">${icone('local')}<span>${esc(c.endereco)}</span></p>` : ''}${temRt ? `
          <p class="od-agq-rt">Responsável técnico: ${esc(rt.responsavel)} · <span class="of-cro">${esc(rt.cro)}</span></p>` : ''}
        </div>
      </aside>`;
  return { classes: `od-ag id-${id}`, logo: logoMono(mono), quadro };
}

/** CSS próprio da odontologia no tema de cada site (/p/<código>/estilo.css e tema.css do .zip): as cores da seção invertida. */
function cssTema(lead) {
  const d = lead.previa.projeto.direcao;
  return `.od-inv{${temas.cssCores(temas.coresInvertidas(d.paleta, d.corMarca))}}\n`;
}

module.exports = {
  pagina, cssTema, identidadeDe, composicaoDe, variacaoDe, agendamento, monogramaDe, IDENTIDADES, FORA_DO_MONOGRAMA,
  arteDe, contextoOd, fatosDaClinica, faltasDaArte, estruturaDaClinica
};

// Peças que o motor novo (src/site/criativo/odontologia.js) reaproveita: o conteúdo, as fotos, os dados legais e os
// blocos da odontologia (o desenho de cada peça é do motor novo). Só leitura: a página de sempre não muda.
module.exports.interno = {
  ESPECIAIS, TAMANHOS_ARTE, destino, cta, nota, agendarDe, ehBanco, ehAut, imgAut, srcsetAut, imagem, focoDe, seloDe,
  funcionamentoDoSite, proximos, quandoDe, linksDeHora, selos, miniAgenda, destaqueDe, iconeDo, comEtiqueta, acoesDoItem,
  filtroDe, setasDoCarrossel, janelasDosTratamentos, rtEhAPessoa, cartaoProfissional, blocoRt, situacoesDaPagina,
  fotoDoSobre, legendaDoSobre, iniciaisDe, confirmacoes, mapaIlustrado, fatoLinha, textoDoFinal, fotoDoFinal,
  moduloDaPagina, moduloPedido, blocosDaArte, deitada, veuDe, logoMono
};
