/**
 * O ciclo da metodologia nova de qualidade. Três papéis, todos com a IA de hoje: o criador monta o site, o avaliador o
 * avalia com evidências (src/site/avaliacao.js) e o corretor muda só o que está ruim (src/site/criativo/correcao.js).
 *
 * Sequência: conferir no navegador → avaliar → plano de correção → corrigir → montar de novo → capturas novas →
 * comparar o antes e o depois → reavaliar → aprovar ou nova rodada.
 *
 * - Rodadas: as de Mensagens e IA (de 1 a 8, começa em 5), sempre dentro do limite de gasto do mês da IA, com teto de
 *   gasto (US$ 6) e de tempo (75 minutos) por site.
 * - Cada rodada vira uma versão guardada fora do arquivo das empresas (previas/<slug>/versoes.json, as capturas em
 *   previas/<slug>/versoes/v<n>): o projeto, as notas, os testes, as operações e o custo. Ficam as capturas completas
 *   da versão inicial, da melhor e da última; das outras, as primeiras telas.
 * - A melhor versão sempre fica: sem erro técnico, diferente dos sites anteriores, com menos pontos faltando para o padrão
 *   (avaliacao.falta) e, depois, com a média maior. Uma rodada que derruba um critério que estava em 9 ou mais, ou que
 *   quebra um teste, é descartada (avaliacao.regressoes); a próxima parte da melhor versão, e o corretor fica sabendo o
 *   que piorou.
 * - Nota empacada: a rodada que não melhora sobe o nível da estratégia (1 ajuste pontual, 2 reformular a área, 3
 *   recompor a abertura e a composição). Uma operação que não deu resultado não se repete. Duas rodadas seguidas sem
 *   melhora no nível 3: o ciclo para, e o site fica em "Aguardando revisão manual", com o motivo.
 * - A correção automática da estrutura (espaço vazio, trecho sem foto...) roda em toda rodada, não só na primeira.
 * - Confirmação: a versão que chega ao padrão passa por uma segunda avaliação, sem o histórico. Só com as duas ela pode
 *   ficar "Aprovado" (revisao.portao); fica guardada a avaliação de média menor.
 * - No fim, a melhor versão é publicada e o link validado (o link continua o mesmo). Se o site mudou, a aprovação que
 *   você tinha dado sai (o site novo precisa da sua aprovação de novo).
 *
 * As ações (os botões do painel): "ciclo" (Avaliar e corrigir, o ciclo completo), as correções focadas
 * (correcao.FOCOS: uma correção e uma reavaliação, mantendo a melhor versão) e "reavaliar" (só avalia, sem corrigir).
 * O ciclo também roda dentro da montagem do site novo, com a metodologia nova ligada (Mensagens e IA). As funções da
 * prévia (conferir, ajustar a estrutura, validar o link, o histórico) chegam por "h" (src/previa.js: ajudantes).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const storage = require('../storage');
const leads = require('../leads');
const ia = require('../ia');
const qa = require('./qa');
const fotos = require('./fotos');
const revisao = require('./revisao');
const AV = require('./avaliacao');
const COR = require('./criativo/correcao');
const DNA = require('./criativo/dna');
const SEM = require('./criativo/semelhanca');

const { IDS, META, NOMES } = revisao;
const RODADAS_PADRAO = 5;
const RODADAS_MAX = 8;
const CUSTO_MAX = 6;                 // US$ por ciclo de um site (5 rodadas com a confirmação ficam perto de US$ 3,50)
const TEMPO_MAX_MS = 75 * 60000;     // cada rodada leva de 5 a 8 minutos (navegador e IA)
const SEM_MELHORA_NO_3 = 2;          // rodadas seguidas sem melhora no nível 3: o ciclo para
const MAX_VERSOES = 40;              // versões guardadas por site (as mais antigas saem, com as capturas)
const MAX_CICLOS = 20;
const FATAIS = ['pausa', 'config', 'limite'];
const ACOES = ['ciclo', 'reavaliar', ...Object.keys(COR.FOCOS)];
const NOMES_ACAO = { ciclo: 'Avaliar e corrigir', reavaliar: 'Reavaliar projeto', ...Object.fromEntries(Object.entries(COR.FOCOS).map(([k, f]) => [k, f.nome])) };
// As primeiras telas ficam em todas as versões; as outras capturas, só na inicial, na melhor e na última
const TOPO = ['celular-topo.jpg', 'celular-390-topo.jpg', 'celular-430-topo.jpg', 'tablet-topo.jpg', 'computador-topo.jpg'];
const SO_AVALIACAO = /^(celular-folha|computador-parte)-\d+\.jpg$/; // a página inteira legível da odontologia: só para a avaliação

const arred = (v) => Math.round((Number(v) || 0) * 1e6) / 1e6;
const virgula = (v) => (v === null || v === undefined ? '—' : String(v).replace('.', ','));
const msg = (e) => String((e && e.message) || e || 'Erro desconhecido.').slice(0, 200);
const maiuscula = (t) => (t ? `${t[0].toUpperCase()}${t.slice(1)}` : '');

/** As opções de Mensagens e IA: a metodologia nova em todos os sites (desligada até você aprovar o teste) e as rodadas. */
function opcoes() {
  const s = storage.read('settings', {});
  const r = Math.round(Number(s.rodadasQualidade));
  return { metodologiaNova: s.metodologiaNova === true, rodadas: r >= 1 && r <= RODADAS_MAX ? r : RODADAS_PADRAO };
}
const metodologiaNova = () => opcoes().metodologiaNova;

