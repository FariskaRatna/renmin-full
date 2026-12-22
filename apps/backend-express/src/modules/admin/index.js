import { Router } from 'express'

import { writeJson } from '../../http/respond.js'
import { createRolesRouter } from '../roles/index.js'
import { createRoadmapRouter } from '../roadmap/index.js'
import { createUsersRouter } from '../users/index.js'
import { createPaurRouter } from '../users/paur.js'

export function createAdminRouter({ pool, config }) {
  const router = Router()

  router.use(createRolesRouter({ pool, config }))
  router.use(createRoadmapRouter({ pool, config }))

  const denyDelegation = (req, res) => {
    writeJson(res, 403, { error: 'access_denied' })
  }
  router.all('/delegations', denyDelegation)
  router.all('/delegations/*splat', denyDelegation)
  router.all('/delegation-candidates', denyDelegation)

  router.use(createUsersRouter({ pool, config }))
  // R5H4: keanggotaan Paur, sesudah /users seperti PaurRoutes di router.go.
  router.use(createPaurRouter({ pool, config }))

  return router
}
