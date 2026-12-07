import { ArrowRightIcon, GiftIcon, PlusIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLeadVouchers, useStartVoucher } from '@/hooks/use-vouchers'
import { formatDate } from '@/lib/format'
import type { Lead } from '@/lib/types'
import { voucherAmount } from '@/lib/vouchers'
import { VoucherStatusChip } from './voucher-badges'

// On a gift voucher lead's page: its vouchers, each opening its page in
// Vouchers, where it's filled in, issued, downloaded, printed and emailed.
export function LeadVoucherCard({ lead, canEdit }: { lead: Lead; canEdit: boolean }) {
  const { data: vouchers, isPending } = useLeadVouchers(lead.id, true)
  const start = useStartVoucher(lead.id)
  const only = vouchers?.length === 1 ? vouchers[0] : null

  return (
    <Card className="gap-3 border-amber-200 dark:border-amber-900">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GiftIcon className="size-4 text-amber-700 dark:text-amber-400" /> Gift voucher
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !vouchers?.length ? (
          <p className="text-sm text-muted-foreground">No voucher started on this lead.</p>
        ) : (
          <ul className="grid gap-1">
            {vouchers.map((v) => (
              <li key={v.id}>
                <Link
                  to={`/vouchers/${v.id}`}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-sm py-1 text-sm hover:bg-muted/50"
                >
                  <VoucherStatusChip status={v.status} />
                  <span className="font-medium tabular-nums">{v.code ?? 'Not issued yet'}</span>
                  {v.amount != null && <span className="text-muted-foreground">{voucherAmount(v.amount, v.currency)}</span>}
                  {v.recipientName && <span className="text-muted-foreground">· for {v.recipientName}</span>}
                  {v.validUntil && v.status === 'issued' && (
                    <span className="text-muted-foreground">· until {formatDate(v.validUntil)}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {only && (
            <Button asChild size="sm">
              <Link to={`/vouchers/${only.id}`}>
                {only.status === 'draft' ? 'Go to voucher to issue it' : 'Go to voucher'} <ArrowRightIcon />
              </Link>
            </Button>
          )}
          {canEdit && (
            <Button size="sm" variant={only ? 'outline' : 'default'} onClick={start.run} disabled={start.pending}>
              <PlusIcon /> {vouchers?.length ? 'Another voucher' : 'Start a voucher'}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