// ─── Versões ──────────────────────────────────────────────────────────────────
const hashDe = (projeto) => crypto.createHash('sha1').update(JSON.stringify(projeto || null)).digest('hex').slice(0, 16);
const pastaVersoes = (slug) => path.join(fotos.pastaDaPrevia(slug), 'versoes');
const pastaDaVersao = (slug, n) => path.join(pastaVersoes(slug), `v${n}`);
const arquivoVersoes = (slug) => path.join(fotos.pastaDaPrevia(slug), 'versoes.json');
const pastaCapturas = (slug) => path.join(fotos.pastaDaPrevia(slug), 'capturas');

function lerVersoes(slug) {
  try {
    const j = JSON.parse(fs.readFileSync(arquivoVersoes(slug), 'utf8'));
    return { versoes: Array.isArray(j.versoes) ? j.versoes : [], ciclos: Array.isArray(j.ciclos) ? j.ciclos : [] };
  } catch (e) {
    return { versoes: [], ciclos: [] };
  }
}
function gravarVersoes(slug, dados) {
  // As versões mais antigas saem (com as capturas); a publicada fica sempre
  while (dados.versoes.length > MAX_VERSOES) {
    const i = dados.versoes.findIndex(v => !v.publicada);
    if (i < 0) break;
    const [v] = dados.versoes.splice(i, 1);
    fs.rmSync(pastaDaVersao(slug, v.n), { recursive: true, force: true });
  }
  if (dados.ciclos.length > MAX_CICLOS) dados.ciclos.splice(0, dados.ciclos.length - MAX_CICLOS);
  fs.mkdirSync(fotos.pastaDaPrevia(slug), { recursive: true });
  const arq = arquivoVersoes(slug);
  fs.writeFileSync(`${arq}.tmp`, JSON.stringify(dados));
  fs.renameSync(`${arq}.tmp`, arq);
}
/** O site novo (montado de novo): o histórico de versões começa do zero. */
function apagarVersoes(slug) {
  fs.rmSync(pastaVersoes(slug), { recursive: true, force: true });
  fs.rmSync(arquivoVersoes(slug), { force: true });
}
/** Deixa na pasta da versão só as primeiras telas. Devolve as capturas que ficaram. */
function soPrimeirasTelas(pasta) {
  if (!fs.existsSync(pasta)) return [];
  for (const f of fs.readdirSync(pasta)) if (!TOPO.includes(f)) fs.rmSync(path.join(pasta, f), { recursive: true, force: true });
  return fs.readdirSync(pasta).filter(f => TOPO.includes(f));
}
const capturasDa = (pasta) => (pasta && fs.existsSync(pasta) ? fs.readdirSync(pasta).filter(f => /^[a-z0-9-]+\.jpg$/.test(f)) : []);

/** A versão como fica no arquivo (sem a conferência inteira: o resumo guardado, como no site publicado). */
function registro(v, h) {
  return {
    n: v.n, ciclo: v.ciclo, rodada: v.rodada, tipo: v.tipo, nivel: v.nivel || 0, acao: v.acao, em: v.em, hash: v.hash || '',
    base: v.base || null, projeto: v.projeto || null,
    qualidade: v.q || null, confirmada: v.confirmada === undefined ? null : Boolean(v.confirmada), confirmacao: v.confirmacao || null,
    falta: v.q && Number.isFinite(AV.falta(v.q)) ? AV.falta(v.q) : null,
    conferencia: v.guardada || (v.conf && v.conf.disponivel !== undefined ? h.conferenciaGuardada(v.conf) : null),
    rotulos: v.rotulos || {},
    operacoes: v.operacoes || null, plano: v.plano || [], resumo: v.resumoCorrecao || '', fora: v.fora || [], atualizacoes: v.atualizacoes || [],
    regressoes: v.regressoes || [], descartada: Boolean(v.descartada), motivo: v.motivo || '', erro: v.erro || '',
    custo: arred(v.custo), duracaoMs: v.duracaoMs || 0,
    capturas: v.capturas || [], completa: Boolean(v.completa), publicada: Boolean(v.publicada),
    semelhanca: v.sem ? SEM.paraGuardar(v.sem) : null
  };
}

