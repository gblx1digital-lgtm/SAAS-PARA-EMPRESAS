/**
 * Versão oficial do agendamento (barbearias e consultórios de odontologia que fecharam com a GBL). Cada tipo tem a sua
 * pasta no volume, com o seu segredo (uma pasta nunca lê a outra):
 *
 *   DATA_DIR/barbearias/    as barbearias (como sempre)
 *   DATA_DIR/consultorios/  os consultórios de odontologia
 *
 * Dentro de cada uma, uma pasta por empresa:
 *
 *   <código>/conta.json   situação, agenda aberta ou fechada, senha do dono (scrypt), endereço do site da empresa,
 *                         histórico de eventos e, no consultório, o responsável técnico e o CRO
 *   <código>/agenda.json  os dados do motor (serviços, profissionais, horários e agendamentos), a revisão (rev) e as
 *                         chaves de repetição (48 h)
 *   <código>/agenda.anterior.json  a agenda como estava antes da última mudança
 *   <código>/copias/      a agenda como estava antes da primeira mudança de cada dia (14 dias)
 *   .segredo              chave aleatória das assinaturas (sessão do dono, chave do cliente)
 *
 * A pasta só nasce na ativação: a demonstração (/p/...) nunca grava nada aqui.
 *
 * Toda mudança na agenda passa por mutar(): uma de cada vez por empresa, numa cópia dos dados; grava de forma
 * atômica (arquivo temporário, fsync e rename) e só então troca a memória e responde. Se a gravação falhar, nada é
 * confirmado. Se o arquivo estiver danificado, a conta fica em erro (nunca recomeça vazia) até a GBL restaurar a
 * última cópia boa.
 *
 * O módulo exporta as funções das barbearias (o uso de sempre) e, à parte, as dos consultórios (consultorios),
 * a busca pelo código nas duas pastas (deCodigo) e a escolha pelo nicho da empresa (doLead).
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');
const storage = require('../storage');
const M = require('./motor');
const exemplo = require('./exemplo');
const regras = require('../ia-regras');
const kit = require('../kit');

const scrypt = promisify(crypto.scrypt);
const VERSAO = 1;
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const COPIAS_DIAS = 14;
const CHAVES_MS = 48 * 3600 * 1000;
const MAX_EVENTOS = 200;
const SENHA_MIN = 10;
const LIMITE_CLIENTE = 4; // agendamentos futuros por WhatsApp (agendamento online)
const ALFABETO_SENHA = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';

/** Os dois tipos de conta: pasta, prefixo dos registros (logs), travas e as palavras de cada um. */
const TIPOS = {
  barbearia: {
    pasta: 'barbearias', log: '[barbearias]', trava: 'barbearia', raiz: 'barbearia',
    naoEncontrada: 'Barbearia não encontrada.', semCodigo: 'Não foi possível gerar o código da barbearia. Tente de novo.',
    ativada: 'Versão oficial ativada: agenda fechada para clientes até o dono revisar serviços, equipe e horário.',
    suspensa: 'Conta suspensa: o agendamento online e o painel do dono ficam fora do ar.',
    senhaTrocada: 'O dono trocou a senha: os outros aparelhos saíram do painel.',
    aberta: 'Agenda aberta para os clientes.',
    restauradaIncompleta: 'Agenda fechada para novos agendamentos: a cópia restaurada não tem serviços, equipe ou horário completos.',
    acessoGbl: 'A GBL abriu o painel da barbearia.'
  },
  odontologia: {
    pasta: 'consultorios', log: '[consultorios]', trava: 'consultorio', raiz: 'consultorio',
    naoEncontrada: 'Consultório não encontrado.', semCodigo: 'Não foi possível gerar o código do consultório. Tente de novo.',
    ativada: 'Versão oficial ativada: agenda fechada para pacientes até o consultório revisar atendimentos, profissionais e horário.',
    suspensa: 'Conta suspensa: o agendamento online e o painel do consultório ficam fora do ar.',
    senhaTrocada: 'O consultório trocou a senha: os outros aparelhos saíram do painel.',
    aberta: 'Agenda aberta para os pacientes.',
    restauradaIncompleta: 'Agenda fechada para novos agendamentos: a cópia restaurada não tem atendimentos, profissionais ou horário completos.',
    acessoGbl: 'A GBL abriu o painel do consultório.'
  }
};

const codigoValido = (c) => typeof c === 'string' && /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(c);
const copia = (o) => JSON.parse(JSON.stringify(o));
const agoraIso = () => new Date().toISOString();
function erro(status, message, extra) { return Object.assign(new Error(message), { status }, extra || {}); }
/** O código já existe em alguma das pastas? (o endereço /s/<código> é um só para barbearias e consultórios) */
const codigoEmUso = (codigo) => Object.values(TIPOS).some(t => fs.existsSync(path.join(storage.DATA_DIR, t.pasta, codigo)));

// ─── Testes: simular falha de gravação (só com NODE_ENV=test) ─────────────────
const teste = { falhar: 0 };
function falharGravacoes(n) { if (process.env.NODE_ENV === 'test') teste.falhar = Math.max(0, Number(n) || 0); }

// ─── Gravação atômica ─────────────────────────────────────────────────────────
/** Grava num arquivo temporário, força para o disco e só então troca pelo arquivo de verdade. */
async function gravarAtomico(arquivo, dados) {
  if (teste.falhar > 0) { teste.falhar--; throw Object.assign(new Error('falha simulada na gravação'), { code: 'EIO' }); }
  const tmp = `${arquivo}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  let fh = null;
  try {
    fh = await fsp.open(tmp, 'w', 0o600);
    await fh.writeFile(JSON.stringify(dados));
    await fh.sync();
    await fh.close();
    fh = null;
    await fsp.rename(tmp, arquivo);
  } catch (e) {
    if (fh) await fh.close().catch(() => {});
    await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
  // O rename só sobrevive a uma queda de energia depois do fsync da pasta (alguns sistemas não deixam: tudo bem)
  try { const d = await fsp.open(path.dirname(arquivo), 'r'); try { await d.sync(); } finally { await d.close(); } } catch (e) { /* ignore */ }
}

function iguais(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
/** Chave de repetição do pedido (clique duplo, internet que caiu): ligada ao WhatsApp de quem pediu. */
const chaveRepeticao = (repeticao, whats) => crypto.createHash('sha256').update(`${String(repeticao)}:${M.normalizarWhats(whats)}`).digest('hex').slice(0, 32);
/** Sorteio com o gerador do sistema (códigos dos agendamentos e ids). */
const aleatorio = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;

// ─── Senha do dono (scrypt) ───────────────────────────────────────────────────
async function hashSenha(senha, sal = crypto.randomBytes(16)) {
  const h = await scrypt(String(senha).normalize('NFKC'), sal, 64, SCRYPT);
  return { hash: h.toString('base64'), sal: sal.toString('base64'), N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p };
}
async function senhaConfere(registro, senha) {
  if (!registro || !registro.hash || typeof senha !== 'string' || !senha || senha.length > 200) return false;
  const h = await scrypt(senha.normalize('NFKC'), Buffer.from(registro.sal, 'base64'), 64,
    { N: registro.N || SCRYPT.N, r: registro.r || SCRYPT.r, p: registro.p || SCRYPT.p, maxmem: SCRYPT.maxmem });
  const esperado = Buffer.from(registro.hash, 'base64');
  return esperado.length === h.length && crypto.timingSafeEqual(esperado, h);
}
/** 12 letras e números sem os que confundem (0/O, 1/l/I). */
function senhaAleatoria(n = 12) {
  let s = '';
  while (s.length < n) s += ALFABETO_SENHA[crypto.randomInt(0, ALFABETO_SENHA.length)];
  return s;
}
function problemaDaSenha(nova) {
  if (typeof nova !== 'string' || nova.length < SENHA_MIN) return `A senha nova precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (nova.length > 200) return 'A senha nova pode ter até 200 caracteres.';
  if (/^(.)\1+$/.test(nova)) return 'Escolha uma senha menos óbvia (não repita o mesmo caractere).';
  return '';
}

