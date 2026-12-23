import { Avatar } from './Avatar'

/** Cares apilades amb vora (`--vora`). */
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
