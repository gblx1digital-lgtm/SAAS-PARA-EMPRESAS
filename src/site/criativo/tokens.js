/**
 * O CSS próprio de cada site do motor novo (/p/<código>/estilo.css e tema.css, e o assets/tema.css do .zip):
 * 1. as fontes da tipografia escolhida (@font-face, só os arquivos da página);
 * 2. as variáveis de sempre em :root (--fundo, --tinta, --cor, --f-tit...): as páginas de agendamento e do painel e o
 *    .zip usam o mesmo arquivo e ficam com as cores e as fontes do site;
 * 3. os valores do DNA, só dentro do site (html.v3): cores e tons das seções (base, alternado, escuro e cor da marca),
 *    cantos, respiro, largura da grade, botões, títulos, movimento, tratamento das fotos e o véu sobre a foto da
 *    primeira dobra (pela luz da foto);
 * 4. o estilo exclusivo da IA, já conferido (src/site/criativo/css-ia.js), por último.
 * O desenho de cada peça está no CSS fixo do motor (src/site/criativo.css): aqui só os valores.
 */
const temas = require('../temas');
const fontes = require('./fontes');
const cores = require('./cores');

const RAIO = { retos: ['0px', '2px', '0px'], suaves: ['10px', '6px', '14px'], redondos: ['22px', '14px', '28px'] };
const RAIO_BTN = { pilula: '999px', reto: '0px', suave: '10px', chanfrado: '0px' };
const RESPIRO = { compacto: 'clamp(52px, 7vw, 92px)', medio: 'clamp(68px, 9vw, 128px)', amplo: 'clamp(84px, 12vw, 176px)' };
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

/** Véu sobre a foto da primeira dobra (texto claro em cima): mais escuro quanto mais clara a parte de baixo da foto. */
function veu(luz) {
  const k = Math.max(0, Math.min(1, (Number(luz) - 0.25) / 0.5));
  const a = (base, extra) => String(Math.round((base + extra * (Number.isFinite(k) ? k : 0.6)) * 100) / 100);
  return { topo: a(0.34, 0.16), meio: a(0.22, 0.3), base: a(0.66, 0.2) };
}

/** As variáveis de um tom de seção. */
const varsDoTom = (t) => `--t-fundo:${t.fundo};--t-tinta:${t.tinta};--t-tinta2:${t.tinta2};--t-suave:${t.suave};--t-linha:${t.linha};--t-btn:${t.btn};--t-sobre-btn:${t.sobreBtn};--t-destaque:${t.destaque};--t-acento:${t.acento};--t-cartao:${t.cartao}`;

/**
 * O CSS do site. dna: o DNA conferido; r: as rotas (onde ficam as fontes); luzCapa: a luz da foto da primeira dobra
 * (0 a 1; sem foto, nada). Devolve o texto do CSS.
 */
function css(dna, { r, luzCapa = null, nicho = '' } = {}) {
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
  const vu = luzCapa == null ? null : veu(luzCapa);
  const tokens = [
    `--c-fundo:${c.v.fundo}`, `--c-superficie:${c.v.superficie}`, `--c-alt:${c.v.alt}`, `--c-tinta:${c.v.tinta}`, `--c-tinta2:${c.v.tinta2}`, `--c-suave:${c.v.suave}`,
    `--c-linha:${c.v.linha}`, `--c-linha-forte:${c.v.linhaForte}`, `--c-marca:${c.v.primaria}`, `--c-sobre-marca:${c.v.sobrePrimaria}`, `--c-marca-hover:${c.v.primariaHover}`,
    `--c-marca-texto:${c.v.primariaTexto}`, `--c-marca-suave:${c.v.primariaSuave}`, `--c-acento:${c.v.acento}`, `--c-acento-texto:${c.v.acentoTexto}`,
    `--c-escuro:${tons.escuro.fundo}`, `--c-sobre-escuro:${tons.escuro.tinta}`,
    `--c-f-tit:${v['f-tit']}`, `--c-f-txt:${v['f-txt']}`, `--c-f-det:${v['f-det']}`, `--c-tit-peso:${v['tit-peso']}`, `--c-tit-espaco:${v['tit-espaco']}`,
    `--c-tit-altura:${v['tit-altura']}`, `--c-tit-caixa:${v['tit-caixa']}`, `--c-tit-escala:${v['tit-escala']}`, `--c-em-estilo:${v['em-estilo']}`, `--c-txt-forte:${v['txt-forte']}`,
    `--c-det-estilo:${v['det-estilo']}`, `--c-det-peso:${v['det-peso']}`,
    `--c-raio:${raio}`, `--c-raio-peq:${raioPeq}`, `--c-raio-foto:${raioFoto}`, `--c-raio-btn:${RAIO_BTN[dna.botoes.forma] || '10px'}`,
    `--c-respiro:${RESPIRO[dna.secoes.respiro] || RESPIRO.medio}`, `--c-largura:${LARGURA[dna.secoes.grade] || LARGURA.centrada}`,
    `--c-dur:${dur}`, `--c-desloc:${deslocK}`, `--c-escala:${escala}`, `--c-foto-filtro:${FILTRO[dna.foto.tratamento] || 'none'}`,
    ...(vu ? [`--c-veu-topo:${vu.topo}`, `--c-veu-meio:${vu.meio}`, `--c-veu-base:${vu.base}`] : [])
  ].join(';');
  const tonsCss = Object.entries(tons).map(([nome, t]) => `html.v3 .t-${nome}{${varsDoTom(t)}}`).join('\n');
  // Odontologia: as cores da seção invertida de hoje (as páginas de agendamento usam a mesma regra do tema)
  const inv = nicho === 'odontologia' ? `.od-inv{${temas.cssCores(cores.invertidasDe(dna.paleta))}}\n` : '';
  return `${faces}
:root{${temas.cssCores(c)};${legado}}
${inv}html.v3{${tokens}}
${tonsCss}
${dna.css ? `${dna.css}\n` : ''}`;
}

module.exports = { css, veu, RAIO, RAIO_BTN, RESPIRO, LARGURA, MOVIMENTO, FILTRO };
