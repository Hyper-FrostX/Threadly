import { httpError } from './httpError.js'

export function parsePage(query, defaultLimit = 20) {
  const page = query.page === undefined ? 1 : Number(query.page)
  const limit = query.limit === undefined ? defaultLimit : Number(query.limit)
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw httpError(400, 'INVALID_PAGINATION', 'Use a positive page number and a limit from 1 to 100.')
  }
  return { page, limit, skip: (page - 1) * limit }
}

export function parsePostListQuery(query) {
  const sort = query.sort || 'latest'
  if (!['latest', 'popular', 'trending'].includes(sort)) {
    throw httpError(400, 'INVALID_SORT', 'sort must be latest, popular, or trending.')
  }
  return { ...parsePage(query, 10), sort }
}

export function pageInfo({ page, limit, skip }, total) {
  return { page, limit, total, pages: Math.ceil(total / limit), hasNextPage: skip + limit < total, hasPreviousPage: page > 1 }
}
