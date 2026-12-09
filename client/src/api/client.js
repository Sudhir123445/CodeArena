import axios from 'axios';

const API_BASE = '/api';
const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});
let refreshInFlight;

apiClient.interceptors.request.use(config => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  response => response,
  async error => {
    const request = error.config;
    const publicAuthRoute = /^\/auth\/(login|register|refresh)$/.test(request?.url || '');
    if (error.response?.status !== 401 || !request || request._retry || publicAuthRoute) throw error;

    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) throw error;
    request._retry = true;

    try {
      if (request.headers.Authorization !== `Bearer ${localStorage.getItem('accessToken')}`) {
        return apiClient(request);
      }
      if (refreshInFlight?.token !== refreshToken) {
        const promise = axios.post(`${API_BASE}/auth/refresh`, { refreshToken })
          .then(({ data }) => {
            if (localStorage.getItem('refreshToken') !== refreshToken) throw new Error('Session changed');
            localStorage.setItem('accessToken', data.data.accessToken);
            localStorage.setItem('refreshToken', data.data.refreshToken);
          })
          .finally(() => {
            if (refreshInFlight?.promise === promise) refreshInFlight = undefined;
          });
        refreshInFlight = { token: refreshToken, promise };
      }
      await refreshInFlight.promise;
      return apiClient(request);
    } catch (refreshError) {
      if (localStorage.getItem('refreshToken') === refreshToken && refreshError.response?.status === 401) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.assign('/login');
      }
      throw refreshError;
    }
  },
);

export default apiClient;
