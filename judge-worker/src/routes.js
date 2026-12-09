const { Router } = require('express');
const { createHash, timingSafeEqual } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { runSubmission } = require('./runner');

const router = Router();
const token = process.env.JUDGE_SHARED_SECRET;
const callbackUrl = new URL('/api/submissions/internal/callback', process.env.MAIN_SERVER_URL || 'http://localhost:5000');
const digest = value => createHash('sha256').update(value).digest();
const allowed = new Set(['cpp', 'java', 'python']);
let active = 0;

async function report(submissionId, result) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(callbackUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Judge-Secret': token },
        body: JSON.stringify({ submissionId, ...result }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return;
      if (response.status < 500) throw new Error(`Callback rejected with HTTP ${response.status}`);
    } catch (error) {
      if (attempt === 3) throw error;
    }
    await delay(500 * 2 ** attempt);
  }
  throw new Error('Callback retry limit reached');
}

router.post('/judge', async (req, res) => {
  if (!token || !timingSafeEqual(digest(token), digest(req.get('X-Judge-Secret') || ''))) {
    return res.sendStatus(403);
  }
  const { submissionId, language, sourceCode, timeLimitMs, memoryLimitKb, testCases } = req.body || {};
  if (typeof submissionId !== 'string' || !allowed.has(language) || typeof sourceCode !== 'string' ||
      !Number.isSafeInteger(timeLimitMs) || timeLimitMs <= 0 ||
      !Number.isSafeInteger(memoryLimitKb) || memoryLimitKb <= 0 || !Array.isArray(testCases) ||
      !testCases.length || testCases.some(row => typeof row?.input !== 'string' || typeof row?.output !== 'string')) {
    return res.status(400).json({ error: 'Invalid submission payload' });
  }
  if (active >= 2) return res.status(503).json({ error: 'Judge is busy' });

  active++;
  res.status(202).json({ message: 'Judging started' });
  try {
    let result;
    try {
      result = await runSubmission(req.body);
    } catch (error) {
      console.error('Unable to run submission:', error.message);
      result = { verdict: 'SE', results: [] };
    }
    await report(submissionId, result);
  } catch (error) {
    console.error('Unable to report submission:', submissionId, error.message);
  } finally {
    active--;
  }
});

module.exports = router;
