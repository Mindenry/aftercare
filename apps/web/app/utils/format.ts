const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'at', 'by'])

export function titleCase(value: string): string {
  const words = value
    .toLowerCase()
    .split(/[\s_]+/)
    .filter(Boolean)
  return words
    .map((word, index) =>
      index > 0 && index < words.length - 1 && SMALL_WORDS.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ')
}

export function statusLabel(value: string | null | undefined): string {
  if (!value) return 'Unknown'
  return titleCase(value)
}

/** Tone mapping shared by case, work-order, SLA and warranty statuses. */
export function statusTone(
  value: string | null | undefined,
): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info' {
  if (!value) return 'neutral'
  if (['COMPLETED', 'CLOSED', 'RESOLVED', 'MET', 'ACTIVE', 'APPROVED', 'PASSED'].includes(value)) {
    return 'success'
  }
  if (['ESCALATED', 'BREACHED', 'FAILED_INSPECTION', 'REJECTED', 'VOID', 'EXPIRED', 'FAILED'].includes(value)) {
    return 'danger'
  }
  if (['WAITING_FOR_CUSTOMER', 'WAITING_FOR_PARTS', 'AT_RISK', 'PENDING', 'PENDING_INSPECTION', 'PAUSED'].includes(value)) {
    return 'warning'
  }
  if (['IN_PROGRESS', 'EN_ROUTE', 'ON_SITE', 'ACCEPTED', 'ASSIGNED', 'CONFIRMED'].includes(value)) {
    return 'info'
  }
  if (['NEW', 'TRIAGED', 'READY', 'SCHEDULED', 'DRAFT', 'REOPENED'].includes(value)) {
    return 'accent'
  }
  return 'neutral'
}

export function priorityTone(
  value: string | null | undefined,
): 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info' {
  if (value === 'URGENT') return 'danger'
  if (value === 'HIGH') return 'warning'
  if (value === 'MEDIUM') return 'info'
  return 'neutral'
}

export function formatDate(value: string | Date | null | undefined, timezone = 'Asia/Bangkok'): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: timezone,
  }).format(date)
}

export function formatDateTime(value: string | Date | null | undefined, timezone = 'Asia/Bangkok'): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(date)
}

export function formatTime(value: string | Date | null | undefined, timezone = 'Asia/Bangkok'): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(date)
}

export function relativeTime(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (abs < 60) return formatter.format(seconds, 'second')
  if (abs < 3600) return formatter.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return formatter.format(Math.round(seconds / 3600), 'hour')
  if (abs < 2_592_000) return formatter.format(Math.round(seconds / 86_400), 'day')
  return formatDate(date)
}

export function formatMoney(
  value: string | number | null | undefined,
  currency = 'THB',
): string {
  if (value === null || value === undefined || value === '') return '—'
  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(amount)) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function initials(firstName?: string | null, lastName?: string | null): string {
  return `${(firstName ?? '').charAt(0)}${(lastName ?? '').charAt(0)}`.toUpperCase() || '?'
}

export function fullName(person: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  if (!person) return '—'
  return `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() || '—'
}

export function monthDay(value: string | Date | null | undefined, timezone = 'Asia/Bangkok'): string {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).formatToParts(date)
  const weekday = parts.find((part) => part.type === 'weekday')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  return `${weekday} ${day} ${month}`
}
