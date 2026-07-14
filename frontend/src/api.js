const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  API_URL,
  // auth
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),

  // tenant profile
  getMyProfile: () => request('/tenant-profile/me'),
  saveMyProfile: (payload) => request('/tenant-profile/me', { method: 'PUT', body: payload }),

  // listings
  createListing: (payload) => request('/listings', { method: 'POST', body: payload }),
  myListings: () => request('/listings/mine'),
  browseListings: (query) => request(`/listings${query ? `?${query}` : ''}`),
  getListing: (id) => request(`/listings/${id}`),
  updateListing: (id, payload) => request(`/listings/${id}`, { method: 'PUT', body: payload }),
  fillListing: (id) => request(`/listings/${id}/fill`, { method: 'PATCH' }),

  // interests
  expressInterest: (listingId) => request('/interests', { method: 'POST', body: { listingId } }),
  myInterests: () => request('/interests/mine'),
  receivedInterests: () => request('/interests/received'),
  respondInterest: (id, status) => request(`/interests/${id}`, { method: 'PATCH', body: { status } }),

  // chat
  conversations: () => request('/chat/conversations'),
  messages: (interestId) => request(`/chat/${interestId}/messages`),

  // admin
  adminUsers: () => request('/admin/users'),
  adminSetUserStatus: (id, isActive) => request(`/admin/users/${id}/status`, { method: 'PATCH', body: { isActive } }),
  adminListings: () => request('/admin/listings'),
  adminDeleteListing: (id) => request(`/admin/listings/${id}`, { method: 'DELETE' }),
  adminActivity: () => request('/admin/activity'),
};

export { getToken };
