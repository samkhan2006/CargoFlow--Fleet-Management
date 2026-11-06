import axios from 'axios';

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string) || '/api/v1';
const baseUrl = rawBaseUrl.endsWith('/') ? rawBaseUrl.slice(0, -1) : rawBaseUrl;

const api = axios.create({
  baseURL: baseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Determine whether a requested endpoint is a public/unauthenticated endpoint
 * that must NOT receive tenant headers (`X-Company-ID`) or auth tokens.
 */
export const isPublicAuthEndpoint = (url?: string): boolean => {
  if (!url) return false;
  const cleanUrl = url.toLowerCase();
  const publicPaths = [
    '/auth/login',
    '/auth/register',
    '/auth/token/refresh',
    '/auth/refresh',
    '/auth/otp',
    '/auth/password-reset',
    '/accounts/team/accept_invite',
    '/accounts/team/verify_invite',
    '/trips/shipments/track',
    '/health',
    '/healthz',
  ];
  return publicPaths.some((path) => cleanUrl.includes(path));
};

api.interceptors.request.use((config) => {
  const isPublic = isPublicAuthEndpoint(config.url);

  if (!isPublic) {
    const token = localStorage.getItem('fleetora_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const companyId = localStorage.getItem('fleetora_active_company_id');
    const isGlobalAdminEndpoint = config.url && config.url.includes('/accounts/admin/');
    if (
      companyId &&
      companyId !== 'undefined' &&
      companyId !== 'null' &&
      companyId.trim() !== '' &&
      !isGlobalAdminEndpoint
    ) {
      config.headers['X-Company-ID'] = companyId.trim();
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isPublic = isPublicAuthEndpoint(originalRequest?.url);

    // Auto-clear stale company context on tenant authorization error
    if (error.response?.status === 403) {
      const msg = error.response?.data?.message || error.response?.data?.detail || '';
      if (
        typeof msg === 'string' &&
        (msg.includes('authorization to access the specified company') ||
         msg.includes('Invalid company identifier format') ||
         msg.includes('Selected company not found'))
      ) {
        localStorage.removeItem('fleetora_active_company_id');
      }
    }

    // Token refresh logic for authenticated requests only (skip for public auth / invitation endpoints)
    if (error.response?.status === 401 && !originalRequest._retry && !isPublic) {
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
