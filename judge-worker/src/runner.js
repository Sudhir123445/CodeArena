const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { runDocker } = require('./docker');

const languages = new Map([
  ['cpp', require('./languages/cpp')],
  ['java', require('./languages/java')],
  ['python', require('./languages/python')],
]);

async function runInContainer(config, sandbox, command, { memory, timeout, input, copyBack }) {
  const name = `codearena-${randomUUID()}`;
  await runDocker([
    'create', '-i', '--pull', 'never', '--name', name, '--network', 'none', '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges', '--pids-limit', '64', '--cpus', '1',
    '--memory', `${memory}k`, '--memory-swap', `${memory}k`,
    '--user', '65534:65534',
    '--tmpfs', '/tmp:rw,nosuid,nodev,size=64m',
    config.image, 'sh', '-c', 'cd /work && exec "$@"', 'codearena', ...command,
  ]);
  try {
    await runDocker(['cp', '-a', `${sandbox}`, `${name}:/work`]);
    let stdout;
    const start = performance.now();
    try {
      stdout = await runDocker(['start', '-a', '-i', name], { timeout, input });
    } catch (error) {
      if (error.killed && error.signal) return { verdict: copyBack ? 'CE' : 'TLE', timeMs: timeout };
      if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return { verdict: copyBack ? 'CE' : 'RTE', timeMs: Math.round(performance.now() - start) };
      const state = JSON.parse(await runDocker(['inspect', '--format', '{{json .State}}', name]));
      if (state.OOMKilled) return { verdict: copyBack ? 'CE' : 'MLE', timeMs: Math.round(performance.now() - start) };
      if (state.Error || !state.ExitCode) throw error;
      return { verdict: copyBack ? 'CE' : 'RTE', timeMs: Math.round(performance.now() - start) };
    }
    const timeMs = Math.round(performance.now() - start);
    if (copyBack) await runDocker(['cp', `${name}:/work/.`, sandbox]);
    return { verdict: 'AC', stdout, timeMs };
  } finally {
    await runDocker(['rm', '-f', name]).catch(error => console.error('Container cleanup failed:', error.message));
  }
}

async function runSubmission({ language, sourceCode, timeLimitMs, memoryLimitKb, testCases }) {
  const config = languages.get(language);
  if (!config || !testCases.length) return { verdict: 'SE', results: [] };

  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'codearena-'));
  try {
    // docker cp preserves these modes so the unprivileged compiler can write here.
    await fs.chmod(sandbox, 0o777);
    await fs.writeFile(path.join(sandbox, config.filename), sourceCode, { mode: 0o644 });

    if (config.compile) {
      const compiled = await runInContainer(config, sandbox, config.compile, {
        memory: 524288, timeout: 30_000, copyBack: true,
      });
      if (compiled.verdict !== 'AC') return { verdict: compiled.verdict, results: [] };
    }

    const results = [];
    let maxTime = 0;
    for (const testCase of testCases) {
      const result = await runInContainer(config, sandbox, config.command, {
        memory: Math.max(4096, memoryLimitKb), timeout: timeLimitMs + 500, input: testCase.input,
      });
      const { timeMs } = result;
      maxTime = Math.max(maxTime, timeMs);
      const verdict = result.verdict === 'AC' && result.stdout.trim() !== testCase.output.trim()
        ? 'WA' : result.verdict;
      results.push({ verdict, timeMs });
      if (verdict !== 'AC') return { verdict, timeMs: maxTime, results };
    }
    return { verdict: 'AC', timeMs: maxTime, results };
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true });
  }
}

module.exports = { runSubmission };
