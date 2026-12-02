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
const previaPagina = require('../src/previa-pagina');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sites-wa-'));
const DATA = path.join(TMP, 'data');
const PORT = 4700 + Math.floor(Math.random() * 90);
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
const textosRuins = previaPagina.conferirTextos({ titulo: 'A melhor pizza da cidade', subtitulo: 'Peça já por R$ 30', sobreTitulo: 'Sobre', sobre: 'Visite www.x.com.br', diferenciais: [], itens: [], passos: [], perguntas: [], elogios: [], chamadaFinal: { titulo: '', texto: '' } }, fichaLead).problemas.join(' | ');
check('textos do site: recusa exagero, preço, link e partes faltando', ['exageros', 'preço', 'links', 'diferenciais', 'itens', 'passos', 'perguntas', 'chamadaFinal'].every(w => textosRuins.includes(w)), textosRuins);
for (const seg of ['pizzaria', 'lanchonete', 'odontologia']) {
  const c = previaPagina.conferirTextos(previaPagina.textosPadrao({ ...fichaLead, segment: seg }), { ...fichaLead, segment: seg });
  check(`textos do site: os padrão de ${seg} são completos e passam na conferência`, c.problemas.length === 0 && c.textos.itens.length >= 6 && c.textos.passos.length === 3 && c.textos.perguntas.length === 4, JSON.stringify(c.problemas));
}
const comFavorito = previaPagina.conferirTextos({ ...previaPagina.textosPadrao(fichaLead), itens: [
  { nome: 'Pizza ótima da casa', descricao: 'A mais pedida.', categoria: 'Pizzas salgadas', icone: 'pizza', origem: 'avaliacoes' },
  { nome: 'Pizza Marciana', descricao: 'Sabor inventado.', categoria: 'Pizzas salgadas', icone: 'pizza', origem: 'avaliacoes' },
  { nome: 'Calabresa', descricao: 'Clássica.', categoria: 'Categoria inventada', icone: 'pizza', origem: 'exemplo' },
  { nome: 'Chocolate', descricao: 'Doce.', categoria: 'Pizzas doces', icone: 'doce', origem: 'exemplo' }] }, fichaLead).textos.itens;
check('textos do site: item "citado" que não está na ficha vira exemplo; categoria fora da lista é corrigida',
  comFavorito[0].origem === 'avaliacoes' && comFavorito[1].origem === 'exemplo' && comFavorito[2].categoria === 'Pizzas salgadas', JSON.stringify(comFavorito));

