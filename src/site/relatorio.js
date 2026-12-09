/**
 * Relatório da qualidade dos sites (aba Aprovar, "Copiar relatório"): o que segura as notas, para corrigir a causa nas
 * peças e nas instruções, sem baixar o padrão. Só as contas e o texto (sem servidor, sem IA): src/previa.js junta os
 * dados (os sites em Aprovar agora, o registro das tentativas do robô e o gasto da IA).
 *
 * - agora: os sites em Aprovar, entre no padrão, aprovados por você, com o robô e separados;
 * - últimos 30 dias: as tentativas do robô (sites novos, segundas chances e ciclos), quantas chegaram ao padrão, os
 *   separados e o custo médio por site no padrão (o gasto da IA no período dividido pelos sites que chegaram ao padrão);
 * - por critério: quantas vezes ficou abaixo de 9 (com até 3 exemplos do motivo) e as notas 9 ou 10 sem evidência;
 * - as causas mais comuns: as condições da liberação que falharam, os tetos das medições do navegador e por que o ciclo
 *   de correção parou.
 *
 * Cada site (agora) e cada tentativa (registro) chegam no mesmo formato (o retrato da qualidade): { segmento, status,
 * noPadrao, media, minima, metodo, confirmada, abaixo: [{ id, nota, problema, onde }], semEvidencia: [id], tetos: [{ id,
 * teto, ia, problema }], falhas: [id], parada }.
 */
const revisao = require('./revisao');

const DIA_MS = 86400000;
const DIAS = 30;
const EXEMPLOS = 3;
const TIPOS = { novo: 'Sites novos', segunda: 'Segundas chances', ciclo: 'Ciclos de correção' };

const dinheiro = (v) => (Number.isFinite(v) ? `US$ ${v.toFixed(2).replace('.', ',')}` : '—');
const curto = (t, n = 160) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};
/** O motivo da parada do ciclo sem os números da vez (para juntar as iguais). */
const paradaGeral = (t) => curto(String(t || '').replace(/\([^)]*\)/g, '').replace(/\d+([.,]\d+)?/g, 'N').replace(/\s+\./g, '.'), 140);

function contarPor(lista, chaveDe) {
  const m = new Map();
  for (const x of lista) for (const k of [].concat(chaveDe(x) || [])) m.set(k, (m.get(k) || 0) + 1);
  return m;
}

/**
 * O relatório: dados { agora: [retrato + { separado, noRobo, aprovadaPorVoce }], log: [tentativas do registro], gasto30
 * (o gasto da IA nos últimos 30 dias, em US$), separados30 (as empresas separadas nos últimos 30 dias), metodologiaNova,
 * aprovarAntes, now }. Devolve { geradoEm, agora, dias30, criterios, causas, texto }.
 */
function montar({ agora = [], log = [], gasto30 = 0, separados30 = 0, metodologiaNova = false, aprovarAntes = true, now = Date.now() } = {}) {
  const desde = now - DIAS * DIA_MS;
  const recentes = log.filter(e => Date.parse(e.at) >= desde);

  const resumoAgora = {
    total: agora.length,
    noPadrao: agora.filter(s => s.noPadrao && !s.separado).length,
    aprovadasPorVoce: agora.filter(s => s.aprovadaPorVoce && !s.noPadrao).length,
    noRobo: agora.filter(s => !s.noPadrao && !s.aprovadaPorVoce && !s.separado && s.noRobo).length,
    separados: agora.filter(s => s.separado).length
  };
  resumoAgora.outros = resumoAgora.total - resumoAgora.noPadrao - resumoAgora.aprovadasPorVoce - resumoAgora.noRobo - resumoAgora.separados;

  const porTipo = Object.fromEntries(Object.keys(TIPOS).map(t => {
    const d = recentes.filter(e => e.tipo === t);
    return [t, { tentativas: d.length, noPadrao: d.filter(e => e.noPadrao).length }];
  }));
  const sitesNoPadrao = new Set(recentes.filter(e => e.noPadrao).map(e => e.leadId)).size;
  const dias30 = {
    tentativas: recentes.length, porTipo, separados: separados30, sitesNoPadrao,
    gasto: Math.round(gasto30 * 100) / 100,
    custoPorSiteNoPadrao: sitesNoPadrao ? Math.round((gasto30 / sitesNoPadrao) * 100) / 100 : null
  };

  // Por critério: abaixo de 9 (agora e nas tentativas dos 30 dias), até 3 exemplos (os das tentativas mais novas e os
  // dos sites de agora) e as notas 9 ou 10 sem evidência
  const exemplosDe = (id) => {
    const vistos = new Set();
    const ex = [];
    for (const fonte of [[...recentes].reverse(), agora]) {
      for (const s of fonte) {
        const a = (s.abaixo || []).find(x => x.id === id);
        const texto = a && curto(a.problema);
        if (!texto || vistos.has(texto)) continue;
        vistos.add(texto);
        ex.push({ nota: a.nota, problema: texto, onde: curto(a.onde, 80), segmento: s.segmento || '' });
        if (ex.length >= EXEMPLOS) return ex;
      }
    }
    return ex;
  };
  const criterios = revisao.CRITERIOS.map(c => ({
    id: c.id, nome: c.nome,
    agora: agora.filter(s => (s.abaixo || []).some(a => a.id === c.id)).length,
    dias30: recentes.filter(e => (e.abaixo || []).some(a => a.id === c.id)).length,
    semEvidencia: { agora: agora.filter(s => (s.semEvidencia || []).includes(c.id)).length, dias30: recentes.filter(e => (e.semEvidencia || []).includes(c.id)).length },
    exemplos: exemplosDe(c.id)
  })).sort((a, b) => (b.agora + b.dias30) - (a.agora + a.dias30));

  // As causas: a liberação (só dos que não chegaram ao padrão), os tetos das medições e as paradas do ciclo
  const fora = agora.filter(s => !s.noPadrao);
  const foraLog = recentes.filter(e => !e.noPadrao);
  const libAgora = contarPor(fora, s => s.falhas);
  const libLog = contarPor(foraLog, e => e.falhas);
  const liberacao = revisao.CONDICOES.map(c => ({ id: c.id, nome: c.nome, agora: libAgora.get(c.id) || 0, dias30: libLog.get(c.id) || 0 }))
    .filter(x => x.agora || x.dias30).sort((a, b) => (b.agora + b.dias30) - (a.agora + a.dias30));
  const comTeto = [...recentes, ...agora];
  const tetos = revisao.CRITERIOS.map(c => {
    const com = comTeto.filter(s => (s.tetos || []).some(t => t.id === c.id));
    const ex = com.map(s => (s.tetos.find(t => t.id === c.id) || {}).problema).find(Boolean) || '';
    return { id: c.id, nome: c.nome, vezes: com.length, exemplo: curto(ex) };
  }).filter(x => x.vezes).sort((a, b) => b.vezes - a.vezes);
  const paradas = [...contarPor([...recentes, ...agora].filter(s => s.parada), s => paradaGeral(s.parada)).entries()]
    .map(([texto, vezes]) => ({ texto, vezes })).sort((a, b) => b.vezes - a.vezes).slice(0, 8);

  const r = {
    geradoEm: new Date(now).toISOString(), metodologiaNova: Boolean(metodologiaNova), aprovarAntes: Boolean(aprovarAntes),
    agora: resumoAgora, dias30, criterios, causas: { liberacao, tetos, paradas }
  };
  r.texto = texto(r);
  return r;
}

