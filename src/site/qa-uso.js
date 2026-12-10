/**
 * O uso do site medido no navegador, dentro da conferência (src/site/qa.js): o que as capturas paradas não mostram.
 *
 * - Desempenho no celular (390 px, tela 2x) com o processador 4 vezes mais lento e a rede 4G simulada: o tempo até o
 *   maior elemento aparecer (LCP), a mudança de layout (CLS), o bloqueio do processador (TBT), o peso inicial e as fotos
 *   maiores que o necessário.
 * - Fluidez na rolagem, no mesmo celular lento: quadros atrasados, mudança de layout ao rolar, o tempo até cada bloco
 *   aparecer depois de entrar na tela (e nada que fique escondido), as animações que estão rodando (duração e
 *   repetição) e as fotos sob demanda (a principal sem atraso).
 * - Os textos da página montada: o texto de cada seção, quantas vezes aparecem o nome e a cidade, frases repetidas,
 *   expressões genéricas, títulos com mais de 4 linhas no celular e as afirmações que não estão na ficha (possível
 *   informação inventada).
 * - O que aparece no computador e some no celular (títulos, botões, horários e formulários).
 * - A demonstração identificada: o aviso no alto e no rodapé e o selo "Imagem ilustrativa" em cada foto do banco.
 *
 * As funções "NaPagina" rodam dentro da página (page.evaluate); as outras analisam o que elas devolvem e dão os tetos
 * de nota (o mesmo formato de src/site/qa.js). Nada disso cria consulta ou pedido: a página fica no modo demonstração.
 */
const regras = require('../ia-regras');

// ─── Na página ────────────────────────────────────────────────────────────────

/** Antes de a página carregar (evaluateOnNewDocument): as tarefas longas, as mudanças de layout, o FCP e o LCP. */
function instrumentar() {
  const u = window.__uso = { longas: [], deslocamentos: [], fcp: 0, lcp: 0 };
  const observar = (tipo, fn) => { try { new PerformanceObserver((l) => { for (const e of l.getEntries()) fn(e); }).observe({ type: tipo, buffered: true }); } catch (e) { /* sem suporte */ } };
  observar('longtask', (e) => u.longas.push([Math.round(e.startTime), Math.round(e.duration)]));
  observar('layout-shift', (e) => { if (!e.hadRecentInput) u.deslocamentos.push([Math.round(e.startTime), e.value]); });
  observar('paint', (e) => { if (e.name === 'first-contentful-paint') u.fcp = e.startTime; });
  observar('largest-contentful-paint', (e) => { u.lcp = e.startTime; });
}

/** Depois do carregamento: LCP, CLS, TBT (tarefas longas do FCP até 3 s depois do fim do carregamento) e o peso inicial. */
function carregamentoNaPagina() {
  const u = window.__uso || {};
  const nav = performance.getEntriesByType('navigation')[0];
  const fim = nav && nav.loadEventEnd ? nav.loadEventEnd : performance.now();
  const tbt = (u.longas || []).filter(([t]) => t >= (u.fcp || 0) && t <= fim + 3000).reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
  const cls = (u.deslocamentos || []).reduce((s, [, v]) => s + v, 0);
  const recursos = performance.getEntriesByType('resource').filter(r => r.startTime <= fim);
  const peso = recursos.reduce((s, r) => s + (r.transferSize || 0), 0) + ((nav && nav.transferSize) || 0);
  // A foto principal (a primeira da abertura) não pode esperar a rolagem
  const capa = document.querySelector('#inicio img');
  return {
    lcpMs: Math.round(u.lcp || 0), fcpMs: Math.round(u.fcp || 0), cls: Math.round(cls * 1000) / 1000, tbtMs: Math.round(tbt),
    pesoKb: Math.round(peso / 1024), carregamentoMs: Math.round(fim),
    capaSobDemanda: Boolean(capa && capa.getAttribute('loading') === 'lazy')
  };
}

// Uma página que trava muito levaria minutos para rolar até o fim: a medição para em 25 s (o que foi medido vale)
const ROLAGEM_MAX_MS = 25000;
/**
 * Rola a página inteira como um dedo rápido (pxPorQuadro a cada quadro) e mede: os intervalos entre os quadros, a
 * mudança de layout durante a rolagem, quando cada bloco com revelação (.rv) entrou na tela e quando ficou visível, e
 * as fotos abaixo da primeira tela sem carregamento sob demanda. Depois da rolagem, espera até 2,5 s pelos últimos blocos.
 * Rolagem que passa de 25 s para no meio (cortada: true).
 */
