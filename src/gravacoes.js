/**
 * Áudios gravados com a sua voz para o WhatsApp automático.
 *
 * - Você grava no sistema (microfone) ou envia um arquivo (webm, m4a, mp3, ogg, wav...).
 * - O ffmpeg converte para OGG/Opus mono 48 kHz (o formato dos áudios do WhatsApp), tira o silêncio
 *   do começo e do fim e acerta o volume.
 * - Espaços: "geral" (vale para todos os nichos) e, se quiser, um por nicho. Até 3 versões em cada
 *   espaço; o robô sorteia uma a cada envio, para não mandar o mesmo arquivo para todo mundo.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const storage = require('./storage');
const { BY_ID } = require('./segments');

const DIR = path.join(storage.DATA_DIR, 'gravacoes');
const ESPACOS = ['geral', ...Object.keys(BY_ID)];
const MAX_VERSOES = 3;
const MIN_SEGUNDOS = 2;
const MAX_SEGUNDOS = 120;
const MAX_BYTES = 15 * 1024 * 1024;
// Lê no máximo 3 min do arquivo (o silêncio do fim pode passar dos 2 min; o resto é recusado)
const LIMITE_LEITURA = MAX_SEGUNDOS + 60;
// 1ª etapa: mono 48 kHz e tira o silêncio do começo e do fim (o truque do areverse vale para o fim)
const CORTE = [
  'aformat=sample_rates=48000:channel_layouts=mono',
  'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15',
  'areverse',
  'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.3',
  'areverse'
].join(',');
// 2ª etapa: volume no padrão de voz. Fica separada: o loudnorm logo depois do areverse
// fica lentíssimo (125 s de áudio passavam de 3 minutos; em 2 etapas, 3 s).
const VOLUME = 'loudnorm=I=-16:TP=-1.5:LRA=11';

const erro = (status, msg) => Object.assign(new Error(msg), { status });

function run(cmd, args, timeout = 90000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return reject(erro(500, 'O servidor não tem o ffmpeg instalado. Publique de novo no Railway (o Dockerfile instala o ffmpeg).'));
      if (err) return reject(Object.assign(err, { stderr: String(stderr || '') }));
      resolve({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

/** Duração em segundos (0 se o arquivo não disser, como o webm gravado no navegador). */
async function duracao(file) {
  try {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', file]);
    return Number(JSON.parse(stdout).format?.duration) || 0;
  } catch (e) {
    if (e.status) throw e;
    return 0;
  }
}

/** Lista das gravações por espaço: { geral: [{ id, seconds, createdAt }], odontologia: [...], ... }. */
function lista(settings = storage.read('settings', {})) {
  const salvas = settings.gravacoes || {};
  return Object.fromEntries(ESPACOS.map(e => [e, Array.isArray(salvas[e]) ? salvas[e] : []]));
}

function arquivo(espaco, id) {
  if (!ESPACOS.includes(espaco) || !/^[a-z0-9]{6,40}$/.test(String(id))) return null;
  const f = path.join(DIR, `${espaco}-${id}.ogg`);
  return fs.existsSync(f) ? f : null;
}