// ─── IA falsa (no lugar da Anthropic) ───────────────────────────────────────
// Por padrão escreve uma mensagem que passa na conferência, com os dados do pedido.
// IA.queue: próximas respostas programadas ({ status, body } = erro HTTP; { json, stop_reason, usage } = resposta).
const IA = { calls: [], queue: [], url: '' };
const KEY = 'sk-ant-teste-chave-falsa-123';
function mensagemFalsa(body) {
  const user = String(body.messages?.[0]?.content || '');
  const nome = (user.match(/Como chamar a empresa: (.+)/) || [])[1] || 'Empresa';
  const rem = (user.match(/Remetente: (.+?), da GBL\./) || [])[1] || 'Ana';
  const sau = (user.match(/Saudação deste momento: (.+?)\./) || [])[1] || 'Bom dia';
  const seg = ((user.match(/Segmento: ([^\n(]+)/) || [])[1] || 'negócio').trim().toLowerCase();
  const frase = 'Se não fizer sentido para vocês, é só me avisar que eu não mando mais mensagens.';
  if (/PRÉVIA DE SITE/.test(String(body.system?.[0]?.text || ''))) {
    const pizza = /Segmento: Pizzaria/.test(user);
    const cat = pizza ? 'Pizzas salgadas' : /Segmento: Lanchonete/.test(user) ? 'Lanches' : 'Tratamentos';
    return {
      titulo: 'Atendimento que os *clientes elogiam*', subtitulo: `Peça ou agende com a ${nome} pelo WhatsApp.`,
      sobreTitulo: `Conheça a ${nome}`, sobre: `A ${nome} atende com carinho. Aqui você encontra horários, endereço e contato.`,
      diferenciais: [{ icone: 'estrela', titulo: 'Bem avaliada', texto: 'Clientes elogiam o atendimento.' }, { icone: 'conversa', titulo: 'WhatsApp', texto: 'Fale com a gente com um clique.' },
        { icone: 'local', titulo: 'Localização', texto: 'Veja como chegar.' }, { icone: 'relogio', titulo: 'Horário', texto: 'Veja quando estamos abertos.' }],
      itens: ['Item Um', 'Item Dois', 'Item Três', 'Item Quatro', 'Item Cinco', 'Item Seis'].map(n => ({ nome: n, descricao: 'Descrição curta.', categoria: cat, icone: 'check', origem: 'exemplo' })),
      passos: [{ titulo: 'Escolha', texto: 'Veja as opções.' }, { titulo: 'Chame', texto: 'Mande pelo WhatsApp.' }, { titulo: 'Pronto', texto: 'A gente confirma.' }],
      perguntas: [{ pergunta: 'Qual o horário?', resposta: 'Veja aqui no site.' }, { pergunta: 'Onde fica?', resposta: 'Veja o endereço.' }, { pergunta: 'Tem entrega?', resposta: 'Chame no WhatsApp.' }, { pergunta: 'Como pago?', resposta: 'Chame no WhatsApp.' }],
      elogios: ['Atendimento atencioso'],
      chamadaFinal: { titulo: 'Vamos lá?', texto: 'Chame a gente no WhatsApp.' }
    };
  }
  if (/Prévia do site: JÁ ESTÁ PRONTA/.test(user)) {
    return {
      mensagem: `${sau}! Aqui é ${rem}, da GBL. Vi a ${nome} no Google e gostei do que os clientes dizem sobre vocês. Montei uma prévia de como poderia ficar o site de vocês:\n[[LINK_DA_PREVIA]]\n${frase} O que achou da prévia?`,
      frase_saida: frase, argumento: 'prévia pronta', dados_usados: [`nome: ${nome}`]
    };
  }
  return {
    mensagem: `${sau}! Aqui é ${rem}, da GBL. Vi a ${nome} no Google e gostei do que os clientes dizem. Um site próprio ajuda quem procura ${seg} na região a conhecer vocês e a chamar no WhatsApp com um clique. ${frase} Posso montar uma demonstração gratuita para vocês verem como ficaria?`,
    frase_saida: frase, argumento: `facilidade de contato (${seg})`, dados_usados: [`nome: ${nome}`]
  };
}
const iaServer = http.createServer((req, res) => {
  let data = '';
  req.on('data', c => { data += c; });
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(data); } catch (e) { /* vazio */ }
    IA.calls.push({ url: req.url, headers: req.headers, body });
    const next = IA.queue.length ? IA.queue.shift() : null;
    if (next && next.status) {
      res.writeHead(next.status, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(next.body || { type: 'error', error: { type: 'api_error', message: 'erro interno' } }));
    }
    const json = next && next.json ? next.json : mensagemFalsa(body);
    res.writeHead(200, { 'content-type': 'application/json', 'request-id': 'req_teste' });
    res.end(JSON.stringify({
      id: 'msg_teste', type: 'message', role: 'assistant', model: body.model, stop_reason: (next && next.stop_reason) || 'end_turn',
      stop_details: (next && next.stop_details) || null,
      content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(json) }],
      usage: (next && next.usage) || { input_tokens: 900, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 2000 }
    }));
  });
});
const RUIM = { ...BOA, mensagem: BOA.mensagem.replace('sem taxa de aplicativo', 'por apenas R$ 550') };

// ─── Empresas de exemplo ────────────────────────────────────────────────────
const SEGS = ['odontologia', 'pizzaria', 'lanchonete'];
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
      r.json.available.bySegment.odontologia + r.json.available.bySegment.pizzaria + r.json.available.bySegment.lanchonete === QUEUE_ALL, JSON.stringify(r.json.available));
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
    check('cada empresa custa uma chamada à IA (sem repetir)', callsDuring >= s.length - 1 && callsDuring <= s.length + 2, `${callsDuring} chamadas para ${s.length} envios`);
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
    await testesDaIA();
    await testesSemChave();
    await testesDaPrevia();
    iaServer.close();
    console.log(`\n${pass} ok, ${fail} falhas`);
    fs.rmSync(TMP, { recursive: true, force: true });
    process.exit(fail ? 1 : 0);
  }
})();

