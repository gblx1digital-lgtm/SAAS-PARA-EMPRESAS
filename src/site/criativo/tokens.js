/**
 * O CSS próprio de cada site do motor novo (/p/<código>/estilo.css e tema.css, e o assets/tema.css do .zip):
 * 1. as fontes da tipografia escolhida (@font-face, só os arquivos da página);
 * 2. as variáveis de sempre em :root (--fundo, --tinta, --cor, --f-tit...): as páginas de agendamento e do painel e o
 *    .zip usam o mesmo arquivo e ficam com as cores e as fontes do site;
 * 3. os valores do DNA, só dentro do site (html.v3): cores e tons das seções (base, alternado, escuro e cor da marca),
 *    cantos, respiro, largura da grade, botões, títulos, movimento, tratamento das fotos e a cor do véu sobre as fotos
 *    com texto em cima (a força do véu vem da luz de cada foto: classes veu-1 a veu-3 no CSS fixo);
 * 4. nos sites com dna.movel = 'foto' (os feitos a partir dela e os refeitos), a primeira dobra do celular com a foto
 *    antes do texto (src/site/criativo-movel.css; os sites feitos antes ficam como estavam);
 * 5. nos sites com dna.pecas (os novos e os corrigidos pela metodologia nova de qualidade), as peças revistas
 *    (src/site/criativo-pecas.css: a abertura tipográfica com a ilustração e os componentes corrigidos); com dna.pecas
 *    3, também as revistas pela avaliação de verdade com a IA (src/site/criativo-pecas3.css);
 * 6. nos sites com dna.celular (só os que o corretor da metodologia nova ajustou: src/site/criativo/correcao.js), as
 *    alavancas do celular, até 599 px: o tamanho do título da abertura, a altura e o recorte da foto da abertura e o
 *    respiro entre as seções;
 * 7. nos sites com as fotos reais (dna.fotos = 2: src/site/criativo/fotos.js), o estilo delas
 *    (src/site/criativo-fotos.css: o texto do lado calmo da capa e a fachada no lugar do mapa) e o ponto de foco de
 *    cada foto autorizada (o corte nunca tira o que importa);
 *    com a composição da primeira dobra no DNA (dna.dobra_lado e dna.dobra_celular: src/site/criativo/composicao.js),
 *    o lado da foto no computador e o arranjo do celular (src/site/criativo-composicao.css), antes das alavancas do
 *    celular (o item 6 continua valendo por cima dele);
 * 8. o estilo exclusivo da IA, já conferido (src/site/criativo/css-ia.js), por último.
 * O desenho de cada peça está no CSS fixo do motor (src/site/criativo.css): aqui só os valores.
 */
const fs = require('fs');
const path = require('path');
const temas = require('../temas');
const fontes = require('./fontes');
const cores = require('./cores');
const composicao = require('./composicao');

const RAIO = { retos: ['0px', '2px', '0px'], suaves: ['10px', '6px', '14px'], redondos: ['22px', '14px', '28px'] };
const RAIO_BTN = { pilula: '999px', reto: '0px', suave: '10px', chanfrado: '0px' };
// O respiro das seções fica abaixo do limite de vazio da conferência (300 px no computador, 240 no celular)
const RESPIRO = { compacto: 'clamp(48px, 5.5vw, 80px)', medio: 'clamp(64px, 7.5vw, 108px)', amplo: 'clamp(80px, 9vw, 128px)' };
const LARGURA = { centrada: '1180px', assimetrica: '1260px', larga: '1440px' };
const MOVIMENTO = {
  nenhum: ['0s', '0px', '1'], suave: ['.7s', '14px', '1'], deslizar: ['.75s', '28px', '1'], revelar: ['.9s', '18px', '1'], escala: ['.7s', '10px', '.96']
};
const INTENSIDADE = { baixa: 0.6, media: 1 };
const FILTRO = {
  natural: 'none', quente: 'sepia(.14) saturate(1.08) contrast(1.02)', frio: 'saturate(.88) contrast(1.04) brightness(1.02)',
  pb: 'grayscale(1) contrast(1.06)', duotono: 'grayscale(1) contrast(1.1) brightness(1.04)', contraste: 'contrast(1.14) saturate(1.06)',
  suave: 'contrast(.94) saturate(.9) brightness(1.04)'
};