function lerJson(arquivo) {
  const txt = fs.readFileSync(arquivo, 'utf8');
  return JSON.parse(txt);
}
function agendaValida(a) {
  const db = a && a.db;
  return Boolean(db && Array.isArray(db.servicos) && Array.isArray(db.profissionais) && Array.isArray(db.agendamentos) && db.config && typeof db.config === 'object' && Number.isInteger(a.rev));
}

// ─── Banco inicial (nada inventado) ───────────────────────────────────────────
const FECHADO = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
/** Garante os feriados nacionais deste ano e do próximo (cada ano entra uma vez só: o dono pode tirar um). */
function manterFeriados(db, hoje) {
  const c = db.config;
  const ano = Number(hoje.data.slice(0, 4));
  if (!Array.isArray(c.feriadosAnos)) c.feriadosAnos = [];
  if (!Array.isArray(c.feriados)) c.feriados = [];
  for (const a of [ano, ano + 1]) {
    if (c.feriadosAnos.includes(a)) continue;
    c.feriadosAnos.push(a);
    for (const f of M.feriadosNacionais(a)) if (!c.feriados.some(x => x.data === f.data)) c.feriados.push({ ...f, nacional: true });
  }
  c.feriados.sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : 0));
}
function empresaDe(lead) {
  return {
    nome: regras.nomeCurto(lead.name), endereco: lead.address || [lead.bairro, lead.city, lead.uf].filter(Boolean).join(', '),
    cidade: [lead.city, lead.uf].filter(Boolean).join(' - ')
  };
}
function bancoInicial(lead, codigo, agora = new Date()) {
  const pv = lead.previa || {};
  const fuso = M.fusoDaUF(lead.uf);
  const hoje = M.agoraNoFuso(fuso, agora);
  const g = exemplo.funcionamentoDoGoogle(lead.hours);
  // Os serviços do site entram desligados e "a revisar": o dono confere duração e preço antes de ligar
  const servicos = exemplo.servicosDoSite(pv.projeto).map(s => ({ ...s, preco: null, precoExemplo: null, ativo: false, revisar: true, exemplo: false }));
  const db = {
    versao: VERSAO, slug: codigo, oficial: true, geradoEm: hoje.data,
    empresa: empresaDe(lead),
    config: {
      fuso, passoMin: 15, intervaloMin: 0, antecedenciaMin: 30, horizonteDias: 30, multiplos: true, cancelamentoHoras: 2,
      clienteCancela: true, clienteRemarca: true,
      // Horário do Google só quando ele existe de verdade; sem ele, tudo fechado até o dono preencher
      funcionamento: g.exemplo ? copia(FECHADO) : g.funcionamento, horarioConfirmado: false,
      feriados: [], feriadosAnos: [], especiais: [], bloqueios: []
    },
    servicos, profissionais: [], agendamentos: []
  };
  manterFeriados(db, hoje);
  return db;
}
/**
 * Banco inicial do consultório: os atendimentos da demonstração (os do site, s1, s2..., com os mesmos códigos dos
 * botões "Agendar", mais a avaliação e o retorno), todos desligados e "a revisar", sem preço e confirmados pelo
 * consultório até ele escolher; sem profissionais; horário do Google só quando ele existe; um atendimento por consulta.
 */
function bancoInicialConsultorio(lead, codigo, agora = new Date()) {
  const pv = lead.previa || {};
  const fuso = M.fusoDaUF(lead.uf);
  const hoje = M.agoraNoFuso(fuso, agora);
  const g = exemplo.funcionamentoDoGoogle(lead.hours);
  const servicos = exemplo.servicosOdonto(pv.projeto).map(s => ({
    id: s.id, nome: s.nome, descricao: s.descricao || '', categoria: s.categoria || '', duracao: s.duracao, preco: null, precoExemplo: null,
    itens: [], ativo: false, revisar: true, exemplo: false, origem: s.origem, confirmacao: 'consultorio', tratamento: s.tratamento, icone: s.icone || 'dente'
  }));
  const db = {
    versao: VERSAO, nicho: 'odontologia', slug: codigo, oficial: true, geradoEm: hoje.data,
    empresa: empresaDe(lead),
    config: {
      fuso, passoMin: 15, intervaloMin: 0, antecedenciaMin: 60, horizonteDias: 45, multiplos: false, cancelamentoHoras: 24,
      clienteCancela: true, clienteRemarca: true,
      funcionamento: g.exemplo ? copia(FECHADO) : g.funcionamento, horarioConfirmado: false,
      feriados: [], feriadosAnos: [], especiais: [], bloqueios: []
    },
    servicos, profissionais: [], agendamentos: []
  };
  manterFeriados(db, hoje);
  return db;
}

// ─── Consultório: responsável técnico e CRO (quadro da GBL) ───────────────────
const linha = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const texto = (v, max) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, ' ')
  .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
/**
 * Confere os dados do consultório que a GBL preencheu: o responsável técnico e o CRO dele (obrigatórios) e, se o
 * consultório confirmou, as especialidades registradas, a formação e um texto aprovado. Nada de promessa no texto.
 * Devolve { ok, dados, erros, campos }.
 */