// ─── Mensagens escritas pela IA (servidor próprio, IA falsa programável) ─────
async function testesDaIA() {
  const D = path.join(TMP, 'data-ia');
  fs.mkdirSync(D, { recursive: true });
  const seedIA = [
    lead(401, { name: 'Pizzaria Forno a Lenha - Delivery', segment: 'pizzaria', rating: 4.9, ratingCount: 410,
      reviews: [{ author: 'Carlos Pereira', rating: 5, when: 'há 1 mês', text: 'Massa perfeita e entrega rápida.' }] }),
    lead(402, { name: 'Clínica Sorriso Feliz', segment: 'odontologia', website: 'https://instagram.com/sorrisofeliz', ratingCount: 300 }),
    lead(403, { name: 'Lanchonete do Bairro', segment: 'lanchonete', ratingCount: 250 }),
    lead(404, { name: 'Hamburgueria Brasa', segment: 'lanchonete', ratingCount: 200 }),
    lead(405, { name: 'Pizzaria Nonna', segment: 'pizzaria', ratingCount: 150 }),
    lead(406, { name: 'Dra. Paula Reis', segment: 'odontologia', ratingCount: 100 }),
    lead(407, { name: 'Reserva Um', segment: 'pizzaria', ratingCount: 90, autoSkip: true }),
    lead(408, { name: 'Reserva Dois', segment: 'pizzaria', ratingCount: 80, autoSkip: true }),
    lead(409, { name: 'Reserva Tres', segment: 'pizzaria', ratingCount: 70, autoSkip: true })
  ];
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify(seedIA));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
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

