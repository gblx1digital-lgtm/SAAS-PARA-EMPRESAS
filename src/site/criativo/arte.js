/**
 * A ilustração da primeira dobra tipográfica (só nos sites com a marca dna.pecas: os novos e os corrigidos pela
 * metodologia nova; os sites feitos antes ficam como estavam). Sem foto boa, a abertura deixa de ser só texto e
 * cartõezinhos: ganha um painel com um desenho vetorial do ramo, feito aqui (nada de foto nem de banco de imagens, nada
 * que pareça o estabelecimento ou uma pessoa), com o grafismo da direção ao fundo.
 *
 * - As cores vêm do site, pelas classes (src/site/criativo-pecas.css): o fundo do painel é a cor do botão principal e
 *   o traço é a cor do texto do botão (o par que já tem contraste garantido); o acento e o destaque preenchem os
 *   detalhes, sempre com o contorno.
 * - O desenho é largo (640 x 400), com o objeto principal no centro, dentro da área que aparece nos dois recortes: o
 *   painel alto do computador (4:5) mostra o centro inteiro, um pouco menor e mais alto (o cartão da dobra cobre o
 *   canto de baixo); o painel deitado do celular e do tablet (2:1) mostra também os complementos das laterais.
 * - O grafismo do fundo segue o primeiro elemento da direção que tem desenho aqui (grade, linhas, diagonais,
 *   geométricas, orgânicas, selos ou molduras); sem nenhum, um círculo suave.
 * - Decorativa: aria-hidden, sem texto e sem estilo em linha (a política de segurança das páginas proíbe). Cada site
 *   tem um ângulo próprio do desenho, tirado do código dele (a mesma empresa dá sempre o mesmo desenho).
 */

const TK = require('./tokens');

const r1 = (n) => Math.round(n * 10) / 10;
/** O ponto no círculo (cx, cy, raio) no ângulo em graus (0 = direita, 90 = embaixo: o y do SVG cresce para baixo). */
const P = (cx, cy, r, grau) => { const a = (grau * Math.PI) / 180; return `${r1(cx + r * Math.cos(a))} ${r1(cy + r * Math.sin(a))}`; };