async function rolarMedindoNaPagina(pxPorQuadro, maxMs = 25000) {
  const u = window.__uso || (window.__uso = { longas: [], deslocamentos: [] });
  const alturaTela = window.innerHeight;
  // Fotos abaixo da primeira tela sem "loading=lazy" (medidas antes de rolar)
  const semDemanda = [...document.images].filter(i => i.getBoundingClientRect().top > alturaTela * 1.5 && i.getAttribute('loading') !== 'lazy' && i.getClientRects().length).length;
  // A rolagem do dedo é imediata (a rolagem suave do CSS vale só para os links e para o script)
  const ir = (y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  ir(0);
  await new Promise(r => setTimeout(r, 300));
  const inicio = performance.now();
  const quadros = [];
  const rvs = [...document.querySelectorAll('.rv')];
  const entrou = new Map();
  const apareceu = new Map();
  const opaco = (el) => parseFloat(getComputedStyle(el).opacity) >= 0.99;
  const conferir = (agora, comEntrada) => {
    for (const el of rvs) {
      if (apareceu.has(el)) continue;
      if (comEntrada && !entrou.has(el)) {
        const r = el.getBoundingClientRect();
        if (r.top < alturaTela && r.bottom > 0) entrou.set(el, agora);
      }
      if (entrou.has(el) && opaco(el)) apareceu.set(el, agora);
    }
  };
  const max = Math.max(0, document.documentElement.scrollHeight - alturaTela);
  let cortada = false;
  await new Promise((fim) => {
    let y = 0;
    let ultimo = 0;
    function passo(ts) {
      if (ultimo) quadros.push(ts - ultimo);
      ultimo = ts;
      conferir(performance.now(), true);
      if (y >= max) return fim();
      if (performance.now() - inicio > maxMs) { cortada = true; return fim(); }
      y = Math.min(max, y + pxPorQuadro);
      ir(y);
      requestAnimationFrame(passo);
    }
    requestAnimationFrame(passo);
  });
  const fimRolagem = performance.now();
  await new Promise((fim) => {
    function ver() {
      const agora = performance.now();
      conferir(agora, false);
      if (agora - fimRolagem > 2500 || rvs.every(el => apareceu.has(el) || !entrou.has(el))) fim(); else requestAnimationFrame(ver);
    }
    requestAnimationFrame(ver);
  });
  const atrasos = [...apareceu.entries()].map(([el, t]) => t - entrou.get(el)).filter(v => v >= 0);
  const nunca = rvs.filter(el => entrou.has(el) && !apareceu.has(el)).length;
  const clsRolagem = (u.deslocamentos || []).filter(([t]) => t >= inicio && t <= fimRolagem + 500).reduce((s, [, v]) => s + v, 0);
  const longas = (u.longas || []).filter(([t]) => t >= inicio && t <= fimRolagem);
  const ordenados = quadros.slice().sort((a, b) => a - b);
  return {
    quadros: quadros.length, duracaoMs: Math.round(fimRolagem - inicio),
    atrasados: quadros.filter(q => q > 50).length, maiorQuadroMs: Math.round(ordenados[ordenados.length - 1] || 0),
    quadroTipicoMs: Math.round(ordenados[Math.floor(ordenados.length / 2)] || 0),
    clsRolagem: Math.round(clsRolagem * 1000) / 1000, tarefasLongas: longas.length, bloqueioMs: Math.round(longas.reduce((s, [, d]) => s + Math.max(0, d - 50), 0)),
    revelacao: {
      blocos: rvs.length, medidos: atrasos.length, nunca,
      mediaMs: atrasos.length ? Math.round(atrasos.reduce((s, v) => s + v, 0) / atrasos.length) : 0,
      maiorMs: atrasos.length ? Math.round(Math.max(...atrasos)) : 0
    },
    semDemanda,
    ...(cortada ? { cortada: true } : {})
  };
}

/**
 * As animações que estão rodando agora (CSS e da página): o nome, a duração, as repetições e o tamanho do elemento na
 * tela (só a parte que aparece: recortada pela largura da tela e pelas caixas que cortam o que passa delas, como a
 * faixa do letreiro, mais larga que a tela, dentro da moldura que mostra um pedaço dela).
 */
function animacoesNaPagina() {
  const tela = window.innerWidth * window.innerHeight;
  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    let e = Math.max(0, r.left), d = Math.min(window.innerWidth, r.right), t = r.top, b = r.bottom;
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      if (cs.overflowX !== 'visible') { e = Math.max(e, q.left); d = Math.min(d, q.right); }
      if (cs.overflowY !== 'visible') { t = Math.max(t, q.top); b = Math.min(b, q.bottom); }
    }
    return Math.max(0, d - e) * Math.min(window.innerHeight, Math.max(0, b - t));
  };
  const lista = [];
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running') continue;
    const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : {};
    const alvo = a.effect && a.effect.target;
    let area = 0;
    let nome = a.animationName || a.transitionProperty || a.id || 'animação';
    if (alvo && alvo.getBoundingClientRect) {
      area = Math.round(visivel(alvo) / tela * 100) / 100;
      nome = `${nome} em ${alvo.tagName.toLowerCase()}${typeof alvo.className === 'string' && alvo.className.trim() ? `.${alvo.className.trim().split(/\s+/)[0]}` : ''}`;
    }
    lista.push({ nome: String(nome).slice(0, 80), duracaoMs: Math.round(Number(t.duration) || 0), infinita: t.iterations === Infinity, area });
  }
  return lista.slice(0, 20);
}

