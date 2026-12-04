/**
 * Dados da demonstração do agendamento (só barbearias), montados a partir da empresa e do projeto do site:
 * - serviços: os mesmos do site (com a mesma etiqueta "exemplo"), com tempo estimado por palavra-chave.
 *   Preço: nenhum para o cliente ("valor definido pela barbearia"); precoExemplo só para os números do painel;
 * - funcionamento: o horário do Google (sem horário no Google, um horário de exemplo, marcado);
 * - feriados nacionais do ano e do seguinte (fixos e Sexta-feira Santa);
 * - 3 profissionais fictícios (marcados "exemplo", avatar com a inicial, sem foto de pessoa);
 * - agendamentos fictícios gerados por uma semente (empresa + dia): o mesmo dia gera os mesmos dados
 *   no site (prévia do painel) e no painel. Sem telefone de cliente: nada aqui é dado real de alguém.
 *
 * Nada disso vai para a barbearia: a demonstração guarda tudo no próprio aparelho (src/agenda/demo-loja.js).
 */
const M = require('./motor');
const pj = require('../site/projeto');
const regras = require('../ia-regras');

const VERSAO = 1;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Tempo estimado e preço de exemplo (só para os números do painel) por palavra-chave do serviço
const MODELOS = [
  { re: /pigment|luzes|platinad|nevou|quimic|relaxament|progressiva|tintura|colorac|selagem|alisa/, duracao: 60, preco: 90 },
  { re: /degrad|fade|disfar|navalhad/, duracao: 45, preco: 50 },
  { re: /sobrancelha|pezinho|acabamento|contorno|nariz|orelha/, duracao: 15, preco: 15 },
  { re: /infantil|kids|crianc/, duracao: 30, preco: 35 },
  { re: /hidrata|limpeza de pele|massagem|toalha/, duracao: 30, preco: 40 },
  { re: /barba|bigode/, duracao: 30, preco: 35 },
  { re: /corte|cabelo|maquina|tesoura|social|militar|moicano|topete/, duracao: 30, preco: 45 }
];
const ehCombo = (nome, categoria) => /combo|completo|pacote|dia do noivo/.test(nome) || /combo/.test(categoria) ||
  (/(corte|cabelo)/.test(nome) && /(barba)/.test(nome));
function modeloDe(nome, categoria) {
  if (ehCombo(nome, categoria)) return { duracao: 60, preco: 75 };
  return MODELOS.find(m => m.re.test(nome)) || { duracao: 30, preco: 40 };
}

/** Serviços do site (catálogo do projeto), na mesma ordem: s1, s2... (os botões "Agendar" do site usam esses códigos). */
function servicosDoSite(projeto) {
  const itens = (projeto && projeto.textos && projeto.textos.catalogo && projeto.textos.catalogo.itens) || [];
  const servicos = itens.map((i, k) => {
    const nome = semAcento(i.nome);
    const m = modeloDe(nome, semAcento(i.categoria));
    return {
      id: `s${k + 1}`, nome: String(i.nome), descricao: String(i.descricao || ''), categoria: String(i.categoria || ''),
      duracao: m.duracao, preco: null, precoExemplo: m.preco, itens: [], ativo: true,
      exemplo: i.origem === 'exemplo', origem: i.origem || 'exemplo', icone: i.icone || 'tesoura'
    };
  });
  // Combo: os serviços que ele inclui (o corte e a barba "simples" da lista)
  const simples = (re) => servicos.find(s => re.test(semAcento(s.nome)) && !ehCombo(semAcento(s.nome), semAcento(s.categoria)));
  for (const s of servicos) {
    if (!ehCombo(semAcento(s.nome), semAcento(s.categoria))) continue;
    const corte = simples(/^corte\b|^cabelo|corte/);
    const barba = simples(/^barba\b|barba/);
    s.itens = [corte, barba].filter(Boolean).map(x => x.id);
  }
  return servicos;
}