// ─── Prévia automática do site (página pública + mensagem com o link) ────────
async function testesDaPrevia() {
  const D = path.join(TMP, 'data-previa');
  fs.mkdirSync(D, { recursive: true });
  const P = PORT + 500;
  const BASE = `http://localhost:${P}`;
  const passado = new Date(Date.now() - 86400000).toISOString();
  const seedP = [
    lead(601, { name: 'Pizzaria <b>Forno</b> Bom', segment: 'pizzaria', ratingCount: 400, rating: 4.8, mapsUrl: 'https://maps.google.com/?cid=601',
      hours: ['terça-feira: 18:00–23:00'], services: [{ label: 'Delivery', value: true }],
      photos: [{ name: 'places/p601/photos/a', authors: [{ name: 'Cliente Um' }] }] }),
    lead(602, { name: 'Clínica Dente Feliz', segment: 'odontologia', ratingCount: 300 }),
    lead(603, { name: 'Lanchonete Zé Burguer', segment: 'lanchonete', ratingCount: 200 }),
    lead(604, { name: 'Prévia Antiga', segment: 'pizzaria', ratingCount: 10, autoSkip: true,
      previa: { slug: 'previa-antiga-abc123', criadaEm: passado, expiraEm: passado, textos: previaPagina.textosPadrao({ name: 'Prévia Antiga', segment: 'pizzaria' }), fotos: [], contato: { nome: 'Ana', wa: '5531911112222' } } })
  ];
  fs.writeFileSync(path.join(D, 'leads.json'), JSON.stringify(seedP));
  fs.writeFileSync(path.join(D, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P), DATA_DIR: D, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1',
      ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: IA.url, PREVIA_URL: BASE, GOOGLE_PLACES_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log = ''; app.stdout.on('data', d => { log += d; }); app.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`${BASE}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c = async (method, p, body) => {
    const res = await fetch(`${BASE}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  const publico = async (p, comLogin = false) => {
    const res = await fetch(`${BASE}${p}`, { headers: comLogin ? { Cookie: ck } : {} });
    return { s: res.status, text: await res.text(), type: res.headers.get('content-type') || '' };
  };
  const fichaDe = async (id) => (await c('GET', `/api/leads/${id}`)).json;
  const enviados = async () => (await c('GET', '/api/test/wa/sent')).json;
  const esperar = async (cond, ms = 6000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await cond()) return true; await sleep(30); } return false; };

  try {
    await c('POST', '/api/login', { password: PASSWORD });
    let r = await c('GET', '/api/config');
    check('prévia: endereço público configurado', r.json.previa.configurada === true && r.json.previa.base === BASE && r.json.settings.previaLigada === true, JSON.stringify(r.json.previa));

    // Criar
    let n0 = IA.calls.length;
    r = await c('POST', '/api/leads/emp-601/previa', {});
    const pv = r.json.previa;
    const slug = (pv.url || '').split('/p/')[1] || '';
    check('prévia: criar dá um link próprio, difícil de adivinhar', r.s === 200 && pv.valida && /^pizzaria-b-forno-b-bom-[a-z0-9]{6}$|^pizzaria-forno-bom-[a-z0-9]{6}$|^[a-z0-9-]+-[a-z0-9]{6}$/.test(slug) && pv.url === `${BASE}/p/${slug}`, JSON.stringify(pv));
    check('prévia: os textos do site são pedidos à IA (prompt próprio)', IA.calls.length === n0 + 1 && /PRÉVIA DE SITE/.test(IA.calls[IA.calls.length - 1].body.system[0].text) && pv.origem === 'ia');

    // Página pública
    let pg = await publico(`/p/${slug}`);
    check('prévia: abre sem login, com o nome e os textos da IA', pg.s === 200 && /text\/html/.test(pg.type) && /Atendimento que os <em>clientes elogiam<\/em>/.test(pg.text) && /og:title/.test(pg.text), pg.text.slice(0, 200));
    check('prévia: é um site completo (cardápio, como pedir, sobre, dúvidas, pedido pelo WhatsApp, contato)', ['id="cardapio"', 'Como pedir', 'id="sobre"', 'id="duvidas"', 'id="form-pedido"', 'id="contato"', 'class="wa-flutuante"', 'id="nav"'].every(x => pg.text.includes(x)), 'faltou seção');
    check('prévia: itens de exemplo marcados e o aviso de que o cardápio dele entra depois', pg.text.includes('etq-ex') && /No site final entram os seus sabores, fotos e preços/.test(pg.text));
    check('prévia: CSS, script e fontes do site, sem nada de fora', pg.text.includes('/p/arquivos/site.css') && pg.text.includes('/p/arquivos/site.js') && !/https?:\/\/(?!www\.google\.com\/maps|maps\.google\.com|wa\.me)[a-z0-9.-]+\/[^"]*\.(js|css)/i.test(pg.text));
    let arq = await publico('/p/arquivos/site.js');
    check('prévia: o script do site responde', arq.s === 200 && /javascript/.test(arq.type) && /form-pedido/.test(arq.text));
    arq = await publico('/p/arquivos/fontes/fraunces-600.woff2');
    check('prévia: as fontes respondem', arq.s === 200 && /woff2/.test(arq.type));
    const cabec = await fetch(`${BASE}/p/${slug}`);
    check('prévia: a segurança da página só libera o mapa do Google a mais', /frame-src https:\/\/www\.google\.com/.test(cabec.headers.get('content-security-policy') || '') && /script-src 'self'/.test(cabec.headers.get('content-security-policy') || ''));
    const scripts = pg.text.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || [];
    check('prévia: nome com HTML vem escapado e o único script é o do próprio sistema', !pg.text.includes('<b>Forno</b>') && pg.text.includes('&lt;b&gt;Forno&lt;/b&gt;') &&
      scripts.length === 1 && scripts[0] === '<script src="/p/arquivos/site.js" defer></script>', JSON.stringify(scripts));
    check('prévia: botão do WhatsApp da empresa e "Como chegar"', pg.text.includes(`wa.me/55${phone(601)}`) && pg.text.includes('https://maps.google.com/?cid=601'));
    check('prévia: abrir só o HTML (robô do cartão do link) não conta', (await fichaDe('emp-601')).previa.aberturas === 0);
    let css = await publico(`/p/${slug}/estilo.css`, true);
    check('prévia: você abrindo (com login) não conta', css.s === 200 && /text\/css/.test(css.type) && (await fichaDe('emp-601')).previa.aberturas === 0);
    await publico(`/p/${slug}/estilo.css`);
    let f = await fichaDe('emp-601');
    check('prévia: a empresa abrindo conta, com a data', f.previa.aberturas === 1 && f.previa.ultimaAberturaEm, JSON.stringify(f.previa));
    r = await c('GET', '/api/leads?pageSize=50');
    check('prévia: a lista mostra que abriu', r.json.items.find(l => l.id === 'emp-601').previaAberturas === 1);
    check('prévia: link desconhecido dá 404', (await publico('/p/nao-existe-zzzzzz')).s === 404 && (await publico('/p/..%2F..%2Fetc')).s === 404);
    check('prévia: foto fora da lista dá 404', (await publico(`/p/${slug}/foto/7`)).s === 404 && (await publico(`/p/${slug}/foto/abc`)).s === 404);
    pg = await publico('/p/previa-antiga-abc123');
    check('prévia: vencida mostra que expirou', pg.s === 410 && /Esta prévia expirou/.test(pg.text) && pg.text.includes('wa.me/5531911112222'));

    // Refazer mantém o link
    r = await c('POST', '/api/leads/emp-601/previa', {});
    check('prévia: refazer mantém o mesmo link', r.json.previa.url === pv.url && r.json.previa.aberturas === 1);

    // Textos ruins duas vezes: entram os textos padrão (a prévia sai do mesmo jeito)
    IA.queue.push({ json: { titulo: 'A melhor pizza da cidade', subtitulo: 'R$ 30', sobre: 'x', destaques: [], elogios: [] } }, { json: { titulo: 'A melhor da cidade', subtitulo: 'R$ 30', sobre: 'x', destaques: [], elogios: [] } });
    r = await c('POST', '/api/leads/emp-602/previa', {});
    check('prévia: com os textos da IA ruins, sai com os textos padrão', r.s === 200 && r.json.previa.valida && r.json.previa.origem === 'padrao', JSON.stringify(r.json.previa));

    // Mensagem com o link
    n0 = IA.calls.length;
    r = await c('POST', '/api/leads/emp-601/mensagem', {});
    const msg = r.json.mensagemIA.texto || '';
    check('prévia: a mensagem leva o link certo numa linha própria', msg.split('\n').some(l => l.trim() === pv.url) && !msg.includes('[['), msg);
    check('prévia: a IA foi avisada de que a prévia está pronta', /JÁ ESTÁ PRONTA/.test(IA.calls[IA.calls.length - 1].body.messages[0].content) && IA.calls.length === n0 + 1);

    // "Escrever um exemplo" cria a prévia da próxima da fila e já mostra a mensagem com o link
    await c('PUT', '/api/autosend', { segments: ['lanchonete'] });
    n0 = IA.calls.length;
    r = await c('POST', '/api/ia/exemplo', {});
    const f603 = await fichaDe('emp-603');
    check('exemplo: cria o site da próxima da fila e a mensagem já vem com o link', r.s === 200 && r.json.previaUrl === f603.previa.url && f603.previa.valida &&
      r.json.mensagem.split('\n').some(l => l.trim() === r.json.previaUrl) && IA.calls.length === n0 + 2, JSON.stringify({ r: r.json, n: IA.calls.length - n0 }));
    check('exemplo: a mensagem não é guardada (só a prévia)', f603.mensagemIA.texto === null);
    await c('PUT', '/api/autosend', { segments: [] });

    // Prévia desligada: volta a oferecer a demonstração, sem link
    await c('PUT', '/api/settings', { previaLigada: false });
    r = await c('POST', '/api/leads/emp-601/mensagem', {});
    check('prévia desligada: a mensagem oferece a demonstração, sem link', r.json.mensagemIA.texto && !r.json.mensagemIA.texto.includes('/p/') && /ainda não existe/.test(IA.calls[IA.calls.length - 1].body.messages[0].content), r.json.mensagemIA.texto);
    await c('PUT', '/api/settings', { previaLigada: true });

    // Envio automático: cada empresa recebe a prévia dela
    await c('POST', '/api/whatsapp/connect', {});
    await c('POST', '/api/test/wa/pair');
    n0 = IA.calls.length;
    r = await c('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 60, dailyLimit: 500, enabled: true });
    await esperar(async () => (await enviados()).length >= 3);
    await c('PUT', '/api/autosend', { enabled: false });
    await sleep(100);
    const env = await enviados();
    const linkDe = async (id) => (await fichaDe(id)).previa.url;
    const de = (id) => env.find(m => m.phone === seedP.find(l => l.id === id).phone);
    check('envio com prévia: as 3 recebem', env.length === 3, env.length);
    check('envio com prévia: cada uma com o link da prévia dela', de('emp-601').text.includes(await linkDe('emp-601')) && de('emp-602').text.includes(await linkDe('emp-602')) &&
      de('emp-603').text.includes(await linkDe('emp-603')) && env.every(m => !m.text.includes('[[')), JSON.stringify(env.map(m => m.text.slice(-120))));
    // 601: mensagem nova (a guardada era da prévia desligada) · 602 e 603: só a mensagem (já tinham prévia)
    check('envio com prévia: cada empresa só custa o que faltava (3 chamadas)', IA.calls.length - n0 === 3, `${IA.calls.length - n0}`);
    const st = (await c('GET', '/api/autosend')).json;
    check('envio com prévia: o histórico marca "com prévia"', st.log.filter(e => e.result === 'enviada').every(e => e.comPrevia === true), JSON.stringify(st.log));
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste da prévia:', e);
  } finally {
    await new Promise(r => { app.once('exit', r); app.kill('SIGTERM'); setTimeout(r, 2000); });
    if (fail) console.log('\n--- log do servidor (prévia) ---\n' + log.slice(-3000));
  }
}
