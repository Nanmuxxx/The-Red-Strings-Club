import type { BartenderResponse, StoryContext } from '../../domain/model'
import { ordering } from '../../domain/model'
import { themeFor } from '../../engines/emotion'

export interface AIProvider {
  readonly id: string
  respond(context: StoryContext, signal?: AbortSignal): Promise<BartenderResponse>
}

/** Synchronous suggestion for the local tuning screen. No I/O or storage. */
export function suggestLocal(story: string): BartenderResponse {
  const theme = themeFor(story)
  const [lead, companion] = theme.keys
  return {
    provider: 'offline-rules-v1', kind: 'local-rules', line: theme.q,
    emotion: {
      source: 'suggested', lead,
      levels: ordering.map(key => key === lead ? 7 : key === companion ? 3 : 0),
    },
  }
}
export const offlineProvider: AIProvider = {
  id: 'offline-rules-v1',
  async respond(context, signal) {
    signal?.throwIfAborted()
    return suggestLocal(context.text)
  },
}
