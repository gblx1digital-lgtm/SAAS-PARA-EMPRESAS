/**
 * Testes do agendamento e do painel do consultório (odontologia), sem internet e sem navegador:
 * - motor: atendimento confirmado na hora ou pelo consultório; o pedido que aguarda ("pendente") segura o horário,
 *   entra no limite por paciente e o paciente pode cancelar; confirmar e recusar (só o consultório); o pedido que
 *   passa do horário sem resposta vira "não confirmado"; remarcar um atendimento que o consultório confirma volta
 *   a aguardar; um atendimento por consulta, sem preço e sem combo; os textos com o vocabulário do consultório;
 * - a barbearia continua igual: sem o nicho, nada aguarda confirmação e os textos são os de sempre;
 * - dados da demonstração: tudo fictício e marcado, sem preço, sem telefone e sem dado de saúde, sem conflito,
 *   duas solicitações aguardando, uma dentista só quando o nome é de uma pessoa (e a etapa do profissional some);
 * - páginas do agendamento e do painel: o vocabulário do consultório, os ícones próprios, sem estilo nem script em
 *   linha, e as da barbearia sem nada do consultório.
 * O fluxo no navegador fica na conferência visual (celular, tablet e computador).
 */
const M = require('../src/agenda/motor');
const exemplo = require('../src/agenda/exemplo');
const paginas = require('../src/agenda/paginas');
const pj = require('../src/site/projeto');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));

// ─── 1. Motor (consultório) ──────────────────────────────────────────────────
// 2026-12-08 é uma terça-feira. Consultório de segunda a sexta, das 8h às 18h.
function consultorio() {
  const dias = { 0: [], 1: [[480, 1080]], 2: [[480, 1080]], 3: [[480, 1080]], 4: [[480, 1080]], 5: [[480, 1080]], 6: [] };
  return {
    nicho: 'odontologia',
    config: { fuso: 'America/Sao_Paulo', passoMin: 15, intervaloMin: 0, antecedenciaMin: 60, horizonteDias: 45, multiplos: false, cancelamentoHoras: 24,
      funcionamento: dias, feriados: [], especiais: [], bloqueios: [] },
    servicos: [
      { id: 'av', nome: 'Avaliação', duracao: 30, preco: null, itens: [], ativo: true, confirmacao: 'automatica' },
      { id: 'canal', nome: 'Avaliação para tratamento de canal', duracao: 30, preco: null, itens: [], ativo: true, confirmacao: 'consultorio' },
      { id: 'ret', nome: 'Consulta de retorno', duracao: 30, preco: null, itens: [], ativo: true, confirmacao: 'consultorio' }
    ],
    profissionais: [
      { id: 'p1', nome: 'Dra. Helena', servicos: ['av', 'canal', 'ret'], intervalos: [], folgas: [], ferias: [], ativo: true },
      { id: 'p2', nome: 'Dr. Paulo', servicos: ['av', 'canal'], intervalos: [], folgas: [], ferias: [], ativo: true }
    ],
    agendamentos: []
  };
}
const AGORA = { data: '2026-12-08', min: 9 * 60 }; // terça, 9h
let seq = 7;
const aleatorio = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);
const paciente = { nome: 'Paciente Teste', whats: '(11) 98765-4321' };
const doPaciente = (db, acao, d, o = {}) => M.executar(db, acao, d, { agora: AGORA, aleatorio, origem: 'site', ...o });
const doConsultorio = (db, acao, d, o = {}) => M.executar(db, acao, d, { agora: AGORA, aleatorio, porDono: true, origem: 'painel', ...o });
const livres = (db, o) => M.horariosLivres(db, { agora: AGORA, ...o }).map(s => s.ini);

