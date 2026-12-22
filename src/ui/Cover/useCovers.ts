import { COVERS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

/**
 * URL signades per a un conjunt de camins de portada, com a cerca de camí a URL.
 *
 * Una entrada de memòria cau per portada en lloc de per conjunt: un esdeveniment
 * nou a la pantalla inicial signa la portada d'aquell esdeveniment i deixa
 * intactes les URL de les altres —i la còpia que té el navegador de les imatges
 * que hi ha darrere. Quant dura una signatura i per què tornar a l'app no la
 * substitueix és a `lib/signedQuery.ts`. Una cerca i no un array: qui crida té
 * l'esdeveniment, no un índex.
 */
export function useCovers(paths: readonly (string | null)[]) {
  return useSignedUrls(COVERS, paths)
}
