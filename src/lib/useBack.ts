import { type MouseEvent, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'

/**
 * Enrere de debò, o al destí fix si és la primera pàgina (un enllaç compartit). Es mira
 * `history.state.idx`, que un `replace` conserva. L'`onClick` va en un `<Link to={fallback}>`.
 */
export function canGoBack(): boolean {
  const state = window.history.state as { idx?: unknown } | null
  const idx = state?.idx
  return typeof idx === 'number' && idx > 0
}

export function useBack(fallback = '/') {
  const navigate = useNavigate()
  const mounted = useRef(false)

  // Una mutació pot acabar quan ja has marxat: un cop desmuntada, `back()` no fa res.
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const leave = () => void (canGoBack() ? navigate(-1) : navigate(fallback, { replace: true }))

  return {
    back: () => {
      if (mounted.current) leave()
    },
    replace: () => {
      if (mounted.current) void navigate(fallback, { replace: true })
    },
    // S'atura sempre l'enllaç: un push al pare faria un bucle amb la fletxa del pare.
    onClick: (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      event.preventDefault()
      leave()
    },
  }
}
