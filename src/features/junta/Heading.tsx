import { Link } from 'react-router'

/** El títol d'una secció de la portada de la junta, i el que s'hi pot crear. */
export function Heading({
  title,
  sub,
  aside,
  accio,
}: {
  readonly title: string
  readonly sub?: string
  readonly aside?: string | undefined
  readonly accio?: { readonly to: string; readonly label: string }
}) {
  return (
    <div className="px-[var(--ds-gutter)] pt-14">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5">
        <h2 className="display text-d-s">{title}</h2>
        {aside === undefined ? null : (
          <span className="flex-none text-md font-semibold text-fg-muted">{aside}</span>
        )}
        {accio === undefined ? null : (
          <Link
            to={accio.to}
            className="inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline underline-offset-4"
          >
            {accio.label}
          </Link>
        )}
      </div>
      {sub === undefined ? null : (
        <p className="mt-3 text-md text-fg-muted [text-wrap:pretty]">{sub}</p>
      )}
    </div>
  )
}
