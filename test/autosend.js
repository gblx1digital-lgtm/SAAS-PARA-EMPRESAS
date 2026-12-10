/**
 * Testes do envio automático com WhatsApp SIMULADO, IA SIMULADA (um servidor falso no lugar da
 * Anthropic) e tempo acelerado (600x): 1 minuto = 0,1 s · 1 hora = 6 s. Rode com: npm test
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const messages = require('../src/messages');
const regras = require('../src/ia-regras');
const revisao = require('../src/site/revisao');
const fx = require('./fixtures/sites');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sites-wa-'));
const DATA = path.join(TMP, 'data');
// Sorteada, sem cair nas portas que o fetch recusa (5060 e 5061, do SIP): o teste da IA usa PORT + 300
const PORT = ((p) => ([4760, 4761].includes(p) ? p + 2 : p))(4700 + Math.floor(Math.random() * 90));
const PASSWORD = 'senha-de-teste-123';
const SCALE = 600;
const MIN_GAP = 60000 / SCALE;
const HOUR = 3600000 / SCALE;
let pass = 0, fail = 0;
const check = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ' ' + extra}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ─── Mensagens (sem servidor) ───────────────────────────────────────────────
for (const t of ['Não tenho interesse', 'nao temos interesse, obrigado', 'Pare de mandar', 'me tira da lista', 'Não, obrigado',
  'Obrigada, mas não', 'Já temos site', 'não estou interessada', 'Não precisamos']) {
  check(`recusa reconhecida: "${t}"`, messages.isOptOut(t));
}
for (const t of ['Pode mandar para mim', 'Bom dia! Pode mandar sim', 'Quanto custa?', 'Tenho interesse sim', 'Oi, quem é?', 'Para quando fica pronto?']) {
  check(`interesse não vira recusa: "${t}"`, !messages.isOptOut(t));
}
check('tira o slogan do nome', messages.shortName('Pizzaria do Zé - Delivery e Rodízio') === 'Pizzaria do Zé');

// ─── Regras da IA (sem servidor) ────────────────────────────────────────────
const fichaLead = { name: 'PIZZARIA BELLA MASSA - DELIVERY', segment: 'pizzaria', category: 'Pizzaria', city: 'Joinville', uf: 'SC', bairro: 'Centro',
  phone: '47999998888', notes: 'segredo interno', rating: 4.8, ratingCount: 214, website: '', photos: [],
  reviews: [{ author: 'Maria Souza', rating: 5, when: 'há 1 semana', text: 'Pizza ótima e entrega rápida' }] };
const ficha = regras.ficha(fichaLead);
check('ficha: só dados públicos (sem telefone, anotações e nome de quem avaliou)', !ficha.includes('47999998888') && !ficha.includes('segredo') &&
  !ficha.includes('Maria Souza') && ficha.includes('Pizza ótima e entrega rápida') && ficha.includes('Nota: 4,8 no Google, com 214 avaliações'), ficha);
check('ficha: nome em maiúsculas fica só com as iniciais e sem o slogan', ficha.includes('Como chamar a empresa: Pizzaria Bella Massa'), ficha);
const siteNaFicha = (website) => regras.ficha({ ...fichaLead, website }).match(/Site: (.*)/)[1];
check('ficha: cada tipo de site do jeito que o Google mostra', siteNaFicha('') === 'nenhum site cadastrado no Google' &&
  /Instagram \(@bella\)/.test(siteNaFicha('https://instagram.com/bella')) && /perfil no iFood/.test(siteNaFicha('https://www.ifood.com.br/delivery/x')) &&
  /site próprio .*bellamassa\.com\.br/.test(siteNaFicha('https://bellamassa.com.br')),
  ['', 'https://instagram.com/bella', 'https://www.ifood.com.br/delivery/x', 'https://bellamassa.com.br'].map(siteNaFicha).join(' | '));
const BOA = {
  mensagem: 'Boa tarde! Aqui é a Ana, da GBL. Vi a Pizzaria Bella Massa no Google, com nota 4,8 e muitos elogios à pizza. Com um site, o cliente vê o cardápio e pede direto no WhatsApp, sem taxa de aplicativo. Se não fizer sentido para vocês, é só me avisar que eu não mando mais mensagens. Posso montar uma demonstração gratuita para vocês verem como ficaria?',
  frase_saida: 'Se não fizer sentido para vocês, é só me avisar que eu não mando mais mensagens.'
};
const problemas = (troca) => regras.conferir({ ...BOA, mensagem: troca(BOA.mensagem) }, fichaLead, 'Ana');
check('conferência: aprova uma mensagem boa', regras.conferir(BOA, fichaLead, 'Ana').length === 0, JSON.stringify(regras.conferir(BOA, fichaLead, 'Ana')));
for (const [nome, troca, esperado] of [
  ['preço', m => m.replace('sem taxa de aplicativo', 'por R$ 550'), /preço/],
  ['campo sem preencher', m => m.replace('Ana', '{seunome} Ana'), /sem preencher/],
  ['link', m => `${m.replace('?', '.')} Veja www.gbl.com.br?`, /links/],
  ['saudação', m => m.replace('Boa tarde!', 'Olá!'), /saudação/],
  ['sem pergunta no fim', m => `${m} Abraço!`, /pergunta/],
  ['"não tem site"', m => m.replace('Vi a Pizzaria', 'Vi que vocês não têm site. A Pizzaria'), /não tem site/],
  ['demonstração já feita', m => m.replace('Posso montar uma demonstração gratuita', 'Já preparei uma demonstração gratuita. Posso mostrar'), /já foi feita/],
  ['longa demais', m => m.replace('Posso', `${'Muito bom. '.repeat(40)}Posso`), /longa demais/],
  ['sem o nome da empresa', m => m.replace('Pizzaria Bella Massa', 'pizzaria de vocês'), /nome da empresa/],
  ['promessa', m => m.replace('sem taxa de aplicativo', 'e eu garanto mais vendas'), /garanta/],
  ['muitos emojis', m => m.replace('Boa tarde!', 'Boa tarde! 😀🍕🔥'), /emojis/]
]) {
  const p = problemas(troca);
  check(`conferência recusa: ${nome}`, p.some(x => esperado.test(x)), JSON.stringify(p));
}
check('conferência: sem a frase para dizer que não quer, recusa', regras.conferir({ mensagem: BOA.mensagem, frase_saida: '' }, fichaLead, 'Ana').some(x => /não tem interesse/.test(x)));
check('conferência: "fotos reais" não é preço', problemas(m => m.replace('muitos elogios à pizza', 'fotos reais das pizzas')).length === 0);
check('conferência: "Dentista em Joinville - Dr. Carlos" é reconhecido por "Carlos"', regras.palavrasDoNome({ name: 'Dentista em Joinville - Dr. Carlos', city: 'Joinville' }).join() === 'carlos');
check('saudação acertada na hora do envio', regras.ajustarSaudacao('Bom dia! Tudo bem?', new Date('2026-12-02T20:00:00Z')) === 'Boa tarde! Tudo bem?');
const COM_PREVIA = { ...BOA, mensagem: BOA.mensagem.replace('Posso montar uma demonstração gratuita para vocês verem como ficaria?', 'Montei uma prévia de como poderia ficar o site de vocês:\n[[LINK_DA_PREVIA]]\nO que achou?') };
check('prévia: com a linha do link sozinha e "montei uma prévia", passa', regras.conferir(COM_PREVIA, fichaLead, 'Ana', { comPrevia: true }).length === 0, JSON.stringify(regras.conferir(COM_PREVIA, fichaLead, 'Ana', { comPrevia: true })));
check('prévia: sem a linha do link, recusa', regras.conferir(BOA, fichaLead, 'Ana', { comPrevia: true }).some(x => /LINK_DA_PREVIA/.test(x)));
check('prévia: link no meio da frase, recusa', regras.conferir({ ...COM_PREVIA, mensagem: COM_PREVIA.mensagem.replace(':\n[[LINK_DA_PREVIA]]\n', ': [[LINK_DA_PREVIA]] ') }, fichaLead, 'Ana', { comPrevia: true }).some(x => /sozinha/.test(x)));
check('prévia: a linha do link sem ter prévia, recusa', regras.conferir(COM_PREVIA, fichaLead, 'Ana').some(x => /ainda não tem prévia/.test(x)));
check('prévia: oferecer montar quando o site já está pronto, recusa', regras.conferir({ ...COM_PREVIA, mensagem: COM_PREVIA.mensagem.replace('O que achou?', 'Posso montar o site completo para vocês?') }, fichaLead, 'Ana', { comPrevia: true }).some(x => /sem oferecer montar/.test(x)));

// Barbearia: dois links (o site com o agendamento e o painel do dono), no formato do modelo da GBL
const barbLead = { name: 'BARBEARIA NAVALHA AZUL', segment: 'barbearia', category: 'Barbearia', city: 'Joinville', uf: 'SC', bairro: 'Centro',
  phone: '47999990000', rating: 4.9, ratingCount: 120, website: '', photos: [], reviews: [] };
const pedidoBarb = regras.pedido(barbLead, { remetente: 'Ana Souza', saudacao: 'Boa tarde', comPrevia: true, doisLinks: true });
const exemploBarb = (pedidoBarb.split('Exemplo do formato (adapte; não copie palavra por palavra):\n')[1] || '').split('\n\nEscreva a primeira mensagem')[0];
const DOIS = { mensagem: exemploBarb, frase_saida: 'Caso não tenha interesse, fique à vontade para me avisar.' };
const conf2 = (m) => regras.conferir({ ...DOIS, mensagem: m }, barbLead, 'Ana Souza', { comPrevia: true, doisLinks: true });
check('2 links: o pedido da barbearia segue o modelo da GBL (os dois rótulos, os dois marcadores, teste grátis)', pedidoBarb.includes(regras.ROTULO_SITE) &&
  pedidoBarb.includes(regras.ROTULO_PAINEL) && pedidoBarb.includes(regras.TOKEN_PAINEL) && /de graça e sem compromisso/.test(pedidoBarb) && pedidoBarb.includes('Barbearia Navalha Azul'), pedidoBarb.slice(-700));
check('2 links: o exemplo do próprio pedido passa na conferência', exemploBarb.length > 200 && conf2(exemploBarb).length === 0, JSON.stringify(conf2(exemploBarb)));
check('2 links: os outros nichos continuam com o pedido de 1 link', !regras.pedido(fichaLead, { remetente: 'Ana', saudacao: 'Boa tarde', comPrevia: true }).includes(regras.TOKEN_PAINEL));
for (const [nome, troca, esperado] of [
  ['sem o link do painel', m => m.replace(`\n${regras.TOKEN_PAINEL}`, ''), /LINK_DO_PAINEL\]\] exatamente uma vez/],
  ['o link do painel duas vezes', m => m.replace('O que você achou?', `${regras.TOKEN_PAINEL}\nO que você achou?`), /exatamente uma vez/],
  ['o link do painel no meio da frase', m => m.replace(`:\n${regras.TOKEN_PAINEL}`, `: ${regras.TOKEN_PAINEL}`), /sozinha/],
  ['o painel antes do site', m => m.replace(regras.TOKEN_LINK, '@@').replace(regras.TOKEN_PAINEL, regras.TOKEN_LINK).replace('@@', regras.TOKEN_PAINEL), /vem antes/],
  ['um emoji a mais', m => m.replace('Tudo bem?', 'Tudo bem? 😀'), /emojis/],
  ['sem pergunta no fim', m => `${m}\nAbraço!`, /pergunta/]
]) {
  const p = conf2(troca(exemploBarb));
  check(`2 links: a conferência recusa ${nome}`, p.some(x => esperado.test(x)), JSON.stringify(p));
}
check('2 links: o marcador do painel numa empresa sem painel é recusado', regras.conferir(DOIS, barbLead, 'Ana Souza', { comPrevia: true }).some(x => /não tem painel/.test(x)));
// Consultório: o mesmo formato, com o 🦷 e o vocabulário do consultório (o pedido da barbearia continua igual)
const odLead = { name: 'Dra. Tatiani Siqueira', segment: 'odontologia', category: 'Dentista', city: 'Joinville', uf: 'SC', bairro: 'Centro',
  phone: '47999991111', rating: 4.9, ratingCount: 80, website: '', photos: [], reviews: [] };
const opOd = { remetente: 'Ana Souza', saudacao: 'Boa tarde', comPrevia: true, doisLinks: true };
const pedidoOd = regras.pedido(odLead, opOd);
const parteOd = pedidoOd.split('Prévia do site:')[1] || '';
const exemploOd = (pedidoOd.split('Exemplo do formato (adapte; não copie palavra por palavra):\n')[1] || '').split('\n\nEscreva a primeira mensagem')[0];
const confOd = (m) => regras.conferir({ ...DOIS, mensagem: m }, odLead, 'Ana Souza', { comPrevia: true, doisLinks: true });
check('2 links (consultório): o pedido usa "🦷 Site e agendamento:", pacientes e consultas, sem nada de barbearia', parteOd.includes(`${regras.ROTULO_SITE_OD}\n${regras.TOKEN_LINK}`) &&
  parteOd.includes(`${regras.ROTULO_PAINEL}\n${regras.TOKEN_PAINEL}`) && /os pacientes escolhem o atendimento, o dia e o horário/.test(parteOd) && /para a Dra\. Tatiani Siqueira/.test(parteOd) &&
  /não prometa resultado de tratamento/.test(parteOd) && !/barbearia|💈|cliente/i.test(parteOd), parteOd.slice(-900));
check('2 links (consultório): o exemplo do próprio pedido passa na conferência', exemploOd.length > 200 && confOd(exemploOd).length === 0, JSON.stringify(confOd(exemploOd)));
check('2 links (consultório): a barbearia continua com o 💈 (e sem o 🦷)', pedidoBarb.includes(`${regras.ROTULO_SITE}\n${regras.TOKEN_LINK}`) && !pedidoBarb.includes('🦷'));
for (const [nome, troca, esperado] of [
  ['"barbearia" na mensagem do consultório', m => m.replace('do consultório', 'da barbearia'), /barbearia/],
  ['o 💈 na mensagem do consultório', m => m.replace('🦷', '💈'), /barbearia/],
  ['promessa ("sem dor")', m => m.replace('pelo celular.', 'pelo celular, com atendimento sem dor.'), /resultado de tratamento/],
  ['promessa ("o melhor dentista")', m => m.replace('Também preparei', 'Vocês são o melhor dentista da cidade. Também preparei'), /resultado de tratamento/],
  ['sem o link do painel', m => m.replace(`\n${regras.TOKEN_PAINEL}`, ''), /LINK_DO_PAINEL\]\] exatamente uma vez/]
]) {
  const p = confOd(troca(exemploOd));
  check(`2 links (consultório): a conferência recusa ${nome}`, p.some(x => esperado.test(x)), JSON.stringify(p));
}
check('2 links (consultório): "no melhor horário" não é promessa', confOd(exemploOd.replace('pelo celular.', 'pelo celular, no melhor horário para você.')).length === 0,
  JSON.stringify(confOd(exemploOd.replace('pelo celular.', 'pelo celular, no melhor horário para você.'))));
check('2 links (consultório): o artigo certo antes do nome (o Consultório, a Clínica)', /para o Consultório Odonto Vida,/.test(regras.pedido({ ...odLead, name: 'Consultório Odonto Vida' }, opOd)) &&
  /para a Clínica Sorriso Leve,/.test(regras.pedido({ ...odLead, name: 'Clínica Sorriso Leve' }, opOd)) && /para o Dr\. Paulo Reis,/.test(regras.pedido({ ...odLead, name: 'Dr. Paulo Reis' }, opOd)));
check('2 links (consultório): a regra do consultório não vale para a barbearia', conf2(exemploBarb.replace('direto pelo celular.', 'direto pelo celular, sem dor.')).every(x => !/resultado de tratamento/.test(x)));

// Chave e links da mensagem: num processo à parte, com uma pasta de dados vazia (o sistema lê as configurações dela)
function chaveEmProcessoFilho(raiz) {
  const path = require('path');
  const crypto = require('crypto');
  const ia = require(path.join(raiz, 'src/ia'));
  const regras = require(path.join(raiz, 'src/ia-regras'));
  const previa = require(path.join(raiz, 'src/previa'));
  const agora = Date.now();
  const pv = (slug, extra = {}) => ({ versao: 2, situacao: 'publicada', validadaEm: new Date(agora).toISOString(), slug, projeto: { direcao: {} },
    criadaEm: new Date(agora - 86400000).toISOString(), expiraEm: new Date(agora + 10 * 86400000).toISOString(), versaoSite: 3, ...extra });
  const base = { city: 'Joinville', uf: 'SC', bairro: 'Centro', website: '', photos: [], reviews: [] };
  const pizza = { ...base, id: 'p1', name: 'Pizzaria Forno Azul', segment: 'pizzaria', category: 'Pizzaria', previa: pv('pizzaria-forno-azul-abc123') };
  const barb = { ...base, id: 'b1', name: 'Barbearia Navalha Azul', segment: 'barbearia', category: 'Barbearia', previa: pv('barbearia-navalha-azul-abc123') };
  const op = { modelo: 'modelo-teste', instrucoes: 'Instruções de teste.', remetente: 'Ana' };
  // A chave como sempre foi (versão, modelo, esforço, instruções, ficha, remetente e site:versão)
  const formula = (lead, previaChave) => crypto.createHash('sha1')
    .update(JSON.stringify([ia.VERSAO, op.modelo, ia.EFFORT, regras.sistema(op.instrucoes), regras.ficha(lead), op.remetente, previaChave])).digest('hex').slice(0, 20);
  const um = `Boa tarde! Aqui é a Ana, da GBL. Montei o site da Pizzaria Forno Azul:\n${regras.TOKEN_LINK}\nO que acharam?`;
  const dois = `Boa tarde! Tudo bem? Aqui é Ana, da GBL.\n\n${regras.ROTULO_SITE}\n${regras.TOKEN_LINK}\n\n${regras.ROTULO_PAINEL}\n${regras.TOKEN_PAINEL}\n\nO que você achou?`;
  pizza.ia = { mensagem: um, chave: ia.chaveDe(pizza) };
  barb.ia = { mensagem: dois, chave: ia.chaveDe(barb) };
  const r = {
    chavePizza: ia.chaveDe(pizza, op) === formula(pizza, 'pizzaria-forno-azul-abc123:3'),
    chavePizzaSemSite: ia.chaveDe({ ...pizza, previa: undefined }, op) === formula(pizza, ''),
    chaveBarb: ia.chaveDe(barb, op) === formula(barb, 'barbearia-navalha-azul-abc123:3:painel'),
    doisLinks: [ia.doisLinksDe(pizza), ia.doisLinksDe(barb)],
    urlPainel: [previa.urlPainel(pizza), previa.urlPainel(barb)],
    prontaPizza: ia.pronta(pizza),
    prontaBarb: ia.pronta(barb)
  };
  // Editar a mensagem pronta: os links voltam a ser os marcadores (o do painel primeiro: o do site é o começo dele)
  ia.editar(barb, String(r.prontaBarb || '').replace('O que você achou?', 'O que achou do site e do painel?'));
  r.editada = barb.ia.mensagem;
  r.prontaEditada = ia.pronta(barb);
  // Site sem o link validado: a mensagem não sai (nenhum dos dois links)
  r.semValidar = ia.pronta({ ...barb, previa: { ...barb.previa, validadaEm: null } });
  // Mensagem editada antes dos 2 links (só o do site): não sai; editar sem o do painel é recusado
  const velha = { ...barb, ia: { mensagem: um.replace('Pizzaria Forno Azul', 'Barbearia Navalha Azul'), editada: true } };
  r.velha = ia.pronta(velha);
  r.faltaPainel = [ia.faltaPainel(velha), ia.faltaPainel(barb), ia.faltaPainel(pizza)];
  try { ia.editar({ ...barb, ia: {} }, `Boa tarde!\n${previa.urlPublica(barb)}\nO que achou?`); r.editarSemPainel = 'aceitou'; } catch (e) { r.editarSemPainel = `${e.status} ${e.message}`; }
  return JSON.stringify(r);
}
{
  const { spawnSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chave-'));
  const filho = spawnSync(process.execPath, ['-e', `const r = (${chaveEmProcessoFilho})(${JSON.stringify(ROOT)}); console.log('@@' + r);`],
    { env: { ...process.env, DATA_DIR: dir, PREVIA_URL: 'https://gbl.exemplo.test', RAILWAY_PUBLIC_DOMAIN: '' }, encoding: 'utf8' });
  let k = {};
  try { k = JSON.parse((String(filho.stdout).split('\n').find(l => l.startsWith('@@')) || '@@{}').slice(2)); } catch { k = {}; }
  const U = 'https://gbl.exemplo.test/p/barbearia-navalha-azul-abc123';
  check('chave: a dos outros nichos não muda (as mensagens já escritas continuam valendo)', k.chavePizza === true && k.chavePizzaSemSite === true, `${JSON.stringify(k).slice(0, 200)} ${String(filho.stderr).slice(0, 300)}`);
  check('chave: a da barbearia com o site pronto muda (a mensagem é escrita de novo, com os 2 links)', k.chaveBarb === true && JSON.stringify(k.doisLinks) === '[false,true]');
  check('links: só a barbearia tem o link do painel', JSON.stringify(k.urlPainel) === JSON.stringify(['', `${U}/painel`]), JSON.stringify(k.urlPainel));
  const lb = String(k.prontaBarb || '').split('\n');
  check('links: a mensagem pronta troca os 2 marcadores pelos links certos, cada um na sua linha', lb.includes(U) && lb.includes(`${U}/painel`) && lb.indexOf(U) < lb.indexOf(`${U}/painel`) &&
    !/\[\[/.test(k.prontaBarb) && String(k.prontaPizza || '').includes('https://gbl.exemplo.test/p/pizzaria-forno-azul-abc123\n') && !/painel/.test(k.prontaPizza), JSON.stringify([k.prontaBarb, k.prontaPizza]));
  check('links: editar volta os links para os marcadores (o do painel não vira o do site)', String(k.editada || '').split(regras.TOKEN_PAINEL).length === 2 && String(k.editada || '').split(regras.TOKEN_LINK).length === 2 &&
    !String(k.editada).includes('https://') && String(k.prontaEditada || '').includes(`${U}/painel`) && /O que achou do site e do painel\?$/.test(k.prontaEditada || ''), JSON.stringify([k.editada, k.prontaEditada]));
  check('links: site sem o link validado, a mensagem não sai', k.semValidar === null, JSON.stringify(k.semValidar));
  check('links: a mensagem antiga da barbearia (só o link do site) não sai, mesmo editada', k.velha === null && JSON.stringify(k.faltaPainel) === '[true,false,false]', JSON.stringify([k.velha, k.faltaPainel]));
  check('links: editar a da barbearia sem o link do painel é recusado', /^400 A mensagem da barbearia precisa ter os 2 links/.test(k.editarSemPainel || ''), k.editarSemPainel);
  fs.rmSync(dir, { recursive: true, force: true });
}

// ─── Volume do Railway (sem servidor) ───────────────────────────────────────
const volume = require('../src/volume');
const RW = { RAILWAY_PROJECT_ID: 'projeto', RAILWAY_SERVICE_ID: 'servico' };
const discos = (mapa) => (p) => { if (!(p in mapa)) throw new Error('sem acesso'); return mapa[p]; };
const vol = (env, dir, mapa) => volume.conferir({ env, dir, programa: '/app', disco: discos(mapa) });
let vv = vol({}, '/data', { '/data': 1, '/app': 1 });
check('volume: fora do Railway, a pasta dos dados é do próprio disco', vv.persistente && !vv.railway && volume.aviso(vv) === '', JSON.stringify(vv));
vv = vol(RW, '/data', { '/data': 1, '/app': 1 });
check('volume: no Railway sem volume, /data fica no disco do contêiner (e o aviso diz o que fazer)', !vv.persistente && vv.railway &&
  volume.aviso(vv) === 'Crie o volume /data no Railway antes de ligar o envio: sem ele, a lista de quem já recebeu some a cada publicação e a mesma empresa pode receber duas vezes.', volume.aviso(vv));
vv = vol({ ...RW, RAILWAY_VOLUME_MOUNT_PATH: '/data' }, '/data', { '/data': 1, '/app': 1 });
check('volume: o Railway informa o volume em /data', vv.persistente && volume.aviso(vv) === '');
vv = vol({ ...RW, RAILWAY_VOLUME_MOUNT_PATH: '/data' }, '/data/empresas', {});
check('volume: pasta dos dados dentro do volume conta', vv.persistente);
vv = vol(RW, '/data', { '/data': 7, '/app': 1 });
check('volume: sem a variável do Railway, um disco à parte em /data conta como volume', vv.persistente);
vv = vol({ ...RW, RAILWAY_VOLUME_MOUNT_PATH: '/app/data' }, '/data', { '/data': 1, '/app': 1 });
check('volume: montado em outra pasta, o aviso diz onde está e onde devia estar', !vv.persistente &&
  /^O volume do Railway está em \/app\/data, mas os dados ficam em \/data\. Mude o Mount Path do volume para \/data/.test(volume.aviso(vv)), volume.aviso(vv));
vv = vol(RW, '/data', {});
check('volume: sem como conferir o disco, conta como sem volume', !vv.persistente);

// ─── IA falsa (no lugar da Anthropic) ───────────────────────────────────────
// Por padrão escreve uma mensagem que passa na conferência, com os dados do pedido. Para os sites:
// o projeto é o da empresa fictícia do mesmo nicho (test/fixtures/sites.js, escrito como a IA
// escreveria), ajustado ao número de fotos; a revisão dá a nota da vez (IA.notas, padrão 10: o site que passa no
// padrão de qualidade e sai sozinho no modo automático).
// IA.queue: próximas respostas programadas ({ status, body } = erro HTTP; { json, stop_reason, usage, cerca } = resposta;
// cerca: o JSON vem dentro de ```json, como a IA às vezes responde quando o pedido vai sem o schema).
const IA = { calls: [], queue: [], notas: [], url: '' };
const KEY = 'sk-ant-teste-chave-falsa-123';
const sistemaDe = (body) => String(body.system?.[0]?.text || '');
const textoDo = (body) => {
  const c = body.messages?.[0]?.content;
  return Array.isArray(c) ? c.filter(b => b.type === 'text').map(b => b.text).join('\n') : String(c || '');
};
// O pedido do projeto: o de sempre (diretora de arte) ou o do motor de direção criativa (diretora de criação e redatora)
const v3 = (body) => /diretora de criação e redatora/.test(sistemaDe(body));
const tipoDoPedido = (body) => (/diretora de arte/.test(sistemaDe(body)) || v3(body) ? 'projeto' : /diretor de criação/.test(sistemaDe(body)) ? 'revisao' : 'mensagem');
function mensagemFalsa(body) {
  const user = String(body.messages?.[0]?.content || '');
  const nome = (user.match(/Como chamar a empresa: (.+)/) || [])[1] || 'Empresa';
  const rem = (user.match(/Remetente: (.+?), da GBL\./) || [])[1] || 'Ana';
  const sau = (user.match(/Saudação deste momento: (.+?)\./) || [])[1] || 'Bom dia';
  const seg = ((user.match(/Segmento: ([^\n(]+)/) || [])[1] || 'negócio').trim().toLowerCase();
  const frase = 'Se não fizer sentido para vocês, é só me avisar que eu não mando mais mensagens.';
  // Consultório: os mesmos dois links, com o 🦷 e o vocabulário do consultório
  if (/Prévia do site: JÁ ESTÁ PRONTA/.test(user) && user.includes('[[LINK_DO_PAINEL]]') && user.includes('🦷 Site e agendamento:')) {
    const saida = 'Caso não tenha interesse, fique à vontade para me avisar.';
    return {
      mensagem: `${sau}! Tudo bem? Aqui é ${rem}, da GBL.\n\nDesenvolvi uma demonstração personalizada para a ${nome}, com um site profissional e um sistema de agendamento online, onde seus pacientes escolhem o atendimento, o dia e o horário pelo celular.\n\nTambém preparei um painel para você ver como poderia organizar as consultas e as solicitações de agendamento do consultório.\n\n🦷 Site e agendamento:\n[[LINK_DA_PREVIA]]\n\n📅 Painel de gerenciamento:\n[[LINK_DO_PAINEL]]\n\nVocê pode testar os dois gratuitamente e sem compromisso. ${saida}\n\nO que você achou?`,
      frase_saida: saida, argumento: 'demonstração com agendamento de consultas e painel', dados_usados: [`nome: ${nome}`]
    };
  }
  // Barbearia: dois links (site com agendamento e painel), no formato do modelo da GBL
  if (/Prévia do site: JÁ ESTÁ PRONTA/.test(user) && user.includes('[[LINK_DO_PAINEL]]')) {
    const saida = 'Caso não tenha interesse, fique à vontade para me avisar.';
    return {
      mensagem: `${sau}! Tudo bem? Aqui é ${rem}, da GBL.\n\nDesenvolvi uma demonstração personalizada para a ${nome}, com um site profissional e um sistema de agendamento online, onde seus clientes escolhem o serviço, o profissional e reservam um horário pelo celular.\n\nTambém preparei um painel para você ver como poderia organizar os agendamentos da barbearia.\n\n💈 Site e agendamento:\n[[LINK_DA_PREVIA]]\n\n📅 Painel de gerenciamento:\n[[LINK_DO_PAINEL]]\n\nVocê pode testar os dois gratuitamente e sem compromisso. ${saida}\n\nO que você achou?`,
      frase_saida: saida, argumento: 'demonstração com agendamento e painel', dados_usados: [`nome: ${nome}`]
    };
  }
  if (/Prévia do site: JÁ ESTÁ PRONTA/.test(user)) {
    return {
      mensagem: `${sau}! Aqui é ${rem}, da GBL. Vi a ${nome} no Google e montei o site de vocês, com tudo para o cliente chamar no WhatsApp. Ficou assim:\n[[LINK_DA_PREVIA]]\n${frase} O que acharam?`,
      frase_saida: frase, argumento: 'site pronto', dados_usados: [`nome: ${nome}`]
    };
  }
  return {
    mensagem: `${sau}! Aqui é ${rem}, da GBL. Vi a ${nome} no Google e gostei do que os clientes dizem. Um site próprio ajuda quem procura ${seg} na região a conhecer vocês e a chamar no WhatsApp com um clique. ${frase} Posso montar uma demonstração gratuita para vocês verem como ficaria?`,
    frase_saida: frase, argumento: `facilidade de contato (${seg})`, dados_usados: [`nome: ${nome}`]
  };
}
/**
 * Motor de direção criativa (o pedido novo, com a lista curta): a resposta no formato dele (SCHEMA_V3), com a primeira
 * direção da lista curta, um plano curto e um estilo exclusivo pequeno; os textos e as fotos do projeto de sempre.
 */
