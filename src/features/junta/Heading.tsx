/** El títol d'una secció del rebedor de la junta. */
export function Heading({
  title,
  sub,
  aside,
}: {
  readonly title: string
  readonly sub?: string
  readonly aside?: string | undefined
}) {
  return (
    <div className={`pt-14 px-[var(--ds-gutter)]`}>
      <div className="flex items-baseline justify-between gap-5">
        <h2 className="display text-d-s">{title}</h2>
        {aside === undefined ? null : (
          <span className="flex-none text-md font-semibold text-fg-muted">{aside}</span>
        )}
      </div>
      {sub === undefined ? null : (
        <p className="mt-3 text-md text-fg-muted [text-wrap:pretty]">{sub}</p>
      )}
    </div>
  )
}
