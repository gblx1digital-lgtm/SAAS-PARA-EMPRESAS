/**
 * Site da odontologia (só este nicho: as barbearias ficam em src/site/barbearia.js e os outros em src/site/pagina.js).
 *
 * Usa o mesmo projeto da IA (textos, fotos, paleta, fontes, abertura e cantos), com um visual próprio:
 * - IDENTIDADE: sete linguagens (sofisticada, moderna, familiar, especializada, multidisciplinar, alto padrão e infantil),
 *   pelo começo de direcao.estilo ou, sem ela, pelo nome do consultório e pelo par de fontes. A identidade muda o desenho
 *   dos tratamentos, a forma das fotos, os botões e o movimento; paleta, fontes, abertura e cantos continuam vindo da IA;
 * - abertura com foto do consultório (dividida, editorial, imersiva ou mosaico) ou, sem foto boa, o "painel": o cartão do
 *   consultório e os próximos horários livres (nada de dente gigante nem de foto de banco no lugar do profissional);
 * - tratamentos em vitrine: "Saiba mais" abre uma janela com o texto educativo da biblioteca (src/site/odontologia-tratamentos.js)
 *   e "Agendar" abre o agendamento com o atendimento já escolhido (?servico=s1, s2... na ordem do catálogo);
 * - o profissional: com o nome de um dentista na empresa, o cartão dele com o monograma (sem foto, título, formação ou frase
 *   atribuída); numa clínica, a equipe (na demonstração, os profissionais de exemplo, marcados);
 * - "Sua primeira consulta" com os passos do agendamento e os próximos horários livres; dúvidas; localização com o mapa
 *   ilustrado (o mapa do Google só carrega no clique); chamada final e a barra "Agendar avaliação" no celular.
 *
 * O WhatsApp fica só para dúvidas (Dúvidas e Contato). Sem avaliações, notas ou depoimentos. Sem estilo nem script em linha.
 * CSS em src/site/odontologia.css (tudo dentro de html.od).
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
const M = require('../agenda/motor');
const exemplo = require('../agenda/exemplo');

const { icone } = T;
const { esc, LARGURAS } = P;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ─── Identidades ──────────────────────────────────────────────────────────────
// tratamentos: desenho da vitrine; forma: recorte das fotos (o CSS faz o resto, por html.id-<identidade> e forma-<forma>)
const IDENTIDADES = {
  sofisticada: { nome: 'estética sofisticada', tratamentos: 'lista', forma: 'arco' },
  moderna: { nome: 'moderna', tratamentos: 'cartoes', forma: 'canto' },
  familiar: { nome: 'familiar e acolhedora', tratamentos: 'cartoes', forma: 'organica' },
  especializada: { nome: 'especializada', tratamentos: 'destaque', forma: 'canto' },
  multidisciplinar: { nome: 'multidisciplinar', tratamentos: 'cartoes', forma: 'canto', filtro: true },
  altopadrao: { nome: 'alto padrão', tratamentos: 'lista', forma: 'reta' },
  infantil: { nome: 'infantil', tratamentos: 'cartoes', forma: 'organica' }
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

// Palavras que não entram no monograma do logo (o nicho, títulos, artigos e preposições)
const FORA_DO_MONOGRAMA = new Set(('odontologia odontologica odontologico odonto odontoclinica clinica clinicas consultorio consultorios dental ' +
  'dentista dentistas dr dra doutor doutora centro instituto espaco studio estudio saude oral bucal de da do das dos e o a os as em ltda me ' +
  'eireli cia the and by').split(' '));

/** Composição da abertura: a escolha da IA, com as fotos que existem; sem foto boa, o painel. */
function composicaoDe(c) {
  const ab = c.d.abertura;
  if (!c.capa || ab === 'tipografica') return 'painel';
  if (ab === 'imersiva') return 'imersiva';
  if (ab === 'editorial') return 'editorial';
  if (ab === 'mosaico') return 'mosaico';
  return 'dividida';
}

