export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error)
  if (error.code === 11000) {
    return res.status(409).json({ success: false, error: { code: 'DUPLICATE', message: 'This value is already in use.' } })
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Check the values you entered.' } })
  }
  if (error.name === 'MulterError') {
    const oversized = error.code === 'LIMIT_FILE_SIZE'
    return res.status(oversized ? 413 : 400).json({
      success: false, error: { code: 'INVALID_UPLOAD', message: oversized ? 'Images must be 5 MB or smaller.' : 'Upload a single image.' },
    })
  }
  const status = error.status ?? 500
  if (status >= 500) console.error('Request error', error.name, error.code || '')
  const message = status >= 500 ? 'The server could not complete the request.' : error.message
  return res.status(status).json({ success: false, error: { code: error.code || 'REQUEST_ERROR', message, details: error.details } })
}
