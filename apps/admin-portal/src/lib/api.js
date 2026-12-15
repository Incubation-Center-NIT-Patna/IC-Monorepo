import axios from 'axios';
import { getApiBaseUrl } from './env';

/**
 * Centralized Axios instance for Admin Portal
 * Connects to Fastify API with session cookie credentials
 */
const API_BASE_URL = getApiBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request interceptor
apiClient.interceptors.request.use(
  (config) => {
    // Session token is passed via HttpOnly cookies (withCredentials: true)
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export class ApiError extends Error {
  constructor(message, { status = 500, data = null, response = undefined } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.response = response;
  }
}

function formatErrorMessage(error) {
  const raw =
    error.response?.data?.error?.message ??
    error.response?.data?.error ??
    error.response?.data?.message ??
    error.message;

  if (typeof raw === 'string' && raw.trim()) {
    return raw;
  }

  if (raw && typeof raw === 'object') {
    const formErrors = Array.isArray(raw.formErrors) ? raw.formErrors : [];
    const fieldErrors =
      raw.fieldErrors && typeof raw.fieldErrors === 'object'
        ? Object.entries(raw.fieldErrors).flatMap(([field, msgs]) =>
            Array.isArray(msgs) ? msgs.map((m) => `${field}: ${m}`) : []
          )
        : [];
    const combined = [...formErrors, ...fieldErrors].filter(Boolean);
    if (combined.length > 0) {
      return combined.join(', ');
    }
  }

  return 'An unexpected error occurred';
}

// Response interceptor for unified error formatting and session expiration
apiClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    const apiError = new ApiError(formatErrorMessage(error), {
      status: error.response?.status || 500,
      data: error.response?.data || null,
      response: error.response,
    });

    // If 401 Unauthorized occurs on protected routes (session expired)
    if (error.response?.status === 401) {
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        console.warn('[API Client] Unauthorized request. Session may be expired.');
      }
    }

    return Promise.reject(apiError);
  }
);

export default apiClient;

