import { formatDate, formatDateTime } from '@/lib/format'
import type { AuditActor, AuditEvent } from '@/lib/types'

// Who acted, when it wasn't a signed-in staff member.
export const ACTOR_LABELS: Record<AuditActor, string> = {
  staff: 'Staff',
  website: 'Website form',
  mailchimp: 'Mailchimp',
  system: 'System',
  anonymous: 'Not signed in',
}

export const actorName = (e: Pick<AuditEvent, 'actor' | 'staff'>) =>
  e.actor === 'staff' ? (e.staff?.name ?? 'A staff member') : ACTOR_LABELS[e.actor]

// Where the record an action was on can be opened, if anywhere.
export function entityHref(entity: AuditEvent['entity']): string | null {
  if (!entity) return null
  const id = encodeURIComponent(entity.id)
  switch (entity.type) {
    case 'guest':
      return `/guests/${id}`
    case 'stay':
      return `/stays?stay=${id}`
    case 'lead':
      return `/leads/${id}`
    case 'company':
      return `/companies/${id}`
    case 'feedback':
      return `/feedback/${id}`
    case 'employee':
      return `/feedback/employees/${id}`
    case 'voucher':
      return `/vouchers/${id}`
    case 'campaign':
      return `/campaigns/${id}`
    case 'contactImport':
      return `/settings/contact-imports/${id}`
    case 'staff':
      return '/settings/staff-users'
    case 'hotel':
      return '/settings/hotels'
    case 'occasion':
      return '/settings/occasions'
    case 'tag':
      return '/settings/tags'
    default:
      return null
  }
}

const ENTITY_WORDS: Partial<Record<string, string>> = {
  guest: 'Guest',
  stay: 'Stay',
  lead: 'Lead',
  company: 'Company',
  feedback: 'Feedback',
  employee: 'Employee',
  voucher: 'Voucher',
  campaign: 'Campaign',
  staff: 'Staff user',
  hotel: 'Hotel',
  occasion: 'Occasion',
  tag: 'Tag',
  contactImport: 'Contact import',
  bookingImport: 'Booking import',
}

// "Ann Perera", or "Guest #12" when it had no name
export const entityName = (entity: NonNullable<AuditEvent['entity']>) =>
  entity.label || `${ENTITY_WORDS[entity.type] ?? 'Record'} #${entity.id}`

// The extras kept with an event, in words: "Channel: email", "Added: 120"
const META_LABELS: Record<string, string> = {
  channel: 'Channel',
  username: 'Username tried',
  reason: 'Why',
  removeId: 'Guest merged away',
  b: 'Other guest',
  failed: 'The request failed part-way',
}
export function metaLines(meta: AuditEvent['meta'], names: Record<string, string> = {}): { label: string; value: string }[] {
  if (!meta) return []
  return Object.entries(meta).map(([k, v]) => ({
    label: META_LABELS[k] ?? sentence(k.replace(/([A-Z])/g, ' $1')),
    value:
      k === 'failed'
        ? 'Yes'
        : names[k]
          ? `${names[k]} (#${String(v)})`
          : typeof v === 'number'
            ? v.toLocaleString('en-GB')
            : String(v),
  }))
}

const sentence = (s: string) => {
  const t = s.trim().toLowerCase()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const CODE = /^[a-z]+(_[a-z]+)+$/ // a stored choice such as 'repeat_guest'

// A recorded value as text: "—" for empty, Yes / No, dates as dates.
export function formatAuditValue(value: unknown, name?: string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  if (name) return name
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') {
    if (ISO_DAY.test(value)) return formatDate(value)
    if (ISO_TIME.test(value)) return formatDateTime(value)
    if (CODE.test(value)) return value.replace(/_/g, ' ')
    return value
  }
  return JSON.stringify(value)
}