/** As fotos carregadas maiores que o necessário (o arquivo com mais de 1,6 vez a largura em que aparece, já contando a tela 2x). */
function imagensGrandesNaPagina() {
  const dpr = window.devicePixelRatio || 1;
  const recursos = performance.getEntriesByType('resource');
  const grandes = [];
  for (const img of document.images) {
    if (!img.complete || !img.naturalWidth) continue;
    const r = img.getBoundingClientRect();
    if (r.width < 40) continue;
    const precisa = r.width * dpr;
    if (img.naturalWidth > precisa * 1.6 && img.naturalWidth - precisa > 300) {
      const src = img.currentSrc || img.src;
      const e = recursos.find(x => x.name === src);
      grandes.push({ src: src.replace(location.origin, '').slice(0, 120), arquivoPx: img.naturalWidth, mostradaPx: Math.round(r.width), kb: e ? Math.round((e.transferSize || e.encodedBodySize || 0) / 1024) : 0 });
    }
  }
  return grandes;
}

/**
 * Os textos da página montada, por seção (como o visitante lê: o innerText, sem o que está escondido), e os mesmos
 * textos sem os itens marcados como "exemplo" (o dono troca pelos dele) e sem o selo "Aberto agora" (calculado na hora
 * pelo horário da ficha: o mesmo selo na abertura e perto do pedido não é texto repetido). Também: os textos dos botões
 * (para as frases repetidas não contarem os convites) e os títulos com mais de 4 linhas nesta largura.
 */
function textosNaPagina() {
  const limpa = (t) => String(t || '').replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
  // Sem o crédito das fotos do Google (o selo por cima da foto e as legendas "Foto: … · Google Maps" e "Fotos do Google
  // Maps, publicadas por: …"): é a regra do Google, não o texto do site (na conferência, todos dizem "Autor da foto")
  const creditos = [...document.querySelectorAll('main gbl-selo, main .gbl-leg, main .creditos, main figcaption')]
    .filter(el => el.tagName === 'GBL-SELO' || /Google Maps/.test(el.textContent || ''));
  const antesCreditos = creditos.map(el => el.style.display);
  creditos.forEach(el => { el.style.display = 'none'; });
  const secoes = [...document.querySelectorAll('main section, body > section')].filter(s => !s.parentElement.closest('section') && !s.closest('dialog') && s.getClientRects().length);
  const lidos = secoes.map(s => ({ id: s.id || '', c: s.getAttribute('data-c') || '', arte: s.getAttribute('data-arte') || '', titulo: limpa((s.querySelector('h1, h2') || {}).innerText || '').slice(0, 90), texto: limpa(s.innerText).slice(0, 2500) }));
  // Sem os itens de exemplo e sem o selo "Aberto agora" (escondidos por um instante e devolvidos como estavam)
  const itens = [...new Set([...[...document.querySelectorAll('main .etq-ex')].map(e => e.closest('li, article, figure, tr, .c-item, .od-mini, .c-mini') || e.parentElement), ...document.querySelectorAll('section .od-aberto')])];
  const antes = itens.map(el => el.style.display);
  itens.forEach(el => { el.style.display = 'none'; });
  secoes.forEach((s, i) => { lidos[i].semExemplos = limpa(s.innerText).slice(0, 2500); });
  itens.forEach((el, i) => { el.style.display = antes[i]; });
  creditos.forEach((el, i) => { el.style.display = antesCreditos[i]; });
  const botoes = [...new Set([...document.querySelectorAll('.btn, button, [role="button"]')].map(b => limpa(b.innerText)).filter(Boolean))].slice(0, 60);
  const longos = [];
  for (const h of document.querySelectorAll('main h1, main h2, main h3')) {
    if (!h.getClientRects().length) continue;
    const cs = getComputedStyle(h);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
    const linhas = Math.round(h.getBoundingClientRect().height / lh);
    if (linhas > 4) longos.push({ texto: limpa(h.innerText).slice(0, 80), linhas });
  }
  return { secoes: lidos, botoes, longos };
}

/**
 * Os elementos importantes da página (títulos, botões, horários e formulários) e se aparecem nesta largura. O que fica
 * dentro de uma área que rola de lado (carrossel, abas) conta como visível: o visitante chega nele deslizando.
 */