// A primeira dobra do celular com a foto antes do texto (dna.movel = 'foto'), lida uma vez
const MOVEL = fs.readFileSync(path.join(__dirname, '..', 'criativo-movel.css'), 'utf8');
// As peças revistas na metodologia nova (dna.pecas 2 ou mais), lidas uma vez
const PECAS = fs.readFileSync(path.join(__dirname, '..', 'criativo-pecas.css'), 'utf8');
const VERSAO_PECAS = 2;
// As peças revistas pela avaliação de verdade com a IA (dna.pecas 3 ou mais: os sites com as fotos reais a partir desta
// mudança e os que voltam para o robô pela mudança da composição), lidas uma vez
const PECAS3 = fs.readFileSync(path.join(__dirname, '..', 'criativo-pecas3.css'), 'utf8');
const VERSAO_PECAS3 = 3;
// As fotos reais (dna.fotos = 2), lidas uma vez
const FOTOS = fs.readFileSync(path.join(__dirname, '..', 'criativo-fotos.css'), 'utf8');
/** O site tem as fotos reais (a marca dna.fotos): o CSS delas e as regras que só valem para elas. */
const comFotos = (dna) => Boolean(dna && dna.fotos === 2);
/**
 * O ponto de foco de cada foto autorizada (fx e fy em %, da análise da foto), uma regra por foto: o arquivo da foto
 * tem o id dela no nome (na prévia /p/<código>/a/<id>-<largura>.webp e no .zip fotos/<id>-<largura>.webp). O centro
 * não precisa de regra. O recorte que o corretor ajustou no celular (cssDoCelular) continua valendo: é mais específico.
 */
function focos(fotos) {
  return (Array.isArray(fotos) ? fotos : [])
    .filter(f => f && /^[a-f0-9]{12}$/.test(String(f.real || '')) && Number.isFinite(f.fx) && Number.isFinite(f.fy) && !(f.fx === 50 && f.fy === 50))
    .map(f => `html.v3 img[src*="${f.real}-"]{object-position:${Math.max(0, Math.min(100, Math.round(f.fx)))}% ${Math.max(0, Math.min(100, Math.round(f.fy)))}%}`)
    .join('\n');
}
/** O site tem as peças revistas (a marca dna.pecas): o CSS deste arquivo e as mudanças no HTML das peças que dependem dele. */
const comPecas = (dna) => Boolean(dna && Number(dna.pecas) >= VERSAO_PECAS);
/**
 * O site tem as peças revistas pela avaliação de verdade (dna.pecas 3): a numeração das seções em sequência, os próximos
 * horários uma vez só (na abertura), a abertura sem o horário de funcionamento (ele fica só no cartão de localização), os
 * botões da abertura editorial junto do texto e os títulos longos das seções mais baixos no celular.
 */
const comPecas3 = (dna) => Boolean(dna && Number(dna.pecas) >= VERSAO_PECAS3);
/**
 * Peças 3: as páginas de agendamento e do painel (o mesmo tema do site, sem o html.v3) com a marca como no site: o
 * monograma cheio na cor da marca, com o canto da direção, e as cores dos profissionais tiradas da paleta (a avaliação
 * de verdade: "a marca muda de forma entre o site, o agendamento e o painel", e um verde fora da paleta no painel).
 * src/agenda/paginas.js põe o monograma no painel dos sites com a marca. No celular, a faixa das abas do painel se
 * apaga num degradê na borda direita: a aba cortada parece continuar (a quarta rodada: "Profissionais" aparecia
 * cortado como "Pr...", sem sinal de que a faixa rola de lado), e uma seta na borda direita, que some quando a faixa
 * chega ao fim (a quinta rodada: o degradê sozinho não mostrava que a faixa rola). Os botões com a forma dos do site (eram cápsulas no
 * agendamento e retos no site), e o resumo da barra do agendamento em até duas linhas ("Primeiro profissi...").
 */