// ─── Comparação ───────────────────────────────────────────────────────────────
const usavel = (v) => Boolean(v && v.q && v.q.completa && !v.erro && !v.descartada);
/** A chave da melhor versão: avaliada, sem erro técnico, diferente dos anteriores, menos pontos faltando, média maior. */
const chave = (v) => [usavel(v) ? 1 : 0, v.conf && v.conf.disponivel && v.conf.ok ? 1 : 0, v.sem && v.sem.parecido ? 0 : 1, -AV.falta(v.q), v.q && v.q.media != null ? v.q.media : -1];
/** a é melhor que b? (empate: fica a mais antiga, que já estava) */
function melhorQue(a, b) {
  if (!a) return false;
  if (!b) return true;
  const x = chave(a);
  const y = chave(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
const melhorDe = (lista) => lista.reduce((m, v) => (melhorQue(v, m) ? v : m), null);

/** As notas de antes e de depois numa linha: a média, a menor e os critérios que mudaram. */
function resumoNotas(a, b) {
  if (!a || !b) return '';
  const mud = IDS.filter(id => a.notas[id] && b.notas[id] && a.notas[id].nota !== b.notas[id].nota)
    .map(id => `${NOMES[id]} ${virgula(a.notas[id].nota)}→${virgula(b.notas[id].nota)}`);
  return `média ${virgula(a.media)} → ${virgula(b.media)}, menor ${virgula(a.minima)} → ${virgula(b.minima)}${mud.length ? ` (${mud.slice(0, 5).join(', ')})` : ''}`;
}

/** Os critérios que o corretor recebe: os abaixo de 9; com todos em 9 ou mais, os da IA que estão em 9 (para a média 9,5). */
function criteriosACorrigir(q) {
  if (!q || !q.notas) return [];
  if ((q.abaixo || []).length) return q.abaixo.slice();
  return AV.DA_IA.filter(id => q.notas[id] && q.notas[id].nota === META);
}

/** A operação sem o motivo (para não repetir a que não deu resultado). */
const chaveOp = (op) => [op.tipo, op.alvo, op.campo, String(op.valor || '').trim().toLowerCase()].join('|');

/**
 * As capturas de antes das partes que o corretor mudou (para a reavaliação comparar): as primeiras telas quando a
 * abertura, o estilo, o celular ou o movimento mudaram, e as capturas das seções mudadas. Até 6.
 */
function capturasAntes(base, aceitas) {
  if (!base || !base.pasta) return [];
  const lista = [];
  const add = (arquivo, legenda) => {
    if (arquivo && !lista.some(x => x.arquivo === arquivo) && fs.existsSync(path.join(base.pasta, arquivo))) lista.push({ arquivo, legenda, pasta: base.pasta });
  };
  const tipos = new Set(aceitas.map(a => a.op.tipo));
  if (tipos.has('celular')) {
    add('celular-390-topo.jpg', 'primeira tela no celular (390 px)');
    add('celular-topo.jpg', 'primeira tela no celular de 360 px');
  }
  if (['abertura', 'estilo', 'css', 'movimento'].some(t => tipos.has(t))) {
    add('celular-390-topo.jpg', 'primeira tela no celular (390 px)');
    add('computador-topo.jpg', 'primeira tela no computador');
  }
  const alvos = new Set();
  for (const a of aceitas) {
    if (a.op.tipo === 'secao' && a.op.alvo) alvos.add(String(a.op.alvo));
    if (a.op.tipo === 'textos') alvos.add(String(a.op.campo || a.op.alvo || '').replace(/^titulos\./, '').split('.')[0]);
  }
  const secoes = (base.conf && base.conf.secoes) || [];
  for (const alvo of alvos) {
    const s = secoes.find(x => [x.id, String(x.arte || '').split(':')[0], String(x.c || '').split(':')[0]].includes(alvo));
    if (s) {
      add(s.celular, `seção ${s.titulo || alvo} no celular (390 px)`);
      add(s.computador, `seção ${s.titulo || alvo} no computador`);
    }
  }
  return lista.slice(0, 6);
}

// ─── O ciclo ──────────────────────────────────────────────────────────────────
/**
 * Pode rodar esta ação no site desta empresa? Devolve '' (pode) ou o motivo. Não vale para sites já enviados; a
 * correção pontual, só nos sites do motor novo (com a direção criativa).
 */
function motivoParaNao(lead, acao) {
  const p = lead && lead.previa;
  if (!ACOES.includes(acao)) return 'Ação desconhecida.';
  if (!p || p.versao !== 2 || !p.projeto) return 'Esta empresa ainda não tem o site novo. Clique em Refazer site.';
  if (lead.contactedAt) return 'O site desta empresa já foi enviado: ele não muda mais.';
  if (p.situacao === 'montando') return 'O site desta empresa ainda está sendo montado.';
  if (acao !== 'reavaliar' && !DNA.criativoDe(p.projeto)) return 'A correção pontual vale para os sites do motor novo (com a direção criativa). Clique em Refazer site.';
  return '';
}

/**
 * Executa a ação no site da empresa (um por vez: src/previa.js põe na fila da montagem). Opções: acao (ACOES), origem
 * ('manual' ou 'robo'), naMontagem ({ custo, avisos }: o ciclo dentro da montagem do site novo, que publica e guarda
 * tudo no lugar da revisão de antes). Devolve { versao, status, custo, fatal } (fatal: o erro da IA que parou tudo, que
 * quem chamou repassa), ou null quando a empresa foi excluída no meio.
 */
async function executar(lead, { acao = 'ciclo', origem = 'manual', naMontagem = null } = {}, h) {
  if (!ACOES.includes(acao)) throw new Error(`Ação desconhecida: ${acao}`);
  const foco = COR.FOCOS[acao] || null;
  const corrige = acao !== 'reavaliar';
  const maxRodadas = acao === 'ciclo' ? opcoes().rodadas : corrige ? 1 : 0;
  const slug = lead.previa.slug;
  const t0 = Date.now();
  const original = lead.previa.projeto;
  const hashOriginal = hashDe(original);
  const vivo = () => leads.find(lead.id) === lead && Boolean(lead.previa) && lead.previa.slug === slug;

  if (naMontagem) apagarVersoes(slug);
  const arq = lerVersoes(slug);
  // As versões dos ciclos anteriores ficam só com as primeiras telas (as do site publicado estão em capturas/)
  for (const v of arq.versoes) {
    if (v.completa) { v.capturas = soPrimeirasTelas(pastaDaVersao(slug, v.n)); v.completa = false; }
  }
  const ciclo = {
    id: arq.ciclos.reduce((m, c) => Math.max(m, c.id || 0), 0) + 1, acao, nome: NOMES_ACAO[acao], origem, montagem: Boolean(naMontagem),
    inicio: new Date(t0).toISOString(), fim: null, versoes: [], tentativas: [], rodadas: 0, maxRodadas, nivel: 0,
    resultado: '', parada: '', custo: 0, confirmada: false, empacou: false, inicial: null, melhor: null, ultima: null
  };
  arq.ciclos.push(ciclo);
  const ctx = { custo: 0, rodada: 0, restricoes: {}, semCorrecao: new Set(), tentadas: new Set() };
  let n = arq.versoes.reduce((m, v) => Math.max(m, v.n || 0), 0);
  const salvar = () => { ciclo.custo = arred(ctx.custo); gravarVersoes(slug, arq); };
  const guardar = (v) => {
    const r = registro(v, h);
    const i = arq.versoes.findIndex(x => x.n === v.n);
    if (i >= 0) arq.versoes[i] = r; else arq.versoes.push(r);
    if (!ciclo.versoes.includes(v.n)) ciclo.versoes.push(v.n);
    salvar();
  };
  if (!naMontagem) {
    // Se o sistema reiniciar no meio, o site volta a ser o de antes do ciclo (previa.iniciar)
    lead.cicloQualidade = { inicio: ciclo.inicio, acao, projeto: original };
    storage.save('leads');
    if (storage.flush) storage.flush();
  }
  h.evento(lead, 'qualidade', `${NOMES_ACAO[acao]}: começou${naMontagem ? ' (site novo)' : ''}${maxRodadas ? `, até ${maxRodadas} rodada${maxRodadas > 1 ? 's' : ''} de correção` : ''}.`);

  let fatal = null;
  let parada = '';
  const todas = [];

  /** Confere a versão no navegador (pasta nova), com o estilo que quebra tirado e a estrutura corrigida pelas medições. */
  async function conferir(projeto, v, corrigirEstrutura) {
    const pasta = pastaDaVersao(slug, v.n);
    fs.rmSync(pasta, { recursive: true, force: true });
    lead.previa.projeto = projeto;
    storage.save('leads');
    h.etapa(lead, 'conferindo', ctx.rodada);
    let conf = await qa.conferir(h.urlLocal(slug), { pasta, ...h.opcoesDaConferencia(lead) });
    let atual = projeto;
    if (corrigirEstrutura && vivo()) ({ projeto: atual, conf } = await h.semEstiloQueQuebra(lead, atual, conf, { slug, pasta }));
    let sem = h.semelhancaDe(lead, atual, conf);
    if (corrigirEstrutura && conf.disponivel && (atual.arte || DNA.criativoDe(atual)) && vivo()) {
      const aj = await h.ajustarEstrutura(lead, atual, conf, { slug, pasta, restricoes: ctx.restricoes, sem, semCorrecao: ctx.semCorrecao });
      if (aj) {
        ({ projeto: atual, conf, sem } = aj);
        ctx.restricoes = aj.restricoes;
      }
    }
    if (ctx.semCorrecao.size) conf = require('./qa-odontologia').semTetos(conf, ctx.semCorrecao);
    if (sem && (sem.parecido || v.tipo !== 'correcao')) h.evento(lead, 'semelhanca', `Versão ${v.n}: ${SEM.texto(sem)}.`);
    Object.assign(v, { projeto: atual, hash: hashDe(atual), conf, sem, pasta });
  }

  /** A avaliação com evidências (os vizinhos: a primeira tela dos 2 sites anteriores mais parecidos). */
  async function avaliar(v, historico) {
    h.etapa(lead, 'avaliando', ctx.rodada);
    const vizinhos = await h.vizinhosParaRevisao(lead, v.projeto, v.conf);
    const r = await ia.avaliarSite(lead, { conf: v.conf, pasta: v.pasta, vizinhos, historico, padrao: h.padraoDaRevisao(lead) });
    ctx.custo += r.custo || 0;
    Object.assign(v, { q: AV.combinar(r.json, v.conf, { validos: r.validos }), rotulos: r.rotulos || {}, vizinhos });
  }

  /** Uma versão nova: conferida, avaliada e guardada. Os erros ficam na versão (o fatal para o ciclo). */
  async function novaVersao(projeto, { tipo, rodada, nivel = 0, historico = null, corrigirEstrutura = true, extra = {} }) {
    const v = { n: ++n, ciclo: ciclo.id, rodada, tipo, nivel, acao, em: new Date().toISOString(), custo: 0, ...extra };
    const t = Date.now();
    const custo0 = ctx.custo;
    ctx.rodada = rodada;
    try {
      await conferir(projeto, v, corrigirEstrutura);
      if (!vivo()) return v;
      if (!v.conf.disponivel) v.erro = 'Sem conferência no navegador (o Chromium não está instalado no servidor).';
      else await avaliar(v, historico);
    } catch (e) {
      if (FATAIS.includes(e.tipo)) fatal = e;
      v.erro = msg(e);
      if (!v.projeto) Object.assign(v, { projeto, hash: hashDe(projeto) });
    } finally {
      v.custo = ctx.custo - custo0;
      v.duracaoMs = Date.now() - t;
      v.capturas = capturasDa(v.pasta);
      v.completa = v.capturas.length > 0;
      todas.push(v);
      if (vivo()) guardar(v);
    }
    return v;
  }

  /** A confirmação: a segunda avaliação, sem o histórico, das mesmas capturas (uma vez por versão). */
  async function confirmar(v) {
    h.etapa(lead, 'confirmando', ctx.rodada);
    const custo0 = ctx.custo;
    try {
      const r = await ia.avaliarSite(lead, { conf: v.conf, pasta: v.pasta, vizinhos: v.vizinhos || [], historico: null, padrao: h.padraoDaRevisao(lead) });
      ctx.custo += r.custo || 0;
      const q2 = AV.combinar(r.json, v.conf, { validos: r.validos });
      const c = AV.confirmar(v.q, q2);
      v.confirmacao = { em: new Date().toISOString(), media: q2.media, minima: q2.minima, passou: AV.notasPassam(q2) };
      v.q = c.qualidade;
      v.confirmada = c.confirmada;
      h.evento(lead, 'qualidade', c.confirmada
        ? `Versão ${v.n} confirmada por uma segunda avaliação independente (média ${virgula(q2.media)}, menor ${virgula(q2.minima)}).`
        : `A segunda avaliação da versão ${v.n} não confirmou o padrão (média ${virgula(q2.media)}, menor ${virgula(q2.minima)}): fica a avaliação que não passou.`);
    } catch (e) {
      if (FATAIS.includes(e.tipo)) fatal = e;
      v.confirmada = false;
      v.confirmacao = { em: new Date().toISOString(), erro: msg(e) };
    }
    v.custo = (v.custo || 0) + ctx.custo - custo0;
    if (vivo()) guardar(v);
  }

  // 1. A versão de agora: a mesma da última avaliação (com as capturas publicadas) ou conferida e avaliada agora
  let base = !naMontagem && acao !== 'reavaliar' ? await reaproveitar(lead, arq, hashOriginal, h) : null;
  if (base) {
    todas.push(base);
    ciclo.versoes.push(base.n);
    ciclo.reaproveitada = base.n;
  } else {
    if (naMontagem && DNA.criativoDe(original)) await h.completarAssinaturas(lead);
    const v = await novaVersao(original, { tipo: naMontagem ? 'inicial' : acao === 'reavaliar' ? 'reavaliacao' : 'inicial', rodada: 0, corrigirEstrutura: corrige });
    if (usavel(v)) base = v;
  }
  const inicial = base || todas[0] || null;
  if (inicial && inicial.q) ciclo.inicial = { n: inicial.n, media: inicial.q.media, minima: inicial.q.minima };
  if (base) h.evento(lead, 'qualidade', `Avaliação ${base.reaproveitada ? 'da última rodada (o site não mudou desde ela)' : 'com evidências'}: média ${virgula(base.q.media)}, menor ${virgula(base.q.minima)}${base.q.abaixo.length ? ` (abaixo de 9: ${base.q.abaixo.map(id => NOMES[id]).join(', ')})` : ''}.`);
  else if (todas[0] && todas[0].erro) h.evento(lead, 'erro', `A avaliação nova não rodou: ${todas[0].erro}`);

  // 2. As rodadas de correção
  let nivel = foco ? (foco.nivel || 1) : 1;
  let semMelhoraNo3 = 0;
  const tentativas = []; // para o corretor: o que já foi tentado e o efeito
  for (let rodada = 1; base && !fatal && vivo(); rodada++) {
    // A versão que chegou ao padrão: a confirmação (no ciclo completo; nas correções focadas, no fim)
    if (!foco && AV.notasPassam(base.q) && !base.confirmada && !base.confirmacao) {
      await confirmar(base);
      if (fatal || !vivo()) break;
      if (!base.confirmada) {
        if (base.confirmacao.erro) { parada = `A confirmação não rodou (${base.confirmacao.erro}).`; break; }
        base = melhorDe(todas.filter(usavel)); // a avaliação que não passou ficou na versão: a melhor pode ser outra
      }
    }
    if (!foco && AV.notasPassam(base.q) && base.confirmada) { parada = 'Chegou ao padrão (média 9,5 ou mais e nada abaixo de 9), confirmado por uma segunda avaliação.'; break; }
    if (rodada > maxRodadas) {
      parada = !maxRodadas ? '' : acao === 'ciclo' ? `Fez as ${maxRodadas} rodada${maxRodadas > 1 ? 's' : ''} de correção.` : 'Fez a correção focada e a reavaliação.';
      break;
    }
    if (ctx.custo >= CUSTO_MAX) { parada = `Chegou no teto de gasto por site (US$ ${virgula(CUSTO_MAX.toFixed(2))}).`; break; }
    if (Date.now() - t0 >= TEMPO_MAX_MS) { parada = `Chegou no teto de tempo por site (${TEMPO_MAX_MS / 60000} minutos).`; break; }
    const lim = ia.limiteAtingido();
    if (lim) { parada = lim; break; }

    // A correção: o plano e as operações da IA, aplicadas e conferidas com as regras de hoje
    ctx.rodada = rodada;
    ciclo.rodadas = rodada;
    ciclo.nivel = nivel;
    salvar();
    const problemas = foco ? foco.criterios.slice() : criteriosACorrigir(base.q);
    h.etapa(lead, 'corrigindo', rodada);
    const custo0 = ctx.custo;
    let ap = null;
    let plano = [];
    let resumoCorrecao = '';
    let erroCorrecao = '';
    try {
      const r = await ia.corrigirSite(lead, { projeto: base.projeto, avaliacao: base.q, problemas, tentativas, nivel, foco, pasta: base.pasta, rotulos: base.rotulos || {}, vizinhos: base.vizinhos || [] });
      ctx.custo += r.custo || 0;
      plano = (Array.isArray(r.json.plano) ? r.json.plano : []).slice(0, 12).map(x => ({ criterio: String(x.criterio || '').slice(0, 40), causa: String(x.causa || '').slice(0, 300), acao: String(x.acao || '').slice(0, 300) }));
      resumoCorrecao = String(r.json.resumo || '').slice(0, 400);
      const ops = (r.json.operacoes || []).filter(o => o && typeof o === 'object').slice(0, COR.MAX_OPERACOES);
      const repetidas = ops.filter(o => ctx.tentadas.has(chaveOp(o)));
      ap = COR.aplicar(lead, base.projeto, ops.filter(o => !ctx.tentadas.has(chaveOp(o))), {
        recentes: require('./criativo/motor').recentes(lead), restricoes: ctx.restricoes, foco,
        totalFotos: (lead.previa.fotos || []).length, componentes: true, estrito: nivel < 3 || Boolean(foco && foco.estrito)
      });
      ap.recusadas.push(...repetidas.map(o => ({ op: o, motivo: 'já foi tentada numa rodada que não melhorou' })));
    } catch (e) {
      if (FATAIS.includes(e.tipo)) { fatal = e; break; }
      erroCorrecao = msg(e);
    }
    const ops = ap ? COR.resumoDasOperacoes(ap) : { aceitas: [], recusadas: [] };
    let melhorou = false;
    let efeito;
    if (!ap || !ap.projeto) {
      efeito = erroCorrecao ? `a correção falhou (${erroCorrecao})` : 'nenhuma operação passou nas regras';
      ciclo.tentativas.push({ rodada, nivel, em: new Date().toISOString(), base: base.n, versao: null, plano, resumo: resumoCorrecao, operacoes: ops, efeito, custo: arred(ctx.custo - custo0) });
      salvar();
    } else {
      const historico = {
        rodada: rodada + 1, anterior: base.q,
        mudancas: [...ops.aceitas, ...(ap.fora || []).map(f => `também mudou junto: ${f}`)],
        antes: capturasAntes(base, ap.aceitas)
      };
      const v = await novaVersao(ap.projeto, {
        tipo: 'correcao', rodada, nivel, historico,
        extra: { base: base.n, operacoes: ops, plano, resumoCorrecao, fora: ap.fora || [], atualizacoes: ap.atualizacoes || [] }
      });
      v.custo = ctx.custo - custo0; // a correção conta na versão que ela gerou
      if (fatal || !vivo()) break;
      if (v.erro || !v.q || !v.q.completa) {
        v.descartada = true;
        v.motivo = v.erro ? `a avaliação não rodou (${v.erro})` : 'a avaliação veio incompleta';
      } else {
        v.regressoes = AV.regressoes(base.q, v.q, base.conf, v.conf);
        if (v.regressoes.length) {
          v.descartada = true;
          v.motivo = `piorou: ${v.regressoes.slice(0, 3).join('; ')}`;
        } else if (melhorQue(v, base)) melhorou = true;
        else v.motivo = `não melhorou (${resumoNotas(base.q, v.q)})`;
      }
      efeito = melhorou ? `melhorou: ${resumoNotas(base.q, v.q)}` : v.motivo;
      guardar(v);
      ciclo.tentativas.push({ rodada, nivel, em: new Date().toISOString(), base: base.n, versao: v.n, plano, resumo: resumoCorrecao, operacoes: ops, efeito, custo: arred(v.custo) });
      salvar();
      if (melhorou) base = v;
    }
    tentativas.push({ rodada, nivel, aceitas: ops.aceitas, recusadas: ops.recusadas, efeito });
    if (!melhorou && ap) for (const a of ap.aceitas || []) ctx.tentadas.add(chaveOp(a.op));
    h.evento(lead, 'qualidade', `Rodada ${rodada} (nível ${nivel}): ${ops.aceitas.length} correção(ões) feita(s)${ops.recusadas.length ? `, ${ops.recusadas.length} recusada(s)` : ''}. ${maiuscula(efeito)}.`);
    // Nota empacada: sobe o nível; no nível 3, duas rodadas seguidas sem melhora param o ciclo
    if (melhorou) semMelhoraNo3 = 0;
    else if (nivel < 3) nivel++;
    else if (++semMelhoraNo3 >= SEM_MELHORA_NO_3) {
      ciclo.empacou = true;
      parada = `${SEM_MELHORA_NO_3} rodadas seguidas sem melhora no nível 3 (recompor a abertura e a composição). Precisa da sua revisão.`;
      break;
    }
  }

  // 3. A confirmação da versão que ficou no padrão (as correções focadas e a reavaliação confirmam aqui)
  if (base && !fatal && vivo() && AV.notasPassam(base.q) && !base.confirmada && !base.confirmacao) {
    await confirmar(base);
    if (!base.confirmada && !fatal) base = melhorDe(todas.filter(usavel)) || base;
  }

  // 4. A melhor versão é publicada
  if (!vivo()) {
    delete lead.cicloQualidade;
    return null;
  }
  ciclo.parada = fatal ? `Parou: ${msg(fatal)}` : parada;
  const escolhida = base || (naMontagem ? todas[0] : null);
  if (!escolhida) {
    // Sem nenhuma versão avaliada (a IA ou o navegador falharam): o site continua como estava, com a avaliação de antes
    lead.previa.projeto = original;
    delete lead.cicloQualidade;
    ciclo.fim = new Date().toISOString();
    ciclo.resultado = 'erro';
    ciclo.parada = ciclo.parada || (todas[0] && todas[0].erro) || 'A avaliação não rodou.';
    salvar();
    lead.previa.custo = arred((lead.previa.custo || 0) + ctx.custo);
    storage.save('leads');
    h.evento(lead, 'erro', `${NOMES_ACAO[acao]}: ${ciclo.parada} O site continua como estava.`);
    return { versao: null, status: h.statusMontado(lead), custo: arred(ctx.custo), fatal };
  }
  const ultima = todas.filter(v => v.n).reduce((m, v) => (!m || v.n > m.n ? v : m), null);
  ciclo.melhor = escolhida.q ? { n: escolhida.n, media: escolhida.q.media, minima: escolhida.q.minima } : { n: escolhida.n, media: null, minima: null };
  ciclo.ultima = ultima && ultima.q ? { n: ultima.n, media: ultima.q.media, minima: ultima.q.minima } : null;
  ciclo.confirmada = Boolean(escolhida.confirmada);
  await publicar(lead, escolhida, { naMontagem, mudou: naMontagem || escolhida.hash !== hashOriginal, ciclo, custo: ctx.custo, todas }, h);
  // As capturas completas ficam na versão inicial, na melhor e na última; das outras, só as primeiras telas
  const ficam = new Set([inicial && inicial.n, escolhida.n, ultima && ultima.n]);
  for (const v of todas) {
    if (v.reaproveitada || ficam.has(v.n)) continue;
    v.capturas = soPrimeirasTelas(pastaDaVersao(slug, v.n));
    v.completa = false;
  }
  for (const r of arq.versoes) {
    const v = todas.find(x => x.n === r.n && !x.reaproveitada);
    if (v) Object.assign(r, { capturas: v.capturas, completa: v.completa, qualidade: v.q || null, confirmada: v.confirmada === undefined ? null : Boolean(v.confirmada), confirmacao: v.confirmacao || null });
    r.publicada = r.n === escolhida.n;
  }
  ciclo.fim = new Date().toISOString();
  ciclo.resultado = h.statusMontado(lead);
  salvar();
  delete lead.cicloQualidade;
  storage.save('leads');
  const ini = ciclo.inicial;
  h.evento(lead, 'qualidade', `${NOMES_ACAO[acao]}: ${ini ? `nota inicial ${virgula(ini.media)} (menor ${virgula(ini.minima)})` : 'sem nota inicial'} → ${escolhida.q ? `fica a versão ${escolhida.n}, média ${virgula(escolhida.q.media)} (menor ${virgula(escolhida.q.minima)})${escolhida.confirmada ? ', confirmada' : ''}` : 'sem nota'}${ciclo.rodadas ? `, em ${ciclo.rodadas} rodada${ciclo.rodadas > 1 ? 's' : ''}` : ''}. ${ciclo.parada}`.trim());
  return { versao: escolhida.n, status: ciclo.resultado, custo: arred(ctx.custo), fatal };
}

/**
 * A versão publicada, reaproveitada: o mesmo projeto da última avaliação desta metodologia, com as capturas publicadas
 * (capturas/) e os rótulos delas. Assim, a correção focada não paga a conferência e a avaliação de novo. null quando o
 * site mudou desde então, quando a avaliação é a de antes ou quando falta alguma captura.
 */
async function reaproveitar(lead, arq, hash, h) {
  const p = lead.previa;
  const q = p.qualidade;
  // reconferir: a avaliação guardada foi feita com a conferência errada (src/previa.js marcarReconferir)
  if (!q || q.metodo !== 'avaliador' || !q.completa || !p.conferencia || !p.conferencia.disponivel || p.reconferir) return null;
  const reg = arq.versoes.find(v => v.publicada && v.hash === hash && v.qualidade);
  if (!reg) return null;
  const dir = pastaCapturas(p.slug);
  const rotulos = reg.rotulos || {};
  if (!Object.keys(rotulos).length || Object.values(rotulos).some(a => !fs.existsSync(path.join(dir, a)))) return null;
  let vizinhos = [];
  try { vizinhos = await h.vizinhosParaRevisao(lead, p.projeto, { assinatura: p.assinatura }); } catch (e) { /* sem vizinhos */ }
  return {
    n: reg.n, ciclo: reg.ciclo, rodada: reg.rodada, tipo: reg.tipo, nivel: reg.nivel, acao: reg.acao, em: reg.em, hash,
    projeto: p.projeto, conf: p.conferencia, guardada: p.conferencia, sem: p.semelhanca || null, pasta: dir, q, rotulos, vizinhos,
    confirmada: Boolean(q.confirmada), confirmacao: reg.confirmacao || (q.confirmada ? { reaproveitada: true } : null), reaproveitada: true
  };
}

/**
 * Publica a versão escolhida: o projeto, as capturas (capturas/), a avaliação, a conferência, a situação e a semelhança
 * no site da empresa, e valida o link. Site mudado: a versão do site sobe e a aprovação sai (precisa da sua aprovação de
 * novo).
 */
async function publicar(lead, v, { naMontagem, mudou, ciclo, custo, todas }, h) {
  const p = lead.previa;
  const slug = p.slug;
  const c = v.conf || { disponivel: false, ok: true, erros: [], avisos: [] };
  if (!v.reaproveitada) {
    const dir = pastaCapturas(slug);
    fs.rmSync(dir, { recursive: true, force: true });
    if (v.pasta && fs.existsSync(v.pasta)) {
      fs.cpSync(v.pasta, dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (SO_AVALIACAO.test(f)) fs.rmSync(path.join(dir, f), { force: true });
    }
  }
  const q = v.q ? { ...v.q } : revisao.combinar(null, c);
  const avaliadas = todas.filter(x => x.q && !x.reaproveitada).length;
  Object.assign(p, {
    projeto: v.projeto,
    situacao: revisao.situacao(c, q),
    qualidade: {
      ...q, rodadas: Math.max(1, avaliadas), rodada: v.rodada || 0, semConferencia: !c.disponivel, revisaoErro: v.q ? '' : (v.erro || ''), regua: revisao.REGUA,
      ...(v.q ? { metodo: 'avaliador', confirmada: Boolean(v.confirmada) } : {}),
      versao: v.n, ciclo: resumoDoCiclo(ciclo)
    }
  });
  if (!v.reaproveitada) {
    Object.assign(p, { conferencia: h.conferenciaGuardada(c), capturas: c.capturas || [] });
    delete p.reconferir; // a conferência é nova
    if (c.assinatura) p.assinatura = c.assinatura;
    if (DNA.criativoDe(v.projeto) && v.sem) p.semelhanca = SEM.paraGuardar(v.sem);
    else delete p.semelhanca;
  }
  if (naMontagem) {
    p.custo = arred((naMontagem.custo || 0) + custo);
    p.aviso = (naMontagem.avisos || []).join(' ');
  } else {
    p.custo = arred((p.custo || 0) + custo);
    if (mudou) {
      p.versaoSite = (p.versaoSite || 1) + 1;
      if (lead.aprovacao) {
        delete lead.aprovacao;
        h.evento(lead, 'qualidade', 'O site mudou: a aprovação que você tinha dado saiu (aprove de novo, se quiser).');
      }
    }
  }
  if (v.sem && v.sem.parecido && DNA.criativoDe(v.projeto)) h.evento(lead, 'semelhanca', `Ficou ${SEM.texto(v.sem)}. O site aparece em Aprovar com o aviso e não sai sozinho pelo envio automático.`);
  storage.save('leads');
  // O link público precisa abrir de verdade
  h.etapa(lead, 'publicando');
  const lk = await h.validarLink(lead);
  if (lk.ok) {
    p.validadaEm = new Date().toISOString();
    p.linkErro = '';
    if (naMontagem || mudou) {
      h.evento(lead, 'publicado', `${h.SITUACOES[p.situacao] || p.situacao}. Link: ${h.urlPublica(lead)}`);
      h.evento(lead, 'link', 'A página, o estilo, o script e a capa abriram pelo link público.');
    }
  } else {
    p.situacao = 'com_erro';
    p.linkErro = lk.erro;
    p.validadaEm = null;
    h.evento(lead, 'link_erro', lk.erro);
  }
  h.evento(lead, 'liberacao', h.textoLiberacao(lead));
  storage.save('leads');
}

/** O ciclo resumido para o painel (na qualidade do site publicado). */
function resumoDoCiclo(c) {
  return {
    id: c.id, acao: c.acao, nome: c.nome, origem: c.origem, montagem: Boolean(c.montagem), inicio: c.inicio, fim: c.fim, rodadas: c.rodadas, maxRodadas: c.maxRodadas,
    nivel: c.nivel, parada: c.parada, custo: arred(c.custo), confirmada: c.confirmada, empacou: c.empacou,
    inicial: c.inicial, melhor: c.melhor, ultima: c.ultima, versoes: c.versoes.length, reaproveitada: c.reaproveitada || null
  };
}

/**
 * As versões do site para o painel: os ciclos (do mais novo ao mais velho) e as versões de cada um, sem o projeto, com
 * as capturas que ficaram. capturaUrl(n, nome, versao): o endereço de uma captura da versão.
 */
function paraPainel(lead, capturaUrl) {
  const p = lead && lead.previa;
  if (!p || !p.slug) return { ciclos: [], versoes: [] };
  const arq = lerVersoes(p.slug);
  const emAndamento = Boolean(lead.cicloQualidade);
  const versoes = arq.versoes.map(v => {
    const { projeto, rotulos, ...resto } = v;
    return {
      ...resto,
      notas: v.qualidade && v.qualidade.notas ? IDS.map(id => ({ id, nome: NOMES[id], ...(v.qualidade.notas[id] || {}) })) : [],
      media: v.qualidade ? v.qualidade.media : null, minima: v.qualidade ? v.qualidade.minima : null,
      capturas: (v.capturas || []).map(nome => ({ nome, url: capturaUrl(v.n, nome, v) }))
    };
  });
  const ciclos = arq.ciclos.slice().reverse().map((c, i) => ({ ...c, interrompido: !c.fim && !(i === 0 && emAndamento) }));
  return { ciclos, versoes };
}

/** O arquivo de uma captura de uma versão (só as que ficaram), ou ''. */
function arquivoCapturaVersao(lead, n, nome) {
  const p = lead && lead.previa;
  if (!p || !p.slug || !/^[a-z0-9-]+\.jpg$/.test(String(nome)) || !Number.isInteger(n) || n < 1) return '';
  const v = lerVersoes(p.slug).versoes.find(x => x.n === n);
  if (!v || !(v.capturas || []).includes(nome)) return '';
  const f = path.join(pastaDaVersao(p.slug, n), nome);
  return fs.existsSync(f) ? f : '';
}

module.exports = {
  RODADAS_PADRAO, RODADAS_MAX, CUSTO_MAX, TEMPO_MAX_MS, SEM_MELHORA_NO_3, ACOES, NOMES_ACAO, FATAIS,
  opcoes, metodologiaNova, motivoParaNao, executar, paraPainel, arquivoCapturaVersao, lerVersoes, apagarVersoes, hashDe,
  melhorQue, criteriosACorrigir, capturasAntes, resumoNotas, chaveOp
};
