import React from 'react';
import { Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Register from './pages/Register';
import OwnerDashboard from './pages/OwnerDashboard';
import TenantDashboard from './pages/TenantDashboard';
import AdminDashboard from './pages/AdminDashboard';
import Chat from './pages/Chat';

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="container">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="navbar">
      <Link to="/" className="brand">🏠 Rent & Flatmate Finder</Link>
      <nav>
        {!user && (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register" className="btn">Register</Link>
          </>
        )}
        {user && (
          <>
            <span className="muted">{user.name} ({user.role})</span>
            <button className="btn secondary" onClick={handleLogout}>Log out</button>
          </>
        )}
      </nav>
    </div>
  );
}

function Home() {
  const { user } = useAuth();
  if (user) {
    return <Navigate to={user.role === 'OWNER' ? '/owner' : user.role === 'ADMIN' ? '/admin' : '/tenant'} replace />;
  }
  return (
    <div className="container">
      <div className="card">
        <h1>Find your ideal room, or your ideal tenant.</h1>
        <p className="muted">
          Owners list rooms, tenants set preferences, and our AI compatibility engine ranks the
          best matches by budget and location fit &mdash; then lets you chat in real time once
          interest is mutual.
        </p>
        <Link className="btn" to="/register">Get Started</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/owner"
          element={
            <ProtectedRoute roles={['OWNER']}>
              <OwnerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/tenant"
          element={
            <ProtectedRoute roles={['TENANT']}>
              <TenantDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chat/:interestId"
          element={
            <ProtectedRoute roles={['OWNER', 'TENANT']}>
              <Chat />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
