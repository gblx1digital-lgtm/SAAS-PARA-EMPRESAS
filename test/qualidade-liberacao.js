/**
 * Testes do padrão de qualidade novo (src/site/revisao.js: portao e statusFinal; src/previa.js: status e liberacao),
 * sem servidor, sem IA e sem WhatsApp (o envio automático de ponta a ponta está em test/autosend.js):
 * - cada uma das 9 condições da liberação bloqueia sozinha, com o motivo;
 * - a média é a exata das 10 notas (9,4 não vira 9,5);
 * - um teste secundário que falha não bloqueia pela condição dos testes (a nota de funcionalidades fica com teto 9);
 *   um essencial bloqueia;
 * - o que a conferência não verificou conta como falha: um site feito antes do padrão novo não sai sozinho;
 * - status: "Reprovado" com erro crítico, "Aprovado" só passando em tudo e, no resto, "Aguardando revisão manual";
 *   montando, pela etapa.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.ANTHROPIC_API_KEY = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'qualidade-liberacao-'));
for (const k of Object.keys(process.env)) if (k.startsWith('RAILWAY_')) delete process.env[k];

const revisao = require('../src/site/revisao');
const previa = require('../src/previa');

let ok = 0;
let falhas = 0;
function check(nome, cond, extra = '') {
  if (cond) { ok++; console.log(`OK   ${nome}`); } else { falhas++; console.log(`FALHA ${nome}${extra !== '' ? ` → ${extra}` : ''}`); }
}
const copia = (o) => JSON.parse(JSON.stringify(o));
const mostra = (lib) => JSON.stringify(lib && { ok: lib.ok, falhas: lib.falhas.map(f => `${f.id}: ${f.motivo}`) });

// ─── Um site que passa em tudo (como a conferência nova e a revisão guardam) ──────────────────────────────
const notas = (v, outras = {}) => Object.fromEntries(revisao.IDS.map(id => [id, { nota: id in outras ? outras[id] : v }]));
const qualidade = (v = 10, outras = {}) => ({ completa: true, notas: notas(v, outras) });
const TESTES = [
  ...['menu', 'links do menu', 'botão principal', 'agendamento', 'formulário'].flatMap(nome => [390, 1440].map(largura => ({ nome, largura, essencial: true, ok: true }))),
  { nome: 'mapa', largura: 390, essencial: false, ok: true },
  { nome: 'carrossel', largura: 1440, essencial: false, ok: true, naoSeAplica: true }
];
const CONF = {
  disponivel: true, ok: true, erros: [], avisos: [], telas: [360, 390, 430, 768, 1440], testes: TESTES,
  demonstracao: { ok: true, falta: [] }, textos: { suspeitos: [], nome: { vezes: 2 }, cidade: { vezes: 2 } }
};
const DADOS = { qualidade: qualidade(10), conferencia: CONF, validadaEm: '2026-12-01T10:00:00.000Z', linkErro: '', situacao: 'publicada', parecido: false };
const com = (mudar) => { const d = copia(DADOS); mudar(d); return d; };

let lib = revisao.portao(DADOS);
check('passa em tudo: liberado, com as 9 condições na ordem', lib.ok && lib.falhas.length === 0 && lib.itens.map(i => i.id).join() === 'media,minima,testes,telas,link,erros,inventado,demonstracao,parecido' &&
  lib.itens.every(i => i.ok && i.nome && i.motivo === ''), mostra(lib));
check('passa em tudo: status "Aprovado"', revisao.statusFinal('publicada', lib) === 'aprovado' && revisao.STATUS.aprovado === 'Aprovado');
check('os 7 status', Object.values(revisao.STATUS).join('|') === 'Aguardando criação|Em desenvolvimento|Em avaliação|Em correção automática|Aprovado|Aguardando revisão manual|Reprovado');

// ─── Cada condição bloqueia sozinha ──────────────────────────────────────────────────────────────────────
const sozinha = (nome, id, mudar, motivo) => {
  const l = revisao.portao(com(mudar));
  check(`bloqueia sozinha: ${nome}`, !l.ok && l.falhas.map(f => f.id).join() === id && motivo.test(l.falhas[0].motivo), mostra(l));
  return l;
};
// 1. Média abaixo de 9,5 com tudo 9 ou mais (5 critérios com 9 e 5 com 10: média 9,5 passa; 6 com 9: 9,4 não passa)
const cinco = Object.fromEntries(revisao.IDS.slice(0, 5).map(id => [id, 9]));
const seis = Object.fromEntries(revisao.IDS.slice(0, 6).map(id => [id, 9]));
check('média: exatamente 9,5 (cinco 9 e cinco 10) passa', revisao.portao(com(d => { d.qualidade = qualidade(10, cinco); })).ok);
sozinha('média 9,4 (seis 9 e quatro 10), sem arredondar para 9,5', 'media', d => { d.qualidade = qualidade(10, seis); }, /^Média 9,4 \(precisa de 9,5\)\.$/);
sozinha('média 9 (9 em tudo, o "publicado" de antes)', 'media', d => { d.qualidade = qualidade(9); }, /^Média 9 \(precisa de 9,5\)\.$/);
// 2. Um critério abaixo de 9 com média alta (nove 10 e um 8: média 9,8)
sozinha('um critério com 8 e média 9,8', 'minima', d => { d.qualidade = qualidade(10, { textos: 8 }); }, /^Abaixo de 9: Textos \(8\)\.$/);
// 3. Testes de uso: um essencial que falha
sozinha('um teste essencial que falhou (com a largura e o detalhe)', 'testes', d => { d.conferencia.testes[2] = { nome: 'botão principal', largura: 390, essencial: true, ok: false, detalhe: 'não leva a lugar nenhum' }; },
  /^Falhou: botão principal \(390 px\): não leva a lugar nenhum\.$/);
sozinha('os testes de uso não rodaram (conferência de antes)', 'testes', d => { delete d.conferencia.testes; }, /ainda não rodaram/);
sozinha('nenhum teste de uso rodou', 'testes', d => { d.conferencia.testes = []; }, /Nenhum teste de uso rodou/);
// Um secundário que falha não bloqueia pela condição dos testes (funcionalidades fica com teto 9 na nota)
lib = revisao.portao(com(d => { d.conferencia.testes[10] = { nome: 'mapa', largura: 390, essencial: false, ok: false, detalhe: 'o mapa não carregou' }; }));
check('teste secundário que falhou: não bloqueia pela condição dos testes', lib.ok, mostra(lib));
lib = revisao.portao(com(d => { d.conferencia.testes[10] = { nome: 'mapa', largura: 390, essencial: false, ok: false }; d.qualidade = qualidade(10, { funcionalidades: 8 }); }));
check('dois secundários (funcionalidades 8): bloqueia pela nota', !lib.ok && lib.falhas.map(f => f.id).join() === 'minima', mostra(lib));
// 4. As 5 larguras
sozinha('faltou o celular de 430 px', 'telas', d => { d.conferencia.telas = [360, 390, 768, 1440]; }, /^Não verificado em 430 px\.$/);
sozinha('conferência de antes (só 360, 768 e 1440)', 'telas', d => { delete d.conferencia.telas; d.conferencia.medidas = { 360: {}, 768: {}, 1440: {} }; }, /^Não verificado em 390, 430 px\.$/);
// 5. Link
sozinha('link não validado', 'link', d => { d.validadaEm = null; }, /ainda não foi validado/);
sozinha('link fora do ar', 'link', d => { d.validadaEm = null; d.linkErro = 'a página não abriu (502)'; }, /O link público não abriu: a página não abriu \(502\)/);
// 6. Erro crítico
lib = revisao.portao(com(d => { d.conferencia.ok = false; d.conferencia.erros = ['O formulário não envia.']; }));
check('bloqueia sozinha: erro crítico na conferência (com o erro)', !lib.ok && lib.falhas.map(f => f.id).join() === 'erros' && /O formulário não envia/.test(lib.falhas[0].motivo), mostra(lib));
// 7. Informação comercial inventada: pela avaliação ou pelo texto da página montada
sozinha('afirmação que não está na ficha (texto da página)', 'inventado', d => { d.conferencia.textos.suspeitos = ['Mais de 5.000 pacientes atendidos']; }, /^Possível informação inventada: Mais de 5\.000 pacientes atendidos\.$/);
sozinha('informação inventada apontada pela avaliação', 'inventado', d => { d.qualidade.inventado = ['Especialista em implantes']; }, /Especialista em implantes/);
sozinha('a verificação de informação inventada não rodou', 'inventado', d => { delete d.conferencia.textos; }, /ainda não rodou/);
// 8. Demonstração identificada
sozinha('sem o selo "Imagem ilustrativa" numa foto do banco', 'demonstracao', d => { d.conferencia.demonstracao = { ok: false, falta: ['o selo "Imagem ilustrativa" em 1 foto do banco de imagens'] }; }, /Imagem ilustrativa/);
sozinha('a demonstração não foi conferida', 'demonstracao', d => { delete d.conferencia.demonstracao; }, /ainda não foi conferida/);
// 9. Parecido demais
sozinha('parecido demais com um site anterior', 'parecido', d => { d.parecido = true; }, /parecido demais/);
// Sem conferência nenhuma: tudo o que ela verifica falha
lib = revisao.portao(com(d => { d.conferencia = null; }));
check('sem conferência no navegador: testes, telas, erros, inventado e demonstração falham', !lib.ok && lib.falhas.map(f => f.id).join() === 'testes,telas,erros,inventado,demonstracao', mostra(lib));
// Sem as 10 notas (a revisão falhou)
lib = revisao.portao(com(d => { d.qualidade = { completa: false, notas: notas(10, { impacto: null }) }; }));
check('sem as 10 notas: média e mínima falham', !lib.ok && lib.falhas.map(f => f.id).join() === 'media,minima' && /ainda não tem as 10 notas/.test(lib.falhas[0].motivo), mostra(lib));

// ─── Status ──────────────────────────────────────────────────────────────────────────────────────────────
check('status: com erro técnico é "Reprovado" (mesmo com a nota alta)', revisao.statusFinal('com_erro', revisao.portao(DADOS)) === 'reprovado');
check('status: abaixo do padrão é "Aguardando revisão manual"', revisao.statusFinal('abaixo_do_padrao', revisao.portao(com(d => { d.qualidade = qualidade(10, { impacto: 7 }); }))) === 'revisao_manual');
check('status: publicado com 9 em tudo é "Aguardando revisão manual"', revisao.statusFinal('publicada', revisao.portao(com(d => { d.qualidade = qualidade(9); }))) === 'revisao_manual');

// O status do site guardado (src/previa.js)
const iso = (d) => new Date(Date.now() + d * 86400000).toISOString();
const lead = (extra = {}, previaExtra = {}) => ({
  id: `emp-${Math.random().toString(36).slice(2, 8)}`, name: 'Clínica Teste', segment: 'odontologia', status: 'novo',
  previa: { versao: 2, slug: 'clinica-teste-abc123', projeto: { direcao: {}, secoes: [] }, situacao: 'publicada', validadaEm: DADOS.validadaEm, criadaEm: iso(-1), expiraEm: iso(20),
    qualidade: { ...qualidade(10), media: 10, minima: 10, abaixo: [] }, conferencia: copia(CONF), historico: [], ...previaExtra },
  ...extra
});
let l = lead();
check('prévia: o site que passa em tudo fica "Aprovado"', previa.status(l) === 'aprovado' && previa.liberacao(l).ok && /^Aprovado: passou em todas as condições/.test(previa.textoLiberacao(l)), mostra(previa.liberacao(l)));
l = lead({}, { qualidade: { ...qualidade(9), media: 9, minima: 9, abaixo: [] } });
check('prévia: 9 em tudo fica "Aguardando revisão manual", com o motivo no histórico', previa.status(l) === 'revisao_manual' && /^Aguardando revisão manual\. Média 9 \(precisa de 9,5\)\.$/.test(previa.textoLiberacao(l)), previa.textoLiberacao(l));
// Sites já feitos: sem as evidências novas, nenhum vira "Aprovado" (ficam em revisão manual)
l = lead({}, { conferencia: { disponivel: true, ok: true, erros: [], avisos: [], medidas: { 360: {}, 768: {}, 1440: {} } } });
check('prévia: site feito antes do padrão novo (nota 10, sem as evidências) fica "Aguardando revisão manual"', previa.status(l) === 'revisao_manual' &&
  previa.liberacao(l).falhas.map(f => f.id).join() === 'testes,telas,inventado,demonstracao', mostra(previa.liberacao(l)));
l = lead({}, { situacao: 'com_erro' });
check('prévia: com erro fica "Reprovado"', previa.status(l) === 'reprovado' && previa.info(l).statusTexto === 'Reprovado');
l = lead({}, { versao: undefined });
check('prévia: site do modelo antigo fica "Aguardando revisão manual" (sem liberação)', previa.status(l) === 'revisao_manual' && previa.liberacao(l) === null);
check('prévia: sem site, "Aguardando criação"', previa.status({ id: 'emp-x', name: 'X', segment: 'pizzaria' }) === 'aguardando_criacao' && previa.info({ id: 'emp-x', name: 'X', segment: 'pizzaria' }).statusTexto === 'Aguardando criação');
l = lead({}, { situacao: 'montando' });
check('prévia: refazendo (situação "montando"), "Em desenvolvimento"', previa.status(l) === 'em_desenvolvimento' && previa.liberacao(l) === null);
l = lead({}, { parecidaCom: undefined });
const info = previa.info(l);
check('prévia: a ficha leva o status, a liberação e a meta', info.status === 'aprovado' && info.statusTexto === 'Aprovado' && info.liberacao.ok && info.metaMedia === 9.5, JSON.stringify({ s: info.status, m: info.metaMedia }));

console.log(`\n${ok} ok, ${falhas} falhas`);
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
