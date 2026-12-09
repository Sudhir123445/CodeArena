const { randomBytes } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const keys = ['DB_PASSWORD', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'JUDGE_SHARED_SECRET'];
try {
  const content = keys.map(key => `${key}=${randomBytes(32).toString('hex')}`).join('\n');
  writeFileSync(join(__dirname, '.env'), `${content}\n`, { flag: 'wx', mode: 0o600 });
  console.log('Created .env for Docker Compose.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Using your existing .env file.');
}
