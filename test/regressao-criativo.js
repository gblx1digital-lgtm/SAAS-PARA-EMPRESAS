/**
 * Regressão dos sites do motor de direção criativa (projeto.criativo), no molde de test/regressao-arte.js: a mesma
 * empresa dá sempre a mesma página.
 * - as prévias guardadas (test/fixtures/criativo-projetos.json: as clínicas de test/fixtures/criativo-casos.js, montadas
 *   pelo motor no dia da trava, como ficam guardadas na empresa): o HTML (demonstração e oficial), o CSS próprio de cada
 *   site, as imagens ilustrativas que a página usa, as fontes e as páginas de agendamento e do painel não podem mudar;
 * - o estilo comum das páginas novas (src/site/criativo.css): o conteúdo não pode mudar (os outros arquivos comuns já
 *   estão em test/regressao-arte.js);
 * - as barbearias do motor novo, numa trava à parte (test/fixtures/criativo-projetos-barbearia.json, com as barbearias
 *   de test/fixtures/criativo-casos-barbearia.js, e test/fixtures/regressao-criativo-barbearia.json): as mesmas
 *   páginas e o estilo próprio da barbearia (src/site/criativo-barbearia.css);
 * - as pizzarias do motor novo, em outra trava à parte (test/fixtures/criativo-projetos-pizzaria.json, com as pizzarias
 *   de test/fixtures/criativo-casos-pizzaria.js, e test/fixtures/regressao-criativo-pizzaria.json): as mesmas páginas e
 *   o estilo próprio da pizzaria (src/site/criativo-pizzaria.css). A pizzaria não tem agendamento nem painel.
 * Os números de versão dos arquivos (?v=...) são ignorados aqui também.
 *
 *   node test/regressao-criativo.js                      confere as três travas
 *   node test/regressao-criativo.js --gravar             monta e grava de novo as clínicas e as assinaturas delas (só
 *                                                        quando a mudança for de propósito)
 *   node test/regressao-criativo.js --gravar-barbearia   o mesmo, só nas barbearias (a trava das clínicas não muda)
 *   node test/regressao-criativo.js --gravar-pizzaria    o mesmo, só nas pizzarias (as outras duas travas não mudam)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'regressao-criativo-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const pagina = require('../src/site/pagina');
const ilustrativas = require('../src/site/ilustrativas');
const paginas = require('../src/agenda/paginas');
const D = require('../src/site/criativo/dna');
const fontes = require('../src/site/criativo/fontes');

const ARQUIVO = path.join(__dirname, 'fixtures', 'regressao-criativo.json');
const PROJETOS = path.join(__dirname, 'fixtures', 'criativo-projetos.json');
const ARQUIVO_BB = path.join(__dirname, 'fixtures', 'regressao-criativo-barbearia.json');
const PROJETOS_BB = path.join(__dirname, 'fixtures', 'criativo-projetos-barbearia.json');
const ARQUIVO_PZ = path.join(__dirname, 'fixtures', 'regressao-criativo-pizzaria.json');
const PROJETOS_PZ = path.join(__dirname, 'fixtures', 'criativo-projetos-pizzaria.json');
const ARTE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'odontologia-arte.json'), 'utf8'));
const GRAVAR = process.argv.includes('--gravar');
const GRAVAR_BB = process.argv.includes('--gravar-barbearia');
const GRAVAR_PZ = process.argv.includes('--gravar-pizzaria');
const BASE = 'https://exemplo.com.br';
const copia = (o) => JSON.parse(JSON.stringify(o));
const normal = (s) => (Buffer.isBuffer(s) ? s : Buffer.from(String(s).replace(/\?v=[0-9a-z]+/gi, '?v=X')));
const assinatura = (s) => crypto.createHash('sha256').update(normal(s)).digest('hex').slice(0, 32);
const COMUNS = ['src/site/criativo.css'];
const COMUNS_BB = ['src/site/criativo-barbearia.css'];
const COMUNS_PZ = ['src/site/criativo-pizzaria.css'];

/** As prévias do motor novo, montadas agora (só com --gravar): o lead guardado e as opções da versão oficial. */
function montar() {
  const { CASOS, leadDe } = require('./fixtures/criativo-casos');
  return {
    agora: ARTE.agora,
    casos: CASOS.map((c) => {
      const { lead } = leadDe(c);
      const base = ARTE.casos.find(x => x.rotulo === c.base);
      return { rotulo: c.id, lead, oficial: copia(base.oficial || {}) };
    })
  };
}

/** As barbearias do motor novo, montadas agora (só com --gravar-barbearia), no mesmo dia das clínicas. */
function montarBarbearia() {
  const { CASOS, leadDe } = require('./fixtures/criativo-casos-barbearia');
  const agora = new Date(ARTE.agora);
  return { agora: ARTE.agora, casos: CASOS.map(c => ({ rotulo: `barbearia/${c.id}`, lead: leadDe(c, { agora }).lead, oficial: {} })) };
}

