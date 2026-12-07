import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, SearchIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useMe } from '@/hooks/use-me'
import { useVouchers } from '@/hooks/use-vouchers'
import { formatCount, formatDate } from '@/lib/format'
import { can } from '@/lib/permissions'
import type { VoucherShow } from '@/lib/types'
import { cn } from '@/lib/utils'
import { voucherAmount, VOUCHER_SHOW_LABELS, VOUCHER_SHOWS } from '@/lib/vouchers'
import { VoucherStatusChip } from './voucher-badges'
import { NewVoucherDialog } from './voucher-dialogs'

// Vouchers (/vouchers): every gift voucher. "To issue" are drafts a voucher
// campaign's form started (or staff started on a lead), oldest first, waiting
// for a call to the purchaser. "New voucher" adds one by hand, for someone
// buying by phone or in person. Search finds a code however it's typed, so a
// hotel can check one a guest hands over.
export function VouchersPage() {
  const navigate = useNavigate()
  const { data: me } = useMe()
  const canEdit = can(me?.permissions, 'vouchers', 'edit')
  const [adding, setAdding] = useState(false)
  const [params, setParams] = useSearchParams()
  const showParam = params.get('show') as VoucherShow | null
  const show: VoucherShow = showParam && VOUCHER_SHOWS.includes(showParam) ? showParam : 'to_issue'
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim(), 300)
  const { data, isPending, isFetching, isError } = useVouchers({ show: q ? 'all' : show, q, page })
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  function choose(next: VoucherShow) {
    setPage(1)
    setSearch('')
    setParams(next === 'to_issue' ? {} : { show: next }, { replace: true })
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-semibold">Vouchers</h1>
        {canEdit && (
          <Button onClick={() => setAdding(true)}>
            <PlusIcon /> New voucher
          </Button>
        )}
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">
        Nyne cash vouchers. Each one from a gift voucher campaign's form starts here as a voucher to issue: call the
        purchaser for the recipient and payment, then generate its code. For someone buying by phone or in person, add
        a new voucher. Issued vouchers can be downloaded, printed and emailed, and marked redeemed when they're used.
      </p>
      <NewVoucherDialog open={adding} onOpenChange={setAdding} />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Show">
          {VOUCHER_SHOWS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={!q && show === key}
              onClick={() => choose(key)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                !q && show === key && 'border-primary bg-primary text-primary-foreground hover:bg-primary',
              )}
            >
              {VOUCHER_SHOW_LABELS[key]}
              {data && <span className="text-xs tabular-nums opacity-75">{formatCount(data.counts[key])}</span>}
            </button>
          ))}
        </div>
        <div className="relative w-full max-w-sm sm:ml-auto">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Code, name, email or phone"
            className="pl-8"
            aria-label="Find a voucher"
          />
        </div>
      </div>

      <section className="overflow-hidden rounded-lg border bg-card">
        {isPending ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : isError ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Couldn't load vouchers. Try again in a moment.</p>
        ) : !data.rows.length ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {q
              ? 'No voucher matches that search.'
              : show === 'to_issue'
                ? 'Nothing to issue. New gift voucher enquiries show here.'
                : `No ${VOUCHER_SHOW_LABELS[show].toLowerCase()} vouchers.`}
          </p>
        ) : (
          <div className={cn('overflow-x-auto', isFetching && 'opacity-60 transition-opacity')}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Code</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Valid until</TableHead>
                  <TableHead className="pr-4">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((v) => {
                  const expired = v.status === 'issued' && !!v.validUntil && v.validUntil < data.today
                  return (
                    <TableRow
                      key={v.id}
                      className="cursor-pointer"
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest('a')) navigate(`/vouchers/${v.id}`)
                      }}
                    >
                      <TableCell className="pl-4 whitespace-nowrap">
                        <Link to={`/vouchers/${v.id}`} className="font-medium tabular-nums underline-offset-4 hover:underline">
                          {v.code ?? <span className="font-normal text-muted-foreground italic">Not issued</span>}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {v.status === 'draft'
                            ? `${v.campaign ? 'Enquired' : 'Started'} ${formatDate(v.createdAt)}`
                            : (v.campaign?.name ?? (v.leadId ? 'From a lead' : 'Added by hand'))}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-52 truncate">{v.purchaser.name ?? 'No name'}</TableCell>
                      <TableCell className="max-w-52 truncate">
                        {v.recipient ? (v.recipient.name ?? 'No name') : <span className="text-muted-foreground">To ask</span>}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {v.amount != null ? (
                          voucherAmount(v.amount, v.currency)
                        ) : v.intendedValue != null ? (
                          <span className="text-muted-foreground" title="What the form said">
                            ~{voucherAmount(v.intendedValue, v.currency)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">–</span>
                        )}
                      </TableCell>
                      <TableCell className={cn('whitespace-nowrap', expired && 'text-destructive')}>
                        {v.validUntil ? formatDate(v.validUntil) : <span className="text-muted-foreground">–</span>}
                      </TableCell>
                      <TableCell className="pr-4">
                        <VoucherStatusChip status={v.status} expired={expired} />
                        {v.status === 'redeemed' && v.redeemedOn && (
                          <div className="mt-0.5 text-xs text-muted-foreground">{formatDate(v.redeemedOn)}</div>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-end gap-2 border-t px-4 py-2 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {formatCount((page - 1) * data.pageSize + 1)}–{formatCount(Math.min(page * data.pageSize, data.total))} of{' '}
              {formatCount(data.total)}
            </span>
            <Button variant="ghost" size="icon" className="size-8" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
              <ChevronLeftIcon />
            </Button>
            <Button variant="ghost" size="icon" className="size-8" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
              <ChevronRightIcon />
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
