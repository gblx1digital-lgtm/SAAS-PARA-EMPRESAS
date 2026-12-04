/**
 * Testes do agendamento online das barbearias (src/agenda), sem internet e sem navegador:
 * - motor de horários: duração, valor, profissionais aptos, janelas (almoço, folga, férias, feriados),
 *   antecedência, limite de dias, intervalo entre atendimentos, conflitos, "qualquer profissional",
 *   reserva conferida de novo, cancelar, remarcar, bloquear, política de cancelamento, fuso e indicadores;
 * - dados da demonstração: o cliente nunca vê preço de exemplo, tudo fictício vem marcado, sem telefone de
 *   ninguém, sem conflito, e a mesma semente gera os mesmos números no site e no painel;
 * - páginas: sem estilo nem script em linha, os botões do site, a versão exportada e os outros nichos iguais;
 * - servidor: rotas, política de segurança, arquivos, 404 de quem não é barbearia e 410 do site vencido.
 * O fluxo no navegador (celular e computador) fica em test/agenda-navegador.js (npm run test:navegador).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const M = require('../src/agenda/motor');
const exemplo = require('../src/agenda/exemplo');
const paginas = require('../src/agenda/paginas');
const pagina = require('../src/site/pagina');
const pj = require('../src/site/projeto');
const temas = require('../src/site/temas');
const fx = require('./fixtures/sites');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const ids = (l) => l.map(x => x.id).join(',');

// ─── 1. Motor de horários ─────────────────────────────────────────────────────
// Semana de teste: 2026-12-08 é uma terça-feira. Barbearia de terça a sábado (sábado até as 17h).
function banco() {
  return {
    config: {
      fuso: 'America/Sao_Paulo', passoMin: 15, intervaloMin: 0, antecedenciaMin: 30, horizonteDias: 30, multiplos: true, cancelamentoHoras: 2,
      funcionamento: { 0: [], 1: [], 2: [[540, 1140]], 3: [[540, 1140]], 4: [[540, 1140]], 5: [[540, 1140]], 6: [[480, 1020]] },
      feriados: [...M.feriadosNacionais(2026), ...M.feriadosNacionais(2027)], especiais: [], bloqueios: []
    },
    servicos: [
      { id: 'corte', nome: 'Corte', duracao: 30, preco: null, precoExemplo: 45, itens: [], ativo: true },
      { id: 'barba', nome: 'Barba', duracao: 30, preco: null, precoExemplo: 35, itens: [], ativo: true },
      { id: 'combo', nome: 'Corte e barba', duracao: 60, preco: null, precoExemplo: 75, itens: ['corte', 'barba'], ativo: true },
      { id: 'pezinho', nome: 'Pezinho', duracao: 15, preco: 20, itens: [], ativo: true },
      { id: 'velho', nome: 'Serviço desativado', duracao: 30, preco: null, itens: [], ativo: false }
    ],
    profissionais: [
      { id: 'a', nome: 'Ana', servicos: ['corte', 'barba', 'pezinho'], intervalos: [{ dias: [], ini: 720, fim: 780, nome: 'Almoço' }], folgas: [], ferias: [], ativo: true },
      // Beto: das 10h às 18h, folga na quarta (3) e férias de 14 a 18/12; não faz barba
      { id: 'b', nome: 'Beto', servicos: ['corte', 'pezinho'], horarios: { 2: [[600, 1080]], 3: [[600, 1080]], 4: [[600, 1080]], 5: [[600, 1080]], 6: [[480, 720]] },
        intervalos: [], folgas: [3], ferias: [{ ini: '2026-12-14', fim: '2026-12-18' }], ativo: true },
      { id: 'c', nome: 'Caio', servicos: ['corte'], intervalos: [], folgas: [], ferias: [], ativo: false }
    ],
    agendamentos: []
  };
}
const AGORA = { data: '2026-12-08', min: 9 * 60 }; // terça, 9h
const cliente = { nome: 'Cliente Teste', whats: '(11) 98765-4321' };
let seq = 0;
const aleatorio = () => ((seq = (seq * 9301 + 49297) % 233280) / 233280);
const reservar = (db, pedido, o = {}) => M.reservar(db, { cliente, ...pedido }, { agora: AGORA, aleatorio, ...o });
const livres = (db, o) => M.horariosLivres(db, { agora: AGORA, profissional: 'qualquer', ...o }).map(s => s.ini);
{
  const db = banco();
  check('motor: duração soma os serviços (corte + barba = 60 min) e o texto da duração', M.duracaoTotal(db, ['corte', 'barba']) === 60 && M.textoDuracao(60) === '1h' && M.textoDuracao(45) === '45 min');
  check('motor: valor só com o preço de todos os serviços (senão "definido pela barbearia")', M.valorTotal(db, ['pezinho']) === 20 && M.valorTotal(db, ['corte']) === null &&
    M.valorTotal(db, ['corte', 'pezinho']) === null);
  check('motor: no painel, sem preço cadastrado entra o preço de exemplo (marcado)', JSON.stringify(M.valorNoPainel(db, { servicos: ['corte', 'pezinho'] })) === JSON.stringify({ v: 65, exemplo: true }));
  check('motor: profissionais aptos (só ativos que fazem tudo; combo conta pelos serviços que inclui)', ids(M.profissionaisAptos(db, ['corte'])) === 'a,b' &&
    ids(M.profissionaisAptos(db, ['barba'])) === 'a' && ids(M.profissionaisAptos(db, ['combo'])) === 'a' && ids(M.profissionaisAptos(db, ['corte', 'barba'])) === 'a' &&
    M.profissionaisAptos(db, ['nao-existe']).length === 0);
  const [ana, beto] = db.profissionais;
  check('motor: janela tira o almoço', JSON.stringify(M.janelas(db, ana, '2026-12-09')) === '[[540,720],[780,1140]]');
  check('motor: horário próprio do profissional dentro do horário da barbearia', JSON.stringify(M.janelas(db, beto, '2026-12-08')) === '[[600,1080]]' &&
    JSON.stringify(M.janelas(db, beto, '2026-12-12')) === '[[480,720]]');
  check('motor: folga, férias, domingo e profissional inativo ficam sem janela', !M.janelas(db, beto, '2026-12-09').length && !M.janelas(db, beto, '2026-12-15').length &&
    !M.janelas(db, ana, '2026-12-13').length && !M.janelas(db, db.profissionais[2], '2026-12-08').length);
  const fer = M.feriadosNacionais(2026).map(f => f.data);
  check('motor: feriados nacionais fixos e a Sexta-feira Santa (3/4/2026 e 26/3/2027)', ['2026-01-01', '2026-04-21', '2026-11-20', '2026-12-25'].every(d => fer.includes(d)) &&
    fer.includes('2026-04-03') && M.feriadosNacionais(2027).some(f => f.data === '2027-03-26' && f.nome === 'Sexta-feira Santa'));
  check('motor: feriado fecha a barbearia (Natal numa sexta)', !M.janelas(db, ana, '2026-12-25').length &&
    M.situacaoDoDia(db, { data: '2026-12-25', servicos: ['corte'], agora: AGORA }).status === 'feriado');
  db.config.especiais.push({ data: '2026-12-24', nome: 'Véspera de Natal', faixas: [[540, 720]] });
  check('motor: data especial muda o horário do dia', JSON.stringify(M.janelas(db, ana, '2026-12-24')) === '[[540,720]]');
  db.config.especiais.push({ data: '2026-12-31', nome: 'Réveillon', faixas: [] });
  check('motor: data especial sem horário fecha o dia', M.situacaoDoDia(db, { data: '2026-12-31', servicos: ['corte'], agora: AGORA }).status === 'fechado');

  // Antecedência, passado e limite de dias
  const hoje = livres(db, { data: '2026-12-08', servicos: ['corte'] });
  check('motor: antecedência mínima (30 min): às 9h, o primeiro horário de hoje é 9h30', hoje[0] === 570 && !hoje.includes(540) && !hoje.includes(555));
  check('motor: o horário cabe inteiro antes do almoço e do fim do dia', !livres(db, { data: '2026-12-09', servicos: ['combo'] }).includes(675) &&
    livres(db, { data: '2026-12-09', servicos: ['combo'] }).includes(660) && Math.max(...livres(db, { data: '2026-12-09', servicos: ['combo'] })) === 1080);
  check('motor: dia que já passou e dia além do limite (30 dias)', M.situacaoDoDia(db, { data: '2026-12-07', servicos: ['corte'], agora: AGORA }).status === 'passado' &&
    M.situacaoDoDia(db, { data: '2027-01-08', servicos: ['corte'], agora: AGORA }).status === 'fora' &&
    M.situacaoDoDia(db, { data: '2027-01-07', servicos: ['corte'], agora: AGORA }).status === 'livre');
  check('motor: o dono pode agendar sem antecedência e mais longe', M.horariosLivres(db, { data: '2026-12-08', servicos: ['corte'], profissional: 'a', agora: AGORA, porDono: true })[0].ini === 540 &&
    M.situacaoDoDia(db, { data: '2027-02-10', servicos: ['corte'], agora: AGORA, porDono: true }).status === 'livre');
  check('motor: profissional de folga no dia escolhido', M.situacaoDoDia(db, { data: '2026-12-09', servicos: ['corte'], profissional: 'b', agora: AGORA }).status === 'folga');
  check('motor: ninguém faz esses serviços juntos', M.situacaoDoDia(db, { data: '2026-12-09', servicos: ['barba'], profissional: 'b', agora: AGORA }).status === 'indisponivel');
  const dias = M.diasDoMes(db, { ano: 2026, mes: 12, servicos: ['corte'], profissional: 'qualquer', agora: AGORA });
  const st = (d) => dias.find(x => x.data === d).status;
  check('motor: calendário do mês (passado, domingo e segunda fechados, Natal, livres)', dias.length === 31 && st('2026-12-01') === 'passado' && st('2026-12-13') === 'fechado' &&
    st('2026-12-14') === 'fechado' && st('2026-12-25') === 'feriado' && st('2026-12-10') === 'livre' && dias[0].semana === 2);
  check('motor: primeiro dia livre', M.primeiroDiaLivre(db, { servicos: ['corte'], profissional: 'qualquer', agora: AGORA }) === '2026-12-08' &&
    M.primeiroDiaLivre(db, { servicos: ['corte'], profissional: 'qualquer', agora: { data: '2026-12-12', min: 1100 } }) === '2026-12-15');
}
{
  // Reservas e conflitos
  const db = banco();
  const r1 = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-10', ini: 600 });
  check('motor: reserva gravada com código, fim, valor e origem', r1.ok && /^[A-Z2-9]{6}$/.test(r1.agendamento.codigo) && r1.agendamento.fim === 630 &&
    r1.agendamento.valor === null && r1.agendamento.status === 'confirmado' && r1.agendamento.origem === 'site', JSON.stringify(r1));
  const r2 = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-10', ini: 600 });
  check('motor: o mesmo profissional nunca tem dois atendimentos ao mesmo tempo (a reserva confere de novo)', !r2.ok && /acabou de ser ocupado/.test(r2.erros.join()), JSON.stringify(r2.erros));
  const r2b = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-10', ini: 615 });
  check('motor: nem sobrepondo em parte', !r2b.ok);
  const r3 = reservar(db, { servicos: ['corte'], profissional: 'b', data: '2026-12-10', ini: 600 });
  check('motor: profissionais diferentes atendem ao mesmo tempo', r3.ok);
  const r4 = reservar(db, { servicos: ['corte'], profissional: 'qualquer', data: '2026-12-10', ini: 600 });
  check('motor: "qualquer profissional" sem ninguém livre no horário', !r4.ok);
  check('motor: o horário ocupado some dos livres (com qualquer profissional, só quando todos estão ocupados)', !livres(db, { data: '2026-12-10', servicos: ['corte'] }).includes(600) &&
    livres(db, { data: '2026-12-10', servicos: ['corte'] }).includes(630));
  reservar(db, { servicos: ['pezinho'], profissional: 'b', data: '2026-12-10', ini: 700 });
  const r5 = reservar(db, { servicos: ['corte'], profissional: 'qualquer', data: '2026-12-10', ini: 900 });
  check('motor: "qualquer profissional" escolhe quem está mais livre no dia', r5.ok && r5.agendamento.profissional === 'a' && r5.agendamento.escolhaAutomatica === true, r5.agendamento && r5.agendamento.profissional);
  const g = M.grade(db, { data: '2026-12-10', servicos: ['corte'], profissional: 'qualquer', agora: AGORA }).find(s => s.ini === 900);
  check('motor: a grade diz quem está livre em cada horário', g && g.livre && g.profissionais.join() === 'b');
  // Intervalo entre atendimentos do mesmo profissional
  db.config.intervaloMin = 10;
  check('motor: intervalo entre atendimentos (10 min): 10h30 não cabe depois do corte das 10h, 10h45 cabe',
    !M.cabe(db, db.profissionais[0], '2026-12-10', 630, 30) && M.cabe(db, db.profissionais[0], '2026-12-10', 645, 30) && !M.cabe(db, db.profissionais[0], '2026-12-10', 570, 30));
  db.config.intervaloMin = 0;
  // Cancelar libera o horário
  const c1 = M.cancelar(db, r1.agendamento.id, { agora: AGORA, motivo: 'Imprevisto' });
  check('motor: cancelar libera o horário', c1.ok && db.agendamentos[0].status === 'cancelado' && M.cabe(db, db.profissionais[0], '2026-12-10', 600, 30) &&
    reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-10', ini: 600 }).ok);
  check('motor: não cancela duas vezes', !M.cancelar(db, r1.agendamento.id, { agora: AGORA }).ok);
  // Política de cancelamento (2 h): o cliente não cancela em cima da hora, o dono pode
  const hoje = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-08', ini: 630 }).agendamento;
  check('motor: política de cancelamento (faltam 1h30: o cliente não pode, o dono pode)', !M.cancelar(db, hoje.id, { agora: AGORA }).ok &&
    /menos de 2 horas/.test(M.podeAlterar(db, hoje, { agora: AGORA }).motivo) && M.cancelar(db, hoje.id, { agora: AGORA, porDono: true }).ok);
  // Remarcar sem colidir consigo mesmo
  const ag = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-11', ini: 600 }).agendamento;
  const re = M.reagendar(db, ag.id, { data: '2026-12-11', ini: 615 }, { agora: AGORA });
  check('motor: remarcar para um horário que encosta no antigo (não colide consigo mesmo)', re.ok && ag.ini === 615 && ag.fim === 645 &&
    ag.historico.some(h => h.acao === 'remarcado' && h.de === '2026-12-11 10:00'));
  const outro = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-11', ini: 660 }).agendamento; // 11h às 11h30
  check('motor: remarcar por cima de outro agendamento não deixa', outro && !M.reagendar(db, ag.id, { data: '2026-12-11', ini: 645 }, { agora: AGORA }).ok &&
    ag.ini === 615 && outro.status === 'confirmado');
  // Bloqueios
  const bl = M.bloquear(db, { profissional: 'a', data: '2026-12-11', ini: '14:00', fim: '15:00', motivo: 'Curso' });
  check('motor: bloqueio tira o horário da agenda', bl.ok && !reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-11', ini: 840 }).ok &&
    !livres(db, { data: '2026-12-11', servicos: ['barba'] }).includes(870));
  const bl2 = M.bloquear(db, { profissional: 'a', data: '2026-12-11', ini: '11:00', fim: '11:30' });
  check('motor: não bloqueia por cima de um agendamento (avisa o conflito)', !bl2.ok && bl2.conflitos.length === 1 && /cancele ou remarque/.test(bl2.erros[0]));
  check('motor: desbloquear devolve o horário', M.desbloquear(db, bl.bloqueio.id).ok && reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-11', ini: 840 }).ok);
  // Concluído e falta
  const futuro = reservar(db, { servicos: ['corte'], profissional: 'b', data: '2026-12-12', ini: 600 }).agendamento;
  check('motor: concluído só em dia que já chegou', !M.marcarStatus(db, futuro.id, 'concluido', { agora: AGORA }).ok &&
    M.marcarStatus(db, futuro.id, 'concluido', { agora: { data: '2026-12-12', min: 700 } }).ok && futuro.status === 'concluido');
  check('motor: reativar um cancelado só se o horário continua livre', !M.marcarStatus(db, r1.agendamento.id, 'confirmado', { agora: AGORA }).ok);
  // Consulta pelo código + WhatsApp
  check('motor: consulta pelo código e pelo WhatsApp (os dois precisam bater)', M.buscar(db, M.codigoTexto(ag.codigo).toLowerCase(), '11987654321') === ag &&
    M.buscar(db, ag.codigo, '11911112222') === null && M.buscar(db, 'XXX', '11987654321') === null);
  // Validações do pedido
  const v = M.validar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-11', ini: 900, cliente: { nome: 'A', whats: '123' } }, { agora: AGORA });
  check('motor: dados do cliente conferidos (nome e WhatsApp com DDD)', !v.ok && v.campos.nome && v.campos.whats, JSON.stringify(v.campos));
  check('motor: WhatsApp válido e formatado', M.whatsValido('11987654321') && M.whatsValido('+55 (43) 99876-5432') && !M.whatsValido('11887654321') && !M.whatsValido('00987654321') &&
    M.formatarWhats('5511987654321') === '(11) 98765-4321');
  check('motor: no painel, as frases falam do cliente e o WhatsApp é opcional', M.validarCliente({ nome: '' }, { porDono: true, whatsObrigatorio: false }).erros.nome === 'Informe o nome do cliente.' &&
    M.validarCliente({ nome: 'José' }, { porDono: true, whatsObrigatorio: false }).ok);
  check('motor: serviço desativado e o mesmo serviço duas vezes', /não está mais disponível/.test(M.validar(db, { servicos: ['velho'], data: '2026-12-11', ini: 900, cliente }, { agora: AGORA }).erros.join()) &&
    /duas vezes/.test(M.validar(db, { servicos: ['corte', 'corte'], data: '2026-12-11', ini: 900, cliente }, { agora: AGORA }).erros.join()));
  db.config.multiplos = false;
  check('motor: só um serviço por agendamento quando a barbearia escolhe assim', /só um serviço/.test(M.validar(db, { servicos: ['corte', 'pezinho'], profissional: 'a', data: '2026-12-11', ini: 900, cliente }, { agora: AGORA }).erros.join()));
  db.config.multiplos = true;
  // Indicadores e clientes
  const r = M.resumo(db, { agora: { data: '2026-12-10', min: 620 } });
  check('motor: indicadores do dia (agendamentos, cancelados, previsto com exemplo marcado)', r.hoje === 4 && r.cancelados === 1 && r.previsto.exemplo === true && r.previsto.v > 0 && r.livres > 0,
    JSON.stringify({ hoje: r.hoje, cancelados: r.cancelados, previsto: r.previsto, livres: r.livres }));
  const cl = M.clientes(db);
  check('motor: clientes montados a partir dos agendamentos (um por WhatsApp)', cl.length === 1 && cl[0].agendamentos.length === db.agendamentos.length && cl[0].visitas === 1);
}
{
  // Fuso pela UF
  const instante = new Date('2026-12-08T12:00:00Z');
  check('motor: fuso pela UF (Manaus uma hora antes de Brasília; padrão São Paulo)', M.fusoDaUF('am') === 'America/Manaus' && M.fusoDaUF('PR') === 'America/Sao_Paulo' &&
    M.fusoDaUF('') === 'America/Sao_Paulo' && M.agoraNoFuso('America/Sao_Paulo', instante).min === 540 && M.agoraNoFuso('America/Manaus', instante).min === 480);
  check('motor: datas (dia da semana, soma de dias na virada do ano, data inválida)', M.diaDaSemana('2026-12-08') === 2 && M.somarDias('2026-12-31', 1) === '2027-01-01' &&
    !M.dataValida('2026-02-30') && M.dataValida('2028-02-29') && M.inicioDaSemana('2026-12-13') === '2026-12-07');
}

{
  // Cadastros e ações do painel pelo motor (as mesmas regras no aparelho e no servidor)
  const db = banco();
  const dono = { agora: AGORA, porDono: true, aleatorio };
  const ex = (acao, d, o = dono) => M.executar(db, acao, d, o);
  check('executar: o cliente não muda cadastro nem funcionamento', ['profissional', 'servico', 'funcionamento', 'feriado', 'status', 'bloquear', 'cliente-excluir']
    .every(a => /Só a barbearia/.test(ex(a, {}, { agora: AGORA }).erros.join())) && /desconhecida/.test(ex('apagar-tudo', {}).erros.join()));
  // Profissional: as frases de sempre, todas de uma vez
  const p0 = ex('profissional', { nome: 'A', proprio: true, entra: '18:00', sai: '09:00', almocoIni: '13:00', almocoFim: '12:00', feriasIni: '2026-12-20', servicos: [] });
  check('profissional: confere nome, horário, intervalo, férias e serviços (todas as frases)', !p0.ok && p0.erros.join('|') === ['Informe o nome do profissional.',
    'Confira o horário: a saída precisa ser depois da entrada.', 'Confira o intervalo: o fim precisa ser depois do início.',
    'Confira as férias: informe o primeiro e o último dia.', 'Marque pelo menos um serviço.'].join('|'), p0.erros.join('|'));
  const p1 = ex('profissional', { nome: '  Bruno   Lima ', especialidades: 'Degradê, Barba, , Navalha', cor: '9', servicos: ['corte', 'combo', 'nao-existe'], proprio: true,
    entra: '13:00', sai: '19:00', almocoIni: '15:00', almocoFim: '15:30', folgas: [3, 3, 9], feriasIni: '2026-12-20', feriasFim: '2026-12-22', ativo: true });
  const bruno = p1.profissional;
  check('profissional: cadastrado com nome limpo, iniciais, cor dentro da escala e só serviços simples que existem', p1.ok && p1.novo && bruno.nome === 'Bruno Lima' && bruno.iniciais === 'B' &&
    bruno.cor === 6 && bruno.servicos.join() === 'corte' && bruno.especialidades.join() === 'Degradê,Barba,Navalha' && db.profissionais.includes(bruno), JSON.stringify(bruno));
  check('profissional: horário próprio, almoço, folga e férias gravados', JSON.stringify(bruno.horarios[5]) === '[[780,1140]]' && bruno.intervalos[0].ini === 900 &&
    bruno.folgas.join() === '3' && bruno.ferias.length === 1 && JSON.stringify(M.janelas(db, bruno, '2026-12-10')) === '[[780,900],[930,1140]]');
  reservar(db, { servicos: ['corte'], profissional: bruno.id, data: '2026-12-10', ini: 960 });
  const p2 = ex('profissional', { id: bruno.id, nome: 'Bruno Lima', servicos: ['corte'], feriasRemover: [0], ativo: false });
  check('profissional: desativar com agendamento futuro salva e avisa', p2.ok && !p2.novo && bruno.ativo === false && bruno.ferias.length === 0 && bruno.horarios === null &&
    /Bruno Lima tem 1 agendamento futuro: eles continuam na agenda/.test(p2.aviso), p2.aviso);
  check('profissional: id que não existe não vira cadastro novo', /não encontrado/.test(ex('profissional', { id: 'zzz', nome: 'Zé', servicos: ['corte'] }).erros.join()));
  // Serviço e combo
  const s0 = ex('servico', { nome: 'X', preco: 'abc', combo: true, itens: ['corte'] });
  check('serviço: confere nome, preço e combo (as frases de sempre)', !s0.ok && s0.erros.join('|') === ['Informe o nome do serviço.', 'Confira o preço: use só números, como 45,00.',
    'Marque pelo menos dois serviços para o combo.'].join('|'), s0.erros.join('|'));
  const s1 = ex('servico', { nome: 'Hidratação', duracao: '40', preco: 'R$ 1.234,50', profs: ['a'], ativo: true });
  check('serviço: cadastrado com preço lido do jeito brasileiro e quem faz', s1.ok && s1.servico.preco === 1234.5 && s1.servico.duracao === 40 && s1.servico.categoria === 'Serviços' &&
    M.profissional(db, 'a').servicos.includes(s1.servico.id) && !M.profissional(db, 'b').servicos.includes(s1.servico.id), JSON.stringify(s1.servico));
  check('serviço: duração fora do razoável e preço exagerado recusados', /duração/.test(ex('servico', { nome: 'Longo', duracao: 2000 }).erros.join()) &&
    /preço/.test(ex('servico', { nome: 'Caro', preco: '200000' }).erros.join()));
  const s2 = ex('servico', { nome: 'Combo novo', combo: true, itens: ['corte', 'pezinho', 'combo', 'corte'], preco: '', ativo: true });
  check('serviço: combo só com serviços simples, sem repetir, preço vazio = definido pela barbearia', s2.ok && s2.servico.itens.join() === 'corte,pezinho' && s2.servico.preco === null &&
    s2.servico.categoria === 'Combos', JSON.stringify(s2.servico));
  db.servicos.find(x => x.id === 'barba').revisar = true;
  const s3 = ex('servico', { id: 'barba', nome: 'Barba', duracao: 30, preco: '35', profs: ['a'], ativo: true });
  check('serviço: editar marca como revisado (versão oficial) e mantém quem faz', s3.ok && s3.servico.revisar === false && s3.servico.preco === 35 && M.profissional(db, 'a').servicos.includes('barba'));
  // Funcionamento
  const dias = (abre, fecha, extra = {}) => { const d = {}; for (let k = 0; k < 7; k++) d[k] = { aberto: k > 1, abre, fecha, ...extra }; return d; };
  const f0 = ex('funcionamento', { dias: { ...dias('09:00', '19:00'), 2: { aberto: true, abre: '19:00', fecha: '09:00' }, 3: { aberto: true, abre: '09:00', fecha: '19:00', pausaIni: '08:00', pausaFim: '10:00' } } });
  check('funcionamento: frases com o dia (fechar depois de abrir; pausa dentro do horário)', !f0.ok && f0.erros.join('|') === 'Terça: o horário de fechar precisa ser depois do de abrir.|Quarta: a pausa precisa ficar dentro do horário.', f0.erros.join('|'));
  const fechado = {}; for (let k = 0; k < 7; k++) fechado[k] = { aberto: false };
  check('funcionamento: pelo menos um dia aberto', ex('funcionamento', { dias: fechado }).erros.join() === 'Marque pelo menos um dia aberto.');
  db.config.horarioConfirmado = false;
  const f1 = ex('funcionamento', { dias: dias('09:00', '19:00', { pausaIni: '12:00', pausaFim: '13:00' }), intervaloMin: '10', passoMin: '30', antecedenciaMin: '99999', horizonteDias: '60',
    cancelamentoHoras: '24', multiplos: false, clienteCancela: true, clienteRemarca: false });
  const c = db.config;
  check('funcionamento: horários com pausa, regras dentro dos limites e confirmado', f1.ok && JSON.stringify(c.funcionamento[2]) === '[[540,720],[780,1140]]' && c.funcionamento[0].length === 0 &&
    c.intervaloMin === 10 && c.passoMin === 30 && c.antecedenciaMin === 10080 && c.horizonteDias === 60 && c.cancelamentoHoras === 24 && c.multiplos === false &&
    c.clienteCancela === true && c.clienteRemarca === false && c.horarioConfirmado === true, JSON.stringify(c).slice(0, 300));
  Object.assign(db.config, { passoMin: 15, antecedenciaMin: 30, horizonteDias: 30, cancelamentoHoras: 2, intervaloMin: 0, multiplos: true });
  // Regras da barbearia para o cliente
  const doCliente = reservar(db, { servicos: ['corte'], profissional: 'a', data: '2026-12-11', ini: 600 }).agendamento;
  check('regras: a barbearia pode não deixar o cliente remarcar pelo site (cancelar continua)', /Para remarcar, fale com a barbearia/.test(M.reagendar(db, doCliente.id, { data: '2026-12-11', ini: 660 }, { agora: AGORA }).erros.join()) &&
    M.podeAlterar(db, doCliente, { agora: AGORA, acao: 'cancelar' }).ok && M.podeAlterar(db, doCliente, { agora: AGORA }).ok);
  db.config.clienteCancela = false;
  check('regras: nem cancelar (e o dono continua podendo)', /Para cancelar, fale com a barbearia/.test(ex('cancelar', { id: doCliente.id }, { agora: AGORA }).erros.join()) &&
    /cancelar ou remarcar/.test(M.podeAlterar(db, doCliente, { agora: AGORA }).motivo) && M.podeAlterar(db, doCliente, { agora: AGORA, porDono: true, acao: 'cancelar' }).ok);
  delete db.config.clienteCancela; delete db.config.clienteRemarca;
  // Feriado, data especial e bloqueio
  check('feriado: data a partir de hoje e com nome (as frases de sempre)', ex('feriado', { data: '2026-12-01', nome: 'Velho' }).erros.join() === 'Escolha uma data a partir de hoje.' &&
    ex('feriado', { data: '2026-12-16', nome: ' ' }).erros.join() === 'Dê um nome para o feriado.');
  const fe = ex('feriado', { data: '2026-12-11', nome: 'Aniversário da cidade' });
  check('feriado: salvo, fecha o dia e avisa dos agendamentos que já existem', fe.ok && M.feriadoDe(db, '2026-12-11').nome === 'Aniversário da cidade' && !M.janelas(db, M.profissional(db, 'a'), '2026-12-11').length &&
    /Já existem 1 agendamento nesse dia/.test(fe.aviso), fe.aviso);
  check('feriado: remover devolve o dia', ex('feriado-remover', { data: '2026-12-11' }).ok && !M.feriadoDe(db, '2026-12-11'));
  check('data especial: horário do dia ou fechado (a frase de sempre)', ex('especial', { data: '2026-12-16', abre: '12:00', fecha: '09:00' }).erros.join() === 'Informe o horário do dia (ou marque "fechado o dia todo").' &&
    ex('especial', { data: '2026-12-16', abre: '09:00', fecha: '12:00' }).ok && JSON.stringify(M.especialDe(db, '2026-12-16').faixas) === '[[540,720]]' &&
    M.especialDe(db, '2026-12-16').nome === 'Horário especial' && ex('especial', { data: '2026-12-16', fechado: true }).ok && M.especialDe(db, '2026-12-16').nome === 'Fechado' &&
    ex('especial-remover', { data: '2026-12-16' }).ok && !M.especialDe(db, '2026-12-16'));
  check('bloqueio: dia que já passou não', ex('bloquear', { data: '2026-12-01', ini: '10:00', fim: '11:00' }).erros.join() === 'Essa data já passou.' &&
    ex('bloquear', { data: '2026-12-17', ini: '10:00', fim: '11:00', profissional: 'a' }).ok);
  // Situação e cancelamento pelo executar
  const st = ex('status', { id: doCliente.id, status: 'concluido' });
  check('executar: situação e cancelamento pelo dono', !st.ok && /ainda não chegou/.test(st.erros.join()) && ex('cancelar', { id: doCliente.id, motivo: 'Teste' }).ok && doCliente.status === 'cancelado' &&
    doCliente.historico.some(h => h.acao === 'cancelado' && h.por === 'dono' && h.motivo === 'Teste'));
  // Conflito marcado (a tela oficial volta para os horários)
  // Sábado 19/12: Ana e Beto atendem de manhã
  const x1 = ex('agendar', { servicos: ['corte'], profissional: 'a', data: '2026-12-19', ini: 600, cliente }, { agora: AGORA });
  const x2 = ex('agendar', { servicos: ['corte'], profissional: 'a', data: '2026-12-19', ini: 600, cliente: { nome: 'Outra Pessoa', whats: '11912345678' } }, { agora: AGORA });
  check('agendar: horário que acabou de ser ocupado vem marcado como conflito', x1.ok && !x2.ok && x2.conflito === true && /acabou de ser ocupado/.test(x2.erros.join()));
  // Versão oficial: o mesmo WhatsApp não fica em dois horários ao mesmo tempo e tem limite de agendamentos
  const lim = { agora: AGORA, limiteCliente: 3 };
  const y1 = ex('agendar', { servicos: ['corte'], profissional: 'b', data: '2026-12-19', ini: 615, cliente }, lim);
  check('mesmo cliente: dois horários ao mesmo tempo não (com outro profissional também), sem mostrar o outro código', !y1.ok && /já tem um agendamento nesse horário/.test(y1.erros.join()) &&
    !y1.erros.join().includes(x1.agendamento.codigo));
  check('mesmo cliente: na demonstração (sem limite), como antes', ex('agendar', { servicos: ['corte'], profissional: 'b', data: '2026-12-19', ini: 615, cliente }, { agora: AGORA }).ok);
  const outroCli = { nome: 'Cliente Limite', whats: '11955554444' };
  const l1 = ['2026-12-22', '2026-12-23', '2026-12-24'].map(d => ex('agendar', { servicos: ['corte'], profissional: 'a', data: d, ini: 600, cliente: outroCli }, lim));
  const l4 = ex('agendar', { servicos: ['corte'], profissional: 'a', data: '2026-12-29', ini: 600, cliente: outroCli }, lim);
  check('mesmo cliente: limite de agendamentos marcados (o 4º não)', l1.every(r => r.ok) && !l4.ok && /já tem 3 agendamentos marcados/.test(l4.erros.join()), l4.erros && l4.erros.join());
  const rm = M.reagendar(db, l1[0].agendamento.id, { data: '2026-12-22', ini: 630 }, lim);
  check('mesmo cliente: remarcar não conta o próprio agendamento (nem no limite, nem no horário)', rm.ok, rm.erros && rm.erros.join());
  // LGPD: excluir os dados de um cliente
  const ec = ex('cliente-excluir', { chave: '11955554444' });
  const anon = db.agendamentos.filter(a => a.anonimizado);
  check('cliente: excluir apaga nome, WhatsApp e observação e deixa os horários', ec.ok && ec.total === 3 && anon.length === 3 && anon.every(a => a.cliente.nome === 'Cliente removido' && !a.cliente.whats) &&
    !M.clientes(db).some(x => x.whats === '11955554444') && /não encontrado/.test(ex('cliente-excluir', { chave: '11955554444' }).erros.join()));
  // Pendências para abrir a agenda (versão oficial)
  const vazio = { config: { funcionamento: {}, horarioConfirmado: false }, servicos: [{ id: 's1', nome: 'Corte', duracao: 30, ativo: false, revisar: true }], profissionais: [], agendamentos: [] };
  const pend = (b) => M.pendencias(b).filter(x => !x.ok).map(x => x.id).join();
  check('pendências: serviço a revisar, sem profissional e horário não confirmado', pend(vazio) === 'servicos,profissionais,horario');
  M.executar(vazio, 'servico', { id: 's1', nome: 'Corte', duracao: 30, preco: '40', ativo: true }, { agora: AGORA, porDono: true });
  M.executar(vazio, 'profissional', { nome: 'Ana', servicos: ['s1'], ativo: true }, { agora: AGORA, porDono: true, aleatorio });
  M.executar(vazio, 'funcionamento', { dias: dias('09:00', '18:00') }, { agora: AGORA, porDono: true });
  check('pendências: tudo resolvido depois de revisar, cadastrar e salvar o horário', pend(vazio) === '', pend(vazio));
}

// ─── 2. Dados da demonstração (a partir da barbearia de exemplo) ──────────────
const AGORA_DEMO = new Date('2026-12-03T13:00:00-03:00'); // quinta-feira, 13h em Londrina
const projetoB = pj.conferir(copia(fx.PROJETO_BARBEARIA), fx.BARBEARIA, { totalFotos: 0 }).projeto;
function leadDe(base, projeto, slug, extra = {}) {
  const l = copia(base);
  l.id = `teste-${slug}`;
  l.previa = { versao: 2, slug, projeto, fotos: [], criadaEm: new Date(AGORA_DEMO.getTime() - 86400000).toISOString(), expiraEm: new Date(AGORA_DEMO.getTime() + 29 * 86400000).toISOString(), ...extra };
  return l;
}
const leadB = leadDe(fx.BARBEARIA, projetoB, 'barbearia-teste-abc123');
{
  const db = exemplo.demonstracao(leadB, { agora: AGORA_DEMO });
  const itens = projetoB.textos.catalogo.itens;
  check('demonstração: os serviços são os do site, na mesma ordem (s1, s2...)', db.servicos.length === itens.length && db.servicos.every((s, k) => s.id === `s${k + 1}` && s.nome === itens[k].nome));
  check('demonstração: o cliente nunca vê preço de exemplo (preço vazio; o de exemplo fica só para o painel)', db.servicos.every(s => s.preco === null && s.precoExemplo > 0) &&
    db.servicos.every(s => M.valorTotal(db, [s.id]) === null));
  check('demonstração: a etiqueta "exemplo" do site vai junto para o serviço', db.servicos.every((s, k) => s.exemplo === (itens[k].origem === 'exemplo')));
  const combo = db.servicos.find(s => s.nome === 'Corte e barba');
  check('demonstração: o combo inclui o corte e a barba da lista', combo && combo.itens.map(id => M.servico(db, id).nome).join(' + ') === 'Corte na tesoura + Barba na navalha', combo && JSON.stringify(combo.itens));
  check('demonstração: o horário é o do Google (fechado domingo e segunda; 9h às 19h)', !db.exemplo.horario && db.config.funcionamento[0].length === 0 && db.config.funcionamento[1].length === 0 &&
    JSON.stringify(db.config.funcionamento[4]) === '[[540,1140]]');
  const semHorario = exemplo.funcionamentoDoGoogle([]);
  check('demonstração: sem horário no Google, um horário de exemplo marcado', semHorario.exemplo === true && semHorario.funcionamento[2].length === 1);
  check('demonstração: horário do Google com intervalo e madrugada', JSON.stringify(exemplo.funcionamentoDoGoogle(['sexta-feira: 09:00 – 12:00, 13:30 – 02:00', 'sábado: Fechado']).funcionamento[5]) === '[[540,720],[810,1440]]');
  check('demonstração: fuso pela UF da barbearia', db.config.fuso === 'America/Sao_Paulo' && exemplo.demonstracao({ ...leadB, uf: 'AM' }, { agora: AGORA_DEMO }).config.fuso === 'America/Manaus');
  check('demonstração: 3 profissionais de exemplo, marcados e sem foto de pessoa', db.profissionais.length === 3 && db.profissionais.every(p => p.exemplo === true && p.iniciais.length === 1 &&
    !Object.keys(p).some(k => /foto|imagem|img|avatar/i.test(k))));
  check('demonstração: todo profissional faz algum serviço e todo serviço tem quem faça', db.profissionais.every(p => p.servicos.length) && db.servicos.every(s => M.profissionaisAptos(db, [s.id]).length));
  check('demonstração: os agendamentos são fictícios (marcados, sem valor e sem telefone de ninguém)', db.agendamentos.length > 30 &&
    db.agendamentos.every(a => a.origem === 'exemplo' && a.valor === null && a.cliente.whats === '' && a.id.startsWith('ex-')), db.agendamentos.length);
  const conflitos = db.agendamentos.filter(a => a.status !== 'cancelado').filter((a, i, l) => l.some((b, j) => j !== i && b.profissional === a.profissional && b.data === a.data && b.status !== 'cancelado' && a.ini < b.fim && b.ini < a.fim));
  check('demonstração: nenhum agendamento de exemplo em conflito', !conflitos.length, conflitos.slice(0, 2).map(a => `${a.data} ${M.hhmm(a.ini)} ${a.profissional}`).join('; '));
  const fora = db.agendamentos.filter(a => !M.janelas(db, M.profissional(db, a.profissional), a.data).some(([x, y]) => a.ini >= x && a.fim <= y));
  check('demonstração: todos dentro do horário de quem atende (sem almoço, folga nem dia fechado)', !fora.length, fora.slice(0, 2).map(a => `${a.data} ${M.hhmm(a.ini)} ${a.profissional}`).join('; '));
  const hoje = M.agoraNoFuso(db.config.fuso, AGORA_DEMO);
  check('demonstração: o que já passou está concluído, cancelado ou com falta; o futuro, confirmado ou cancelado',
    db.agendamentos.every(a => (M.minutosAte(hoje, a.data, a.fim) <= 0 ? ['concluido', 'cancelado', 'faltou'] : ['confirmado', 'cancelado']).includes(a.status)));
  check('demonstração: um bloqueio de exemplo, marcado', db.config.bloqueios.length === 1 && /exemplo/.test(db.config.bloqueios[0].motivo));
  check('demonstração: a mesma empresa no mesmo dia gera os mesmos dados (site e painel iguais)', JSON.stringify(exemplo.demonstracao(leadB, { agora: AGORA_DEMO })) === JSON.stringify(db));
  check('demonstração: outra empresa gera outra agenda', JSON.stringify(exemplo.demonstracao(leadDe(fx.BARBEARIA, projetoB, 'outra-barbearia-xyz789'), { agora: AGORA_DEMO }).agendamentos) !== JSON.stringify(db.agendamentos));
  const pr = exemplo.previaDoPainel(db, { agora: AGORA_DEMO });
  const doDia = db.agendamentos.filter(a => a.data === pr.data);
  const r = M.resumo(db, { agora: hoje, data: pr.data });
  check('demonstração: a prévia do painel no site tem os mesmos números do painel', pr.ehHoje && pr.data === '2026-12-03' && pr.agendamentos === r.hoje && pr.concluidos === r.concluidos &&
    pr.livres === r.livres && pr.previsto.v === r.previsto.v && pr.previsto.exemplo === true, JSON.stringify({ pr: [pr.agendamentos, pr.concluidos, pr.livres, pr.previsto], r: [r.hoje, r.concluidos, r.livres, r.previsto] }));
  check('demonstração: as linhas da prévia são agendamentos de verdade do dia ou horários livres', pr.linhas.length >= 4 && pr.linhas.every(l => l.status === 'livre' ||
    doDia.some(a => a.ini === l.ini && a.cliente.nome === l.cliente)));
  const ph = exemplo.proximosHorarios(db, { agora: AGORA_DEMO });
  const livresHoje = M.horariosLivres(db, { data: ph.data, servicos: [ph.servico.id], profissional: 'qualquer', agora: hoje }).map(s => s.ini);
  check('demonstração: os próximos horários do site estão livres de verdade (e depois de agora)', ph.horarios.length === 8 && ph.horarios.every(h => livresHoje.includes(h) && (ph.data > hoje.data || h > hoje.min)));
  const domingo = exemplo.previaDoPainel(db, { agora: new Date('2026-12-06T10:00:00-03:00') });
  check('demonstração: com a barbearia fechada hoje, a prévia mostra o próximo dia aberto', !domingo.ehHoje && domingo.data === '2026-12-08');
  check('demonstração: só barbearia e odontologia têm o agendamento', exemplo.temAgenda(leadB) && !exemplo.temAgenda(leadDe(fx.PIZZARIA, fx.PROJETO_PIZZARIA, 'pizzaria-teste-abc123')) &&
    !exemplo.temAgenda(leadDe(fx.HAMBURGUERIA, fx.PROJETO_HAMBURGUERIA, 'hamburgueria-teste-abc123')) &&
    exemplo.temAgenda(leadDe(fx.CLINICA, fx.PROJETO_CLINICA, 'clinica-teste-abc123')) && !exemplo.temAgenda({ ...fx.BARBEARIA }) && !exemplo.temAgenda({ ...fx.CLINICA }));
}

// ─── 3. Páginas ───────────────────────────────────────────────────────────────
function problemasDeSeguranca(html) {
  const p = [];
  if (/\sstyle="/i.test(html) || /<style[\s>]/i.test(html)) p.push('estilo em linha');
  if (/\son[a-z]+="/i.test(html)) p.push('evento em linha (onclick...)');
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1];
    if (/type="application\/json"/.test(attrs)) continue;
    if (!/src="\/p\/arquivos\/v2\/[a-z-]+\.js(\?v=[0-9a-f]{10})?"/.test(attrs) || m[2].trim()) p.push(`script em linha ou de fora: ${attrs.trim().slice(0, 60)}`);
  }
  // arquivos que a página carrega (links comuns, como o Instagram da empresa, podem ir para fora)
  const recursos = [...html.matchAll(/<(?:script|img|iframe|source|video|audio)\b[^>]*\ssrc="([^"]+)"|<link\b(?![^>]*rel="canonical")[^>]*\shref="([^"]+)"/gi)].map(m => m[1] || m[2]);
  const fora = recursos.filter(u => /^(https?:)?\/\//i.test(u) && !/^https:\/\/(www\.google\.com\/maps|maps\.google\.com)/.test(u));
  if (fora.length) p.push(`arquivo de fora do sistema: ${fora.slice(0, 2).join(' ')}`);
  if (/undefined|NaN|\[object Object\]/.test(html)) p.push('valor vazio no HTML');
  return p;
}
{
  const htmlA = paginas.paginaAgendar(leadB, { agora: AGORA_DEMO });
  const htmlP = paginas.paginaPainel(leadB, { agora: AGORA_DEMO });
  for (const [nome, html, pacote] of [['agendamento', htmlA, 'agendar.js'], ['painel', htmlP, 'painel.js']]) {
    check(`página do ${nome}: sem estilo, evento ou script em linha (só o bloco de dados) e nada de fora`, !problemasDeSeguranca(html).length, problemasDeSeguranca(html).join('; '));
    check(`página do ${nome}: da empresa certa, em modo demonstração, com a faixa da GBL`, html.includes('data-previa="barbearia-teste-abc123"') && /data-modo="demo"/.test(html) &&
      /Demonstração não oficial/.test(html) && /<meta name="robots" content="noindex/.test(html));
    check(`página do ${nome}: script e estilo com a versão no endereço`, html.includes(`src="${paginas.rota(pacote)}"`) && html.includes(`href="${paginas.rota('agenda.css')}"`) &&
      html.includes(`href="/p/barbearia-teste-abc123/tema.css${nome === 'painel' ? '?pg=painel' : ''}"`));
    const m = html.match(/<script type="application\/json" id="agenda-dados">([\s\S]*?)<\/script>/);
    const dados = m && JSON.parse(m[1]);
    check(`página do ${nome}: os dados da demonstração vão junto (os mesmos do site)`, dados && JSON.stringify(dados.base) === JSON.stringify(exemplo.demonstracao(leadB, { agora: AGORA_DEMO })) &&
      dados.rotas.site === '/p/barbearia-teste-abc123' && Object.keys(dados.icones).length > 20);
  }
  check('página do agendamento: aviso de que nada é reservado na barbearia nem enviado', /nenhum horário é reservado na /i.test(htmlA) && /nada é enviado/i.test(htmlA));
  check('página do painel: aviso de dados fictícios e de que a versão oficial tem login', /dados fictícios/i.test(htmlP) && /login com senha/i.test(htmlP));
  const comPonto = leadDe({ ...fx.BARBEARIA, name: 'Alemão Barber.' }, projetoB, 'alemao-barber-abc123');
  const [agendarP, painelP] = [paginas.paginaAgendar(comPonto, { agora: AGORA_DEMO }), paginas.paginaPainel(comPonto, { agora: AGORA_DEMO })];
  const rodapeA = (agendarP.match(/<footer class="rodape ag-rodape">[\s\S]*?<\/footer>/) || [''])[0];
  check('páginas do agendamento e do painel: nome com ponto sem ponto duplo ("© ano Alemão Barber." no rodapé do agendamento)',
    /© \d{4} Alemão Barber\. Demonstração não oficial/.test(rodapeA) && !/Barber\.\./.test(agendarP + painelP), (rodapeA.match(/©[^<]*/) || [''])[0]);
  const perigoso = leadDe({ ...fx.BARBEARIA, name: 'Barbearia </script><script>alert(1)</script>' }, projetoB, 'barbearia-perigo-abc123');
  const htmlX = paginas.paginaAgendar(perigoso, { agora: AGORA_DEMO });
  check('página do agendamento: nome com "</script>" não fecha o bloco de dados', !/<script>alert/.test(htmlX) && !problemasDeSeguranca(htmlX).length && paginas.jsonSeguro({ a: '</script>' }) === '{"a":"\\u003c/script>"}');
  const js = paginas.pacote('agendar.js').conteudo;
  check('pacotes: o script do agendamento leva o motor, a loja do aparelho e a tela; o do painel também', /AgendaMotor/.test(js) && /AgendaLoja/.test(js) &&
    /AgendaMotor/.test(paginas.pacote('painel.js').conteudo) && paginas.pacote('nao-existe.js') === null);
  check('pacotes: nenhum envio de dados pela rede (sem fetch, XMLHttpRequest nem sendBeacon)', !/\bfetch\(|XMLHttpRequest|sendBeacon|navigator\.share/.test(js + paginas.pacote('painel.js').conteudo));
  check('pacotes: a versão muda com o conteúdo (10 letras do hash)', /\?v=[0-9a-f]{10}$/.test(paginas.rota('barbearia.css')) && paginas.pacote('site-agenda.css') === null);
}
{
  // Site da barbearia (demonstração)
  const html = pagina.pagina(leadB, { base: 'https://exemplo.com.br', agora: AGORA_DEMO });
  const db = exemplo.demonstracao(leadB, { agora: AGORA_DEMO });
  check('site: sem estilo nem script em linha', !problemasDeSeguranca(html).length, problemasDeSeguranca(html).join('; '));
  const botoes = [...html.matchAll(/<a class="btn[^"]*" href="([^"]+)"><span>Agendar horário<\/span>/g)].map(m => m[1]);
  check('site: os botões "Agendar horário" (abertura, menu, catálogo, final) vão para o agendamento, não para o WhatsApp', botoes.length >= 4 &&
    botoes.every(h => h === '/p/barbearia-teste-abc123/agendar'), botoes.join(' '));
  check('site: sem o formulário do WhatsApp e sem a seção "Como funciona" repetida', !/id="form-acao"/.test(html) && !/id="como-funciona"/.test(html) && !/href="#agendar"/.test(html));
  const servicos = [...html.matchAll(/<a class="item-agendar" href="([^"]+)" aria-label="Agendar: ([^"]+)">/g)];
  check('site: cada serviço tem o seu "Agendar", que já abre o agendamento com ele escolhido', servicos.length === db.servicos.length &&
    servicos.every(([, href, nome]) => { const id = href.split('servico=')[1]; return M.servico(db, id) && M.servico(db, id).nome === pagina.esc(nome).replace(/&amp;/g, '&'); }),
  servicos.map(m => m[1]).join(' '));
  const chips = [...html.matchAll(/href="\/p\/barbearia-teste-abc123\/agendar\?servico=(s\d+)&amp;data=([\d-]+)&amp;hora=(\d\d:\d\d)"/g)];
  const hoje = M.agoraNoFuso(db.config.fuso, AGORA_DEMO);
  check('site: "Agende online" com os próximos horários livres de verdade', chips.length === 8 && chips.every(([, s, d, h]) =>
    M.horariosLivres(db, { data: d, servicos: [s], profissional: 'qualquer', agora: hoje }).some(x => x.ini === M.paraMin(h))), chips.length);
  check('site: o painel fica fora do site (sem a prévia do painel nem link para ele; o painel tem link próprio)', !/painel-do-dono|dono-painel|\/painel"|exemplificar o painel/.test(html));
  const duracoes = [...html.matchAll(/<span class="bb-dur">[\s\S]*?<span>([^<]+)<\/span><\/span>/g)].map(m => m[1]);
  check('site: cada serviço com a duração da demonstração e o valor "a definir", com o aviso de demonstração', duracoes.length === db.servicos.length &&
    duracoes.every((d, k) => d === M.textoDuracao(db.servicos[k].duracao)) && (html.match(/Valor a definir/g) || []).length === db.servicos.length &&
    /Demonstração: as durações são estimadas e os valores ficam a definir/.test(html), duracoes.join(', '));
  const equipe = [...html.matchAll(/href="\/p\/barbearia-teste-abc123\/agendar\?profissional=(p\d+)"><span>Agendar com ([^<]+)<\/span>/g)];
  check('site: equipe com os profissionais de exemplo (marcados), cada um com o seu "Agendar com"', equipe.length === db.profissionais.length &&
    equipe.every(([, id, nome]) => M.profissional(db, id) && M.profissional(db, id).nome === nome) && /Profissionais de exemplo, só para a demonstração/.test(html) &&
    !/<img[^>]*bb-prof/.test(html), equipe.map(m => m[2]).join(', '));
  check('site: barra de agendar no celular, estilo próprio e a classe do agendamento', /id="barra-agendar"/.test(html) && html.includes(paginas.rota('barbearia.css')) && /class="[^"]*com-agenda/.test(html) &&
    !/class="flutuante"/.test(html));
  check('site: sem promessa de resultado nem confirmação falsa', !/garant|resultado certo|aumente suas vendas|confirmado pelo whatsapp/i.test(html));
  const texto = html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
  check('site: nada de avaliação (selo, estrelas, nota, quantidade ou seção); o horário só no cartão de localização', !/class="[^"]*\b(selo|estrelas|av-[a-z]+|etq-fav)\b|id="avaliacoes"|href="#avaliacoes"/.test(html) &&
    !/avaliações|elogi|depoimento|estrelas|★|no Google|(^|[^\d,.])4,9([^\d]|$)|380 avalia|\(380\)/i.test(texto) && !/rodape-tit">Horário/.test(html) && (html.match(/<table class="horarios">/g) || []).length === 1,
  (texto.match(/.{0,40}(avaliações|elogi|estrelas|★|no Google|4,9).{0,40}/i) || [''])[0]);
  const oficial = pagina.pagina(leadB, { base: 'https://exemplo.com.br', modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO, agora: AGORA_DEMO });
  check('site exportado (.zip): continua com o formulário do WhatsApp, sem o agendamento de demonstração', /id="form-acao"/.test(oficial) && !/\/agendar|painel-do-dono|site-agenda|com-agenda|barra-agendar|fictício/.test(oficial));
}
{
  // Os outros nichos continuam iguais (o "outro" usa a ficha da pizzaria com outro segmento)
  const OUTRO = { ...copia(fx.PIZZARIA), id: 'teste-outro', name: 'Ateliê Ponto Firme', segment: 'outro', category: 'Loja de artesanato' };
  for (const [nome, base, projeto] of [['pizzaria', fx.PIZZARIA, fx.PROJETO_PIZZARIA], ['hamburgueria', fx.HAMBURGUERIA, fx.PROJETO_HAMBURGUERIA], ['outro', OUTRO, fx.PROJETO_PIZZARIA]]) {
    const l = leadDe(base, pj.conferir(copia(projeto), base, { totalFotos: 0 }).projeto, `${nome.normalize('NFD').replace(/[^a-z]/g, '')}-teste-abc123`);
    for (const modo of ['demo', 'oficial']) {
      const html = pagina.pagina(l, modo === 'oficial' ? { base: 'https://exemplo.com.br', modo, rotas: pagina.ROTAS_EXPORTACAO } : { base: 'https://exemplo.com.br' });
      check(`outros nichos (${nome}, ${modo === 'demo' ? 'demonstração' : 'exportado'}): sem agendamento online, com o formulário do WhatsApp`, /id="form-acao"/.test(html) &&
        !/\/agendar|\/painel|site-agenda|com-agenda|barra-agendar|item-agendar|agende-horas|dono-painel/.test(html));
    }
    check(`outros nichos (${nome}): sem o guia da barbearia no pedido à IA`, !JSON.stringify(pj.pedido(base)).includes('Guia deste nicho') && !/agendamento online/.test(pj.recursos(l.previa.projeto, base)));
  }
  // Odontologia: agendamento de consultas na demonstração (o .zip leva ao contato até a versão oficial do consultório)
  {
    const l = leadDe(fx.CLINICA, pj.conferir(copia(fx.PROJETO_CLINICA), fx.CLINICA, { totalFotos: 0 }).projeto, 'clinica-teste-abc123');
    const demo = pagina.pagina(l, { base: 'https://exemplo.com.br' });
    const zip = pagina.pagina(l, { base: 'https://exemplo.com.br', modo: 'oficial', rotas: pagina.ROTAS_EXPORTACAO });
    check('odontologia (demonstração): agendamento online no lugar do formulário do WhatsApp', !/id="form-acao"/.test(demo) &&
      /href="\/p\/clinica-teste-abc123\/agendar"/.test(demo) && /class="od [^"]*com-agenda/.test(demo) && /class="barra-agendar"/.test(demo));
    check('odontologia (exportado): sem a agenda oficial, os botões levam ao contato (sem agendamento de exemplo)', !/id="form-acao"/.test(zip) &&
      !/\/agendar|\/painel|com-agenda|barra-agendar|agende-horas/.test(zip) && /href="#contato"><span>Agendar avaliação/.test(zip));
    check('odontologia: o pedido à IA leva o guia da odontologia (e não o da barbearia)', JSON.stringify(pj.pedido(fx.CLINICA)).includes('Guia deste nicho (odontologia') &&
      !/Não use preto com dourado por padrão/.test(pj.guiaDoNicho(fx.CLINICA)) && /agendamento online de consultas/.test(pj.recursos(l.previa.projeto, fx.CLINICA)));
  }
  check('barbearia: o pedido à IA leva o guia do nicho (visual variado, textos sem dizer o canal)', JSON.stringify(pj.pedido(fx.BARBEARIA)).includes('Guia deste nicho') &&
    /Não use preto com dourado por padrão/.test(pj.guiaDoNicho(fx.BARBEARIA)) && /sem dizer por onde/.test(pj.guiaDoNicho(fx.BARBEARIA)));
  check('barbearia: a ficha da mensagem diz que o site tem agendamento online e painel em demonstração', /agendamento online.*painel.*demonstração com dados fictícios/.test(pj.recursos(projetoB, fx.BARBEARIA)));
  check('paletas da barbearia: só valem para barbearia', temas.paletaDoNicho('couro', 'barbearia') && !temas.paletaDoNicho('couro', 'pizzaria') && !temas.paletaDoNicho('ingles', 'odontologia') && temas.paletaDoNicho('noite', 'pizzaria'));
  const pz = copia(fx.PROJETO_PIZZARIA);
  pz.direcao.paleta = 'couro';
  const conf = pj.conferir(pz, fx.PIZZARIA, { totalFotos: 0 });
  check('paletas da barbearia: numa pizzaria, a conferência troca a paleta', conf.projeto.direcao.paleta !== 'couro', conf.projeto.direcao.paleta);
}

