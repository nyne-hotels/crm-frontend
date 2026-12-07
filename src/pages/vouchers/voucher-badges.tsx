import { Badge } from '@/components/ui/badge'
import type { VoucherStatus } from '@/lib/types'
import { VOUCHER_STATUS_LABELS } from '@/lib/vouchers'
import { cn } from '@/lib/utils'

const CHIP_CLASSES: Record<VoucherStatus, string> = {
  draft: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  issued: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  redeemed: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  cancelled: 'bg-muted text-muted-foreground line-through',
}

// "Expired" instead of Issued once an issued voucher is past its date.
export function VoucherStatusChip({ status, expired, className }: { status: VoucherStatus; expired?: boolean; className?: string }) {
  return (
    <Badge
      className={cn(
        'border-transparent',
        expired ? 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200' : CHIP_CLASSES[status],
        className,
      )}
    >
      {expired ? 'Expired' : VOUCHER_STATUS_LABELS[status]}
    </Badge>
  )
}