// ─── Horário do Google ────────────────────────────────────────────────────────
const DIA_RE = [/^domingo/, /^segunda/, /^ter[cç]a/, /^quarta/, /^quinta/, /^sexta/, /^s[aá]bado/];
/** "segunda-feira: 09:00 – 12:00, 13:30 – 19:00" → { 1: [[540, 720], [810, 1140]] }. Dias que não aparecem ficam fechados. */
function funcionamentoDoGoogle(hours) {
  const f = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  let achou = false;
  for (const linha of hours || []) {
    const s = String(linha).replace(/[   ]/g, ' ');
    const i = s.indexOf(':');
    if (i < 0) continue;
    const dia = DIA_RE.findIndex(re => re.test(semAcento(s.slice(0, i).trim())));
    if (dia < 0) continue;
    const resto = s.slice(i + 1);
    achou = true;
    if (/24 horas/i.test(resto)) { f[dia] = [[7 * 60, 23 * 60]]; continue; }
    const faixas = [];
    for (const m of resto.matchAll(/(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})/g)) {
      const ini = Number(m[1]) * 60 + Number(m[2]);
      let fim = Number(m[3]) * 60 + Number(m[4]);
      if (fim <= ini) fim = 1440; // passa da meia-noite: vale até o fim do dia
      faixas.push([ini, fim]);
    }
    f[dia] = M.normalizar(faixas);
  }
  const aberto = Object.values(f).some(x => x.length);
  return achou && aberto ? { funcionamento: f, exemplo: false } : {
    // Sem horário no Google: horário de exemplo (o dono ajusta no painel)
    funcionamento: { 0: [], 1: [], 2: [[540, 1140]], 3: [[540, 1140]], 4: [[540, 1140]], 5: [[540, 1140]], 6: [[480, 1020]] }, exemplo: true
  };
}

// ─── Profissionais de exemplo ────────────────────────────────────────────────
const FAZ_BARBA = /barba|bigode|toalha|navalha/;
const FAZ_ACABAMENTO = /pezinho|sobrancelha|acabamento|contorno/;
const PROFISSIONAIS = [
  { id: 'p1', nome: 'Lucas', especialidades: ['Cortes clássicos', 'Tesoura'], descricao: 'Cortes clássicos, na tesoura e na máquina.', faz: () => true, almoco: ['12:00', '13:00'] },
  {
    id: 'p2', nome: 'Rafael', especialidades: ['Degradê', 'Cortes modernos'], descricao: 'Degradê e cortes modernos.', almoco: ['13:00', '14:00'], folga: true,
    faz: (s) => !(FAZ_BARBA.test(semAcento(s.nome)) && !s.itens.length) || s.itens.length > 0
  },
  {
    id: 'p3', nome: 'Thiago', especialidades: ['Barba', 'Acabamento na navalha'], descricao: 'Barba, bigode e acabamento na navalha.', almoco: ['12:30', '13:30'],
    faz: (s) => !s.itens.length && (FAZ_BARBA.test(semAcento(s.nome)) || FAZ_ACABAMENTO.test(semAcento(s.nome)))
  }
];
function profissionaisDeExemplo(servicos, funcionamento) {
  // A folga do Rafael: o primeiro dia aberto entre terça, quarta, segunda e quinta
  const folga = [2, 3, 1, 4].find(d => (funcionamento[d] || []).length);
  return PROFISSIONAIS.map((p, i) => {
    let meus = servicos.filter(s => p.faz(s)).map(s => s.id);
    if (!meus.length) meus = servicos.map(s => s.id);
    return {
      id: p.id, nome: p.nome, iniciais: p.nome.charAt(0), cor: i + 1, especialidades: p.especialidades.slice(), descricao: p.descricao,
      servicos: meus, horarios: null, intervalos: [{ dias: [], ini: M.paraMin(p.almoco[0]), fim: M.paraMin(p.almoco[1]), nome: 'Almoço' }],
      folgas: p.folga && folga !== undefined ? [folga] : [], ferias: [], ativo: true, exemplo: true
    };
  });
}

// ─── Agendamentos fictícios (semente) ────────────────────────────────────────
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function sorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CLIENTES = ['Pedro Henrique', 'João Vitor', 'Matheus Souza', 'Gabriel Lima', 'Felipe Rocha', 'Bruno Alves', 'Rodrigo Nunes', 'André Costa',
  'Caio Martins', 'Vinícius Ramos', 'Eduardo Pires', 'Gustavo Reis', 'Leonardo Dias', 'Marcelo Teixeira', 'Daniel Freitas', 'Igor Monteiro',
  'Renan Carvalho', 'Samuel Barros', 'Henrique Moura', 'Otávio Lopes', 'Fábio Duarte', 'Ricardo Melo', 'Arthur Campos', 'Davi Ribeiro',
  'Lorenzo Farias', 'Miguel Batista', 'Heitor Cardoso', 'Bernardo Gomes', 'Enzo Araújo', 'Murilo Castro', 'Paulo César', 'Diego Antunes',
  'Wesley Prado', 'Alan Vieira', 'Nicolas Pereira', 'Thales Mendes'];
