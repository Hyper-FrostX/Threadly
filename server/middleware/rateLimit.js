import { rateLimit } from 'express-rate-limit'

export function limitRequests(limit, windowMs, keyGenerator) {
  return rateLimit({
    limit, windowMs, ...(keyGenerator ? { keyGenerator } : {}), standardHeaders: 'draft-8', legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again shortly.' } },
  })
}