/** As pizzarias do motor novo, montadas agora (só com --gravar-pizzaria), no mesmo dia das clínicas. */
function montarPizzaria() {
  const { CASOS, leadDe } = require('./fixtures/criativo-casos-pizzaria');
  const agora = new Date(ARTE.agora);
  return { agora: ARTE.agora, casos: CASOS.map(c => ({ rotulo: `pizzaria/${c.id}`, lead: leadDe(c, { agora }).lead, oficial: {} })) };
}

function assinaturas(guardados, comuns = COMUNS) {
  const a = {};
  const por = (chave, valor) => { a[chave] = assinatura(valor); };
  for (const arq of comuns) a[`arquivo/${arq}`] = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', arq))).digest('hex').slice(0, 32);
  const agora = new Date(guardados.agora);
  for (const caso of guardados.casos) {
    const rotulo = `criativo/${caso.rotulo}`;
    const dna = D.criativoDe(caso.lead.previa.projeto);
    if (!dna) throw new Error(`${caso.rotulo}: a prévia guardada não tem a direção criativa`);
    const oficial = { base: BASE, modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora, ...copia(caso.oficial || {}) };
    const of = pagina.pagina(copia(caso.lead), oficial);
    const cssOf = pagina.css(copia(caso.lead), { rotas: pagina.ROTAS_EXPORTACAO });
    por(`${rotulo}/demo`, pagina.pagina(copia(caso.lead), { base: BASE, agora }));
    por(`${rotulo}/oficial`, of);
    por(`${rotulo}/css`, pagina.css(copia(caso.lead)));
    por(`${rotulo}/css-oficial`, cssOf);
    a[`${rotulo}/ilustrativas`] = ilustrativas.usadas(of + cssOf).join(',');
    a[`${rotulo}/fontes`] = fontes.fontesDe(dna.tipografia, dna.detalhe, '').arquivos.join(',');
    // A pizzaria não tem agendamento nem painel (o pedido vai pelo WhatsApp)
    if (caso.lead.segment === 'pizzaria') continue;
    por(`${rotulo}/agendar`, paginas.paginaAgendar(copia(caso.lead), { agora }));
    por(`${rotulo}/painel`, paginas.paginaPainel(copia(caso.lead), { agora }));
  }
  return a;
}

/** Confere uma trava: as assinaturas de agora contra as gravadas. Devolve quantas mudaram. */
function conferir(rotulo, projetos, arquivo, comuns) {
  const agora = assinaturas(JSON.parse(fs.readFileSync(projetos, 'utf8')), comuns);
  const antes = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  let ok = 0;
  const mudou = [];
  for (const k of new Set([...Object.keys(antes), ...Object.keys(agora)])) {
    if (antes[k] === agora[k]) ok++;
    else mudou.push(`${k}: ${antes[k] === undefined ? '(novo)' : antes[k]} → ${agora[k] === undefined ? '(sumiu)' : agora[k]}`);
  }
  for (const m of mudou) console.log(`FALHA mudou ${m}`);
  console.log(`\nRegressão (${rotulo}): ${ok} iguais, ${mudou.length} diferentes`);
  return mudou.length;
}

function gravar(guardados, projetos, arquivo, comuns) {
  fs.writeFileSync(projetos, `${JSON.stringify(guardados)}\n`);
  const agora = assinaturas(guardados, comuns);
  fs.writeFileSync(arquivo, `${JSON.stringify(agora, null, 2)}\n`);
  console.log(`Gravadas ${guardados.casos.length} prévias em ${path.relative(process.cwd(), projetos)} e ${Object.keys(agora).length} assinaturas em ${path.relative(process.cwd(), arquivo)}`);
}

if (GRAVAR) gravar(montar(), PROJETOS, ARQUIVO, COMUNS);
else if (GRAVAR_BB) gravar(montarBarbearia(), PROJETOS_BB, ARQUIVO_BB, COMUNS_BB);
else if (GRAVAR_PZ) gravar(montarPizzaria(), PROJETOS_PZ, ARQUIVO_PZ, COMUNS_PZ);
else {
  const mudou = conferir('motor de direção criativa', PROJETOS, ARQUIVO, COMUNS) +
    conferir('motor de direção criativa, barbearia', PROJETOS_BB, ARQUIVO_BB, COMUNS_BB) +
    conferir('motor de direção criativa, pizzaria', PROJETOS_PZ, ARQUIVO_PZ, COMUNS_PZ);
  if (mudou) process.exitCode = 1;
}
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
