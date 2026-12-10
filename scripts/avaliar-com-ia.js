#!/usr/bin/env node
/**
 * Avaliação de verdade, com a IA, de clínicas fictícias montadas uma depois da outra pelo mesmo caminho do robô
 * (previa.preparar: a direção criativa da IA, a montagem pelo motor, a conferência no navegador, a comparação com os sites
 * anteriores e o ciclo de qualidade da metodologia nova, com o avaliador e o corretor). Serve para ver as notas que a IA
 * dá aos sites do motor de agora antes de publicar uma mudança.
 *
 * Gasta créditos da IA: só roda com --sim. A chave vem de CHAVE_IA_GBL ou de ANTHROPIC_API_KEY (nas sessões do Claude
 * Code na nuvem, use CHAVE_IA_GBL: a variável ANTHROPIC_API_KEY é a do próprio Claude Code e não chega às sessões; o
 * script passa a chave para o sistema só no processo dele). Tudo fica numa pasta temporária, com
 * o próprio limite de gasto (--limite, em US$): nada encosta nos dados do sistema, nenhuma mensagem é enviada (WhatsApp
 * falso), o envio automático fica desligado e o Google não é chamado (a lista das fotos do Google é simulada, e a
 * conferência mostra os blocos neutros no lugar delas, como no robô). As clínicas são fictícias.
 *
 *   node scripts/avaliar-com-ia.js --sim [--n 4] [--rodadas 3] [--limite 20] [--saida <pasta>] [--nicho odontologia]
 *
 * --nicho: odontologia (o padrão), barbearia, pizzaria ou misto (uma clínica, uma barbearia e uma pizzaria, em sequência).
 *
 * --n: quantas clínicas (1 a 8); --rodadas: as rodadas de correção do ciclo (1 a 8; o padrão do sistema é 5); --limite:
 * o gasto máximo em US$ (o sistema para de chamar a IA ao chegar nele). A saída: um resumo por clínica (o status, a
 * média, a menor nota, os critérios abaixo de 9 com o motivo, a composição da primeira dobra, a semelhança e o custo),
 * o relatorio.json e as primeiras telas (computador e celular) de cada site na pasta de saída.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const arg = (nome, padrao) => { const i = process.argv.indexOf(nome); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao; };
const N = Math.max(1, Math.min(8, Math.round(Number(arg('--n', 4))) || 4));
const RODADAS = Math.max(1, Math.min(8, Math.round(Number(arg('--rodadas', 3))) || 3));
const LIMITE = Math.max(1, Number(arg('--limite', 20)) || 20);
// O nicho das empresas fictícias: odontologia (o de sempre), barbearia, pizzaria ou misto (um de cada, em sequência)
const NICHO = ['odontologia', 'barbearia', 'pizzaria', 'misto'].includes(arg('--nicho', 'odontologia')) ? arg('--nicho', 'odontologia') : 'odontologia';
const SAIDA = path.resolve(arg('--saida', path.join(os.tmpdir(), `avaliar-com-ia-${Date.now()}`)));

if (!process.argv.includes('--sim')) {
  console.log(`Este script chama a IA de verdade e gasta créditos (até US$ ${LIMITE}). Rode de novo com --sim para confirmar.`);
  process.exit(1);
}
const CHAVE = String(process.env.CHAVE_IA_GBL || process.env.ANTHROPIC_API_KEY || '').trim();
if (CHAVE.length <= 10) {
  console.log('Falta a chave da IA neste ambiente (CHAVE_IA_GBL ou ANTHROPIC_API_KEY).');
  process.exit(1);
}
process.env.ANTHROPIC_API_KEY = CHAVE; // só neste processo (o sistema lê daqui)

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'avaliar-com-ia-dados-'));
const PORTA = 7700 + Math.floor(Math.random() * 200);
Object.assign(process.env, {
  DATA_DIR: DATA, PORT: String(PORTA), ADMIN_PASSWORD: `senha-${Date.now()}`, WHATSAPP_FAKE: '1', GOOGLE_PLACES_API_KEY: '',
  PREVIA_URL: `http://127.0.0.1:${PORTA}`
});
delete process.env.ANTHROPIC_BASE_URL;
delete process.env.QA_FALSO;
if (process.env.NODE_ENV === 'test') delete process.env.NODE_ENV; // nos testes, a IA só fala com o servidor falso
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];
process.chdir(RAIZ);
fs.mkdirSync(SAIDA, { recursive: true });

// As clínicas fictícias (a ficha de teste com outros nomes, bairros, cidades, horários e categorias)
const fx = require('../test/fixtures/sites');
const CLINICAS = [
  // O DDD do telefone de cada uma é o da cidade (a avaliação de verdade estranhou o 31 de Belo Horizonte em São Paulo)
  { nome: 'Clínica Ipê Fictícia', bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG', ddd: '31', categoria: 'Clínica odontológica', sabado: '08:00 – 12:00' },
  { nome: 'Consultório Aroeira Fictício', bairro: 'Pinheiros', cidade: 'São Paulo', uf: 'SP', ddd: '11', categoria: 'Dentista', sabado: 'Fechado' },
  { nome: 'Odonto Jacarandá Fictícia', bairro: 'Batel', cidade: 'Curitiba', uf: 'PR', ddd: '41', categoria: 'Clínica odontológica', sabado: '09:00 – 13:00' },
  { nome: 'Clínica Buriti Fictícia', bairro: 'Asa Sul', cidade: 'Brasília', uf: 'DF', ddd: '61', categoria: 'Ortodontista', sabado: 'Fechado' },
  { nome: 'Sorriso Pitanga Fictício', bairro: 'Boa Viagem', cidade: 'Recife', uf: 'PE', ddd: '81', categoria: 'Dentista', sabado: '08:00 – 12:00' },
  { nome: 'Clínica Jabuticaba Fictícia', bairro: 'Centro', cidade: 'Joinville', uf: 'SC', ddd: '47', categoria: 'Clínica odontológica', sabado: 'Fechado' },
  { nome: 'Odonto Manacá Fictícia', bairro: 'Moinhos de Vento', cidade: 'Porto Alegre', uf: 'RS', ddd: '51', categoria: 'Implantodontista', sabado: '08:00 – 12:00' },
  { nome: 'Clínica Ingá Fictícia', bairro: 'Meireles', cidade: 'Fortaleza', uf: 'CE', ddd: '85', categoria: 'Clínica odontológica', sabado: 'Fechado' }
];
// As barbearias e as pizzarias fictícias (as fichas de teste delas com outros nomes, bairros e cidades)
const BARBEARIAS = [
  { nome: 'Barbearia Cedro Fictícia', bairro: 'Funcionários', cidade: 'Belo Horizonte', uf: 'MG', ddd: '31', categoria: 'Barbearia' },
  { nome: 'Studio Navalha Fictício', bairro: 'Vila Madalena', cidade: 'São Paulo', uf: 'SP', ddd: '11', categoria: 'Barbearia' },
  { nome: 'Barbearia Angico Fictícia', bairro: 'Água Verde', cidade: 'Curitiba', uf: 'PR', ddd: '41', categoria: 'Barbearia' },
  { nome: 'Dom Ipê Barbearia Fictícia', bairro: 'Asa Norte', cidade: 'Brasília', uf: 'DF', ddd: '61', categoria: 'Barbearia' }
];
const PIZZARIAS = [
  { nome: 'Pizzaria Jatobá Fictícia', bairro: 'Mooca', cidade: 'São Paulo', uf: 'SP', ddd: '11', categoria: 'Pizzaria' },
  { nome: 'Forno Sucupira Fictício', bairro: 'Cidade Baixa', cidade: 'Porto Alegre', uf: 'RS', ddd: '51', categoria: 'Pizzaria' },
  { nome: 'Pizzaria Baru Fictícia', bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG', ddd: '31', categoria: 'Pizzaria' },
  { nome: 'Cantina Guatambu Fictícia', bairro: 'Batel', cidade: 'Curitiba', uf: 'PR', ddd: '41', categoria: 'Pizzaria' }
];
const FICHA = { odontologia: [fx.CLINICA, /Clínica Sorriso Leve|Sorriso Leve/g], barbearia: [fx.BARBEARIA, /Barbearia Seu Zeca|Seu Zeca/g], pizzaria: [fx.PIZZARIA, /Pizzaria Dom Bastião|Dom Bastião/g] };
const DO_NICHO = { odontologia: CLINICAS, barbearia: BARBEARIAS, pizzaria: PIZZARIAS };
const EMPRESAS = Array.from({ length: N }, (_, i) => {
  const nicho = NICHO === 'misto' ? ['odontologia', 'barbearia', 'pizzaria'][i % 3] : NICHO;
  const lista = DO_NICHO[nicho];
  return { ...lista[(NICHO === 'misto' ? Math.floor(i / 3) : i) % lista.length], nicho };
});
const leadsDeTeste = EMPRESAS.map((c, i) => {
  const [ficha, nomeDela] = FICHA[c.nicho];
  const l = JSON.parse(JSON.stringify(ficha).replace(nomeDela, c.nome));
  l.id = `avaliar-${i + 1}`;
  l.name = c.nome;
  l.bairro = c.bairro;
  l.city = c.cidade;
  l.uf = c.uf;
  l.category = c.categoria;
  l.address = `Rua Fictícia, ${100 + i * 37} - ${c.bairro}, ${c.cidade} - ${c.uf}`;
  l.phone = `(${c.ddd}) 3${String(200 + i * 11).padStart(3, '0')}-${String(4000 + i * 123).slice(0, 4)}`;
  if (c.sabado) l.hours = (l.hours || []).map(h => (/^sábado/.test(h) ? `sábado: ${c.sabado}` : h));
  l.placeId = `ficticio-${i + 1}`;
  // A ficha com as mesmas 5 fotos da lista do Google simulada abaixo (a avaliação confere a ficha com a página)
  l.photos = [1, 2, 3, 4, 5].map(n => ({ name: `places/${l.placeId}/photos/f${n}`, width: 1600, height: n === 3 ? 2000 : 1067, authorAttributions: [{ displayName: c.nome }] }));
  l.status = 'novo';
  delete l.previa;
  return l;
});
fs.writeFileSync(path.join(DATA, 'leads.json'), JSON.stringify(leadsDeTeste));
// A metodologia nova (o avaliador e o corretor), as rodadas e o limite de gasto desta pasta; o envio automático desligado
// (o nome de quem se apresenta na mensagem: sem ele, a mensagem do WhatsApp não é escrita e a montagem para no fim)
fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify({ metodologiaNova: true, rodadasQualidade: RODADAS, iaLimiteMes: LIMITE, previaLigada: true, senderName: 'Equipe de teste' }));

(async () => {
  require('../server.js');
  await new Promise(r => setTimeout(r, 2500));
  const leads = require('../src/leads');
  const storage = require('../src/storage');
  const previa = require('../src/previa');
  const ia = require('../src/ia');
  const fotos = require('../src/site/fotos');
  const DNA = require('../src/site/criativo/dna');
  const C = require('../src/site/criativo/composicao');
  // A lista das fotos do Google simulada (deitadas, publicadas pela própria clínica): o site é montado como com as fotos
  // do Google, e a conferência mostra os blocos neutros no lugar delas (nada do Google é pedido)
  const fotosGoogle = require('../src/fotos-google');
  fotosGoogle.vivo = async (placeId) => {
    const l = leads.all().find(x => x.placeId === placeId);
    if (!l) return null;
    return { placeId, fotos: [1, 2, 3, 4, 5].map(n => ({ name: `places/${placeId}/photos/f${n}`, w: 1600, h: n === 3 ? 2000 : 1067, o: n === 3 ? 'v' : 'h', autores: [{ nome: l.name, uri: '' }], denunciar: '', maps: '' })) };
  };
  const custoDe = (id) => storage.read('ia-log', []).filter(e => e.leadId === id).reduce((s, e) => s + (Number(e.custo) || 0), 0);
  const relatorio = [];
  for (const base of leadsDeTeste) {
    const lead = leads.all().find(x => x.id === base.id);
    const t0 = Date.now();
    console.log(`\n>> ${lead.name}: montando com a IA (a direção, a conferência e o ciclo de qualidade com até ${RODADAS} rodadas)...`);
    let erro = '';
    let fatal = false;
    try {
      await previa.preparar(lead, { motivo: 'manual' });
    } catch (e) {
      erro = String(e && e.message || e).slice(0, 300);
      // A chave recusada, sem crédito ou no limite de gasto: as próximas clínicas parariam no mesmo ponto
      fatal = ['chave', 'credito', 'limite', 'config', 'pausa'].includes(e && e.tipo);
      console.log(`   parou: ${erro}`);
    }
    const p = lead.previa || {};
    const q = p.qualidade || {};
    const dna = p.projeto ? DNA.criativoDe(p.projeto) : null;
    const notas = q.notas && typeof q.notas === 'object' ? q.notas : {};
    const abaixo = Object.entries(notas).filter(([, v]) => v && Number(v.nota) < 9).map(([k, v]) => ({ criterio: k, nota: v.nota, motivo: String(v.motivo || v.problema || '').slice(0, 400) }));
    // Os critérios com 9: o que falta para 10 (o avaliador), o caminho da média 9,5
    const para10 = Object.entries(notas).filter(([, v]) => v && Number(v.nota) === 9 && v.para10).map(([k, v]) => ({ criterio: k, para10: String(v.para10).slice(0, 300) }));
    const item = {
      nome: lead.name, nicho: lead.segment, status: p.projeto ? previa.statusMontado(lead) : 'sem site', situacao: p.situacao || '', erro,
      media: q.media ?? null, minima: q.minima ?? null, confirmada: Boolean(q.confirmada), rodadas: q.rodadas ?? null,
      notas: Object.fromEntries(Object.entries(notas).map(([k, v]) => [k, v && v.nota])), abaixo, para10,
      dobra: dna ? dna.primeira_dobra : '', composicao: dna ? C.descricao(dna) : '', direcao: dna ? dna.direcao : '',
      semelhanca: p.semelhanca ? { com: p.semelhanca.nome, pct: Math.round(Math.max(p.semelhanca.total, p.semelhanca.dobra) * 100), parecido: Boolean(p.semelhanca.parecido) } : null,
      custo: Math.round(custoDe(lead.id) * 100) / 100, minutos: Math.round((Date.now() - t0) / 6000) / 10
    };
    relatorio.push(item);
    // As primeiras telas da última conferência (para olhar o desenho)
    try {
      const cap = path.join(fotos.pastaDaPrevia(p.slug), 'capturas');
      for (const f of ['computador-topo.jpg', 'celular-390-topo.jpg']) if (fs.existsSync(path.join(cap, f))) fs.copyFileSync(path.join(cap, f), path.join(SAIDA, `${lead.id}-${f}`));
    } catch (e) { /* sem capturas: só o resumo */ }
    console.log(`   ${item.status}: média ${item.media ?? '—'}, menor ${item.minima ?? '—'}${item.confirmada ? ' (confirmada)' : ''}; ${item.dobra}${item.composicao ? ` (${item.composicao})` : ''}; ${item.semelhanca ? `${item.semelhanca.pct}% com ${item.semelhanca.com}${item.semelhanca.parecido ? ', parecido demais' : ''}` : 'sem comparação'}; US$ ${item.custo}; ${item.minutos} min`);
    for (const a of abaixo) console.log(`     ${a.criterio} ${a.nota}: ${a.motivo}`);
    for (const a of para10) console.log(`     ${a.criterio} 9, para 10: ${a.para10}`);
    fs.writeFileSync(path.join(SAIDA, 'relatorio.json'), JSON.stringify({ rodadas: RODADAS, limite: LIMITE, gasto: ia.gasto(), clinicas: relatorio }, null, 1));
    if (fatal) { console.log('\nA IA não pode continuar (chave, crédito ou limite): parou aqui.'); break; }
    if (ia.limiteAtingido()) { console.log(`\nChegou no limite de gasto (US$ ${LIMITE}): parou aqui.`); break; }
  }
  const g = ia.gasto();
  console.log(`\nGasto total: US$ ${g.custoMes.toFixed(2)} em ${g.chamadasMes} chamadas. Relatório e capturas em ${SAIDA}`);
  const noPadrao = relatorio.filter(r => r.status === 'aprovado').length;
  console.log(`${noPadrao} de ${relatorio.length} no padrão (média 9,5 e nenhuma nota abaixo de 9).`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