/**
 * Os textos do projeto de exemplo sem as repetições que a conferência do motor novo transforma em aviso (o subtítulo com
 * as palavras do título, o benefício que só repete o título e o bairro duas vezes na mesma seção: src/site/criativo/
 * prompt.js, repeticoesNosTextos): sem elas, a resposta normal passa de primeira, sem a reescrita que os avisos pedem.
 * O projeto de exemplo (test/fixtures/sites.js) não muda: as travas dos sites de antes usam ele.
 */
function semRepeticoes(textos) {
  const t = JSON.parse(JSON.stringify(textos));
  // O bairro dos projetos de exemplo uma vez só na abertura (o rótulo) e no Sobre (o parágrafo)
  const semBairro = (x) => String(x || '').replace(/,?\s+(no|na|em)\s+(bairro\s+)?(Funcionários|Vila Mariana|Centro)(\s+de\s+[A-ZÀ-Ú][a-zà-ú]+)?/g, '').replace(/\s+([.,])/g, '$1').trim();
  t.abertura.subtitulo = semBairro(t.abertura.subtitulo);
  if (t.sobre) t.sobre.titulo = semBairro(t.sobre.titulo) || t.sobre.titulo;
  const ben = (titulo, texto) => { const b = ((t.beneficios || {}).itens || []).find(x => x.titulo === titulo); if (b) b.texto = texto; };
  if (/Corte e barba/.test(t.abertura.titulo)) {
    t.abertura.subtitulo = 'Uma barbearia de bairro em Joinville. Escolha o serviço e agende pelo site em poucos toques.';
    t.sobre.titulo = 'Uma barbearia de bairro';
    ben('Atendimento no horário', 'Cada atendimento tem o tempo reservado na agenda, sem fila na porta.');
    // (a barba na navalha é um serviço de exemplo do cardápio, que a ficha do teste não cita)
    const b = ((t.beneficios || {}).itens || []).find(x => x.titulo === 'Barba na navalha');
    if (b) Object.assign(b, { titulo: 'Toalha quente', texto: 'Antes de fazer a barba, para a pele ficar macia.' });
  }
  if (/Smash na chapa/.test(t.abertura.titulo)) {
    t.abertura.subtitulo = 'Peça pelo WhatsApp para entrega ou retirada, sem taxa de aplicativo.';
    t.sobre.titulo = 'Smash burger de bairro';
    ben('Entrada acessível', 'Rampa na porta e espaço para cadeira de rodas na retirada.');
  }
  return t;
}
function projetoFalsoV3(body) {
  const p = projetoFalsoDeSempre(body);
  const direcao = (textoDo(body).match(/^1\. ([a-z]+) /m) || [])[1] || '';
  const vazios = Object.fromEntries(['modo', 'cor_fundo', 'cor_texto', 'cor_marca', 'cor_destaque', 'cor_escura', 'tipografia', 'detalhe', 'primeira_dobra', 'cabecalho',
    'barra_celular', 'titulos', 'botao_forma', 'botao_preenchimento', 'botao_caixa', 'separador', 'ritmo', 'respiro', 'grade', 'cantos', 'movimento', 'intensidade',
    'foto_tratamento', 'foto_enquadramento'].map(k => [k, '']));
  return {
    analise: p.analise,
    criativo: { ...vazios, direcao, conceito: 'Cuidado perto de casa', resumo: 'Uma clínica de bairro com agenda aberta.', porque: 'Atende no centro, perto de quem mora e trabalha ali.',
      personalidade: 'direta e gentil', sensacao: 'confiança', elementos: [], secundario: 'whatsapp', plano: [], css: '.c-h2{letter-spacing:.01em}' },
    fotos: { capa: p.direcao.capa, foco: 'centro', itens: p.direcao.fotos },
    textos: semRepeticoes(p.textos), titulos_secoes: []
  };
}
const projetoFalso = (body) => (v3(body) ? projetoFalsoV3(body) : projetoFalsoDeSempre(body));
/**
 * O projeto de exemplo do nicho, com as fotos classificadas. As fotos do Google não vão para a IA (só os dados delas,
 * no texto: "Fotos da empresa no Google (N)"); as imagens que vierem são contadas.
 */
function projetoFalsoDeSempre(body) {
  const texto = textoDo(body);
  const doTexto = texto.match(/Fotos da empresa no Google \((\d+)\)/);
  const n = doTexto ? Number(doTexto[1]) : (Array.isArray(body.messages?.[0]?.content) ? body.messages[0].content : []).filter(b => b.type === 'image').length;
  const base = /Segmento: Pizzaria/.test(texto) ? fx.PROJETO_PIZZARIA : /Segmento: Barbearia/.test(texto) ? fx.PROJETO_BARBEARIA
    : /Segmento: Lanchonete/.test(texto) ? fx.PROJETO_HAMBURGUERIA : fx.PROJETO_CLINICA;
  const p = JSON.parse(JSON.stringify(base));
  const d = p.direcao;
  if (d.fotos.length === n) return p;
  if (!n) {
    Object.assign(d, { fotos: [], capa: 0, abertura: 'tipografica', topo: 'solido' });
    p.secoes = p.secoes.filter(x => x.tipo !== 'galeria').map(x => (x.tipo === 'final' ? { ...x, variante: 'cor' } : x.tipo === 'sobre' ? { ...x, variante: 'citacao' } : x));
    return p;
  }
  d.fotos = Array.from({ length: n }, (_, k) => ({ n: k + 1, uso: k === 1 ? 'sobre' : 'galeria', alt: `Ambiente da casa (foto ${k + 1})` }));
  d.capa = 1;
  if (d.abertura === 'tipografica') Object.assign(d, { abertura: 'dividida', topo: 'solido' });
  if (n < 3) p.secoes = p.secoes.filter(x => x.tipo !== 'galeria');
  else if (!p.secoes.some(x => x.tipo === 'galeria')) {
    p.secoes.splice(p.secoes.findIndex(x => x.tipo === 'perguntas'), 0, { tipo: 'galeria', variante: 'grade' });
    p.textos.galeria = { rotulo: 'Fotos', titulo: 'Um pouco da casa' };
  }
  return p;
}
/** Revisão com a mesma nota em tudo (abaixo de 9: com o motivo e a correção). */
function revisaoFalsa(nota) {
  const baixa = nota < 9;
  return {
    notas: Object.fromEntries(revisao.IDS.map(id => [id, { nota, motivo: baixa ? 'A abertura está com pouco contraste no celular.' : 'Atende ao padrão da agência.', correcao: baixa ? 'Escurecer a foto da abertura e aumentar o título.' : '' }])),
    resumo: baixa ? 'Bom começo, mas a abertura não segura o olhar no celular.' : 'Site consistente, com a cara do negócio.',
    pontosFortes: ['Cardápio claro', 'Ação principal sempre à vista']
  };
}
/** Resposta como a API manda: JSON ou, com stream: true, eventos (o SDK junta com finalMessage). */
function responder(res, body, { json, stop_reason, stop_details, usage, cerca }) {
  const texto = cerca ? `\`\`\`json\n${JSON.stringify(json, null, 2)}\n\`\`\`` : JSON.stringify(json);
  const msg = { id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason, stop_sequence: null, stop_details,
    content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: texto }], usage };
  if (!body.stream) {
    res.writeHead(200, { 'content-type': 'application/json', 'request-id': 'req_teste' });
    return res.end(JSON.stringify(msg));
  }
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'request-id': 'req_teste' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { ...msg, content: [], stop_reason: null, stop_details: null, usage: { ...usage, output_tokens: 1 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } });
  ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'x' } });
  ev('content_block_stop', { index: 0 });
  ev('content_block_start', { index: 1, content_block: { type: 'text', text: '' } });
  for (let i = 0; i < texto.length; i += 1500) ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text: texto.slice(i, i + 1500) } });
  ev('content_block_stop', { index: 1 });
  ev('message_delta', { delta: { stop_reason, stop_sequence: null, stop_details }, usage: { output_tokens: usage.output_tokens } });
  ev('message_stop', {});
  res.end();
}
const iaServer = http.createServer((req, res) => {
  let data = '';
  req.on('data', c => { data += c; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(data); } catch (e) { /* vazio */ }
    const tipo = tipoDoPedido(body);
    IA.calls.push({ url: req.url, headers: req.headers, body, tipo });
    const next = IA.queue.length ? IA.queue.shift() : null;
    if (next && next.status) {
      res.writeHead(next.status, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(next.body || { type: 'error', error: { type: 'api_error', message: 'erro interno' } }));
    }
    const json = next && next.json ? next.json
      : tipo === 'projeto' ? projetoFalso(body)
      : tipo === 'revisao' ? revisaoFalsa(IA.notas.length ? IA.notas.shift() : 10)
      : mensagemFalsa(body);
    const usage = (next && next.usage) || (tipo === 'mensagem' ? { input_tokens: 900, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 2000 }
      : { input_tokens: 6000, output_tokens: 4000, cache_creation_input_tokens: 0, cache_read_input_tokens: 5000 });
    responder(res, body, { json, stop_reason: (next && next.stop_reason) || 'end_turn', stop_details: (next && next.stop_details) || null, usage, cerca: Boolean(next && next.cerca) });
  });
});
const RUIM = { ...BOA, mensagem: BOA.mensagem.replace('sem taxa de aplicativo', 'por apenas R$ 550') };

// ─── Empresas de exemplo ────────────────────────────────────────────────────
const SEGS = ['odontologia', 'pizzaria', 'barbearia'];
function lead(i, extra = {}) {
  const now = new Date(Date.now() - (1000 - i) * 1000).toISOString();
  return {
    id: `emp-${i}`, placeId: `p${i}`, name: `Empresa ${i}`, segment: SEGS[i % 3], category: '',
    phone: `479${String(80000000 + i)}`, mobile: true, website: null, address: '', bairro: 'Centro',
    city: i % 5 === 0 ? 'Blumenau' : 'Joinville', uf: 'SC', rating: 4.2, ratingCount: 1000 - i, businessStatus: 'OPERATIONAL',
    photos: [], reviews: [], status: 'novo', notes: '', createdAt: now, updatedAt: now, ...extra
  };
}
const phone = (i) => `479${String(80000000 + i)}`;
fs.mkdirSync(DATA, { recursive: true });
const seed = [];
for (let i = 1; i <= 45; i++) seed.push(lead(i));
seed.push(lead(100, { phone: '4733334444', mobile: false, name: 'Telefone fixo' }));
seed.push(lead(101, { status: 'sem_interesse', name: 'Pediu para sair', ratingCount: 500 }));
seed.push(lead(102, { status: 'contatado', contactedAt: new Date().toISOString(), name: 'Já abordada', ratingCount: 500 }));
seed.push(lead(103, { name: 'Tem site próprio', website: 'https://empresapropria.com.br', ratingCount: 500 }));
seed.push(lead(104, { name: 'Com anotação', notes: 'Falei com o dono', ratingCount: 500 }));
seed.push(lead(105, { name: 'Marcada para não enviar', autoSkip: true, ratingCount: 500 }));
seed.push(lead(106, { name: 'Fechada temporariamente', businessStatus: 'CLOSED_TEMPORARILY', ratingCount: 500 }));
seed.push(lead(107, { name: 'Gaúcha', uf: 'RS', city: 'Porto Alegre', ratingCount: 1 }));
seed.push(lead(108, { name: 'Só Instagram', website: 'https://instagram.com/soinsta' }));
seed.push(lead(109, { name: 'Dra. Nota Alta - Odontologia Estética', segment: 'odontologia', rating: 4.9, ratingCount: 300 }));
seed.push(lead(110, { name: 'Nota Baixa', segment: 'pizzaria', rating: 3.9 }));
seed.push(lead(111, { name: 'Mesmo dono da Empresa 2', phone: phone(2), city: 'Itajaí', ratingCount: 1 }));
seed.push(lead(112, { name: 'Em negociação', status: 'negociando', contactedAt: new Date().toISOString(), ratingCount: 500 }));
const QUEUE_ALL = 50; // 45 + Gaúcha + Só Instagram + Nota Alta + Nota Baixa + Mesmo dono
fs.writeFileSync(path.join(DATA, 'leads.json'), JSON.stringify(seed));

