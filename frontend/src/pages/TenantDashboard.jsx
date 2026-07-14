import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

function ScoreBadge({ score }) {
  const cls = score >= 80 ? 'high' : score >= 50 ? 'mid' : 'low';
  return <span className={`badge ${cls}`}>{score}% match</span>;
}

export default function TenantDashboard() {
  const [tab, setTab] = useState('browse');
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({
    preferredLocation: '',
    budgetMin: '',
    budgetMax: '',
    moveInDate: '',
    notes: '',
  });
  const [results, setResults] = useState([]);
  const [filters, setFilters] = useState({ location: '', minRent: '', maxRent: '' });
  const [myInterests, setMyInterests] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingResults, setLoadingResults] = useState(false);

  async function loadProfile() {
    const { profile } = await api.getMyProfile();
    if (profile) {
      setProfile(profile);
      setProfileForm({
        preferredLocation: profile.preferredLocation,
        budgetMin: profile.budgetMin,
        budgetMax: profile.budgetMax,
        moveInDate: profile.moveInDate.slice(0, 10),
        notes: profile.notes || '',
      });
    }
  }

  async function loadInterests() {
    const { interests } = await api.myInterests();
    setMyInterests(interests);
  }

  async function loadResults() {
    if (!profile) return;
    setLoadingResults(true);
    try {
      const query = new URLSearchParams();
      if (filters.location) query.set('location', filters.location);
      if (filters.minRent) query.set('minRent', filters.minRent);
      if (filters.maxRent) query.set('maxRent', filters.maxRent);
      const { results } = await api.browseListings(query.toString());
      setResults(results);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingResults(false);
    }
  }

  useEffect(() => {
    loadProfile();
    loadInterests();
  }, []);

  useEffect(() => {
    if (profile) loadResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { profile } = await api.saveMyProfile({
        ...profileForm,
        budgetMin: Number(profileForm.budgetMin),
        budgetMax: Number(profileForm.budgetMax),
      });
      setProfile(profile);
      setTab('browse');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleExpressInterest(listingId) {
    try {
      await api.expressInterest(listingId);
      await loadInterests();
      alert('Interest sent! The owner will be notified.');
    } catch (err) {
      alert(err.message);
    }
  }

  const alreadyInterested = (listingId) => myInterests.some((i) => i.listingId === listingId);

  return (
    <div className="container">
      <h2>Tenant Dashboard</h2>
      <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
        <button className={`btn ${tab === 'browse' ? '' : 'secondary'}`} onClick={() => setTab('browse')}>
          Browse Listings
        </button>
        <button className={`btn ${tab === 'profile' ? '' : 'secondary'}`} onClick={() => setTab('profile')}>
          My Profile
        </button>
        <button className={`btn ${tab === 'interests' ? '' : 'secondary'}`} onClick={() => setTab('interests')}>
          My Interests ({myInterests.length})
        </button>
      </div>

      {tab === 'profile' && (
        <div className="card" style={{ maxWidth: 480 }}>
          <h3>Preferences</h3>
          <form onSubmit={handleSaveProfile}>
            <div className="form-group">
              <label>Preferred location</label>
              <input
                required
                value={profileForm.preferredLocation}
                onChange={(e) => setProfileForm({ ...profileForm, preferredLocation: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Budget min (₹/mo)</label>
              <input
                type="number"
                required
                min="0"
                value={profileForm.budgetMin}
                onChange={(e) => setProfileForm({ ...profileForm, budgetMin: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Budget max (₹/mo)</label>
              <input
                type="number"
                required
                min="0"
                value={profileForm.budgetMax}
                onChange={(e) => setProfileForm({ ...profileForm, budgetMax: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Move-in date</label>
              <input
                type="date"
                required
                value={profileForm.moveInDate}
                onChange={(e) => setProfileForm({ ...profileForm, moveInDate: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Notes (lifestyle, preferences)</label>
              <textarea
                rows={3}
                value={profileForm.notes}
                onChange={(e) => setProfileForm({ ...profileForm, notes: e.target.value })}
              />
            </div>
            {error && <div className="error-text">{error}</div>}
            <button className="btn" disabled={saving} type="submit">
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      )}

      {tab === 'browse' && (
        <>
          {!profile && <p className="muted">Set up your profile first to see AI-ranked matches.</p>}
          {profile && (
            <>
              <div className="filters">
                <input
                  placeholder="Filter by location"
                  value={filters.location}
                  onChange={(e) => setFilters({ ...filters, location: e.target.value })}
                />
                <input
                  placeholder="Min rent"
                  type="number"
                  value={filters.minRent}
                  onChange={(e) => setFilters({ ...filters, minRent: e.target.value })}
                />
                <input
                  placeholder="Max rent"
                  type="number"
                  value={filters.maxRent}
                  onChange={(e) => setFilters({ ...filters, maxRent: e.target.value })}
                />
                <button className="btn" onClick={loadResults}>Apply Filters</button>
              </div>
              {loadingResults && <p className="muted">Scoring listings against your profile...</p>}
              <div className="grid">
                {results.map(({ listing, ownerName, compatibility }) => (
                  <div key={listing.id} className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <h3 style={{ marginBottom: 4 }}>{listing.title}</h3>
                      <ScoreBadge score={compatibility.score} />
                    </div>
                    <p className="muted">{listing.location} · ₹{listing.rent}/mo · {listing.roomType.replace('_', ' ')}</p>
                    <p className="muted">Available from {new Date(listing.availableFrom).toLocaleDateString()}</p>
                    <p style={{ fontSize: '0.88rem', fontStyle: 'italic' }}>"{compatibility.explanation}"</p>
                    <p className="muted" style={{ fontSize: '0.75rem' }}>Owner: {ownerName}</p>
                    <button
                      className="btn"
                      disabled={alreadyInterested(listing.id)}
                      onClick={() => handleExpressInterest(listing.id)}
                    >
                      {alreadyInterested(listing.id) ? 'Interest Sent' : 'Express Interest'}
                    </button>
                  </div>
                ))}
                {results.length === 0 && !loadingResults && <p className="muted">No listings match your filters.</p>}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'interests' && (
        <div className="grid">
          {myInterests.length === 0 && <p className="muted">You haven't expressed interest in any listing yet.</p>}
          {myInterests.map((i) => (
            <div key={i.id} className="card">
              <h3 style={{ marginBottom: 4 }}>{i.listing.title}</h3>
              <p className="muted">{i.listing.location} · ₹{i.listing.rent}/mo</p>
              {i.compatScore != null && <ScoreBadge score={i.compatScore} />}
              <p><span className={`badge status-${i.status}`}>{i.status}</span></p>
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
