import axios from 'axios'
import { API_BASE_URL } from '../utils/constants.js'

export const API_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin

export class ApiError extends Error {
  constructor(message, { status, code } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const api = axios.create({ baseURL: API_BASE_URL, timeout: 15000, withCredentials: true })
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const detail = error.response?.data?.error
    if (error.response?.status === 401 && detail?.code === 'AUTH_REQUIRED' && error.config?.url !== '/auth/me') {
      window.dispatchEvent(new Event('socialecho:auth-required'))
    }
    return Promise.reject(new ApiError(detail?.message || error.message || 'Request failed.', {
      status: error.response?.status, code: detail?.code,
    }))
  },
)

export function unwrapResponse(response) {
  return response.data?.data ?? response.data
}

export default api
