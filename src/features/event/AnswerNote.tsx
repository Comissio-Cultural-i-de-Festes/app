import type { ComponentProps } from 'react'

import { SendNote } from '@/features/shell/SendNote'

/**
 * La línia sota el «sí» quan la resposta no surt. No es posa en cua: `set_attendance` no és
 * idempotent i un «sí» enviat hores després pot caure a la llista d'espera sense que ningú ho vegi.
 */

const ANSWER_WORDS = {
  paused: 'event.ask.paused',
  slow: 'event.ask.slow',
  offline: 'event.ask.offline',
} as const

export function AnswerNote({
  answer,
}: {
  readonly answer: ComponentProps<typeof SendNote>['send']
}) {
  return <SendNote send={answer} words={ANSWER_WORDS} />
}
