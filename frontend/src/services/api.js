const API_BASE = import.meta.env.VITE_API_URL || '/api';

function getToken() {
  return localStorage.getItem('medisync_token');
}

async function request(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'Bypass-Tunnel-Reminder': 'true',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const config = {
    ...options,
    headers,
  };

  let response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, config);
  } catch (netErr) {
    const error = new Error(
      'Unable to connect to the MediSync server. Please ensure the backend server is running and reachable.'
    );
    error.status = 0;
    error.original = netErr;
    throw error;
  }

  // Safely parse JSON or text response to prevent "Unexpected end of JSON input"
  let data = null;
  const text = await response.text();

  if (text && text.trim().length > 0) {
    try {
      data = JSON.parse(text);
    } catch (e) {
      // Non-JSON response (e.g. HTML error page or tunnel reminder screen)
      data = {
        success: false,
        message: text.startsWith('<')
          ? `Server returned HTML (${response.status} ${response.statusText || 'Error'}). If accessing via LocalTunnel, please click through the tunnel reminder page first.`
          : text,
      };
    }
  } else {
    // 0-byte empty response (e.g., connection reset, proxy failure, or empty error body)
    data = {
      success: false,
      message: response.ok
        ? 'Empty response from server.'
        : `Server error (${response.status} ${response.statusText || 'No response body'}). Please ensure the backend server is running.`,
    };
  }

  if (!response.ok) {
    if (response.status === 401 && data.code === 'TOKEN_EXPIRED') {
      localStorage.removeItem('medisync_token');
      localStorage.removeItem('medisync_user');
      window.location.href = '/login?expired=1';
    }
    const error = new Error(
      data.message || `Request failed with status ${response.status} (${response.statusText || 'Error'})`
    );
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  // Auth
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/auth/me'),

  // Medicines
  getMedicines: (params = '') => request(`/medicines${params ? '?' + params : ''}`),
  getMedicineById: (id) => request(`/medicines/${id}`),
  createMedicine: (payload) => request('/medicines', { method: 'POST', body: JSON.stringify(payload) }),
  updateMedicine: (id, payload) => request(`/medicines/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMedicine: (id) => request(`/medicines/${id}`, { method: 'DELETE' }),
  refillStock: (id, payload) => request(`/medicines/${id}/refill`, { method: 'POST', body: JSON.stringify(payload) }),

  // Schedule & Doses
  getDashboardSummary: () => request('/dashboard/summary'),
  getTodaySchedule: (date) => request(`/schedule/today${date ? '?date=' + date : ''}`),
  getWeeklySchedule: (startDate) => request(`/schedule/weekly${startDate ? '?startDate=' + startDate : ''}`),
  getReminders: () => request('/schedule/reminders'),
  recordDoseAction: (payload) => request('/doses/action', { method: 'POST', body: JSON.stringify(payload) }),
  getDoseHistory: (params = '') => request(`/doses/history${params ? '?' + params : ''}`),

  // Analytics
  getAdherenceAnalytics: (days = 7) => request(`/analytics/adherence?days=${days}`),

  // Drug Catalog
  searchDrugs: (query) => request(`/drugs/search${query ? '?query=' + encodeURIComponent(query) : ''}`),
  getDrugById: (id) => request(`/drugs/${id}`),

  // User & Settings
  updateProfile: (payload) => request('/users/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  updateSettings: (payload) => request('/users/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (payload) => request('/users/change-password', { method: 'PUT', body: JSON.stringify(payload) }),
};