function agendaDaMarca(dna) {
  // O rodapé das páginas de agendamento e de pedido no tom do rodapé do site (o claro e o de colunas; a quinta rodada,
  // identidade: "o rodapé do agendamento em grafite e o do site em creme")
  const rodapeDoSite = ((dna.plano || []).find(s => s && s.secao === 'rodape') || {}).desenho || 'escuro';
  const rodapeClaro = { claro: '--fundo', colunas: '--alt' }[rodapeDoSite];
  const cantos = (dna.secoes || {}).cantos;
  const raio = cantos === 'redondos' ? '50%' : (RAIO[cantos] || RAIO.suaves)[1];
  return `:is(.pg-agendar,.pg-painel,.pg-pedidos) :is(.logo,.od-agq-nome) .logo-marca.od-mono{display:grid;place-items:center;width:42px;height:42px;border:0;border-radius:${raio};background:var(--cor);color:var(--sobre-cor);font:700 .95rem/1 var(--f-tit);font-style:normal;letter-spacing:.02em;text-transform:uppercase}
:is(.pg-agendar,.pg-painel,.pg-pedidos) :is(.logo,.od-agq-nome) .logo-marca.od-mono.mono-n3{font-size:.8rem}
:is(.pg-agendar,.pg-painel,.pg-pedidos) :is(.logo,.od-agq-nome) .logo-marca.od-mono.mono-n4{font-size:.7rem}
.ag-av.cor-1{background:var(--cor);color:var(--sobre-cor)}
.ag-av.cor-2{background:color-mix(in srgb,var(--cor) 60%,var(--escuro));color:#fff}
.ag-av.cor-3{background:color-mix(in srgb,var(--acento) 45%,var(--escuro));color:#fff}
.ag-av.cor-4{background:color-mix(in srgb,var(--cor) 35%,var(--escuro));color:#fff}
.ag-av.cor-5{background:color-mix(in srgb,var(--acento) 70%,var(--escuro));color:#fff}
.ag-av.cor-6{background:var(--escuro);color:var(--sobre-escuro)}
html:is(.pg-agendar,.pg-painel,.pg-pedidos){--r-btn:${RAIO_BTN[(dna.botoes || {}).forma] || RAIO_BTN.suave}}
.pg-agendar .ag-barra-txt span{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
@media (max-width:1023px){.pg-painel .pn-abas ul{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 56px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 56px),transparent)}.pg-painel .pn-abas ul::after{content:"";flex:0 0 48px}.pg-painel .pn-abas{timeline-scope:--pn-abas}.pg-painel .pn-abas ul{scroll-timeline:--pn-abas inline}.pg-painel .pn-abas::after{content:"›";position:absolute;right:10px;top:50%;width:32px;height:32px;margin-top:-16px;display:grid;place-items:center;padding-bottom:3px;border:1px solid var(--linha);border-radius:50%;background:var(--fundo);box-shadow:0 2px 8px rgba(0,0,0,.12);color:var(--tinta);font:600 22px/1 system-ui,sans-serif;pointer-events:none}@supports (animation-timeline:scroll()){.pg-painel .pn-abas::after{animation:pn-seta linear both;animation-timeline:--pn-abas}}}
@keyframes pn-seta{0%,80%{opacity:1}100%{opacity:0;visibility:hidden}}
${rodapeClaro ? `:is(.pg-agendar,.pg-pedidos) .ag-rodape{background:var(${rodapeClaro});color:var(--tinta-2);border-top:1px solid var(--linha)}:is(.pg-agendar,.pg-pedidos) .ag-rodape :is(.logo,a,.rodape-tit){color:var(--tinta)}:is(.pg-agendar,.pg-pedidos) .ag-rodape .rodape-base{border-top-color:var(--linha);color:var(--suave)}
` : ''}`;
}
// Só fotos reais (dna.reais): as seções sem foto redesenhadas só com tipografia, lidas uma vez
const REAIS = fs.readFileSync(path.join(__dirname, '..', 'criativo-reais.css'), 'utf8');
/**
 * O site segue a regra das fotos reais (a marca dna.reais): nada desenhado no lugar de foto (a ilustração da abertura,
 * os quadros com iniciais e os ícones grandes dos itens saem) e o CSS que redesenha essas seções só com tipografia.
 */
