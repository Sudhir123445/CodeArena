const { Router } = require('express');
const { createHash, timingSafeEqual } = require('node:crypto');
const { z } = require('zod');
const SubmissionController = require('../controllers/submission.controller');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validator');

const router = Router();
const digest = value => createHash('sha256').update(value).digest();
const verdict = z.enum(['AC', 'WA', 'TLE', 'MLE', 'RTE', 'CE', 'SE']);
const measurement = z.number().int().min(0).max(2147483647);

const createSubmissionSchema = z.object({
  problemId: z.union([z.number().int().positive().max(2147483647), z.string().min(1).max(255)]),
  contestId: z.number().int().positive().max(2147483647).optional(),
  language: z.enum(['cpp', 'python', 'java']),
  sourceCode: z.string().min(1).max(65536).refine(code => code.trim().length > 0, 'Source code cannot be empty'),
});

const callbackSchema = z.object({
  submissionId: z.string().uuid(),
  verdict,
  timeMs: measurement.optional(),
  memoryKb: measurement.optional(),
  results: z.array(z.object({ verdict, timeMs: measurement })).default([]),
});

router.post('/internal/callback', (req, res, next) => {
  const secret = process.env.JUDGE_SHARED_SECRET;
  if (!secret || !timingSafeEqual(digest(secret), digest(req.get('X-Judge-Secret') || ''))) return res.sendStatus(403);
  next();
}, validate(callbackSchema), SubmissionController.internalCallback);

router.post('/', authenticate, validate(createSubmissionSchema), SubmissionController.submit);
router.get('/', SubmissionController.getAll);
router.get('/:id', authenticate, validate(z.object({ id: z.string().uuid() }), 'params'), SubmissionController.getById);

module.exports = router;
