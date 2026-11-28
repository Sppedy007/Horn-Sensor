import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin);

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

export function sessionToken() {
  const id = sessionStorage.getItem('horntrack_demo_id');
  if (id && ['/dashboard/','/history/'].some(prefix => window.location.pathname === prefix + encodeURIComponent(id)))
    return sessionStorage.getItem('horntrack_demo_token');
  return sessionStorage.getItem('horntrack_token');
}

// Request interceptor: attach token from sessionStorage if available
apiClient.interceptors.request.use((config) => {
  const token = sessionToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Response interceptor: redirect to root if 401 or 403 occurs on protected calls
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && (error.response.status === 401 || error.response.status === 403)) {
      sessionStorage.removeItem('horntrack_token');
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export { API_BASE_URL };
export default apiClient;