function importantesNaPagina() {
  const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  const vw = document.documentElement.clientWidth;
  const deLado = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  const fora = (el) => el.closest('header, nav, footer, dialog, details:not([open]), .gbl, [aria-hidden="true"], .sr, .pular, .barra-agendar, .flutuante, [hidden]');
  const visivel = (el) => {
    if (!el.getClientRects().length) return false;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    return deLado(el) || (r.right > 0 && r.left < vw);
  };
  const lista = [];
  const ver = (sel, tipo, chaveDe) => {
    for (const el of document.querySelectorAll(sel)) {
      if (fora(el)) continue;
      const t = limpa((chaveDe && chaveDe(el)) || el.innerText || el.getAttribute('aria-label') || '');
      if (!t && tipo !== 'formulário') continue;
      lista.push({ chave: `${tipo}: ${t || el.id || 'formulário'}`, visivel: visivel(el) });
    }
  };
  ver('main h1, main h2, main h3', 'título');
  ver('main .btn, main [data-demo]', 'botão');
  // O cartão dos horários pelo título: os horários mudam com o relógio entre a medição do celular e a do computador
  ver('main .c-mini, main .od-mini', 'horários', (el) => { const t = el.querySelector('.od-mini-tit, .od-horas-tit'); return t && t.textContent; });
  ver('main form', 'formulário');
  return lista;
}

/**
 * A demonstração identificada na página: o aviso no alto (.gbl), o rodapé ("Demonstração não oficial") e o selo
 * "Imagem ilustrativa" no bloco de cada foto do banco (/p/arquivos/od/) que aparece.
 */
