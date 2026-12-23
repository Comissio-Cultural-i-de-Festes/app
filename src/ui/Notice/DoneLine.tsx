/**
 * La línia de «ha anat bé». El `<p role="status">` es pinta sempre, buit si cal: el lector de
 * pantalla ha de tenir la regió abans que hi arribi el text.
 */

const SIZES = { md: 'text-md', sm: 'text-sm' } as const

export function DoneLine({
  message,
  size = 'md',
  className = '',
}: {
  /** El text, o `null` quan encara no hi ha res a confirmar. */
  readonly message: string | null
  readonly size?: keyof typeof SIZES
  /** El coixí, que el decideix qui la col·loca. */
  readonly className?: string
}) {
  return (
    <p
      role="status"
      className={
        message === null
          ? ''
          : `${SIZES[size]} font-bold text-success [text-wrap:pretty] ${className}`
      }
    >
      {message ?? ''}
    </p>
  )
}
