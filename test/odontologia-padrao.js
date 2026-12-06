/**
 * Testes do padrão de qualidade da odontologia (src/site/padrao.js, src/previa.js e src/site/revisao.js), sem internet,
 * sem IA e sem navegador (a IA e a conferência são simuladas aqui; o nome da clínica de referência é fictício):
 * - a revisão: com o padrão, a régua e as capturas dele vão antes das do site, com cache de 1 hora; sem o padrão, e nos
 *   outros nichos, o pedido fica como sempre; na melhoria da odontologia, as notas vêm antes dos avisos das medições;
 * - marcar: o site é conferido de novo e a cópia (capturas, nome, data, nota e medições) fica guardada à parte; só vale
 *   para a odontologia, com o site no ar e com capturas; um por vez;
 * - a montagem dos próximos sites usa o padrão: os limites das medições se ajustam a ele e a revisão recebe as capturas;
 * - a cópia sobrevive à prévia vencida (e aos arquivos dela apagados);
 * - "Tirar padrão" funciona (só na ficha do padrão) e a revisão volta a não comparar;
 * - a marcação automática acha a clínica pelo nome (a prévia mais recente), não marca de novo depois de você tirar e
 *   explica quando não dá (site vencido);
 * - no servidor: as rotas exigem login, a ficha e a aba Aprovar mostram o padrão, e um site sem capturas não vira padrão.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'odontologia-padrao-'));
process.env.PREVIA_URL = 'http://127.0.0.1:9'; // ninguém atende: a publicação falha (aqui só importa a montagem)
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const QO = require('../src/site/qa-odontologia');
const pj = require('../src/site/projeto');
const revisao = require('../src/site/revisao');
const padraoQ = require('../src/site/padrao');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const b64 = (s) => Buffer.from(s).toString('base64');

// ─── 1. O pedido de revisão ───────────────────────────────────────────────────
{
  const clinica = { ...copia(fx.CLINICA), id: 'rev-clinica', name: 'Clínica Teste Revisão' };
  const pizzaria = { ...copia(fx.PIZZARIA), id: 'rev-pizza', name: 'Pizzaria Teste Revisão' };
  const projeto = pj.conferir(copia(fx.PROJETO_CLINICA), clinica, { totalFotos: 0 }).projeto;
  const projetoPz = pj.conferir(copia(fx.PROJETO_PIZZARIA), pizzaria, { totalFotos: 0 }).projeto;
  const qa = { disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, medidas: {}, interacoes: {} };
  const capturas = [{ legenda: 'Celular (360 px), primeira dobra', base64: b64('site-1') }, { legenda: 'Computador (1440 px), primeira dobra', base64: b64('site-2') }];
  const padrao = { capturas: [{ legenda: 'Computador (1440 px), primeira dobra', base64: b64('padrao-1') }, { legenda: 'Celular (360 px), página inteira em colunas, folha 1 de 1', base64: b64('padrao-2') }] };

  const com = revisao.pedido(clinica, projeto, qa, capturas, { padrao });
  const iFim = com.findIndex(b => b.type === 'text' && b.text === revisao.FIM_DO_PADRAO);
  const imagens = com.filter(b => b.type === 'image').map(b => Buffer.from(b.source.data, 'base64').toString());
  check('revisão com o padrão: a régua vem primeiro, depois as capturas do padrão e só então as do site',
    com[0].type === 'text' && com[0].text === revisao.REGUA_ODONTO && iFim > 0 &&
    imagens.join(',') === 'padrao-1,padrao-2,site-1,site-2' && com[1].text === 'Padrão 1: Computador (1440 px), primeira dobra' &&
    com[iFim + 1].type === 'text' && /^Captura 1: /.test(com[iFim + 1].text), JSON.stringify(com.map(b => b.type === 'text' ? b.text.slice(0, 40) : 'imagem')));
  check('revisão com o padrão: o fim do padrão marca o cache de 1 hora (e é o único bloco com cache)',
    JSON.stringify(com[iFim].cache_control) === JSON.stringify({ type: 'ephemeral', ttl: '1h' }) && com.filter(b => b.cache_control).length === 1);
  check('revisão com o padrão: a régua pede para comparar o acabamento, não a estrutura, e abaixo do padrão = nota abaixo de 9',
    /régua de acabamento, não um modelo/.test(revisao.REGUA_ODONTO) && /Não desconte porque a estrutura/.test(revisao.REGUA_ODONTO) &&
    /abaixo do padrão em qualquer critério = nota abaixo de 9/.test(revisao.REGUA_ODONTO) &&
    revisao.IDS.every(id => revisao.REGUA_ODONTO.includes(id)) && /comparando o acabamento com o do padrão/.test(com[com.length - 1].text));
  check('revisão com o padrão: a régua desconta vazio, laterais vazias, trecho sem foto, cara de sistema, cartões demais e botão escondido',
    ['grande espaço vazio', 'laterais vazias', 'trecho longo sem foto', 'cara de sistema', 'cartões demais', 'botão de agendar escondido'].every(t => revisao.REGUA_ODONTO.includes(t)));
  // A parte que fica em cache é igual para todas as clínicas (só o que vem depois muda)
  const outra = { ...copia(fx.CLINICA), id: 'rev-clinica-2', name: 'Odonto Teste Outra' };
  const com2 = revisao.pedido(outra, pj.conferir(copia(fx.PROJETO_CLINICA), outra, { totalFotos: 0 }).projeto, qa, capturas.slice(0, 1), { padrao });
  check('revisão com o padrão: o começo (régua e padrão, até o cache) é igual em todas as revisões',
    JSON.stringify(com.slice(0, iFim + 1)) === JSON.stringify(com2.slice(0, iFim + 1)));

  const sem = revisao.pedido(clinica, projeto, qa, capturas);
  check('revisão sem o padrão: o pedido fica como sempre (sem régua, sem cache e com as capturas do site primeiro)',
    JSON.stringify(sem) === JSON.stringify(revisao.pedido(clinica, projeto, qa, capturas, { padrao: null })) &&
    !sem.some(b => b.cache_control) && /^Captura 1: /.test(sem[0].text) && !JSON.stringify(sem).includes('Régua') && / Revise o site e dê as notas\.$/.test(sem[sem.length - 1].text.replace(/\n/g, ' ')));
  check('outros nichos: o padrão da odontologia não entra no pedido',
    JSON.stringify(revisao.pedido(pizzaria, projetoPz, qa, capturas, { padrao })) === JSON.stringify(revisao.pedido(pizzaria, projetoPz, qa, capturas)));

  // Na melhoria: as notas antes dos avisos das medições (odontologia); nos outros nichos, como sempre
  const q = revisao.combinar({ notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: id === 'impacto' ? 7 : 9, motivo: id === 'impacto' ? 'Abertura fraca.' : '', correcao: id === 'impacto' ? 'Foto maior na abertura.' : '' }])) }, qa);
  const qaAvisos = { ...qa, erros: ['Imagem quebrada.'], avisos: Array.from({ length: 20 }, (_, i) => `Aviso ${i + 1}.`) };
  const od = revisao.problemasParaRefazer(q, qaAvisos, { notasAntes: true });
  const comum = revisao.problemasParaRefazer(q, qaAvisos);
  check('melhoria (odontologia): erro técnico, depois as notas e só então os avisos das medições (a nota não sai da lista)',
    od[0] === 'Erro técnico: Imagem quebrada.' && /^Impacto visual \(nota 7\): Abertura fraca\. Correção: Foto maior na abertura\.$/.test(od[1]) && od[2] === 'Medição: Aviso 1.' && od.length === 16, od.slice(0, 3).join(' | '));
  check('melhoria (outros nichos): a ordem de sempre (erros, medições e notas)',
    comum[0] === 'Erro técnico: Imagem quebrada.' && comum[1] === 'Medição: Aviso 1.' && !comum.some(x => /^Impacto visual/.test(x)), comum.slice(-2).join(' | '));
}

// ─── 2. Marcar, usar, sobreviver ao vencimento, tirar e a marcação automática ──
(async () => {
  const ia = require('../src/ia');
  const qa = require('../src/site/qa');
  const leads = require('../src/leads');
  const storage = require('../src/storage');
  const previa = require('../src/previa');
  // O caminho de antes do motor de direção criativa, com a chave da odontologia desligada (os sites feitos antes
  // dele e a volta atrás, se precisar). A pizzaria daqui também segue o caminho de antes. O motor novo tem os testes
  // dele (criativo-*.js)
  for (const nicho of ['odontologia', 'pizzaria']) require('../src/site/criativo/motor').ligar(nicho, false);
  const fotos = require('../src/site/fotos');

  // IA simulada: o projeto da clínica e a revisão com 9 em tudo (guarda o padrão que recebeu)
  const IA = { padroes: [] };
  ia.configurada = () => true;
  ia.projetarSite = async (lead) => ({ projeto: pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_CLINICA).replace(/Clínica Sorriso Leve|Sorriso Leve/g, lead.name)), lead, { totalFotos: 0 }).projeto, custo: 0 });
  const notas9 = { notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota: 9, motivo: '', correcao: '' }])), resumo: 'Bom.' };
  ia.revisarSite = async (lead, opts = {}) => { IA.padroes.push(opts.padrao || null); return { json: copia(notas9), custo: 0 }; };
  ia.preparar = async () => {};

  // Conferência simulada: as capturas de hoje (com a página inteira da odontologia) e as medições; a referência mede
  // um espaço vazio de 400 px no computador (os limites dos próximos sites se ajustam a isso)
  const QA = { limites: [], medidaVazio: 400, falhar: '' };
  qa.conferir = async (url, opts = {}) => {
    QA.limites.push(opts.limitesOdonto === undefined ? 'sem' : opts.limitesOdonto);
    fs.mkdirSync(opts.pasta, { recursive: true });
    const nomes = ['celular-topo.jpg', 'computador-topo.jpg', 'computador-parte-1.jpg', 'computador-parte-2.jpg', 'celular-folha-1.jpg'];
    for (const n of nomes) fs.writeFileSync(path.join(opts.pasta, n), `jpg:${n}:${url}`);
    const medidas = opts.odonto ? { 360: { vazios: [], semFoto: { maior: { telas: 1, secoes: [] }, seguidas: 0 }, convites: { total: 4, dobra: true } }, 1440: { vazios: [{ altura: QA.medidaVazio, secoes: ['clinica'] }], laterais: [], semFoto: { maior: { telas: 1, secoes: [] }, seguidas: 0 }, convites: { total: 4, dobra: true } } } : {};
    if (QA.falhar) return { disponivel: true, ok: false, erros: [QA.falhar], avisos: [], tetos: {}, medidas: {}, interacoes: {}, capturas: [], duracaoMs: 1 };
    const av = opts.odonto ? QO.avaliar(medidas, opts.limitesOdonto || QO.LIMITES) : { problemas: [], tetos: [], avisos: [] };
    return { disponivel: true, ok: true, erros: [], avisos: [], tetos: {}, medidas: {}, interacoes: {}, capturas: ['celular-topo.jpg', 'computador-topo.jpg'], duracaoMs: 1, ...(opts.odonto ? { odonto: { medidas, problemas: av.problemas, avisos: av.avisos, erro: '' } } : {}) };
  };
  const novo = async (id, nome, base = fx.CLINICA) => {
    const lead = { ...copia(base), id, name: nome, photos: [] };
    leads.all().push(lead);
    await previa.preparar(lead, { motivo: 'manual' });
    // a publicação falha aqui (ninguém atende o endereço público): o site fica como publicado
    Object.assign(lead.previa, { situacao: 'publicada', linkErro: '' });
    return lead;
  };
  const historico = (lead) => (lead.previa.historico || []).map(h => `${h.tipo}: ${h.detalhe}`);
  const arquivosDoPadrao = () => (fs.existsSync(padraoQ.pasta()) ? fs.readdirSync(padraoQ.pasta()).filter(f => f.endsWith('.jpg')) : []);

  // a) Sem padrão: a montagem da odontologia confere com os limites de sempre e a revisão não compara
  const a = await novo('padrao-a', 'Clínica Teste Referência Fictícia');
  check('sem padrão: limites de sempre na conferência e revisão sem comparar', QA.limites.every(l => l === null) && IA.padroes.every(p => p === null),
    JSON.stringify(QA.limites));
  check('sem padrão: a ficha mostra que ainda não há e oferece marcar este site', a.previa && previa.info(a).padrao && previa.info(a).padrao.atual === null && previa.info(a).padrao.motivo === '',
    JSON.stringify(previa.info(a).padrao));

  // b) Quem pode ser o padrão
  const pz = await novo('padrao-pizza', 'Pizzaria Teste Padrão', fx.PIZZARIA);
  const erroDe = (fn) => { try { fn(); return ''; } catch (e) { return `${e.status} ${e.message}`; } };
  check('marcar: só odontologia (a pizzaria não pode e nem mostra o padrão na ficha)', /^409 O padrão de qualidade é só da odontologia\.$/.test(erroDe(() => previa.marcarPadrao(pz))) && previa.info(pz).padrao === undefined,
    erroDe(() => previa.marcarPadrao(pz)));
  const semCapt = await novo('padrao-semcapt', 'Clínica Teste Sem Capturas');
  semCapt.previa.capturas = [];
  check('marcar: o site precisa ter as capturas da conferência', /^409 .*capturas/.test(erroDe(() => previa.marcarPadrao(semCapt))));
  const vencida = await novo('padrao-vencida', 'Clínica Teste Vencida');
  vencida.previa.expiraEm = new Date(Date.now() - 86400000).toISOString();
  check('marcar: o site precisa estar no ar (vencido não)', /^409 O site venceu em \d{2}\/\d{2}\/\d{4}/.test(erroDe(() => previa.marcarPadrao(vencida))), erroDe(() => previa.marcarPadrao(vencida)));

  // c) Marcar: confere de novo e guarda a cópia
  const outra = await novo('padrao-outra', 'Clínica Teste Outra Candidata');
  QA.limites = [];
  const p1 = previa.marcarPadrao(a);
  check('marcar: um por vez (outro pedido enquanto captura é recusado) e a ficha mostra a captura',
    /^409 Já há um site/.test(erroDe(() => previa.marcarPadrao(outra))) && previa.info(a).padrao.capturando === true && previa.info(outra).padrao.outroCapturando === true,
    erroDe(() => previa.marcarPadrao(outra)));
  const guardado = await p1;
  const at = padraoQ.atual();
  check('marcar: a cópia fica guardada com o nome, a data, a nota e as medições',
    at && at.leadId === 'padrao-a' && at.nome === 'Clínica Teste Referência Fictícia' && at.automatico === false && at.nota && at.nota.minima === 9 &&
    at.medidas[1440].vazios[0].altura === 400 && guardado.marcadoEm === at.marcadoEm, JSON.stringify(at && { ...at, medidas: undefined }));
  check('marcar: as capturas do padrão são o topo e a página inteira do computador (em partes) e a do celular (em folhas), na ordem da revisão',
    at.capturas.map(c => c.legenda).join(' | ') === 'Computador (1440 px), primeira dobra | Computador (1440 px), página inteira, parte 1 de 2 | Computador (1440 px), página inteira, parte 2 de 2 | Celular (360 px), página inteira em colunas, folha 1 de 1 (de cima para baixo, da coluna da esquerda para a da direita)' &&
    arquivosDoPadrao().length === 4 && QA.limites.length === 1, at.capturas.map(c => c.legenda).join(' | '));
  check('marcar: a pasta temporária da captura some e o histórico registra',
    !fs.existsSync(path.join(fotos.pastaDaPrevia(a.previa.slug), 'padrao-captura')) && historico(a).some(h => /^padrao: Marcado como padrão de qualidade da odontologia/.test(h)),
    historico(a).join('\n'));
  const info = previa.info(a).padrao;
  check('ficha do padrão: "este site é o padrão" (e as outras clínicas veem o nome)', info.esteSite === true && info.capturando === false && previa.info(semCapt).padrao.atual.nome === 'Clínica Teste Referência Fictícia' && previa.info(semCapt).padrao.esteSite === false,
    JSON.stringify(info));
  check('aba Aprovar: mostra o padrão atual', previa.painelPadrao().atual && previa.painelPadrao().atual.nome === 'Clínica Teste Referência Fictícia');

  // d) Os próximos sites usam o padrão: limites ajustados (o vazio de 400 px dele passa) e a revisão com as capturas
  QA.limites = [];
  IA.padroes = [];
  const b = await novo('padrao-b', 'Clínica Teste Comparada');
  const lim = QA.limites[0];
  check('próximo site: a conferência usa os limites ajustados ao padrão (nunca mais exigentes que ele)',
    lim && lim.vazio.computador === 420 && lim.vazio.celular === QO.LIMITES.vazio.celular && !b.previa.conferencia.odonto.problemas.length,
    JSON.stringify(lim && lim.vazio));
  const rec = IA.padroes[0];
  check('próximo site: a revisão recebe as capturas do padrão (as guardadas) e o histórico diz que comparou',
    rec && rec.capturas.length === 4 && Buffer.from(rec.capturas[0].base64, 'base64').toString().startsWith('jpg:computador-topo.jpg:') &&
    historico(b).some(h => /^nota: Rodada 1: média 9, menor 9\. Comparada com o padrão de qualidade\.$/.test(h)), historico(b).filter(h => /^nota/.test(h)).join(' | '));
  QA.limites = [];
  IA.padroes = [];
  const pz2 = await novo('padrao-pizza-2', 'Pizzaria Teste Sem Padrão', fx.PIZZARIA);
  check('outros nichos: sem padrão e sem os limites da odontologia', QA.limites.every(l => l === 'sem') && IA.padroes.every(p => p === null) && !historico(pz2).some(h => /padrão de qualidade/.test(h)));

  // e) A cópia sobrevive à prévia vencida (e aos arquivos dela apagados)
  a.previa.expiraEm = new Date(Date.now() - 3 * 86400000).toISOString();
  previa.limparVencidas();
  padraoQ.recarregar();
  check('prévia vencida: os arquivos dela saem, a cópia do padrão fica (e a revisão continua comparando)',
    a.previa.arquivosApagados === true && padraoQ.atual() && padraoQ.paraRevisao() && padraoQ.paraRevisao().capturas.length === 4 && arquivosDoPadrao().length === 4);

  // f) Tirar o padrão: só na ficha do padrão
  check('tirar: numa ficha que não é a do padrão, recusa', /^409 Este site não é o padrão/.test(erroDe(() => previa.tirarPadrao(b))));
  previa.tirarPadrao(a);
  check('tirar: a revisão volta a não comparar e as capturas guardadas saem',
    padraoQ.atual() === null && padraoQ.paraRevisao() === null && padraoQ.limites() === null && arquivosDoPadrao().length === 0 &&
    historico(a).some(h => /^padrao: Deixou de ser o padrão de qualidade/.test(h)));
  check('tirar: a marcação automática não volta a marcar depois que você tirou', previa.padraoAutomatico({ nome: 'Referência Fictícia' }) === null && padraoQ.atual() === null);

  // g) A marcação automática pelo nome (nome fictício), com o arquivo do padrão começando do zero
  fs.rmSync(padraoQ.pasta(), { recursive: true, force: true });
  padraoQ.recarregar();
  const velha = await novo('padrao-auto-velha', 'Odonto Referência Fictícia Centro');
  const nova = await novo('padrao-auto-nova', 'Odonto Referencia Ficticia Sul');
  velha.previa.criadaEm = new Date(Date.now() - 5 * 86400000).toISOString();
  const pAuto = previa.padraoAutomatico({ nome: 'Referência Fictícia' });
  await pAuto;
  const auto = padraoQ.atual();
  check('automático: acha pelo nome (sem acento e sem maiúscula) a prévia mais recente e marca sozinho',
    auto && auto.leadId === 'padrao-auto-nova' && auto.automatico === true && padraoQ.automatico().feito === true &&
    historico(nova).some(h => /^padrao: Marcado sozinho \(pelo nome\) como padrão de qualidade da odontologia/.test(h)), JSON.stringify(auto && auto.leadId));
  check('automático: com o padrão guardado, não faz nada', previa.padraoAutomatico({ nome: 'Referência Fictícia' }) === null);

  // h) Automático sem site no ar: o motivo aparece na aba Aprovar
  fs.rmSync(padraoQ.pasta(), { recursive: true, force: true });
  padraoQ.recarregar();
  for (const l of [velha, nova, a]) l.previa.expiraEm = new Date(Date.now() - 86400000).toISOString();
  check('automático: o site da referência venceu → não marca e a aba Aprovar explica',
    previa.padraoAutomatico({ nome: 'Referência Fictícia' }) === null && padraoQ.atual() === null &&
    /^O site venceu em \d{2}\/\d{2}\/\d{4}/.test(previa.painelPadrao().motivo) && padraoQ.automatico().feito === false, JSON.stringify(previa.painelPadrao()));
  fs.rmSync(padraoQ.pasta(), { recursive: true, force: true });
  padraoQ.recarregar();
  check('automático: sem nenhuma clínica com o nome, explica', previa.padraoAutomatico({ nome: 'Nome Que Não Existe' }) === null && /Nenhum site de odontologia com "Nome Que Não Existe"/.test(previa.painelPadrao().motivo));

  // i) Uma captura que dá errado não guarda nada (e a ficha mostra o motivo)
  fs.rmSync(padraoQ.pasta(), { recursive: true, force: true });
  padraoQ.recarregar();
  QA.falhar = 'Imagem quebrada (teste).';
  let erroCaptura = '';
  await previa.marcarPadrao(b).catch(e => { erroCaptura = e.message; });
  QA.falhar = '';
  check('captura com erro: nada é guardado e a ficha mostra por quê',
    /O site está com erro na conferência \(Imagem quebrada \(teste\)\.\)/.test(erroCaptura) && padraoQ.atual() === null && /Imagem quebrada/.test(previa.info(b).padrao.erro), erroCaptura);

  // ─── 3. No servidor: login, ficha, aba Aprovar e um site sem capturas (conferência falsa) ──
  await previa.marcarPadrao(b);
  storage.flush();
  const porta = 5600 + Math.floor(Math.random() * 300);
  const base = `http://127.0.0.1:${porta}`;
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(porta), ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', PREVIA_URL: base },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    srv.stdout.on('data', d => { if (String(d).includes('rodando')) resolve(); });
    srv.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
  });
  let cookie = '';
  const req = async (metodo, url, body) => {
    const r = await fetch(base + url, { method: metodo, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: r.status, data: (r.headers.get('content-type') || '').includes('json') ? await r.json() : null };
  };
  try {
    const semLogin = [await req('POST', '/api/leads/padrao-c/padrao'), await req('POST', '/api/leads/padrao-b/padrao/tirar')];
    check('servidor: marcar e tirar o padrão exigem login', semLogin.every(r => r.status === 401), semLogin.map(r => r.status).join(', '));
    await req('POST', '/api/login', { password: 'senha-de-teste' });
    let r = await req('GET', '/api/leads/padrao-b');
    check('servidor: a ficha do padrão mostra "este site é o padrão"', r.data.previa.padrao && r.data.previa.padrao.esteSite === true && r.data.previa.padrao.atual.nome === 'Clínica Teste Comparada', JSON.stringify(r.data.previa.padrao));
    r = await req('GET', '/api/aprovar');
    check('servidor: a aba Aprovar mostra o padrão atual', r.data.padrao && r.data.padrao.atual && r.data.padrao.atual.nome === 'Clínica Teste Comparada', JSON.stringify(r.data.padrao));
    r = await req('POST', '/api/leads/padrao-pizza/padrao');
    check('servidor: pizzaria não vira padrão (409)', r.status === 409 && /só da odontologia/.test(r.data.error), JSON.stringify(r.data));
    // Conferência falsa: sem capturas nem medições, a captura não serve de padrão (o anterior continua)
    const c = leads.find('padrao-semcapt');
    r = await req('POST', '/api/leads/padrao-c/padrao');
    check('servidor: empresa que não existe → 404', r.status === 404);
    r = await req('POST', `/api/leads/${c.id}/padrao`);
    check('servidor: sem capturas da conferência, recusa na hora (409)', r.status === 409 && /capturas/.test(r.data.error), JSON.stringify(r.data));
    r = await req('POST', '/api/leads/padrao-b/padrao/tirar');
    check('servidor: tirar o padrão pela ficha dele', r.status === 200 && r.data.previa.padrao.atual === null && r.data.previa.padrao.esteSite === false, JSON.stringify(r.data.previa && r.data.previa.padrao));
    // Marcar com a conferência falsa: a captura não traz a página inteira → não guarda e a ficha mostra o motivo
    r = await req('POST', '/api/leads/padrao-b/padrao');
    const capturando = r.status === 200 && r.data.previa.padrao.capturando === true;
    let ficha = r.data;
    for (let i = 0; i < 40 && ficha.previa.padrao.capturando; i++) { await new Promise(ok2 => setTimeout(ok2, 100)); ficha = (await req('GET', '/api/leads/padrao-b')).data; }
    check('servidor: marcar começa a captura (a ficha acompanha) e, sem as medições, não guarda e diz por quê',
      capturando && !ficha.previa.padrao.capturando && ficha.previa.padrao.atual === null && /medições do site não ficaram prontas/.test(ficha.previa.padrao.erro), JSON.stringify(ficha.previa.padrao));
  } finally {
    srv.kill();
  }

  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