let cookie = '';
async function call(method, p, body) {
  const res = await fetch(`http://localhost:${PORT}${p}`, {
    method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => null);
  return { s: res.status, json, headers: res.headers };
}
const leadNow = async (id) => (await call('GET', `/api/leads/${id}`)).json;
const sent = async () => (await call('GET', '/api/test/wa/sent')).json;

(async () => {
  await new Promise(r => iaServer.listen(0, '127.0.0.1', r));
  IA.url = `http://127.0.0.1:${iaServer.address().port}`;
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let appLog = ''; app.stdout.on('data', d => { appLog += d; }); app.stderr.on('data', d => { appLog += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${PORT}/api/health`); break; } catch (e) { await sleep(100); } }

  try {
    let r = await call('GET', '/api/autosend');
    check('sem login: bloqueado', r.s === 401, r.s);
    r = await call('POST', '/api/login', { password: PASSWORD });
    cookie = (r.headers.get('set-cookie') || '').split(';')[0];

    // Começa desligado, com a fila certa
    r = await call('GET', '/api/autosend');
    check('começa desligado', r.json.status.state === 'desligado' && r.json.config.enabled === false);
    check('padrão de chip novo: 10 por hora e 30 por dia', r.json.config.hourlyLimit === 10 && r.json.config.dailyLimit === 30 && r.json.status.hourLimit === 10, JSON.stringify(r.json.config));
    check('fila: só "Nova", celular, sem site próprio, aberta, sem anotação e sem "não enviar"', r.json.status.queue === QUEUE_ALL, r.json.status.queue);
    check('quantidade por estado e por nicho', r.json.available.byState.SC === QUEUE_ALL - 1 && r.json.available.byState.RS === 1 &&
      r.json.available.bySegment.odontologia + r.json.available.bySegment.pizzaria + r.json.available.bySegment.barbearia === QUEUE_ALL, JSON.stringify(r.json.available));
    check('próximo da fila é o de maior prioridade (a mensagem ainda não foi escrita)', r.json.next[0].id === 'emp-109' && r.json.next[0].message === null, JSON.stringify(r.json.next[0]));
    for (let i = 0; i < 3; i++) await call('GET', '/api/autosend');
    await call('GET', '/api/leads/emp-109');
    check('olhar a tela não chama a IA', IA.calls.length === 0, IA.calls.length);

    // Conexão
    r = await call('PUT', '/api/autosend', { enabled: true });
    check('não liga sem WhatsApp conectado', r.s === 400, r.s);
    r = await call('POST', '/api/whatsapp/connect', {});
    check('conectar mostra o QR Code', r.json.status === 'qr' && String(r.json.qrDataUrl).startsWith('data:image/png;base64,'), r.json.status);
    await call('POST', '/api/test/wa/pair');
    r = await call('GET', '/api/whatsapp/status');
    check('depois de ler o QR fica conectado', r.json.status === 'connected' && r.json.phone === '(31) 91111-2222', JSON.stringify(r.json));
    r = await call('PUT', '/api/autosend', { enabled: true });
    check('não liga sem o seu nome (a mensagem sairia "Aqui é , da GBL")', r.s === 400 && /seu nome/.test(r.json.error), JSON.stringify(r.json));
    r = await call('PUT', '/api/settings', { senderName: '  Ana\n' });
    check('nome salvo sem espaços e quebras de linha', r.json.senderName === 'Ana', JSON.stringify(r.json.senderName));
    check('aprovar cada empresa antes do envio vem ligado', r.json.aprovarAntes === true);
    // Aqui o robô envia sozinho (sem site); a aprovação é testada em testesDaPrevia
    r = await call('PUT', '/api/settings', { aprovarAntes: false });
    check('dá para desligar a aprovação (envio sozinho)', r.json.aprovarAntes === false);

    // Regras
    r = await call('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 9999, dailyLimit: 9999, segments: ['xx'], cities: [] });
    check('máximo por hora vai até 60 e por dia até 500 (um zero a mais não passa)', r.json.config.hourlyLimit === 60 && r.json.config.dailyLimit === 500, JSON.stringify(r.json.config));
    check('limites e recomendação informados para a tela', r.json.limits.minGapSeconds === 60 && r.json.limits.maxPerHour === 60 && r.json.limits.maxPerDay === 500 &&
      r.json.limits.recommended.hour === 10 && r.json.limits.recommended.day === 30, JSON.stringify(r.json.limits));
    r = await call('PUT', '/api/autosend', { hourlyLimit: 'abc', dailyLimit: -4 });
    check('valor inválido: volta ao padrão ou ao mínimo de 1', r.json.config.hourlyLimit === 10 && r.json.config.dailyLimit === 1, JSON.stringify(r.json.config));
    r = await call('PUT', '/api/autosend', { hourlyLimit: 7, dailyLimit: 45 });
    check('você escolhe quantas por hora e por dia', r.json.config.hourlyLimit === 7 && r.json.config.dailyLimit === 45 && r.json.status.hourLimit === 7 && r.json.status.dayLimit === 45, JSON.stringify(r.json.status));
    await call('PUT', '/api/autosend', { dailyLimit: 500 });
    check('nicho inválido é ignorado', r.json.config.segments.length === 0 && r.json.status.queue === QUEUE_ALL, JSON.stringify(r.json.config.segments));
    r = await call('PUT', '/api/autosend', { states: ['rs', 'XX'] });
    check('estado: só Rio Grande do Sul', r.json.config.states.join() === 'RS' && r.json.status.queue === 1, `${r.json.config.states} ${r.json.status.queue}`);
    r = await call('PUT', '/api/autosend', { states: [], cities: ['blumenau'] });
    check('cidade sem acento/maiúscula', r.json.status.queue === 10, r.json.status.queue);
    r = await call('PUT', '/api/autosend', { cities: ['Itajaí'] });
    check('empresa com o mesmo celular de outra está na fila (antes do envio)', r.json.status.queue === 1, r.json.status.queue);
    r = await call('PUT', '/api/autosend', { cities: [], segments: ['pizzaria'] });
    check('nicho: só pizzarias', r.json.status.queue === r.json.available.bySegment.pizzaria && r.json.next.every(n => n.segment === 'pizzaria'), r.json.status.queue);
    r = await call('PUT', '/api/autosend', { segments: [] });
    check('sem filtro = todas', r.json.status.queue === QUEUE_ALL, r.json.status.queue);

    // Erros seguidos pausam sozinho
    await call('POST', '/api/test/wa/fail', { n: 3 });
    await call('PUT', '/api/autosend', { enabled: true });
    await sleep(2500);
    r = await call('GET', '/api/autosend');
    check('3 erros seguidos pausam o envio automaticamente', r.json.status.enabled === false && /Pausado automaticamente/.test(r.json.status.message), JSON.stringify(r.json.status));
    check('empresas com erro voltam para a fila', r.json.status.queue === QUEUE_ALL && r.json.log.filter(e => e.result === 'erro').length === 3, r.json.status.queue);

    // Envio normal: 30 por hora durante 1h30 (a Empresa 1 não tem WhatsApp)
    await call('POST', '/api/test/wa/no-whatsapp', { phone: phone(1) });
    await call('PUT', '/api/autosend', { hourlyLimit: 30 });
    const callsBefore = IA.calls.length;
    const t0 = Date.now();
    await call('PUT', '/api/autosend', { enabled: true });
    await sleep(HOUR * 1.5);
    await call('PUT', '/api/autosend', { enabled: false });
    await sleep(100);
    const s = await sent();
    const callsDuring = IA.calls.length - callsBefore;
    const perHour = Math.max(...s.map(m => s.filter(x => x.at >= m.at && x.at < m.at + HOUR).length));
    check('nunca passa do máximo por hora escolhido (em qualquer intervalo de 1 hora)', perHour <= 30, perHour);
    check('em 1h30 manda perto de 45, espalhadas (sem parar no meio da hora)', s.length >= 36 && s.length <= 46, s.length);
    check('continua enviando depois da primeira hora', s.some(m => m.at > t0 + HOUR * 1.1));
    const gaps = s.slice(1).map((m, i) => m.at - s[i].at);
    check('nunca menos de 1 minuto entre mensagens', gaps.every(g => g >= MIN_GAP - 5), `menor intervalo: ${Math.min(...gaps)}ms (mínimo ${MIN_GAP}ms)`);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    check('com 30 por hora, sai 1 a cada 2 minutos em média', mean >= (HOUR / 30) * 0.85 && mean <= (HOUR / 30) * 1.2, `${Math.round(mean)}ms (esperado ~${HOUR / 30}ms)`);
    check('intervalos variados (não robóticos)', new Set(gaps.map(g => Math.round(g / 10))).size > 5);
    r = await call('PUT', '/api/autosend', { hourlyLimit: 5, enabled: true });
    check('baixar o máximo por hora segura o envio até liberar', r.json.status.state === 'limite_hora' && new Date(r.json.status.nextAt).getTime() > Date.now() &&
      /Máximo de 5 mensagens por hora/.test(r.json.status.message), JSON.stringify(r.json.status));
    const held = (await sent()).length; await sleep(400);
    check('nada sai enquanto está no máximo da hora', (await sent()).length === held);
    await call('PUT', '/api/autosend', { enabled: false, hourlyLimit: 30 });
    await sleep(100);
    const phones = s.map(m => m.phone);
    check('ninguém recebe duas vezes', new Set(phones).size === phones.length);
    check('maior prioridade primeiro', phones[0] === phone(109), phones[0]);
    const excluded = [100, 101, 102, 103, 104, 105, 106].map(phone).concat('4733334444');
    check('não envia para fixo, recusou, já abordada, site próprio, com anotação, marcada ou fechada', !phones.some(p => excluded.includes(p)));
    check('cada empresa recebe a mensagem escrita pela IA para ela', s.every(m => m.text.includes(regras.nomeCurto(seed.find(l => l.phone === m.phone).name))), s[1].text.slice(0, 80));
    check('mensagem com a saudação do horário e o seu nome', s.every(m => /^(Bom dia|Boa tarde|Boa noite)! Aqui é Ana, da GBL\./.test(m.text) && m.text.startsWith(messages.greeting(new Date(m.at)))), s[1].text.slice(0, 80));
    check('nenhuma mensagem sai com {variável} ou espaço sobrando', s.every(m => !/[{}]/.test(m.text) && !/ {2}/.test(m.text)));
    check('slogan tirado do nome', !/Estética/.test(s[0].text));
    const empresasPedidas = IA.calls.map(c => (String(c.body.messages[0].content).match(/Como chamar a empresa: (.+)/) || [])[1]);
    check('cada empresa custa uma chamada à IA (sem repetir)', new Set(empresasPedidas).size === empresasPedidas.length, JSON.stringify(empresasPedidas));
    check('a IA prepara no máximo 5 empresas à frente do envio', callsDuring <= s.length + 6, `${callsDuring} chamadas para ${s.length} envios`);
    const pedido1 = IA.calls[0].body;
    check('o pedido à IA leva a ficha da empresa e o remetente', /<ficha>/.test(pedido1.messages[0].content) && /Dra\. Nota Alta/.test(pedido1.messages[0].content) &&
      /Nota: 4,9 no Google, com 300 avaliações/.test(pedido1.messages[0].content) && /Remetente: Ana, da GBL\./.test(pedido1.messages[0].content), pedido1.messages[0].content.slice(0, 300));
    let one = await leadNow('emp-1');
    check('número sem WhatsApp vira "Número sem WhatsApp"', one.status === 'invalido', one.status);
    const two = await leadNow(seed.find(l => l.phone === s[1].phone).id);
    check('enviada vira "Mensagem enviada", com data e texto guardados', two.status === 'contatado' && two.contactedVia === 'automatico' && two.contactedAt && two.autoMessage === s[1].text, JSON.stringify({ st: two.status, via: two.contactedVia }));
    r = await call('GET', '/api/leads?status=contatado&pageSize=200');
    check('todas as enviadas viram "Mensagem enviada" (+1 que já estava)', r.json.total === s.length + 1, `${r.json.total} x ${s.length + 1}`);
    r = await call('PUT', '/api/autosend', { cities: ['Itajaí'] });
    check('mesmo celular de quem já recebeu não recebe de novo (outra empresa do mesmo dono)', s.some(m => m.phone === phone(2)) && r.json.status.queue === 0, r.json.status.queue);
    await call('PUT', '/api/autosend', { cities: [] });

    // Respostas
    const replied = s[1].phone;
    const withoutNine = replied.slice(0, 2) + replied.slice(3);
    r = await call('POST', '/api/test/wa/incoming', { phone: withoutNine, text: 'Bom dia! Pode mandar para mim' });
    check('resposta (número sem o 9) é reconhecida e vira "Respondeu"', r.json.lead && r.json.lead.status === 'respondeu', JSON.stringify(r.json));
    r = await call('POST', '/api/test/wa/incoming', { phone: s[2].phone, text: 'Não, obrigado. Já temos site.' });
    check('recusa vira "Não quer contato"', r.json.lead && r.json.lead.status === 'sem_interesse', JSON.stringify(r.json));
    let st = (await call('GET', '/api/autosend')).json;
    const queued = st.next[st.next.length - 1];
    r = await call('POST', '/api/test/wa/incoming', { phone: queued.phone, text: 'Oi, quem é?' });
    check('resposta de quem ainda estava na fila tira da fila', r.json.lead && r.json.lead.status === 'respondeu' && (await call('GET', '/api/autosend')).json.status.queue === st.status.queue - 1);
    r = await call('POST', '/api/test/wa/incoming', { phone: '4799990000', text: 'número desconhecido' });
    check('mensagem de número desconhecido é ignorada', r.json.lead === null);
    r = await call('POST', '/api/test/wa/incoming', { phone: replied, text: 'Qual o valor?' });
    check('segunda mensagem de quem já respondeu atualiza a última resposta', r.json.lead.status === 'respondeu' && r.json.lead.lastReply.text === 'Qual o valor?');
    r = await call('POST', '/api/test/wa/incoming', { phone: phone(112), text: 'Não quero o plano mensal, só o site' });
    check('em negociação, "não quero..." não muda o status sozinho', r.json.lead.status === 'negociando', r.json.lead.status);
    r = await call('GET', '/api/autosend');
    check('respostas na tela: só a primeira resposta e as recusas', r.json.replies.length === 3 && r.json.replies.filter(x => x.optOut).length === 1, JSON.stringify(r.json.replies.map(x => x.text)));
    r = await call('GET', '/api/leads?pageSize=200');
    check('cartão traz a última resposta', r.json.items.some(l => l.lastReply && l.lastReply.text === 'Oi, quem é?'));
    check('total de "Respondeu" para o painel', r.json.stats.byStatus.respondeu === 2, JSON.stringify(r.json.stats.byStatus));

    // Mensagem que você mandou pelo celular: não recebe também a automática
    st = (await call('GET', '/api/autosend')).json;
    const manual = st.next[0];
    r = await call('POST', '/api/test/wa/outgoing', { phone: manual.phone });
    check('mensagem enviada pelo celular marca "Mensagem enviada" e tira da fila', r.json.lead && r.json.lead.status === 'contatado' && r.json.lead.contactedVia === 'celular');
    r = await call('GET', '/api/autosend');
    check('...e aparece nos últimos envios como "pelo celular"', r.json.status.queue === st.status.queue - 1 && r.json.log[0].result === 'manual' && r.json.log[0].name === manual.name);
    r = await call('POST', '/api/test/wa/outgoing', { phone: s[3].phone });
    check('mensagem do próprio robô não conta de novo', r.json.lead === null);

    // Abriu o WhatsApp pelo sistema: sai da fila; dá para voltar
    st = (await call('GET', '/api/autosend')).json;
    const opened = st.next[0];
    r = await call('POST', `/api/leads/${opened.id}/whatsapp-aberto`);
    one = await leadNow(opened.id);
    check('abrir o WhatsApp pelo sistema tira do envio automático', r.s === 200 && one.autoSkip === true && one.waOpenedAt && (await call('GET', '/api/autosend')).json.status.queue === st.status.queue - 1);
    r = await call('PATCH', `/api/leads/${opened.id}`, { autoSkip: false });
    check('desmarcar "não enviar" devolve para a fila', r.json.autoSkip === false && (await call('GET', '/api/autosend')).json.status.queue === st.status.queue);
    const qBefore = (await call('GET', '/api/autosend')).json.status.queue;
    r = await call('PATCH', `/api/leads/${seed.find(l => l.phone === s[3].phone).id}`, { status: 'novo' });
    check('voltar o status para "Nova" não reenvia para quem já recebeu', r.json.status === 'novo' && (await call('GET', '/api/autosend')).json.status.queue === qBefore);

    // Limite diário
    const sentToday = (await call('GET', '/api/autosend')).json.status.dayCount;
    await call('PUT', '/api/autosend', { dailyLimit: sentToday, enabled: true });
    r = await call('GET', '/api/autosend');
    check('limite diário atingido segura o envio', r.json.status.state === 'limite_dia', r.json.status.state);
    const before = (await sent()).length; await sleep(800);
    check('nada é enviado depois do limite diário', (await sent()).length === before);

    // Planilha
    const csv = await (await fetch(`http://localhost:${PORT}/api/leads.csv`, { headers: { Cookie: cookie } })).text();
    check('planilha com data do envio e última resposta', csv.includes('"Mensagem enviada em"') && csv.includes('(automático)') && csv.includes('"Oi, quem é?"'));

    // Desconectar pausa tudo
    r = await call('POST', '/api/whatsapp/logout');
    const after = (await call('GET', '/api/autosend')).json;
    check('desconectar pausa o envio automático', r.json.status === 'off' && after.config.enabled === false);
  } catch (e) {
    fail++; console.log('FAIL erro inesperado:', e);
  } finally {
    await new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
    if (fail) console.log('\n--- log do servidor ---\n' + appLog.slice(-3000));
    await testesNichoAntigo();
    await testesDaIA();
    await testesSemChave();
    await testesDaPrevia();
    await testesTravas();
    await testesVolume();
    await testesBarbeariaAntiga();
    iaServer.close();
    console.log(`\n${pass} ok, ${fail} falhas`);
    fs.rmSync(TMP, { recursive: true, force: true });
    process.exit(fail ? 1 : 0);
  }
})();

// ─── Nicho que saiu da busca (servidor próprio): as empresas sem contato são apagadas ao iniciar ───
async function testesNichoAntigo() {
  const D = path.join(TMP, 'data-nicho');
  fs.mkdirSync(D, { recursive: true });
  const agora = new Date().toISOString();
  const futuro = new Date(Date.now() + 20 * 86400000).toISOString();
  const site = (slug, aberturas) => ({ slug, criadaEm: agora, expiraEm: futuro, fotos: [], aberturas, contato: { nome: 'Ana', wa: '5531911112222' } });
  const lanche = (i, extra) => lead(i, { segment: 'lanchonete', category: 'Lanchonete', ...extra });
  const seedN = [
    lanche(801, { name: 'Lanchonete Nova' }),
    lanche(802, { name: 'Lanchonete Sem WhatsApp', status: 'invalido' }),
    lanche(803, { name: 'Lanchonete Descartada', status: 'descartado' }),
    lanche(804, { name: 'Lanchonete Site Nunca Aberto', previa: site('lanchonete-site-nunca-aberto-a1b2c3', 0) }),
    lanche(811, { name: 'Lanchonete Contatada', status: 'contatado', contactedAt: agora }),
    lanche(812, { name: 'Lanchonete WhatsApp Aberto', waOpenedAt: agora, autoSkip: true }),
    lanche(813, { name: 'Lanchonete Respondeu', status: 'respondeu', contactedAt: agora, lastReply: { text: 'Oi, quem é?', at: agora } }),
    lanche(814, { name: 'Lanchonete Site Aberto', previa: site('lanchonete-site-aberto-d4e5f6', 2) }),
    lanche(815, { name: 'Lanchonete Conversou' }),
    lanche(816, { name: 'Lanchonete Com Anotação', notes: 'Liguei, pediu para voltar depois' }),
    lanche(817, { name: 'Lanchonete Sem Interesse', status: 'sem_interesse' }),
    lead(821, { name: 'Barbearia Nova', segment: 'barbearia' }),
    lead(822, { name: 'Pizzaria Nova', segment: 'pizzaria' })
  ];
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify(seedN));
  fs.writeFileSync(path.join(D, 'contacted-phones.json'), JSON.stringify([phone(815)]));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ autosend: { segments: ['lanchonete'] } }));
  // O histórico de versões do site (o que fica na pasta da prévia: as fotos do Google não ficam mais guardadas)
  const arquivoDoSite = (slug) => path.join(D, 'previas', slug, 'versoes.json');
  for (const slug of ['lanchonete-site-nunca-aberto-a1b2c3', 'lanchonete-site-aberto-d4e5f6']) {
    fs.mkdirSync(path.dirname(arquivoDoSite(slug)), { recursive: true });
    fs.writeFileSync(arquivoDoSite(slug), 'foto');
  }
  const P = PORT + 200;
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = ''; app.stdout.on('data', d => { log += d; }); app.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c = async (method, p, body) => {
    const res = await fetch(`http://localhost:${P}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  try {
    await c('POST', '/api/login', { password: PASSWORD });
    const existe = async (i) => (await c('GET', `/api/leads/emp-${i}`)).s === 200;
    const apagadas = [801, 802, 803, 804];
    const ficam = [811, 812, 813, 814, 815, 816, 817, 821, 822];
    const sumiram = [];
    for (const i of apagadas) if (!(await existe(i))) sumiram.push(i);
    check('nicho antigo: as lanchonetes sem contato foram apagadas ao iniciar (nova, sem WhatsApp, descartada, site nunca aberto)', sumiram.length === apagadas.length, `apagadas: ${sumiram.join(',')}`);
    const ficaram = [];
    for (const i of ficam) if (await existe(i)) ficaram.push(i);
    check('nicho antigo: ficam as que tiveram contato (enviada, WhatsApp aberto, respondeu, site aberto, conversou, anotação, não quer contato) e as dos outros nichos',
      ficaram.length === ficam.length, `ficaram: ${ficaram.join(',')}`);
    const pasta = path.join(D, 'backup');
    const copias = fs.existsSync(pasta) ? fs.readdirSync(pasta) : [];
    const copia = copias.length === 1 ? JSON.parse(fs.readFileSync(path.join(pasta, copias[0]), 'utf8')) : [];
    check('nicho antigo: antes de apagar, grava uma cópia só com as apagadas', copias.length === 1 && /^nicho-lanchonete-apagadas-.+\.json$/.test(copias[0]) &&
      copia.map(l => l.id).sort().join() === apagadas.map(i => `emp-${i}`).join() && copia[0].name === 'Lanchonete Nova', JSON.stringify(copias));
    check('nicho antigo: os arquivos do site da empresa apagada saem junto (os da que ficou, não)',
      !fs.existsSync(path.join(D, 'previas', 'lanchonete-site-nunca-aberto-a1b2c3')) && fs.existsSync(arquivoDoSite('lanchonete-site-aberto-d4e5f6')));
    check('nicho antigo: o log diz quantas foram apagadas e onde está a cópia', /4 empresas de nicho antigo \(sem contato\) apagadas; cópia em backup/.test(log), log.slice(-600));
    let r = await c('GET', '/api/autosend');
    check('nicho antigo: o filtro do robô que só tinha "lanchonete" volta a "todos os nichos"', Array.isArray(r.json.config.segments) && r.json.config.segments.length === 0, JSON.stringify(r.json.config.segments));
    check('nicho antigo: a lanchonete que ficou (site aberto, sem contato) não entra na fila do robô', r.json.status.queue === 2 && !r.json.next.some(x => x.id === 'emp-814') &&
      r.json.available.bySegment.lanchonete === undefined, JSON.stringify({ q: r.json.status.queue, by: r.json.available.bySegment }));
    r = await c('GET', '/api/config');
    check('nicho antigo: a tela recebe a lanchonete só como nicho antigo (para o nome e o filtro de Empresas)',
      !r.json.segments.some(s => s.id === 'lanchonete') && r.json.segmentosAntigos.some(s => s.id === 'lanchonete' && s.label === 'Lanchonete'), JSON.stringify(r.json.segmentosAntigos));
    r = await c('GET', '/api/leads?segment=lanchonete&pageSize=50');
    check('nicho antigo: dá para filtrar as lanchonetes que ficaram na aba Empresas', r.json.total === 7, r.json.total);
    r = await c('POST', '/api/google/plan', { segments: ['lanchonete'], areas: ['Joinville, SC'] });
    check('nicho antigo: a busca no Google não aceita mais lanchonete', r.json.queries === 0, JSON.stringify(r.json));
  } catch (e) {
    fail++; console.log('FAIL erro inesperado (nicho antigo):', e);
  } finally {
    await new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
    if (fail) console.log('\n--- log do servidor (nicho antigo) ---\n' + log.slice(-2000));
  }
  // Segunda vez: não sobrou nada para apagar, não grava outra cópia
  const app2 = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P + 1), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log2 = ''; app2.stdout.on('data', d => { log2 += d; }); app2.stderr.on('data', d => { log2 += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P + 1}/api/health`); break; } catch (e) { await sleep(100); } }
  const restantes = JSON.parse(fs.readFileSync(path.join(D, 'leads.json'), 'utf8'));
  check('nicho antigo: ao reiniciar de novo, não apaga mais nada nem grava outra cópia',
    restantes.length === 9 && fs.readdirSync(path.join(D, 'backup')).length === 1 && !/nicho antigo/.test(log2), `${restantes.length} ${log2.slice(-300)}`);
  await new Promise(r => { app2.once('exit', r); app2.kill('SIGTERM'); setTimeout(r, 2000); });
}