const comReais = (dna) => Boolean(dna && Number(dna.reais) >= 1);

// As alavancas do celular (dna.celular): "padrao" não entra no DNA (fica o de sempre)
const CELULAR_TITULO = { menor: 0.86, maior: 1.12 };
// (lado: a foto em pé ao lado do título, no arranjo 'lado' da composição da primeira dobra: src/site/criativo/composicao.js)
const CELULAR_FOTO = {
  baixa: { proporcao: '21 / 9', max: '30svh', arco: '16 / 9', cheia: 'clamp(440px, 70svh, 640px)', cartao: 'min(30svh, 220px)', colagem: 'min(calc((100vw - 2 * var(--g)) / 12), 5.6svh)', lado: '1 / 1', ladoMax: '34svh' },
  alta: { proporcao: '4 / 3', max: '52svh', arco: '1 / 1', cheia: 'clamp(600px, 96svh, 980px)', cartao: 'min(52svh, 400px)', colagem: 'min(calc((100vw - 2 * var(--g)) / 7.6), 9.4svh)', lado: '2 / 3', ladoMax: '46svh' }
};
const CELULAR_RECORTE = { topo: 'center top', centro: 'center center', baixo: 'center bottom' };
// O espaçamento muda em proporção ao respiro do próprio site no celular (o mínimo de cada RESPIRO, o que vale até
// 599 px), entre 40 e 96 px: o vazio entre duas seções fica abaixo do limite da conferência no celular (240 px)
const RESPIRO_CELULAR = { compacto: 48, medio: 64, amplo: 80 };
const CELULAR_ESPACO = { compacto: 0.72, amplo: 1.25 };
const respiroDoCelular = (espaco, respiro) => Math.round(Math.min(96, Math.max(40, (RESPIRO_CELULAR[respiro] || RESPIRO_CELULAR.medio) * CELULAR_ESPACO[espaco])));
// As fotos da primeira dobra com moldura própria (as outras: a foto de ponta a ponta, o cartão e a colagem)
const FOTOS_DA_DOBRA = ['.c-dobra--dividida .c-dobra-foto', '.c-moldura .c-foto', '.c-dobra-ass .c-dobra-foto', '.c-dobra-let > .c-dobra-foto', '.c-dobra-ed-foto > .c-foto', '.c-dobra-pan > .c-foto']
  .map(s => `html.v3 ${s}`).join(', ');

/**
 * O CSS das alavancas do celular (até 599 px), ou '' sem nenhuma. cel: dna.celular; escala: a dos títulos da
 * tipografia; respiro: o do DNA (dna.secoes.respiro); lado: o site tem o arranjo 'lado' da composição da primeira
 * dobra (a foto em pé ao lado do título: a altura da foto continua em pé, mais baixa ou mais alta).
 */
