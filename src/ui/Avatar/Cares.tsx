import { Avatar } from './Avatar'

/**
 * Unes quantes cares, l'una sobre l'altra.
 *
 * Cada una retallada del fons amb una vora del seu color, perquè es llegeixin com
 * una pila de persones i no com una taca. La vora és `--vora`, que la posa qui
 * les pinta sobre un color; sense, la de la paret.
 *
 * Hi eren escrites a mà a quatre pantalles, amb quatre mides de vora i dos
 * solapaments.
 */
export function Cares({
  faces,
  size,
  max = 5,
  className = '',
}: {
  readonly faces: readonly { readonly user_id: string; readonly avatar_url: string | null }[]
  readonly size: number
  readonly max?: number
  readonly className?: string
}) {
  const shown = faces.slice(0, max)
  if (shown.length === 0) return null
  return (
    <span className={`flex items-center ${className}`}>
      {shown.map((face, index) => (
        <span
          key={face.user_id}
          className="relative rounded-full border-2 border-[var(--vora,var(--ds-bg-app))] [box-sizing:content-box]"
          style={{ marginLeft: index === 0 ? 0 : -size * 0.32, zIndex: max - index }}
        >
          <Avatar src={face.avatar_url} size={size} />
        </span>
      ))}
    </span>
  )
}
