import { type UseQueryResult, useQueries, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo } from 'react'

import { SIGNED_TTL_SECONDS, signedKey } from './signedQuery'
import { signedUrlQuery } from './storage'

/**
 * Les URL signades d'uns quants camins com un `Map`, amb una consulta per camí; les URL absolutes
 * passen tal qual. Una de més d'una hora es tracta com si no hi fos i es torna a demanar, encara
 * que la pantalla porti oberta tota la nit.
 */

const TTL_MS = SIGNED_TTL_SECONDS * 1000

function isAbsolute(src: string): boolean {
  return src.startsWith('http://') || src.startsWith('https://')
}

interface Combined {
  readonly urls: Map<string, string>
  /** Camins amb una URL de més d'una hora, i per tant sense mostrar. */
  readonly expired: readonly string[]
  /** Quan caduca la primera de les que es mostren, o `null` si no n'hi ha. */
  readonly nextExpiry: number | null
}

export function useSignedUrls(
  bucket: string,
  paths: readonly (string | null)[],
): { readonly data: Map<string, string> } {
  const key = [...new Set(paths.filter((p): p is string => p !== null && p !== ''))].join('\n')

  const { stored, absolute } = useMemo(() => {
    const all = key === '' ? [] : key.split('\n')
    return { stored: all.filter((p) => !isAbsolute(p)), absolute: all.filter(isAbsolute) }
  }, [key])

  const combine = useCallback(
    (results: UseQueryResult<string | null>[]): Combined => {
      const urls = new Map<string, string>()
      for (const url of absolute) urls.set(url, url)
      const expired: string[] = []
      let nextExpiry: number | null = null
      const oldest = Date.now() - TTL_MS
      results.forEach((result, i) => {
        const path = stored[i]
        if (path === undefined || typeof result.data !== 'string') return
        if (result.dataUpdatedAt > oldest) {
          urls.set(path, result.data)
          const at = result.dataUpdatedAt + TTL_MS
          if (nextExpiry === null || at < nextExpiry) nextExpiry = at
        } else expired.push(path)
      })
      return { urls, expired, nextExpiry }
    },
    [stored, absolute],
  )

  const { urls, expired, nextExpiry } = useQueries({
    queries: stored.map((path) => signedUrlQuery(bucket, path)),
    combine,
  })

  const client = useQueryClient()
  const expiredKey = expired.join('\n')
  useEffect(() => {
    if (expiredKey === '') return
    const keys = new Set(expiredKey.split('\n'))
    // `cancelRefetch: false`: una que ja s'està demanant —la del muntatge— no
    // s'ha de cancel·lar per tornar-la a començar.
    void client.invalidateQueries(
      {
        predicate: ({ queryKey }) =>
          queryKey[1] === bucket && typeof queryKey[2] === 'string' && keys.has(queryKey[2]),
        queryKey: signedKey(bucket),
      },
      { cancelRefetch: false },
    )
  }, [client, bucket, expiredKey])

  // Sense render nou ningú veuria la caducitat: un temporitzador la renova.
  useEffect(() => {
    if (nextExpiry === null) return
    const renew = () => {
      const oldest = Date.now() - TTL_MS
      const mine = new Set(stored)
      void client.invalidateQueries(
        {
          queryKey: signedKey(bucket),
          predicate: (query) =>
            typeof query.queryKey[2] === 'string' &&
            mine.has(query.queryKey[2]) &&
            query.state.dataUpdatedAt <= oldest,
        },
        { cancelRefetch: false },
      )
    }
    // Amagada no es renova, per no tornar a baixar fotos que ningú mira.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      document.removeEventListener('visibilitychange', onVisible)
      renew()
    }
    const timer = setTimeout(
      () => {
        if (document.visibilityState === 'visible') renew()
        else document.addEventListener('visibilitychange', onVisible)
      },
      Math.max(0, nextExpiry - Date.now()),
    )
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [client, bucket, stored, nextExpiry])

  return { data: urls }
}
