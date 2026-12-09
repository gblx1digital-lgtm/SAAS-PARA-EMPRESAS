/**
 * Roda o Lighthouse (o cli.js de uma instalação à parte, fora das dependências do sistema) sem parar este processo. O
 * teste das fotos (test/fotos-sites-navegador.js) e o script das provas reais (scripts/verificar-google-fotos.js) servem
 * as páginas daqui mesmo (server.js no mesmo processo): uma espera síncrona deixaria o servidor sem responder, e o
 * Lighthouse esperaria uma página que nunca chega.
 * - O registro do Lighthouse vai para um arquivo (log); quando falha, o erro traz as últimas linhas dele.
 * - No fim do tempo, o Lighthouse recebe o pedido de parar (e fecha o Chromium dele); se não parar, é encerrado.
 * - Quando a gravação do próprio Lighthouse falha (ele pede para rodar de novo: REPETIR), mede mais uma vez, uma só. A
 *   repetição fica anotada no relatório (repetidoPor). Uma falha da página (sem nada na tela, por exemplo) não se repete.
 * Devolve o relatório (o JSON que o Lighthouse grava em saida).
 */
const fs = require('fs');
const { spawn } = require('child_process');

/** As últimas linhas com texto de um arquivo de registro. */
function ultimas(log, n = 3) {
  try {
    return fs.readFileSync(log, 'utf8').split('\n').map(l => l.trim()).filter(Boolean).slice(-n).join(' | ');
  } catch (e) {
    return '(sem registro)';
  }
}

// Os erros de gravação do Lighthouse para os quais ele mesmo diz "rode o Lighthouse de novo"
const REPETIR = ['NO_NAVSTART', 'NO_TRACING_STARTED', 'PROTOCOL_TIMEOUT'];

/** O código do erro do Lighthouse no relatório gravado, se houver. */
function erroDoRelatorio(saida) {
  try { return ((JSON.parse(fs.readFileSync(saida, 'utf8')) || {}).runtimeError || {}).code || ''; } catch (e) { return ''; }
}

/**
 * o: { cli (o cli.js do Lighthouse), url, saida (o JSON do relatório), log (o registro), chromium (o executável),
 * flagsDoChromium [lista], categorias [lista], tempo (ms) }
 */
async function rodarLighthouse(o) {
  try {
    return await medir(o);
  } catch (e) {
    if (!e.repetir) throw e;
    const r = await medir(o);
    r.repetidoPor = e.repetir;
    return r;
  }
}

function medir(o) {
  const categorias = o.categorias || ['performance', 'accessibility', 'best-practices', 'seo'];
  const tempo = o.tempo || 240000;
  const chrome = ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', ...(o.flagsDoChromium || [])].join(' ');
  const args = [o.cli, o.url, '--form-factor=mobile', `--only-categories=${categorias.join(',')}`, '--output=json', `--output-path=${o.saida}`, `--chrome-flags=${chrome}`];
  return new Promise((resolve, reject) => {
    const fd = fs.openSync(o.log, 'w');
    let feito = false;
    let esgotado = false;
    const p = spawn(process.execPath, args, { env: { ...process.env, ...(o.chromium ? { CHROME_PATH: o.chromium } : {}) }, stdio: ['ignore', fd, fd] });
    const relogio = setTimeout(() => {
      esgotado = true;
      p.kill('SIGINT');
      setTimeout(() => { if (p.exitCode === null && p.signalCode === null) p.kill('SIGKILL'); }, 15000).unref();
    }, tempo);
    const fim = (erro) => {
      if (feito) return;
      feito = true;
      clearTimeout(relogio);
      try { fs.closeSync(fd); } catch (e) { /* já fechado */ }
      if (erro) return reject(erro);
      try { resolve(JSON.parse(fs.readFileSync(o.saida, 'utf8'))); } catch (e) { reject(new Error(`relatório ilegível (${e.message}); fim do registro: ${ultimas(o.log)}`)); }
    };
    p.on('error', fim);
    p.on('exit', (codigo, sinal) => {
      if (esgotado) return fim(new Error(`tempo esgotado (${Math.round(tempo / 1000)} s); fim do registro: ${ultimas(o.log)}`));
      if (codigo !== 0) {
        const erro = new Error(`o Lighthouse saiu com ${sinal || codigo}; fim do registro: ${ultimas(o.log)}`);
        const cod = erroDoRelatorio(o.saida);
        if (REPETIR.includes(cod)) erro.repetir = cod;
        return fim(erro);
      }
      fim();
    });
  });
}

module.exports = { rodarLighthouse, ultimas, REPETIR };