// ─── Mensagens escritas pela IA (servidor próprio, IA falsa programável) ─────
async function testesDaIA() {
  const D = path.join(TMP, 'data-ia');
  fs.mkdirSync(D, { recursive: true });
  const seedIA = [
    lead(401, { name: 'Pizzaria Forno a Lenha - Delivery', segment: 'pizzaria', rating: 4.9, ratingCount: 410,
      reviews: [{ author: 'Carlos Pereira', rating: 5, when: 'há 1 mês', text: 'Massa perfeita e entrega rápida.' }] }),
    lead(402, { name: 'Clínica Sorriso Feliz', segment: 'odontologia', website: 'https://instagram.com/sorrisofeliz', ratingCount: 300 }),
    lead(403, { name: 'Barbearia do Bairro', segment: 'barbearia', ratingCount: 250 }),
    lead(404, { name: 'Barbearia Navalha Fina', segment: 'barbearia', ratingCount: 200 }),
    lead(405, { name: 'Pizzaria Nonna', segment: 'pizzaria', ratingCount: 150 }),
    lead(406, { name: 'Dra. Paula Reis', segment: 'odontologia', ratingCount: 100 }),
    lead(407, { name: 'Reserva Um', segment: 'pizzaria', ratingCount: 90, autoSkip: true }),
    lead(408, { name: 'Reserva Dois', segment: 'pizzaria', ratingCount: 80, autoSkip: true }),
    lead(409, { name: 'Reserva Tres', segment: 'pizzaria', ratingCount: 70, autoSkip: true })
  ];
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify(seedIA));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana', aprovarAntes: false }));
  const P = PORT + 300;
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = ''; app.stdout.on('data', d => { log += d; }); app.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c = async (method, p, body) => {
    const res = await fetch(`http://localhost:${P}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  const enviados = async () => (await c('GET', '/api/test/wa/sent')).json;
  const esperar = async (cond, ms = 4000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await cond()) return true; await sleep(30); } return false; };
  const ultima = () => IA.calls[IA.calls.length - 1];
  const fichaDe = async (id) => (await c('GET', `/api/leads/${id}`)).json;

  try {
    await c('POST', '/api/login', { password: PASSWORD });
    let r = await c('GET', '/api/config');
    check('IA: configurada, com os 3 modelos e as instruções padrão da GBL', r.json.ia.configurada === true && r.json.ia.modelos.length === 3 &&
      /PROSPECÇÃO INTELIGENTE E PERSONALIZADA/.test(r.json.ia.instrucoesPadrao), JSON.stringify(r.json.ia).slice(0, 200));
    check('IA: padrão é o Claude Opus 5.5, com limite de US$ 50 por mês', r.json.settings.iaModelo === 'claude-opus-5-5' && r.json.settings.iaLimiteMes === 50 && r.json.settings.iaInstrucoesPadrao === true);

    // Configurações
    r = await c('PUT', '/api/settings', { iaModelo: 'gpt-4' });
    check('IA: modelo desconhecido é recusado', r.s === 400 && /Modelo da IA inválido/.test(r.json.error));
    r = await c('PUT', '/api/settings', { iaLimiteMes: 0 });
    check('IA: limite de gasto fora de 1 a 1.000 é recusado', r.s === 400 && /US\$ 1 a US\$ 1.000/.test(r.json.error));
    r = await c('PUT', '/api/settings', { iaLimiteMes: '25,5', iaModelo: 'claude-sonnet-5-5', iaInstrucoes: 'Seja breve e simpático.' });
    check('IA: salva modelo, limite e instruções próprias', r.json.iaModelo === 'claude-sonnet-5-5' && r.json.iaLimiteMes === 25.5 &&
      r.json.iaInstrucoes === 'Seja breve e simpático.' && r.json.iaInstrucoesPadrao === false, JSON.stringify(r.json));
    r = await c('PUT', '/api/settings', { iaInstrucoes: '', iaModelo: 'claude-opus-5-5', iaLimiteMes: 50 });
    check('IA: instruções vazias voltam ao padrão', r.json.iaInstrucoesPadrao === true && /PROSPECÇÃO INTELIGENTE/.test(r.json.iaInstrucoes));

    // Olhar a tela não chama a IA
    let n0 = IA.calls.length;
    for (let i = 0; i < 3; i++) await c('GET', '/api/autosend');
    await fichaDe('emp-401');
    check('IA: consultas à tela fazem zero chamadas', IA.calls.length === n0);

    // Exemplo (com instruções ainda não salvas): não grava na empresa
    r = await c('POST', '/api/ia/exemplo', { instrucoes: 'INSTRUÇÃO DE RASCUNHO X\nSeja direto.' });
    const ped = ultima();
    check('IA: exemplo com a próxima da fila', r.s === 200 && r.json.empresa.name === 'Pizzaria Forno a Lenha - Delivery' && /Pizzaria Forno a Lenha/.test(r.json.mensagem) &&
      r.json.palavras > 30 && r.json.custo > 0 && IA.calls.length === n0 + 1, JSON.stringify(r.json).slice(0, 300));
    check('IA: pedido com a chave, o modelo, o formato JSON, o fallback e o cache de 1 h', ped.headers.authorization === `Bearer ${KEY}` && /\/v1\/messages/.test(ped.url) &&
      /server-side-fallback-2026-07-01/.test(ped.headers['anthropic-beta'] || '') && ped.body.model === 'claude-opus-5-5' && ped.body.fallbacks === 'default' &&
      ped.body.output_config.effort === 'medium' && ped.body.output_config.format.type === 'json_schema' && ped.body.system[0].cache_control.ttl === '1h',
      JSON.stringify({ h: ped.headers['anthropic-beta'], b: { ...ped.body, system: undefined, messages: undefined } }));
    check('IA: instruções da tela + regras fixas do sistema', /INSTRUÇÃO DE RASCUNHO X/.test(ped.body.system[0].text) && /COMO ESTE SISTEMA FUNCIONA/.test(ped.body.system[0].text));
    const u = ped.body.messages[0].content;
    check('IA: a ficha vai no pedido, sem telefone e sem o nome de quem avaliou', /<ficha>/.test(u) && /Nota: 4,9 no Google, com 410 avaliações/.test(u) &&
      /Massa perfeita/.test(u) && !/Carlos Pereira/.test(u) && !u.includes(phone(401)) && /Remetente: Ana, da GBL\./.test(u), u.slice(0, 400));
    check('IA: o exemplo não grava na empresa', (await fichaDe('emp-401')).mensagemIA.texto === null);

    // Escrever, guardar e reaproveitar
    n0 = IA.calls.length;
    r = await c('POST', '/api/leads/emp-401/mensagem', {});
    check('IA: escreve e guarda a mensagem da empresa', r.s === 200 && /Pizzaria Forno a Lenha/.test(r.json.mensagemIA.texto) && r.json.mensagemIA.argumento && IA.calls.length === n0 + 1, JSON.stringify(r.json.mensagemIA));
    const sis401 = ultima().body.system[0].text;
    const msg401 = r.json.mensagemIA.texto;
    r = await c('POST', '/api/leads/emp-401/mensagem', {});
    check('IA: pedir de novo reaproveita a guardada (sem pagar de novo)', IA.calls.length === n0 + 1 && r.json.mensagemIA.texto === msg401);
    r = await c('POST', '/api/leads/emp-401/mensagem', { nova: true });
    check('IA: "Escrever outra" chama a IA de novo', IA.calls.length === n0 + 2 && r.json.mensagemIA.texto);
    r = await c('POST', '/api/leads/emp-402/mensagem', {});
    check('IA: o prompt de sistema é igual para empresas diferentes (cache)', ultima().body.system[0].text === sis401 && r.json.mensagemIA.texto);
    check('IA: site que leva ao Instagram aparece assim na ficha', /Site: o link de site cadastrado no Google leva ao Instagram \(@sorrisofeliz\)/.test(ultima().body.messages[0].content));

    // Reescrita: a 1ª não passa (preço), a 2ª passa
    n0 = IA.calls.length;
    IA.queue.push({ json: RUIM });
    r = await c('POST', '/api/leads/emp-403/mensagem', {});
    const p2 = ultima().body.messages[0].content;
    check('IA: mensagem com preço é reescrita, e a nova é usada', r.s === 200 && IA.calls.length === n0 + 2 && !/R\$/.test(r.json.mensagemIA.texto) &&
      /<mensagem_anterior>/.test(p2) && /Não fale de preço/.test(p2), JSON.stringify(r.json).slice(0, 300));

    // Duas ruins: a empresa sai da fila por 24 h
    let fila0 = (await c('GET', '/api/autosend')).json.status.queue;
    IA.queue.push({ json: RUIM }, { json: RUIM });
    r = await c('POST', '/api/leads/emp-404/mensagem', {});
    let f404 = await fichaDe('emp-404');
    check('IA: duas mensagens ruins: erro, com o motivo, e a empresa sai da fila', r.s === 422 && /não passou na conferência/.test(r.json.error) &&
      /preço/.test(f404.mensagemIA.erro) && (await c('GET', '/api/autosend')).json.status.queue === fila0 - 1, JSON.stringify(r.json));

    // Recusa da IA (só desta empresa)
    IA.queue.push({ json: {}, stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } });
    r = await c('POST', '/api/leads/emp-405/mensagem', {});
    check('IA: recusa da IA fica só nesta empresa', r.s === 422 && /recusou/.test(r.json.error), JSON.stringify(r.json));

    // Edição
    r = await c('PUT', '/api/leads/emp-402/mensagem', { mensagem: 'Oi {nome}' });
    check('IA: edição com chaves é recusada', r.s === 400 && /chaves/.test(r.json.error));
    const editada = 'Bom dia! Aqui é a Ana, da GBL. Escrevi esta mensagem para a Clínica Sorriso Feliz do meu jeito. Posso mostrar uma demonstração?';
    r = await c('PUT', '/api/leads/emp-402/mensagem', { mensagem: editada });
    check('IA: edição salva, marcada como sua', r.s === 200 && r.json.mensagemIA.editada === true && r.json.mensagemIA.texto === regras.ajustarSaudacao(editada, new Date()));

    // Mudou o seu nome: a mensagem escrita antes deixa de valer (a editada continua)
    await c('PUT', '/api/settings', { senderName: 'Ana Paula' });
    let f = await fichaDe('emp-401');
    check('IA: mudar o seu nome invalida a mensagem escrita antes', f.mensagemIA.texto === null && f.mensagemIA.desatualizada === true);
    check('IA: ...mas a sua edição continua valendo', (await fichaDe('emp-402')).mensagemIA.texto !== null);
    await c('PUT', '/api/settings', { senderName: 'Ana' });
    check('IA: voltar o nome volta a mensagem (mesma chave)', (await fichaDe('emp-401')).mensagemIA.texto === msg401.replace(/^(Bom dia|Boa tarde|Boa noite)/, messages.greeting(new Date())) ||
      (await fichaDe('emp-401')).mensagemIA.texto !== null);

    // Envio automático: usa as guardadas, escreve só as que faltam, manda a editada como está
    await c('POST', '/api/whatsapp/connect', {});
    await c('POST', '/api/test/wa/pair');
    n0 = IA.calls.length;
    const fila = (await c('GET', '/api/autosend')).json;
    check('IA: fila sem as empresas que deram erro', fila.status.queue === 4 && !fila.next.some(x => ['emp-404', 'emp-405'].includes(x.id)), JSON.stringify(fila.next.map(x => x.id)));
    check('IA: a próxima da fila já mostra a mensagem guardada', fila.next[0].id === 'emp-401' && /Pizzaria Forno a Lenha/.test(fila.next[0].message || '') && fila.next[0].argumento, JSON.stringify(fila.next[0]));
    r = await c('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 60, dailyLimit: 500, enabled: true });
    check('IA: o envio liga com a chave configurada', r.s === 200 && r.json.config.enabled === true, JSON.stringify(r.json.error || r.json.status));
    await esperar(async () => (await enviados()).length >= 4, 6000);
    await c('PUT', '/api/autosend', { enabled: false });
    await sleep(100);
    const env = await enviados();
    const de = (id) => env.find(m => m.phone === seedIA.find(l => l.id === id).phone);
    check('IA: as 4 da fila recebem', env.length === 4, env.length);
    check('IA: a editada sai como você escreveu (só a saudação acompanha o horário)', de('emp-402') && de('emp-402').text === regras.ajustarSaudacao(editada, new Date(de('emp-402').at)), JSON.stringify(de('emp-402')));
    check('IA: só a empresa sem mensagem custou chamada (1)', IA.calls.length - n0 === 1 && de('emp-406') && /Dra\. Paula Reis/.test(de('emp-406').text), `${IA.calls.length - n0}`);
    f = await fichaDe('emp-401');
    check('IA: guarda o texto exato que saiu', f.autoMessage === de('emp-401').text && f.status === 'contatado', JSON.stringify({ a: f.autoMessage, s: f.status }));
    r = await c('POST', '/api/leads/emp-401/mensagem', { nova: true });
    check('IA: depois de enviada, não escreve outra', r.s === 409);

    // Erros da IA no envio automático
    const liberar = async (id) => c('PATCH', `/api/leads/${id}`, { autoSkip: false });
    const ligarEEsperarPausa = async () => {
      await c('PUT', '/api/autosend', { enabled: true });
      await esperar(async () => (await c('GET', '/api/autosend')).json.config.enabled === false, 5000);
      return (await c('GET', '/api/autosend')).json;
    };
    await liberar('emp-407');
    IA.queue.push({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
    let st = await ligarEEsperarPausa();
    check('IA: chave recusada pausa o envio na hora, com o motivo', st.config.enabled === false && /chave da IA .*recusada/.test(st.status.message) &&
      st.log[0].result === 'erro' && /^IA:/.test(st.log[0].error), JSON.stringify(st.status));
    IA.queue.push({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } } });
    st = await ligarEEsperarPausa();
    check('IA: sem créditos pausa o envio na hora', /créditos/.test(st.status.message), st.status.message);
    IA.queue.push({ status: 500 }, { status: 500 }, { status: 500 });
    n0 = IA.calls.length;
    st = await ligarEEsperarPausa();
    check('IA: IA fora do ar 3 vezes seguidas pausa o envio', IA.calls.length - n0 === 3 && /3 erros seguidos/.test(st.status.message), `${IA.calls.length - n0} ${st.status.message}`);
    check('IA: com a IA fora do ar, a empresa continua na fila', st.next.some(x => x.id === 'emp-407'));

    // Limite de gasto: uma mensagem cara estoura o limite; ela ainda sai, a próxima espera
    await liberar('emp-408');
    await c('PUT', '/api/settings', { iaLimiteMes: 1 });
    IA.queue.push({ usage: { input_tokens: 1000, output_tokens: 100000 } });
    n0 = IA.calls.length;
    const antes = (await enviados()).length;
    await c('PUT', '/api/autosend', { enabled: true });
    await esperar(async () => (await c('GET', '/api/autosend')).json.status.state === 'limite_ia', 5000);
    await sleep(300);
    st = (await c('GET', '/api/autosend')).json;
    check('IA: limite de gasto do mês segura as próximas, com o motivo', st.status.state === 'limite_ia' && /limite de gasto da IA deste mês/.test(st.status.message) &&
      st.ia.custoMes >= 1, JSON.stringify({ s: st.status, ia: st.ia }));
    check('IA: a mensagem já escrita (e paga) ainda sai; nenhuma chamada a mais', (await enviados()).length === antes + 1 && IA.calls.length - n0 === 1, `${(await enviados()).length - antes} ${IA.calls.length - n0}`);
    await c('PUT', '/api/autosend', { enabled: false });
    r = await c('POST', '/api/leads/emp-409/mensagem', {});
    check('IA: com o limite atingido, escrever na ficha também é recusado', r.s === 429 && /limite de gasto/.test(r.json.error), JSON.stringify(r.json));
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste da IA:', e);
  } finally {
    await new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
    if (fail) console.log('\n--- log do servidor (IA) ---\n' + log.slice(-3000));
  }
}

// ─── Sem a chave da IA ───────────────────────────────────────────────────────
async function testesSemChave() {
  const D = path.join(TMP, 'data-sem-chave');
  fs.mkdirSync(D, { recursive: true });
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify([lead(501)]));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
  const P = PORT + 400;
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', ANTHROPIC_API_KEY: '', ANTHROPIC_BASE_URL: IA.url },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c = async (method, p, body) => {
    const res = await fetch(`http://localhost:${P}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  try {
    await c('POST', '/api/login', { password: PASSWORD });
    const n0 = IA.calls.length;
    let r = await c('GET', '/api/config');
    check('sem chave: a tela sabe que falta a chave da IA', r.json.ia.configurada === false);
    await c('POST', '/api/whatsapp/connect', {});
    await c('POST', '/api/test/wa/pair');
    r = await c('PUT', '/api/autosend', { enabled: true });
    check('sem chave: o envio automático não liga (e diz o motivo)', r.s === 400 && /chave da IA/.test(r.json.error), JSON.stringify(r.json));
    r = await c('POST', '/api/leads/emp-501/mensagem', {});
    check('sem chave: escrever na ficha diz que falta a chave', r.s === 503 && /Falta a chave da IA/.test(r.json.error), JSON.stringify(r.json));
    check('sem chave: nenhuma chamada à IA', IA.calls.length === n0);
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste sem chave:', e);
  } finally {
    await new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
  }
}

