const SubmissionModel = require('../models/submission.model');
const ProblemModel = require('../models/problem.model');
const TestCaseModel = require('../models/testcase.model');
const { query } = require('../config/database');
const { NotFoundError, BadRequestError } = require('../utils/errors');

const SubmissionController = {
  async submit(req, res, next) {
    try {
      const { problemId, language, sourceCode, contestId } = req.body;
      const userId = req.user.userId;
      const problem = await ProblemModel.findByIdOrSlug(problemId);
      if (!problem || (!problem.is_published && req.user.role !== 'admin')) {
        throw new NotFoundError('Problem not found');
      }

      if (contestId) {
        const eligibility = await query(`
          SELECT 1 FROM contests c
          JOIN contest_problems cp ON cp.contest_id = c.id AND cp.problem_id = $2
          JOIN contest_participants p ON p.contest_id = c.id AND p.user_id = $3
          WHERE c.id = $1 AND c.is_published AND NOW() >= c.start_time AND NOW() < c.end_time
        `, [contestId, problem.id, userId]);
        if (!eligibility.rowCount) throw new BadRequestError('This problem is unavailable for your contest submission.');
      }

      const testCases = await TestCaseModel.getByProblemId(problem.id);
      if (!testCases.length) throw new BadRequestError('This problem has no test cases.');

      const submission = await SubmissionModel.create({
        user_id: userId,
        problem_id: problem.id,
        contest_id: contestId,
        language,
        source_code: sourceCode,
      });

      let verdict = submission.verdict;
      try {
        const judgeUrl = process.env.JUDGE_WORKER_URL || 'http://localhost:5001';
        const result = await fetch(new URL('/judge', judgeUrl), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Judge-Secret': process.env.JUDGE_SHARED_SECRET || '' },
          signal: AbortSignal.timeout(5000),
          body: JSON.stringify({
            submissionId: submission.id, language, sourceCode,
            timeLimitMs: problem.time_limit_ms, memoryLimitKb: problem.memory_limit_kb,
            testCases: testCases.map(({ input, output }) => ({ input, output })),
          }),
        });
        if (result.status !== 202) throw new Error(`Judge returned HTTP ${result.status}`);
      } catch (error) {
        console.error('Failed to dispatch submission:', submission.id, error.message);
        verdict = (await SubmissionModel.updateVerdict(submission.id, 'SE'))?.verdict ?? verdict;
      }

      res.status(201).json({ status: 'success', data: { submissionId: submission.id, verdict } });
    } catch (err) {
      next(err);
    }
  },

  async internalCallback(req, res, next) {
    try {
      const { submissionId, verdict, timeMs, memoryKb, results } = req.body;
      await SubmissionModel.updateVerdict(submissionId, verdict, timeMs, memoryKb, JSON.stringify(results));
      res.json({ status: 'success' });
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const submission = await SubmissionModel.findById(req.params.id);
      if (!submission || (submission.user_id !== req.user.userId && req.user.role !== 'admin')) {
        throw new NotFoundError('Submission not found');
      }
      res.json({ status: 'success', data: { submission } });
    } catch (err) {
      next(err);
    }
  },

  async getAll(req, res, next) {
    try {
      const { user_id, problem_id, limit = '50', offset = '0' } = req.query;
      if (typeof limit !== 'string' || typeof offset !== 'string' || !/^\d+$/.test(limit) || !/^\d+$/.test(offset) ||
          Number(limit) < 1 || Number(limit) > 100 || Number(offset) > 2147483647) {
        throw new BadRequestError('Invalid submission pagination.');
      }
      const submissions = await SubmissionModel.getAll({
        limit: Number(limit), offset: Number(offset), user_id, problem_id,
      });
      res.json({ status: 'success', data: { submissions } });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = SubmissionController;
