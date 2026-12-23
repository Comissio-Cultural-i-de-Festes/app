import { useEffect } from 'react'
import { useNavigate } from 'react-router'

import { rememberInvite } from './pendingInvite'
import { takeReturn } from './returnTo'
import { readInviteCode } from './useInvite'

/**
 * Penja de l'Inici, darrere de `RequireOnboarding`, perquè un usuari nou arribi a la fitxa després
 * de `/primer-cop`. El `?codi=` es desa abans de navegar, o el bescanvi el perdria.
 */
export function ReturnToLink() {
  const navigate = useNavigate()

  useEffect(() => {
    const path = takeReturn()
    if (path === null) return
    const code = readInviteCode()
    if (code !== null) rememberInvite(code)
    void navigate(path, { replace: true })
  }, [navigate])

  return null
}