// ─── Sites (prévias): projeto da IA, conferência, nota, link, aprovação e envio ─
// Fluxo inteiro com IA falsa (projetos de test/fixtures/sites.js), Google falso (a lista de fotos ao vivo e o
// endereço de cada foto, como a Places API nova responde), conferência rápida sem navegador (QA_FALSO; a real roda
// em test/site.js) e o endereço público passando por um proxy que dá para derrubar (link quebrado).
async function testesDaPrevia() {
  const D = path.join(TMP, 'data-previa');
  fs.mkdirSync(D, { recursive: true });
  const P = PORT + 500;
  const LOCAL = `http://localhost:${P}`;
  // As fotos de cada empresa no Google (as das fichas de teste, antes da migração: só o tamanho e os autores)
  const fotosNoGoogle = (placeId) => {
    const l = seedP.find(x => x.placeId === placeId);
    return ((l && l.photos) || []).map((p, i) => ({
      name: `places/${placeId}/photos/${i}`, widthPx: p.width, heightPx: p.height,
      authorAttributions: (p.authors || []).map(a => ({ displayName: a.name, uri: `https://maps.google.com/maps/contrib/teste-${i}` })),
      flagContentUri: `https://www.google.com/local/imagery/report/?cb_client=maps_api_places&image_key=teste-${placeId}-${i}`,
      googleMapsUri: `https://www.google.com/maps/place//data=teste-${placeId}-${i}`
    }));
  };
  const fotosPedidas = [];
  const listasPedidas = [];
  const google = http.createServer((req, res) => {
    // A lista de fotos (Place Details só com id e photos): responde com uma pequena demora, como o Google
    const l = req.url.match(/^\/places\/([\w-]+)$/);
    if (l && req.headers['x-goog-fieldmask'] === 'id,photos') {
      listasPedidas.push(l[1]);
      return setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: l[1], photos: fotosNoGoogle(l[1]) })); }, 450);
    }
    // O endereço de uma foto (skipHttpRedirect): JSON com o photoUri
    const m = req.url.match(/^\/places\/([\w-]+)\/photos\/(\d+)\/media\?maxWidthPx=(\d+)&skipHttpRedirect=true$/);
    if (!m) { res.writeHead(404); return res.end('{}'); }
    fotosPedidas.push(req.url);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ name: `places/${m[1]}/photos/${m[2]}/media`, photoUri: `https://lh3.googleusercontent.com/places/teste-${m[1]}-${m[2]}=w${m[3]}` }));
  });
  const PROXY = { quebrado: false };
  const proxy = http.createServer((req, res) => {
    if (PROXY.quebrado) { res.writeHead(502, { 'content-type': 'text/plain' }); return res.end('Bad gateway'); }
    const up = http.request({ host: '127.0.0.1', port: P, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(up);
  });
  await new Promise(r => google.listen(0, '127.0.0.1', r));
  await new Promise(r => proxy.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${proxy.address().port}`;

  const semId = ({ id, ...resto }) => resto;
  const passado = new Date(Date.now() - 3 * 86400000).toISOString();
  const futuro = new Date(Date.now() + 20 * 86400000).toISOString();
  // Textos do modelo antigo (antes do projeto da IA), como ficaram guardados nas prévias já enviadas
  const TEXTOS_ANTIGOS = {
    titulo: 'Pizza no forno a lenha, *quentinha*', subtitulo: 'Peça pelo WhatsApp e retire no balcão.', sobreTitulo: 'A casa', sobre: 'Pizzaria de bairro, com massa de longa fermentação.',
    diferenciais: [{ icone: 'estrela', titulo: 'Bem avaliada', texto: 'Clientes elogiam a massa.' }, { icone: 'conversa', titulo: 'WhatsApp', texto: 'Peça com um clique.' }, { icone: 'local', titulo: 'No bairro', texto: 'Retire no balcão.' }],
    itens: ['Calabresa', 'Margherita', 'Portuguesa', 'Quatro queijos', 'Frango', 'Chocolate'].map(nome => ({ nome, descricao: 'Sabor da casa.', categoria: 'Pizzas salgadas', icone: 'pizza', origem: 'exemplo' })),
    passos: [{ titulo: 'Escolha', texto: 'Veja o cardápio.' }, { titulo: 'Peça', texto: 'Mande pelo WhatsApp.' }, { titulo: 'Retire', texto: 'A gente avisa.' }],
    perguntas: [{ pergunta: 'Qual o horário?', resposta: 'Das 18h às 23h.' }, { pergunta: 'Tem entrega?', resposta: 'Chame no WhatsApp.' }, { pergunta: 'Onde fica?', resposta: 'Veja o mapa.' }],
    elogios: ['Massa leve'], chamadaFinal: { titulo: 'Bateu a fome?', texto: 'Chame no WhatsApp.' }
  };
  const seedP = [
    lead(601, { ...semId(fx.CLINICA), phone: phone(601), mobile: true, ratingCount: 900 }),
    lead(602, { ...semId(fx.PIZZARIA), phone: phone(602), ratingCount: 800 }),
    lead(603, { ...semId(fx.BARBEARIA), phone: phone(603), ratingCount: 700,
      photos: [0, 1, 2].map(i => ({ name: `places/teste-barba/photos/${i}`, width: 1600, height: 1200, authors: [{ name: 'Cliente Teste' }] })) }),
    lead(606, { name: 'Pizzaria Seis', segment: 'pizzaria', ratingCount: 300 }),
    lead(607, { name: 'Pizzaria Sete', segment: 'pizzaria', ratingCount: 200 }),
    lead(608, { name: 'Pizzaria Oito', segment: 'pizzaria', ratingCount: 100 }),
    lead(604, { name: 'Prévia Vencida', segment: 'pizzaria', ratingCount: 10, autoSkip: true,
      previa: { slug: 'previa-vencida-abc123', criadaEm: passado, expiraEm: passado, textos: TEXTOS_ANTIGOS, fotos: [], contato: { nome: 'Ana', wa: '5531911112222' } } }),
    lead(605, { name: 'Prévia Antiga', segment: 'pizzaria', ratingCount: 10, autoSkip: true,
      previa: { slug: 'previa-antiga-def456', criadaEm: passado, expiraEm: futuro, textos: TEXTOS_ANTIGOS, fotos: [], contato: { nome: 'Ana', wa: '5531911112222' } } }),
    // O sistema reiniciou no meio da montagem: antes do site existir, e com a página já começada
    lead(609, { name: 'Montagem Interrompida', segment: 'pizzaria', ratingCount: 10, autoSkip: true, montagem: { inicio: passado, motivo: 'envio' } }),
    lead(610, { name: 'Página Interrompida', segment: 'pizzaria', ratingCount: 10, autoSkip: true, montagem: { inicio: passado, motivo: 'envio' },
      previa: { slug: 'pagina-interrompida-a1b2c3', situacao: 'montando', criadaEm: passado, expiraEm: futuro, textos: TEXTOS_ANTIGOS, fotos: [], contato: { nome: 'Ana', wa: '5531911112222' } } }),
    // A API recusa o schema (gramática grande demais): o pedido segue sem ele
    lead(611, { name: 'Pizzaria Formato Um', segment: 'pizzaria', ratingCount: 10, autoSkip: true }),
    lead(612, { name: 'Pizzaria Formato Dois', segment: 'pizzaria', ratingCount: 10, autoSkip: true })
  ];
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify(seedP));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', QA_FALSO: '1',
      ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url, PREVIA_URL: BASE, GOOGLE_PLACES_API_KEY: 'chave-google-falsa-123', PLACES_BASE_URL: `http://127.0.0.1:${google.address().port}` },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = ''; app.stdout.on('data', d => { log += d; }); app.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`${LOCAL}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c = async (method, p, body) => {
    const res = await fetch(`${LOCAL}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  // Como a empresa abre: pelo endereço público (proxy), sem login
  const publico = async (p, comLogin = false) => {
    const res = await fetch(`${BASE}${p}`, { headers: comLogin ? { Cookie: ck } : {} });
    return { s: res.status, text: await res.text(), type: res.headers.get('content-type') || '', robots: res.headers.get('x-robots-tag') || '',
      csp: res.headers.get('content-security-policy') || '', encoding: res.headers.get('content-encoding') || '' };
  };
  const fichaDe = async (id) => (await c('GET', `/api/leads/${id}`)).json;
  const enviados = async () => (await c('GET', '/api/test/wa/sent')).json;
  const esperar = async (cond, ms = 8000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await cond()) return true; await sleep(40); } return false; };
  const etapasVistas = new Set();
  const esperarSite = async (id, ms = 60000) => {
    const fim = Date.now() + ms;
    while (Date.now() < fim) {
      const f = await fichaDe(id);
      if (f.previa.etapa) etapasVistas.add(f.previa.etapa.id);
      if (!f.previa.montando) return f;
      await sleep(40);
    }
    return fichaDe(id);
  };
  const imagensDo = (body) => (Array.isArray(body.messages[0].content) ? body.messages[0].content : []).filter(b => b.type === 'image');

  try {
    await c('POST', '/api/login', { password: PASSWORD });
    let r = await c('GET', '/api/config');
    check('site: endereço público, IA dos sites Opus 5.5, 20 sites por dia e aprovação ligada', r.json.previa.configurada === true && r.json.previa.base === BASE &&
      r.json.settings.iaModeloSite === 'claude-opus-5-5' && r.json.settings.sitesPorDia === 20 && r.json.previa.sitesPorDiaMax === 200 && r.json.settings.aprovarAntes === true,
    JSON.stringify({ p: r.json.previa, s: { m: r.json.settings.iaModeloSite, d: r.json.settings.sitesPorDia, a: r.json.settings.aprovarAntes } }));
    let f9 = await fichaDe('emp-609');
    check('reinício no meio: a empresa sem site mostra "interrompida", com o motivo', !f9.montagem && !f9.previa.existe && f9.previa.falha && f9.previa.falha.tipo === 'interrompida' &&
      /sistema reiniciou/.test(f9.previa.falha.motivo) && f9.previa.falha.inicio === passado, JSON.stringify({ m: f9.montagem, p: f9.previa }));
    f9 = await fichaDe('emp-610');
    check('reinício no meio: com a página começada, o site fica com erro (sem aviso repetido)', !f9.montagem && f9.previa.existe && !f9.previa.falha && /interrompida/.test(f9.previa.aviso),
      JSON.stringify({ m: f9.montagem, falha: f9.previa.falha, aviso: f9.previa.aviso }));
    r = await c('PUT', '/api/settings', { sitesPorDia: 0 });
    check('site: sites por dia fora de 1 a 200 é recusado', r.s === 400 && /1 a 200/.test(r.json.error), JSON.stringify(r.json));
    r = await c('PUT', '/api/settings', { iaModeloSite: 'gpt-4' });
    check('site: modelo desconhecido para a IA dos sites é recusado', r.s === 400, r.s);

    // Prévias antigas: continuam no mesmo link, com o visual novo, sem gastar IA
    let n0 = IA.calls.length;
    let pg = await publico('/p/previa-antiga-def456');
    check('site antigo: continua abrindo no mesmo link, com o visual novo e em modo demonstração', pg.s === 200 && pg.text.includes('/p/arquivos/v2/site.css') &&
      /data-modo="demo"/.test(pg.text) && /Pizza no forno a lenha/.test(pg.text) && !pg.text.includes(`wa.me/55${phone(605)}`), pg.text.slice(0, 300));
    check('site antigo: sem avaliação e sem o horário nas perguntas (a página limpa na hora de montar)', !/Bem avaliada|elogi|Massa leve|Das 18h às 23h|Qual o horário|avaliações/i.test(pg.text) &&
      /Peça com um clique\./.test(pg.text) && /Tem entrega\?/.test(pg.text), (pg.text.match(/.{0,60}(Bem avaliada|elogi|Massa leve|Das 18h|avaliações).{0,60}/i) || [''])[0]);
    check('site antigo: aparece na ficha como modelo antigo', (await fichaDe('emp-605')).previa.situacao === 'antiga');
    pg = await publico('/p/previa-vencida-abc123');
    check('site vencido: "esta demonstração expirou" (410), com o contato da GBL', pg.s === 410 && /Esta demonstração expirou/.test(pg.text) && pg.text.includes('wa.me/5531911112222'), pg.text.slice(0, 300));
    check('link desconhecido: 404', (await publico('/p/nao-existe-zzzzzz')).s === 404 && (await publico('/p/..%2F..%2Fetc')).s === 404);
    check('sites antigos: nenhuma chamada à IA', IA.calls.length === n0);

    // 1. Clínica com 5 fotos: projeto, conferência, nota 9, publicação, link validado e mensagem
    n0 = IA.calls.length;
    IA.notas.push(9);
    r = await c('POST', '/api/leads/emp-601/previa', {});
    check('site: montar responde na hora; a tela acompanha a etapa', r.s === 200 && r.json.previa.montando === true && r.json.previa.etapa && r.json.previa.etapa.texto, JSON.stringify(r.json.previa));
    let f = await esperarSite('emp-601');
    const pv1 = f.previa;
    const slug1 = String(pv1.url || '').split('/p/')[1] || '';
    const ch1 = IA.calls.slice(n0);
    check('site: chamadas na ordem: projeto, revisão com nota e mensagem com o link', ch1.map(x => x.tipo).join() === 'projeto,revisao,mensagem', ch1.map(x => x.tipo).join());
    const proj1 = ch1.find(x => x.tipo === 'projeto');
    check('site: a IA dos sites (Opus 5.5) recebe a ficha e os dados das fotos do Google (só as 3 da própria clínica), em streaming', proj1 && proj1.body.model === 'claude-opus-5-5' && proj1.body.stream === true &&
      proj1.body.max_tokens === 32000 && /<ficha>/.test(textoDo(proj1.body)) && /Fotos da empresa no Google \(3\): Foto 1 \(publicada pela empresa, deitada, 1600x1200 px\); Foto 2 \(publicada pela empresa, em pé, 1600x2000 px\); Foto 3 \(publicada pela empresa/.test(textoDo(proj1.body)) &&
      /Você não vê estas fotos/.test(textoDo(proj1.body)) && !/Foto 4|publicada por cliente/.test(textoDo(proj1.body)) &&
      proj1.body.output_config.format.type === 'json_schema' && !JSON.stringify(proj1.body.output_config.format.schema).includes('"enum"') &&
      proj1.body.output_config.effort === 'medium' && proj1.body.system[0].cache_control.ttl === '1h',
    JSON.stringify(proj1 ? { ...proj1.body, messages: undefined, system: undefined } : null));
    check('site: nenhuma foto do Google vai para a IA (regra do Google)', ch1.every(x => imagensDo(x.body).length === 0) && !ch1.some(x => /googleusercontent|photos\/\d/.test(JSON.stringify(x.body))),
      ch1.map(x => imagensDo(x.body).length).join());
    check('site: a montagem pede só a lista de fotos ao Google (sem custo) e nenhuma foto', fotosPedidas.length === 0 && listasPedidas.includes('p601'), JSON.stringify({ fotosPedidas, listasPedidas }));
    const rev1 = ch1.find(x => x.tipo === 'revisao');
    check('site: a revisão recebe a ficha, o projeto e as medições do navegador', rev1 && /<ficha>/.test(textoDo(rev1.body)) && /<projeto>/.test(textoDo(rev1.body)) && /<medicoes>/.test(textoDo(rev1.body)) && rev1.body.stream === true, rev1 ? textoDo(rev1.body).slice(0, 200) : '');
    check('site: nota 9 em tudo → publicado, com o link validado', pv1.situacao === 'publicada' && pv1.qualidade.media === 9 && pv1.qualidade.minima === 9 &&
      pv1.qualidade.notas.length === 10 && pv1.qualidade.notas.every(n => n.nome && n.nota === 9) && pv1.validadaEm && pv1.pronta === true && !pv1.linkErro, JSON.stringify(pv1).slice(0, 500));
    // Padrão de qualidade: 9 em tudo não basta para sair sozinho (média 9, precisa de 9,5); o resto da liberação passa
    // (testes de uso, as 5 larguras, link, sem erro, sem informação inventada, demonstração identificada)
    check('padrão 9,5: com 9 em tudo, o status é "Aguardando revisão manual" e só a média falha, com o motivo', pv1.status === 'revisao_manual' && pv1.statusTexto === 'Aguardando revisão manual' &&
      pv1.liberacao && pv1.liberacao.ok === false && pv1.liberacao.itens.length === 9 && pv1.liberacao.falhas.map(x => x.id).join() === 'media' &&
      /Média 9 \(precisa de 9,5\)/.test(pv1.liberacao.falhas[0].motivo) && pv1.metaMedia === 9.5, JSON.stringify({ st: pv1.status, lib: pv1.liberacao }));
    check('padrão 9,5: o histórico do site registra a liberação', pv1.historico.some(h => h.tipo === 'liberacao' && /^Aguardando revisão manual\. Média 9/.test(h.detalhe)), JSON.stringify(pv1.historico.slice(-3)));
    check('site: link próprio, difícil de adivinhar, no endereço público', /^clinica-sorriso-leve-[a-z0-9]{6}$/.test(slug1) && pv1.url === `${BASE}/p/${slug1}`, pv1.url);
    // Odontologia (motor de direção criativa): a combinação mostra a estrutura do site, e a ficha, a direção criativa da IA
    check('site: estratégia da IA na ficha (dor, ação, oportunidades) e a combinação visual com a estrutura do site', pv1.analise && pv1.analise.acao === 'agendamento' && pv1.analise.oportunidades.length === 2 &&
      /estrutura: abertura [^·]+ · /.test(pv1.combinacao) && pv1.fotos === 3 && pv1.origem === 'ia', JSON.stringify({ a: pv1.analise, c: pv1.combinacao, f: pv1.fotos }));
    check('consultório (motor novo): a ficha mostra a direção criativa da IA (a primeira da lista curta, o conceito, as fontes, a primeira dobra e a ordem das seções)',
      pv1.criativo && pv1.criativo.origem === 'ia' && pv1.criativo.conceito === 'Cuidado perto de casa' && pv1.criativo.direcao && pv1.criativo.fontes && pv1.criativo.primeiraDobra &&
      pv1.criativo.ordem.length >= 6 && pv1.criativo.paleta.cores.length >= 3, JSON.stringify(pv1.criativo));
    check('site: o custo da IA fica guardado no site', pv1.custo > 0, pv1.custo);
    const tipos1 = pv1.historico.map(h => h.tipo);
    check('site: histórico (criado, conferido, nota, publicado, link validado, mensagem)', ['criado', 'conferido', 'nota', 'publicado', 'link', 'mensagem'].every(t => tipos1.includes(t)), tipos1.join());
    const est1 = pv1.historico.filter(h => h.tipo === 'estrutura'); // o histórico da ficha vem do mais novo ao mais velho
    check('consultório (motor novo): a direção criativa e o plano ficam no histórico, logo depois de "criado" (a direção, a lista curta, o plano e a estrutura que ficou)',
      est1.length === 2 && tipos1.indexOf('criado') - tipos1.indexOf('estrutura') === 2 && /^Direção criativa: [^.]+ — Cuidado perto de casa\. Lista curta: [a-z]+(?:, [a-z]+){2,3}\./.test(est1[1].detalhe) &&
      /^Plano: [a-z_]+ [a-z_]+(?: > [a-z_]+ [a-z_]+){5,}\. Estrutura: abertura /.test(est1[0].detalhe), est1.length ? est1.map(h => h.detalhe).join(' | ') : tipos1.join());
    check('site: a tela mostrou as etapas', etapasVistas.size >= 1, [...etapasVistas].join());
    const msg1 = f.mensagemIA.texto || '';
    check('site: a mensagem já vem com o link, numa linha própria', msg1.split('\n').some(l => l.trim() === pv1.url) && !msg1.includes('[['), msg1);
    const pedMsg = ch1[2] ? String(ch1[2].body.messages[0].content) : '';
    check('consultório: o pedido da mensagem é o de 2 links do consultório (🦷, pacientes, nada de barbearia)', /JÁ ESTÁ PRONTA/.test(pedMsg) &&
      pedMsg.includes(`${regras.ROTULO_SITE_OD}\n${regras.TOKEN_LINK}`) && pedMsg.includes(`${regras.ROTULO_PAINEL}\n${regras.TOKEN_PAINEL}`) &&
      /os pacientes escolhem o atendimento, o dia e o horário/.test(pedMsg) && !/barbearia|💈/i.test(pedMsg), pedMsg.slice(-900));
    {
      const linhas = msg1.split('\n').map(x => x.trim());
      const iSite = linhas.indexOf(pv1.url);
      const iPainel = linhas.indexOf(`${pv1.url}/painel`);
      check('consultório: a mensagem leva os 2 links (site e painel), cada um sozinho na linha, o do site primeiro', pv1.urlPainel === `${pv1.url}/painel` && iSite > 0 && iPainel > iSite &&
        linhas[iSite - 1] === '🦷 Site e agendamento:' && linhas[iPainel - 1] === '📅 Painel de gerenciamento:' && msg1.trim().endsWith('?'), msg1);
    }
    check('site: ainda não aprovado', f.aprovada === false && pv1.aprovada === false);

    // Página pública (como a empresa abre)
    pg = await publico(`/p/${slug1}`);
    check('página: abre sem login, em modo demonstração, com a faixa discreta da GBL', pg.s === 200 && /data-modo="demo"/.test(pg.text) && pg.text.includes(`data-previa="${slug1}"`) &&
      pg.text.includes('class="gbl"') && /Demonstração não oficial/.test(pg.text) && /Sorriso Leve/.test(pg.text), pg.text.slice(0, 300));
    check('página: nenhum WhatsApp nem telefone da empresa (os botões abrem a demonstração)', !pg.text.includes(`wa.me/55${phone(601)}`) && !pg.text.includes('href="tel:') && /data-demo="whatsapp"/.test(pg.text));
    check('página: fora do Google (meta e cabeçalho noindex, nofollow, noarchive)', /<meta name="robots" content="noindex/.test(pg.text) && pg.robots === 'noindex, nofollow, noarchive', pg.robots);
    const rb = await publico('/robots.txt');
    check('robots.txt válido: painel fechado, sites de demonstração lidos só para verem o noindex, fotos do Google fechadas', rb.s === 200 && /text\/plain/.test(rb.type) &&
      /User-agent: \*\nDisallow: \/p\/\*\/foto\/\nAllow: \/p\/\nDisallow: \/\n/.test(rb.text), rb.text.slice(0, 120));
    const scripts = pg.text.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || [];
    // Odontologia: o script de todos os sites e o dela (janelas "Saiba mais" e o selo "Aberto agora"); com fotos do
    // Google, o bloco de dados do crédito (não executa) e o script do crédito
    check('página: só os scripts do próprio sistema, sem nada em linha (CSP)', scripts.length === 4 && scripts[0] === '<script src="/p/arquivos/v2/site.js" defer></script>' &&
      /^<script src="\/p\/arquivos\/v2\/odontologia\.js\?v=[0-9a-f]+" defer><\/script>$/.test(scripts[1]) &&
      /^<script type="application\/json" id="gbl-google-fotos">\{"v":1,"f":\{/.test(scripts[2]) && scripts[3] === '<script src="/p/arquivos/google-credito.js" defer></script>' &&
      /script-src 'self'/.test(pg.csp) && /style-src 'self'/.test(pg.csp) && /img-src 'self' data: https:\/\/\*\.googleusercontent\.com;/.test(pg.csp) && !/ style="/.test(pg.text) && !/ on[a-z]+="/.test(pg.text),
    JSON.stringify(scripts.map(x => x.slice(0, 120))));
    {
      // O crédito de cada foto do Google, ao vivo: quem publicou (com o link do perfil) e o link para denunciar a foto
      const dados = JSON.parse((scripts[2] || '').replace(/^<script[^>]*>|<\/script>$/g, '') || '{}');
      const f0 = dados.f && dados.f['0'];
      check('página: o crédito das fotos do Google vem ao vivo (autor com link, denunciar) e nada da conferência', f0 && f0.a[0][0] === 'Clínica Sorriso Leve' && /^https:\/\/maps\.google\.com\/maps\/contrib\//.test(f0.a[0][1]) &&
        /^https:\/\/www\.google\.com\/local\/imagery\/report\//.test(f0.d) && Object.keys(dados.f).length === 3 && pg.text.includes('<link rel="stylesheet" href="/p/arquivos/google-credito.css">') &&
        !pg.text.includes('Autor da foto'), JSON.stringify(dados).slice(0, 300));
    }
    check('página: compactada (gzip)', pg.encoding === 'gzip', pg.encoding);
    const arquivosPg = [...new Set([...pg.text.matchAll(/(?:href|src)="(\/p\/[^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')))];
    // As fotos do Google: o navegador vai direto à foto no Google (302, sem seguir aqui)
    const respostas = await Promise.all(arquivosPg.map(async a => [a, (await fetch(`${BASE}${a}`, { headers: { Cookie: ck }, redirect: 'manual' })).status]));
    check('página: estilo, script, fontes, ícone e fotos respondem', respostas.length >= 5 && respostas.every(([a, st]) => st === (/\/foto\/\d+\/\d+$/.test(a) ? 302 : 200)) &&
      [`/p/${slug1}/estilo.css`, `/p/${slug1}/icone.svg`].every(a => arquivosPg.includes(a)) && arquivosPg.some(a => /^\/p\/arquivos\/v2\/criativo\.css(?:\?v=[0-9a-f]+)?$/.test(a)) &&
      !arquivosPg.some(a => /^\/p\/arquivos\/v2\/(?:site|odontologia)\.css/.test(a)) && arquivosPg.some(a => /\/foto\/\d+\/\d+$/.test(a)), JSON.stringify(respostas));
    const pedidasAntesDaFoto = fotosPedidas.length;
    const foto = await fetch(`${BASE}/p/${slug1}/foto/0/480`, { redirect: 'manual' });
    check('página: fotos em 480, 800 e 1200 px, e só as do site', foto.status === 302 && (await publico(`/p/${slug1}/foto/9/480`)).s === 404 &&
      (await publico(`/p/${slug1}/foto/abc/480`)).s === 404 && /srcset="[^"]*480w[^"]*800w[^"]*1200w/.test(pg.text));
    check('foto do Google: o navegador vai direto à foto no Google (sem a chave, cache curto só no navegador, sem referência)',
      /^https:\/\/lh3\.googleusercontent\.com\/places\/teste-p601-0=w480$/.test(foto.headers.get('location') || '') && !/chave-google-falsa/.test(foto.headers.get('location') || '') &&
      /^private, max-age=\d+$/.test(foto.headers.get('cache-control') || '') && foto.headers.get('referrer-policy') === 'no-referrer' && fotosPedidas.length === pedidasAntesDaFoto + 1,
    JSON.stringify({ l: foto.headers.get('location'), c: foto.headers.get('cache-control'), n: fotosPedidas.length - pedidasAntesDaFoto }));
    {
      // (a conferência do sistema, com blocos neutros no lugar das fotos, fica em test/fotos-google.js)
      const antes = fotosPedidas.length;
      const robo = await fetch(`${BASE}/p/${slug1}/foto/0/480`, { headers: { 'User-Agent': 'WhatsApp/2.23.20.0 A' }, redirect: 'manual' });
      const busca = await fetch(`${BASE}/p/${slug1}/foto/1/800`, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }, redirect: 'manual' });
      check('foto do Google para robôs (WhatsApp, buscadores): 404, sem pedir nada ao Google', robo.status === 404 && busca.status === 404 && fotosPedidas.length === antes, `${robo.status} ${busca.status}`);
    }
    const ic = await publico(`/p/${slug1}/icone.svg`);
    check('página: ícone na aba do navegador', ic.s === 200 && /image\/svg\+xml/.test(ic.type) && ic.text.startsWith('<svg'), ic.type);
    check('abertura: a conferência e a validação do link não contam', (await fichaDe('emp-601')).previa.aberturas === 0);
    check('abertura: você abrindo (com login) não conta', (await publico(`/p/${slug1}/estilo.css`, true)).s === 200 && (await fichaDe('emp-601')).previa.aberturas === 0);
    await publico(`/p/${slug1}/estilo.css`);
    f = await fichaDe('emp-601');
    check('abertura: a empresa abrindo conta, com a data', f.previa.aberturas === 1 && f.previa.ultimaAberturaEm, JSON.stringify({ a: f.previa.aberturas }));
    r = await c('GET', '/api/leads?pageSize=50');
    check('abertura: a lista mostra que abriu', r.json.items.find(l => l.id === 'emp-601').previaAberturas === 1);
    check('capturas: só com login', (await fetch(`${LOCAL}/api/leads/emp-601/previa/captura/celular-topo.jpg`)).status === 401 &&
      (await fetch(`${LOCAL}/api/leads/emp-601/previa/captura/..%2F..%2Fleads.json`, { headers: { Cookie: ck } })).status === 404);

    // 2. Pizzaria sem fotos: nota 7 → a IA refaz sabendo os problemas → nota 9
    n0 = IA.calls.length;
    IA.notas.push(7, 9);
    await c('POST', '/api/leads/emp-602/previa', {});
    f = await esperarSite('emp-602');
    const ch2 = IA.calls.slice(n0);
    check('melhoria: nota 7 → a IA refaz o projeto → nova conferência → nota 9 → publicado', ch2.map(x => x.tipo).join() === 'projeto,revisao,projeto,revisao,mensagem' &&
      f.previa.situacao === 'publicada' && f.previa.qualidade.rodadas === 2 && f.previa.qualidade.minima === 9, `${ch2.map(x => x.tipo).join()} ${f.previa.situacao}`);
    const pedMsg2 = ch2[4] ? String(ch2[4].body.messages[0].content) : '';
    // A pizzaria do motor novo tem os pedidos online: a mensagem leva os 2 links (o site com o pedido e o painel de pedidos)
    check('site: a mensagem da pizzaria com os pedidos online pede os 2 links (o site com o pedido online e o painel de pedidos)', /JÁ ESTÁ PRONTA/.test(pedMsg2) && /pedido online/.test(pedMsg2) &&
      pedMsg2.includes(regras.ROTULO_SITE_PZ) && pedMsg2.includes(regras.ROTULO_PAINEL_PZ) && pedMsg2.includes(regras.TOKEN_PAINEL) && !/barbearia/i.test(pedMsg2), pedMsg2.slice(-700));
    const refazer = ch2[2] ? textoDo(ch2[2].body) : '';
    // A pizzaria é do motor de direção criativa: a melhoria leva o resumo da direção e os textos (não o projeto inteiro)
    check('melhoria: o pedido leva a direção e os textos anteriores, os problemas e a correção pedida', /<direcao_anterior>/.test(refazer) && /<textos_anteriores>/.test(refazer) &&
      !/<projeto_anterior>/.test(refazer) && /pouco contraste/.test(refazer) && /Escurecer a foto/.test(refazer), refazer.slice(-500));
    check('melhoria: sem fotos, abertura tipográfica e nenhuma imagem para a IA', /abertura tipografica/.test(f.previa.combinacao) && imagensDo(ch2[0].body).length === 0 && f.previa.fotos === 0, f.previa.combinacao);
    check('melhoria: o histórico registra a melhoria', f.previa.historico.some(h => h.tipo === 'melhorado'));

    // 3. "Escrever um exemplo": monta o site da próxima da fila e ele vai para Aprovar
    await c('PUT', '/api/autosend', { segments: ['barbearia'] });
    r = await c('POST', '/api/ia/exemplo', {});
    check('exemplo: começa o site da próxima da fila, sem esperar (a tela manda para Aprovar)', r.s === 200 && r.json.montando === true && r.json.empresa.id === 'emp-603' && r.json.etapa && r.json.etapa.texto, JSON.stringify(r.json));
    f = await esperarSite('emp-603');
    const url3 = f.previa.url;
    check('exemplo: site pronto, com as 3 fotos, e a mensagem com o link', f.previa.situacao === 'publicada' && f.previa.fotos === 3 && (f.mensagemIA.texto || '').includes(url3) && /abertura [a-z]+, seções /.test(f.previa.combinacao), JSON.stringify({ s: f.previa.situacao, c: f.previa.combinacao }));
    // Barbearia (motor de direção criativa): a ficha mostra a direção da IA, com os serviços e a equipe na ordem das seções
    check('barbearia (motor novo): a ficha mostra a direção criativa da IA (a primeira da lista curta, o conceito, as fontes, a primeira dobra e a ordem das seções, com os serviços e a equipe)',
      f.previa.criativo && f.previa.criativo.origem === 'ia' && f.previa.criativo.conceito === 'Cuidado perto de casa' && f.previa.criativo.direcao && f.previa.criativo.fontes && f.previa.criativo.primeiraDobra &&
      f.previa.criativo.ordem.length >= 6 && f.previa.criativo.ordem.some(o => /^serviços /.test(o)) && f.previa.criativo.ordem.some(o => /^equipe /.test(o)), JSON.stringify(f.previa.criativo));
    {
      const linhas = String(f.mensagemIA.texto || '').split('\n').map(x => x.trim());
      check('barbearia: a mensagem leva os 2 links (site e painel), cada um sozinho na linha, o do site primeiro', f.previa.urlPainel === `${url3}/painel` &&
        linhas.includes(url3) && linhas.includes(`${url3}/painel`) && linhas.indexOf(url3) < linhas.indexOf(`${url3}/painel`) &&
        linhas[linhas.indexOf(url3) - 1] === '💈 Site e agendamento:' && linhas[linhas.indexOf(`${url3}/painel`) - 1] === '📅 Painel de gerenciamento:' &&
        !/\[\[LINK_/.test(f.mensagemIA.texto) && f.mensagemIA.texto.trim().endsWith('?'), f.mensagemIA.texto);
      // O painel conta à parte (é o segundo link): a validação, você (com login), o agendamento e quem não tem painel não contam
      const slugB = url3.split('/p/')[1];
      check('painel: a validação do link não conta como abertura do painel', f.previa.aberturasPainel === 0, JSON.stringify({ p: f.previa.aberturasPainel }));
      const slugP = String((await fichaDe('emp-602')).previa.url || '').split('/p/')[1];
      await publico(`/p/${slugB}/tema.css?pg=painel`, true);
      await publico(`/p/${slugB}/tema.css`);
      await publico(`/p/${slugP}/tema.css?pg=painel`);
      let fb = await fichaDe('emp-603');
      const fp = await fichaDe('emp-602');
      // A pizzaria com os pedidos online também tem painel (o de pedidos), e a abertura dele conta
      check('painel: você abrindo (com login) e o agendamento não contam; o painel de pedidos da pizzaria conta', fb.previa.aberturasPainel === 0 && fp.previa.aberturasPainel === 1 && /\/painel$/.test(fp.previa.urlPainel || ''),
        JSON.stringify({ b: fb.previa.aberturasPainel, p: fp.previa.aberturasPainel, u: fp.previa.urlPainel }));
      await publico(`/p/${slug1}/tema.css?pg=painel`);
      const fo = await fichaDe('emp-601');
      check('painel: o consultório também tem painel, e a abertura dele conta', fo.previa.urlPainel === `${pv1.url}/painel` && fo.previa.aberturasPainel === 1,
        JSON.stringify({ o: fo.previa.aberturasPainel, u: fo.previa.urlPainel }));
      const antes = fb.previa.aberturas;
      const css = await publico(`/p/${slugB}/tema.css?pg=painel`);
      fb = await fichaDe('emp-603');
      check('painel: a empresa abrindo o painel conta à parte, sem contar como abertura do site', css.s === 200 && /text\/css/.test(css.type) && fb.previa.aberturasPainel === 1 &&
        fb.previa.ultimaAberturaPainelEm && fb.previa.aberturas === antes, JSON.stringify({ p: fb.previa.aberturasPainel, s: fb.previa.aberturas, antes }));
    }
    let ap = (await c('GET', '/api/aprovar')).json;
    check('Aprovar: os 3 sites esperam a sua aprovação, com nota, link, mensagem e estratégia', ap.aguardando.length === 3 && ap.aguardando.every(x => x.previa.qualidade && x.previaUrl && x.message && x.previa.analise) &&
      ap.aprovarAntes === true && ap.sitesHoje === 3, JSON.stringify(ap).slice(0, 400));
    await c('PUT', '/api/autosend', { segments: [] });

    // Limite de sites novos por dia
    await c('PUT', '/api/settings', { sitesPorDia: 3 });
    r = await c('POST', '/api/leads/emp-606/previa', {});
    check('limite do dia: o 4º site do dia espera, com o motivo', r.s === 429 && /limite de 3 sites/.test(r.json.error), JSON.stringify(r.json));
    await c('PUT', '/api/autosend', { segments: ['pizzaria'], cities: ['Joinville'] }); // só as pizzarias ainda sem site
    r = await c('POST', '/api/ia/exemplo', {});
    check('limite do dia: o exemplo também avisa', r.s === 429 && /limite de 3 sites/.test(r.json.error), JSON.stringify(r.json));
    await c('PUT', '/api/autosend', { segments: [], cities: [] });
    await c('PUT', '/api/settings', { sitesPorDia: 20 });

    // Não deu para montar: o motivo aparece em Aprovar e na ficha, com Tentar de novo
    const hojeAntes = (await c('GET', '/api/aprovar')).json.sitesHoje;
    IA.queue.push({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'pedido inválido (teste)' } } });
    await c('POST', '/api/leads/emp-606/previa', {});
    f = await esperarSite('emp-606');
    ap = (await c('GET', '/api/aprovar')).json;
    check('falha: sem site, a ficha mostra o motivo legível e a etapa', !f.previa.existe && f.previa.falha && f.previa.falha.motivo === 'A IA recusou o pedido: pedido inválido (teste)' &&
      f.previa.falha.etapa === 'projeto' && f.previa.falha.inicio, JSON.stringify(f.previa));
    check('falha: aparece em Aprovar (e conta no aviso da aba), sem contar no limite do dia', ap.falhas.some(x => x.id === 'emp-606' && x.previa.falha) && !ap.aguardando.some(x => x.id === 'emp-606') &&
      ap.sitesHoje === hojeAntes && (await c('GET', '/api/autosend')).json.aprovar.falhas >= 1, JSON.stringify({ falhas: ap.falhas.map(x => x.id), hoje: [hojeAntes, ap.sitesHoje] }));
    // "Preparar a próxima" passa a que falhou (ela tem o próprio Tentar de novo): sem outra, avisa
    for (const id of ['emp-607', 'emp-608']) await c('PATCH', `/api/leads/${id}`, { notes: 'fora da fila neste teste' });
    r = await c('POST', '/api/aprovar/preparar', {});
    check('falha: "Preparar a próxima" não repete a que falhou e diz o que fazer', r.s === 409 && /não deram para montar/.test(r.json.error) && /Tentar de novo/.test(r.json.error), JSON.stringify(r.json).slice(0, 300));
    for (const id of ['emp-607', 'emp-608']) await c('PATCH', `/api/leads/${id}`, { notes: '' });
    r = await c('POST', '/api/leads/emp-606/previa', {});
    f = await esperarSite('emp-606');
    ap = (await c('GET', '/api/aprovar')).json;
    check('falha: Tentar de novo monta o site e a falha some', f.previa.existe && f.previa.situacao === 'publicada' && !f.previa.falha && !ap.falhas.some(x => x.id === 'emp-606') &&
      ap.aguardando.some(x => x.id === 'emp-606') && ap.sitesHoje === hojeAntes + 1, JSON.stringify({ s: f.previa.situacao, falha: f.previa.falha, hoje: ap.sitesHoje }));

    // 4. Robô com a aprovação ligada: prepara até 5 sites no padrão à frente e não envia nada sozinho. Os que não chegaram
    // ao padrão (emp-601 e emp-602, com 9: "Aguardando revisão manual") ficam separados, sem ocupar vaga, e as empresas
    // seguintes ganham site (a fila acaba antes das 5: são 6 empresas, 2 separadas)
    await c('POST', '/api/whatsapp/connect', {});
    await c('POST', '/api/test/wa/pair');
    r = await c('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 60, dailyLimit: 500, enabled: true });
    check('robô: liga', r.s === 200 && r.json.config.enabled === true, JSON.stringify(r.json.error || ''));
    await esperar(async () => { const a = (await c('GET', '/api/aprovar')).json; return a.aguardando.length >= 4 && a.separados.length >= 2 && !a.montando.length; }, 30000);
    await sleep(400);
    ap = (await c('GET', '/api/aprovar')).json;
    let st = (await c('GET', '/api/autosend')).json;
    const semSite = seedP.filter(l => /^emp-60[1-8]$/.test(l.id) && !['emp-604', 'emp-605'].includes(l.id)).map(l => l.id);
    const fichas = await Promise.all(semSite.map(fichaDe));
    check('robô: prepara os sites no padrão à frente (site, nota e mensagem); os abaixo do padrão ficam separados e as empresas seguintes ganham site',
      ap.aguardando.map(x => x.id).sort().join() === 'emp-603,emp-606,emp-607,emp-608' && ap.separados.map(x => x.id).sort().join() === 'emp-601,emp-602' &&
      ap.montando.length === 0 && fichas.every(x => x.previa.existe),
      JSON.stringify({ ag: ap.aguardando.map(x => x.id), sep: ap.separados.map(x => x.id), sem: fichas.filter(x => !x.previa.existe).map(x => x.id) }));
    check('robô: sem a sua aprovação, nada sai', (await enviados()).length === 0 && st.status.state === 'aguardando_aprovacao' && /4 empresas esperam a sua aprovação/.test(st.status.message) &&
      /2 sites não chegaram ao padrão e ficaram separados/.test(st.status.message), JSON.stringify(st.status));
    check('robô: o contador da aba Aprovar', st.aprovar.aguardando === 4 && st.aprovar.separados === 2 && st.aprovar.aprovadas === 0, JSON.stringify(st.aprovar));
    check('robô: a fila mostra o site, se pode sair e os separados', st.next.filter(x => x.preparada).length === 6 && st.next.every(x => x.podeEnviar === false) &&
      st.next.filter(x => x.separado).map(x => x.id).sort().join() === 'emp-601,emp-602', JSON.stringify(st.next.map(x => [x.id, x.preparada, x.podeEnviar, x.separado])));

    // Aprovar (vale também para um separado): a mensagem editada precisa do link; a aprovada sai
    f = await fichaDe('emp-602');
    const semLink = f.mensagemIA.texto.split('\n').filter(l => l.trim() !== f.previa.url).join('\n');
    r = await c('POST', '/api/leads/emp-602/aprovar', { mensagem: semLink });
    check('aprovar: mensagem editada sem o link do site é recusada', r.s === 400 && /link do site/.test(r.json.error), JSON.stringify(r.json));
    r = await c('POST', '/api/leads/emp-602/aprovar', { mensagem: f.mensagemIA.texto.replace(/O que (?:acharam|você achou|vocês acharam)\?\s*$/, 'O que vocês acharam do site?') });
    check('aprovar: aprovado com a sua edição', r.s === 200 && r.json.aprovada === true && r.json.mensagemIA.editada === true, JSON.stringify(r.json.error || r.json.mensagemIA));
    await esperar(async () => (await enviados()).length >= 1, 5000);
    await sleep(300);
    let env = await enviados();
    check('robô: só a aprovada sai, com o link do site dela e a sua edição', env.length === 1 && env[0].phone === phone(602) && env[0].text.includes(f.previa.url) &&
      /O que vocês acharam do site\?/.test(env[0].text) && !env[0].text.includes('[['), JSON.stringify(env));
    // A prévia do link vai pronta, sem miniatura: o WhatsApp não busca a página nem a foto (que pode ser do Google)
    {
      const lp = env[0] && env[0].linkPreview;
      check('WhatsApp: a prévia do link é feita pelo sistema (título e descrição da página), sem miniatura', lp && lp['matched-text'] === f.previa.url && lp['canonical-url'] === f.previa.url &&
        /^Demonstração do site — /.test(lp.title) && lp.description.length > 10 && !('jpegThumbnail' in lp) && !('highQualityThumbnail' in lp) && !('originalThumbnailUrl' in lp), JSON.stringify(lp));
    }
    f = await fichaDe('emp-602');
    check('robô: o histórico do site registra aprovado e enviado', ['aprovado', 'enviado'].every(t => f.previa.historico.some(h => h.tipo === t)) && f.status === 'contatado', f.previa.historico.map(h => h.tipo).join());
    st = (await c('GET', '/api/autosend')).json;
    const ultimoEnvio = st.log.find(e => e.result === 'enviada');
    check('robô: o envio fica marcado como aprovado e com o site', ultimoEnvio && ultimoEnvio.aprovada === true && ultimoEnvio.comPrevia === true, JSON.stringify(st.log.slice(0, 2)));
    // Depois do envio, não há outra empresa sem site na fila: o robô não monta nada
    await sleep(300);
    ap = (await c('GET', '/api/aprovar')).json;
    check('robô: sem empresa nova na fila, nada é montado; a aprovada sai dos separados', ap.montando.length === 0 && !ap.separados.some(x => x.id === 'emp-602') &&
      ap.aguardando.length === 4, JSON.stringify({ m: ap.montando.map(x => x.id), sep: ap.separados.map(x => x.id), ag: ap.aguardando.map(x => x.id) }));
    await c('PUT', '/api/autosend', { enabled: false });

    // A aprovação vale para aquela mensagem e aquele site
    r = await c('POST', '/api/leads/emp-601/aprovar', {});
    check('aprovar: sem edição, aprova como está', r.s === 200 && r.json.aprovada === true && r.json.previa.aprovada === true, JSON.stringify(r.json.error || ''));
    r = await c('PUT', '/api/leads/emp-601/mensagem', { mensagem: r.json.mensagemIA.texto.replace('O que você achou?', 'Olhem como ficou. O que você achou?') });
    check('aprovar: mudar a mensagem depois tira a aprovação', r.s === 200 && r.json.aprovada === false && r.json.mensagemIA.texto.includes(r.json.previa.url), JSON.stringify(r.json.mensagemIA));
    r = await c('POST', '/api/leads/emp-601/aprovar', {});
    check('aprovar: aprovado de novo', r.json.aprovada === true);

    // 5. Link fora do ar: a mensagem não sai (o link é aberto de novo antes de cada envio)
    PROXY.quebrado = true;
    await c('PUT', '/api/autosend', { enabled: true });
    await esperar(async () => (await c('GET', '/api/autosend')).json.log.some(e => /Não enviada/.test(e.error || '')), 5000);
    await sleep(300);
    env = await enviados();
    f = await fichaDe('emp-601');
    st = (await c('GET', '/api/autosend')).json;
    check('link quebrado: a mensagem não sai', env.length === 1 && st.log.some(e => e.leadId === 'emp-601' && /^Não enviada: O link público não abriu/.test(e.error || '')), JSON.stringify(st.log.slice(0, 3)));
    check('link quebrado: a ficha mostra o erro e a aprovação fica suspensa', /502/.test(f.previa.linkErro) && !f.previa.validadaEm && f.aprovada === false &&
      f.previa.historico.some(h => h.tipo === 'link_erro'), JSON.stringify({ e: f.previa.linkErro, v: f.previa.validadaEm, a: f.aprovada }));
    PROXY.quebrado = false;
    r = await c('POST', '/api/leads/emp-601/previa/validar');
    check('link: validar de novo libera (a aprovação continua)', r.s === 200 && r.json.previa.validadaEm && !r.json.previa.linkErro && r.json.aprovada === true, JSON.stringify(r.json.error || r.json.previa.linkErro));
    await esperar(async () => (await enviados()).length >= 2, 5000);
    env = await enviados();
    check('link: com o link no ar, a aprovada sai (com os 2 links do consultório)', env.length === 2 && env[1].phone === phone(601) && env[1].text.includes(`🦷 Site e agendamento:\n${pv1.url}\n`) &&
      env[1].text.includes(`${pv1.url}/painel`) && /Olhem como ficou/.test(env[1].text), JSON.stringify(env.map(m => m.phone)));
    await c('PUT', '/api/autosend', { enabled: false });

    // 6. Publicação com o link fora do ar: "com erro", sem mensagem, e não dá para aprovar
    PROXY.quebrado = true;
    await c('POST', '/api/leads/emp-603/previa', {});
    f = await esperarSite('emp-603');
    PROXY.quebrado = false;
    check('publicação com o link fora do ar: site "com erro", sem mensagem', f.previa.situacao === 'com_erro' && /não abriu/.test(f.previa.linkErro) && f.mensagemIA.texto === null && f.previa.url === url3,
      JSON.stringify({ s: f.previa.situacao, e: f.previa.linkErro, m: f.mensagemIA.texto }));
    check('publicação com o link fora do ar: o status é "Reprovado", com o motivo do link', f.previa.status === 'reprovado' && f.previa.statusTexto === 'Reprovado' &&
      f.previa.liberacao.falhas.some(x => x.id === 'link' && /não abriu/.test(x.motivo)) && f.previa.liberacao.falhas.some(x => x.id === 'erros'), JSON.stringify({ st: f.previa.status, lib: f.previa.liberacao }));
    r = await c('POST', '/api/leads/emp-603/aprovar', {});
    check('site reprovado não pode ser aprovado', r.s === 409 && /reprovado/.test(r.json.error), JSON.stringify(r.json));
    // Notas abaixo de 9 nas 2 rodadas: "abaixo do padrão" (dá para aprovar, com aviso)
    n0 = IA.calls.length;
    const pedidasAntes = fotosPedidas.length;
    IA.notas.push(7, 7);
    await c('POST', '/api/leads/emp-603/previa', {});
    f = await esperarSite('emp-603');
    check('abaixo de 9 nas 2 rodadas: "abaixo do padrão", com as notas e os problemas', f.previa.situacao === 'abaixo_do_padrao' && f.previa.qualidade.minima === 7 &&
      f.previa.qualidade.abaixo.length === 10 && f.previa.qualidade.rodadas === 2 && f.previa.qualidade.notas.every(n => n.correcao), JSON.stringify(f.previa.qualidade).slice(0, 300));
    check('refazer: mesmo link, versão nova, fotos reaproveitadas (sem baixar de novo)', f.previa.url === url3 && f.previa.versaoSite === 3 && fotosPedidas.length === pedidasAntes && f.previa.fotos === 3,
      JSON.stringify({ u: f.previa.url, v: f.previa.versaoSite, f: fotosPedidas.length - pedidasAntes }));

    // 7. Sem a aprovação (modo automático): só saem os sites "Aprovado" (média 9,5 ou mais, nenhum critério abaixo de 9 e
    // as outras condições da liberação); os com 9 em tudo e o abaixo do padrão ficam separados (o robô não envia)
    await c('PUT', '/api/settings', { aprovarAntes: false });
    await c('PUT', '/api/autosend', { enabled: true });
    await esperar(async () => (await enviados()).length >= 5, 20000);
    await sleep(500);
    env = await enviados();
    st = (await c('GET', '/api/autosend')).json;
    check('modo automático: saem só os sites "Aprovado" (média 9,5 ou mais e nenhum critério abaixo de 9)', env.length === 5 && !env.some(m => m.phone === phone(603)) && ['emp-606', 'emp-607', 'emp-608'].every(id => env.some(m => m.phone === phone(Number(id.slice(4))))),
      JSON.stringify(env.map(m => m.phone)));
    ap = (await c('GET', '/api/aprovar')).json;
    check('modo automático: o "abaixo do padrão" fica separado na aba Aprovar (o robô não envia)', st.status.state === 'aguardando_aprovacao' &&
      /média 9,5 ou mais, nenhum critério abaixo de 9/.test(st.status.message) && /1 site não chegou ao padrão e ficou separado/.test(st.status.message) &&
      ap.separados.some(x => x.id === 'emp-603') && !ap.aguardando.some(x => x.id === 'emp-603'), JSON.stringify({ st: st.status, sep: ap.separados.map(x => x.id) }));
    await c('PUT', '/api/autosend', { enabled: false });
    // No modo automático, aprovar um "abaixo do padrão" libera o envio dele (o robô está desligado: nada sai)
    r = await c('POST', '/api/leads/emp-603/aprovar', {});
    ap = (await c('GET', '/api/aprovar')).json;
    check('modo automático: aprovar um "abaixo do padrão" libera o envio dele', r.s === 200 && r.json.aprovada === true &&
      ap.aprovadas.some(x => x.id === 'emp-603' && x.podeEnviar) && !ap.aguardando.some(x => x.id === 'emp-603') && !ap.separados.some(x => x.id === 'emp-603'),
      JSON.stringify(r.json.error || ap.aprovadas.map(x => [x.id, x.podeEnviar])));
    r = await c('POST', '/api/leads/emp-603/desaprovar');
    ap = (await c('GET', '/api/aprovar')).json;
    check('desfazer a aprovação: volta para "esperando a sua aprovação"', r.s === 200 && r.json.aprovada === false && ap.aguardando.some(x => x.id === 'emp-603' && !x.podeEnviar));
    await c('PUT', '/api/settings', { aprovarAntes: true });
    // Barbearia: a mensagem editada precisa dos 2 links (site e painel), cada um na sua linha
    f = await fichaDe('emp-603');
    {
      const t = f.mensagemIA.texto || '';
      const pnl = f.previa.urlPainel;
      r = await c('POST', '/api/leads/emp-603/aprovar', { mensagem: t.split('\n').filter(l => l.trim() !== pnl).join('\n') });
      check('aprovar (barbearia): mensagem editada sem o link do painel é recusada', r.s === 400 && /link do painel/.test(r.json.error), JSON.stringify(r.json));
      r = await c('POST', '/api/leads/emp-603/aprovar', { mensagem: t.split('\n').filter(l => l.trim() !== f.previa.url).join('\n') });
      check('aprovar (barbearia): sem o link do site é recusada (o do painel não conta como o do site)', r.s === 400 && /link do site/.test(r.json.error), JSON.stringify(r.json));
      r = await c('POST', '/api/leads/emp-603/aprovar', { mensagem: t.replace(/O que você achou\?$/, 'O que achou do site e do painel?') });
      const ln = String((r.json.mensagemIA && r.json.mensagemIA.texto) || '').split('\n').map(x => x.trim());
      check('aprovar (barbearia): a edição com os 2 links é aprovada e os links continuam certos', r.s === 200 && r.json.aprovada === true && r.json.mensagemIA.editada === true &&
        ln.includes(f.previa.url) && ln.includes(pnl) && /O que achou do site e do painel\?$/.test(r.json.mensagemIA.texto), JSON.stringify(r.json.error || r.json.mensagemIA));
      await c('POST', '/api/leads/emp-603/desaprovar');
    }

    // 8. Desativar e reativar
    const slug3 = url3.split('/p/')[1];
    r = await c('POST', '/api/leads/emp-603/previa/desativar');
    pg = await publico(`/p/${slug3}`);
    check('desativar: a página mostra "demonstração indisponível" (410) e as fotos saem do ar', r.s === 200 && pg.s === 410 && /Demonstração indisponível/.test(pg.text) &&
      (await publico(`/p/${slug3}/foto/0/480`)).s === 404 && r.json.previa.desativadaEm, pg.text.slice(0, 200));
    r = await c('POST', '/api/leads/emp-603/aprovar', {});
    check('desativado não pode ser aprovado (nem enviado)', r.s === 409 && /desativado/.test(r.json.error), JSON.stringify(r.json));
    r = await c('POST', '/api/leads/emp-603/previa/reativar');
    check('reativar: volta ao ar no mesmo link', r.s === 200 && !r.json.previa.desativadaEm && (await publico(`/p/${slug3}`)).s === 200);
    r = await c('POST', '/api/leads/emp-603/pular');
    check('pular: a empresa sai do envio e da aba Aprovar', r.s === 200 && r.json.autoSkip === true && !(await c('GET', '/api/aprovar')).json.aguardando.some(x => x.id === 'emp-603'));

    // 9. Exportar para o domínio definitivo (modo oficial)
    // Consultório: o .zip só sai com a versão oficial ativada, com o nome e o CRO do responsável técnico (CFO)
    r = await c('GET', '/api/leads/emp-601/previa/exportar.zip');
    check('exportar (consultório): sem a versão oficial com o responsável técnico e o CRO, o .zip não sai (409)', r.s === 409 && /CRO/.test((r.json || {}).error || ''), JSON.stringify(r.json));
    r = await c('POST', '/api/leads/emp-601/oficial/ativar', { consultorio: { responsavel: 'Helena Prado Costa', cro: 'SC 12345' } }); // dados fictícios
    check('exportar (consultório): ativa a versão oficial com o responsável técnico e o CRO', r.s === 200 && r.json.ficha.oficial.consultorio.cro === 'CRO-SC 12345' && r.json.senha,
      JSON.stringify(r.json).slice(0, 200));
    // Site com as fotos reais (a marca) e nenhuma foto autorizada pela empresa: o .zip pergunta antes de sair sem fotos
    r = await c('GET', '/api/leads/emp-601/previa/exportar.zip');
    check('exportar: sem nenhuma foto autorizada pela empresa, o .zip pergunta antes ("Publicar sem fotos?", 409)',
      r.s === 409 && (r.json || {}).codigo === 'sem_fotos' && /Publicar sem fotos\?/.test((r.json || {}).error || ''), JSON.stringify(r.json));
    const zr = await fetch(`${LOCAL}/api/leads/emp-601/previa/exportar.zip?semFotos=1`, { headers: { Cookie: ck } });
    const zip = Buffer.from(await zr.arrayBuffer());
    const zs = zip.toString('latin1');
    check('exportar: .zip do site', zr.status === 200 && /application\/zip/.test(zr.headers.get('content-type') || '') && /site-clinica-sorriso-leve\.zip/.test(zr.headers.get('content-disposition') || '') &&
      zip.readUInt32LE(0) === 0x04034b50, `${zr.status} ${zr.headers.get('content-disposition')}`);
    check('exportar: modo oficial (WhatsApp real da empresa, indexável, sem a faixa da GBL)', zs.includes(`wa.me/55${phone(601)}`) && zs.includes('data-modo="oficial"') &&
      /content="index, follow"/.test(zs) && !zs.includes('class="gbl"') && !zs.includes('data-demo='), '');
    // A clínica é do motor de direção criativa: o estilo das páginas novas (criativo.css) no lugar da base de sempre
    check('exportar: estilo, script, tema, ícone, fontes e LEIA-ME', ['index.html', 'assets/criativo.css', 'assets/site.js', 'assets/odontologia.js', 'assets/tema.css', 'assets/icone.svg', 'LEIA-ME.txt'].every(n => zs.includes(n)) &&
      !zs.includes('assets/site.css') && /assets\/fontes\/[a-z0-9-]+\.woff2/.test(zs) && /CRO/.test(zs));
    // As fotos do Google não vão para o site oficial (a regra do Google não permite copiar as fotos): o LEIA-ME avisa
    check('exportar: nenhuma foto do Google no .zip, e o LEIA-ME explica', !zs.includes('fotos/foto-') && !/\/foto\/\d+\//.test(zs) && !zs.includes('googleusercontent') &&
      zip.toString('utf8').includes('o site sai sem as 3 fotos do Google que a demonstração mostra'), (zip.toString('utf8').match(/- Fotos:.{0,200}/) || [''])[0]);
    check('exportar (consultório): o rodapé do .zip leva o responsável técnico e o CRO', zip.toString('utf8').replace(/<[^>]+>/g, '').includes('Responsável técnico: Helena Prado Costa · CRO-SC 12345'));
    check('exportar: fica no histórico', (await fichaDe('emp-601')).previa.historico.some(h => h.tipo === 'exportado'));
    r = await c('GET', '/api/leads/emp-999/previa/exportar.zip');
    check('exportar: empresa inexistente dá 404', r.s === 404);

    // 10. Site desligado: a mensagem volta a oferecer a demonstração, sem link
    await c('PUT', '/api/settings', { previaLigada: false });
    r = await c('POST', '/api/leads/emp-603/mensagem', { nova: true });
    check('site desligado: a mensagem oferece a demonstração, sem link', r.s === 200 && r.json.mensagemIA.texto && !r.json.mensagemIA.texto.includes('/p/') &&
      /ainda não existe/.test(IA.calls[IA.calls.length - 1].body.messages[0].content), JSON.stringify(r.json.mensagemIA || r.json));
    await c('PUT', '/api/settings', { previaLigada: true });

    // 11. A API recusa o schema ("compiled grammar is too large"): o pedido segue sem ele, com o molde do JSON
    const GRAMATICA = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools.' } } };
    let n1 = IA.calls.length;
    IA.queue.push(GRAMATICA, { cerca: true }, GRAMATICA);
    await c('POST', '/api/leads/emp-611/previa', {});
    f = await esperarSite('emp-611');
    let chF = IA.calls.slice(n1);
    const temFormato = (x) => Boolean(x && x.body.output_config && x.body.output_config.format);
    const ultimoTexto = (x) => { const cc = x && x.body.messages[0].content; return Array.isArray(cc) ? (cc.filter(b => b.type === 'text').pop() || {}).text || '' : String(cc || ''); };
    check('formato recusado: o projeto e a revisão são pedidos de novo sem o schema', chF.map(x => `${x.tipo}${temFormato(x) ? '+schema' : ''}`).join() === 'projeto+schema,projeto,revisao+schema,revisao,mensagem+schema',
      chF.map(x => `${x.tipo}${temFormato(x) ? '+schema' : ''}`).join());
    check('formato recusado: o pedido sem schema leva a instrução e o molde do JSON no fim', /Formato da resposta: responda só com um objeto JSON válido/.test(ultimoTexto(chF[1])) &&
      ultimoTexto(chF[1]).includes('"analise":{"segmento"') && chF[1].body.output_config.effort === 'medium' && /"notas":\{"impacto":\{"nota":0/.test(ultimoTexto(chF[3])), ultimoTexto(chF[1]).slice(-300));
    check('formato recusado: o JSON entre ``` é lido e o site sai com o projeto da IA, nota e mensagem', f.previa.situacao === 'publicada' && f.previa.origem === 'ia' && !f.previa.falha &&
      f.previa.qualidade && f.previa.qualidade.media === 10 && (f.mensagemIA.texto || '').includes(f.previa.url), JSON.stringify({ s: f.previa.situacao, o: f.previa.origem, falha: f.previa.falha, q: f.previa.qualidade && f.previa.qualidade.media }));
    // A pizzaria é do motor de direção criativa: o pedido do projeto é o dele
    check('formato recusado: o servidor registra a troca', /A API recusou o formato do pedido \(projeto do site \(direção criativa\)\)/.test(log) && /A API recusou o formato do pedido \(revisão do site\)/.test(log), log.slice(-800));
    n1 = IA.calls.length;
    await c('POST', '/api/leads/emp-612/previa', {});
    f = await esperarSite('emp-612');
    chF = IA.calls.slice(n1);
    check('formato recusado: o próximo site já vai direto sem o schema (sem outro 400)', chF.map(x => `${x.tipo}${temFormato(x) ? '+schema' : ''}`).join() === 'projeto,revisao,mensagem+schema' &&
      f.previa.situacao === 'publicada' && !f.previa.falha, chF.map(x => `${x.tipo}${temFormato(x) ? '+schema' : ''}`).join());
    check('nenhum erro inesperado no servidor', !/TypeError|ReferenceError|SyntaxError/.test(log), log.slice(-1500));
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste dos sites:', e);
  } finally {
    await new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
    google.close();
    proxy.close();
    if (fail) console.log('\n--- log do servidor (sites) ---\n' + log.slice(-4000));
  }
}

// ─── Travas antes do primeiro envio real ────────────────────────────────────
// Servidor próprio, com o WhatsApp simulado "digitando..." por um tempo (a pausa e a resposta
// chegam no meio do envio), reinício logo depois de um envio e desconexão pelo celular.
function subir(D, P, extra = {}) {
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url, ...extra },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const srv = { app, log: '', ck: '' };
  app.stdout.on('data', d => { srv.log += d; }); app.stderr.on('data', d => { srv.log += d; });
  srv.c = async (method, p, body) => {
    const res = await fetch(`http://localhost:${P}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(srv.ck ? { Cookie: srv.ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (p === '/api/login') srv.ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  srv.entrar = async () => {
    for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P}/api/health`); break; } catch (e) { await sleep(100); } }
    await srv.c('POST', '/api/login', { password: PASSWORD });
  };
  srv.conectar = async () => { await srv.c('POST', '/api/whatsapp/connect', {}); await srv.c('POST', '/api/test/wa/pair'); };
  srv.parar = () => new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
  return srv;
}
/** Espera até a condição dar certo (ou o tempo acabar). */
async function esperar(fn, ms = 5000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    const v = await fn();
    if (v) return v;
    await sleep(20);
  }
  return null;
}

