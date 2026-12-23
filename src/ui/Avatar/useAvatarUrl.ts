import { AVATARS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

/**
 * La URL signada d'un avatar. `useSignedUrls` agrupa les peticions de totes les cares; les URL de
 * Google passen tal qual.
 */
export function useAvatarUrl(src: string | null): string | null {
  const { data } = useSignedUrls(AVATARS, [src])
  return src === null ? null : (data.get(src) ?? null)
}