/** Uma folha (lente) com a nervura: centro, comprimento, largura e ângulo em graus. */
function folha(x, y, comp, larg, grau, cls = 'c-arte-de') {
  const a = (grau * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const [nx, ny] = [-uy, ux];
  const A = `${r1(x - (ux * comp) / 2)} ${r1(y - (uy * comp) / 2)}`;
  const B = `${r1(x + (ux * comp) / 2)} ${r1(y + (uy * comp) / 2)}`;
  const C1 = `${r1(x + nx * larg)} ${r1(y + ny * larg)}`;
  const C2 = `${r1(x - nx * larg)} ${r1(y - ny * larg)}`;
  return `<path class="${cls}" d="M ${A} Q ${C1} ${B} Q ${C2} ${A} Z"/><path class="c-arte-fi" d="M ${A} L ${B}"/>`;
}

// ─── Os desenhos de cada nicho ────────────────────────────────────────────────
/** Pizzaria: a pizza vista de cima com uma fatia saindo; manjericão e tomate nas laterais. */
function pizzaria() {
  const R = 128;
  const r = 110;
  const corpo = `M 320 200 L ${P(320, 200, R, 30)} A ${R} ${R} 0 1 1 ${P(320, 200, R, -30)} Z`;
  const molho = `M ${P(320, 200, r, 30)} A ${r} ${r} 0 1 1 ${P(320, 200, r, -30)}`;
  const cortes = [90, 150, 210, 270].map(g => `M 320 200 L ${P(320, 200, r, g)}`).join(' ');
  const fatia = `M 342 200 L ${P(342, 200, R, 30)} A ${R} ${R} 0 0 0 ${P(342, 200, R, -30)} Z`;
  const fatiaMolho = `M ${P(342, 200, r, 30)} A ${r} ${r} 0 0 0 ${P(342, 200, r, -30)}`;
  const calabresas = [[262, 160], [250, 236], [306, 274], [300, 126], [372, 250], [402, 204]]
    .map(([x, y]) => `<circle class="c-arte-ac" cx="${x}" cy="${y}" r="11"/>`).join('');
  const centro = `<path class="c-arte-tf" d="${corpo}"/><path class="c-arte-fi" d="${molho} ${cortes}"/>
      <path class="c-arte-tf" d="${fatia}"/><path class="c-arte-fi" d="${fatiaMolho}"/>
      ${calabresas}${folha(286, 196, 26, 9, -30)}${folha(338, 288, 24, 8, 40)}${folha(232, 196, 24, 8, 110)}${folha(420, 178, 22, 8, -70)}`;
  // As laterais: um ramo de manjericão e um tomate com orégano
  const ramo = `<path class="c-arte-fi" d="M 96 330 C 104 270 96 210 120 140"/>${folha(84, 280, 40, 13, -60)}${folha(124, 246, 40, 13, -120)}${folha(92, 196, 38, 12, -70)}${folha(132, 160, 34, 11, -110)}`;
  const tomate = `<circle class="c-arte-ac" cx="556" cy="150" r="34"/><path class="c-arte-de" d="M 556 116 l 8 -10 l 2 12 l 12 -2 l -9 9 l 9 9 l -12 -2 l -2 12 l -8 -10 l -8 10 l -2 -12 l -12 2 l 9 -9 l -9 -9 l 12 2 l 2 -12 Z"/>`;
  const oregano = [[520, 262], [548, 298], [586, 254], [604, 318], [72, 96], [140, 360], [530, 342]]
    .map(([x, y]) => `<circle class="c-arte-pt" cx="${x}" cy="${y}" r="3"/>`).join('');
  return { centro, laterais: `${ramo}${tomate}${oregano}` };
}

/** Barbearia: a tesoura aberta no centro; o pente e a navalha nas laterais. */
function barbearia() {
  // As lâminas: da ponta até o eixo (320, 190), afinando; os cabos descem até as argolas
  const lamina = (tx, ty, lado) => {
    const dx = tx - 320;
    const dy = ty - 190;
    const L = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / L, dx / L];
    const b1 = `${r1(320 + nx * 11)} ${r1(190 + ny * 11)}`;
    const b2 = `${r1(320 - nx * 11)} ${r1(190 - ny * 11)}`;
    const c = `${r1(320 + dx * 0.55 + nx * 16 * lado)} ${r1(190 + dy * 0.55 + ny * 16 * lado)}`;
    return `<path class="c-arte-tf" d="M ${tx} ${ty} Q ${c} ${lado > 0 ? b1 : b2} L ${lado > 0 ? b2 : b1} Z"/>`;
  };
  const cabo = (ax, ay) => {
    const dx = ax - 320;
    const dy = ay - 190;
    const L = Math.hypot(dx, dy);
    return `<path class="c-arte-cabo" d="M 320 190 L ${r1(ax - (dx / L) * 32)} ${r1(ay - (dy / L) * 32)}"/>`;
  };
  const centro = `${cabo(266, 292)}${cabo(374, 292)}
      <circle class="c-arte-ac" cx="266" cy="292" r="32"/><circle class="c-arte-fundo-cheio" cx="266" cy="292" r="16"/>
      <circle class="c-arte-ac" cx="374" cy="292" r="32"/><circle class="c-arte-fundo-cheio" cx="374" cy="292" r="16"/>
      ${lamina(242, 56, 1)}${lamina(398, 56, -1)}
      <circle class="c-arte-ac" cx="320" cy="190" r="9"/>
      <path class="c-arte-fi" d="M 432 52 v 22 M 421 63 h 22 M 196 104 v 14 M 189 111 h 14"/>`;
  const dentes = Array.from({ length: 17 }, (_, i) => `M 94 ${108 + i * 12} H 124`).join(' ');
  const pente = `<rect class="c-arte-tf" x="64" y="96" width="30" height="220" rx="10"/><path class="c-arte-fi" d="${dentes}"/>`;
  const navalha = `<path class="c-arte-tf" d="M 500 110 H 588 Q 606 110 606 128 V 146 H 524 Q 500 146 500 122 Z"/>
      <path class="c-arte-ac" d="M 504 138 Q 516 136 520 146 L 572 288 Q 576 304 562 306 Q 552 308 548 296 L 498 152 Q 494 140 504 138 Z"/>
      <circle class="c-arte-pt" cx="512" cy="128" r="4"/>`;
  return { centro, laterais: `${pente}${navalha}` };
}

/** Odontologia: o dente e a escova; o espelho clínico e a hortelã nas laterais (nada de "antes e depois" nem promessa). */
function odontologia() {
  const dente = 'M 250 110 C 250 80 280 70 300 78 C 312 83 328 83 340 78 C 360 70 390 80 390 110 C 391 150 381 182 373 215 '
    + 'C 366 246 362 290 348 300 C 334 309 328 282 325 254 C 323 238 317 238 315 254 C 312 282 306 309 292 300 '
    + 'C 278 290 274 246 267 215 C 259 182 249 150 250 110 Z';
  const cerdas = Array.from({ length: 8 }, (_, i) => `M ${364 + i * 8} 325 V 309`).join(' ');
  const centro = `<path class="c-arte-tf" d="${dente}"/><path class="c-arte-fi" d="M 272 106 C 276 94 288 89 298 93"/>
      <rect class="c-arte-ac" x="206" y="327" width="150" height="14" rx="7"/>
      <rect class="c-arte-tf" x="356" y="325" width="74" height="18" rx="6"/><path class="c-arte-fi" d="${cerdas}"/>
      <circle class="c-arte-fi" cx="414" cy="96" r="10"/><circle class="c-arte-fi" cx="434" cy="126" r="6"/><circle class="c-arte-fi" cx="404" cy="138" r="4"/>`;
  const espelho = `<path class="c-arte-cabo" d="M 116 140 L 150 330"/><circle class="c-arte-ac" cx="104" cy="112" r="30"/><circle class="c-arte-fi" cx="104" cy="112" r="20"/>`;
  const hortela = `<path class="c-arte-fi" d="M 560 340 C 556 280 566 220 548 150"/>${folha(530, 290, 44, 15, -120)}${folha(584, 250, 44, 15, -60)}${folha(536, 200, 40, 13, -115)}${folha(574, 164, 34, 11, -70)}`;
  return { centro, laterais: `${espelho}${hortela}` };
}

