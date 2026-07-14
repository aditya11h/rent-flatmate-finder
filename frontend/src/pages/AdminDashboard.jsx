import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function AdminDashboard() {
  const [tab, setTab] = useState('activity');
  const [activity, setActivity] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);

  async function loadActivity() {
    setActivity(await api.adminActivity());
  }
  async function loadUsers() {
    const { users } = await api.adminUsers();
    setUsers(users);
  }
  async function loadListings() {
    const { listings } = await api.adminListings();
    setListings(listings);
  }

  useEffect(() => {
    loadActivity();
    loadUsers();
    loadListings();
  }, []);

  async function toggleUser(u) {
    await api.adminSetUserStatus(u.id, !u.isActive);
    await loadUsers();
  }

  async function deleteListing(id) {
    if (!confirm('Delete this listing?')) return;
    await api.adminDeleteListing(id);
    await loadListings();
  }

  return (
    <div className="container">
      <h2>Admin Dashboard</h2>
      <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
        <button className={`btn ${tab === 'activity' ? '' : 'secondary'}`} onClick={() => setTab('activity')}>Activity</button>
        <button className={`btn ${tab === 'users' ? '' : 'secondary'}`} onClick={() => setTab('users')}>Users</button>
        <button className={`btn ${tab === 'listings' ? '' : 'secondary'}`} onClick={() => setTab('listings')}>Listings</button>
      </div>

      {tab === 'activity' && activity && (
        <div className="grid">
          {Object.entries({
            'Total Users': activity.userCount,
            'Total Listings': activity.listingCount,
            'Active Listings': activity.activeListingCount,
            'Interest Requests': activity.interestCount,
            'Accepted Matches': activity.acceptedCount,
            'Messages Sent': activity.messageCount,
            'Compatibility Scores Computed': activity.matchCount,
          }).map(([label, value]) => (
            <div className="card" key={label}>
              <p className="muted">{label}</p>
              <h2>{value}</h2>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: 8 }}>Name</th>
              <th style={{ padding: 8 }}>Email</th>
              <th style={{ padding: 8 }}>Role</th>
              <th style={{ padding: 8 }}>Status</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: 8 }}>{u.name}</td>
                <td style={{ padding: 8 }}>{u.email}</td>
                <td style={{ padding: 8 }}>{u.role}</td>
                <td style={{ padding: 8 }}>{u.isActive ? 'Active' : 'Suspended'}</td>
                <td style={{ padding: 8 }}>
                  <button className="btn secondary" onClick={() => toggleUser(u)}>
                    {u.isActive ? 'Suspend' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'listings' && (
        <div className="grid">
          {listings.map((l) => (
            <div className="card" key={l.id}>
              <h3 style={{ marginBottom: 4 }}>{l.title}</h3>
              <p className="muted">{l.location} · ₹{l.rent}/mo</p>
              <p className="muted">Owner: {l.owner.name} ({l.owner.email})</p>
              <span className={`badge status-${l.status === 'ACTIVE' ? 'ACCEPTED' : 'DECLINED'}`}>{l.status}</span>
              <div style={{ marginTop: 10 }}>
                <button className="btn danger" onClick={() => deleteListing(l.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
