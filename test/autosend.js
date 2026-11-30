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
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, ADMIN_PASSWORD: PASSWORD, NODE_ENV: 'test', WHATSAPP_FAKE: '1', AUTOSEND_FAST: '1' },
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
    console.log(`\n${pass} ok, ${fail} falhas`);
    fs.rmSync(TMP, { recursive: true, force: true });
    process.exit(fail ? 1 : 0);
  }
})();