function dadosDoConsultorio(entrada) {
  const e = entrada && typeof entrada === 'object' ? entrada : {};
  const erros = [];
  const campos = {};
  const falha = (campo, msg) => { erros.push(msg); campos[campo] = msg; };
  const responsavel = linha(e.responsavel, 120);
  if (responsavel.split(' ').filter(p => /\p{L}{2,}/u.test(p)).length < 2) falha('responsavel', 'Informe o nome completo do responsável técnico.');
  const cro = M.croDe(e.cro);
  if (!cro) falha('cro', 'Informe o CRO do responsável técnico: a sigla do estado e o número, como SP 12345.');
  const especialidades = linha(e.especialidades, 200);
  const formacao = linha(e.formacao, 200);
  const sobre = texto(e.texto, 600);
  // Sem promessa, avaliação nem link (regras do CFO); títulos e especialidades só nos campos próprios
  const pj = require('../site/projeto');
  const conferir = (campo, valor, nome, titulos) => {
    if (!valor) return;
    const q = pj.regrasOdontoQuebradas(valor, { titulos });
    if (q.length) falha(campo, `Confira ${nome}: tire ${q.join(', ')}. São regras do CFO para a publicidade.${titulos ? ' Formação e especialidades registradas vão nos campos próprios.' : ''}`);
    else if (/https?:\/\/|www\./i.test(valor)) falha(campo, `Confira ${nome}: sem links.`);
  };
  conferir('especialidades', especialidades, 'as especialidades', false);
  conferir('formacao', formacao, 'a formação', false);
  conferir('texto', sobre, 'o texto', true);
  if (erros.length) return { ok: false, erros, campos };
  return { ok: true, dados: { responsavel, cro, especialidades, formacao, texto: sobre }, erros: [], campos: {} };
}

/**
 * Cria o conjunto de funções de um tipo de conta (barbearia ou odontologia): cada um com a sua pasta, o seu segredo,
 * a sua memória e as suas travas.
 */