const OBS = ['Prefere máquina 2 nas laterais.', 'Chega um pouco antes.', 'Primeira vez na barbearia.', 'Quer manter o comprimento em cima.'];

/** Ocupação de exemplo: dias passados e hoje mais cheios; a semana que vem vai enchendo aos poucos. */
const ocupacao = (dias) => (dias <= 0 ? 0.56 : Math.max(0.15, 0.46 - dias * 0.05));

function agendamentosDeExemplo(db, { agora, slug }) {
  const lista = [];
  const servs = db.servicos.filter(s => s.ativo !== false);
  const peso = (s) => (/degrad|fade/.test(semAcento(s.nome)) ? 3 : s.itens.length ? 3 : /^corte|corte/.test(semAcento(s.nome)) ? 4 : /barba/.test(semAcento(s.nome)) ? 2 : 1);
  for (let d = -7; d <= 7; d++) {
    const data = M.somarDias(agora.data, d);
    const rnd = sorteio(hash(`${slug}:${data}`));
    for (const p of db.profissionais) {
      const meus = servs.filter(s => p.servicos.includes(s.id));
      if (!meus.length) continue;
      const total = meus.reduce((t, s) => t + peso(s), 0);
      const escolher = () => { let r = rnd() * total; for (const s of meus) { r -= peso(s); if (r <= 0) return s; } return meus[meus.length - 1]; };
      for (const [a, b] of M.janelas(db, p, data)) {
        let t = a;
        while (t < b) {
          if (rnd() < ocupacao(d)) {
            const s = escolher();
            if (t + s.duracao > b) break;
            const fim = t + s.duracao;
            const passou = d < 0 || (d === 0 && fim <= agora.min);
            const r = rnd();
            const status = passou ? (r < 0.06 ? 'faltou' : r < 0.11 ? 'cancelado' : 'concluido') : (r < 0.05 ? 'cancelado' : 'confirmado');
            const nome = CLIENTES[Math.floor(rnd() * CLIENTES.length)];
            lista.push({
              id: `ex-${data}-${p.id}-${t}`, codigo: M.novoCodigo({ agendamentos: lista }, rnd), profissional: p.id, servicos: [s.id],
              data, ini: t, fim, duracao: s.duracao, valor: null,
              cliente: { nome, whats: '', obs: rnd() < 0.08 ? OBS[Math.floor(rnd() * OBS.length)] : '' },
              status, origem: 'exemplo'
            });
            t = fim;
          } else {
            t += rnd() < 0.5 ? 30 : 45;
          }
        }
      }
    }
  }
  return lista.sort((x, y) => (x.data === y.data ? x.ini - y.ini : x.data < y.data ? -1 : 1));
}

/** Um bloqueio de exemplo (curso de um profissional), para o painel mostrar como fica. */
function bloqueioDeExemplo(db, agora) {
  const p = db.profissionais[2] || db.profissionais[0];
  for (let d = 3; d <= 9; d++) {
    const data = M.somarDias(agora.data, d);
    const j = M.janelas(db, p, data).find(([a, b]) => b - a >= 120);
    if (!j) continue;
    const ini = j[1] - 120;
    if (db.agendamentos.some(a => a.profissional === p.id && a.data === data && a.status !== 'cancelado' && a.ini < ini + 60 && a.fim > ini)) {
      db.agendamentos = db.agendamentos.filter(a => !(a.profissional === p.id && a.data === data && a.ini < ini + 60 && a.fim > ini));
    }
    return { id: 'bl-exemplo', profissional: p.id, data, ini, fim: ini + 60, motivo: 'Curso (exemplo)' };
  }
  return null;
}