async function testesTravas() {
  const D = path.join(TMP, 'data-travas');
  fs.mkdirSync(D, { recursive: true });
  const empresas = [];
  for (let i = 601; i <= 610; i++) empresas.push(lead(i));
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify(empresas));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana', aprovarAntes: false,
    autosend: { enabled: false, hourlyLimit: 60, dailyLimit: 500, start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6] } }));
  const P = PORT + 600;
  let srv = subir(D, P);
  try {
    await srv.entrar();
    let r = await srv.c('GET', '/api/config');
    check('travas: fora do Railway, os dados ficam no disco (sem aviso de volume)', r.json.volume && r.json.volume.persistente === true && r.json.volume.railway === false && r.json.volume.aviso === '', JSON.stringify(r.json.volume));
    check('travas: ao subir, não avisa de volume fora do Railway', !/Crie o volume/.test(srv.log));
    await srv.conectar();
    r = await srv.c('GET', '/api/autosend');
    check('lista "Pronto para enviar": WhatsApp, nome, chave da IA e volume certos; sem endereço público e sem aprovação, avisa',
      r.json.pronto && r.json.pronto.whatsapp && r.json.pronto.nome && r.json.pronto.ia && r.json.pronto.volume && r.json.pronto.endereco === false && r.json.pronto.aprovarAntes === false,
      JSON.stringify(r.json.pronto));
    const naFila = r.json.status.queue;
    const digitando = async () => (await srv.c('GET', '/api/test/wa/typing')).json.phone;
    const enviadas = async () => (await srv.c('GET', '/api/test/wa/sent')).json;
    const ficha = async (id) => (await srv.c('GET', `/api/leads/${id}`)).json;
    const idDo = (tel) => empresas.find(l => l.phone === tel).id;

    // 1. Pausar durante o "digitando...": a mensagem não sai e a empresa volta para a fila
    await srv.c('POST', '/api/test/wa/typing', { ms: 1500 });
    await srv.c('PUT', '/api/autosend', { enabled: true });
    const p1 = await esperar(digitando);
    check('travas: o robô chega ao "digitando..."', Boolean(p1), 'nada começou a ser digitado');
    r = await srv.c('PUT', '/api/autosend', { enabled: false });
    check('pausar responde na hora, com o robô desligado', r.s === 200 && r.json.config.enabled === false);
    await esperar(async () => !(await digitando()));
    await sleep(150);
    let lista = await enviadas();
    check('pausar durante o "digitando..." não deixa a mensagem sair', lista.length === 0, JSON.stringify(lista.map(m => m.phone)));
    let emp = p1 && await ficha(idDo(p1));
    check('a empresa da mensagem cancelada volta para a fila ("Nova", sem data de contato)', emp && emp.status === 'novo' && !emp.contactedAt, JSON.stringify(emp && { st: emp.status, c: emp.contactedAt }));
    r = await srv.c('GET', '/api/autosend');
    check('...e a fila continua com todas', r.json.status.queue === naFila, `${r.json.status.queue} x ${naFila}`);
    check('o histórico mostra "Não enviada: o envio foi pausado" (e não conta como erro)', r.json.log[0] && r.json.log[0].result === 'cancelada' && r.json.log[0].phone === p1 &&
      /^Não enviada: o envio foi pausado\.$/.test(r.json.log[0].error) && !r.json.log.some(e => e.result === 'erro'), JSON.stringify(r.json.log.slice(0, 2)));

    // 2. A empresa pede para parar durante o "digitando...": a mensagem não sai
    await srv.c('PUT', '/api/autosend', { enabled: true });
    const p2 = await esperar(digitando);
    check('travas: depois de religar, volta a digitar para a mesma empresa (a primeira da fila)', p2 === p1, `${p2} x ${p1}`);
    r = await srv.c('POST', '/api/test/wa/incoming', { phone: p2, text: 'Não tenho interesse, obrigado' });
    check('a recusa chega no meio do envio', r.json.lead && r.json.lead.status === 'sem_interesse', JSON.stringify(r.json));
    await esperar(async () => (await digitando()) !== p2);
    await srv.c('PUT', '/api/autosend', { enabled: false });
    await esperar(async () => !(await digitando()));
    await sleep(150);
    lista = await enviadas();
    check('quem pediu para parar durante o "digitando..." não recebe a mensagem', lista.length === 0, JSON.stringify(lista.map(m => m.phone)));
    emp = await ficha(idDo(p2));
    check('...e continua "Não quer contato", fora da fila', emp.status === 'sem_interesse' && Boolean(emp.contactedAt), JSON.stringify({ st: emp.status, c: emp.contactedAt }));
    r = await srv.c('GET', '/api/autosend');
    const cancelada = r.json.log.find(e => e.phone === p2 && e.result === 'cancelada' && /respondeu/.test(e.error || ''));
    check('o histórico diz que a empresa respondeu durante o envio', Boolean(cancelada), JSON.stringify(r.json.log.slice(0, 3)));

    // 2b. Você manda mensagem pelo celular para a empresa durante o "digitando...": a automática não sai
    await srv.c('PUT', '/api/autosend', { enabled: true });
    const p3 = await esperar(digitando);
    check('travas: digita para a próxima da fila', Boolean(p3) && p3 !== p2, String(p3));
    await srv.c('POST', '/api/test/wa/outgoing', { phone: p3 });
    await esperar(async () => (await digitando()) !== p3);
    await srv.c('PUT', '/api/autosend', { enabled: false });
    await esperar(async () => !(await digitando()));
    await sleep(150);
    check('mensagem sua pelo celular durante o "digitando...": a automática não sai', (await enviadas()).length === 0);
    emp = p3 && await ficha(idDo(p3));
    r = await srv.c('GET', '/api/autosend');
    check('...e a sua fica registrada ("Mensagem enviada", pelo celular)', emp && emp.status === 'contatado' && emp.contactedVia === 'celular' &&
      r.json.log.some(e => e.phone === p3 && e.result === 'manual') && r.json.log.some(e => e.phone === p3 && e.result === 'cancelada' && /conversou/.test(e.error || '')),
      JSON.stringify({ st: emp && emp.status, via: emp && emp.contactedVia, log: r.json.log.slice(0, 4).map(e => `${e.phone} ${e.result}`) }));

    // 3. Sem mudança no meio do caminho, sai normalmente (1 só: com 2 por hora, a próxima espera de 22 a 37 "minutos")
    await srv.c('POST', '/api/test/wa/typing', { ms: 0 });
    await srv.c('PUT', '/api/autosend', { hourlyLimit: 2 });
    await srv.c('PUT', '/api/autosend', { enabled: true });
    lista = await esperar(async () => { const l = await enviadas(); return l.length ? l : null; });
    await srv.c('PUT', '/api/autosend', { enabled: false });
    check('sem pausa nem resposta, a mensagem sai normalmente', lista && lista.length === 1 && lista[0].phone !== p2 && lista[0].phone !== p3, JSON.stringify(lista));
    r = await srv.c('GET', '/api/autosend');
    const ultima = r.json.log.find(e => e.result === 'enviada');
    const T = new Date(ultima.at).getTime();

    // 4. Reiniciou logo depois de um envio (cada publicação reinicia): o intervalo continua valendo
    await srv.parar();
    srv = subir(D, P + 1);
    await srv.entrar();
    await srv.conectar();
    await srv.c('PUT', '/api/autosend', { enabled: true });
    lista = await esperar(async () => { const l = await enviadas(); return l.length ? l : null; }, 8000);
    const espera = lista ? lista[0].at - T : -1;
    check('depois de reiniciar, espera o intervalo desde a última mensagem (2 por hora: no mínimo 22 "minutos")', lista && espera >= HOUR / 2 * 0.75 - 30, `${espera}ms (mínimo ${HOUR / 2 * 0.75}ms)`);

    // 5. Desconectado pelo celular: o robô desliga, e ler o QR de novo não religa
    r = await srv.c('GET', '/api/autosend');
    check('travas: o robô está ligado antes da desconexão', r.json.config.enabled === true);
    r = await srv.c('POST', '/api/test/wa/logged-out');
    check('desconectado pelo celular: o WhatsApp mostra o motivo', r.json.status === 'off' && /encerrada pelo celular/.test(r.json.lastError), JSON.stringify(r.json));
    r = await srv.c('GET', '/api/autosend');
    check('desconectado pelo celular: o envio automático desliga, com o motivo', r.json.config.enabled === false && r.json.status.state === 'desligado' &&
      r.json.status.message === 'O WhatsApp foi desconectado pelo celular. Conecte de novo e ligue o envio quando quiser.', JSON.stringify(r.json.status));
    const antes = (await enviadas()).length;
    await srv.conectar();
    await sleep(500);
    r = await srv.c('GET', '/api/autosend');
    check('ler o QR de novo não religa o envio sozinho', r.json.whatsapp.status === 'connected' && r.json.config.enabled === false && (await enviadas()).length === antes, JSON.stringify(r.json.status));
  } catch (e) {
    fail++; console.log('FAIL erro inesperado nas travas:', e);
  } finally {
    await srv.parar();
    if (fail) console.log('\n--- log do servidor (travas) ---\n' + srv.log.slice(-3000));
  }
}

