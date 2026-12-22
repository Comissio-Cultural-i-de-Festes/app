import { COVERS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

/**
 * Una entrada de cau per portada, perquè afegir-ne una no torni a signar les altres.
 */
export function useCovers(paths: readonly (string | null)[]) {
  return useSignedUrls(COVERS, paths)
}
