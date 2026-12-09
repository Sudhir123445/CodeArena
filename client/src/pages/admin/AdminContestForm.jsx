import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { contestsAPI } from '../../api/contests';
import { problemsAPI } from '../../api/problems';

export default function AdminContestForm() {
  const navigate = useNavigate();
  const [problems, setProblems] = useState([]);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    problemsAPI.getAll({ limit: 100, is_published: true })
      .then(({ data }) => { if (active) setProblems(data.data.problems); })
      .catch(() => { if (active) setError('Could not load published problems.'); });
    return () => { active = false; };
  }, []);

  async function createContest(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    const fields = new FormData(event.currentTarget);
    try {
      const { data } = await contestsAPI.create({
        title: fields.get('title'),
        slug: fields.get('slug'),
        description: fields.get('description'),
        startsAt: new Date(fields.get('startsAt')).toISOString(),
        endsAt: new Date(fields.get('endsAt')).toISOString(),
        scoring: fields.get('scoring'),
        problemIds: selected,
      });
      navigate(`/contests/${data.data.contest.slug}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create the contest.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fade-in">
      <header className="page-header"><h1>Create Contest</h1></header>
      <form className="card" onSubmit={createContest}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <div className="form-group"><label className="form-label" htmlFor="contest-title">Title</label><input className="form-input" id="contest-title" name="title" required maxLength={120} /></div>
        <div className="form-group"><label className="form-label" htmlFor="contest-slug">URL slug</label><input className="form-input" id="contest-slug" name="slug" required maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" /></div>
        <div className="form-group"><label className="form-label" htmlFor="contest-description">Description</label><textarea className="form-input" id="contest-description" name="description" maxLength={3000} /></div>
        <div className="form-group"><label className="form-label" htmlFor="contest-start">Start (local time)</label><input className="form-input" id="contest-start" name="startsAt" type="datetime-local" required /></div>
        <div className="form-group"><label className="form-label" htmlFor="contest-end">End (local time)</label><input className="form-input" id="contest-end" name="endsAt" type="datetime-local" required /></div>
        <div className="form-group">
          <label className="form-label" htmlFor="contest-scoring">Scoring</label>
          <select className="form-input" id="contest-scoring" name="scoring">
            <option value="icpc">ICPC</option>
            <option value="ioi">IOI</option>
          </select>
        </div>
        <fieldset className="form-group">
          <legend className="form-label">Published problems (up to 20)</legend>
          {problems.length === 0 && <p>Create and publish a problem before scheduling a contest.</p>}
          {problems.map(problem => (
            <label key={problem.id} style={{ display: 'block' }}>
              <input type="checkbox" checked={selected.includes(problem.id)}
                disabled={selected.length >= 20 && !selected.includes(problem.id)}
                onChange={event => setSelected(ids => event.target.checked
                  ? [...ids, problem.id] : ids.filter(id => id !== problem.id))} /> {problem.title}
            </label>
          ))}
        </fieldset>
        <button className="btn btn-primary" disabled={saving || !selected.length}>Publish Contest</button>
        <Link className="btn btn-ghost" to="/admin/problems">Cancel</Link>
      </form>
    </div>
  );
}