function cssDoCelular(cel, escala, respiro, lado = false) {
  if (!cel || typeof cel !== 'object') return '';
  const r = [];
  if (CELULAR_TITULO[cel.titulo]) r.push(`html.v3 .c-dobra .hero-tit { --c-tit-escala: ${Math.round(Number(escala || 1) * CELULAR_TITULO[cel.titulo] * 1000) / 1000}; }`);
  const f = CELULAR_FOTO[cel.foto];
  if (f) {
    r.push(`${FOTOS_DA_DOBRA} { aspect-ratio: ${f.proporcao}; max-height: ${f.max}; }`);
    r.push(`html.v3 .c-arco > .c-foto { aspect-ratio: ${f.arco}; max-height: ${f.max}; }`);
    r.push(`html.v3 .c-dobra-col > .c-colagem { aspect-ratio: ${f.proporcao}; max-height: ${f.max}; }`);
    r.push(`html.v3 .c-dobra-col:has(> .c-colagem > .c-mini) { grid-template-rows: repeat(6, ${f.colagem}) auto auto; }`);
    r.push(`html.v3 .c-dobra--ponta, html.v3 .c-dobra--revista { min-height: ${f.cheia}; }`);
    r.push(`html.v3 .c-dobra--cartao .c-dobra-midia { height: ${f.cartao}; }`);
    if (lado) r.push(`html.v3.dc-lado .c-dobra-foto, html.dc-lado .c-moldura .c-foto { aspect-ratio: ${f.lado}; max-height: ${f.ladoMax}; }`);
  }
  if (CELULAR_RECORTE[cel.recorte]) r.push(`html.v3 .c-dobra .c-foto img, html.v3 .c-dobra .c-dobra-foto img, html.v3 .c-dobra .c-dobra-midia img, html.v3 .c-dobra .c-colagem img { object-position: ${CELULAR_RECORTE[cel.recorte]}; }`);
  if (CELULAR_ESPACO[cel.espaco]) r.push(`html.v3 { --c-respiro: ${respiroDoCelular(cel.espaco, respiro)}px; }`);
  return r.length ? `@media (max-width: 599px) {\n${r.map(x => `  ${x}`).join('\n')}\n}\n` : '';
}

/** As variáveis de um tom de seção. */
const varsDoTom = (t) => `--t-fundo:${t.fundo};--t-tinta:${t.tinta};--t-tinta2:${t.tinta2};--t-suave:${t.suave};--t-linha:${t.linha};--t-btn:${t.btn};--t-sobre-btn:${t.sobreBtn};--t-destaque:${t.destaque};--t-acento:${t.acento};--t-cartao:${t.cartao}`;

const rgbDe = (hex) => [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16)).join(', ');