// ─── 4. Servidor: rotas, segurança e arquivos ─────────────────────────────────
async function servidor() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agenda-teste-'));
  const agora = Date.now();
  const validade = (dias) => ({ criadaEm: new Date(agora - 86400000).toISOString(), expiraEm: new Date(agora + dias * 86400000).toISOString() });
  const barb = leadDe(fx.BARBEARIA, projetoB, 'barbearia-servidor-abc123', validade(20));
  const vencida = leadDe({ ...fx.BARBEARIA, placeId: 'p-vencida' }, projetoB, 'barbearia-vencida-abc123', validade(-1));
  vencida.id = 'teste-vencida';
  const pizza = leadDe(fx.PIZZARIA, pj.conferir(copia(fx.PROJETO_PIZZARIA), fx.PIZZARIA, { totalFotos: 0 }).projeto, 'pizzaria-servidor-abc123', validade(20));
  fs.writeFileSync(path.join(dataDir, 'leads.json'), JSON.stringify([barb, vencida, pizza]));
  const port = 4100 + Math.floor(Math.random() * 400);
  const base = `http://127.0.0.1:${port}`;
  const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: 'senha-de-teste', NODE_ENV: 'test', QA_FALSO: '1', WHATSAPP_FAKE: '1' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('o servidor não subiu')), 20000);
      app.stdout.on('data', d => { if (String(d).includes('rodando')) { clearTimeout(t); resolve(); } });
      app.on('exit', c => reject(new Error(`servidor saiu (${c})`)));
    });
    const get = async (u) => { const r = await fetch(base + u); return { status: r.status, tipo: r.headers.get('content-type') || '', csp: r.headers.get('content-security-policy') || '', robo: r.headers.get('x-robots-tag') || '', texto: await r.text() }; };
    for (const p of ['agendar', 'painel']) {
      const r = await get(`/p/barbearia-servidor-abc123/${p}`);
      check(`servidor: /${p} da barbearia abre, com a política de segurança e fora do Google`, r.status === 200 && /text\/html/.test(r.tipo) && /script-src 'self';/.test(r.csp) &&
        !/unsafe-inline/.test(r.csp) && /noindex/.test(r.robo) && r.texto.includes('data-previa="barbearia-servidor-abc123"'), `${r.status} ${r.csp.slice(0, 60)}`);
      const arquivos = [...new Set([...r.texto.matchAll(/(?:href|src)="(\/p\/[^"]+\.(?:css|js|svg|woff2)(?:\?v=[0-9a-f]+)?)"/g)].map(m => m[1]))];
      const ruins = [];
      for (const a of arquivos) { const x = await get(a); if (x.status !== 200 || !/(css|javascript|svg|woff2)/.test(x.tipo)) ruins.push(`${a} ${x.status} ${x.tipo}`); }
      check(`servidor: os arquivos da página /${p} abrem (scripts, estilos, ícone e fontes)`, arquivos.length >= 4 && !ruins.length, ruins.join('; ') || arquivos.length);
    }
    const site = await get('/p/barbearia-servidor-abc123');
    check('servidor: o site da barbearia leva o estilo próprio, que abre', site.status === 200 && (await get(paginas.rota('barbearia.css'))).status === 200 &&
      site.texto.includes(paginas.rota('barbearia.css')));
    check('servidor: pizzaria não tem agendamento nem painel (404)', (await get('/p/pizzaria-servidor-abc123/agendar')).status === 404 && (await get('/p/pizzaria-servidor-abc123/painel')).status === 404);
    check('servidor: empresa que não existe (404) e site vencido (410)', (await get('/p/nao-existe-abc123/agendar')).status === 404 && (await get('/p/barbearia-vencida-abc123/agendar')).status === 410 &&
      (await get('/p/barbearia-vencida-abc123/painel')).status === 410);
    check('servidor: pacote que não existe (404)', (await get('/p/arquivos/v2/nao-existe.js')).status === 404);
    const lido = JSON.parse(fs.readFileSync(path.join(dataDir, 'leads.json'), 'utf8'));
    check('servidor: abrir o agendamento e o painel não conta como abertura do site nem grava nada da demonstração',
      !lido.find(l => l.id === barb.id).previa.aberturas && !fs.readdirSync(dataDir).some(f => /agenda/i.test(f)), JSON.stringify(lido.find(l => l.id === barb.id).previa).slice(0, 120));
  } finally {
    // espera o servidor sair antes de apagar a pasta (ele ainda pode estar gravando)
    if (app.exitCode === null) await new Promise(r => { app.once('exit', r); app.kill(); });
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

servidor().catch(e => { falhas++; console.log(`FALHA servidor: ${e.message}`); }).finally(() => {
  console.log(`\n${ok} ok, ${falhas} falhas`);
  process.exit(falhas ? 1 : 0);
});
