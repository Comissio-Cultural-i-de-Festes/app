import { preloadJuntaStrings } from '@/i18n/junta'

/**
 * Demana per avançat, amb xarxa, el que caldrà a la porta: sobretot el wasm del lector de QR, que
 * no és a la precache. També les quatre pantalles del rebedor i els seus textos.
 * Mai sense xarxa: un `import()` fallat pot quedar recordat fins que es recarregui la pàgina.
 */
export function preloadDoor(): Promise<unknown> {
  if (!navigator.onLine) return Promise.resolve()
  return Promise.allSettled([
    import('@/features/junta/JuntaHome'),
    import('./ScannerScreen'),
    import('./ManualScreen'),
    import('./PointsScreen'),
    import('@/features/junta/GimcanaValidateScreen'),
    import('@/features/junta/PaymentsScreen'),
    import('@/features/junta/MembersScreen'),
    import('@/features/junta/InvitesScreen'),
    import('@/features/junta/CheckinsScreen'),
    import('./decoder').then((m) => m.warmDecoder()),
    preloadJuntaStrings(),
  ])
}