// ─── No Railway: sem volume, o envio não liga ───────────────────────────────
async function testesVolume() {
  const D = path.join(TMP, 'data-railway');
  fs.mkdirSync(D, { recursive: true });
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify([lead(701), lead(702)]));
  // Como se o robô tivesse sido ligado antes (ex.: uma versão anterior)
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana', aprovarAntes: false,
    autosend: { enabled: true, hourlyLimit: 60, dailyLimit: 500, start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6] } }));
  const P = PORT + 700;
  // A pasta do "programa" no mesmo disco da pasta dos dados: é o caso do contêiner sem volume
  const railway = { RAILWAY_PROJECT_ID: 'teste', RAILWAY_SERVICE_ID: 'teste', TESTE_PASTA_DO_PROGRAMA: TMP };
  let srv = subir(D, P, railway);
  try {
    await srv.entrar();
    const n0 = IA.calls.length;
    let r = await srv.c('GET', '/api/config');
    check('Railway sem volume: a tela sabe e mostra o que fazer', r.json.volume.railway === true && r.json.volume.persistente === false &&
      new RegExp(`^Crie o volume ${D.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} no Railway antes de ligar o envio`).test(r.json.volume.aviso), JSON.stringify(r.json.volume));
    check('Railway sem volume: avisa ao subir', /⚠️ {2}Crie o volume .* no Railway/.test(srv.log), srv.log.slice(0, 600));
    await srv.conectar();
    r = await srv.c('GET', '/api/autosend');
    check('Railway sem volume: o robô que já estava ligado fica parado, com o aviso', r.json.status.state === 'sem_volume' && /^Crie o volume/.test(r.json.status.message) && r.json.pronto.volume === false, JSON.stringify(r.json.status));
    await sleep(600);
    check('Railway sem volume: nada sai e a IA não é chamada', (await srv.c('GET', '/api/test/wa/sent')).json.length === 0 && IA.calls.length === n0, `${IA.calls.length - n0} chamadas`);
    r = await srv.c('PUT', '/api/autosend', { enabled: true });
    check('Railway sem volume: ligar o envio é recusado, com o motivo', r.s === 400 && /^Crie o volume .* no Railway antes de ligar o envio: sem ele, a lista de quem já recebeu some/.test(r.json.error), JSON.stringify(r.json));
    await srv.c('PUT', '/api/autosend', { enabled: false });
    await srv.parar();

    // Com o volume montado na pasta dos dados, liga normalmente
    srv = subir(D, P + 1, { ...railway, RAILWAY_VOLUME_MOUNT_PATH: D });
    await srv.entrar();
    r = await srv.c('GET', '/api/config');
    check('Railway com volume em /data: tudo certo', r.json.volume.persistente === true && r.json.volume.aviso === '' && !/Crie o volume/.test(srv.log), JSON.stringify(r.json.volume));
    await srv.conectar();
    r = await srv.c('PUT', '/api/autosend', { enabled: true });
    check('Railway com volume: o envio liga', r.s === 200 && r.json.config.enabled === true && r.json.status.state !== 'sem_volume', JSON.stringify(r.json.status || r.json));
    await srv.c('PUT', '/api/autosend', { enabled: false });
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste do volume:', e);
  } finally {
    await srv.parar();
    if (fail) console.log('\n--- log do servidor (volume) ---\n' + srv.log.slice(-3000));
  }
}

