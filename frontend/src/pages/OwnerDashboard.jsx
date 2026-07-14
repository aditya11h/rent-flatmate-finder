import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const emptyForm = {
  title: '',
  location: '',
  rent: '',
  availableFrom: '',
  roomType: 'PRIVATE_ROOM',
  furnishing: 'FURNISHED',
  description: '',
};

function ScoreBadge({ score }) {
  const cls = score >= 80 ? 'high' : score >= 50 ? 'mid' : 'low';
  return <span className={`badge ${cls}`}>{score}% match</span>;
}

export default function OwnerDashboard() {
  const [listings, setListings] = useState([]);
  const [interests, setInterests] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState('listings');

  async function loadListings() {
    const data = await api.myListings();
    setListings(data.listings);
  }
  async function loadInterests() {
    const data = await api.receivedInterests();
    setInterests(data.interests);
  }

  useEffect(() => {
    loadListings();
    loadInterests();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      await api.createListing({ ...form, rent: Number(form.rent), photos: [] });
      setForm(emptyForm);
      await loadListings();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleFill(id) {
    await api.fillListing(id);
    await loadListings();
  }

  async function handleRespond(id, status) {
    await api.respondInterest(id, status);
    await loadInterests();
  }

  return (
    <div className="container">
      <h2>Owner Dashboard</h2>

      <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
        <button className={`btn ${tab === 'listings' ? '' : 'secondary'}`} onClick={() => setTab('listings')}>
          My Listings
        </button>
        <button className={`btn ${tab === 'post' ? '' : 'secondary'}`} onClick={() => setTab('post')}>
          Post New Listing
        </button>
        <button className={`btn ${tab === 'interests' ? '' : 'secondary'}`} onClick={() => setTab('interests')}>
          Interest Requests ({interests.filter((i) => i.status === 'PENDING').length} pending)
        </button>
      </div>

      {tab === 'post' && (
        <div className="card" style={{ maxWidth: 560 }}>
          <h3>Post a room listing</h3>
          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label>Title</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Location</label>
              <input required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Rent (per month)</label>
              <input type="number" required min="0" value={form.rent} onChange={(e) => setForm({ ...form, rent: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Available from</label>
              <input type="date" required value={form.availableFrom} onChange={(e) => setForm({ ...form, availableFrom: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Room type</label>
              <select value={form.roomType} onChange={(e) => setForm({ ...form, roomType: e.target.value })}>
                <option value="PRIVATE_ROOM">Private room</option>
                <option value="SHARED_ROOM">Shared room</option>
                <option value="ENTIRE_PLACE">Entire place</option>
                <option value="STUDIO">Studio</option>
              </select>
            </div>
            <div className="form-group">
              <label>Furnishing status</label>
              <select value={form.furnishing} onChange={(e) => setForm({ ...form, furnishing: e.target.value })}>
                <option value="FURNISHED">Furnished</option>
                <option value="SEMI_FURNISHED">Semi-furnished</option>
                <option value="UNFURNISHED">Unfurnished</option>
              </select>
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            {error && <div className="error-text">{error}</div>}
            <button className="btn" disabled={creating} type="submit">
              {creating ? 'Posting...' : 'Post Listing'}
            </button>
          </form>
        </div>
      )}

      {tab === 'listings' && (
        <div className="grid">
          {listings.length === 0 && <p className="muted">No listings yet. Post your first one!</p>}
          {listings.map((l) => (
            <div key={l.id} className="card">
              <h3 style={{ marginBottom: 4 }}>{l.title}</h3>
              <p className="muted">{l.location} · ₹{l.rent}/mo</p>
              <p className="muted">Available from {new Date(l.availableFrom).toLocaleDateString()}</p>
              <span className={`badge status-${l.status === 'ACTIVE' ? 'ACCEPTED' : 'DECLINED'}`}>{l.status}</span>
              <p className="muted" style={{ marginTop: 8 }}>{l.interests?.length || 0} interest request(s)</p>
              {l.status === 'ACTIVE' && (
                <button className="btn secondary" style={{ marginTop: 10 }} onClick={() => handleFill(l.id)}>
                  Mark as Filled
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'interests' && (
        <div className="grid">
          {interests.length === 0 && <p className="muted">No interest requests yet.</p>}
          {interests.map((i) => (
            <div key={i.id} className="card">
              <h3 style={{ marginBottom: 4 }}>{i.listing.title}</h3>
              <p className="muted">Tenant: {i.tenant.name} ({i.tenant.email})</p>
              {i.compatScore != null && <ScoreBadge score={i.compatScore} />}
              <p><span className={`badge status-${i.status}`}>{i.status}</span></p>
              {i.status === 'PENDING' && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button className="btn success" onClick={() => handleRespond(i.id, 'ACCEPTED')}>Accept</button>
                  <button className="btn danger" onClick={() => handleRespond(i.id, 'DECLINED')}>Decline</button>
                </div>
              )}
              {i.status === 'ACCEPTED' && (
                <Link className="btn secondary" style={{ marginTop: 10, display: 'inline-block' }} to={`/chat/${i.id}`}>
                  Open Chat
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
