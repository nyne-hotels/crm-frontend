import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuditEvent, useAuditLog, useAuditLogOptions, type AuditLogFilter } from '@/hooks/use-audit-log'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { errorMessage } from '@/lib/api'
import { ACTOR_LABELS, actorName, entityHref, entityName, formatAuditValue, metaLines } from '@/lib/audit'
import { formatCount, formatDateTime, plural } from '@/lib/format'
import type { AuditActor, AuditChange, AuditEvent, AuditEventDetail } from '@/lib/types'
import { cn } from '@/lib/utils'

const ANY = 'any'
// "Who" is a staff member (staff-3) or one of the other actors (website …)
const OTHER_ACTORS: AuditActor[] = ['website', 'mailchimp', 'system', 'anonymous']

// The filters live in the address, so a view can be shared or reloaded:
// ?who=staff-3&area=leads&from=2026-12-01&event=812
const FILTER_KEYS = ['q', 'who', 'area', 'action', 'from', 'to'] as const
type FilterKey = (typeof FILTER_KEYS)[number]

// Settings → Audit log (admin): every action taken through the CRM, newest
// first – who did it, what they did, on which record. Opening one shows what
// it changed, field by field.
export function AuditLogPage() {
  const [params, setParams] = useSearchParams()
  const value = (k: FilterKey) => params.get(k) ?? ''
  const page = Number(params.get('page')) || 1
  const openId = Number(params.get('event')) || null
  const [search, setSearch] = useState(value('q'))
  const q = useDebouncedValue(search.trim(), 250)

  const update = (next: Partial<Record<FilterKey | 'page' | 'event', string | null>>) => {
    const merged = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) merged.set(k, v)
      else merged.delete(k)
    }
    // a new filter starts again at page 1
    if (!('page' in next) && !('event' in next)) merged.delete('page')
    setParams(merged, { replace: true })
  }
  useEffect(() => {
    if (q !== value('q')) update({ q })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the typed text settles
  }, [q])

  const who = value('who')
  const filter: AuditLogFilter = {
    q: value('q') || undefined,
    staffId: who.startsWith('staff-') ? who.slice('staff-'.length) : undefined,
    actor: OTHER_ACTORS.includes(who as AuditActor) ? who : undefined,
    area: value('area') || undefined,
    action: value('action') || undefined,
    from: value('from') || undefined,
    to: value('to') || undefined,
    page,
  }
  const { data, isPending, isError, isPlaceholderData } = useAuditLog(filter)
  const { data: options } = useAuditLogOptions()
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const filtered = FILTER_KEYS.some((k) => value(k))
  const actions = (options?.actions ?? []).filter((a) => !filter.area || a.area === filter.area)

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Everything done through the CRM: who did it, what they did and to which record, newest first. Open an entry to see
        what it changed. The log can't be edited or deleted.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search by record, staff member, username or IP address"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
            aria-label="Search the audit log"
          />
        </div>
        <Select value={who || ANY} onValueChange={(v) => update({ who: v === ANY ? null : v })}>
          <SelectTrigger className="w-44" aria-label="Filter by who">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Anyone</SelectItem>
            {options?.staff.map((s) => (
              <SelectItem key={s.id} value={`staff-${s.id}`}>
                {s.name ?? `Staff #${s.id}`}
                {!s.isActive && <span className="text-muted-foreground"> (inactive)</span>}
              </SelectItem>
            ))}
            <SelectSeparator />
            {OTHER_ACTORS.map((a) => (
              <SelectItem key={a} value={a}>
                {ACTOR_LABELS[a]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filter.area ?? ANY} onValueChange={(v) => update({ area: v === ANY ? null : v, action: null })}>
          <SelectTrigger className="w-44" aria-label="Filter by area">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All areas</SelectItem>
            {options?.areas.map((a) => (
              <SelectItem key={a.key} value={a.key}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filter.action ?? ANY} onValueChange={(v) => update({ action: v === ANY ? null : v })}>
          <SelectTrigger className="w-56" aria-label="Filter by action">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All actions</SelectItem>
            {actions.map((a) => (
              <SelectItem key={a.key} value={a.key}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Input
            type="date"
            className="w-38"
            value={value('from')}
            max={value('to') || undefined}
            onChange={(e) => update({ from: e.target.value })}
            aria-label="From"
          />
          to
          <Input
            type="date"
            className="w-38"
            value={value('to')}
            min={value('from') || undefined}
            onChange={(e) => update({ to: e.target.value })}
            aria-label="To"
          />
        </div>
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('')
              update({ q: null, who: null, area: null, action: null, from: null, to: null })
            }}
          >
            <XIcon /> Clear
          </Button>
        )}
      </div>

      <div className={cn('rounded-md border transition-opacity', isPlaceholderData && 'opacity-60')}>
        {isPending ? (
          <Message>Loading…</Message>
        ) : isError ? (
          <Message className="text-destructive">Couldn't load the audit log.</Message>
        ) : data.rows.length === 0 ? (
          <Message>{filtered ? 'Nothing in the log matches these filters.' : 'Nothing has been logged yet.'}</Message>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Record</TableHead>
                <TableHead className="text-right">Changes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((e) => (
                <TableRow
                  key={e.id}
                  className="cursor-pointer"
                  onClick={() => update({ event: String(e.id) })}
                  data-state={openId === e.id ? 'selected' : undefined}
                >
                  <TableCell className="whitespace-nowrap tabular-nums">{formatDateTime(e.occurredAt)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className={cn(e.actor !== 'staff' && 'text-muted-foreground')}>{actorName(e)}</span>
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="text-left font-medium hover:underline"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        update({ event: String(e.id) })
                      }}
                    >
                      {e.actionLabel}
                    </button>
                    <span className="block text-xs text-muted-foreground">{e.areaLabel}</span>
                  </TableCell>
                  <TableCell className="max-w-72">
                    <RecordLink entity={e.entity} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {e.meta?.failed ? (
                      <Badge variant="outline" className="text-destructive">
                        Failed
                      </Badge>
                    ) : e.changeCount ? (
                      formatCount(e.changeCount)
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {data && data.total > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span className="tabular-nums">{plural(data.total, 'entry', 'entries')}</span>
          {data.total > data.pageSize && (
            <div className="flex items-center gap-2">
              <span className="tabular-nums">
                Page {formatCount(data.page)} of {formatCount(pages)}
              </span>
              <Button
                variant="outline"
                size="icon"
                disabled={page <= 1}
                onClick={() => update({ page: String(page - 1) })}
                aria-label="Previous page"
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={page >= pages}
                onClick={() => update({ page: String(page + 1) })}
                aria-label="Next page"
              >
                <ChevronRightIcon />
              </Button>
            </div>
          )}
        </div>
      )}

      <AuditEventSheet id={openId} onClose={() => update({ event: null })} />
    </div>
  )
}

function RecordLink({ entity }: { entity: AuditEvent['entity'] }) {
  if (!entity) return <span className="text-muted-foreground">—</span>
  const href = entityHref(entity)
  const name = entityName(entity)
  return href ? (
    <Link to={href} className="block truncate hover:underline" onClick={(e) => e.stopPropagation()}>
      {name}
    </Link>
  ) : (
    <span className="block truncate">{name}</span>
  )
}

// ---------- one entry: who, when, from where, and what it changed ----------
function AuditEventSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { data, isPending, error } = useAuditEvent(id)
  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl">
        {isPending ? (
          <div className="grid gap-3 p-4">
            <SheetTitle className="sr-only">Loading entry</SheetTitle>
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-72" />
            <Skeleton className="h-48" />
          </div>
        ) : error || !data ? (
          <div className="p-4">
            <SheetTitle>Entry not found</SheetTitle>
            <SheetDescription className="mt-2">{errorMessage(error)}</SheetDescription>
          </div>
        ) : (
          <AuditEventDetailView event={data} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function AuditEventDetailView({ event }: { event: AuditEventDetail }) {
  const details = [
    { label: 'Record', value: <RecordLink entity={event.entity} /> },
    { label: 'Area', value: event.areaLabel },
    ...metaLines(event.meta, event.metaNames).map((m) => ({ label: m.label, value: m.value })),
    { label: 'IP address', value: event.ipAddress ?? '—' },
    { label: 'Browser', value: event.userAgent ?? '—' },
  ]
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>{event.actionLabel}</SheetTitle>
        <SheetDescription>
          {actorName(event)} · {formatDateTime(event.occurredAt)}
        </SheetDescription>
      </SheetHeader>
      <div className="grid gap-6 p-4">
        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
          {details.map((d) => (
            <div key={d.label} className="contents">
              <dt className="text-muted-foreground">{d.label}</dt>
              <dd className="min-w-0 break-words">{d.value}</dd>
            </div>
          ))}
        </dl>

        <section className="grid gap-3">
          <h3 className="text-sm font-semibold">What changed</h3>
          {event.changes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{noChangesText(event)}</p>
          ) : (
            event.changes.map((c) => <ChangeCard key={c.id} change={c} />)
          )}
        </section>
      </div>
    </>
  )
}

// Why an entry may show no field changes.
function noChangesText(event: AuditEvent) {
  if (event.area === 'account') return 'Sign-ins and passwords are kept by the sign-in system, not as CRM fields.'
  if (event.meta && ['added', 'created', 'updated'].some((k) => k in event.meta!))
    return 'An import keeps its own history: open the import to see each row.'
  if (event.action === 'voucher.pdf' || event.action === 'marketing.export' || event.action === 'voucher.email')
    return 'Nothing in the CRM changed: this is a record that it happened.'
  return 'Nothing in the CRM changed.'
}

const OP_WORDS: Record<AuditChange['op'], string> = { insert: 'Added', update: 'Changed', delete: 'Removed' }

function ChangeCard({ change }: { change: AuditChange }) {
  const showOld = change.op !== 'insert'
  const showNew = change.op !== 'delete'
  return (
    <div className="rounded-md border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5 text-sm">
        <span className="font-medium">
          {OP_WORDS[change.op]} · {change.tableLabel}
        </span>
        {change.rowId && <span className="text-xs text-muted-foreground tabular-nums">#{change.rowId}</span>}
      </div>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-36">Field</TableHead>
            {showOld && <TableHead>{showNew ? 'Before' : 'Was'}</TableHead>}
            {showNew && <TableHead>{showOld ? 'After' : 'Value'}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {change.fields.map((f) => (
            <TableRow key={f.column}>
              <TableCell className="align-top text-muted-foreground">{f.label}</TableCell>
              {showOld && (
                <TableCell
                  className={cn(
                    'align-top break-words whitespace-pre-wrap',
                    showNew && 'text-muted-foreground line-through decoration-muted-foreground/40',
                  )}
                >
                  {formatAuditValue(f.old, f.oldName)}
                </TableCell>
              )}
              {showNew && (
                <TableCell className="align-top break-words whitespace-pre-wrap">{formatAuditValue(f.new, f.newName)}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function Message({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('flex h-24 items-center justify-center text-sm text-muted-foreground', className)}>{children}</p>
}