/** O CSS do site. dna: o DNA conferido; r: as rotas (onde ficam as fontes); nicho: o da empresa. Devolve o texto do CSS. */
function css(dna, { r, nicho = '', fotos = [] } = {}) {
  const f = fontes.fontesDe(dna.tipografia, dna.detalhe, '');
  const faces = f.faces.replace(/url\("([^"]+)"\)/g, (m, a) => `url("${r.fonteCss(a)}")`);
  const c = cores.coresDe(dna.paleta);
  const tons = cores.tonsDe(dna.paleta);
  const v = f.vars;
  const legado = `--f-tit:${v['f-tit']};--f-txt:${v['f-txt']};--tit-peso:${v['tit-peso']};--tit-espaco:${v['tit-espaco']};--tit-altura:${v['tit-altura']};--tit-caixa:${v['tit-caixa']};--tit-escala:${v['tit-escala']};--em-estilo:${v['em-estilo']};--txt-forte:${v['txt-forte']}`;
  const [raio, raioPeq, raioFoto] = RAIO[dna.secoes.cantos] || RAIO.suaves;
  const [dur, desloc, escala] = MOVIMENTO[dna.movimento.estilo] || MOVIMENTO.suave;
  const k = INTENSIDADE[dna.movimento.intensidade] || 0.6;
  const deslocK = `${Math.round(parseFloat(desloc) * k)}px`;
  const tokens = [
    `--c-fundo:${c.v.fundo}`, `--c-superficie:${c.v.superficie}`, `--c-alt:${c.v.alt}`, `--c-tinta:${c.v.tinta}`, `--c-tinta2:${c.v.tinta2}`, `--c-suave:${c.v.suave}`,
    `--c-linha:${c.v.linha}`, `--c-linha-forte:${c.v.linhaForte}`, `--c-marca:${c.v.primaria}`, `--c-sobre-marca:${c.v.sobrePrimaria}`, `--c-marca-hover:${c.v.primariaHover}`,
    `--c-marca-texto:${c.v.primariaTexto}`, `--c-marca-suave:${c.v.primariaSuave}`, `--c-acento:${c.v.acento}`, `--c-acento-texto:${c.v.acentoTexto}`,
    `--c-escuro:${tons.escuro.fundo}`, `--c-sobre-escuro:${tons.escuro.tinta}`, `--c-escuro-rgb:${rgbDe(dna.paleta.escuro)}`,
    `--c-f-tit:${v['f-tit']}`, `--c-f-txt:${v['f-txt']}`, `--c-f-det:${v['f-det']}`, `--c-tit-peso:${v['tit-peso']}`, `--c-tit-espaco:${v['tit-espaco']}`,
    `--c-tit-altura:${v['tit-altura']}`, `--c-tit-caixa:${v['tit-caixa']}`, `--c-tit-escala:${v['tit-escala']}`, `--c-em-estilo:${v['em-estilo']}`, `--c-txt-forte:${v['txt-forte']}`,
    `--c-det-estilo:${v['det-estilo']}`, `--c-det-peso:${v['det-peso']}`,
    `--c-raio:${raio}`, `--c-raio-peq:${raioPeq}`, `--c-raio-foto:${raioFoto}`, `--c-raio-btn:${RAIO_BTN[dna.botoes.forma] || '10px'}`,
    `--c-respiro:${RESPIRO[dna.secoes.respiro] || RESPIRO.medio}`, `--c-largura:${LARGURA[dna.secoes.grade] || LARGURA.centrada}`,
    `--c-dur:${dur}`, `--c-desloc:${deslocK}`, `--c-escala:${escala}`, `--c-foto-filtro:${FILTRO[dna.foto.tratamento] || 'none'}`,
    // O fundo de cada tom (os separadores desenham a borda da seção anterior com ele)
    ...Object.entries(tons).map(([nome, t]) => `--c-tom-${nome}:${t.fundo}`)
  ].join(';');
  const tonsCss = Object.entries(tons).map(([nome, t]) => `html.v3 .t-${nome}{${varsDoTom(t)}}`).join('\n');
  // Odontologia: as cores da seção invertida de hoje (as páginas de agendamento usam a mesma regra do tema)
  const inv = nicho === 'odontologia' ? `.od-inv{${temas.cssCores(cores.invertidasDe(dna.paleta))}}\n` : '';
  // O estilo exclusivo da IA num bloco próprio (sempre vale): a conferência no navegador tira e devolve só ele para
  // medir a página com e sem o estilo (src/site/qa-estilo.js)
  return `${faces}
:root{${temas.cssCores(c)};${legado}}
${inv}html.v3{${tokens}}
${tonsCss}
${dna.movel === 'foto' ? MOVEL : ''}${comPecas(dna) ? PECAS : ''}${comFotos(dna) ? `${FOTOS}${focos(fotos)}\n` : ''}${comReais(dna) ? REAIS : ''}${composicao.tem(dna) ? composicao.CSS : ''}${comPecas3(dna) ? `${PECAS3}${agendaDaMarca(dna)}` : ''}${dna.celular ? cssDoCelular(dna.celular, v['tit-escala'], (dna.secoes || {}).respiro, composicao.tem(dna) && dna.dobra_celular === 'lado') : ''}${dna.css ? `@supports (--gbl-ia: 1){\n${dna.css}\n}\n` : ''}`;
}

module.exports = { css, cssDoCelular, focos, comFotos, comReais, REAIS, FOTOS, RAIO, RAIO_BTN, RESPIRO, LARGURA, MOVIMENTO, FILTRO, MOVEL, PECAS, VERSAO_PECAS, comPecas, PECAS3, VERSAO_PECAS3, comPecas3, agendaDaMarca, CELULAR_TITULO, CELULAR_FOTO, CELULAR_RECORTE, CELULAR_ESPACO, RESPIRO_CELULAR };