// ─── Barbearia com a mensagem de antes dos 2 links (editada e aprovada só com o link do site) ───
async function testesBarbeariaAntiga() {
  const D = path.join(TMP, 'data-barbearia-antiga');
  fs.mkdirSync(D, { recursive: true });
  const P = PORT + 800;
  const pj = require('../src/site/projeto');
  const crypto = require('crypto');
  const agora = Date.now();
  const iso = (dias) => new Date(agora + dias * 86400000).toISOString();
  const { id: _id, ...barbearia } = fx.BARBEARIA;
  const antiga = 'Boa tarde! Aqui é Ana, da GBL. Montei o site da Barbearia Antiga, com agendamento online:\n[[LINK_DA_PREVIA]]\nSe não fizer sentido, é só me avisar. O que achou?';
  const b = lead(701, { ...barbearia, name: 'Barbearia Antiga', phone: phone(701), ratingCount: 999,
    previa: { versao: 2, slug: 'barbearia-antiga-abc123', projeto: pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_BARBEARIA)), barbearia, { totalFotos: 0 }).projeto,
      fotos: [], situacao: 'publicada', validadaEm: iso(0), criadaEm: iso(-1), expiraEm: iso(20), versaoSite: 2, contato: { nome: 'Ana', wa: '5531911112222' }, historico: [] },
    ia: { mensagem: antiga, editada: true, editadaEm: iso(-0.5) },
    aprovacao: { em: iso(-0.4), versaoSite: 2, mensagem: crypto.createHash('sha1').update(antiga).digest('hex').slice(0, 16) } });
  // Consultório com a mensagem de antes do agendamento (1 link, editada e aprovada): também volta para Aprovar
  const { id: _idC, ...clinica } = fx.CLINICA;
  const antigaOd = 'Boa tarde! Aqui é Ana, da GBL. Montei o site da Clínica Antiga, com os tratamentos e o contato:\n[[LINK_DA_PREVIA]]\nSe não fizer sentido, é só me avisar. O que achou?';
  const o = lead(702, { ...clinica, name: 'Clínica Antiga', phone: phone(702), ratingCount: 10,
    previa: { versao: 2, slug: 'clinica-antiga-abc123', projeto: pj.conferir(JSON.parse(JSON.stringify(fx.PROJETO_CLINICA)), clinica, { totalFotos: 0 }).projeto,
      fotos: [], situacao: 'publicada', validadaEm: iso(0), criadaEm: iso(-1), expiraEm: iso(20), versaoSite: 2, contato: { nome: 'Ana', wa: '5531911112222' }, historico: [] },
    ia: { mensagem: antigaOd, editada: true, editadaEm: iso(-0.5) },
    aprovacao: { em: iso(-0.4), versaoSite: 2, mensagem: crypto.createHash('sha1').update(antigaOd).digest('hex').slice(0, 16) } });
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify([b, o]));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
  const srv = subir(D, P, { PREVIA_URL: `http://127.0.0.1:${P}`, QA_FALSO: '1' });
  try {
    await srv.entrar();
    const U = `http://127.0.0.1:${P}/p/barbearia-antiga-abc123`;
    const f = (await srv.c('GET', '/api/leads/emp-701')).json;
    check('barbearia antiga: a mensagem de 1 link não sai e a aprovação dela não vale', !f.mensagemIA.texto && f.aprovada === false && f.previa.urlPainel === `${U}/painel`,
      JSON.stringify({ m: f.mensagemIA, a: f.aprovada, u: f.previa.urlPainel }));
    const ap = (await srv.c('GET', '/api/aprovar')).json;
    check('barbearia antiga: volta para Aprovar', ap.aguardando.some(x => x.id === 'emp-701') && !ap.aprovadas.some(x => x.id === 'emp-701'), JSON.stringify({ ag: ap.aguardando.map(x => x.id), ok: ap.aprovadas.map(x => x.id) }));
    let r = await srv.c('PUT', '/api/leads/emp-701/mensagem', { mensagem: antiga.replace('[[LINK_DA_PREVIA]]', U) });
    check('barbearia antiga: editar sem o link do painel é recusado', r.s === 400 && /2 links/.test(r.json.error), JSON.stringify(r.json));
    const n0 = IA.calls.length;
    r = await srv.c('POST', '/api/leads/emp-701/mensagem', { nova: false });
    const ln = String((r.json && r.json.mensagemIA && r.json.mensagemIA.texto) || '').split('\n').map(x => x.trim());
    check('barbearia antiga: a IA escreve a mensagem nova, com os 2 links, no lugar da antiga', r.s === 200 && IA.calls.length === n0 + 1 && ln.includes(U) && ln.includes(`${U}/painel`) &&
      r.json.mensagemIA.editada === false, JSON.stringify(r.json && (r.json.error || r.json.mensagemIA)));
    r = await srv.c('POST', '/api/leads/emp-701/aprovar', {});
    check('barbearia antiga: aprovada de novo', r.s === 200 && r.json.aprovada === true, JSON.stringify(r.json.error || ''));
    // Consultório: a mesma regra, com a mensagem do consultório (🦷)
    const U2 = `http://127.0.0.1:${P}/p/clinica-antiga-abc123`;
    const fo = (await srv.c('GET', '/api/leads/emp-702')).json;
    check('consultório antigo: a mensagem de 1 link não sai, a aprovação dela não vale e ele volta para Aprovar', !fo.mensagemIA.texto && fo.aprovada === false && fo.previa.urlPainel === `${U2}/painel` &&
      ap.aguardando.some(x => x.id === 'emp-702') && !ap.aprovadas.some(x => x.id === 'emp-702'), JSON.stringify({ m: fo.mensagemIA, a: fo.aprovada, u: fo.previa.urlPainel }));
    r = await srv.c('PUT', '/api/leads/emp-702/mensagem', { mensagem: antigaOd.replace('[[LINK_DA_PREVIA]]', U2) });
    check('consultório antigo: editar sem o link do painel é recusado ("A mensagem do consultório precisa ter os 2 links")', r.s === 400 && /^A mensagem do consultório precisa ter os 2 links/.test(r.json.error), JSON.stringify(r.json));
    const n1 = IA.calls.length;
    r = await srv.c('POST', '/api/leads/emp-702/mensagem', { nova: false });
    const lo = String((r.json && r.json.mensagemIA && r.json.mensagemIA.texto) || '').split('\n').map(x => x.trim());
    check('consultório antigo: a IA escreve a mensagem nova, com "🦷 Site e agendamento:" e os 2 links', r.s === 200 && IA.calls.length === n1 + 1 && lo.indexOf(U2) > 0 &&
      lo[lo.indexOf(U2) - 1] === '🦷 Site e agendamento:' && lo[lo.indexOf(`${U2}/painel`) - 1] === '📅 Painel de gerenciamento:' && !lo.join(' ').includes('barbearia'),
      JSON.stringify(r.json && (r.json.error || r.json.mensagemIA)));
    await srv.conectar();
    // O dia todo, todos os dias: o teste não depende da hora em que roda
    await srv.c('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], enabled: true });
    const env = await esperar(async () => { const e = (await srv.c('GET', '/api/test/wa/sent')).json; return e && e.length ? e : null; }, 10000);
    const linhas = String((env && env[0] && env[0].text) || '').split('\n').map(x => x.trim());
    check('barbearia antiga: o envio leva os 2 links, cada um na sua linha', Boolean(env) && env.length === 1 && env[0].phone === phone(701) && linhas.includes(U) && linhas.includes(`${U}/painel`) &&
      !env[0].text.includes('[['), JSON.stringify(env));
    await srv.c('PUT', '/api/autosend', { enabled: false });
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste da barbearia antiga:', e);
  } finally {
    await srv.parar();
    if (fail) console.log('\n--- log do servidor (barbearia antiga) ---\n' + srv.log.slice(-3000));
  }
}