// ─── Odontologia (consultórios) ───────────────────────────────────────────────
// Tratamentos que o paciente marca direto; os outros viram "Avaliação para <tratamento>" (tudo começa pela avaliação)
const DIRETOS = ['avaliacao', 'limpeza', 'prevencao', 'clinica', 'urgencia', 'infantil'];
const DURACAO_OD = { limpeza: 45 };
const MARCAS = /^(invisalign|botox)$/;
/** "Implantes dentários" → "implantes dentários" (sem mexer em siglas e marcas). */
function minuscula(nome) {
  const s = String(nome || '').trim();
  const primeira = s.split(/\s+/)[0] || '';
  if (/^\p{Lu}[\p{Ll}]/u.test(primeira) && !MARCAS.test(semAcento(primeira))) return s.charAt(0).toLowerCase() + s.slice(1);
  return s;
}

/**
 * Atendimentos da demonstração do consultório: a "Primeira avaliação" (ou a avaliação do site), um para cada tratamento
 * do site (s1, s2... na ordem do catálogo, os mesmos códigos dos botões "Agendar") e a "Consulta de retorno", confirmada
 * pelo consultório. confirmacao: 'automatica' (confirmado na hora) ou 'consultorio' (aguarda o consultório).
 * Sem preço (a odontologia não mostra valores) e com durações de exemplo.
 */
function servicosOdonto(projeto) {
  const T = require('../site/odontologia-tratamentos');
  const itens = (projeto && projeto.textos && projeto.textos.catalogo && projeto.textos.catalogo.itens) || [];
  const base = (extra) => ({ descricao: '', categoria: 'Consultas', preco: null, precoExemplo: null, itens: [], ativo: true, exemplo: true, origem: 'exemplo', ...extra });
  const doSite = itens.map((i, k) => {
    const t = T.tratamentoDe(i.nome);
    const tipo = t ? t.id : 'geral';
    const direto = DIRETOS.includes(tipo);
    return base({
      id: `s${k + 1}`, nome: direto ? String(i.nome) : `Avaliação para ${minuscula(i.nome)}`, descricao: String(i.descricao || ''),
      categoria: String(i.categoria || 'Tratamentos'), duracao: DURACAO_OD[tipo] || 30, confirmacao: t ? t.confirmacao : 'automatica',
      tratamento: tipo, exemplo: i.origem === 'exemplo', origem: i.origem || 'exemplo', icone: (t && t.icone) || i.icone || 'dente'
    });
  });
  const avaliacao = doSite.find(s => s.tratamento === 'avaliacao');
  const primeira = avaliacao ? [] : [base({ id: 'av', nome: 'Primeira avaliação', descricao: 'A primeira conversa com o dentista, para entender o que você precisa.', duracao: 30, confirmacao: 'automatica', tratamento: 'avaliacao', icone: 'prancheta' })];
  const retorno = base({ id: 'ret', nome: 'Consulta de retorno', descricao: 'Para quem já é paciente e vai continuar um tratamento.', duracao: 30, confirmacao: 'consultorio', tratamento: 'retorno', icone: 'calendario' });
  // A avaliação vem primeiro (é o atendimento mais comum e o dos "próximos horários" do site)
  return [...primeira, ...(avaliacao ? [avaliacao] : []), ...doSite.filter(s => s !== avaliacao), retorno];
}

const PROFISSIONAIS_OD = [
  { id: 'p1', nome: 'Dra. Helena', iniciais: 'H', descricao: 'Primeiras consultas, prevenção e tratamentos do dia a dia.', almoco: ['12:00', '13:00'] },
  { id: 'p2', nome: 'Dr. Paulo', iniciais: 'P', descricao: 'Primeiras consultas e acompanhamento dos tratamentos.', almoco: ['13:00', '14:00'], folga: true }
];
/**
 * Quem atende na demonstração: com o nome de um dentista na empresa ("Dra. Tatiani Siqueira"), só essa pessoa (a etapa
 * do profissional some do agendamento); numa clínica, 2 profissionais de exemplo (marcados, sem foto, sem especialidade).
 */
