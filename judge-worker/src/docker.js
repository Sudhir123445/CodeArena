const { execFile } = require('node:child_process');

function runDocker(args, { input, timeout = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile('docker', args, { timeout, maxBuffer: 512 * 1024 }, (error, stdout, stderr) => {
      if (error) return reject(Object.assign(error, { stderr }));
      resolve(stdout);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

module.exports = { runDocker };
