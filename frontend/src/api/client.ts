import axios from 'axios';

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string) || '/api/v1';
const baseUrl = rawBaseUrl.endsWith('/') ? rawBaseUrl.slice(0, -1) : rawBaseUrl;

const api = axios.create({
  baseURL: baseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('fleetora_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const companyId = localStorage.getItem('fleetora_active_company_id');
  if (companyId) {
    config.headers['X-Company-ID'] = companyId;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Token refresh logic
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url?.includes('auth/login')) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('fleetora_refresh_token');

      if (refreshToken) {
        try {
          const res = await axios.post(`${baseUrl}/auth/token/refresh/`, { refresh: refreshToken });
          const newAccess = res.data.access;
          localStorage.setItem('fleetora_access_token', newAccess);
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api(originalRequest);
        } catch {
          localStorage.removeItem('fleetora_access_token');
          localStorage.removeItem('fleetora_refresh_token');
          localStorage.removeItem('fleetora_active_company_id');
          window.dispatchEvent(new CustomEvent('fleetora:auth:logout'));
        }
      } else {
        localStorage.removeItem('fleetora_access_token');
        localStorage.removeItem('fleetora_active_company_id');
        window.dispatchEvent(new CustomEvent('fleetora:auth:logout'));
      }
    }

    return Promise.reject(error);
  }
);

export default api;
