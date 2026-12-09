const { Router } = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validator');
const ContestController = require('../controllers/contest.controller');
const { authenticate, authorize, optionalAuth } = require('../middleware/auth');

const router = Router();
const contestSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().max(3000),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  scoring: z.enum(['icpc', 'ioi']),
  problemIds: z.array(z.number().int().positive().max(2147483647)).min(1).max(20),
}).superRefine((contest, ctx) => {
  if (Date.parse(contest.endsAt) <= Math.max(Date.parse(contest.startsAt), Date.now())) {
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'End time must be in the future and after the start.' });
  }
  if (new Set(contest.problemIds).size !== contest.problemIds.length) {
    ctx.addIssue({ code: 'custom', path: ['problemIds'], message: 'Select each problem once.' });
  }
});

router.post('/', authenticate, authorize('admin'), validate(contestSchema), ContestController.create);

// Public / Optional Auth routes
router.get('/', optionalAuth, ContestController.getAll);
router.get('/:slug', optionalAuth, ContestController.getBySlug);
router.get('/:slug/leaderboard', optionalAuth, ContestController.getLeaderboard);

// Protected routes
router.post('/:slug/register', authenticate, ContestController.register);

module.exports = router;