function criar(nicho) {
  const T = TIPOS[nicho];
  const OD = nicho === 'odontologia';
  const PASTA = path.join(storage.DATA_DIR, T.pasta);
  const pastaDe = (codigo) => path.join(PASTA, codigo);
  const arquivoConta = (codigo) => path.join(pastaDe(codigo), 'conta.json');
  const arquivoAgenda = (codigo) => path.join(pastaDe(codigo), 'agenda.json');
  const arquivoAnterior = (codigo) => path.join(pastaDe(codigo), 'agenda.anterior.json');
  const pastaCopias = (codigo) => path.join(pastaDe(codigo), 'copias');

  // ─── Segredo das assinaturas ────────────────────────────────────────────────
  let segredoCache = null;
  /** Lê (ou cria, na primeira ativação) o segredo. Sem conta nenhuma, não cria nada. */
  function segredo({ criar: criarSeFaltar = false } = {}) {
    if (segredoCache) return segredoCache;
    const arq = path.join(PASTA, '.segredo');
    try {
      const s = fs.readFileSync(arq, 'utf8').trim();
      if (/^[0-9a-f]{64}$/.test(s)) { segredoCache = Buffer.from(s, 'hex'); return segredoCache; }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (!criarSeFaltar && !fs.existsSync(PASTA)) return null;
    fs.mkdirSync(PASTA, { recursive: true, mode: 0o700 });
    const novo = crypto.randomBytes(32);
    const tmp = `${arq}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, novo.toString('hex'), { mode: 0o600 });
    fs.renameSync(tmp, arq);
    segredoCache = novo;
    return segredoCache;
  }
  function assinar(textoAssinado) {
    const s = segredo();
    if (!s) throw erro(503, 'Agenda indisponível no momento.');
    return crypto.createHmac('sha256', s).update(textoAssinado).digest('base64url');
  }
  /** Identificador público de um agendamento na grade de ocupação (não revela o id nem o código). */
  const refDe = (codigo, id) => `o${assinar(`ref:${codigo}:${id}`).slice(0, 12)}`;
  /** Chave que deixa o aparelho do cliente ver, remarcar e cancelar o próprio agendamento. */
  const chaveDoCliente = (codigo, id) => assinar(`cliente:${codigo}:${id}`).slice(0, 32);
  const confereChave = (codigo, id, chave) => typeof chave === 'string' && chave.length === 32 && iguais(chave, chaveDoCliente(codigo, id));

  // ─── Leitura (com memória) ──────────────────────────────────────────────────
  const contas = new Map();      // código → conta
  const agendas = new Map();     // código → { rev, db, chaves, atualizadoEm }
  const danificadas = new Map(); // código → motivo

  /** A conta (ou null se não existe). Nunca cria nada. */
  function conta(codigo) {
    if (!codigoValido(codigo)) return null;
    if (contas.has(codigo)) return contas.get(codigo);
    let c = null;
    try { c = lerJson(arquivoConta(codigo)); } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
      danificadas.set(codigo, 'conta');
      console.error(`${T.log} conta ${codigo} danificada:`, e.message);
      return null;
    }
    if (!c || c.codigo !== codigo) return null;
    contas.set(codigo, c);
    return c;
  }
  /** A agenda da empresa. Arquivo danificado: erro (503) e a conta fica marcada até a GBL restaurar uma cópia. */
  function agenda(codigo) {
    if (agendas.has(codigo)) return agendas.get(codigo);
    if (danificadas.has(codigo)) throw erro(503, 'Agenda indisponível no momento.', { tipo: 'danificado' });
    let a;
    try { a = lerJson(arquivoAgenda(codigo)); } catch (e) {
      danificadas.set(codigo, e.code === 'ENOENT' ? 'agenda sumiu' : 'agenda ilegível');
      console.error(`${T.log} agenda ${codigo} danificada:`, e.message);
      throw erro(503, 'Agenda indisponível no momento.', { tipo: 'danificado' });
    }
    if (!agendaValida(a)) {
      danificadas.set(codigo, 'agenda incompleta');
      throw erro(503, 'Agenda indisponível no momento.', { tipo: 'danificado' });
    }
    if (!a.chaves || typeof a.chaves !== 'object') a.chaves = {};
    agendas.set(codigo, a);
    return a;
  }
  /** Existe uma pasta com esse código neste tipo? (conta legível, danificada ou só a pasta) */
  const temPasta = (codigo) => codigoValido(codigo) && fs.existsSync(pastaDe(codigo));
  const danificada = (codigo) => danificadas.has(codigo);
  /** Para os testes: esquece o que está na memória (a próxima leitura vem do disco). */
  function esquecer(codigo) {
    if (codigo) { contas.delete(codigo); agendas.delete(codigo); danificadas.delete(codigo); return; }
    contas.clear(); agendas.clear(); danificadas.clear(); segredoCache = null;
  }

  // ─── Mudanças ───────────────────────────────────────────────────────────────
  function limparChaves(a, agora = Date.now()) {
    for (const [k, v] of Object.entries(a.chaves || {})) if (!v || !(agora - Number(v.em) < CHAVES_MS)) delete a.chaves[k];
  }
  /** Antes da primeira mudança do dia, guarda a agenda como estava (e apaga as cópias com mais de 14 dias). */
  async function copiaDoDia(codigo, atual) {
    const dia = new Date().toISOString().slice(0, 10);
    const pasta = pastaCopias(codigo);
    const arq = path.join(pasta, `agenda-${dia}.json`);
    try {
      await fsp.mkdir(pasta, { recursive: true });
      try { await fsp.access(arq); return; } catch (e) { /* ainda não tem a de hoje */ }
      await gravarAtomico(arq, atual);
      const limite = new Date(Date.now() - COPIAS_DIAS * 86400000).toISOString().slice(0, 10);
      for (const nome of await fsp.readdir(pasta)) {
        const m = /^agenda-(\d{4}-\d{2}-\d{2})\.json$/.exec(nome);
        if (m && m[1] < limite) await fsp.unlink(path.join(pasta, nome)).catch(() => {});
      }
    } catch (e) {
      console.error(`${T.log} cópia do dia de ${codigo} não foi feita:`, e.message);
    }
  }

  /**
   * Muda a agenda: fn(estado) recebe uma cópia ({ rev, db, chaves }) e devolve a resposta do motor.
   * Só grava quando a resposta é ok (e não pede naoGravar). A resposta só sai depois de gravar no disco.
   */
  function mutar(codigo, fn) {
    return storage.withLock(`${T.trava}:${codigo}`, async () => {
      const c = conta(codigo);
      if (!c) throw erro(404, T.naoEncontrada);
      const atual = agenda(codigo);
      const novo = copia(atual);
      const hoje = M.agoraNoFuso(novo.db.config.fuso || 'America/Sao_Paulo');
      manterFeriados(novo.db, hoje);
      const r = await fn(novo, hoje);
      if (!r || r.ok === false || r.naoGravar) return r;
      novo.rev = (atual.rev || 0) + 1;
      novo.atualizadoEm = agoraIso();
      limparChaves(novo);
      await copiaDoDia(codigo, atual);
      // A versão de antes desta mudança: se o arquivo se perder, a GBL volta para ela (perde só a última mudança)
      await fsp.copyFile(arquivoAgenda(codigo), arquivoAnterior(codigo)).catch(e => console.error(`${T.log} cópia anterior de ${codigo} não foi feita:`, e.code || e.message));
      await gravarAtomico(arquivoAgenda(codigo), novo);
      agendas.set(codigo, novo);
      r.rev = novo.rev;
      r.estado = novo;
      return r;
    });
  }

  /** Muda a conta (situação, senha, site, eventos). fn(conta) muda a cópia; grava e só então vale. */
  function mudarConta(codigo, fn) {
    return storage.withLock(`${T.trava}-conta:${codigo}`, async () => {
      const atual = conta(codigo);
      if (!atual) throw erro(404, T.naoEncontrada);
      const nova = copia(atual);
      const r = await fn(nova);
      if (r === false) return atual;
      nova.atualizadaEm = agoraIso();
      nova.eventos = (nova.eventos || []).slice(-MAX_EVENTOS);
      await gravarAtomico(arquivoConta(codigo), nova);
      contas.set(codigo, nova);
      return nova;
    });
  }
  function evento(c, tipo, textoEvento, por = 'gbl') { (c.eventos = c.eventos || []).push({ em: agoraIso(), tipo, texto: textoEvento, por }); }

  // ─── Ativação ───────────────────────────────────────────────────────────────
  /** Código curto e difícil de adivinhar: nome-da-empresa + 4 letras e números (único nas duas pastas). */
  function novoCodigo(lead) {
    const raiz = kit.slug(regras.nomeCurto(lead.name)).slice(0, 40).replace(/-+$/g, '') || T.raiz;
    for (let i = 0; i < 20; i++) {
      let fim = '';
      while (fim.length < 4) fim += 'abcdefghjkmnpqrstuvwxyz23456789'[crypto.randomInt(0, 31)];
      const c = `${raiz}-${fim}`;
      if (!codigoEmUso(c)) return c;
    }
    throw erro(500, T.semCodigo);
  }
  /**
   * Cria a conta (pasta, agenda inicial, senha). Devolve { conta, senha } (a senha inicial aparece só aqui: a GBL
   * passa para o dono). Quem chama confere antes se pode ativar. Consultório: consultorio = os dados já conferidos
   * por dadosDoConsultorio (responsável técnico e CRO).
   */
  async function ativar(lead, { agora = new Date(), consultorio = null } = {}) {
    // Consultório: o responsável técnico e o CRO são obrigatórios (e passam pelas mesmas regras do quadro da GBL)
    if (OD) {
      const x = dadosDoConsultorio(consultorio);
      if (!x.ok) throw erro(400, x.erros[0], { erros: x.erros, campos: x.campos });
      consultorio = x.dados;
    }
    segredo({ criar: true });
    const codigo = novoCodigo(lead);
    await fsp.mkdir(pastaCopias(codigo), { recursive: true, mode: 0o700 });
    const senha = senhaAleatoria();
    const db = OD ? bancoInicialConsultorio(lead, codigo, agora) : bancoInicial(lead, codigo, agora);
    const estado = { rev: 1, db, chaves: {}, atualizadoEm: agoraIso() };
    const c = {
      versao: VERSAO, codigo, leadId: lead.id, situacao: 'ativa', agendaAberta: false, siteUrl: '',
      senha: { ...(await hashSenha(senha)), versao: 1, trocadaEm: agoraIso(), inicial: true },
      empresa: { nome: regras.nomeCurto(lead.name), endereco: db.empresa.endereco, telefone: lead.phone || '', mapa: /^https:\/\//i.test(String(lead.mapsUrl || '')) ? String(lead.mapsUrl) : '', uf: lead.uf || '' },
      // Cópia do visual do site (se a ficha mudar ou sumir, as páginas da agenda continuam com a cara da empresa)
      visual: visualDoLead(lead),
      ...(OD ? { nicho: 'odontologia', consultorio: { ...consultorio, atualizadoEm: agoraIso() } } : {}),
      criadaEm: agoraIso(), atualizadaEm: agoraIso(), eventos: []
    };
    evento(c, 'ativada', T.ativada);
    if (OD) evento(c, 'consultorio', `Responsável técnico: ${consultorio.responsavel} (${consultorio.cro}).`);
    await gravarAtomico(arquivoAgenda(codigo), estado);
    await gravarAtomico(arquivoConta(codigo), c);
    agendas.set(codigo, estado);
    contas.set(codigo, c);
    danificadas.delete(codigo);
    return { conta: c, senha };
  }
  /** O mínimo para montar o tema e o ícone (o projeto do site e os dados de contato). */
  function visualDoLead(lead) {
    const pv = lead.previa || {};
    return {
      name: lead.name, address: lead.address || '', city: lead.city || '', uf: lead.uf || '', bairro: lead.bairro || '', segment: lead.segment,
      phone: lead.phone || '', mobile: Boolean(lead.mobile), mapsUrl: lead.mapsUrl || '', hours: lead.hours || [],
      previa: { slug: pv.slug, projeto: pv.projeto ? copia(pv.projeto) : null, fotos: [] }
    };
  }

  // ─── Senha, situação, site ──────────────────────────────────────────────────
  /** Nova senha aleatória (a GBL gerou): derruba todas as sessões do dono. */
  async function novaSenha(codigo, por = 'gbl') {
    const senha = senhaAleatoria();
    const reg = await hashSenha(senha);
    await mudarConta(codigo, (c) => {
      c.senha = { ...reg, versao: (c.senha && c.senha.versao || 0) + 1, trocadaEm: agoraIso(), inicial: true };
      evento(c, 'senha-gerada', 'Nova senha gerada pela GBL: os aparelhos conectados saíram do painel.', por);
    });
    return senha;
  }
  /** O dono troca a senha (precisa da atual). Devolve { ok, erro? , conta }. */
  async function trocarSenha(codigo, atual, nova) {
    const c = conta(codigo);
    if (!c) return { ok: false, status: 404, erro: T.naoEncontrada };
    if (!(await senhaConfere(c.senha, String(atual || '')))) return { ok: false, status: 403, erro: 'A senha atual não confere.' };
    const problema = problemaDaSenha(nova);
    if (problema) return { ok: false, status: 422, erro: problema };
    if (await senhaConfere(c.senha, nova)) return { ok: false, status: 422, erro: 'A senha nova precisa ser diferente da atual.' };
    const reg = await hashSenha(nova);
    const nc = await mudarConta(codigo, (x) => {
      x.senha = { ...reg, versao: (x.senha && x.senha.versao || 0) + 1, trocadaEm: agoraIso(), inicial: false };
      evento(x, 'senha-trocada', T.senhaTrocada, 'dono');
    });
    return { ok: true, conta: nc };
  }
  async function entrar(codigo, senha) {
    const c = conta(codigo);
    return Boolean(c && await senhaConfere(c.senha, String(senha || '')));
  }
  function definirSituacao(codigo, situacao, por = 'gbl') {
    return mudarConta(codigo, (c) => {
      if (c.situacao === situacao) return false;
      c.situacao = situacao;
      evento(c, situacao === 'suspensa' ? 'suspensa' : 'reativada', situacao === 'suspensa' ? T.suspensa : 'Conta reativada.', por);
    });
  }
  /** Abre (precisa da lista completa) ou fecha a agenda para os clientes. */
  async function abrirAgenda(codigo, abrir, por = 'dono') {
    if (abrir) {
      const falta = M.pendencias(agenda(codigo).db).filter(p => !p.ok);
      if (falta.length) return { ok: false, erros: falta.map(p => p.texto) };
    }
    const c = await mudarConta(codigo, (x) => {
      if (Boolean(x.agendaAberta) === Boolean(abrir)) return false;
      x.agendaAberta = Boolean(abrir);
      evento(x, abrir ? 'agenda-aberta' : 'agenda-fechada', abrir ? T.aberta : 'Agenda fechada para novos agendamentos.', por);
    });
    return { ok: true, conta: c };
  }
  async function definirSite(codigo, url) {
    const u = urlDoSiteValida(url);
    if (u === null) return { ok: false, erro: 'Informe o endereço completo do site, começando com https://' };
    const c = await mudarConta(codigo, (x) => {
      if (x.siteUrl === u) return false;
      x.siteUrl = u;
      evento(x, 'site', u ? `Endereço do site: ${u}` : 'Endereço do site removido.');
    });
    return { ok: true, conta: c };
  }
  /** Consultório: troca o responsável técnico, o CRO e os dados opcionais (já conferidos por dadosDoConsultorio). */
  async function definirConsultorio(codigo, dados) {
    if (!OD) return { ok: false, erros: ['Só o consultório tem esses dados.'] };
    const x = dadosDoConsultorio(dados);
    if (!x.ok) return x;
    const c = await mudarConta(codigo, (k) => {
      const antes = k.consultorio || {};
      const iguaisDados = ['responsavel', 'cro', 'especialidades', 'formacao', 'texto'].every(campo => (antes[campo] || '') === x.dados[campo]);
      if (iguaisDados) return false;
      k.consultorio = { ...x.dados, atualizadoEm: agoraIso() };
      evento(k, 'consultorio', antes.responsavel !== x.dados.responsavel || antes.cro !== x.dados.cro
        ? `Responsável técnico: ${x.dados.responsavel} (${x.dados.cro}).` : 'Dados do consultório atualizados (especialidades, formação ou texto).');
    });
    return { ok: true, conta: c, erros: [] };
  }
  async function atualizarVisual(codigo, lead) {
    if (!lead || !lead.previa || !lead.previa.projeto) return;
    await mudarConta(codigo, (x) => { x.visual = visualDoLead(lead); });
  }
  /** A GBL entrou no painel: registra no histórico (no máximo uma vez por hora). */
  async function registrarAcessoGbl(codigo) {
    const c = conta(codigo);
    const ultimo = (c && c.eventos || []).filter(e => e.tipo === 'acesso-gbl').pop();
    if (ultimo && Date.now() - Date.parse(ultimo.em) < 3600000) return;
    await mudarConta(codigo, (x) => { evento(x, 'acesso-gbl', T.acessoGbl); }).catch(() => {});
  }

  // ─── Fotos autorizadas (só consultório; os arquivos: src/agenda/fotos-consultorio.js) ───
  // conta.fotos: [{ id, tipo: 'retrato' | 'consultorio', quem: 'rt' | 'p:<id>', nome, local, alt, w, h, luz, dh,
  // autorizadoEm, por }]. O retrato guarda o nome de quem aparece nele: só vale enquanto essa pessoa continua na conta
  // com o mesmo nome (o responsável técnico ou um profissional ativo da agenda).
  const FC = () => require('./fotos-consultorio');
  /** Profissionais ativos da agenda (para os retratos); agenda com problema: nenhum. */
  function profissionaisAtivos(codigo) {
    try { return agenda(codigo).db.profissionais.filter(p => p.ativo !== false); } catch (e) { return []; }
  }
  function retratoVale(c, f, profs) {
    if (f.quem === 'rt') return Boolean(c.consultorio && c.consultorio.responsavel === f.nome);
    return profs.some(p => `p:${p.id}` === f.quem && p.nome === f.nome);
  }
  const nomeDoLocal = (local) => (FC().LOCAIS[local] || 'Consultório').toLowerCase();
  /** Confere os dados de uma foto na conta c: { ok, status, erro } ou { ok: true, dados: { tipo, quem, nome, local, alt } }. */
  function dadosDaFotoEm(c, codigo, entrada) {
    if (!OD) return { ok: false, status: 400, erro: 'Só consultórios de odontologia têm fotos autorizadas.' };
    if (!c) return { ok: false, status: 404, erro: T.naoEncontrada };
    const e = entrada || {};
    const alt = linha(e.alt, 140);
    if (e.tipo === 'retrato') {
      const quem = String(e.quem || '');
      let nome = '';
      if (quem === 'rt') nome = (c.consultorio && c.consultorio.responsavel) || '';
      else if (/^p:[a-z0-9]{2,40}$/i.test(quem)) nome = (profissionaisAtivos(codigo).find(p => `p:${p.id}` === quem) || {}).nome || '';
      if (!nome) return { ok: false, status: 400, erro: 'Escolha de quem é o retrato: o responsável técnico ou um profissional ativo da agenda.' };
      return { ok: true, dados: { tipo: 'retrato', quem, nome, alt: alt || `Retrato de ${nome}` } };
    }
    if (e.tipo === 'consultorio') {
      const local = String(e.local || '');
      if (!FC().LOCAIS[local]) return { ok: false, status: 400, erro: 'Escolha onde a foto foi tirada: recepção, sala de atendimento, equipamentos, fachada ou ambiente.' };
      if ((c.fotos || []).filter(f => f.tipo === 'consultorio').length >= FC().MAX_CONSULTORIO) {
        return { ok: false, status: 409, erro: `O site usa até ${FC().MAX_CONSULTORIO} fotos do consultório. Remova uma antes de enviar outra.` };
      }
      return { ok: true, dados: { tipo: 'consultorio', local, alt: alt || `${FC().LOCAIS[local]} do consultório` } };
    }
    return { ok: false, status: 400, erro: 'Escolha o tipo da foto: retrato de um profissional ou foto do consultório.' };
  }
  /** Os dados de uma foto antes de preparar a imagem (a conta como está agora). */
  const dadosDaFoto = (codigo, entrada) => dadosDaFotoEm(conta(codigo), codigo, entrada);
  /**
   * Registra a foto já preparada (fotos-consultorio.preparar: { id, w, h, luz, dh }) com a autorização. Confere os dados
   * de novo, dentro da trava (a conta pode ter mudado durante o preparo). Um retrato novo da mesma pessoa substitui o
   * antigo. Devolve { ok, status, erro } ou { ok: true, conta, foto, apagar: [ids das fotos substituídas] }.
   */
  async function adicionarFoto(codigo, entrada, preparada) {
    let r = null;
    const nova = await mudarConta(codigo, (k) => {
      const x = dadosDaFotoEm(k, codigo, entrada);
      if (!x.ok) { r = x; return false; }
      const lista = Array.isArray(k.fotos) ? k.fotos : [];
      const antigas = x.dados.tipo === 'retrato' ? lista.filter(f => f.tipo === 'retrato' && f.quem === x.dados.quem) : [];
      const foto = {
        id: preparada.id, ...x.dados, w: preparada.w, h: preparada.h, luz: preparada.luz, ...(preparada.dh ? { dh: preparada.dh } : {}),
        autorizadoEm: agoraIso(), por: 'gbl'
      };
      k.fotos = [...lista.filter(f => !antigas.includes(f)), foto];
      evento(k, 'foto', x.dados.tipo === 'retrato'
        ? `Foto autorizada: retrato de ${x.dados.nome}${antigas.length ? ' (no lugar do anterior)' : ''}.`
        : `Foto autorizada: ${nomeDoLocal(x.dados.local)}.`);
      r = { ok: true, foto, apagar: antigas.map(f => f.id) };
    });
    return r && r.ok ? { ...r, conta: nova } : r || { ok: false, status: 500, erro: 'A foto não foi registrada.' };
  }
  /** Tira a foto da conta (os arquivos são apagados pela rota, depois de gravar). { ok, status, erro, conta, foto } */
  async function removerFoto(codigo, id) {
    if (!OD) return { ok: false, status: 400, erro: 'Só consultórios de odontologia têm fotos autorizadas.' };
    let achou = null;
    const nova = await mudarConta(codigo, (k) => {
      achou = (k.fotos || []).find(f => f.id === id) || null;
      if (!achou) return false;
      k.fotos = k.fotos.filter(f => f !== achou);
      evento(k, 'foto', achou.tipo === 'retrato' ? `Foto removida: retrato de ${achou.nome}.` : `Foto removida: ${nomeDoLocal(achou.local)}.`);
    });
    return achou ? { ok: true, conta: nova, foto: achou } : { ok: false, status: 404, erro: 'Foto não encontrada.' };
  }
  /**
   * As fotos que o site oficial pode usar agora (os arquivos existem; retratos só de quem continua na conta com o mesmo
   * nome), no formato do site: { rt, profs: [{ id, nome, foto }], consultorio: [foto] } ou null (nenhuma).
   * foto: { aut: true, id, tipo, local, nome, w, h, luz, dh, alt, autorizadoEm }.
   */
  function fotosDoSite(codigo) {
    const c = OD ? conta(codigo) : null;
    if (!c || !(c.fotos || []).length) return null;
    const profs = profissionaisAtivos(codigo);
    const fc = FC();
    const validas = c.fotos.filter(f => (f.tipo !== 'retrato' || retratoVale(c, f, profs)) && fc.LARGURAS.every(w => fc.arquivo(codigo, f.id, w)));
    if (!validas.length) return null;
    const site = (f) => ({ aut: true, id: f.id, tipo: f.tipo, local: f.local || '', nome: f.nome || '', w: f.w, h: f.h, luz: f.luz, dh: f.dh || '', alt: f.alt || '', autorizadoEm: f.autorizadoEm });
    const rt = validas.find(f => f.tipo === 'retrato' && f.quem === 'rt');
    return {
      rt: rt ? site(rt) : null,
      profs: validas.filter(f => f.tipo === 'retrato' && f.quem !== 'rt').map(f => ({ id: f.quem.slice(2), nome: f.nome, foto: site(f) })),
      consultorio: validas.filter(f => f.tipo === 'consultorio').map(site)
    };
  }

  // ─── Cópias de segurança ────────────────────────────────────────────────────
  async function listarCopias(codigo) {
    try {
      return (await fsp.readdir(pastaCopias(codigo))).filter(n => /^agenda-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse();
    } catch (e) { return []; }
  }
  /**
   * Volta a agenda para a cópia boa mais recente: a de antes da última mudança ou, sem ela, a do dia mais recente
   * (o arquivo danificado fica guardado ao lado). Se a cópia não tiver tudo para receber clientes, fecha a agenda.
   */
  function restaurar(codigo) {
    return storage.withLock(`${T.trava}:${codigo}`, async () => {
      if (!conta(codigo)) throw erro(404, T.naoEncontrada);
      const candidatas = [{ arquivo: arquivoAnterior(codigo), texto: 'da versão de antes da última mudança', copia: 'anterior' }]
        .concat((await listarCopias(codigo)).map(nome => ({ arquivo: path.join(pastaCopias(codigo), nome), texto: `da cópia de ${nome.slice(7, 17)}`, copia: nome.slice(7, 17) })));
      for (const x of candidatas) {
        let a;
        try { a = lerJson(x.arquivo); } catch (e) { continue; }
        if (!agendaValida(a)) continue;
        try { await fsp.copyFile(arquivoAgenda(codigo), path.join(pastaDe(codigo), `agenda.danificada-${Date.now()}.json`)); } catch (e) { /* pode não existir */ }
        a.rev = (a.rev || 0) + 1000; // os aparelhos com a revisão antiga recarregam
        a.atualizadoEm = agoraIso();
        if (!a.chaves) a.chaves = {};
        await gravarAtomico(arquivoAgenda(codigo), a);
        agendas.set(codigo, a);
        danificadas.delete(codigo);
        const falta = M.pendencias(a.db).some(p => !p.ok);
        await mudarConta(codigo, (c) => {
          evento(c, 'restaurada', `Agenda restaurada ${x.texto}.`);
          if (falta && c.agendaAberta) {
            c.agendaAberta = false;
            evento(c, 'agenda-fechada', T.restauradaIncompleta);
          }
        });
        return { ok: true, copia: x.copia };
      }
      return { ok: false, erro: 'Não há cópia de segurança boa para restaurar.' };
    });
  }

  // ─── O que cada um vê ───────────────────────────────────────────────────────
  const iconePadrao = OD ? 'dente' : 'tesoura';
  /** O pedido que aguarda o consultório também segura o horário (para quem agenda, aparece só como ocupado). */
  const ocupa = (a) => a.status === 'confirmado' || (OD && a.status === 'pendente');
  /** Só o necessário para a página de agendamento: sem nomes, telefones, códigos nem motivos. */
  function visaoPublica(c, estado, agora = new Date()) {
    const db = estado.db;
    const cf = db.config || {};
    const hoje = M.agoraNoFuso(cf.fuso || 'America/Sao_Paulo', agora);
    const ontem = M.somarDias(hoje.data, -1);
    const servicos = db.servicos.filter(s => s.ativo !== false && !s.revisar).map(s => ({
      id: s.id, nome: s.nome, descricao: s.descricao || '', categoria: s.categoria || '', duracao: s.duracao, preco: s.preco ?? null,
      itens: (s.itens || []).slice(), ativo: true, icone: s.icone || iconePadrao,
      ...(OD ? { confirmacao: s.confirmacao === 'automatica' ? 'automatica' : 'consultorio' } : {})
    }));
    const profissionais = db.profissionais.filter(p => p.ativo !== false).map(p => ({
      id: p.id, nome: p.nome, iniciais: p.iniciais || M.iniciais(p.nome).charAt(0), especialidades: (p.especialidades || []).slice(0, 4), cor: p.cor || 1,
      servicos: (p.servicos || []).slice(), horarios: p.horarios || null, intervalos: p.intervalos || [], folgas: p.folgas || [],
      ferias: (p.ferias || []).filter(f => f && f.fim >= ontem), ativo: true, ...(OD ? { cro: p.cro || '' } : {})
    }));
    return {
      versao: VERSAO, ...(OD ? { nicho: 'odontologia' } : {}), slug: c.codigo, oficial: true, rev: estado.rev, geradoEm: hoje.data,
      empresa: { nome: db.empresa.nome, endereco: db.empresa.endereco || '', cidade: db.empresa.cidade || '' },
      config: {
        fuso: cf.fuso, passoMin: cf.passoMin, intervaloMin: cf.intervaloMin, antecedenciaMin: cf.antecedenciaMin, horizonteDias: cf.horizonteDias,
        multiplos: cf.multiplos !== false, cancelamentoHoras: cf.cancelamentoHoras, clienteCancela: cf.clienteCancela !== false, clienteRemarca: cf.clienteRemarca !== false,
        funcionamento: cf.funcionamento || {}, feriados: (cf.feriados || []).filter(f => f.data >= ontem).map(f => ({ data: f.data, nome: f.nome })),
        especiais: (cf.especiais || []).filter(e => e.data >= ontem).map(e => ({ data: e.data, nome: e.nome, faixas: e.faixas })),
        bloqueios: (cf.bloqueios || []).filter(b => b.data >= ontem).map(b => ({ profissional: b.profissional || null, data: b.data, ini: b.ini, fim: b.fim }))
      },
      servicos, profissionais,
      agendamentos: db.agendamentos.filter(a => ocupa(a) && a.data >= ontem)
        .map(a => ({ id: refDe(c.codigo, a.id), profissional: a.profissional, data: a.data, ini: a.ini, fim: a.fim, status: 'confirmado' }))
    };
  }
  // O histórico que interessa ao cliente (sem o motivo que a empresa anotou); no consultório, também a resposta dele
  const ACOES_DO_CLIENTE = OD ? ['criado', 'solicitado', 'remarcado', 'cancelado', 'confirmacao', 'recusado'] : ['criado', 'remarcado', 'cancelado'];
  /** O agendamento como o próprio cliente vê (com os serviços e o profissional que saíram da lista pública). */
  function visaoDoCliente(c, db, ag) {
    const servicosExtras = (ag.servicos || []).map(id => M.servico(db, id)).filter(s => s && (s.ativo === false || s.revisar))
      .map(s => ({ id: s.id, nome: s.nome, descricao: '', categoria: s.categoria || '', duracao: s.duracao, preco: s.preco ?? null, itens: [], ativo: false, icone: s.icone || iconePadrao,
        ...(OD ? { confirmacao: s.confirmacao === 'automatica' ? 'automatica' : 'consultorio' } : {}) }));
    const p = M.profissional(db, ag.profissional);
    return {
      agendamento: {
        id: ag.id, ref: refDe(c.codigo, ag.id), codigo: ag.codigo, profissional: ag.profissional, servicos: (ag.servicos || []).slice(),
        data: ag.data, ini: ag.ini, fim: ag.fim, duracao: ag.duracao, valor: ag.valor ?? null, status: ag.status,
        cliente: { nome: ag.cliente ? ag.cliente.nome : '', whats: ag.cliente ? ag.cliente.whats : '', obs: ag.cliente && !OD ? ag.cliente.obs || '' : '' },
        escolhaAutomatica: Boolean(ag.escolhaAutomatica), criadoEm: ag.criadoEm,
        historico: (ag.historico || []).filter(h => h && ACOES_DO_CLIENTE.includes(h.acao))
          .map(h => ({ em: h.em, acao: h.acao, por: h.por, ...(h.por === 'cliente' && h.motivo ? { motivo: h.motivo } : {}) }))
      },
      servicosExtras,
      profissionalExtra: p && p.ativo === false ? { id: p.id, nome: p.nome, iniciais: p.iniciais || M.iniciais(p.nome).charAt(0), cor: p.cor || 1, servicos: [], ativo: false } : null
    };
  }

  // ─── Resumo para a GBL ──────────────────────────────────────────────────────
  /** O quadro "Versão oficial" na ficha da empresa. */
  function resumo(codigo, { base = '' } = {}) {
    const c = conta(codigo);
    if (!c) return danificada(codigo) ? { existe: true, codigo, danificada: true, urls: urls(base, codigo), ...(OD ? { nicho: 'odontologia' } : {}) } : null;
    const r = {
      existe: true, codigo, situacao: c.situacao, agendaAberta: Boolean(c.agendaAberta), siteUrl: c.siteUrl || '', criadaEm: c.criadaEm,
      senhaInicial: Boolean(c.senha && c.senha.inicial), senhaTrocadaEm: c.senha ? c.senha.trocadaEm : null,
      urls: urls(base, codigo), eventos: (c.eventos || []).slice(-12).reverse(), danificada: false
    };
    if (OD) {
      r.nicho = 'odontologia';
      const k = c.consultorio || {};
      r.consultorio = { responsavel: k.responsavel || '', cro: k.cro || '', especialidades: k.especialidades || '', formacao: k.formacao || '', texto: k.texto || '' };
      // Fotos autorizadas: a lista (com o aviso do retrato de quem saiu da conta) e de quem pode haver retrato
      const profs = profissionaisAtivos(codigo);
      r.fotos = (c.fotos || []).map(f => ({
        id: f.id, tipo: f.tipo, quem: f.quem || '', nome: f.nome || '', local: f.local || '', alt: f.alt || '', w: f.w, h: f.h,
        autorizadoEm: f.autorizadoEm, valeNoSite: f.tipo !== 'retrato' || retratoVale(c, f, profs)
      }));
      r.retratosPossiveis = [...(k.responsavel ? [{ quem: 'rt', nome: k.responsavel, rt: true }] : []), ...profs.map(p => ({ quem: `p:${p.id}`, nome: p.nome }))];
      r.fotosLimite = FC().MAX_CONSULTORIO;
    }
    try {
      const a = agenda(codigo);
      const db = a.db;
      const hoje = M.agoraNoFuso(db.config.fuso || 'America/Sao_Paulo');
      r.pendencias = M.pendencias(db);
      r.contagens = {
        servicosAtivos: db.servicos.filter(s => s.ativo !== false && !s.revisar).length,
        servicosRevisar: db.servicos.filter(s => s.revisar).length,
        profissionaisAtivos: db.profissionais.filter(p => p.ativo !== false).length,
        futuros: db.agendamentos.filter(x => x.status === 'confirmado' && M.minutosAte(hoje, x.data, x.fim) > 0).length,
        pelaInternet30: db.agendamentos.filter(x => x.origem === 'site' && x.criadoEm && Date.now() - Date.parse(x.criadoEm) < 30 * 86400000).length,
        total: db.agendamentos.length
      };
      if (OD) r.contagens.solicitacoes = db.agendamentos.filter(x => x.status === 'pendente' && M.minutosAte(hoje, x.data, x.ini) > 0).length;
      r.atualizadoEm = a.atualizadoEm;
    } catch (e) {
      r.danificada = true;
      r.pendencias = [];
    }
    return r;
  }

  return {
    NICHO: nicho, PASTA, LIMITE_CLIENTE, SENHA_MIN, codigoValido, conta, agenda, temPasta, danificada, mutar, ativar, novaSenha, trocarSenha, entrar,
    definirSituacao, abrirAgenda, definirSite, definirConsultorio, urlDoSiteValida, atualizarVisual, registrarAcessoGbl, restaurar, listarCopias,
    visaoPublica, visaoDoCliente, resumo, refDe, chaveDoCliente, confereChave, chaveRepeticao, assinar, iguais, aleatorio,
    dadosDaFoto, adicionarFoto, removerFoto, fotosDoSite,
    bancoInicial: OD ? bancoInicialConsultorio : bancoInicial, problemaDaSenha, senhaAleatoria, falharGravacoes, esquecer, segredo
  };
}

function urlDoSiteValida(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  let x;
  try { x = new URL(s); } catch (e) { return null; }
  if (x.protocol !== 'https:' || !x.hostname.includes('.') || x.username || x.password) return null;
  return x.toString().replace(/\/$/, x.pathname === '/' ? '' : '/');
}
function urls(base, codigo) {
  return { agendar: base ? `${base}/s/${codigo}/agendar` : `/s/${codigo}/agendar`, painel: base ? `${base}/s/${codigo}/painel` : `/s/${codigo}/painel`, curto: base ? `${base}/s/${codigo}` : `/s/${codigo}` };
}

const barbearias = criar('barbearia');
const consultorios = criar('odontologia');
/** As contas pelo código (as duas pastas): { contas, conta } da que tem esse código, ou null. Nunca cria nada. */
function deCodigo(codigo) {
  if (!codigoValido(codigo)) return null;
  for (const x of [barbearias, consultorios]) {
    const c = x.conta(codigo);
    if (c) return { contas: x, conta: c };
  }
  return null;
}
/** As contas certas para uma conta já ativada (pelo código) ou, antes de ativar, pelo nicho da empresa. */
function doLead(lead) {
  const codigo = lead && lead.oficial && lead.oficial.codigo;
  if (codigo) {
    if (consultorios.temPasta(codigo)) return consultorios;
    if (barbearias.temPasta(codigo)) return barbearias;
  }
  return require('../site/projeto').segmentoDe(lead).site === 'odontologia' ? consultorios : barbearias;
}
/** Para os testes: esquece a memória das duas pastas. */
function esquecer(codigo) { barbearias.esquecer(codigo); consultorios.esquecer(codigo); }

module.exports = {
  ...barbearias, esquecer, barbearias, consultorios, deCodigo, doLead, dadosDoConsultorio, TIPOS
};
