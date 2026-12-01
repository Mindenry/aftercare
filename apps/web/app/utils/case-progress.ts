/** Case progress shared by the spine and anything else that has to place a case. */

export const CASE_STAGES = ['Reported', 'Triaged', 'Visit', 'Repair', 'Report'] as const

const STAGE_OF: Record<string, number> = {
  NEW: 0,
  REOPENED: 0,
  TRIAGED: 1,
  APPROVED: 1,
  IN_PROGRESS: 2,
  WAITING_FOR_CUSTOMER: 2,
  WAITING_FOR_PARTS: 2,
  ESCALATED: 2,
  RESOLVED: 3,
  CLOSED: 4,
}

export const TERMINAL_CASE_STATUSES = new Set(['REJECTED', 'CANCELLED'])

export function isTerminalCase(status: string): boolean {
  return TERMINAL_CASE_STATUSES.has(status)
}

export function caseStage(status: string): number {
  return STAGE_OF[status] ?? 0
}

/**
 * The last stage a terminal case actually reached, from its status history.
 * Null when the history cannot prove a stage, so the UI never guesses.
 */
export function terminalCaseStage(history: ReadonlyArray<{ toStatus: string }>): number | null {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const to = history[index]?.toStatus
    if (!to || TERMINAL_CASE_STATUSES.has(to)) continue
    const stage = STAGE_OF[to]
    if (stage !== undefined) return stage
  }
  return null
}