const DESENHOS = { pizzaria, barbearia, odontologia };

// ─── O grafismo da direção, ao fundo ─────────────────────────────────────────
const ORDEM_FUNDO = ['grade', 'linhas', 'diagonais', 'geometricas', 'organicas', 'selos', 'molduras'];
const FUNDOS = {
  grade: () => '<defs><pattern id="c-arte-padrao" width="28" height="28" patternUnits="userSpaceOnUse"><circle class="c-arte-pt" cx="14" cy="14" r="1.8"/></pattern></defs>'
    + '<rect class="c-arte-padrao" width="640" height="400" fill="url(#c-arte-padrao)"/>',
  linhas: () => [168, 196, 224, 252, 280, 308].map(r => `<circle class="c-arte-fundo" cx="320" cy="200" r="${r}"/>`).join(''),
  diagonais: () => '<defs><pattern id="c-arte-padrao" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect class="c-arte-pt" width="7" height="24"/></pattern></defs>'
    + '<rect class="c-arte-padrao" width="640" height="400" fill="url(#c-arte-padrao)"/>',
  geometricas: () => '<circle class="c-arte-fundo-cheio" cx="320" cy="200" r="160"/><path class="c-arte-fundo" d="M 548 318 l 34 -58 l 34 58 Z"/><rect class="c-arte-fundo" x="44" y="40" width="46" height="46" transform="rotate(12 67 63)"/>',
  organicas: () => '<path class="c-arte-fundo-cheio" d="M 320 50 C 412 46 480 110 472 198 C 464 290 392 354 304 348 C 212 342 158 276 168 188 C 178 102 236 54 320 50 Z"/>',
  selos: () => '<circle class="c-arte-fundo" cx="320" cy="200" r="174" stroke-dasharray="3 11"/><circle class="c-arte-fundo" cx="320" cy="200" r="188"/>',
  molduras: () => '<rect class="c-arte-fundo" x="18" y="18" width="604" height="364" rx="6"/><rect class="c-arte-fundo" x="32" y="32" width="576" height="336" rx="4"/>',
  nenhum: () => '<circle class="c-arte-fundo-cheio" cx="320" cy="200" r="158"/>'
};
const fundoDe = (dna) => (dna.elementos || []).find(e => ORDEM_FUNDO.includes(e)) || 'nenhum';

/** O código de um texto (o ângulo próprio de cada site). */
function semente(s) {
  let h = 2166136261;
  for (const ch of String(s || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
const ANGULOS = [-10, -5, 0, 5, 10];

/**
 * Tem ilustração: a dobra tipográfica de um site com a marca das peças revistas, num nicho com desenho. dobra: a que
 * o adaptador monta (ele troca pela tipográfica a dobra que pede foto quando não há foto boa). Nunca nos sites com a
 * regra das fotos reais (dna.reais): ali nada é desenhado no lugar de foto, e a abertura sem foto é só tipografia.
 */
const temArte = (dna, dobra) => Boolean(TK.comPecas(dna) && !TK.comReais(dna) && (dobra || dna.primeira_dobra) === 'tipografica' && DESENHOS[dna.nicho]);

/**
 * O painel da ilustração (HTML), ou '' quando o site não tem (sem a marca, outra primeira dobra ou nicho sem desenho).
 * chave: o código do site (o ângulo próprio); dobra: a que o adaptador monta.
 */
function daDobra(dna, chave, dobra) {
  if (!temArte(dna, dobra)) return '';
  const d = DESENHOS[dna.nicho]();
  const fundo = fundoDe(dna);
  const ang = ANGULOS[semente(chave) % ANGULOS.length];
  return `<div class="c-dobra-arte c-arte-${dna.nicho} c-arte-f-${fundo}" aria-hidden="true">
        <svg viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" focusable="false">
          ${FUNDOS[fundo]()}
          <g class="c-arte-lados">${d.laterais}</g>
          <g class="c-arte-obj"><g class="c-arte-pos"><g transform="rotate(${ang} 320 200)">${d.centro}</g></g></g>
        </svg>
      </div>`;
}

module.exports = { DESENHOS, FUNDOS, ORDEM_FUNDO, temArte, daDobra, fundoDe };
