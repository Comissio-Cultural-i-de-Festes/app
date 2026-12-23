import { useEffect, useState } from 'react'

/**
 * `navigator.onLine` com a estat de React. Amb un portal captiu diu `true`, així que només serveix
 * per triar la frase, no per decidir si s'envia.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const up = () => {
      setOnline(true)
    }
    const down = () => {
      setOnline(false)
    }
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  return online
}
