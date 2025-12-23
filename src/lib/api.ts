const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8081';

export const api = {
  baseUrl: API_BASE_URL,
  endpoints: {
    session: {
      start: `${API_BASE_URL}/api/session/start`,
      submit: (sessionId: string) => `${API_BASE_URL}/api/session/${sessionId}/submit`,
      end: (sessionId: string) => `${API_BASE_URL}/api/session/${sessionId}/end`,
    },
    questions: {
      get: (role: string) => `${API_BASE_URL}/api/questions?role=${role}`,
    },
  },
};

export default api;
