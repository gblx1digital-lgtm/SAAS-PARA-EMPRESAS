/**
 * Testes do envio automático com WhatsApp SIMULADO e tempo acelerado (600x):
 * 1 minuto = 0,1 s · 1 hora = 6 s. Rode com: npm test
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const messages = require('../src/messages');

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
check('elogio só com nota alta', /nota 5,0 no Google, com 176 avaliações/.test(messages.praise({ rating: 5, ratingCount: 176 })) &&
  messages.praise({ rating: 4.2, ratingCount: 300 }) === '' && messages.praise({ rating: 5, ratingCount: 3 }) === '');
check('variável escrita errado é detectada', messages.unknownVariables('Oi {nome}, {nomee} {Nome}').join() === 'nomee,Nome');
for (const [id, tpl] of Object.entries(messages.DEFAULT_TEMPLATES)) {
  const out = messages.variants(tpl).map((_, i, all) => messages.build({ name: 'X', segment: id, rating: 3 }, { senderName: 'Ana' }, new Date(), () => i / all.length));
  check(`mensagem padrão de ${id}: 2 versões, sem chaves e sem linha sobrando`, out.length === 2 && out.every(m => !/[{}]/.test(m) && !/\n{3}/.test(m) && !/ {2}/.test(m)), JSON.stringify(out));
}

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
  const app = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', GOOGLE_TTS_API_KEY: '', GOOGLE_PLACES_API_KEY: '' },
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
    check('próximo da fila é o de maior prioridade, com a mensagem', r.json.next[0].id === 'emp-109' && /Parabéns pela nota 4,9/.test(r.json.next[0].message), JSON.stringify(r.json.next[0]));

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

    // Mensagens editáveis
    r = await call('PUT', '/api/settings', { templates: { pizzaria: 'Oi {nomee}!' } });
    check('variável escrita errado é recusada', r.s === 400 && /\{nomee\}/.test(r.json.error), JSON.stringify(r.json));
    r = await call('POST', '/api/autosend/exemplo', { segment: 'odontologia' });
    check('exemplo usa a próxima empresa do nicho e mostra as 2 versões', r.json.lead.name.startsWith('Dra. Nota Alta') && r.json.versions === 2 &&
      r.json.messages.every(m => /Aqui é Ana, da GBL/.test(m) && /Dra\. Nota Alta /.test(m) && !/Estética/.test(m)), JSON.stringify(r.json));
    r = await call('POST', '/api/autosend/exemplo', { segment: 'pizzaria', template: '{saudacao}, {nome}! {elogio}' });
    check('exemplo com texto ainda não salvo (nota baixa: sem elogio)', r.json.messages.length === 1 && /^(Bom dia|Boa tarde|Boa noite), Empresa \d+!$/.test(r.json.messages[0]), JSON.stringify(r.json.messages));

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

    // Com áudio e sem gravação (fonte padrão), não liga
    r = await call('PUT', '/api/autosend', { mode: 'audio', enabled: true });
    check('com áudio e sem gravação, não liga (e diz para gravar)', r.s === 400 && /Grave o seu áudio/.test(r.json.error), JSON.stringify(r.json));
    // Com a voz do computador e sem a chave, também não liga
    await call('PUT', '/api/settings', { audioFonte: 'voz' });
    r = await call('PUT', '/api/autosend', { mode: 'audio', enabled: true });
    check('com áudio e sem chave da voz, não liga (e diz o motivo)', r.s === 400 && /voz não está funcionando/.test(r.json.error) && /Falta a chave/.test(r.json.error), JSON.stringify(r.json));
    await call('PUT', '/api/settings', { audioFonte: 'gravacao' });
    r = await call('PUT', '/api/autosend', { mode: 'texto' });
    check('volta para "Só texto"', r.json.config.mode === 'texto' && r.json.config.enabled === false);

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
    const t0 = Date.now();
    await call('PUT', '/api/autosend', { enabled: true });
    await sleep(HOUR * 1.5);
    await call('PUT', '/api/autosend', { enabled: false });
    await sleep(100);
    const s = await sent();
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
    const bySeg = (seg) => s.filter(m => seed.find(l => l.phone === m.phone)?.segment === seg);
    check('mensagem do nicho certo', bySeg('pizzaria').every(m => /pizzarias/.test(m.text)) && bySeg('lanchonete').every(m => /lanchonetes/.test(m.text)) &&
      bySeg('odontologia').every(m => /consultórios odontológicos|dentistas/.test(m.text)) && bySeg('pizzaria').length > 3);
    check('mensagem com saudação, seu nome e nome da empresa', s.every(m => /^(Bom dia|Boa tarde|Boa noite)! .*Aqui é Ana, da GBL\./.test(m.text) && /Empresa \d+|Dra\. Nota Alta|Só Instagram/.test(m.text)), s[1].text.slice(0, 80));
    check('nenhuma mensagem sai com {variável} ou espaço sobrando', s.every(m => !/[{}]/.test(m.text) && !/ {2}/.test(m.text)));
    check('elogio só para nota alta', /Parabéns pela nota 4,9 no Google, com 300 avaliações!/.test(s[0].text) && s.slice(1).every(m => !/Parabéns/.test(m.text)));
    check('slogan tirado do nome', !/Estética/.test(s[0].text));
    check('as duas versões da mensagem são usadas', new Set(s.map(m => m.text.split('\n')[0].includes('Tudo bem?'))).size === 2);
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
  }
  await testesDoAudio();
  await testesDaGravacao();
  console.log(`\n${pass} ok, ${fail} falhas`);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})();

// ─── Áudio com voz do computador (voz do Google SIMULADA) ───────────────────
async function testesDoAudio() {
  const http = require('http');
  const OGG = fs.readFileSync(path.join(__dirname, 'fixtures', 'voz.ogg'));
  const tts = { calls: [], falharTudo: false };
  const vozFake = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.headers['x-goog-api-key'] !== 'chave-voz-teste') { res.writeHead(400); return res.end(JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } })); }
      if (req.method === 'GET' && req.url === '/v1/voices?languageCode=pt-BR') {
        return res.end(JSON.stringify({ voices: [
          { languageCodes: ['pt-BR'], name: 'pt-BR-Standard-A', ssmlGender: 'FEMALE' },
          { languageCodes: ['pt-BR'], name: 'pt-BR-Chirp3-HD-Charon', ssmlGender: 'MALE' },
          { languageCodes: ['pt-BR'], name: 'pt-BR-Chirp3-HD-Aoede', ssmlGender: 'FEMALE' },
          { languageCodes: ['en-US'], name: 'en-US-Chirp3-HD-Puck', ssmlGender: 'MALE' }
        ] }));
      }
      if (req.method === 'POST' && req.url === '/v1/text:synthesize') {
        const b = JSON.parse(body);
        tts.calls.push(b);
        if (/Acesso Negado/.test(b.input.text)) {
          // Resposta real do Google quando a chave não está liberada para a voz
          res.writeHead(403);
          return res.end(JSON.stringify({ error: { code: 403, status: 'PERMISSION_DENIED', message: 'Permission denied on the service.', details: [{ reason: 'ACCESS_DENIED', metadata: { service: 'texttospeech.googleapis.com' } }] } }));
        }
        if (tts.falharTudo || /Sem Voz/.test(b.input.text)) {
          res.writeHead(403);
          return res.end(JSON.stringify({ error: { code: 403, status: 'PERMISSION_DENIED', message: 'Cloud Text-to-Speech API has not been used in project 123 before or it is disabled.', details: [{ reason: 'SERVICE_DISABLED' }] } }));
        }
        return res.end(JSON.stringify({ audioContent: OGG.toString('base64') }));
      }
      res.writeHead(404); res.end('{}');
    });
  });
  await new Promise(r => vozFake.listen(0, '127.0.0.1', r));
  const D2 = path.join(TMP, 'data-audio');
  fs.mkdirSync(D2, { recursive: true });
  const seed2 = [lead(201, { name: 'PIZZARIA DO ZÉ - DELIVERY', segment: 'pizzaria', rating: 4.8, ratingCount: 120 })];
  for (let i = 202; i <= 212; i++) seed2.push(lead(i, { city: 'Joinville' }));
  seed2.push(lead(220, { name: 'Lanchonete Sem Voz A', segment: 'lanchonete', city: 'Itaúna' }));
  seed2.push(lead(221, { name: 'Pizzaria Sem Voz B', segment: 'pizzaria', city: 'Itaúna' }));
  fs.writeFileSync(path.join(D2, 'leads.json'), JSON.stringify(seed2));
  fs.writeFileSync(path.join(D2, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
  const P2 = PORT + 100;
  const app2 = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P2), DATA_DIR: D2, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1',
      GOOGLE_TTS_API_KEY: 'chave-voz-teste', GOOGLE_PLACES_API_KEY: '', TTS_BASE_URL: `http://127.0.0.1:${vozFake.address().port}` },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log2 = ''; app2.stdout.on('data', d => { log2 += d; }); app2.stderr.on('data', d => { log2 += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P2}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c2 = async (method, p, body) => {
    const res = await fetch(`http://localhost:${P2}${p}`, { method, headers: { 'Content-Type': 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => null);
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json };
  };
  const enviados = async () => (await c2('GET', '/api/test/wa/sent')).json;
  const esperar = async (cond, ms = 3000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await cond()) return true; await sleep(30); } return false; };
  const desligar = async () => { await c2('PUT', '/api/autosend', { enabled: false }); await sleep(150); };

  try {
    await c2('POST', '/api/login', { password: PASSWORD });
    let r = await c2('PUT', '/api/settings', { audioFonte: 'voz' });
    check('áudio: escolher a voz do computador como fonte', r.json.audioFonte === 'voz', r.json.audioFonte);

    // Vozes
    r = await c2('GET', '/api/voz/vozes');
    check('áudio: lista só vozes em português do Brasil, as mais naturais primeiro', r.s === 200 && r.json.vozes.length === 3 &&
      r.json.vozes[0].name === 'pt-BR-Chirp3-HD-Aoede' && /feminina · Chirp 3 HD/.test(r.json.vozes[0].label) && r.json.vozes[2].name === 'pt-BR-Standard-A', JSON.stringify(r.json));
    r = await c2('PUT', '/api/settings', { voz: { voice: 'pt-BR-Chirp3-HD-Aoede', rate: 1.1 } });
    check('áudio: escolher a voz e a velocidade', r.json.voz.voice === 'pt-BR-Chirp3-HD-Aoede' && r.json.voz.rate === 1.1, JSON.stringify(r.json.voz));
    r = await c2('PUT', '/api/settings', { voz: { voice: 'voz qualquer; rm' } });
    check('áudio: voz inválida é recusada', r.s === 400);
    r = await c2('PUT', '/api/settings', { audioTemplates: { pizzaria: 'Oi {nomee}' } });
    check('áudio: variável escrita errado no texto do áudio é recusada', r.s === 400 && /\{nomee\}/.test(r.json.error), JSON.stringify(r.json));
    r = await c2('PUT', '/api/settings', { audioIntro: 'Oi {Nome}' });
    check('áudio: variável errada no texto antes do áudio é recusada', r.s === 400);

    // Ouvir exemplo
    let antes = tts.calls.length;
    r = await c2('POST', '/api/autosend/audio-exemplo', { segment: 'pizzaria' });
    const pedido = tts.calls[tts.calls.length - 1];
    check('áudio: "Ouvir exemplo" devolve o áudio da voz', r.s === 200 && r.json.audioBase64 === OGG.toString('base64'), r.s);
    check('áudio: fala o nome sem slogan e sem MAIÚSCULAS, com elogio e sem {variável}', /Pizzaria do Zé/.test(r.json.texto) && !/DELIVERY|ZÉ/.test(r.json.texto) &&
      /Parabéns pela nota 4,8/.test(r.json.texto) && /Meu nome é Ana/.test(r.json.texto) && !/[{}]/.test(r.json.texto), r.json.texto);
    check('áudio: pede ao Google em OGG/Opus, com a voz e a velocidade escolhidas', pedido.input.text === r.json.texto && pedido.voice.name === 'pt-BR-Chirp3-HD-Aoede' &&
      pedido.voice.languageCode === 'pt-BR' && pedido.audioConfig.audioEncoding === 'OGG_OPUS' && pedido.audioConfig.speakingRate === 1.1, JSON.stringify(pedido));
    antes = tts.calls.length;
    await c2('POST', '/api/autosend/audio-exemplo', { segment: 'pizzaria' });
    check('áudio: o mesmo texto não é pago duas vezes (fica guardado)', tts.calls.length === antes, tts.calls.length - antes);
    r = await c2('POST', '/api/autosend/audio-exemplo', { segment: 'odontologia', script: 'Acesso Negado para {nome}' });
    check('áudio: chave recusada pelo Google para a voz: explica o que ativar', r.s === 400 && /recusou a chave para a voz/.test(r.json.error) && /Restrições de API/.test(r.json.error), JSON.stringify(r.json));

    // Conectar e regras
    await c2('POST', '/api/whatsapp/connect', {});
    await c2('POST', '/api/test/wa/pair');
    r = await c2('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 60, dailyLimit: 3, cities: ['Joinville', 'Blumenau'], mode: 'texto_audio', enabled: true });
    check('áudio: liga no modo "Texto e depois áudio"', r.s === 200 && r.json.config.mode === 'texto_audio' && r.json.config.enabled === true, JSON.stringify(r.json));
    await esperar(async () => (await c2('GET', '/api/autosend')).json.status.state === 'limite_dia');
    await desligar();
    let s1 = await enviados();
    check('áudio: limite do dia conta empresas (3 empresas, cada uma com texto e áudio)', s1.length === 3, s1.length);
    check('áudio: cada envio tem o texto curto e depois o áudio', s1.every(m => /Segue um áudio rapidinho sobre/.test(m.text) && m.audioBytes === OGG.length), JSON.stringify(s1.map(m => [m.text && m.text.slice(0, 30), m.audioBytes])));
    check('áudio: maior prioridade primeiro', s1[0].phone === phone(201) && /Pizzaria do Zé/.test(s1[0].text), s1[0].phone);
    r = await c2('GET', '/api/autosend');
    check('áudio: histórico marca "texto e áudio"', r.json.log.filter(e => e.result === 'enviada').every(e => e.com === 'texto+audio'), JSON.stringify(r.json.log.slice(0, 3)));
    let d = (await c2('GET', '/api/leads/emp-201')).json;
    check('áudio: a empresa guarda o texto e o que o áudio falou', d.status === 'contatado' && /Segue um áudio/.test(d.autoMessage) && /Meu nome é Ana/.test(d.autoAudioText), JSON.stringify({ m: d.autoMessage, a: d.autoAudioText }));

    // Só áudio
    await c2('PUT', '/api/autosend', { dailyLimit: 500, mode: 'audio', enabled: true });
    await esperar(async () => (await enviados()).length >= 5);
    await desligar();
    let s2 = (await enviados()).slice(3);
    check('áudio: "Só áudio" manda só o áudio', s2.length >= 2 && s2.every(m => m.text === null && m.audioBytes === OGG.length), JSON.stringify(s2));
    r = await c2('GET', '/api/autosend');
    check('áudio: histórico marca "só áudio"', r.json.log[0].com === 'audio', JSON.stringify(r.json.log[0]));

    // Voz falhou em "Texto e depois áudio": manda a mensagem de texto completa
    let n0 = (await enviados()).length;
    await c2('PUT', '/api/autosend', { mode: 'texto_audio', cities: ['Itaúna'], segments: ['lanchonete'], enabled: true });
    await esperar(async () => (await enviados()).length > n0);
    await desligar();
    let m = (await enviados())[n0];
    check('áudio: se a voz falha, vai a mensagem de texto completa no lugar', m && m.phone === phone(220) && m.audioBytes === 0 && /lanchonetes/.test(m.text) && !/Segue um áudio/.test(m.text), JSON.stringify(m));
    r = await c2('GET', '/api/autosend');
    check('áudio: o histórico avisa que foi sem áudio', r.json.log[0].com === 'texto' && /Sem áudio/.test(r.json.log[0].aviso || '') && /Cloud Text-to-Speech/.test(r.json.log[0].aviso || ''), JSON.stringify(r.json.log[0]));

    // Voz falhou em "Só áudio": conta erro, volta para a fila e pausa com 3 erros
    n0 = (await enviados()).length;
    await c2('PUT', '/api/autosend', { mode: 'audio', segments: ['pizzaria'], enabled: true });
    await esperar(async () => (await c2('GET', '/api/autosend')).json.status.enabled === false, 4000);
    r = await c2('GET', '/api/autosend');
    d = (await c2('GET', '/api/leads/emp-221')).json;
    check('áudio: "Só áudio" com a voz falhando pausa depois de 3 erros', r.json.status.enabled === false && /Pausado automaticamente/.test(r.json.status.message) && /Voz:/.test(r.json.status.message), r.json.status.message);
    check('áudio: nada foi enviado e a empresa voltou para a fila', (await enviados()).length === n0 && !d.contactedAt && d.status === 'novo' &&
      r.json.log.slice(0, 3).every(e => e.result === 'erro' && /Voz:/.test(e.error)), JSON.stringify(r.json.log.slice(0, 3)));

    // Ligar com a voz quebrada
    await c2('PUT', '/api/autosend', { mode: 'texto_audio', segments: [], cities: ['Joinville', 'Blumenau'] });
    tts.falharTudo = true;
    r = await c2('PUT', '/api/autosend', { enabled: true });
    tts.falharTudo = false;
    check('áudio: com a voz quebrada, não liga e explica o que fazer', r.s === 400 && /Cloud Text-to-Speech/.test(r.json.error) && /Ative/.test(r.json.error), JSON.stringify(r.json));

    // O texto foi e só o áudio falhou: a empresa já recebeu, não volta para a fila
    await c2('POST', '/api/test/wa/fail-audio', { n: 1 });
    n0 = (await enviados()).length;
    r = await c2('PUT', '/api/autosend', { enabled: true });
    await esperar(async () => (await enviados()).length > n0);
    await desligar();
    m = (await enviados())[n0];
    d = (await c2('GET', `/api/leads/${seed2.find(l => l.phone === m.phone).id}`)).json;
    r = await c2('GET', '/api/autosend');
    const e1 = r.json.log.find(e => e.phone === m.phone);
    check('áudio: texto foi e áudio falhou: conta como enviada, sem voltar para a fila', d.status === 'contatado' && d.contactedAt && e1.result === 'enviada' && e1.com === 'texto' && /O áudio não foi/.test(e1.aviso || ''), JSON.stringify(e1));

    // Teste para o seu WhatsApp
    const filaAntes = (await c2('GET', '/api/autosend')).json.status.queue;
    r = await c2('POST', '/api/autosend/teste', { phone: '(13) 99999-8888', mode: 'texto_audio', segment: 'pizzaria' });
    m = (await enviados()).slice(-1)[0];
    check('áudio: "Enviar teste" manda texto e áudio para o seu número', r.s === 200 && r.json.foiAudio && m.phone === '13999998888' && /Segue um áudio/.test(m.text) && m.audioBytes === OGG.length, JSON.stringify(r.json));
    check('áudio: o teste não mexe nas empresas nem na fila', (await c2('GET', '/api/autosend')).json.status.queue === filaAntes);
    r = await c2('POST', '/api/autosend/teste', { phone: '123' });
    check('áudio: teste com número inválido é recusado', r.s === 400 && /Número inválido/.test(r.json.error));
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste do áudio:', e);
  } finally {
    await new Promise(r => { app2.once('exit', r); app2.kill('SIGTERM'); setTimeout(r, 2000); });
    vozFake.close();
    if (fail) console.log('\n--- log do servidor (áudio) ---\n' + log2.slice(-3000));
  }
}

// ─── Áudio gravado com a sua voz (ffmpeg de verdade, WhatsApp simulado) ──────
async function testesDaGravacao() {
  const { execFileSync } = require('child_process');
  const D3 = path.join(TMP, 'data-gravacao');
  const AUD = path.join(TMP, 'audios');
  fs.mkdirSync(D3, { recursive: true });
  fs.mkdirSync(AUD, { recursive: true });
  const gerar = (nome, filtro, ext) => {
    const f = path.join(AUD, `${nome}.${ext}`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', filtro, ...(ext === 'webm' ? ['-c:a', 'libopus'] : ext === 'wav' ? ['-ac', '1', '-ar', '16000'] : []), f]);
    return fs.readFileSync(f);
  };
  // 1 s de silêncio + 4 s de voz (tom) + 1 s de silêncio, como uma gravação de verdade
  const fala = (hz) => `sine=frequency=${hz}:duration=4,adelay=1000,apad=pad_dur=1`;
  const webm = gerar('fala', fala(300), 'webm');
  const webm2 = gerar('fala2', fala(450), 'webm');
  const webm3 = gerar('fala3', fala(520), 'webm');
  const pizza = gerar('pizza', fala(700), 'webm');
  const curto = gerar('curto', 'sine=frequency=300:duration=1', 'wav');
  const mudo = gerar('mudo', 'anullsrc=r=48000:cl=mono,atrim=duration=5', 'wav');
  const longo = gerar('longo', 'sine=frequency=300:duration=125', 'wav');

  const seed3 = [];
  for (let i = 301; i <= 309; i++) seed3.push(lead(i, { city: 'Joinville' }));
  fs.writeFileSync(path.join(D3, 'leads.json'), JSON.stringify(seed3));
  fs.writeFileSync(path.join(D3, 'settings.json'), JSON.stringify({ senderName: 'Ana' }));
  const P3 = PORT + 200;
  const app3 = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(P3), DATA_DIR: D3, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1', GOOGLE_TTS_API_KEY: '', GOOGLE_PLACES_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let log3 = ''; app3.stdout.on('data', d => { log3 += d; }); app3.stderr.on('data', d => { log3 += d; });
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${P3}/api/health`); break; } catch (e) { await sleep(100); } }
  let ck = '';
  const c3 = async (method, p, body, tipo) => {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(`http://localhost:${P3}${p}`, { method, headers: { 'Content-Type': raw ? (tipo || 'audio/webm') : 'application/json', ...(ck ? { Cookie: ck } : {}) }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
    const type = res.headers.get('content-type') || '';
    const json = type.includes('json') ? await res.json().catch(() => null) : null;
    const bin = !type.includes('json') ? Buffer.from(await res.arrayBuffer()) : null;
    if (!ck) ck = (res.headers.get('set-cookie') || '').split(';')[0];
    return { s: res.status, json, bin, type };
  };
  const enviados = async () => (await c3('GET', '/api/test/wa/sent')).json;
  const esperar = async (cond, ms = 3000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await cond()) return true; await sleep(30); } return false; };
  const desligar = async () => { await c3('PUT', '/api/autosend', { enabled: false }); await sleep(150); };

  try {
    await c3('POST', '/api/login', { password: PASSWORD });
    let r = await c3('GET', '/api/config');
    check('gravação: a fonte padrão do áudio é a sua gravação', r.json.settings.audioFonte === 'gravacao' && r.json.settings.gravacoes.geral.length === 0, JSON.stringify(r.json.settings.audioFonte));

    // Salvar: converte para OGG/Opus e tira o silêncio
    r = await c3('POST', '/api/gravacoes/geral', webm);
    const g1 = r.json && r.json.gravacoes.geral[0];
    check('gravação: áudio do navegador (webm) é salvo', r.s === 200 && g1 && g1.seconds >= 3.6 && g1.seconds <= 5, JSON.stringify(r.json));
    r = await c3('GET', `/api/gravacoes/geral/${g1.id}.ogg`);
    fs.writeFileSync(path.join(AUD, 'salvo.ogg'), r.bin);
    const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels:format=format_name', '-of', 'json', path.join(AUD, 'salvo.ogg')]).toString());
    check('gravação: vira OGG/Opus mono 48 kHz (o formato do WhatsApp)', r.s === 200 && /audio\/ogg/.test(r.type) && info.format.format_name === 'ogg' &&
      info.streams[0].codec_name === 'opus' && info.streams[0].channels === 1 && info.streams[0].sample_rate === '48000', JSON.stringify(info));
    check('gravação: o silêncio do começo e do fim sai (6 s viram uns 4 s)', g1.seconds < 5, g1.seconds);
    r = await c3('POST', '/api/gravacoes/geral', curto, 'audio/wav');
    check('gravação: áudio curto demais é recusado', r.s === 400 && /curto demais/.test(r.json.error), JSON.stringify(r.json));
    r = await c3('POST', '/api/gravacoes/geral', mudo, 'audio/wav');
    check('gravação: gravação sem voz (microfone mudo) é recusada', r.s === 400 && /Não deu para ouvir a sua voz/.test(r.json.error), JSON.stringify(r.json));
    const t0 = Date.now();
    r = await c3('POST', '/api/gravacoes/geral', longo, 'audio/wav');
    check('gravação: áudio de mais de 2 minutos é recusado', r.s === 400 && /passou de 2 minutos \(125 s\)/.test(r.json.error), JSON.stringify(r.json));
    check('gravação: e a conferência é rápida', Date.now() - t0 < 15000, `${Date.now() - t0} ms`);
    // Como o webm do navegador: gravado "ao vivo", sem a duração no arquivo
    const longoSemDuracao = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=200', '-c:a', 'libopus', '-f', 'webm', 'pipe:1'], { maxBuffer: 32 * 1024 * 1024 });
    r = await c3('POST', '/api/gravacoes/geral', longoSemDuracao);
    check('gravação: áudio longo do navegador também é recusado', r.s === 400 && /passou de 2 minutos/.test(r.json.error), JSON.stringify(r.json));
    r = await c3('POST', '/api/gravacoes/geral', Buffer.from('isto não é um áudio'), 'application/octet-stream');
    check('gravação: arquivo que não é áudio é recusado', r.s === 400 && /Não consegui ler/.test(r.json.error), JSON.stringify(r.json));
    r = await c3('POST', '/api/gravacoes/geral', Buffer.alloc(16 * 1024 * 1024, 1), 'audio/wav');
    check('gravação: arquivo grande demais é recusado', r.s === 413 && /grande demais/.test(r.json.error), r.s);
    r = await c3('POST', '/api/gravacoes/qualquer', webm);
    check('gravação: espaço inválido é recusado', r.s === 400);

    // Versões
    await c3('POST', '/api/gravacoes/geral', webm2);
    r = await c3('POST', '/api/gravacoes/geral', webm3);
    const v3 = r.json.gravacoes.geral;
    r = await c3('POST', '/api/gravacoes/geral', webm);
    check('gravação: até 3 versões', v3.length === 3 && r.s === 400 && /Já tem 3 versões/.test(r.json.error), JSON.stringify(r.json));
    r = await c3('DELETE', `/api/gravacoes/geral/${v3[2].id}`);
    check('gravação: apagar uma versão', r.s === 200 && r.json.gravacoes.geral.length === 2 && (await c3('GET', `/api/gravacoes/geral/${v3[2].id}.ogg`)).s === 404, JSON.stringify(r.json));
    await sleep(1300); // o servidor grava a lista em até 1 s
    const sorteio = JSON.parse(execFileSync(process.execPath, ['-e', `const g = require('./src/gravacoes');
      console.log(JSON.stringify([g.escolher('odontologia', () => 0), g.escolher('odontologia', () => 0.99), g.escolher('pizzaria', () => 0.5)].map(x => x && [x.espaco, x.versao, x.buffer.length])));`],
    { cwd: ROOT, env: { ...process.env, DATA_DIR: D3 } }).toString());
    check('gravação: o robô sorteia entre as versões (e nicho sem gravação usa a geral)', sorteio[0][1] === 1 && sorteio[1][1] === 2 && sorteio[2][0] === 'geral' && sorteio[0][2] !== sorteio[1][2], JSON.stringify(sorteio));
    r = await c3('POST', '/api/gravacoes/pizzaria', pizza);
    check('gravação: gravação própria de um nicho', r.s === 200 && r.json.gravacoes.pizzaria.length === 1);
    const tamanho = {};
    for (const [esp, lst] of Object.entries(r.json.gravacoes)) for (const g of lst) tamanho[`${esp}:${g.id}`] = (await c3('GET', `/api/gravacoes/${esp}/${g.id}.ogg`)).bin.length;

    // Envio: texto curto com o nome + a sua gravação (a do nicho, ou a geral)
    await c3('POST', '/api/whatsapp/connect', {});
    await c3('POST', '/api/test/wa/pair');
    r = await c3('PUT', '/api/autosend', { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6], hourlyLimit: 60, dailyLimit: 500, mode: 'texto_audio', enabled: true });
    check('gravação: liga com a gravação geral', r.s === 200 && r.json.config.enabled === true, JSON.stringify(r.json.error || r.json.status));
    check('gravação: a próxima da fila mostra que vai a sua gravação', /Sua gravação/.test(r.json.next[0].audioText || ''), JSON.stringify(r.json.next[0]));
    await esperar(async () => (await enviados()).length >= 5);
    await desligar();
    const s = await enviados();
    const doNicho = (m, seg) => seed3.find(l => l.phone === m.phone).segment === seg;
    const pizzaBytes = Object.entries(tamanho).filter(([k]) => k.startsWith('pizzaria:')).map(([, v]) => v);
    const geralBytes = Object.entries(tamanho).filter(([k]) => k.startsWith('geral:')).map(([, v]) => v);
    check('gravação: cada envio tem o texto curto com o nome e a gravação', s.length >= 5 && s.every(m => /Segue um áudio rapidinho sobre Empresa \d+/.test(m.text) && m.audioBytes > 0), JSON.stringify(s));
    check('gravação: pizzaria recebe a gravação dela; os outros, a geral', s.filter(m => doNicho(m, 'pizzaria')).every(m => pizzaBytes.includes(m.audioBytes)) &&
      s.filter(m => !doNicho(m, 'pizzaria')).every(m => geralBytes.includes(m.audioBytes)) && s.some(m => doNicho(m, 'pizzaria')), JSON.stringify(s.map(m => m.audioBytes)));
    r = await c3('GET', '/api/autosend');
    const env1 = r.json.log.find(e => e.result === 'enviada');
    const lead1 = (await c3('GET', `/api/leads/${env1.leadId}`)).json;
    check('gravação: histórico marca "texto e áudio" e a ficha diz qual gravação foi', env1.com === 'texto+audio' && /Sua gravação \((geral|Pizzaria), versão \d/.test(lead1.autoAudioText), lead1.autoAudioText);

    // Só áudio
    let n0 = (await enviados()).length;
    await c3('PUT', '/api/autosend', { mode: 'audio', enabled: true });
    await esperar(async () => (await enviados()).length >= n0 + 2);
    await desligar();
    check('gravação: "Só áudio" manda só a gravação', (await enviados()).slice(n0).every(m => m.text === null && m.audioBytes > 0));

    // Teste para o seu número
    r = await c3('POST', '/api/autosend/teste', { phone: '(13) 99999-8888', mode: 'audio', segment: 'pizzaria' });
    let m = (await enviados()).slice(-1)[0];
    check('gravação: "Enviar teste" usa a sua gravação', r.s === 200 && r.json.foiAudio && m.phone === '13999998888' && pizzaBytes.includes(m.audioBytes), JSON.stringify(r.json));

    // Sem gravação para algum nicho
    for (const g of (await c3('GET', '/api/config')).json.settings.gravacoes.geral) await c3('DELETE', `/api/gravacoes/geral/${g.id}`);
    r = await c3('PUT', '/api/autosend', { mode: 'texto_audio', enabled: true });
    check('gravação: sem a geral, não liga e diz quais nichos faltam', r.s === 400 && /Odontologia/.test(r.json.error) && /Lanchonete/.test(r.json.error) && !/Pizzaria/.test(r.json.error), JSON.stringify(r.json));
    r = await c3('PUT', '/api/autosend', { segments: ['pizzaria'], mode: 'texto_audio', enabled: true });
    check('gravação: só pizzarias (que tem gravação própria) liga', r.s === 200 && r.json.config.enabled === true, JSON.stringify(r.json.error));
    await desligar();
  } catch (e) {
    fail++; console.log('FAIL erro inesperado no teste da gravação:', e);
  } finally {
    await new Promise(r => { app3.once('exit', r); app3.kill('SIGTERM'); setTimeout(r, 2000); });
    if (fail) console.log('\n--- log do servidor (gravação) ---\n' + log3.slice(-3000));
  }
}