function profissionaisOdonto(lead, servicos, funcionamento) {
  const pessoa = require('../site/odontologia-tratamentos').pessoaDe(regras.nomeCurto(lead.name));
  const todos = servicos.map(s => s.id);
  const almoco = (a, b, nome = 'Almoço') => [{ dias: [], ini: M.paraMin(a), fim: M.paraMin(b), nome }];
  if (pessoa) {
    return [{
      id: 'p1', nome: pessoa.completo, iniciais: pessoa.iniciais, cor: 1, especialidades: [], descricao: '', servicos: todos, horarios: null,
      intervalos: almoco('12:00', '13:00'), folgas: [], ferias: [], ativo: true, exemplo: false, pessoa: true
    }];
  }
  const folga = [3, 2, 1, 4].find(d => (funcionamento[d] || []).length);
  return PROFISSIONAIS_OD.map((p, i) => ({
    id: p.id, nome: p.nome, iniciais: p.iniciais, cor: i + 1, especialidades: [], descricao: p.descricao, servicos: todos, horarios: null,
    intervalos: almoco(p.almoco[0], p.almoco[1]), folgas: p.folga && folga !== undefined ? [folga] : [], ferias: [], ativo: true, exemplo: true
  }));
}

const PACIENTES = ['Ana Paula Ribeiro', 'Mariana Costa', 'Juliana Alves', 'Camila Rocha', 'Fernanda Lima', 'Beatriz Souza', 'Larissa Martins',
  'Patrícia Gomes', 'Renata Dias', 'Carolina Reis', 'Aline Freitas', 'Vanessa Moura', 'Letícia Ramos', 'Gabriela Nunes', 'Isabela Teixeira',
  'Luana Barros', 'Pedro Henrique', 'João Vitor', 'Lucas Oliveira', 'Rafael Santos', 'Bruno Carvalho', 'Thiago Pereira', 'Gustavo Ribeiro',
  'Felipe Araújo', 'Rodrigo Mendes', 'André Lopes', 'Marcelo Pires', 'Eduardo Castro', 'Daniel Moreira', 'Vinícius Prado', 'Sérgio Antunes',
  'Cláudia Medeiros', 'Helena Duarte', 'Roberto Vieira', 'Tânia Cardoso', 'Márcio Batista'];
// Consultório: menos cheio que uma barbearia (consultas mais longas e espaçadas)
const ocupacaoOd = (dias) => (dias <= 0 ? 0.5 : Math.max(0.12, 0.4 - dias * 0.05));

/** Consultas fictícias (sem telefone e sem nenhuma informação clínica): só nome, atendimento, dia e situação. */
function consultasDeExemplo(db, { agora, slug }) {
  const lista = [];
  const servs = db.servicos.filter(s => s.ativo !== false);
  const peso = (s) => (s.tratamento === 'avaliacao' ? 5 : s.tratamento === 'retorno' ? 3 : s.tratamento === 'limpeza' ? 3 : 1);
  for (let d = -7; d <= 7; d++) {
    const data = M.somarDias(agora.data, d);
    const rnd = sorteio(hash(`od:${slug}:${data}`));
    for (const p of db.profissionais) {
      const meus = servs.filter(s => p.servicos.includes(s.id));
      if (!meus.length) continue;
      const total = meus.reduce((t, s) => t + peso(s), 0);
      const escolher = () => { let r = rnd() * total; for (const s of meus) { r -= peso(s); if (r <= 0) return s; } return meus[meus.length - 1]; };
      for (const [a, b] of M.janelas(db, p, data)) {
        let t = a;
        while (t < b) {
          if (rnd() < ocupacaoOd(d)) {
            const s = escolher();
            if (t + s.duracao > b) break;
            const fim = t + s.duracao;
            const passou = d < 0 || (d === 0 && fim <= agora.min);
            const r = rnd();
            const status = passou ? (r < 0.06 ? 'faltou' : r < 0.12 ? 'cancelado' : 'concluido') : (r < 0.05 ? 'cancelado' : 'confirmado');
            lista.push({
              id: `ex-${data}-${p.id}-${t}`, codigo: M.novoCodigo({ agendamentos: lista }, rnd), profissional: p.id, servicos: [s.id],
              data, ini: t, fim, duracao: s.duracao, valor: null,
              cliente: { nome: PACIENTES[Math.floor(rnd() * PACIENTES.length)], whats: '', obs: '' },
              status, origem: 'exemplo'
            });
            t = fim + (rnd() < 0.4 ? 15 : 0);
          } else {
            t += rnd() < 0.5 ? 30 : 60;
          }
        }
      }
    }
  }
  lista.sort((x, y) => (x.data === y.data ? x.ini - y.ini : x.data < y.data ? -1 : 1));
  // Duas solicitações aguardando o consultório (para o dono testar Confirmar e Recusar): a primeira consulta de
  // exemplo de cada um dos próximos dias vira o pedido de um atendimento que o consultório confirma
  const aguardam = servs.filter(s => s.confirmacao === 'consultorio');
  const escolhas = [aguardam.find(s => s.tratamento !== 'retorno') || aguardam[0], aguardam.find(s => s.tratamento === 'retorno') || aguardam[0]].filter(Boolean);
  const dias = new Set();
  for (const a of lista) {
    if (dias.size >= escolhas.length) break;
    const s = escolhas[dias.size];
    if (a.status !== 'confirmado' || a.data <= agora.data || dias.has(a.data) || s.duracao > a.duracao) continue;
    dias.add(a.data);
    Object.assign(a, { status: 'pendente', servicos: [s.id], duracao: s.duracao, fim: a.ini + s.duracao });
  }
  return lista;
}