/** O relatório em texto, para copiar e mandar. */
function texto(r) {
  const data = new Date(r.geradoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const a = r.agora;
  const d = r.dias30;
  const L = [];
  L.push(`Relatório da qualidade dos sites — ${data}`);
  L.push(`Metodologia nova: ${r.metodologiaNova ? 'ligada' : 'desligada'}. Aprovar antes do envio: ${r.aprovarAntes ? 'ligado' : 'desligado'}.`);
  L.push('');
  L.push(`Agora (sites em Aprovar): ${a.total}`);
  L.push(`- No padrão (saem sozinhos): ${a.noPadrao}`);
  L.push(`- Aprovados por você: ${a.aprovadasPorVoce}`);
  L.push(`- Com o robô (corrigir, refazer ou conferir): ${a.noRobo}`);
  L.push(`- Separados (não chegaram ao padrão): ${a.separados}`);
  if (a.outros > 0) L.push(`- Outros (esperam você): ${a.outros}`);
  L.push('');
  L.push(`Últimos ${DIAS} dias (tentativas do robô): ${d.tentativas}`);
  const pt = d.porTipo;
  L.push(`- Sites novos: ${pt.novo.tentativas}; no padrão na 1ª: ${pt.novo.noPadrao}`);
  L.push(`- Segundas chances: ${pt.segunda.tentativas}; no padrão na 2ª: ${pt.segunda.noPadrao}`);
  L.push(`- Ciclos de correção: ${pt.ciclo.tentativas}; no padrão: ${pt.ciclo.noPadrao}`);
  L.push(`- Separados: ${d.separados}`);
  L.push(`- Gasto da IA: ${dinheiro(d.gasto)}; por site no padrão: ${d.custoPorSiteNoPadrao === null ? '— (nenhum site chegou ao padrão)' : dinheiro(d.custoPorSiteNoPadrao)}`);
  L.push('');
  const comNota = r.criterios.filter(c => c.agora || c.dias30);
  L.push('Abaixo de 9, por critério (agora / 30 dias):');
  if (!comNota.length) L.push('- Nenhum.');
  for (const c of comNota) {
    L.push(`- ${c.nome}: ${c.agora} / ${c.dias30}`);
    for (const e of c.exemplos) L.push(`    • ${e.nota !== undefined ? `nota ${e.nota}: ` : ''}${e.problema}${e.onde ? ` (onde: ${e.onde})` : ''}${e.segmento ? ` [${e.segmento}]` : ''}`);
  }
  const semEv = r.criterios.filter(c => c.semEvidencia.agora || c.semEvidencia.dias30);
  if (semEv.length) L.push(`Notas 9 ou 10 sem evidência (agora / 30 dias): ${semEv.map(c => `${c.nome} ${c.semEvidencia.agora} / ${c.semEvidencia.dias30}`).join('; ')}.`);
  L.push('');
  L.push('O que segura a liberação (agora / 30 dias):');
  if (!r.causas.liberacao.length) L.push('- Nada.');
  for (const x of r.causas.liberacao) L.push(`- ${x.nome}: ${x.agora} / ${x.dias30}`);
  if (r.causas.tetos.length) {
    L.push('');
    L.push('Notas limitadas pelas medições do navegador:');
    for (const t of r.causas.tetos) L.push(`- ${t.nome}: ${t.vezes}${t.exemplo ? `. Ex.: ${t.exemplo}` : ''}`);
  }
  if (r.causas.paradas.length) {
    L.push('');
    L.push('Por que o ciclo de correção parou:');
    for (const p of r.causas.paradas) L.push(`- ${p.texto} (${p.vezes})`);
  }
  return L.join('\n');
}

module.exports = { montar, texto, paradaGeral, DIAS, TIPOS };
