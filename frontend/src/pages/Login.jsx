import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { loginSuccess } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login(form);
      loginSuccess(data);
      navigate(data.user.role === 'OWNER' ? '/owner' : data.user.role === 'ADMIN' ? '/admin' : '/tenant');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 420 }}>
      <div className="card">
        <h2>Log in</h2>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          {error && <div className="error-text">{error}</div>}
          <button className="btn" disabled={loading} type="submit" style={{ width: '100%', marginTop: 8 }}>
            {loading ? 'Logging in...' : 'Log in'}
          </button>
        </form>
        <p className="muted" style={{ marginTop: 14 }}>
          Don't have an account? <Link to="/register">Register</Link>
        </p>
        <p className="muted" style={{ fontSize: '0.8rem' }}>
          Demo accounts (after seeding): owner@example.com / Owner@123, tenant@example.com / Tenant@123, admin@rentfinder.com / Admin@123
        </p>
      </div>
    </div>
  );
}