/** Banco da demonstração do consultório (mesmo formato do da barbearia, com nicho: 'odontologia'). */
function demonstracaoOdonto(lead, { agora = new Date() } = {}) {
  const pv = lead.previa || {};
  const fuso = M.fusoDaUF(lead.uf);
  const hoje = M.agoraNoFuso(fuso, agora);
  const servicos = servicosOdonto(pv.projeto);
  const g = funcionamentoDoGoogle(lead.hours);
  const ano = Number(hoje.data.slice(0, 4));
  const feriados = [...M.feriadosNacionais(ano), ...M.feriadosNacionais(ano + 1)].filter(f => f.data >= M.somarDias(hoje.data, -10));
  const profissionais = profissionaisOdonto(lead, servicos, g.funcionamento);
  const db = {
    versao: VERSAO, nicho: 'odontologia', slug: pv.slug, geradoEm: hoje.data,
    empresa: {
      nome: regras.nomeCurto(lead.name), endereco: lead.address || [lead.bairro, lead.city, lead.uf].filter(Boolean).join(', '),
      cidade: [lead.city, lead.uf].filter(Boolean).join(' - ')
    },
    exemplo: { horario: g.exemplo, profissionais: profissionais.some(p => p.exemplo), duracoes: true },
    config: {
      fuso, passoMin: 15, intervaloMin: 0, antecedenciaMin: 60, horizonteDias: 45, multiplos: false, cancelamentoHoras: 24,
      funcionamento: g.funcionamento, feriados, especiais: [], bloqueios: []
    },
    servicos,
    profissionais,
    agendamentos: []
  };
  db.agendamentos = consultasDeExemplo(db, { agora: hoje, slug: pv.slug || lead.id || '' });
  return db;
}

/**
 * Banco inicial da demonstração (o que a página de agendamento e o painel carregam).
 * agora: Date (o dia e a hora são os da barbearia, pelo fuso da UF).
 */
function demonstracao(lead, { agora = new Date() } = {}) {
  if (pj.segmentoDe(lead).site === 'odontologia') return demonstracaoOdonto(lead, { agora });
  const pv = lead.previa || {};
  const projeto = pv.projeto;
  const fuso = M.fusoDaUF(lead.uf);
  const hoje = M.agoraNoFuso(fuso, agora);
  const servicos = servicosDoSite(projeto);
  const g = funcionamentoDoGoogle(lead.hours);
  const ano = Number(hoje.data.slice(0, 4));
  const feriados = [...M.feriadosNacionais(ano), ...M.feriadosNacionais(ano + 1)].filter(f => f.data >= M.somarDias(hoje.data, -10));
  const db = {
    versao: VERSAO, slug: pv.slug, geradoEm: hoje.data,
    empresa: {
      nome: regras.nomeCurto(lead.name), endereco: lead.address || [lead.bairro, lead.city, lead.uf].filter(Boolean).join(', '),
      cidade: [lead.city, lead.uf].filter(Boolean).join(' - ')
    },
    exemplo: { horario: g.exemplo, profissionais: true, duracoes: true },
    config: {
      fuso, passoMin: 15, intervaloMin: 0, antecedenciaMin: 30, horizonteDias: 30, multiplos: true, cancelamentoHoras: 2,
      funcionamento: g.funcionamento, feriados, especiais: [], bloqueios: []
    },
    servicos,
    profissionais: profissionaisDeExemplo(servicos, g.funcionamento),
    agendamentos: []
  };
  db.agendamentos = agendamentosDeExemplo(db, { agora: hoje, slug: pv.slug || lead.id || '' });
  const bl = bloqueioDeExemplo(db, hoje);
  if (bl) db.config.bloqueios.push(bl);
  return db;
}

