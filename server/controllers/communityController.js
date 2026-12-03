import * as spaces from '../services/communityService.js'
import { pageInfo, parsePage } from '../utils/pagination.js'
import { sendData } from '../utils/response.js'

export async function listCommunities(req, res) {
  const { limit, skip } = parsePage(req.query, 40)
  return sendData(res, await spaces.listCommunities(req.auth?.userId, '', limit, skip, req.query.joined === 'true'))
}

export async function getCommunity(req, res) {
  return sendData(res, await spaces.getCommunity(req.params.communityId, req.auth?.userId))
}

export async function listMembers(req, res) {
  const page = parsePage(req.query)
  const { rows, total } = await spaces.listMembers(req.params.communityId, page)
  return sendData(res, rows, 200, pageInfo(page, total))
}

export async function createCommunity(req, res) {
  return sendData(res, await spaces.createCommunity(req.body, req.auth.userId), 201)
}
export async function editCommunity(req, res) {
  return sendData(res, await spaces.editCommunity(req.params.communityId, req.body, req.auth.userId))
}
export async function joinCommunity(req, res) {
  return sendData(res, await spaces.setMembership(req.params.communityId, req.auth.userId, true))
}
export async function leaveCommunity(req, res) {
  return sendData(res, await spaces.setMembership(req.params.communityId, req.auth.userId, false))
}