// ─── Peças ────────────────────────────────────────────────────────────────────
// Sem agendamento online (site exportado sem a versão oficial ativa), o botão leva ao contato
const destino = (c) => c.urlAgendar || '#contato';
const cta = (c, texto, cls) => `<a class="${cls}" href="${esc(destino(c))}"><span>${esc(texto || c.t.abertura.cta)}</span>${icone('seta')}</a>`;
const tomDe = (c, tom) => (tom === 'alt' ? 'secao-alt' : tom === 'inv' ? `od-inv od-inv-${c.od.invBase}` : '');
const comTom = (c, tom) => { const t = tomDe(c, tom); return t ? ` ${t}` : ''; };
const imgDentro = (c, f, opts) => `<span class="od-foto-in">${P.img(c, f, opts)}</span>`;
const nota = (html, cls = '') => `<p class="od-nota${cls ? ` ${cls}` : ''}">${icone('info')}<span>${html}</span></p>`;
const agendarDe = (c, extra = '') => (c.agenda ? `${c.urlAgendar}${extra}` : '#contato');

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

// ─── Topo ─────────────────────────────────────────────────────────────────────
function topo(c, links, transparente) {
  const mono = c.od.mono;
  return `<header class="topo od-topo ${transparente ? 'topo-transparente' : 'topo-solido'}" id="topo">
  <div class="wrap topo-in">
    <a class="logo${c.n.length > 26 ? ' logo-longo' : c.n.length > 17 ? ' logo-medio' : ''}" href="#inicio" aria-label="${esc(c.n)}, início"><span class="logo-marca od-mono mono-n${Math.min(4, mono.length)}" aria-hidden="true">${esc(mono)}</span><span class="logo-nome">${esc(c.n)}</span></a>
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
function textoDaAbertura(c, { claro = false, linha = false } = {}) {
  const t = c.t.abertura;
  const rotulo = t.rotulo ? `<p class="rotulo hero-rotulo">${esc(t.rotulo)}</p>` : '';
  const titulo = `<h1 id="hero-tit" class="hero-tit ${bb.classeTitulo(t.titulo)}">${P.comDestaque(t.titulo)}</h1>`;
  const sub = `<p class="hero-sub">${esc(t.subtitulo)}</p>`;
  const [ancora, rotuloAncora] = c.vitrine.length ? ['#catalogo', 'Conhecer tratamentos'] : ['#sobre', 'Conhecer o consultório'];
  const acoes = `<div class="acoes">${cta(c, t.cta, `btn ${claro ? 'btn-claro' : 'btn-cor'} btn-lg`)}<a class="btn ${claro ? 'btn-vidro' : 'btn-linha'} btn-lg" href="${ancora}"><span>${rotuloAncora}</span></a></div>`;
  if (linha) return `<div class="hero-txt od-ed-txt"><div class="od-ed-cab">${rotulo}${titulo}</div><div class="hero-linha">${sub}${acoes}</div>${selos(c)}</div>`;
  return `<div class="hero-txt">${rotulo}${titulo}${sub}${acoes}${selos(c)}</div>`;
}

/** Cartão "próximo horário livre" sobre a foto da abertura (demonstração) ou o convite para agendar (site oficial). */
function flutuante(c) {
  if (!c.agenda) return '';
  const px = proximos(c, 1);
  if (px && px.horarios.length) {
    const ini = px.horarios[0];
    return `<a class="od-flutua" href="${esc(linkHora(c, px, ini))}">${icone('calendario')}<span><small>Próximo horário livre</small><strong>${esc(`${px.ehHoje ? 'Hoje' : M.textoData(px.data)}, ${M.hhmm(ini)}`)}</strong></span>${icone('seta')}</a>`;
  }
  return `<a class="od-flutua" href="${esc(c.urlAgendar)}">${icone('calendario')}<span><small>Agendamento online</small><strong>Escolha o dia e o horário</strong></span>${icone('seta')}</a>`;
}

/**
 * Abertura sem foto: o cartão do consultório (monograma, nome e lugar) e o cartão dos próximos horários livres, sobre
 * formas suaves nas cores da marca. Nada de ilustração genérica nem de foto de banco no lugar do profissional.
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
        <ul class="od-ch-lista">${px.horarios.map(ini => `<li><a href="${esc(linkHora(c, px, ini))}" aria-label="${esc(`Agendar ${px.servico.nome} ${quandoDe(px)} às ${M.hhmm(ini)}`)}">${M.hhmm(ini)}</a></li>`).join('')}</ul>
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
  const comp = c.od.comp;
  const foco = { centro: 'foco-centro', topo: 'foco-topo', baixo: 'foco-baixo', esquerda: 'foco-esquerda', direita: 'foco-direita' }[c.d.foco] || 'foco-centro';
  const extras = c.od.fotos.hero;
  if (comp === 'imersiva') {
    return `<section class="hero hero-imersiva od-imersiva" id="inicio" aria-labelledby="hero-tit">
    <div class="hero-midia">${P.img(c, c.capa, { cls: `hero-img ${foco}`, eager: true, sizes: '100vw' })}</div>
    <div class="wrap hero-in">${textoDaAbertura(c, { claro: true })}</div>
  </section>`;
  }
  if (comp === 'dividida') {
    return `<section class="hero od-dividida" id="inicio" aria-labelledby="hero-tit">
    <div class="od-dividida-grade">
      <figure class="hero-foto od-capa">${imgDentro(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 960px) 50vw, 100vw' })}${flutuante(c)}</figure>
      <div class="od-dividida-txt">${textoDaAbertura(c)}</div>
    </div>
  </section>`;
  }
  if (comp === 'editorial') {
    const mini = extras[0];
    return `<section class="hero od-editorial" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap">
      ${textoDaAbertura(c, { linha: true })}
      <figure class="hero-foto od-ed-foto">${imgDentro(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 1240px) 1200px, 100vw' })}${mini ? `<span class="od-ed-mini">${P.img(c, mini, { sizes: '(min-width: 768px) 300px, 1px' })}</span>` : ''}</figure>
    </div>
  </section>`;
  }
  if (comp === 'mosaico') {
    return `<section class="hero od-mosaico" id="inicio" aria-labelledby="hero-tit">
    <div class="wrap od-mosaico-in">
      ${textoDaAbertura(c)}
      <div class="od-colagem">
        <figure class="od-c1">${P.img(c, c.capa, { cls: foco, eager: true, sizes: '(min-width: 960px) 32vw, 62vw' })}</figure>
        ${extras.map((f, i) => `<figure class="od-c${i + 2}">${P.img(c, f, { sizes: '(min-width: 960px) 24vw, 46vw' })}</figure>`).join('')}
      </div>
    </div>
  </section>`;
  }
  // Painel: sem foto boa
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
const etiqueta = (i) => (i.origem === 'exemplo' ? '<span class="etq etq-ex">exemplo</span>' : '');
/** A etiqueta "exemplo" (só na demonstração: o site oficial só mostra tratamentos confirmados). */
const comEtiqueta = (c, x) => (x.i.origem === 'exemplo' && !c.oficial ? ` ${etiqueta(x.i)}` : '');
/**
 * Os tratamentos que o site mostra, cada um com o atendimento da agenda (s1, s2... na ordem do catálogo):
 * - demonstração: todos (os de exemplo marcados), com "Agendar" no atendimento de exemplo;
 * - site oficial: só os confirmados (do perfil do Google, ou de exemplo que o consultório ligou na agenda), com
 *   "Agendar" só quando o atendimento está ativo na agenda de verdade.
 */
function vitrineDe(c) {
  const ativos = c.agendaReal ? new Set(c.demo().servicos.filter(s => s.ativo !== false && !s.revisar).map(s => s.id)) : null;
  return c.t.catalogo.itens.map((i, k) => {
    const servico = `s${k + 1}`;
    return { i, k, info: T.informacoesDe(i), servico, agendavel: c.oficial ? Boolean(ativos && ativos.has(servico)) : c.agenda };
  }).filter(x => !c.oficial || x.i.origem !== 'exemplo' || x.agendavel);
}
function acoesDoItem(c, x) {
  const { i, k } = x;
  const saiba = `<button type="button" class="od-saiba" data-janela="tr-${k + 1}" aria-haspopup="dialog"><span>Saiba mais</span><span class="sr"> sobre ${esc(i.nome)}</span></button>`;
  const agendar = c.agenda && x.agendavel ? `<a class="od-agendar" href="${esc(`${c.urlAgendar}?servico=${x.servico}`)}" aria-label="${esc(`Agendar: ${i.nome}`)}"><span>Agendar</span>${icone('seta')}</a>` : '';
  return `<div class="od-trat-acoes">${saiba}${agendar}</div>`;
}
function itemTratamento(c, x, n) {
  return `<li class="od-trat rv rv-d${(n % 3) + 1}" data-cat="${esc(x.i.categoria)}">
          <span class="od-trat-ico" aria-hidden="true">${iconeDo(x)}</span>
          <div class="od-trat-corpo">
            <h3>${esc(x.i.nome)}${comEtiqueta(c, x)}</h3>
            ${x.i.descricao ? `<p class="od-trat-desc">${esc(x.i.descricao)}</p>` : ''}
            ${acoesDoItem(c, x)}
          </div>
        </li>`;
}
function cartaoDestaque(c, x) {
  return `<article class="od-trat-destaque rv" data-cat="${esc(x.i.categoria)}">
        <span class="od-trat-ico" aria-hidden="true">${iconeDo(x)}</span>
        <h3>${esc(x.i.nome)}${comEtiqueta(c, x)}</h3>
        ${x.i.descricao ? `<p class="od-trat-desc">${esc(x.i.descricao)}</p>` : ''}
        ${x.info.reconhecido && x.info.oQueE !== x.i.descricao ? `<p class="od-trat-oque">${esc(x.info.oQueE)}</p>` : ''}
        ${acoesDoItem(c, x)}
      </article>`;
}

function tratamentos(c, tom) {
  const t = c.t.catalogo;
  const lay = c.od.idt.tratamentos;
  const itens = c.vitrine;
  if (!itens.length) return '';
  const cats = t.categorias.filter(cat => itens.some(x => x.i.categoria === cat));
  const filtro = c.od.idt.filtro && cats.length > 1 && itens.length > 4
    ? `<div class="filtro rv" role="group" aria-label="Filtrar por área"><button type="button" class="filtro-btn" aria-pressed="true" data-cat="*">Todos</button>${cats.map(cat => `<button type="button" class="filtro-btn" aria-pressed="false" data-cat="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>`
    : '';
  let corpo;
  if (lay === 'destaque' && itens.length >= 3) {
    const d = destaqueDe(c, itens);
    corpo = `<div class="od-destaque-grade">${cartaoDestaque(c, d)}<ul class="od-trats od-t-lista">${itens.filter(x => x !== d).map((x, n) => itemTratamento(c, x, n)).join('')}</ul></div>`;
  } else {
    corpo = `<ul class="od-trats od-t-${lay === 'destaque' ? 'cartoes' : lay} n${Math.min(itens.length, 9)}">${itens.map((x, n) => itemTratamento(c, x, n)).join('')}</ul>`;
  }
  const comExemplo = itens.some(x => x.i.origem === 'exemplo');
  const aviso = c.oficial ? '' : nota(`Toque em <strong>Saiba mais</strong> para ver o que é cada tratamento e como ele começa.${comExemplo ? ' Os itens marcados como <strong>exemplo</strong> mostram como a lista vai ficar: no site oficial entram só os tratamentos que o consultório faz.' : ''}`, 'rv');
  return `<section class="secao od-tratamentos${comTom(c, tom)}" id="catalogo" aria-labelledby="cat-tit">
    <div class="wrap">
      ${P.cabeca(c, { rotulo: t.rotulo || 'Tratamentos', titulo: t.titulo }, { id: 'cat-tit', texto: t.texto })}
      ${filtro}
      ${corpo}
      ${aviso}
      <div class="acoes rv">${cta(c, c.t.abertura.cta, 'btn btn-cor btn-lg')}</div>
    </div>
  </section>`;
}

/** Janelas "Saiba mais" (uma por tratamento): o que é, quando procurar e como começa, com o aviso e o agendar. */
function janelasDosTratamentos(c) {
  return c.vitrine.map((x) => {
    const { i, k, info } = x;
    const blocos = [['O que é', info.oQueE], ['Quando procurar', info.quando], ['Como começa', info.comeca]].filter(([, x]) => x);
    const id = `tr-${k + 1}`;
    return `<dialog class="od-janela" id="${id}" aria-labelledby="${id}-tit">
  <div class="od-janela-caixa">
    <button class="od-fechar" type="button" data-fechar aria-label="Fechar">${icone('fechar')}</button>
    <span class="od-janela-ico" aria-hidden="true">${icone(info.reconhecido ? info.icone : (i.icone || 'dente'))}</span>
    <p class="od-janela-rotulo">Tratamento${i.origem === 'exemplo' && !c.oficial ? ' de exemplo' : ''}</p>
    <h2 id="${id}-tit">${esc(i.nome)}</h2>
    <dl class="od-info">${blocos.map(([tit, x]) => `<div><dt>${esc(tit)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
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
 * Cartão do profissional (empresa com o nome de um dentista): monograma, nome e "Dentista". Sem foto, título ou frase.
 * No site oficial, com o CRO quando ele é o responsável técnico informado na ativação.
 */
function cartaoProfissional(c) {
  const p = c.od.pessoa;
  const cro = rtEhAPessoa(c.rt, p) ? c.rt.cro : '';
  return `<div class="od-prof rv">
          <span class="od-prof-mono" aria-hidden="true">${esc(p.iniciais)}</span>
          <p class="od-prof-nome">${esc(p.completo)}</p>
          <p class="od-prof-cargo">Dentista${cro ? ` · <span class="od-cro">${esc(cro)}</span>` : ''}</p>
          ${cta(c, c.t.abertura.cta, 'btn btn-cor btn-sm od-prof-btn')}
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
  return `${texto}<div class="od-rt rv">${nome}${linhas.length ? `<dl class="od-rt-dl">${linhas.map(([tit, v]) => `<div><dt>${esc(tit)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</div>`;
}
function sobre(c, tom) {
  const t = c.t.sobre;
  const p = c.od.pessoa;
  const foto = c.od.fotos.sobre;
  const texto = `${t.rotulo ? `<p class="rotulo rv">${esc(t.rotulo)}</p>` : ''}
          <h2 id="sobre-tit" class="rv">${esc(t.titulo)}</h2>
          <p class="od-sobre-p rv">${esc(t.texto)}</p>
          ${t.destaque ? `<p class="od-fato rv">${icone('check')}<span>${esc(t.destaque)}</span></p>` : ''}${blocoRt(c)}
          ${p && !c.oficial ? nota('Na versão oficial entram o CRO, a formação e as especialidades confirmadas pelo consultório.', 'rv') : ''}`;
  const figura = foto ? `<figure class="od-sobre-fig rv"><span class="od-par" data-parallax="0.06">${P.img(c, foto, { sizes: '(min-width: 960px) 46vw, 100vw' })}</span>${foto.autor ? `<figcaption>Foto: ${esc(foto.autor)} · Google Maps</figcaption>` : ''}</figure>` : '';
  const lado = p
    ? `<div class="od-sobre-lado${foto ? ' com-foto' : ''}">${figura}${cartaoProfissional(c)}</div>`
    : figura;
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

/** Equipe da clínica: na demonstração, os profissionais de exemplo (os mesmos do agendamento); no oficial, os cadastrados. */
function equipe(c, tom) {
  const profs = c.demo().profissionais.filter(p => p.ativo !== false);
  if (!profs.length) return '';
  return `<section class="secao od-equipe${comTom(c, tom)}" id="equipe" aria-labelledby="equipe-tit">
    <div class="wrap">
      ${P.cabeca(c, { rotulo: 'Equipe', titulo: 'Quem atende' }, { id: 'equipe-tit', texto: 'Agende com o profissional da sua preferência ou com o primeiro horário livre.' })}
      <ul class="od-equipe-lista n${Math.min(profs.length, 4)}">${profs.map((p, i) => `<li class="od-membro rv rv-d${(i % 3) + 1}">
          <span class="od-membro-av" aria-hidden="true">${esc(p.iniciais || p.nome.replace(/^(dra?\.?\s+)/i, '').charAt(0))}</span>
          <h3>${esc(p.nome)}${p.exemplo ? ' <span class="etq etq-ex">exemplo</span>' : ''}</h3>
          <p class="od-membro-cargo">Dentista${p.cro ? ` · <span class="od-cro">${esc(p.cro)}</span>` : ''}</p>
          ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}
          <a class="btn btn-linha btn-sm od-membro-btn" href="${esc(agendarDe(c, `?profissional=${p.id}`))}"><span>${esc(`Agendar com ${p.nome}`)}</span>${icone('seta')}</a>
        </li>`).join('')}</ul>
      ${profs.some(p => p.exemplo) ? nota('Profissionais de exemplo, só para a demonstração. No site oficial entram os dentistas do consultório, com o CRO, e os horários de cada um.', 'rv') : ''}
    </div>
  </section>`;
}

/** Estrutura do consultório: só com 3 ou mais fotos reais (sem repetir as da abertura e do Sobre). */
function estrutura(c, tom) {
  const fotos = c.od.fotos.galeria;
  if (fotos.length < 3) return '';
  const t = { rotulo: c.t.galeria.rotulo || 'Estrutura', titulo: c.t.galeria.titulo || 'Conheça o consultório' };
  const itens = fotos.map((f, i) => `<li class="g-item rv rv-d${(i % 3) + 1}"><button class="foto" type="button" data-k="${f.k}" data-full="${esc(c.r.foto(f.k, 1200))}" data-leg="${esc(f.autor ? `Foto: ${f.autor} · Google Maps` : '')}" aria-label="Ampliar: ${esc(f.alt)}">${P.img(c, f, { sizes: '(min-width: 960px) 33vw, 50vw' })}<span class="foto-lupa" aria-hidden="true">${icone('ampliar')}</span></button></li>`).join('');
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
        <ul class="agende-horas">${px.horarios.map(ini => `<li><a href="${esc(linkHora(c, px, ini))}" aria-label="${esc(`Agendar ${px.servico.nome} ${quandoDe(px)} às ${M.hhmm(ini)}`)}">${M.hhmm(ini)}</a></li>`).join('')}</ul>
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
          ${fatos.map(f => `<div class="local-linha">${icone(f.icone)}<span>${esc(f.texto)}${f.detalhe ? `: ${esc(f.detalhe)}` : ''}</span></div>`).join('')}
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

// ─── Final, rodapé e barra ────────────────────────────────────────────────────
function final(c, v) {
  const t = { ...c.t.final };
  // Projetos de antes do agendamento online: "pelo formulário" / "pelo WhatsApp" vira o texto padrão da odontologia
  const pd = pj.segmentoDe(c.l).padrao || {};
  if (c.agenda && pd.finalTexto && /formul|whats|mensagem/i.test(t.texto || '')) t.texto = pd.finalTexto;
  const foto = v === 'foto' ? c.od.fotos.final : null;
  return `<section class="secao final od-final final-${foto ? 'foto' : 'cor'}" id="final" aria-labelledby="final-tit">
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
  const mono = c.od.mono;
  return `<footer class="rodape">
  <div class="wrap">
    <div class="rodape-in">
      <div class="rodape-marca"><a class="logo" href="#inicio"><span class="logo-marca od-mono mono-n${Math.min(4, mono.length)}" aria-hidden="true">${esc(mono)}</span><span class="logo-nome">${esc(c.n)}</span></a><p>${esc(c.t.seo.descricao)}</p></div>
      <div><h2 class="rodape-tit">Contato</h2><p>${esc(c.endereco)}</p>${c.telefone ? `<p>${esc(c.telefone)}</p>` : ''}<p class="rodape-links">${c.agenda ? `<a href="${esc(c.urlAgendar)}">${esc(c.t.abertura.cta)}</a>` : ''}${c.mapa ? `<a href="${esc(c.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : ''}${c.insta ? `<a href="${esc(c.insta)}" target="_blank" rel="noopener">Instagram</a>` : ''}</p></div>
    </div>
    <div class="rodape-base">
      <p>© ${ano} ${esc(pj.comPonto(c.n))}${c.oficial ? ' Site criado pela GBL.' : ' Demonstração não oficial criada pela GBL, ainda não publicada pela empresa.'}</p>
      ${c.rt ? `<p class="od-rt-rodape">Responsável técnico: ${esc(c.rt.responsavel)} · <span class="od-cro">${esc(c.rt.cro)}</span></p>` : ''}
      ${c.creditos.length ? `<p>Fotos do Google Maps, publicadas por: ${esc(c.creditos.join(', '))}.</p>` : ''}
    </div>
  </div>
</footer>`;
}

/** Barra fixa do celular: só o agendar (o WhatsApp fica em Dúvidas e Contato). */
const barra = (c) => (c.agenda ? `<div class="barra-agendar" id="barra-agendar"><a class="btn btn-cor" href="${esc(c.urlAgendar)}">${icone('calendario')}<span>${esc(c.t.abertura.cta)}</span></a></div>` : '');

// ─── Página ───────────────────────────────────────────────────────────────────
/**
 * Seções: a mesma ordem em todo consultório (tratamentos, sobre, equipe, estrutura, agendamento, dúvidas, contato e
 * final); entram só as que têm conteúdo de verdade. Fundos alternados e o agendamento em destaque (seção invertida).
 */
function blocosDe(c) {
  const t = c.t;
  const blocos = [
    ...(c.vitrine.length ? [{ tipo: 'tratamentos', id: 'catalogo', nav: t.catalogo.rotulo && t.catalogo.rotulo.length <= 14 ? t.catalogo.rotulo : 'Tratamentos' }] : []),
    { tipo: 'sobre', id: 'sobre', nav: 'Sobre' }
  ];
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

function pagina(lead, opts = {}) {
  const c = P.contexto(lead, opts);
  const cores = temas.cores(c.d.paleta, c.d.corMarca);
  const id = identidadeDe(c.d, lead);
  const pessoa = T.pessoaDe(c.n);
  let comp = composicaoDe(c);
  let fotos = bb.fotosDoSite(c, comp);
  if (comp === 'mosaico' && fotos.hero.length < 2) { comp = 'dividida'; fotos = bb.fotosDoSite(c, comp); }
  c.od = {
    id, idt: IDENTIDADES[id], pessoa, comp, fotos, invBase: cores.base === 'escuro' ? 'claro' : 'escuro',
    mono: pessoa ? pessoa.iniciais : bb.monograma(c.n, { fora: FORA_DO_MONOGRAMA, reserva: 'O' })
  };
  c.t = { ...c.t, perguntas: perguntasDoSite(c) };
  // Site oficial: o responsável técnico e o CRO da versão oficial (a exportação só sai com os dois)
  const k = opts.consultorio;
  c.rt = c.oficial && k && k.responsavel && k.cro ? k : null;
  c.vitrine = vitrineDe(c);
  const t = c.t;
  const blocos = blocosDe(c);
  const varFinal = (c.secoes.find(s => s.tipo === 'final') || {}).variante || 'cor';
  const RENDER = {
    tratamentos: (b) => tratamentos(c, b.tom),
    sobre: (b) => sobre(c, b.tom),
    equipe: (b) => equipe(c, b.tom),
    estrutura: (b) => estrutura(c, b.tom),
    agende: (b) => agende(c, b.tom),
    perguntas: (b) => P.perguntas(c, '', tomDe(c, b.tom)),
    localizacao: (b) => localizacao(c, b.tom),
    final: () => final(c, varFinal)
  };
  const secoes = blocos.map(b => RENDER[b.tipo](b)).filter(Boolean).join('\n  ');
  let links = blocos.filter(b => b.nav).map(b => [`#${b.id}`, b.nav]);
  if (links.length > 5) links = links.filter(([h]) => h !== '#estrutura');
  const { preload } = temas.fontesDoPar(c.d.fontes, '');
  const tamanhos = { imersiva: '100vw', dividida: '(min-width: 960px) 50vw, 100vw', editorial: '(min-width: 1240px) 1200px, 100vw', mosaico: '(min-width: 960px) 32vw, 62vw' };
  const capaPreload = c.capa && comp !== 'painel'
    ? `<link rel="preload" as="image" href="${esc(c.r.foto(c.capa.k, 800))}" imagesrcset="${LARGURAS.map(w => `${esc(c.r.foto(c.capa.k, w))} ${w}w`).join(', ')}" imagesizes="${tamanhos[comp]}" fetchpriority="high">`
    : '';
  const url = c.base && !c.oficial ? `${c.base}/p/${c.pv.slug}` : '';
  const ogImg = c.base && !c.oficial && c.capa ? `${c.base}/p/${c.pv.slug}/foto/${c.capa.k}/1200` : '';
  const classes = ['od', `id-${id}`, `comp-${comp}`, `forma-${c.od.idt.forma}`, `cantos-${c.d.cantos}`, `base-${cores.base}`, `par-${c.d.fontes}`, `ab-${c.d.abertura}`,
    pessoa ? 'od-pessoa' : 'od-clinica', c.agenda ? 'com-agenda' : ''].filter(Boolean).join(' ');
  const pacotes = require('../agenda/paginas');
  const cssOd = c.r.od || pacotes.rota('odontologia.css');
  const jsOd = c.r.odJs || pacotes.rota('odontologia.js');
  // Lightbox: só as fotos da estrutura (sem as repetidas)
  const janelas = P.janelas({ ...c, galeria: fotos.galeria, tem: (tipo) => (tipo === 'galeria' ? blocos.some(b => b.tipo === 'estrutura') : c.tem(tipo)) });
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
<link rel="stylesheet" href="${esc(cssOd)}">
<script src="${esc(c.r.js)}" defer></script>
<script src="${esc(jsOd)}" defer></script>
</head>
<body data-modo="${c.oficial ? 'oficial' : 'demo'}" data-nome="${esc(c.n)}"${c.oficial && c.wa ? ` data-wa="${esc(c.wa)}"` : ''}${c.oficial ? '' : ` data-previa="${esc(c.pv.slug || '')}"`}>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
${P.faixaGbl(c)}
${topo(c, links, comp === 'imersiva')}
<main id="conteudo">
  ${abertura(c)}
  ${secoes}
</main>
${rodape(c)}
${c.agenda ? `${barra(c)}\n` : ''}${janelasDosTratamentos(c)}
${janelas}
</body>
</html>`;
}

/** CSS próprio da odontologia no tema de cada site (/p/<código>/estilo.css e tema.css do .zip): as cores da seção invertida. */
function cssTema(lead) {
  const d = lead.previa.projeto.direcao;
  return `.od-inv{${temas.cssCores(temas.coresInvertidas(d.paleta, d.corMarca))}}\n`;
}

module.exports = { pagina, cssTema, identidadeDe, composicaoDe, IDENTIDADES, FORA_DO_MONOGRAMA };
