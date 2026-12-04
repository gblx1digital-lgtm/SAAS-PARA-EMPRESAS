/**
 * Motor de horários das barbearias: funções puras, sem dependências, que rodam no navegador
 * (demonstração, dados no próprio aparelho) e no Node (testes e, depois, a versão oficial no servidor).
 *
 * Tudo no fuso da barbearia: datas em 'AAAA-MM-DD' e horas em minutos desde a meia-noite (540 = 09:00).
 * "agora" = { data, min } calculado com agoraNoFuso(fuso).
 *
 * Banco (db):
 * - config: fuso, passoMin (grade dos horários), intervaloMin (folga entre atendimentos do mesmo profissional),
 *   antecedenciaMin, horizonteDias, multiplos (cliente escolhe mais de um serviço), cancelamentoHoras,
 *   funcionamento { 0..6: [[ini, fim], ...] } (0 = domingo), feriados [{ data, nome }],
 *   especiais [{ data, nome, faixas }] (horário diferente num dia; faixas vazias = fechado),
 *   bloqueios [{ id, profissional (null = todos), data, ini, fim, motivo }]
 * - servicos: [{ id, nome, descricao, categoria, duracao, preco (null = definido pela barbearia),
 *   precoExemplo (só para os números do painel de demonstração), itens (combo: serviços incluídos), ativo,
 *   confirmacao (só odontologia: 'automatica' = confirmado na hora; 'consultorio' = aguarda o consultório) }]
 * - profissionais: [{ id, nome, iniciais, cor, especialidades, descricao, servicos, horarios (null = o da
 *   barbearia), intervalos [{ dias, ini, fim, nome }], folgas [dias da semana], ferias [{ ini, fim }], ativo }]
 * - agendamentos: [{ id, codigo, profissional, servicos, data, ini, fim, duracao, valor, cliente { nome, whats, obs },
 *   status ('confirmado' | 'concluido' | 'cancelado' | 'faltou' | 'pendente'), origem ('site' | 'painel' | 'exemplo'), historico }]
 * - nicho: 'odontologia' nos consultórios (sem ele, barbearia). Muda só as palavras das mensagens e liga o pedido
 *   que aguarda o consultório ('pendente': segura o horário até o consultório confirmar ou recusar; se ninguém
 *   responde até o horário, ele aparece como "Não confirmado").
 *
 * Regra de ouro: o mesmo profissional nunca tem dois atendimentos ao mesmo tempo. reservar() e reagendar()
 * conferem tudo de novo no momento de gravar (não confiam no que a tela mostrou antes).
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.AgendaMotor = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var STATUS = ['confirmado', 'concluido', 'cancelado', 'faltou'];
  var STATUS_TXT = { confirmado: 'Confirmado', concluido: 'Concluído', cancelado: 'Cancelado', faltou: 'Não compareceu', pendente: 'Aguardando confirmação', nao_confirmado: 'Não confirmado' };
  var DIA_MS = 86400000;

  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var lista = function (v) { return Array.isArray(v) ? v : []; };

  // ─── Datas e horas ──────────────────────────────────────────────────────────
  function utc(data) {
    var p = String(data).split('-');
    return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function deUtc(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function dataValida(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && deUtc(utc(s)) === s; }
  function somarDias(data, n) { return deUtc(utc(data) + n * DIA_MS); }
  function diasEntre(a, b) { return Math.round((utc(b) - utc(a)) / DIA_MS); }
  function diaDaSemana(data) { return new Date(utc(data)).getUTCDay(); }
  /** Segunda-feira da semana da data. */
  function inicioDaSemana(data) { return somarDias(data, -((diaDaSemana(data) + 6) % 7)); }

  /** '09:30' → 570; números passam direto; '24:00' → 1440. */
  function paraMin(h) {
    if (typeof h === 'number') return Math.round(h);
    var m = /^(\d{1,2})(?::|h)?(\d{2})?$/.exec(String(h || '').trim());
    if (!m) return NaN;
    return Number(m[1]) * 60 + Number(m[2] || 0);
  }
  function hhmm(min) { var m = Math.max(0, Math.round(min)); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  /** 30 → '30 min'; 60 → '1h'; 75 → '1h15'. */
  function textoDuracao(min) {
    var m = Math.round(Number(min) || 0);
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + 'h' + (m % 60 ? pad(m % 60) : '');
  }
  /** 'quinta-feira, 3 de dezembro' */
  function textoData(data, comAno) {
    var p = String(data).split('-');
    return DIAS[diaDaSemana(data)] + ', ' + Number(p[2]) + ' de ' + MESES[Number(p[1]) - 1] + (comAno ? ' de ' + p[0] : '');
  }
  /** '03/12' */
  function dataCurta(data) { var p = String(data).split('-'); return p[2] + '/' + p[1]; }
  function moeda(v) {
    if (v === null || v === undefined || isNaN(v)) return '';
    try { return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); } catch (e) { return 'R$ ' + Number(v).toFixed(2).replace('.', ','); }
  }

  // ─── Fuso da barbearia ──────────────────────────────────────────────────────
  var FUSOS = {
    AC: 'America/Rio_Branco', AM: 'America/Manaus', RR: 'America/Boa_Vista', RO: 'America/Porto_Velho', MT: 'America/Cuiaba',
    MS: 'America/Campo_Grande', PA: 'America/Belem', AP: 'America/Belem', TO: 'America/Araguaina', MA: 'America/Fortaleza',
    PI: 'America/Fortaleza', CE: 'America/Fortaleza', RN: 'America/Fortaleza', PB: 'America/Fortaleza', PE: 'America/Recife',
    AL: 'America/Maceio', SE: 'America/Maceio', BA: 'America/Bahia'
  };
  function fusoDaUF(uf) { return FUSOS[String(uf || '').trim().toUpperCase()] || 'America/Sao_Paulo'; }
  var UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
  /** Odontologia: "sp 12345", "CRO-SP 12.345" ou "CRO/SP nº 12345" → "CRO-SP 12345" (vazio: ''; fora do formato: null). */
  function croDe(v) {
    var s = String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');
    if (!s) return '';
    var m = /^(?:CRO ?[-/]? ?)?([A-Z]{2}) ?[-/:]? ?(?:N[º°O]?\.? ?)?(\d[\d. ]{0,9})$/.exec(s);
    if (!m || UFS.indexOf(m[1]) < 0) return null;
    var n = m[2].replace(/\D/g, '');
    return n && n.length <= 7 ? 'CRO-' + m[1] + ' ' + n : null;
  }
  /** Data e hora locais da barbearia (o aparelho do cliente pode estar em outro fuso). */
  function agoraNoFuso(fuso, instante) {
    var t = instante === undefined ? Date.now() : (instante instanceof Date ? instante.getTime() : Number(instante));
    try {
      var partes = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: fuso || 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date(t)).forEach(function (p) { partes[p.type] = p.value; });
      var hora = Number(partes.hour) % 24;
      return { data: partes.year + '-' + partes.month + '-' + partes.day, min: hora * 60 + Number(partes.minute) };
    } catch (e) {
      var d = new Date(t - 3 * 3600000); // sem Intl: horário de Brasília
      return { data: deUtc(d.getTime()), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
    }
  }
  /** Minutos de "agora" até a data e hora indicadas (negativo = já passou). */
  function minutosAte(agora, data, ini) { return diasEntre(agora.data, data) * 1440 + ini - agora.min; }

  // ─── Feriados nacionais ─────────────────────────────────────────────────────
  function pascoa(ano) {
    var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return ano + '-' + pad(mes) + '-' + pad(dia);
  }
  var FIXOS = [['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência do Brasil'],
    ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['12-25', 'Natal']];
  /** Feriados nacionais do ano (datas fixas e Sexta-feira Santa). Os estaduais e municipais, o dono cadastra. */
  function feriadosNacionais(ano) {
    var l = FIXOS.map(function (f) { return { data: ano + '-' + f[0], nome: f[1] }; });
    l.push({ data: somarDias(pascoa(ano), -2), nome: 'Sexta-feira Santa' });
    return l.sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  }

  // ─── Faixas de horário ([[ini, fim], ...] em minutos) ───────────────────────
  function normalizar(faixas) {
    var l = lista(faixas).map(function (f) { return [paraMin(f[0]), paraMin(f[1])]; })
      .filter(function (f) { return isFinite(f[0]) && isFinite(f[1]) && f[0] >= 0 && f[1] <= 1440 && f[0] < f[1]; })
      .sort(function (a, b) { return a[0] - b[0]; });
    var r = [];
    l.forEach(function (f) {
      var u = r[r.length - 1];
      if (u && f[0] <= u[1]) u[1] = Math.max(u[1], f[1]); else r.push([f[0], f[1]]);
    });
    return r;
  }
  function interseccao(a, b) {
    var r = [];
    a.forEach(function (x) { b.forEach(function (y) { var i = Math.max(x[0], y[0]), f = Math.min(x[1], y[1]); if (i < f) r.push([i, f]); }); });
    return normalizar(r);
  }
  function subtrair(faixas, corte) {
    var r = [];
    faixas.forEach(function (f) {
      if (corte[1] <= f[0] || corte[0] >= f[1]) { r.push(f); return; }
      if (corte[0] > f[0]) r.push([f[0], corte[0]]);
      if (corte[1] < f[1]) r.push([corte[1], f[1]]);
    });
    return r;
  }

  // ─── Consultas ao banco ─────────────────────────────────────────────────────
  var cfg = function (db) { return (db && db.config) || {}; };
  /** Consultório de odontologia? (as mensagens falam em consultório, paciente e atendimento) */
  var od = function (db) { return !!(db && db.nicho === 'odontologia'); };
  /** A frase da barbearia (a de sempre) ou a do consultório. */
  var tx = function (db, barbearia, odonto) { return od(db) ? odonto : barbearia; };
  /** Agendamento que ainda vale: confirmado ou aguardando o consultório. */
  var vivo = function (a) { return a.status === 'confirmado' || a.status === 'pendente'; };
  /** O atendimento precisa da confirmação do consultório? */
  var pedeConfirmacao = function (db, ids) { return od(db) && servicosDe(db, ids).some(function (s) { return s.confirmacao === 'consultorio'; }); };
  /** Situação que a tela mostra: o pedido que ninguém confirmou até o horário aparece como "Não confirmado". */
  function situacaoVisivel(ag, agora) {
    if (ag && ag.status === 'pendente' && agora && minutosAte(agora, ag.data, ag.ini) <= 0) return 'nao_confirmado';
    return ag ? ag.status : '';
  }
  function servico(db, id) { return lista(db.servicos).filter(function (s) { return s.id === id; })[0] || null; }
  function profissional(db, id) { return lista(db.profissionais).filter(function (p) { return p.id === id; })[0] || null; }
  function agendamento(db, id) { return lista(db.agendamentos).filter(function (a) { return a.id === id; })[0] || null; }
  function servicosDe(db, ids) { return lista(ids).map(function (id) { return servico(db, id); }).filter(Boolean); }
  function duracaoTotal(db, ids) { return servicosDe(db, ids).reduce(function (s, x) { return s + (Number(x.duracao) || 0); }, 0); }
  var temPreco = function (s) { return s && s.preco !== null && s.preco !== undefined && s.preco !== '' && isFinite(s.preco) && Number(s.preco) >= 0; };
  /** Valor para o cliente: só com o preço de todos os serviços cadastrado (senão null = "valor definido pela barbearia"). */
  function valorTotal(db, ids) {
    var l = servicosDe(db, ids);
    if (!l.length || !l.every(temPreco)) return null;
    return Math.round(l.reduce(function (s, x) { return s + Number(x.preco); }, 0) * 100) / 100;
  }
  /** Valor para os números do painel: o do agendamento, o preço cadastrado ou o preço de exemplo (marcado). */
  function valorNoPainel(db, ag) {
    if (ag && ag.valor !== null && ag.valor !== undefined && isFinite(ag.valor)) return { v: Number(ag.valor), exemplo: false };
    var exemplo = false;
    var v = servicosDe(db, ag ? ag.servicos : []).reduce(function (s, x) {
      if (temPreco(x)) return s + Number(x.preco);
      if (!(Number(x.precoExemplo) > 0)) return s; // sem preço e sem valor de exemplo (versão oficial): fica fora da conta
      exemplo = true;
      return s + Number(x.precoExemplo);
    }, 0);
    return { v: Math.round(v * 100) / 100, exemplo: exemplo };
  }
  /** O profissional faz o serviço? Combo: ele faz o combo ou todos os serviços incluídos. */
  function faz(p, s) {
    var meus = lista(p.servicos);
    if (meus.indexOf(s.id) >= 0) return true;
    var itens = lista(s.itens);
    return itens.length > 0 && itens.every(function (i) { return meus.indexOf(i) >= 0; });
  }
  /** Profissionais ativos que fazem todos os serviços escolhidos. */
  function profissionaisAptos(db, ids) {
    var servs = servicosDe(db, ids);
    if (!servs.length || servs.length !== lista(ids).length) return [];
    return lista(db.profissionais).filter(function (p) { return p.ativo !== false && servs.every(function (s) { return faz(p, s); }); });
  }

  function feriadoDe(db, data) { return lista(cfg(db).feriados).filter(function (f) { return f.data === data; })[0] || null; }
  function especialDe(db, data) { return lista(cfg(db).especiais).filter(function (e) { return e.data === data; })[0] || null; }
  /** Horário de funcionamento da barbearia no dia (data especial > feriado > dia da semana). */
  function faixasDaBarbearia(db, data) {
    var esp = especialDe(db, data);
    if (esp) return normalizar(esp.faixas);
    if (feriadoDe(db, data)) return [];
    var f = cfg(db).funcionamento || {};
    return normalizar(f[diaDaSemana(data)] || f[String(diaDaSemana(data))]);
  }
  function emFerias(p, data) { return lista(p.ferias).some(function (f) { return f && f.ini <= data && data <= f.fim; }); }
  /** Janelas de trabalho do profissional no dia: barbearia ∩ horário dele − intervalos (almoço), folgas e férias. */
  function janelas(db, p, data) {
    if (!p || p.ativo === false || !dataValida(data)) return [];
    var f = faixasDaBarbearia(db, data);
    if (!f.length) return [];
    var dia = diaDaSemana(data);
    if (lista(p.folgas).indexOf(dia) >= 0 || emFerias(p, data)) return [];
    if (p.horarios) f = interseccao(f, normalizar(p.horarios[dia] || p.horarios[String(dia)]));
    lista(p.intervalos).forEach(function (iv) {
      if (!iv.dias || !iv.dias.length || iv.dias.indexOf(dia) >= 0) f = subtrair(f, [paraMin(iv.ini), paraMin(iv.fim)]);
    });
    return f;
  }
  /** O que ocupa o profissional no dia: agendamentos ativos e bloqueios (dele ou de todos). */
  function ocupacoes(db, profId, data, ignorar) {
    var l = [];
    lista(db.agendamentos).forEach(function (a) {
      if (a.profissional === profId && a.data === data && a.status !== 'cancelado' && a.id !== ignorar) l.push({ ini: a.ini, fim: a.fim, tipo: 'agendamento', ref: a });
    });
    lista(cfg(db).bloqueios).forEach(function (b) {
      if ((!b.profissional || b.profissional === profId) && b.data === data) l.push({ ini: paraMin(b.ini), fim: paraMin(b.fim), tipo: 'bloqueio', ref: b });
    });
    return l;
  }
  /** O atendimento [ini, ini + dur) cabe numa janela do profissional e não encosta em nada (com a folga entre atendimentos)? */
  function cabe(db, p, data, ini, dur, ignorar) {
    var fim = ini + dur;
    if (!(dur > 0) || !janelas(db, p, data).some(function (j) { return ini >= j[0] && fim <= j[1]; })) return false;
    var folga = Math.max(0, Number(cfg(db).intervaloMin) || 0);
    return !ocupacoes(db, p.id, data, ignorar).some(function (o) {
      var extra = o.tipo === 'agendamento' ? folga : 0;
      return ini < o.fim + extra && fim + extra > o.ini;
    });
  }

  /** Primeiro momento que pode ser agendado e a última data (antecedência e horizonte). O dono não tem antecedência. */
  function limites(db, agora, porDono) {
    var c = cfg(db);
    var passo = Math.max(5, Number(c.passoMin) || 15);
    var antes = porDono ? -(agora.min % passo) : Math.max(0, Number(c.antecedenciaMin) || 0);
    var total = agora.min + antes;
    return {
      minData: somarDias(agora.data, Math.floor(total / 1440)), minMin: ((total % 1440) + 1440) % 1440,
      maxData: somarDias(agora.data, porDono ? 366 : Math.max(1, Number(c.horizonteDias) || 30))
    };
  }
  function noPrazo(lim, data, ini) {
    if (data > lim.maxData) return false;
    return data > lim.minData || (data === lim.minData && ini >= lim.minMin);
  }

  /**
   * Grade do dia para os serviços escolhidos: cada horário possível, livre ou ocupado, com os profissionais livres.
   * profissional: id ou 'qualquer'. Horários antes da antecedência não aparecem.
   */
  function grade(db, o) {
    var dur = duracaoTotal(db, o.servicos);
    if (!dur || !dataValida(o.data)) return [];
    var aptos = profissionaisAptos(db, o.servicos);
    if (o.profissional && o.profissional !== 'qualquer') aptos = aptos.filter(function (p) { return p.id === o.profissional; });
    var passo = Math.max(5, Number(cfg(db).passoMin) || 15);
    var lim = limites(db, o.agora, o.porDono);
    var tempos = {};
    aptos.forEach(function (p) {
      janelas(db, p, o.data).forEach(function (j) {
        for (var t = j[0]; t + dur <= j[1]; t += passo) {
          if (!noPrazo(lim, o.data, t)) continue;
          var s = tempos[t] || (tempos[t] = { ini: t, fim: t + dur, profissionais: [] });
          if (cabe(db, p, o.data, t, dur, o.ignorar)) s.profissionais.push(p.id);
        }
      });
    });
    return Object.keys(tempos).map(function (k) { return tempos[k]; })
      .sort(function (a, b) { return a.ini - b.ini; })
      .map(function (s) { return { ini: s.ini, fim: s.fim, livre: s.profissionais.length > 0, profissionais: s.profissionais }; });
  }
  function horariosLivres(db, o) { return grade(db, o).filter(function (s) { return s.livre; }); }

  /** Situação de um dia no calendário do cliente (ou do dono). */
  function situacaoDoDia(db, o) {
    var data = o.data;
    var lim = limites(db, o.agora, o.porDono);
    if (data < o.agora.data) return { status: 'passado', motivo: 'Data que já passou' };
    if (data > lim.maxData) return { status: 'fora', motivo: 'Agenda ainda não aberta para esta data' };
    var esp = especialDe(db, data);
    var fer = feriadoDe(db, data);
    if (!esp && fer) return { status: 'feriado', motivo: 'Feriado: ' + fer.nome };
    if (!faixasDaBarbearia(db, data).length) return { status: 'fechado', motivo: esp && esp.nome ? 'Fechado: ' + esp.nome : 'Fechado' };
    var aptos = profissionaisAptos(db, o.servicos || []);
    if (o.profissional && o.profissional !== 'qualquer') aptos = aptos.filter(function (p) { return p.id === o.profissional; });
    if (o.servicos && o.servicos.length && !aptos.length) return { status: 'indisponivel', motivo: tx(db, 'Nenhum profissional faz esses serviços', 'Nenhum profissional faz esse atendimento') };
    if (o.servicos && o.servicos.length && !aptos.some(function (p) { return janelas(db, p, data).length; })) return { status: 'folga', motivo: 'Profissional de folga' };
    if (!o.servicos || !o.servicos.length) return { status: 'livre', motivo: '', livres: 0 };
    var g = grade(db, o);
    var livres = g.filter(function (s) { return s.livre; }).length;
    if (!livres) return g.length ? { status: 'lotado', motivo: 'Sem horários livres', livres: 0 } : { status: 'encerrado', motivo: 'Sem horários livres hoje', livres: 0 };
    return { status: 'livre', motivo: livres === 1 ? '1 horário livre' : livres + ' horários livres', livres: livres };
  }
  /** Os dias do mês (mes de 1 a 12) com a situação de cada um, para o calendário. */
  function diasDoMes(db, o) {
    var dias = [];
    var primeiro = o.ano + '-' + pad(o.mes) + '-01';
    for (var d = primeiro; d.slice(0, 7) === primeiro.slice(0, 7); d = somarDias(d, 1)) {
      var s = situacaoDoDia(db, { data: d, servicos: o.servicos, profissional: o.profissional, agora: o.agora, porDono: o.porDono, ignorar: o.ignorar });
      dias.push({ data: d, dia: Number(d.slice(8)), semana: diaDaSemana(d), status: s.status, motivo: s.motivo, livres: s.livres || 0 });
    }
    return dias;
  }
  /** Primeiro dia com horário livre (para abrir o calendário no mês certo). */
  function primeiroDiaLivre(db, o) {
    var lim = limites(db, o.agora, o.porDono);
    for (var d = o.agora.data; d <= lim.maxData; d = somarDias(d, 1)) {
      if (situacaoDoDia(db, { data: d, servicos: o.servicos, profissional: o.profissional, agora: o.agora, porDono: o.porDono, ignorar: o.ignorar }).status === 'livre') return d;
    }
    return null;
  }

  // ─── Cliente ────────────────────────────────────────────────────────────────
  var DDDS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55,
    61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99];
  /** Só os dígitos do WhatsApp, sem o 55 do Brasil. */
  function normalizarWhats(s) {
    var d = String(s || '').replace(/\D/g, '');
    if ((d.length === 12 || d.length === 13) && d.slice(0, 2) === '55') d = d.slice(2);
    return d;
  }
  function whatsValido(s) {
    var d = normalizarWhats(s);
    if (DDDS.indexOf(Number(d.slice(0, 2))) < 0) return false;
    if (d.length === 11) return d.charAt(2) === '9';
    return d.length === 10 && /[2-5]/.test(d.charAt(2)); // fixo com WhatsApp Business
  }
  function formatarWhats(s) {
    var d = normalizarWhats(s);
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return String(s || '');
  }
  var limpa = function (s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max); };
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  /** Cópia rasa de o com os campos de extra (sem Object.assign, para aparelhos antigos). */
  function mais(o, extra) {
    var r = {};
    Object.keys(o || {}).forEach(function (k) { r[k] = o[k]; });
    Object.keys(extra || {}).forEach(function (k) { r[k] = extra[k]; });
    return r;
  }
  /** Agendamentos confirmados (ou aguardando o consultório) e ainda por vir do mesmo WhatsApp (tirando o que está sendo remarcado). */
  function futurosDoCliente(db, whats, agora, ignorar) {
    var w = normalizarWhats(whats);
    return lista(db.agendamentos).filter(function (a) {
      return a.id !== ignorar && vivo(a) && normalizarWhats(a.cliente && a.cliente.whats) === w && minutosAte(agora, a.data, a.fim) > 0;
    });
  }
  /** Confere os dados do cliente. Devolve { ok, erros: { nome?, whats?, obs? }, cliente } (cliente já limpo). */
  function validarCliente(c, o) {
    o = o || {};
    var cliente = { nome: limpa(c && c.nome, 80), whats: normalizarWhats(c && c.whats), obs: limpa(c && c.obs, 200) };
    var erros = {};
    var letras = (cliente.nome.match(/[A-Za-zÀ-ÿ]/g) || []).length;
    // Quem preenche é o cliente (agendamento online) ou a barbearia (painel): a frase muda
    if (letras < 2) erros.nome = o.porDono ? 'Informe o nome do cliente.' : 'Informe o seu nome.';
    if (cliente.whats || o.whatsObrigatorio !== false) {
      if (!cliente.whats) erros.whats = o.porDono ? 'Informe o WhatsApp do cliente com DDD.' : 'Informe o seu WhatsApp com DDD.';
      else if (!whatsValido(cliente.whats)) erros.whats = 'Confira o número: DDD + número, como (11) 98765-4321.';
    }
    if (String((c && c.obs) || '').length > 200) erros.obs = 'A observação pode ter até 200 letras.';
    return { ok: !Object.keys(erros).length, erros: erros, cliente: cliente };
  }

  // ─── Reservar, cancelar, reagendar ──────────────────────────────────────────
  /** Quem atende quando o cliente escolhe "qualquer profissional": o mais livre no dia (empate: a ordem da lista). */
  function escolherProfissional(db, livres, data) {
    var carga = function (id) { return lista(db.agendamentos).filter(function (a) { return a.profissional === id && a.data === data && a.status !== 'cancelado'; }).length; };
    return livres.slice().sort(function (a, b) { return carga(a) - carga(b); })[0] || null;
  }
  /**
   * Confere um pedido de horário. pedido: { servicos, profissional (id ou 'qualquer'), data, ini, cliente }.
   * o: { agora, porDono, ignorar (id do agendamento que está sendo remarcado), semCliente }.
   * Devolve { ok, erros: [frases], campos: {...}, profissional (o escolhido) }.
   */
  function validar(db, pedido, o) {
    var erros = [];
    var campos = {};
    var c = cfg(db);
    var ids = lista(pedido && pedido.servicos);
    var servs = servicosDe(db, ids);
    if (!ids.length) erros.push(tx(db, 'Escolha pelo menos um serviço.', 'Escolha o atendimento.'));
    else if (servs.length !== ids.length || servs.some(function (s) { return s.ativo === false || (s.revisar && !o.porDono); })) erros.push(tx(db, 'Um dos serviços escolhidos não está mais disponível.', 'Esse atendimento não está mais disponível.'));
    else if (ids.length > 1 && c.multiplos === false && !o.porDono) erros.push(tx(db, 'Escolha só um serviço por agendamento.', 'Escolha só um atendimento por agendamento.'));
    else if (ids.filter(function (id, i) { return ids.indexOf(id) !== i; }).length) erros.push(tx(db, 'O mesmo serviço foi escolhido duas vezes.', 'O mesmo atendimento foi escolhido duas vezes.'));
    var data = pedido && pedido.data;
    var ini = Number(pedido && pedido.ini);
    if (!dataValida(data)) erros.push('Escolha a data.');
    if (!isFinite(ini) || ini < 0 || ini >= 1440 || Math.round(ini) !== ini) erros.push('Escolha o horário.');
    var escolhido = null;
    var conflito = false;
    if (!erros.length) {
      var dur = duracaoTotal(db, ids);
      var aptos = profissionaisAptos(db, ids);
      var lim = limites(db, o.agora, o.porDono);
      var pedidoProf = pedido.profissional || 'qualquer';
      if (pedidoProf !== 'qualquer') {
        var p = profissional(db, pedidoProf);
        if (!p || p.ativo === false) erros.push('Esse profissional não está mais disponível.');
        else if (aptos.indexOf(p) < 0) erros.push(p.nome + tx(db, ' não faz todos os serviços escolhidos.', ' não faz esse atendimento.'));
        else aptos = [p];
      } else if (!aptos.length) erros.push(tx(db, 'Nenhum profissional faz todos os serviços escolhidos juntos.', 'Nenhum profissional faz esse atendimento.'));
      if (!erros.length) {
        if (data < o.agora.data) erros.push('Essa data já passou.');
        else if (!noPrazo(lim, data, ini)) erros.push(data > lim.maxData ? 'A agenda ainda não está aberta para essa data.' : 'Esse horário não pode mais ser agendado (antecedência mínima de ' + textoDuracao(Number(c.antecedenciaMin) || 0) + ').');
        else {
          var livres = aptos.filter(function (x) { return cabe(db, x, data, ini, dur, o.ignorar); }).map(function (x) { return x.id; });
          if (!livres.length) {
            var abre = aptos.some(function (x) { return janelas(db, x, data).some(function (j) { return ini >= j[0] && ini + dur <= j[1]; }); });
            erros.push(abre ? 'Esse horário acabou de ser ocupado. Escolha outro horário.' : 'Esse horário está fora do atendimento.');
            if (abre) conflito = true;
          } else escolhido = pedidoProf === 'qualquer' ? escolherProfissional(db, livres, data) : livres[0];
        }
      }
    }
    if (!o.semCliente) {
      var vc = validarCliente(pedido && pedido.cliente, { whatsObrigatorio: !o.porDono, porDono: o.porDono });
      if (!vc.ok) { campos = vc.erros; Object.keys(vc.erros).forEach(function (k) { erros.push(vc.erros[k]); }); }
    }
    // Versão oficial: o mesmo WhatsApp não fica em dois horários ao mesmo tempo nem junta agendamentos demais
    // (a frase não mostra o outro agendamento: quem quer ver, consulta com o código)
    if (!erros.length && !o.porDono && o.limiteCliente) {
      var w = normalizarWhats(pedido.cliente && pedido.cliente.whats);
      var meus = w ? futurosDoCliente(db, w, o.agora, o.ignorar) : [];
      var fimPedido = ini + duracaoTotal(db, ids);
      if (meus.some(function (a) { return a.data === data && ini < a.fim && fimPedido > a.ini; })) {
        erros.push('Você já tem um agendamento nesse horário. Para mudar, use Meus agendamentos.');
      } else if (meus.length >= o.limiteCliente) {
        erros.push('Você já tem ' + plural(meus.length, 'agendamento marcado', 'agendamentos marcados') + '. Para marcar outro, cancele um deles ou fale com ' + tx(db, 'a barbearia', 'o consultório') + '.');
      }
    }
    return { ok: !erros.length, erros: erros, campos: campos, profissional: escolhido, conflito: conflito };
  }

  var LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function novoCodigo(db, aleatorio) {
    var rnd = aleatorio || Math.random;
    for (var n = 0; n < 50; n++) {
      var c = '';
      for (var i = 0; i < 6; i++) c += LETRAS.charAt(Math.floor(rnd() * LETRAS.length) % LETRAS.length);
      if (!lista(db.agendamentos).some(function (a) { return a.codigo === c; })) return c;
    }
    return String(Date.now()).slice(-6);
  }
  function novoId(prefixo, aleatorio) { return prefixo + Date.now().toString(36) + Math.floor((aleatorio || Math.random)() * 1e9).toString(36); }
  var codigoLimpo = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  /** 'K7QF2M' → 'K7Q-F2M' */
  function codigoTexto(c) { var s = codigoLimpo(c); return s.length === 6 ? s.slice(0, 3) + '-' + s.slice(3) : s; }
  var marca = function (o) { return o.instante || new Date().toISOString(); };

  /**
   * Grava o agendamento depois de conferir tudo de novo. o: { agora, porDono, origem, aleatorio, instante }.
   * Devolve { ok: true, agendamento } ou { ok: false, erros, campos }.
   */
  function reservar(db, pedido, o) {
    var v = validar(db, pedido, o);
    if (!v.ok) return v;
    var vc = validarCliente(pedido.cliente, { whatsObrigatorio: !o.porDono, porDono: o.porDono });
    var ids = pedido.servicos.slice();
    var dur = duracaoTotal(db, ids);
    // Odontologia: o atendimento "o consultório confirma" pedido pelo paciente fica aguardando (já segura o horário);
    // o que o próprio consultório marca no painel nasce confirmado
    var aguarda = !o.porDono && pedeConfirmacao(db, ids);
    var ag = {
      id: novoId('ag', o.aleatorio), codigo: novoCodigo(db, o.aleatorio), profissional: v.profissional, servicos: ids,
      data: pedido.data, ini: Number(pedido.ini), fim: Number(pedido.ini) + dur, duracao: dur, valor: valorTotal(db, ids),
      cliente: vc.cliente, status: aguarda ? 'pendente' : 'confirmado', origem: o.origem || (o.porDono ? 'painel' : 'site'),
      escolhaAutomatica: (pedido.profissional || 'qualquer') === 'qualquer', criadoEm: marca(o),
      historico: [{ em: marca(o), acao: aguarda ? 'solicitado' : 'criado', por: o.porDono ? 'dono' : 'cliente' }]
    };
    if (!Array.isArray(db.agendamentos)) db.agendamentos = [];
    db.agendamentos.push(ag);
    return { ok: true, agendamento: ag };
  }
  /** O cliente ainda pode cancelar ou remarcar? (política de cancelamento; o dono pode sempre) */
  function podeAlterar(db, ag, o) {
    if (!ag) return { ok: false, motivo: 'Agendamento não encontrado.' };
    if (!vivo(ag)) return { ok: false, motivo: ag.status === 'cancelado' ? 'Este agendamento já foi cancelado.' : tx(db, 'Este agendamento já foi atendido.', 'Esta consulta já aconteceu.') };
    if (o.porDono) return { ok: true };
    var c = cfg(db);
    var semCancelar = c.clienteCancela === false, semRemarcar = c.clienteRemarca === false;
    if ((o.acao === 'cancelar' && semCancelar) || (o.acao === 'remarcar' && semRemarcar) || (!o.acao && semCancelar && semRemarcar)) {
      return { ok: false, motivo: 'Para ' + (o.acao === 'cancelar' ? 'cancelar' : o.acao === 'remarcar' ? 'remarcar' : 'cancelar ou remarcar') + ', fale com ' + tx(db, 'a barbearia', 'o consultório') + '.' };
    }
    var falta = minutosAte(o.agora, ag.data, ag.ini);
    if (falta < 0) return { ok: false, motivo: 'Este horário já passou.' };
    var horas = Math.max(0, Number(cfg(db).cancelamentoHoras) || 0);
    if (falta < horas * 60) return { ok: false, motivo: 'Faltam menos de ' + (horas === 1 ? '1 hora' : horas + ' horas') + ' para o horário: para cancelar ou remarcar, fale com ' + tx(db, 'a barbearia', 'o consultório') + '.' };
    return { ok: true };
  }
  function cancelar(db, id, o) {
    var ag = agendamento(db, id);
    var pode = podeAlterar(db, ag, mais(o, { acao: 'cancelar' }));
    if (!pode.ok) return { ok: false, erros: [pode.motivo] };
    ag.status = 'cancelado';
    ag.canceladoEm = marca(o);
    ag.historico = lista(ag.historico).concat([{ em: marca(o), acao: 'cancelado', por: o.porDono ? 'dono' : 'cliente', motivo: limpa(o.motivo, 140) }]);
    return { ok: true, agendamento: ag };
  }
  /**
   * Remarca (data, horário, profissional e, pelo dono, serviços e cliente), conferindo tudo de novo sem colidir
   * consigo mesmo. novo: { data, ini, profissional, servicos?, cliente? }.
   */
  function reagendar(db, id, novo, o) {
    var ag = agendamento(db, id);
    var pode = podeAlterar(db, ag, mais(o, { acao: 'remarcar' }));
    if (!pode.ok) return { ok: false, erros: [pode.motivo] };
    var ids = o.porDono && novo.servicos ? novo.servicos : ag.servicos;
    var cliente = o.porDono && novo.cliente ? novo.cliente : ag.cliente;
    var pedido = { servicos: ids, profissional: novo.profissional || ag.profissional, data: novo.data, ini: novo.ini, cliente: cliente };
    var v = validar(db, pedido, { agora: o.agora, porDono: o.porDono, ignorar: ag.id, semCliente: !o.porDono, limiteCliente: o.limiteCliente });
    if (!v.ok) return v;
    var antes = { data: ag.data, ini: ag.ini, profissional: ag.profissional };
    var dur = duracaoTotal(db, ids);
    ag.servicos = ids.slice();
    ag.data = pedido.data;
    ag.ini = Number(pedido.ini);
    ag.fim = ag.ini + dur;
    ag.duracao = dur;
    ag.profissional = v.profissional;
    if (o.porDono) {
      ag.valor = valorTotal(db, ids);
      if (novo.cliente) ag.cliente = validarCliente(novo.cliente, { whatsObrigatorio: false }).cliente;
    }
    var mudou = antes.data !== ag.data || antes.ini !== ag.ini || antes.profissional !== ag.profissional;
    // Odontologia: o paciente que muda o horário de um atendimento "o consultório confirma" volta a aguardar
    if (mudou && !o.porDono && pedeConfirmacao(db, ids)) ag.status = 'pendente';
    ag.historico = lista(ag.historico).concat([{ em: marca(o), acao: mudou ? 'remarcado' : 'editado', por: o.porDono ? 'dono' : 'cliente', de: antes.data + ' ' + hhmm(antes.ini) }]);
    return { ok: true, agendamento: ag };
  }
  /** Pelo dono: concluído, não compareceu ou de volta a confirmado (um cancelado só volta se o horário continua livre). */
  function marcarStatus(db, id, status, o) {
    var ag = agendamento(db, id);
    if (!ag) return { ok: false, erros: ['Agendamento não encontrado.'] };
    if (STATUS.indexOf(status) < 0 || status === 'cancelado') return { ok: false, erros: ['Situação inválida.'] };
    // O pedido que aguarda o consultório: confirma ou recusa antes; depois do horário (não confirmado), registra o que houve
    if (ag.status === 'pendente' && minutosAte(o.agora, ag.data, ag.ini) > 0) return { ok: false, erros: ['Confirme ou recuse a solicitação antes.'] };
    if (ag.status === 'cancelado') {
      if (status !== 'confirmado') return { ok: false, erros: ['Reative o agendamento antes.'] };
      var p = profissional(db, ag.profissional);
      if (!p || !cabe(db, p, ag.data, ag.ini, ag.fim - ag.ini, ag.id)) return { ok: false, erros: ['O horário deste agendamento já foi ocupado.'] };
    }
    if ((status === 'concluido' || status === 'faltou') && ag.data > o.agora.data) return { ok: false, erros: ['Este agendamento é de um dia que ainda não chegou.'] };
    ag.status = status;
    ag.historico = lista(ag.historico).concat([{ em: marca(o), acao: status, por: 'dono' }]);
    return { ok: true, agendamento: ag };
  }
  /** Bloqueia um intervalo (de um profissional ou de todos). Não bloqueia por cima de agendamentos ativos. */
  function bloquear(db, b, o) {
    var ini = paraMin(b.ini), fim = paraMin(b.fim);
    if (!dataValida(b.data)) return { ok: false, erros: ['Escolha a data.'] };
    if (!(ini >= 0 && fim <= 1440 && ini < fim)) return { ok: false, erros: ['O fim precisa ser depois do início.'] };
    if (b.profissional && !profissional(db, b.profissional)) return { ok: false, erros: ['Profissional não encontrado.'] };
    var conflitos = lista(db.agendamentos).filter(function (a) {
      return a.data === b.data && vivo(a) && (!b.profissional || a.profissional === b.profissional) && ini < a.fim && fim > a.ini;
    });
    if (conflitos.length) {
      return { ok: false, conflitos: conflitos, erros: [conflitos.length === 1 ? 'Há 1 agendamento nesse intervalo: cancele ou remarque antes de bloquear.' : 'Há ' + conflitos.length + ' agendamentos nesse intervalo: cancele ou remarque antes de bloquear.'] };
    }
    var c = db.config || (db.config = {});
    if (!Array.isArray(c.bloqueios)) c.bloqueios = [];
    var novo = { id: novoId('bl', o && o.aleatorio), profissional: b.profissional || null, data: b.data, ini: ini, fim: fim, motivo: limpa(b.motivo, 80) };
    c.bloqueios.push(novo);
    return { ok: true, bloqueio: novo };
  }
  function desbloquear(db, id) {
    var c = cfg(db);
    var antes = lista(c.bloqueios).length;
    c.bloqueios = lista(c.bloqueios).filter(function (b) { return b.id !== id; });
    return { ok: c.bloqueios.length < antes };
  }
  /** Consulta pelo código e pelo WhatsApp (os dois precisam bater). */
  function buscar(db, codigo, whats) {
    var c = codigoLimpo(codigo), w = normalizarWhats(whats);
    if (c.length !== 6 || !w) return null;
    return lista(db.agendamentos).filter(function (a) { return a.codigo === c && normalizarWhats(a.cliente && a.cliente.whats) === w; })[0] || null;
  }

  // ─── Números do painel ──────────────────────────────────────────────────────
  var ativo = function (a) { return a.status !== 'cancelado'; };
  var ordem = function (a, b) { return a.data === b.data ? a.ini - b.ini : (a.data < b.data ? -1 : 1); };
  /** Horários livres de um dia para o atendimento mais comum (sem sobrepor), contando a partir de agora. */
  function livresNoDia(db, data, agora, profId) {
    var ativos = lista(db.servicos).filter(function (s) { return s.ativo !== false; });
    var contagem = {};
    ativos.forEach(function (s) { contagem[s.duracao] = (contagem[s.duracao] || 0) + 1; });
    var dur = Number(Object.keys(contagem).sort(function (a, b) { return contagem[b] - contagem[a] || a - b; })[0]) || 30;
    var passo = Math.max(5, Number(cfg(db).passoMin) || 15);
    var desde = data === agora.data ? agora.min : (data < agora.data ? 1440 : 0);
    var n = 0;
    lista(db.profissionais).forEach(function (p) {
      if (p.ativo === false || (profId && p.id !== profId)) return;
      janelas(db, p, data).forEach(function (j) {
        var t = j[0];
        while (t < desde) t += passo;
        while (t + dur <= j[1]) {
          if (cabe(db, p, data, t, dur)) { n++; t += dur; } else t += passo;
        }
      });
    });
    return n;
  }
  /**
   * Indicadores do painel para a data (padrão: hoje) e a semana dela.
   * o: { agora, data, profissional (filtro) }.
   */
  function resumo(db, o) {
    var data = o.data || o.agora.data;
    var seg = inicioDaSemana(data);
    var dom = somarDias(seg, 6);
    var meus = lista(db.agendamentos).filter(function (a) { return !o.profissional || a.profissional === o.profissional; });
    var doDia = meus.filter(function (a) { return a.data === data; }).sort(ordem);
    var daSemana = meus.filter(function (a) { return a.data >= seg && a.data <= dom; });
    var soma = function (l) {
      var ex = false;
      var v = l.reduce(function (s, a) { var x = valorNoPainel(db, a); if (x.exemplo) ex = true; return s + x.v; }, 0);
      return { v: Math.round(v * 100) / 100, exemplo: ex };
    };
    var previsto = soma(doDia.filter(function (a) { return a.status === 'confirmado' || a.status === 'concluido'; }));
    var recebido = soma(doDia.filter(function (a) { return a.status === 'concluido'; }));
    var previstoSemana = soma(daSemana.filter(function (a) { return a.status === 'confirmado' || a.status === 'concluido'; }));
    var recebidoSemana = soma(daSemana.filter(function (a) { return a.status === 'concluido'; }));
    var top = {};
    daSemana.filter(ativo).forEach(function (a) { a.servicos.forEach(function (id) { top[id] = (top[id] || 0) + 1; }); });
    var porDia = [];
    for (var d = seg; d <= dom; d = somarDias(d, 1)) {
      porDia.push({ data: d, total: meus.filter(function (a) { return a.data === d && ativo(a); }).length });
    }
    var agora = o.agora;
    var proximos = meus.filter(function (a) { return a.status === 'confirmado' && minutosAte(agora, a.data, a.ini) >= 0; }).sort(ordem);
    // Odontologia: as solicitações que ainda aguardam o consultório (de hoje em diante, antes do horário)
    var solicitacoes = meus.filter(function (a) { return a.status === 'pendente' && minutosAte(agora, a.data, a.ini) > 0; }).sort(ordem);
    return {
      data: data, semana: { ini: seg, fim: dom },
      hoje: doDia.filter(ativo).length,
      confirmados: doDia.filter(function (a) { return a.status === 'confirmado'; }).length,
      concluidos: doDia.filter(function (a) { return a.status === 'concluido'; }).length,
      cancelados: doDia.filter(function (a) { return a.status === 'cancelado'; }).length,
      faltas: doDia.filter(function (a) { return a.status === 'faltou'; }).length,
      livres: livresNoDia(db, data, agora, o.profissional),
      semanaTotal: daSemana.filter(ativo).length,
      semanaCancelados: daSemana.filter(function (a) { return a.status === 'cancelado'; }).length,
      previsto: previsto, recebido: recebido, previstoSemana: previstoSemana, recebidoSemana: recebidoSemana,
      top: Object.keys(top).map(function (id) { var s = servico(db, id); return { id: id, nome: s ? s.nome : 'Serviço removido', total: top[id] }; })
        .sort(function (a, b) { return b.total - a.total || (a.nome < b.nome ? -1 : 1); }).slice(0, 5),
      porDia: porDia, proximos: proximos.slice(0, 6), totalProximos: proximos.length, doDia: doDia,
      pendentes: doDia.filter(function (a) { return a.status === 'pendente'; }).length,
      solicitacoes: solicitacoes, semanaConcluidos: daSemana.filter(function (a) { return a.status === 'concluido'; }).length
    };
  }
  /** Clientes a partir dos agendamentos (nome + WhatsApp), com histórico. */
  function clientes(db) {
    var mapa = {};
    lista(db.agendamentos).forEach(function (a) {
      var nome = limpa(a.cliente && a.cliente.nome, 80);
      if (!nome || a.anonimizado) return;
      var chave = normalizarWhats(a.cliente.whats) || ('nome:' + nome.toLowerCase());
      var c = mapa[chave] || (mapa[chave] = { chave: chave, nome: nome, whats: normalizarWhats(a.cliente.whats), exemplo: a.origem === 'exemplo', agendamentos: [] });
      c.agendamentos.push(a);
    });
    return Object.keys(mapa).map(function (k) {
      var c = mapa[k];
      c.agendamentos.sort(ordem);
      var feitos = c.agendamentos.filter(function (a) { return a.status === 'concluido'; });
      c.visitas = feitos.length;
      c.ultima = feitos.length ? feitos[feitos.length - 1] : null;
      c.proximo = c.agendamentos.filter(vivo)[0] || null;
      c.faltas = c.agendamentos.filter(function (a) { return a.status === 'faltou'; }).length;
      return c;
    }).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
  }

  // ─── Cadastros do painel do dono (as mesmas regras no aparelho e no servidor) ─
  var DIAS_TXT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  var MAX = { profissionais: 40, servicos: 80, feriados: 400, especiais: 400, bloqueios: 2000, ferias: 20 };
  var letrasDe = function (s) { return (String(s || '').match(/[A-Za-zÀ-ÿ]/g) || []).length; };
  /** Marcação de formulário: true, 1, '1', 'true' ou 'on'. */
  var simNao = function (v) { return v === true || v === 1 || v === '1' || v === 'true' || v === 'on'; };
  var unicos = function (l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }); };
  var texto = function (v) { return v === null || v === undefined ? '' : String(v).trim(); };
  function iniciais(nome) {
    var p = String(nome || '').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return '?';
    return (p[0].charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  /** Odontologia: o nome sem o título da frente, para as iniciais ("Dra. Helena Prado" → "Helena Prado"). */
  function semTitulo(nome) {
    var s = String(nome || '').trim();
    return s.replace(/^(dra?|doutora?)\.?\s+/i, '') || s;
  }
  /** "R$ 45,90", "45,9", "45" → 45.9 (vazio → null). */
  function lerValor(txt) {
    var s = String(txt == null ? '' : txt).replace(/[^\d,.]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var v = Number(s);
    return isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  }
  var horaValida = function (m) { return isFinite(m) && m >= 0 && m <= 1440; };

  /**
   * Cadastra ou edita um profissional. d: { id (vazio = novo), nome, especialidades (texto com vírgulas ou lista),
   * cor (1 a 6), servicos (serviços simples que faz; os combos valem para quem faz tudo o que incluem),
   * proprio (horário diferente do da barbearia) com entra e sai, almocoIni e almocoFim, folgas (dias da semana),
   * feriasRemover (posições), feriasIni e feriasFim, ativo }.
   */
  function salvarProfissional(db, d, o) {
    d = d || {}; o = o || {};
    var p = d.id ? profissional(db, d.id) : null;
    if (d.id && !p) return { ok: false, erros: ['Profissional não encontrado.'] };
    var erros = [];
    var nome = limpa(d.nome, 40);
    if (letrasDe(nome) < 2) erros.push('Informe o nome do profissional.');
    // Consultório: o CRO do dentista (opcional; o site oficial mostra ao lado do nome)
    var cro = od(db) ? croDe(d.cro) : '';
    if (cro === null) erros.push('Confira o CRO: a sigla do estado e o número, como SP 12345.');
    var proprio = simNao(d.proprio);
    var ent = paraMin(d.entra), sai = paraMin(d.sai);
    if (proprio && !(ent >= 0 && sai > ent && sai <= 1440)) erros.push('Confira o horário: a saída precisa ser depois da entrada.');
    var ai = texto(d.almocoIni), af = texto(d.almocoFim);
    if ((ai || af) && !(paraMin(af) > paraMin(ai) && horaValida(paraMin(ai)) && horaValida(paraMin(af)))) erros.push('Confira o intervalo: o fim precisa ser depois do início.');
    var fi = texto(d.feriasIni), ff = texto(d.feriasFim);
    if ((fi || ff) && !(dataValida(fi) && dataValida(ff) && ff >= fi)) erros.push('Confira as férias: informe o primeiro e o último dia.');
    var servicosP = unicos(lista(d.servicos).map(String)).filter(function (id) { var s = servico(db, id); return s && !lista(s.itens).length; });
    if (!servicosP.length) erros.push(tx(db, 'Marque pelo menos um serviço.', 'Marque pelo menos um atendimento.'));
    if (!p && lista(db.profissionais).length >= MAX.profissionais) erros.push('Limite de ' + MAX.profissionais + ' profissionais.');
    if (erros.length) return { ok: false, erros: erros };
    var novo = !p;
    if (novo) {
      p = { id: novoId('p', o.aleatorio), exemplo: false, descricao: '' };
      if (!Array.isArray(db.profissionais)) db.profissionais = [];
      db.profissionais.push(p);
    }
    if (p.nome !== nome) p.exemplo = false; // com o nome de alguém da equipe, deixa de ser fictício
    p.nome = nome;
    p.iniciais = iniciais(od(db) ? semTitulo(nome) : nome).charAt(0);
    if (od(db)) p.cro = cro;
    p.especialidades = (Array.isArray(d.especialidades) ? d.especialidades : String(d.especialidades || '').split(','))
      .map(function (x) { return limpa(x, 80); }).filter(Boolean).slice(0, 4);
    p.cor = Math.max(1, Math.min(6, Math.round(Number(d.cor)) || 1));
    // Mantém os combos que ele já fazia por conta própria; os serviços simples vêm das marcações
    var combos = lista(p.servicos).filter(function (sid) { var s = servico(db, sid); return s && lista(s.itens).length; });
    p.servicos = servicosP.concat(combos);
    p.horarios = null;
    if (proprio) { p.horarios = {}; for (var k = 0; k < 7; k++) p.horarios[k] = [[ent, sai]]; }
    p.intervalos = ai && af ? [{ dias: [], ini: paraMin(ai), fim: paraMin(af), nome: 'Almoço' }] : [];
    p.folgas = unicos(lista(d.folgas).map(Number).filter(function (n) { return n >= 0 && n <= 6 && Math.round(n) === n; }));
    var remover = lista(d.feriasRemover).map(Number);
    p.ferias = lista(p.ferias).filter(function (x, i) { return remover.indexOf(i) < 0; });
    if (fi && ff) p.ferias.push({ ini: fi, fim: ff });
    p.ferias = p.ferias.slice(-MAX.ferias);
    p.ativo = simNao(d.ativo);
    var futuros = o.agora ? lista(db.agendamentos).filter(function (x) { return x.profissional === p.id && vivo(x) && minutosAte(o.agora, x.data, x.ini) >= 0; }).length : 0;
    return {
      ok: true, novo: novo, profissional: p,
      aviso: !p.ativo && futuros ? p.nome + ' tem ' + plural(futuros, 'agendamento futuro', 'agendamentos futuros') + ': eles continuam na agenda. Remarque ou cancele.' : ''
    };
  }

  /**
   * Cadastra ou edita um serviço ou combo. d: { id (vazio = novo), combo (só no novo; no existente vale o que ele é),
   * nome, descricao, categoria, duracao (min), preco (texto como "45,00"; vazio = definido pela barbearia),
   * itens (combo: serviços simples incluídos), profs (serviço simples: quem faz), ativo }.
   */
  function salvarServico(db, d, o) {
    d = d || {}; o = o || {};
    var s = d.id ? servico(db, d.id) : null;
    if (d.id && !s) return { ok: false, erros: ['Serviço não encontrado.'] };
    var ehCombo = s ? lista(s.itens).length > 0 : simNao(d.combo);
    var erros = [];
    var nome = limpa(d.nome, 60);
    if (nome.length < 2) erros.push(tx(db, 'Informe o nome do serviço.', 'Informe o nome do atendimento.'));
    var precoTxt = texto(d.preco);
    var preco = precoTxt ? lerValor(precoTxt) : null;
    if (precoTxt && (preco === null || preco > 100000)) erros.push('Confira o preço: use só números, como 45,00.');
    var itens = ehCombo ? unicos(lista(d.itens).map(String)).filter(function (id) { var x = servico(db, id); return x && !lista(x.itens).length && !(s && id === s.id); }) : [];
    if (ehCombo && itens.length < 2) erros.push('Marque pelo menos dois serviços para o combo.');
    var duracao = Math.round(Number(d.duracao)) || 30;
    if (!(duracao >= 5 && duracao <= 480)) erros.push('Confira a duração: de 5 minutos a 8 horas.');
    if (!s && lista(db.servicos).length >= MAX.servicos) erros.push('Limite de ' + MAX.servicos + tx(db, ' serviços.', ' atendimentos.'));
    if (erros.length) return { ok: false, erros: erros };
    var novo = !s;
    if (novo) {
      var n = lista(db.servicos).length + 1;
      while (servico(db, 's' + n)) n++;
      s = { id: 's' + n, exemplo: false, origem: 'painel', icone: tx(db, 'tesoura', 'dente'), precoExemplo: null };
      if (!Array.isArray(db.servicos)) db.servicos = [];
      db.servicos.push(s);
    }
    s.exemplo = false; // o dono conferiu e salvou: deixa de ser exemplo
    if (s.revisar) s.revisar = false; // versão oficial: o serviço que veio do site foi revisado
    s.nome = nome;
    s.descricao = limpa(d.descricao, 160);
    s.categoria = limpa(d.categoria, 30) || (ehCombo ? 'Combos' : 'Serviços');
    s.duracao = duracao;
    s.preco = preco;
    s.itens = itens;
    s.ativo = simNao(d.ativo);
    // Odontologia: um atendimento por consulta, sem preço e sem combo; cada um diz se é confirmado na hora ou pelo consultório
    if (od(db)) {
      s.preco = null;
      s.itens = [];
      s.confirmacao = d.confirmacao === 'consultorio' ? 'consultorio' : 'automatica';
    }
    if (!ehCombo) {
      var quem = lista(d.profs).map(String);
      lista(db.profissionais).forEach(function (p) {
        var tem = lista(p.servicos).indexOf(s.id) >= 0;
        var quer = quem.indexOf(p.id) >= 0;
        if (quer && !tem) p.servicos = lista(p.servicos).concat([s.id]);
        if (!quer && tem) p.servicos = p.servicos.filter(function (x) { return x !== s.id; });
      });
    }
    return { ok: true, novo: novo, servico: s };
  }

  var REGRAS = { intervaloMin: [0, 240], passoMin: [0, 240], antecedenciaMin: [0, 10080], horizonteDias: [0, 366], cancelamentoHoras: [0, 168] };
  /**
   * Horário de cada dia e regras do agendamento online. d: { dias: { 0..6: { aberto, abre, fecha, pausaIni, pausaFim } },
   * intervaloMin, passoMin, antecedenciaMin, horizonteDias, cancelamentoHoras, multiplos, clienteCancela?, clienteRemarca? }.
   */
  function salvarFuncionamento(db, d) {
    d = d || {};
    var erros = [];
    var func = {};
    var dias = d.dias || {};
    for (var k = 0; k < 7; k++) {
      var x = dias[k] || dias[String(k)] || {};
      if (!simNao(x.aberto)) { func[k] = []; continue; }
      var a = paraMin(x.abre), fe = paraMin(x.fecha);
      if (!(a >= 0 && fe > a && fe <= 1440)) { erros.push(DIAS_TXT[k] + ': o horário de fechar precisa ser depois do de abrir.'); continue; }
      var faixas = [[a, fe]];
      var pi = texto(x.pausaIni), pf = texto(x.pausaFim);
      if (pi || pf) {
        var y1 = paraMin(pi), y2 = paraMin(pf);
        if (!(y1 > a && y2 > y1 && y2 < fe)) { erros.push(DIAS_TXT[k] + ': a pausa precisa ficar dentro do horário.'); continue; }
        faixas = subtrair(faixas, [y1, y2]);
      }
      func[k] = faixas;
    }
    if (!Object.keys(func).some(function (kk) { return func[kk].length; })) erros.push('Marque pelo menos um dia aberto.');
    if (erros.length) return { ok: false, erros: erros };
    var c = db.config || (db.config = {});
    c.funcionamento = func;
    Object.keys(REGRAS).forEach(function (kk) { c[kk] = Math.max(REGRAS[kk][0], Math.min(REGRAS[kk][1], Math.round(Number(d[kk]) || 0))); });
    c.multiplos = simNao(d.multiplos);
    if (d.clienteCancela !== undefined) c.clienteCancela = simNao(d.clienteCancela);
    if (d.clienteRemarca !== undefined) c.clienteRemarca = simNao(d.clienteRemarca);
    if (c.horarioConfirmado === false) c.horarioConfirmado = true; // versão oficial: o dono conferiu o horário
    if (db.exemplo) db.exemplo.horario = false;
    return { ok: true };
  }

  function dataDaqui(data, o) { return dataValida(data) && !(o && o.agora && data < o.agora.data); }
  /** Feriado da barbearia (fecha o dia). d: { data, nome }. Avisa se já há agendamentos no dia. */
  function salvarFeriado(db, d, o) {
    d = d || {};
    var data = texto(d.data), nome = limpa(d.nome, 50);
    if (!dataDaqui(data, o)) return { ok: false, erros: ['Escolha uma data a partir de hoje.'] };
    if (nome.length < 2) return { ok: false, erros: ['Dê um nome para o feriado.'] };
    var c = db.config || (db.config = {});
    if (lista(c.feriados).length >= MAX.feriados && !feriadoDe(db, data)) return { ok: false, erros: ['Limite de feriados cadastrados.'] };
    c.feriados = lista(c.feriados).filter(function (x) { return x.data !== data; }).concat([{ data: data, nome: nome }]);
    var futuros = lista(db.agendamentos).filter(function (x) { return x.data === data && vivo(x); }).length;
    return { ok: true, aviso: futuros ? 'Já existem ' + plural(futuros, 'agendamento', 'agendamentos') + ' nesse dia: eles continuam na agenda. Remarque ou cancele.' : '' };
  }
  function removerFeriado(db, d) {
    var c = db.config || (db.config = {});
    c.feriados = lista(c.feriados).filter(function (x) { return x.data !== texto(d && d.data); });
    return { ok: true };
  }
  /** Dia com horário diferente (ou fechado). d: { data, nome, fechado, abre, fecha }. */
  function salvarEspecial(db, d, o) {
    d = d || {};
    var data = texto(d.data);
    if (!dataDaqui(data, o)) return { ok: false, erros: ['Escolha uma data a partir de hoje.'] };
    var fechado = simNao(d.fechado);
    var a = paraMin(d.abre), fe = paraMin(d.fecha);
    if (!fechado && !(a >= 0 && fe > a && fe <= 1440)) return { ok: false, erros: ['Informe o horário do dia (ou marque "fechado o dia todo").'] };
    var c = db.config || (db.config = {});
    if (lista(c.especiais).length >= MAX.especiais && !especialDe(db, data)) return { ok: false, erros: ['Limite de datas especiais cadastradas.'] };
    c.especiais = lista(c.especiais).filter(function (x) { return x.data !== data; })
      .concat([{ data: data, nome: limpa(d.nome, 50) || (fechado ? 'Fechado' : 'Horário especial'), faixas: fechado ? [] : [[a, fe]] }]);
    return { ok: true };
  }
  function removerEspecial(db, d) {
    var c = db.config || (db.config = {});
    c.especiais = lista(c.especiais).filter(function (x) { return x.data !== texto(d && d.data); });
    return { ok: true };
  }
  /** Bloqueio pelo painel: não aceita dia que já passou. */
  function bloquearPeloPainel(db, d, o) {
    d = d || {};
    if (dataValida(d.data) && o && o.agora && d.data < o.agora.data) return { ok: false, erros: ['Essa data já passou.'] };
    if (lista(cfg(db).bloqueios).length >= MAX.bloqueios) return { ok: false, erros: ['Limite de horários bloqueados: remova os antigos.'] };
    return bloquear(db, { profissional: d.profissional || null, data: d.data, ini: d.ini, fim: d.fim, motivo: d.motivo }, o);
  }
  /**
   * Apaga os dados pessoais de um cliente (pedido do cliente, LGPD): nome, WhatsApp e observação de todos os
   * agendamentos dele. A agenda continua com os horários, como "Cliente removido".
   */
  function excluirCliente(db, d, o) {
    var chave = texto(d && d.chave);
    var doCliente = lista(db.agendamentos).filter(function (a) {
      if (!a.cliente || a.anonimizado) return false;
      var w = normalizarWhats(a.cliente.whats);
      return chave && (w ? w === chave : 'nome:' + limpa(a.cliente.nome, 80).toLowerCase() === chave);
    });
    if (!doCliente.length) return { ok: false, erros: ['Cliente não encontrado.'] };
    doCliente.forEach(function (a) {
      a.cliente = { nome: tx(db, 'Cliente removido', 'Paciente removido'), whats: '', obs: '' };
      a.anonimizado = true;
      a.historico = lista(a.historico).map(function (h) { var x = mais(h, {}); delete x.motivo; return x; })
        .concat([{ em: marca(o || {}), acao: 'dados-removidos', por: 'dono' }]);
    });
    return { ok: true, total: doCliente.length };
  }

  /** O que falta para abrir a agenda para os clientes (versão oficial). */
  function pendencias(db) {
    var servs = lista(db.servicos).filter(function (s) { return s.ativo !== false && !s.revisar && Number(s.duracao) > 0; });
    var profs = lista(db.profissionais).filter(function (p) { return p.ativo !== false && servs.some(function (s) { return faz(p, s); }); });
    var c = cfg(db);
    var aberto = [0, 1, 2, 3, 4, 5, 6].some(function (k) { return normalizar((c.funcionamento || {})[k]).length; });
    return [
      { id: 'servicos', ok: servs.length > 0, texto: tx(db, 'Revise os serviços: confira a duração e o preço e deixe pelo menos um ativo.', 'Revise os atendimentos: confira a duração e o tipo de confirmação e deixe pelo menos um ativo.') },
      { id: 'profissionais', ok: profs.length > 0, texto: tx(db, 'Cadastre pelo menos um profissional ativo que faça um desses serviços.', 'Cadastre pelo menos um profissional ativo que faça um desses atendimentos.') },
      { id: 'horario', ok: aberto && c.horarioConfirmado !== false, texto: 'Confira o horário de funcionamento e salve.' }
    ];
  }

  /** Odontologia: o consultório confirma a solicitação que aguardava (antes do horário). */
  function confirmarPedido(db, d, o) {
    var ag = agendamento(db, d && d.id);
    if (!ag) return { ok: false, erros: ['Agendamento não encontrado.'] };
    if (ag.status !== 'pendente') return { ok: false, erros: [ag.status === 'confirmado' ? 'Este agendamento já está confirmado.' : 'Esta solicitação não está mais aguardando confirmação.'] };
    if (minutosAte(o.agora, ag.data, ag.ini) <= 0) return { ok: false, erros: ['O horário desta solicitação já passou.'] };
    ag.status = 'confirmado';
    ag.confirmadoEm = marca(o);
    ag.historico = lista(ag.historico).concat([{ em: marca(o), acao: 'confirmacao', por: 'dono' }]);
    return { ok: true, agendamento: ag };
  }
  /** Odontologia: o consultório recusa a solicitação (o horário fica livre). d: { id, motivo }. */
  function recusarPedido(db, d, o) {
    var ag = agendamento(db, d && d.id);
    if (!ag) return { ok: false, erros: ['Agendamento não encontrado.'] };
    if (ag.status !== 'pendente') return { ok: false, erros: ['Esta solicitação não está mais aguardando confirmação.'] };
    ag.status = 'cancelado';
    ag.recusado = true;
    ag.canceladoEm = marca(o);
    ag.historico = lista(ag.historico).concat([{ em: marca(o), acao: 'recusado', por: 'dono', motivo: limpa(d.motivo, 140) }]);
    return { ok: true, agendamento: ag };
  }

  /**
   * Uma ação sobre a agenda, a mesma no aparelho (demonstração) e no servidor (versão oficial).
   * o: { agora, porDono, origem, aleatorio, instante, limiteCliente }. Devolve { ok, erros, ... }.
   * Só a barbearia (porDono) muda cadastro, funcionamento e situação dos agendamentos.
   */
  var ACOES = {
    agendar: function (db, d, o) { return reservar(db, d, o); },
    remarcar: function (db, d, o) { return reagendar(db, d.id, d, o); },
    cancelar: function (db, d, o) { return cancelar(db, d.id, mais(o, { motivo: d.motivo })); },
    status: function (db, d, o) { return marcarStatus(db, d.id, d.status, o); },
    bloquear: bloquearPeloPainel,
    desbloquear: function (db, d) { return desbloquear(db, d.id); },
    profissional: salvarProfissional,
    servico: salvarServico,
    funcionamento: salvarFuncionamento,
    feriado: salvarFeriado,
    'feriado-remover': removerFeriado,
    especial: salvarEspecial,
    'especial-remover': removerEspecial,
    'cliente-excluir': excluirCliente,
    confirmar: confirmarPedido,
    recusar: recusarPedido
  };
  var DO_CLIENTE = ['agendar', 'remarcar', 'cancelar'];
  function executar(db, acao, dados, o) {
    o = o || {};
    if (!Object.prototype.hasOwnProperty.call(ACOES, acao)) return { ok: false, erros: ['Ação desconhecida.'] };
    if (!o.porDono && DO_CLIENTE.indexOf(acao) < 0) return { ok: false, erros: [tx(db, 'Só a barbearia pode fazer isso.', 'Só o consultório pode fazer isso.')] };
    if (!o.agora) o = mais(o, { agora: agoraNoFuso(cfg(db).fuso) });
    var r = ACOES[acao](db, dados && typeof dados === 'object' ? dados : {}, o);
    return r || { ok: false, erros: ['Não foi possível salvar.'] };
  }

  return {
    DIAS: DIAS, DIAS_CURTOS: DIAS_CURTOS, MESES: MESES, STATUS: STATUS, STATUS_TXT: STATUS_TXT, FUSOS: FUSOS,
    pad: pad, utc: utc, dataValida: dataValida, somarDias: somarDias, diasEntre: diasEntre, diaDaSemana: diaDaSemana, inicioDaSemana: inicioDaSemana,
    paraMin: paraMin, hhmm: hhmm, textoDuracao: textoDuracao, textoData: textoData, dataCurta: dataCurta, moeda: moeda,
    fusoDaUF: fusoDaUF, UFS: UFS, croDe: croDe, agoraNoFuso: agoraNoFuso, minutosAte: minutosAte, pascoa: pascoa, feriadosNacionais: feriadosNacionais,
    normalizar: normalizar, interseccao: interseccao, subtrair: subtrair,
    servico: servico, profissional: profissional, agendamento: agendamento, servicosDe: servicosDe, duracaoTotal: duracaoTotal,
    valorTotal: valorTotal, valorNoPainel: valorNoPainel, faz: faz, profissionaisAptos: profissionaisAptos,
    feriadoDe: feriadoDe, especialDe: especialDe, faixasDaBarbearia: faixasDaBarbearia, janelas: janelas, ocupacoes: ocupacoes, cabe: cabe,
    limites: limites, grade: grade, horariosLivres: horariosLivres, situacaoDoDia: situacaoDoDia, diasDoMes: diasDoMes, primeiroDiaLivre: primeiroDiaLivre,
    normalizarWhats: normalizarWhats, whatsValido: whatsValido, formatarWhats: formatarWhats, validarCliente: validarCliente,
    validar: validar, reservar: reservar, podeAlterar: podeAlterar, cancelar: cancelar, reagendar: reagendar, marcarStatus: marcarStatus,
    bloquear: bloquear, desbloquear: desbloquear, buscar: buscar, codigoTexto: codigoTexto, novoCodigo: novoCodigo, novoId: novoId,
    livresNoDia: livresNoDia, resumo: resumo, clientes: clientes,
    DIAS_TXT: DIAS_TXT, ACOES: Object.keys(ACOES), plural: plural, iniciais: iniciais, semTitulo: semTitulo, lerValor: lerValor, futurosDoCliente: futurosDoCliente,
    salvarProfissional: salvarProfissional, salvarServico: salvarServico, salvarFuncionamento: salvarFuncionamento,
    salvarFeriado: salvarFeriado, removerFeriado: removerFeriado, salvarEspecial: salvarEspecial, removerEspecial: removerEspecial,
    excluirCliente: excluirCliente, pendencias: pendencias, executar: executar,
    situacaoVisivel: situacaoVisivel, vivo: vivo, pedeConfirmacao: pedeConfirmacao, confirmarPedido: confirmarPedido, recusarPedido: recusarPedido
  };
});
