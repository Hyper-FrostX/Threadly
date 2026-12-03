import { search } from '../services/searchService.js'
import { textField } from '../utils/input.js'
import { parsePage } from '../utils/pagination.js'
import { sendData } from '../utils/response.js'

export async function searchAll(req, res) {
  const query = textField(req.query.q ?? '', 'Search', 0, 100)
  return sendData(res, await search(query, parsePage(req.query, 12), req.auth?.userId))
}