function demonstracaoNaPagina() {
  const visivel = (el) => {
    if (!el || !el.getClientRects().length) return false;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  const r = { aviso: visivel(document.querySelector('.gbl')), rodape: /demonstra[çc][ãa]o n[ãa]o oficial/i.test((document.querySelector('footer') || document.body).innerText), banco: 0, semSelo: 0 };
  for (const img of document.querySelectorAll('img')) {
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (!/\/p\/arquivos\/od\//.test(src) || !visivel(img)) continue;
    r.banco++;
    let ok = false;
    for (let p = img.parentElement, i = 0; p && i < 5 && !ok; p = p.parentElement, i++) {
      const s = p.querySelector('.od-aviso-ilus');
      if (s && visivel(s)) ok = true;
    }
    if (!ok) r.semSelo++;
  }
  return r;
}

/** A resposta visual de um botão ao passar o mouse: o estilo dele (cor, fundo, borda, sombra, posição e filtro). */
function estiloDoBotaoNaPagina(sel) {
  const b = document.querySelector(sel);
  if (!b) return null;
  const cs = getComputedStyle(b);
  return [cs.backgroundColor, cs.backgroundImage, cs.color, cs.borderColor, cs.boxShadow, cs.transform, cs.filter, cs.opacity, cs.textDecorationLine].join('|');
}

/**
 * O clique num link do menu que leva a uma seção abaixo da primeira tela (o do meio da lista): a rolagem até ela é
 * suave (passa por posições intermediárias) e a seção chega ao alto da tela (abaixo do topo fixo). No celular, com o
 * menu já aberto. Devolve { texto, moveu, suave, chegou }, ou null sem link assim.
 */
async function linkDoMenuNaPagina() {
  const alvoDe = (a) => { try { return document.getElementById(decodeURIComponent((a.getAttribute('href') || '').slice(1))); } catch (e) { return null; } };
  const y0 = window.scrollY;
  const links = [...document.querySelectorAll('#nav a[href^="#"]')].filter(a => { const s = alvoDe(a); return s && s.getBoundingClientRect().top + window.scrollY > y0 + window.innerHeight * 1.2; });
  if (!links.length) return null;
  const a = links[Math.floor((links.length - 1) / 2)];
  const alvo = alvoDe(a);
  const posicoes = [];
  const inicio = performance.now();
  a.click();
  await new Promise((fim) => {
    let ultimaMudanca = performance.now();
    let ultimo = window.scrollY;
    function ver() {
      const agora = performance.now();
      const y = window.scrollY;
      posicoes.push(y);
      if (y !== ultimo) { ultimo = y; ultimaMudanca = agora; }
      if (agora - inicio > 3000 || (agora - ultimaMudanca > 450 && agora - inicio > 350)) return fim();
      requestAnimationFrame(ver);
    }
    requestAnimationFrame(ver);
  });
  const final = window.scrollY;
  const intermediarias = new Set(posicoes.filter(y => Math.abs(y - y0) > 2 && Math.abs(y - final) > 2).map(y => Math.round(y))).size;
  const topo = document.getElementById('topo');
  const alturaTopo = topo ? Math.max(0, topo.getBoundingClientRect().bottom) : 0;
  const t = alvo.getBoundingClientRect().top;
  const noFim = final >= document.documentElement.scrollHeight - window.innerHeight - 2;
  return {
    texto: String(a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
    moveu: Math.abs(final - y0) > 10,
    suave: intermediarias >= 2,
    chegou: (t >= -60 && t <= alturaTopo + 140) || (noFim && t < window.innerHeight * 0.7)
  };
}

/**
 * Esconde (esconder = true) ou mostra de novo o que fica fixo na tela fora das seções (o topo, a barra de agendar, o
 * botão flutuante): as capturas de cada seção mostram só a seção. Devolve quantos elementos mudaram.
 */
function fixosNaPagina(esconder) {
  if (!esconder) {
    const l = [...document.querySelectorAll('[data-gbl-fixo]')];
    l.forEach(el => {
      const [v, o] = JSON.parse(el.getAttribute('data-gbl-fixo'));
      el.style.removeProperty('opacity');
      el.style.visibility = v;
      if (o) el.style.opacity = o;
      el.removeAttribute('data-gbl-fixo');
    });
    return l.length;
  }
  let n = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('main section, dialog, [data-gbl-fixo]')) continue;
    const p = getComputedStyle(el).position;
    if (p !== 'fixed' && p !== 'sticky') continue;
    el.setAttribute('data-gbl-fixo', JSON.stringify([el.style.visibility || '', el.style.opacity || '']));
    el.style.visibility = 'hidden';
    // A opacidade também: o botão protegido da barra (visibility: visible !important) aparecia sozinho nas capturas
    el.style.setProperty('opacity', '0', 'important');
    n++;
  }
  return n;
}

// ─── Análise (fora da página) ──────────────────────────────────────────────────

// Desempenho no celular lento (processador 4x e rede 4G). 10: tudo excelente; 9: tudo bom; 8: tudo aceitável.
const DESEMPENHO = {
  excelente: { lcpMs: 2000, cls: 0.05, tbtMs: 150, pesoKb: 1200 },
  bom: { lcpMs: 2500, cls: 0.1, tbtMs: 300, pesoKb: 1600 },
  aceitavel: { lcpMs: 4000, cls: 0.25, tbtMs: 600, pesoKb: 2500 }
};
const NOMES_DESEMPENHO = { lcpMs: 'maior elemento (LCP)', cls: 'mudança de layout (CLS)', tbtMs: 'bloqueio do processador (TBT)', pesoKb: 'peso inicial' };
const fmtValor = (k, v) => (k === 'lcpMs' ? `${String(Math.round(v / 100) / 10).replace('.', ',')} s` : k === 'tbtMs' ? `${v} ms` : k === 'pesoKb' ? `${v} KB` : String(v).replace('.', ','));

/**
 * A nota medida de desempenho (o teto) e os motivos, pelo carregamento no celular lento e pelas fotos grandes demais.
 * d: carregamentoNaPagina() + { grandes: imagensGrandesNaPagina() }. Devolve { nota, motivos, nivel }.
 */
function notaDesempenho(d) {
  if (!d) return { nota: 10, motivos: [], nivel: 'sem medida' };
  const chaves = Object.keys(DESEMPENHO.excelente);
  const passa = (nivel) => chaves.every(k => Number(d[k]) <= DESEMPENHO[nivel][k]);
  const fora = (nivel) => chaves.filter(k => Number(d[k]) > DESEMPENHO[nivel][k]);
  let nota;
  let nivel;
  if (passa('excelente')) { nota = 10; nivel = 'excelente'; } else if (passa('bom')) { nota = 9; nivel = 'bom'; } else if (passa('aceitavel')) { nota = 8; nivel = 'aceitável'; } else { nota = fora('aceitavel').length > 1 ? 6 : 7; nivel = 'lento'; }
  const motivos = [];
  const lim = nota >= 9 ? 'excelente' : nota === 8 ? 'bom' : 'aceitavel';
  const nomesLim = { excelente: 'excelente', bom: 'bom', aceitavel: 'aceitável' };
  if (nota < 10) motivos.push(`No celular lento (processador 4x e rede 4G): ${fora(lim).map(k => `${NOMES_DESEMPENHO[k]} ${fmtValor(k, d[k])} (${nomesLim[lim]} até ${fmtValor(k, DESEMPENHO[lim][k])})`).join('; ')}.`);
  const grandes = d.grandes || [];
  const sobra = grandes.reduce((s, g) => s + (g.kb || 0), 0);
  if (grandes.length >= 3 || sobra > 600) {
    nota = Math.min(nota, sobra > 600 ? 8 : 9);
    motivos.push(`${grandes.length} foto(s) maiores que o necessário (${grandes.slice(0, 2).map(g => `${g.arquivoPx} px mostrada em ${g.mostradaPx} px`).join('; ')}).`);
  }
  if (d.capaSobDemanda) {
    nota = Math.min(nota, 8);
    motivos.push('A foto principal da abertura carrega sob demanda (loading="lazy") e atrasa a primeira tela.');
  }
  return { nota, motivos, nivel };
}

// Fluidez na rolagem do celular lento: os quadros atrasados (mais de 50 ms) e a maior pausa
const FLUIDEZ = { atrasados: [0.08, 0.2], maiorQuadroMs: [250, 500], clsRolagem: [0.05, 0.1] };
// Revelação ao rolar: o tempo entre o bloco entrar na tela e ficar visível
const REVELACAO = { mediaMs: 1300, maiorMs: 2200 };
// Animações que estão rodando depois da abertura: lenta (mais de 1,5 s numa entrada) ou sem fim num elemento grande
const ANIMACAO = { entradaMs: 1500, areaInfinita: 0.12 };

/**
 * Tetos e motivos da fluidez e das animações pelo uso: r: rolarMedindoNaPagina(), animacoes: animacoesNaPagina() depois
 * da abertura, reduzido: { animacoes, escondidos } com o movimento reduzido ligado, menu: { suave, chegou }.
 * Devolve [{ criterio, nota, motivo }] e os avisos sem teto.
 */
function avaliarUso({ rolagem: r, animacoes = [], reduzido = null, menu = null, botao = null } = {}) {
  const tetos = [];
  const avisos = [];
  const teto = (criterio, nota, motivo) => tetos.push({ criterio, nota, motivo });
  if (r && r.quadros) {
    const pct = r.atrasados / r.quadros;
    const pctTxt = `${Math.round(pct * 100)}%`;
    if (r.cortada) teto('fluidez', 7, `A rolagem até o fim da página passou de ${ROLAGEM_MAX_MS / 1000} s no celular lento (${pctTxt} dos quadros atrasados).`);
    else if (pct > FLUIDEZ.atrasados[1] || r.maiorQuadroMs > FLUIDEZ.maiorQuadroMs[1]) teto('fluidez', 7, `A rolagem trava no celular lento: ${pctTxt} dos quadros atrasados e uma pausa de ${r.maiorQuadroMs} ms.`);
    else if (pct > FLUIDEZ.atrasados[0] || r.maiorQuadroMs > FLUIDEZ.maiorQuadroMs[0]) teto('fluidez', 8, `A rolagem engasga no celular lento: ${pctTxt} dos quadros atrasados e uma pausa de ${r.maiorQuadroMs} ms.`);
    if (r.clsRolagem > FLUIDEZ.clsRolagem[1]) teto('fluidez', 7, `A página muda de lugar durante a rolagem (CLS ${String(r.clsRolagem).replace('.', ',')}).`);
    else if (r.clsRolagem > FLUIDEZ.clsRolagem[0]) teto('fluidez', 8, `A página muda um pouco de lugar durante a rolagem (CLS ${String(r.clsRolagem).replace('.', ',')}).`);
    const rv = r.revelacao || {};
    if (rv.nunca) teto('animacoes', 6, `${rv.nunca} bloco(s) entraram na tela e não apareceram (continuam invisíveis).`);
    if (rv.maiorMs > REVELACAO.maiorMs) teto('animacoes', 7, `Um bloco levou ${String(Math.round(rv.maiorMs / 100) / 10).replace('.', ',')} s para aparecer depois de entrar na tela.`);
    else if (rv.mediaMs > REVELACAO.mediaMs) teto('animacoes', 8, `Os blocos levam em média ${String(Math.round(rv.mediaMs / 100) / 10).replace('.', ',')} s para aparecer depois de entrar na tela.`);
    if (r.semDemanda >= 3) avisos.push(`${r.semDemanda} fotos abaixo da primeira tela sem carregamento sob demanda.`);
  }
  const lentas = animacoes.filter(a => !a.infinita && a.duracaoMs > ANIMACAO.entradaMs);
  if (lentas.length) teto('animacoes', 8, `Animação lenta rodando: ${lentas.slice(0, 2).map(a => `${a.nome} (${String(Math.round(a.duracaoMs / 100) / 10).replace('.', ',')} s)`).join('; ')}.`);
  const semFim = animacoes.filter(a => a.infinita && a.area >= ANIMACAO.areaInfinita);
  if (semFim.length) teto('animacoes', 8, `Animação sem fim num elemento grande: ${semFim.slice(0, 2).map(a => a.nome).join('; ')}.`);
  if (reduzido) {
    if (reduzido.animacoes && reduzido.animacoes.length) teto('animacoes', 7, `Com o movimento reduzido ligado, ainda há animação rodando: ${reduzido.animacoes.slice(0, 2).map(a => a.nome).join('; ')}.`);
  }
  if (menu && menu.testado) {
    if (!menu.suave) avisos.push('O clique no menu pula direto para a seção, sem rolagem suave.');
    if (!menu.chegou) teto('fluidez', 8, 'O clique no menu não deixou a seção no alto da tela.');
  }
  if (botao && botao.testado && !botao.muda) avisos.push('O botão principal não muda ao passar o mouse (sem resposta visual).');
  return { tetos, avisos };
}

// Expressões genéricas (servem para qualquer empresa): entram como evidência para os textos
const GENERICAS = [
  'qualidade e excelencia', 'excelencia no atendimento', 'atendimento de qualidade', 'atendimento diferenciado', 'o melhor atendimento',
  'os melhores profissionais', 'profissionais qualificados', 'equipe qualificada', 'tradicao e qualidade', 'preco justo', 'venha conferir',
  'venha nos visitar', 'nao perca tempo', 'sua satisfacao e nossa prioridade', 'satisfacao garantida', 'compromisso com a qualidade',
  'o melhor da cidade', 'a melhor da regiao', 'o melhor da regiao', 'sabor inigualavel', 'experiencia unica', 'ambiente agradavel',
  'ambiente aconchegante', 'feito com amor', 'com muito carinho', 'muito mais que', 'pensado em voce', 'tudo o que voce precisa'
];
// Afirmações que precisam de fonte (a ficha). Avaliações e promessas de resultado contam sempre (regras da GBL).
const AFIRMACOES = [
  { tipo: 'tempo de mercado', re: /\b(?:h[áa]|mais de|com|s[ãa]o|quase)\s+(\d{1,3})\s+anos\b|\b(\d{1,3})\s+anos\s+de\s+(?:experi[êe]ncia|hist[óo]ria|tradi[çc][ãa]o|mercado|atua[çc][ãa]o|profiss[ãa]o|carreira|casa|estrada|dedica[çc][ãa]o)/gi },
  { tipo: 'ano de fundação', re: /\bdesde\s+(?:o\s+ano\s+de\s+)?((?:19|20)\d{2})\b|\bfundad[ao]\s+em\s+((?:19|20)\d{2})\b/gi },
  { tipo: 'número de clientes', re: /(?:\+\s*|mais de\s+)?\b(\d{1,3}(?:[.\s]\d{3})+|\d{2,}|\d+\s*mil)\s*(?:\+\s*)?(?:de\s+)?(?:clientes|pacientes|sorrisos|atendimentos|pizzas|cortes|pedidos|fam[íi]lias|tratamentos|implantes|procedimentos)\b/gi },
  { tipo: 'porcentagem', re: /\b(\d{1,3}(?:,\d+)?)\s*%/g },
  { tipo: 'preço', re: /R\$\s*(\d+(?:[.,]\d+)?)/gi },
  { tipo: 'registro profissional', re: /\bCRO[\s-]*[A-Z]{2}[\s-]*(\d{2,})/g },
  { tipo: 'prêmio ou credencial', re: /\b(premiad[ao]s?|pr[êe]mios?|eleit[ao]\s+(?:a|o)\s+melhor|n[úu]mero\s+1|n[º°o]\.?\s*1\b|primeir[ao]\s+lugar|certificad[ao]s?|certifica[çc][ãa]o|credenciad[ao]s?|refer[êe]ncia\s+(?:em|no|na|nacional))\b/gi },
  { tipo: 'promessa de resultado', sempre: true, re: /\b(garantia|garantid[ao]s?|garantimos|sem\s+dor|indolor|resultados?\s+imediatos?|resultado\s+perfeito|sorriso\s+perfeito)\b/gi },
  { tipo: 'avaliações', sempre: true, re: /\b\d[,.]\d\s*(?:estrelas|no\s+google)\b|\bavalia[çc][õo]es\s+(?:de|dos|das)\s+(?:clientes|pacientes)\b|\bdepoimentos?\b|\bnota\s+\d[,.]\d\b/gi },
  { tipo: 'horário 24 horas', re: /\b24\s*h(?:oras)?\b/gi },
  { tipo: 'prazo', re: /\b(?:em\s+at[ée]|em\s+menos\s+de)\s+(\d+)\s*min/gi },
  { tipo: 'entrega grátis', re: /\b(?:entrega|frete|delivery|taxa\s+de\s+entrega)\s+gr[áa]tis\b/gi }
];
const sa = (s) => regras.semAcento(s);
const frasesDe = (t) => String(t || '').split(/(?<=[.!?])\s+|\n/).map(f => f.trim()).filter(Boolean);

/**
 * Os textos medidos (textosNaPagina, em 390 px) com a ficha da empresa: as afirmações que não estão na ficha (possível
 * informação inventada), quantas vezes aparecem o nome e a cidade, as frases repetidas, as expressões genéricas e os
 * títulos longos. Devolve { suspeitos, nome, cidade, repetidas, genericas, longos, secoes }.
 */
function analisarTextos(t, lead) {
  const secoes = (t && t.secoes) || [];
  const ficha = sa(regras.ficha(lead || {}));
  const suspeitos = [];
  const ja = new Set();
  for (const s of secoes) {
    for (const frase of frasesDe(s.semExemplos != null ? s.semExemplos : s.texto)) {
      for (const a of AFIRMACOES) {
        a.re.lastIndex = 0;
        let m;
        while ((m = a.re.exec(frase))) {
          const valor = (m.slice(1).find(Boolean) || m[0]).trim();
          const naFicha = !a.sempre && ficha.includes(sa(valor).replace(/\s+/g, ' '));
          if (naFicha) continue;
          const trecho = frase.length > 110 ? `${frase.slice(0, 107)}...` : frase;
          const chave = `${a.tipo}|${sa(trecho)}`;
          if (ja.has(chave)) continue;
          ja.add(chave);
          suspeitos.push(`"${trecho}" (${a.tipo}${a.sempre ? '' : ', não está na ficha'})`);
        }
      }
    }
  }
  const tudo = secoes.map(s => s.texto).join('\n');
  const contar = (termo) => (termo ? (sa(tudo).match(new RegExp(`\\b${sa(termo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g')) || []).length : 0);
  const nome = regras.nomeCurto((lead && lead.name) || '');
  const botoes = new Set(((t && t.botoes) || []).map(b => sa(b)));
  const vezes = new Map();
  for (const s of secoes) {
    for (const f of new Set(frasesDe(s.semExemplos != null ? s.semExemplos : s.texto).map(x => sa(x).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()))) {
      if (f.split(' ').length < 5 || botoes.has(f)) continue;
      vezes.set(f, (vezes.get(f) || 0) + 1);
    }
  }
  const genericas = GENERICAS.filter(g => sa(tudo).includes(g));
  return {
    suspeitos: suspeitos.slice(0, 8),
    nome: { termo: nome, vezes: contar(nome) },
    cidade: { termo: (lead && lead.city) || '', vezes: contar(lead && lead.city) },
    repetidas: [...vezes.entries()].filter(([, n]) => n > 1).map(([f, n]) => `${f.slice(0, 80)} (${n} vezes)`).slice(0, 5),
    genericas,
    longos: ((t && t.longos) || []).slice(0, 5),
    secoes: secoes.map(s => ({ id: s.id, c: s.c, ...(s.arte ? { arte: s.arte } : {}), titulo: s.titulo, texto: s.texto }))
  };
}

/** O que aparece no computador e some no celular: importantesNaPagina() nas duas larguras. */
function escondidosNoCelular(pc, cel) {
  const contar = (l) => { const m = new Map(); for (const x of l || []) if (x.visivel) m.set(x.chave, (m.get(x.chave) || 0) + 1); return m; };
  const a = contar(pc);
  const b = contar(cel);
  return [...a.entries()].filter(([k, n]) => (b.get(k) || 0) < n).map(([k]) => k).slice(0, 8);
}

/**
 * A demonstração identificada: { site (demonstracaoNaPagina no celular e no computador), agendamento, painel } →
 * { ok, falta: [o que falta] }. agendamento/painel: true/false, ou null quando o site não tem.
 */
function avaliarDemonstracao({ site = [], agendamento = null, painel = null, pedido = null } = {}) {
  const falta = [];
  if (!site.length || site.some(s => !s.aviso)) falta.push('o aviso de demonstração no alto do site');
  if (!site.length || site.some(s => !s.rodape)) falta.push('a demonstração no rodapé do site');
  const semSelo = Math.max(0, ...site.map(s => s.semSelo || 0));
  if (semSelo) falta.push(`o selo "Imagem ilustrativa" em ${semSelo} foto(s) do banco`);
  if (agendamento === false) falta.push('o aviso de demonstração no agendamento');
  if (pedido === false) falta.push('o aviso de demonstração no pedido online');
  if (painel === false) falta.push('o aviso de demonstração no painel');
  return { ok: !falta.length, falta };
}

module.exports = {
  instrumentar, carregamentoNaPagina, rolarMedindoNaPagina, animacoesNaPagina, imagensGrandesNaPagina, textosNaPagina,
  importantesNaPagina, demonstracaoNaPagina, estiloDoBotaoNaPagina, linkDoMenuNaPagina, fixosNaPagina,
  DESEMPENHO, FLUIDEZ, REVELACAO, ANIMACAO, GENERICAS, AFIRMACOES, ROLAGEM_MAX_MS,
  notaDesempenho, avaliarUso, analisarTextos, escondidosNoCelular, avaliarDemonstracao
};