/**
 * Prévia do painel para o site (seção "Como o dono acompanha a agenda"): o dia de hoje (ou o próximo dia
 * aberto), os indicadores e a lista de atendimentos com alguns horários livres.
 */
function previaDoPainel(db, { agora = new Date() } = {}) {
  const hoje = M.agoraNoFuso(db.config.fuso, agora);
  let data = hoje.data;
  const abre = (d) => db.profissionais.some(p => M.janelas(db, p, d).length);
  const ultimoFim = (d) => Math.max(0, ...db.profissionais.flatMap(p => M.janelas(db, p, d).map(j => j[1])));
  if (!abre(data) || hoje.min >= ultimoFim(data)) {
    for (let d = 1; d <= 14; d++) { const x = M.somarDias(hoje.data, d); if (abre(x)) { data = x; break; } }
  }
  const ehHoje = data === hoje.data;
  const ref = ehHoje ? hoje : { data, min: 0 };
  const r = M.resumo(db, { agora: ref, data });
  // Horários livres para o serviço mais comum, a partir de agora (com quem atende)
  const comum = db.servicos.find(s => s.ativo !== false && s.duracao === 30) || db.servicos[0];
  const livres = comum ? M.horariosLivres(db, { data, servicos: [comum.id], profissional: 'qualquer', agora: ref, porDono: true }) : [];
  const nomeDe = (id) => (M.profissional(db, id) || {}).nome || '';
  const linhas = r.doDia.filter(a => a.status !== 'cancelado').map(a => ({
    ini: a.ini, cliente: a.cliente.nome, servico: M.servicosDe(db, a.servicos).map(s => s.nome).join(' + '), profissional: nomeDe(a.profissional), status: a.status
  }));
  const usados = new Set();
  for (const s of livres) {
    if (usados.size >= 2) break;
    const prof = s.profissionais[0];
    if (usados.has(prof)) continue;
    usados.add(prof);
    linhas.push({ ini: s.ini, cliente: '', servico: '', profissional: nomeDe(prof), status: 'livre' });
  }
  linhas.sort((a, b) => a.ini - b.ini);
  let inicio = 0;
  if (ehHoje) {
    const i = linhas.findIndex(l => l.ini >= hoje.min - 90);
    inicio = i < 0 ? Math.max(0, linhas.length - 6) : Math.max(0, Math.min(i, linhas.length - 6));
  }
  return {
    data, ehHoje, rotulo: ehHoje ? `Hoje, ${M.textoData(data)}` : `Próximo dia de atendimento: ${M.textoData(data)}`,
    agendamentos: r.hoje, livres: r.livres, concluidos: r.concluidos, previsto: r.previsto, linhas: linhas.slice(inicio, inicio + 6)
  };
}

/**
 * Próximos horários livres do serviço mais comum (30 min, sem ser combo), com "qualquer profissional":
 * hoje ou no próximo dia com vaga. É o que o cliente veria no agendamento (respeita a antecedência mínima).
 */
function proximosHorarios(db, { agora = new Date(), max = 8 } = {}) {
  const hoje = M.agoraNoFuso(db.config.fuso, agora);
  const ativos = db.servicos.filter(s => s.ativo !== false && !(s.itens || []).length);
  const servico = ativos.find(s => s.duracao === 30) || ativos[0];
  if (!servico) return null;
  for (let d = 0; d <= 14; d++) {
    const data = M.somarDias(hoje.data, d);
    const livres = M.horariosLivres(db, { data, servicos: [servico.id], profissional: 'qualquer', agora: hoje });
    if (livres.length) return { servico, data, ehHoje: d === 0, horarios: livres.slice(0, max).map(x => x.ini) };
  }
  return null;
}

/** A barbearia tem a demonstração do agendamento? (nicho com agenda e site no formato novo) */
function temAgenda(lead) {
  return Boolean(lead && lead.previa && lead.previa.projeto && pj.segmentoDe(lead).agenda);
}

module.exports = { VERSAO, demonstracao, previaDoPainel, proximosHorarios, servicosDoSite, servicosOdonto, funcionamentoDoGoogle, profissionaisDeExemplo, temAgenda, hash, sorteio };
