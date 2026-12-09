const { pool, query } = require('../config/database');

const SubmissionModel = {
  /**
   * Create a new submission.
   */
  async create(data) {
    const { user_id, problem_id, contest_id = null, language, source_code, verdict = 'pending' } = data;

    const sql = `
      INSERT INTO submissions (user_id, problem_id, contest_id, language, source_code, verdict)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, verdict, submitted_at as created_at
    `;

    const values = [user_id, problem_id, contest_id, language, source_code, verdict];

    const { rows } = await query(sql, values);
    return rows[0];
  },

  /**
   * Find a submission by ID.
   */
  async findById(id) {
    const sql = `
      SELECT s.*, u.username, p.title as problem_title 
      FROM submissions s
      JOIN users u ON s.user_id = u.id
      JOIN problems p ON s.problem_id = p.id
      WHERE s.id = $1
    `;
    const { rows } = await query(sql, [id]);
    return rows[0] || null;
  },

  /**
   * Get paginated submissions.
   */
  async getAll(options = {}) {
    const { limit = 50, offset = 0, user_id, problem_id } = options;
    
    let sql = `
      SELECT s.id, s.user_id, s.problem_id, s.language, s.verdict, 
             s.runtime_ms, s.memory_kb, s.submitted_at,
             u.username, p.title as problem_title, p.slug as problem_slug
      FROM submissions s
      JOIN users u ON s.user_id = u.id
      JOIN problems p ON s.problem_id = p.id
      WHERE p.is_published
    `;
    
    const values = [];
    
    if (user_id) {
      values.push(user_id);
      sql += ` AND s.user_id = $${values.length}`;
    }
    
    if (problem_id) {
      values.push(problem_id);
      sql += ` AND s.problem_id = $${values.length}`;
    }
    
    sql += ` ORDER BY s.submitted_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(limit, offset);

    const { rows } = await query(sql, values);
    return rows;
  },

  /**
   * Update submission verdict after judging.
   */
  async updateVerdict(id, verdict, runtime_ms = null, memory_kb = null, test_results = null) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: [submission] } = await client.query(`
        UPDATE submissions
        SET verdict = $2, runtime_ms = $3, memory_kb = $4, test_results = $5
        WHERE id = $1 AND verdict IN ('pending', 'queued', 'compiling', 'running')
        RETURNING *
      `, [id, verdict, runtime_ms, memory_kb, test_results]);

      if (submission) {
        await client.query(`
          UPDATE problems
          SET total_submissions = total_submissions + 1,
              accepted_submissions = accepted_submissions + CASE WHEN $2::verdict_type = 'AC' THEN 1 ELSE 0 END
          WHERE id = $1
        `, [submission.problem_id, verdict]);

        if (verdict === 'AC') {
          await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [submission.user_id]);
          await client.query(`
            UPDATE users SET problems_solved = (
              SELECT COUNT(DISTINCT problem_id) FROM submissions WHERE user_id = $1 AND verdict = 'AC'
            ) WHERE id = $1
          `, [submission.user_id]);
        }
        if (submission.contest_id) {
          const parameters = [submission.contest_id, submission.user_id];
          await client.query(`
            SELECT 1 FROM contest_participants WHERE contest_id = $1 AND user_id = $2 FOR UPDATE
          `, parameters);
          await client.query(`
            WITH first_accept AS (
              SELECT DISTINCT ON (s.problem_id) s.problem_id, s.submitted_at, s.id,
                     c.scoring, c.start_time, cp.max_score
              FROM submissions s
              JOIN contests c ON c.id = s.contest_id
              JOIN contest_problems cp ON cp.contest_id = c.id AND cp.problem_id = s.problem_id
              WHERE s.contest_id = $1 AND s.user_id = $2 AND s.verdict = 'AC'
              ORDER BY s.problem_id, s.submitted_at, s.id
            ), totals AS (
              SELECT COALESCE(SUM(CASE WHEN a.scoring = 'icpc' THEN 1 ELSE a.max_score END), 0) AS score,
                     COALESCE(SUM(CASE WHEN a.scoring = 'icpc' THEN
                       FLOOR(EXTRACT(EPOCH FROM a.submitted_at - a.start_time) / 60) + 20 * (
                         SELECT COUNT(*) FROM submissions s
                         WHERE s.contest_id = $1 AND s.user_id = $2 AND s.problem_id = a.problem_id
                           AND (s.submitted_at, s.id) < (a.submitted_at, a.id)
                           AND s.verdict IN ('WA', 'TLE', 'MLE', 'RTE')
                       ) ELSE 0 END), 0) AS penalty
              FROM first_accept a
            )
            UPDATE contest_participants p SET score = totals.score, penalty = totals.penalty
            FROM totals WHERE p.contest_id = $1 AND p.user_id = $2
          `, parameters);
        }
      }
      await client.query('COMMIT');
      return submission ?? null;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
};

module.exports = SubmissionModel;