/** Converte, confere e guarda uma gravação. Devolve a lista atualizada. */
async function salvar(espaco, buffer) {
  if (!ESPACOS.includes(espaco)) throw erro(400, 'Espaço de gravação inválido.');
  if (!buffer || !buffer.length) throw erro(400, 'Nenhum áudio recebido. Grave de novo ou escolha um arquivo de áudio.');
  if (buffer.length > MAX_BYTES) throw erro(413, 'Arquivo grande demais (máximo 15 MB). Grave pelo sistema ou envie um áudio em mp3/m4a.');
  if (lista()[espaco].length >= MAX_VERSOES) throw erro(400, `Já tem ${MAX_VERSOES} versões aqui. Apague uma para gravar outra.`);

  fs.mkdirSync(DIR, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gravacao-'));
  const entrada = path.join(tmp, 'entrada');
  const meio = path.join(tmp, 'meio.wav');
  const saida = path.join(tmp, 'saida.ogg');
  const longo = (s) => erro(400, `O áudio passou de 2 minutos${s ? ` (${Math.round(s)} s)` : ''}. Para prospecção, o ideal é de 20 a 40 segundos.`);
  try {
    fs.writeFileSync(entrada, buffer);
    const total = await duracao(entrada);
    if (total > LIMITE_LEITURA) throw longo(total);
    try {
      await run('ffmpeg', ['-v', 'error', '-y', '-t', String(LIMITE_LEITURA), '-i', entrada, '-vn', '-af', CORTE, '-c:a', 'pcm_s16le', '-f', 'wav', meio]);
    } catch (e) {
      if (e.status) throw e;
      throw erro(400, 'Não consegui ler esse arquivo como áudio. Grave pelo sistema ou envie um áudio (mp3, m4a, ogg, wav...).');
    }
    const seconds = await duracao(meio);
    if (seconds < 0.5) throw erro(400, 'Não deu para ouvir a sua voz nessa gravação. Confira se o microfone está ligado (e se é o certo) e grave de novo.');
    if (seconds < MIN_SEGUNDOS) throw erro(400, `O áudio ficou curto demais (${seconds.toFixed(1).replace('.', ',')} s sem o silêncio). Grave de novo falando por pelo menos ${MIN_SEGUNDOS} segundos.`);
    // Sem a duração no arquivo, a leitura para em 3 min: aí não dá para dizer o tamanho certo
    if (seconds > MAX_SEGUNDOS) throw longo(total || seconds < LIMITE_LEITURA - 1 ? seconds : 0);
    await run('ffmpeg', ['-v', 'error', '-y', '-i', meio, '-af', VOLUME, '-ac', '1', '-ar', '48000',
      '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', '-f', 'ogg', saida]);

    const id = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
    fs.renameSync(saida, path.join(DIR, `${espaco}-${id}.ogg`));
    const s = storage.read('settings', {});
    s.gravacoes = lista(s);
    s.gravacoes[espaco] = [...s.gravacoes[espaco], { id, seconds: Math.round(seconds * 10) / 10, createdAt: new Date().toISOString() }];
    storage.save('settings');
    return lista(s);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function apagar(espaco, id) {
  const s = storage.read('settings', {});
  const atual = lista(s);
  if (!ESPACOS.includes(espaco) || !atual[espaco].some(g => g.id === id)) throw erro(404, 'Gravação não encontrada.');
  const f = arquivo(espaco, id);
  if (f) fs.rmSync(f, { force: true });
  s.gravacoes = atual;
  s.gravacoes[espaco] = atual[espaco].filter(g => g.id !== id);
  storage.save('settings');
  return lista(s);
}

/** Versões que existem de verdade (arquivo presente) num espaço. */
function versoes(espaco) {
  return lista()[espaco].map((g, i) => ({ ...g, versao: i + 1, file: arquivo(espaco, g.id) })).filter(g => g.file);
}

/** Tem gravação para esse nicho (a dele ou a geral)? */
function tem(segment) {
  return versoes(segment).length > 0 || versoes('geral').length > 0;
}

/**
 * Uma gravação para a empresa: a do nicho dela, se houver; senão, a geral. Sorteia entre as versões.
 * Devolve { buffer, espaco, versao, seconds, descricao } ou null.
 */
function escolher(segment, pick = Math.random) {
  const espaco = versoes(segment).length ? segment : 'geral';
  const lst = versoes(espaco);
  if (!lst.length) return null;
  const g = lst[Math.min(lst.length - 1, Math.floor(pick() * lst.length))];
  const nome = espaco === 'geral' ? 'geral' : (BY_ID[espaco]?.label || espaco);
  return { buffer: fs.readFileSync(g.file), espaco, versao: g.versao, seconds: g.seconds, descricao: `Sua gravação (${nome}, versão ${g.versao}, ${String(g.seconds).replace('.', ',')} s)` };
}

module.exports = { ESPACOS, MAX_VERSOES, MIN_SEGUNDOS, MAX_SEGUNDOS, MAX_BYTES, lista, arquivo, salvar, apagar, escolher, tem };