{
  const db = consultorio();
  const a = doPaciente(db, 'agendar', { servicos: ['av'], profissional: 'p1', data: '2026-12-09', ini: 600, cliente: paciente });
  check('motor: atendimento com confirmação na hora fica confirmado (histórico "criado")',
    a.ok && a.agendamento.status === 'confirmado' && a.agendamento.historico[0].acao === 'criado', JSON.stringify(a.erros));
  const b = doPaciente(db, 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-09', ini: 660, cliente: { nome: 'Outra Pessoa', whats: '11912345678' } });
  check('motor: atendimento que o consultório confirma chega como pedido ("pendente", histórico "solicitado")',
    b.ok && b.agendamento.status === 'pendente' && b.agendamento.historico[0].acao === 'solicitado', JSON.stringify(b.erros));
  check('motor: o pedido segura o horário (some dos horários livres da profissional)',
    !livres(db, { data: '2026-12-09', servicos: ['av'], profissional: 'p1' }).includes(660) && livres(db, { data: '2026-12-09', servicos: ['av'], profissional: 'p1' }).includes(690));
  const c = doPaciente(db, 'agendar', { servicos: ['av'], profissional: 'p1', data: '2026-12-09', ini: 660, cliente: { nome: 'Terceira Pessoa', whats: '11955554444' } });
  check('motor: ninguém agenda por cima de um pedido que aguarda (mesmo profissional, mesmo horário)', !c.ok && c.conflito, JSON.stringify(c.erros));
  check('motor: o pedido entra no limite por paciente', (() => {
    const d = consultorio();
    doPaciente(d, 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-10', ini: 600, cliente: paciente }, { limiteCliente: 1 });
    const r = doPaciente(d, 'agendar', { servicos: ['av'], profissional: 'p2', data: '2026-12-11', ini: 600, cliente: paciente }, { limiteCliente: 1 });
    return !r.ok && /já tem 1 agendamento marcado/.test(r.erros.join(' ')) && /consultório/.test(r.erros.join(' '));
  })());
  check('motor: o pedido conta para os horários do dia e para os agendamentos futuros do paciente',
    M.ocupacoes(db, 'p1', '2026-12-09').length === 2 && M.futurosDoCliente(db, '11912345678', AGORA).length === 1);

  // Só o consultório confirma ou recusa
  const semDono = doPaciente(db, 'confirmar', { id: b.agendamento.id });
  check('motor: o paciente não confirma nem recusa ("Só o consultório pode fazer isso.")',
    !semDono.ok && semDono.erros[0] === 'Só o consultório pode fazer isso.' && !doPaciente(db, 'recusar', { id: b.agendamento.id }).ok && b.agendamento.status === 'pendente');
  const conf = doConsultorio(db, 'confirmar', { id: b.agendamento.id }, { instante: '2026-12-08T12:00:00.000Z' });
  check('motor: confirmar o pedido → confirmado, com a hora e "confirmacao" no histórico',
    conf.ok && b.agendamento.status === 'confirmado' && b.agendamento.confirmadoEm === '2026-12-08T12:00:00.000Z' &&
    b.agendamento.historico.slice(-1)[0].acao === 'confirmacao' && b.agendamento.historico.slice(-1)[0].por === 'dono');
  const deNovo = doConsultorio(db, 'confirmar', { id: b.agendamento.id });
  check('motor: confirmar de novo avisa que já está confirmado', !deNovo.ok && /já está confirmado/.test(deNovo.erros[0]));
  check('motor: confirmar o que não é pedido (automático) também não muda nada', !doConsultorio(db, 'confirmar', { id: a.agendamento.id }).ok && a.agendamento.status === 'confirmado');

  // Recusar: o horário fica livre
  const d2 = doPaciente(db, 'agendar', { servicos: ['ret'], profissional: 'p1', data: '2026-12-09', ini: 720, cliente: { nome: 'Quarta Pessoa', whats: '11933332222' } });
  const rec = doConsultorio(db, 'recusar', { id: d2.agendamento.id, motivo: '  Agenda   cheia  ' });
  const h = d2.agendamento.historico.slice(-1)[0];
  check('motor: recusar → cancelado e marcado como recusado, com o motivo limpo no histórico',
    rec.ok && d2.agendamento.status === 'cancelado' && d2.agendamento.recusado === true && h.acao === 'recusado' && h.motivo === 'Agenda cheia' && h.por === 'dono');
  check('motor: recusado, o horário volta a ficar livre', livres(db, { data: '2026-12-09', servicos: ['ret'], profissional: 'p1' }).includes(720));
  check('motor: recusar de novo não muda nada', !doConsultorio(db, 'recusar', { id: d2.agendamento.id }).ok);

  // O paciente cancela o próprio pedido (com a política do consultório)
  const e = doPaciente(db, 'agendar', { servicos: ['canal'], profissional: 'p2', data: '2026-12-15', ini: 600, cliente: { nome: 'Quinta Pessoa', whats: '11944443333' } });
  const canc = doPaciente(db, 'cancelar', { id: e.agendamento.id });
  check('motor: o paciente pode cancelar o pedido que aguarda', canc.ok && e.agendamento.status === 'cancelado' && e.agendamento.historico.slice(-1)[0].por === 'cliente');
  check('motor: o consultório não marca como atendido um pedido antes de responder', (() => {
    const f = doPaciente(db, 'agendar', { servicos: ['canal'], profissional: 'p2', data: '2026-12-08', ini: 600, cliente: { nome: 'Sexta Pessoa', whats: '11922221111' } });
    const r = doConsultorio(db, 'status', { id: f.agendamento.id, status: 'concluido' });
    return f.ok && !r.ok && /Confirme ou recuse/.test(r.erros[0]);
  })());

  // O pedido que passou do horário sem resposta
  const g = copia(consultorio());
  const pedido = doPaciente(g, 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-08', ini: 600, cliente: paciente });
  const depois = { data: '2026-12-08', min: 10 * 60 + 5 };
  check('motor: antes do horário, o pedido aparece como "Aguardando confirmação"',
    M.situacaoVisivel(pedido.agendamento, AGORA) === 'pendente' && M.STATUS_TXT.pendente === 'Aguardando confirmação');
  check('motor: passou do horário sem resposta → "Não confirmado" (sem mudar o que está gravado)',
    M.situacaoVisivel(pedido.agendamento, depois) === 'nao_confirmado' && pedido.agendamento.status === 'pendente' && M.STATUS_TXT.nao_confirmado === 'Não confirmado');
  const tarde = M.executar(g, 'confirmar', { id: pedido.agendamento.id }, { agora: depois, porDono: true });
  check('motor: depois do horário não dá mais para confirmar', !tarde.ok && /já passou/.test(tarde.erros[0]));
  const veio = M.executar(g, 'status', { id: pedido.agendamento.id, status: 'concluido' }, { agora: depois, porDono: true });
  check('motor: depois do horário, o consultório registra o que houve (atendido)', veio.ok && pedido.agendamento.status === 'concluido');

  // Remarcar
  const r1 = consultorio();
  const x = doPaciente(r1, 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-14', ini: 600, cliente: paciente });
  doConsultorio(r1, 'confirmar', { id: x.agendamento.id });
  const rem = doPaciente(r1, 'remarcar', { id: x.agendamento.id, data: '2026-12-15', ini: 660, profissional: 'p1' });
  check('motor: o paciente remarca um atendimento que o consultório confirma → volta a aguardar',
    rem.ok && x.agendamento.status === 'pendente' && x.agendamento.data === '2026-12-15', JSON.stringify(rem.erros));
  doConsultorio(r1, 'confirmar', { id: x.agendamento.id });
  const remDono = doConsultorio(r1, 'remarcar', { id: x.agendamento.id, data: '2026-12-16', ini: 600, profissional: 'p1' });
  check('motor: o consultório remarca → continua confirmado', remDono.ok && x.agendamento.status === 'confirmado');
  const y = doPaciente(r1, 'agendar', { servicos: ['av'], profissional: 'p2', data: '2026-12-14', ini: 600, cliente: { nome: 'Outra Pessoa', whats: '11912345678' } });
  doPaciente(r1, 'remarcar', { id: y.agendamento.id, data: '2026-12-15', ini: 600, profissional: 'p2' });
  check('motor: remarcar um atendimento com confirmação na hora continua confirmado', y.agendamento.status === 'confirmado');

  // Um atendimento por consulta; o consultório cria já confirmado
  const dois = doPaciente(consultorio(), 'agendar', { servicos: ['av', 'canal'], profissional: 'p1', data: '2026-12-09', ini: 600, cliente: paciente });
  check('motor: o paciente escolhe um atendimento só ("Escolha só um atendimento por agendamento.")', !dois.ok && dois.erros.includes('Escolha só um atendimento por agendamento.'));
  const peloDono = doConsultorio(consultorio(), 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-09', ini: 600, cliente: { nome: 'Paciente do Balcão' } });
  check('motor: criado pelo consultório, o atendimento que o consultório confirma já entra confirmado', peloDono.ok && peloDono.agendamento.status === 'confirmado');

  // Números do início
  const n = consultorio();
  doPaciente(n, 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-08', ini: 660, cliente: paciente });
  doPaciente(n, 'agendar', { servicos: ['ret'], profissional: 'p1', data: '2026-12-10', ini: 600, cliente: { nome: 'Outra Pessoa', whats: '11912345678' } });
  doPaciente(n, 'agendar', { servicos: ['av'], profissional: 'p2', data: '2026-12-08', ini: 600, cliente: { nome: 'Terceira Pessoa', whats: '11955554444' } });
  const rs = M.resumo(n, { agora: AGORA });
  check('motor: resumo do dia com os pedidos de hoje e as solicitações futuras em ordem',
    rs.pendentes === 1 && rs.confirmados === 1 && rs.hoje === 2 && rs.solicitacoes.length === 2 && rs.solicitacoes[0].data === '2026-12-08' && rs.solicitacoes[1].data === '2026-12-10',
    JSON.stringify({ p: rs.pendentes, c: rs.confirmados, h: rs.hoje, s: rs.solicitacoes.map(s => s.data) }));
  check('motor: paciente com pedido aparece com o próximo agendamento', M.clientes(n).find(c => c.whats === '11987654321').proximo.status === 'pendente');

  // Cadastro de atendimentos
  const s = consultorio();
  const novo = doConsultorio(s, 'servico', { nome: 'Clareamento', duracao: '45', preco: '300,00', combo: true, itens: ['av', 'canal'], confirmacao: 'consultorio', profs: ['p1'], ativo: true });
  check('motor: atendimento novo sem preço nem combo, com o tipo de confirmação e o ícone do dente',
    novo.ok && novo.servico.preco === null && novo.servico.itens.length === 0 && novo.servico.confirmacao === 'consultorio' && novo.servico.icone === 'dente' && novo.servico.duracao === 45,
    JSON.stringify(novo.servico || novo.erros));
  const editado = doConsultorio(s, 'servico', { id: 'canal', nome: 'Avaliação para tratamento de canal', duracao: '30', profs: ['p1', 'p2'], ativo: true });
  check('motor: sem a escolha, o atendimento é confirmado na hora', editado.ok && M.servico(s, 'canal').confirmacao === 'automatica');
  check('motor: textos do consultório ("Informe o nome do atendimento.")', doConsultorio(s, 'servico', { nome: 'x', duracao: 30 }).erros[0] === 'Informe o nome do atendimento.');
  const fun = doConsultorio(s, 'funcionamento', { dias: { 1: { aberto: true, abre: '08:00', fecha: '18:00' } }, intervaloMin: 0, passoMin: 15, antecedenciaMin: 60, horizonteDias: 45, cancelamentoHoras: 24 });
  check('motor: salvar o funcionamento sem a opção de vários atendimentos mantém um por consulta', fun.ok && s.config.multiplos === false);
  check('motor: cliente vira "Paciente removido" ao excluir os dados', (() => {
    const d = consultorio();
    doPaciente(d, 'agendar', { servicos: ['av'], profissional: 'p1', data: '2026-12-09', ini: 600, cliente: paciente });
    const r = doConsultorio(d, 'cliente-excluir', { chave: '11987654321' });
    return r.ok && d.agendamentos[0].cliente.nome === 'Paciente removido' && !d.agendamentos[0].cliente.whats;
  })());
}

// A barbearia continua igual: sem o nicho, nada aguarda o dono, e os textos são os de sempre
{
  const b = consultorio();
  delete b.nicho;
  b.config.multiplos = true;
  const r = doPaciente(b, 'agendar', { servicos: ['canal'], profissional: 'p1', data: '2026-12-09', ini: 600, cliente: paciente });
  check('barbearia: mesmo com "confirmacao" no serviço, o agendamento fica confirmado na hora', r.ok && r.agendamento.status === 'confirmado' && r.agendamento.historico[0].acao === 'criado');
  check('barbearia: os textos continuam os da barbearia',
    doConsultorio(b, 'servico', { nome: 'x', duracao: 30 }).erros[0] === 'Informe o nome do serviço.' && doPaciente(b, 'confirmar', { id: r.agendamento.id }).erros[0] === 'Só a barbearia pode fazer isso.');
  const nov = doConsultorio(b, 'servico', { nome: 'Barba', duracao: 30, preco: '35', confirmacao: 'consultorio', profs: ['p1'], ativo: true });
  check('barbearia: serviço novo com preço, ícone da tesoura e sem tipo de confirmação', nov.ok && nov.servico.preco === 35 && nov.servico.icone === 'tesoura' && nov.servico.confirmacao === undefined);
  check('barbearia: confirmar e recusar não valem para o que não é pedido', !doConsultorio(b, 'confirmar', { id: r.agendamento.id }).ok && !doConsultorio(b, 'recusar', { id: r.agendamento.id }).ok && r.agendamento.status === 'confirmado');
}

// ─── 2. Dados da demonstração ────────────────────────────────────────────────
const AGORA_DEMO = new Date('2026-12-03T10:20:00-03:00'); // quinta-feira
function leadDe(nome, slug, extra = {}) {
  const base = { ...copia(fx.CLINICA), ...extra, id: `od-agenda-${slug}`, name: nome };
  const p = JSON.parse(JSON.stringify(copia(fx.PROJETO_CLINICA)).replace(/Clínica Sorriso Leve|Sorriso Leve/g, nome));
  const conf = pj.conferir(p, base, { totalFotos: 0 });
  base.photos = [];
  base.previa = { versao: 2, slug, projeto: conf.projeto, fotos: [], criadaEm: new Date(AGORA_DEMO.getTime() - 86400000).toISOString(), expiraEm: new Date(AGORA_DEMO.getTime() + 29 * 86400000).toISOString() };
  return base;
}
const clinica = leadDe('Clínica Integrada Pontes', 'od-agenda-clinica-abc123');
const dentista = leadDe('Dra. Marina Lopes', 'od-agenda-marina-abc123');
const dbC = exemplo.demonstracao(clinica, { agora: AGORA_DEMO });
const dbD = exemplo.demonstracao(dentista, { agora: AGORA_DEMO });
const hoje = M.agoraNoFuso(dbC.config.fuso, AGORA_DEMO);
{
  check('demonstração: banco do consultório (nicho, um atendimento por consulta, antecedência e cancelamento)',
    dbC.nicho === 'odontologia' && dbC.config.multiplos === false && dbC.config.antecedenciaMin === 60 && dbC.config.cancelamentoHoras === 24);
  check('demonstração: nenhum atendimento com preço (nem de exemplo)', dbC.servicos.every(s => s.preco === null && !s.precoExemplo) && dbC.agendamentos.every(a => a.valor === null));
  check('demonstração: cada atendimento diz se é confirmado na hora ou pelo consultório, e há dos dois tipos',
    dbC.servicos.every(s => ['automatica', 'consultorio'].includes(s.confirmacao)) && dbC.servicos.some(s => s.confirmacao === 'automatica') && dbC.servicos.some(s => s.confirmacao === 'consultorio'));
  check('demonstração: "Consulta de retorno" confirmada pelo consultório e marcada como exemplo',
    dbC.servicos.some(s => s.id === 'ret' && s.confirmacao === 'consultorio' && s.exemplo));
  const pend = dbC.agendamentos.filter(a => a.status === 'pendente');
  check('demonstração: duas solicitações aguardando, em dias futuros diferentes, de atendimentos que o consultório confirma',
    pend.length === 2 && pend.every(a => a.data > hoje.data && M.servico(dbC, a.servicos[0]).confirmacao === 'consultorio') && pend[0].data !== pend[1].data,
    pend.map(a => `${a.data} ${a.servicos}`).join('; '));
  check('demonstração: pacientes fictícios, sem telefone, sem observação (nenhum dado de saúde)',
    dbC.agendamentos.every(a => a.origem === 'exemplo' && !a.cliente.whats && !a.cliente.obs && Object.keys(a.cliente).sort().join() === 'nome,obs,whats'));
  const conflitos = [];
  for (const p of dbC.profissionais) {
    const l = dbC.agendamentos.filter(a => a.profissional === p.id && M.vivo(a)).sort((x, y) => (x.data === y.data ? x.ini - y.ini : x.data < y.data ? -1 : 1));
    for (let i = 1; i < l.length; i++) if (l[i].data === l[i - 1].data && l[i].ini < l[i - 1].fim) conflitos.push(`${l[i].data} ${l[i].ini}`);
  }
  check('demonstração: nenhum horário em conflito (pedidos contam)', !conflitos.length, conflitos.slice(0, 3).join(', '));
  check('demonstração: clínica com 2 profissionais de exemplo, sem especialidade', dbC.profissionais.length === 2 && dbC.profissionais.every(p => p.exemplo && !p.especialidades.length));
  check('demonstração: nome de uma dentista → só ela, sem marca de exemplo (a etapa do profissional some)',
    dbD.profissionais.length === 1 && dbD.profissionais[0].nome === 'Dra. Marina Lopes' && !dbD.profissionais[0].exemplo, JSON.stringify(dbD.profissionais.map(p => p.nome)));
  const outra = exemplo.demonstracao(clinica, { agora: AGORA_DEMO });
  check('demonstração: o mesmo dia gera os mesmos dados (site, agendamento e painel batem)', JSON.stringify(outra) === JSON.stringify(dbC));
}

// ─── 3. Páginas do agendamento e do painel ───────────────────────────────────
function problemasDeSeguranca(html) {
  const p = [];
  if (/\sstyle="/i.test(html) || /<style[\s>]/i.test(html)) p.push('estilo em linha');
  if (/\son[a-z]+="/i.test(html)) p.push('evento em linha');
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/type="application\/json"/.test(m[1])) continue;
    if (!/src="\/p\/arquivos\/v2\/[a-z-]+\.js(\?v=[0-9a-f]{10})?"/.test(m[1]) || m[2].trim()) p.push(`script em linha: ${m[1].trim().slice(0, 50)}`);
  }
  if (/undefined|NaN|\[object Object\]/.test(html)) p.push('valor vazio no HTML');
  return p;
}
const visivel = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const dadosDe = (html) => JSON.parse((html.match(/<script type="application\/json" id="agenda-dados">([\s\S]*?)<\/script>/) || ['', '{}'])[1]);
{
  const ag = paginas.paginaAgendar(clinica, { agora: AGORA_DEMO });
  const pn = paginas.paginaPainel(clinica, { agora: AGORA_DEMO });
  check('páginas: agendamento do consultório ("Agende sua consulta", marcado como odontologia, sem nada em linha)',
    /Agende sua consulta/.test(ag) && /<title>Agendar consulta · /.test(ag) && / data-nicho="odontologia"/.test(ag) && !problemasDeSeguranca(ag).length, problemasDeSeguranca(ag).join(', '));
  check('páginas: o aviso da demonstração fala do consultório', /nenhum horário é reservado no consultório/.test(ag));
  check('páginas: painel do consultório (Pacientes, Atendimentos, "Ver como paciente"), separado do site',
    /Painel do consultório/.test(pn) && />Pacientes</.test(pn) && />Atendimentos</.test(pn) && /Ver como paciente/.test(pn) && / data-nicho="odontologia"/.test(pn) && !problemasDeSeguranca(pn).length,
    problemasDeSeguranca(pn).join(', '));
  check('páginas: nem o agendamento nem o painel do consultório falam em barbearia', !/barbearia/i.test(visivel(ag)) && !/barbearia/i.test(visivel(pn)));
  const dA = dadosDe(ag), dP = dadosDe(pn);
  check('páginas: os dados levam o consultório com as duas solicitações', dA.base && dA.base.nicho === 'odontologia' && dP.base.agendamentos.filter(a => a.status === 'pendente').length === 2);
  const ic = Object.keys(dP.icones || {});
  check('páginas: ícones do consultório (dente, prancheta, conversa e WhatsApp), sem os da barbearia',
    ['dente', 'prancheta', 'conversa', 'whatsapp', 'relogio'].every(n => ic.includes(n)) && !['tesoura', 'navalha', 'pente', 'bigode'].some(n => ic.includes(n)), ic.join(','));
  check('páginas: o painel e o agendamento usam os mesmos arquivos da barbearia (nenhum serviço novo)',
    /\/p\/arquivos\/v2\/painel\.js\?v=/.test(pn) && /\/p\/arquivos\/v2\/agendar\.js\?v=/.test(ag) && /\/p\/arquivos\/v2\/agenda\.css\?v=/.test(ag));
  // Barbearia: nada do consultório
  const projetoB = pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 0 }).projeto;
  const leadB = { ...copia(fx.BARBEARIA), id: 'od-agenda-barba', previa: { versao: 2, slug: 'od-agenda-barba-abc123', projeto: projetoB, fotos: [], criadaEm: clinica.previa.criadaEm, expiraEm: clinica.previa.expiraEm } };
  const agB = paginas.paginaAgendar(leadB, { agora: AGORA_DEMO });
  const pnB = paginas.paginaPainel(leadB, { agora: AGORA_DEMO });
  check('barbearia: agendamento e painel sem nada do consultório (sem data-nicho, sem "consultório", sem "paciente")',
    !/data-nicho/.test(agB + pnB) && !/consultório|paciente/i.test(visivel(agB) + visivel(pnB)) && !dadosDe(agB).base.nicho);
  check('barbearia: os ícones continuam os da barbearia', Object.keys(dadosDe(pnB).icones).includes('tesoura') && !Object.keys(dadosDe(pnB).icones).includes('dente'));
}

console.log(`\n${ok} ok, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
