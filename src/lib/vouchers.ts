import type { GiftFor, GiftOccasion, VoucherPaymentMethod, VoucherShow, VoucherStatus } from './types'

// Mirrors backend/src/vouchers/voucher-rules.ts.
export const VOUCHER_STATUS_LABELS: Record<VoucherStatus, string> = {
  draft: 'To issue',
  issued: 'Issued',
  redeemed: 'Redeemed',
  cancelled: 'Cancelled',
}

export const VOUCHER_SHOW_LABELS: Record<VoucherShow, string> = {
  to_issue: 'To issue',
  issued: 'Issued',
  redeemed: 'Redeemed',
  cancelled: 'Cancelled',
  all: 'All',
}
export const VOUCHER_SHOWS: VoucherShow[] = ['to_issue', 'issued', 'redeemed', 'cancelled', 'all']

export const GIFT_FOR_LABELS: Record<GiftFor, string> = {
  partner: 'Partner or spouse',
  family: 'Family member',
  friend: 'Friend',
  colleague: 'Colleague',
  client: 'Client or business contact',
  myself: 'Myself',
  other: 'Someone else',
}
export const GIFT_FOR = Object.keys(GIFT_FOR_LABELS) as GiftFor[]

export const OCCASION_LABELS: Record<GiftOccasion, string> = {
  birthday: 'Birthday',
  anniversary: 'Anniversary',
  wedding: 'Wedding or honeymoon',
  festive: 'Festive season',
  thank_you: 'Thank you',
  congratulations: 'Congratulations',
  just_because: 'Just because',
  other: 'Another occasion',
}
export const GIFT_OCCASIONS = Object.keys(OCCASION_LABELS) as GiftOccasion[]

export const PAYMENT_LABELS: Record<VoucherPaymentMethod, string> = {
  bank_transfer: 'Bank transfer',
  card: 'Card',
  cash: 'Cash',
  online: 'Online payment',
  other: 'Other',
}
export const PAYMENT_METHODS = Object.keys(PAYMENT_LABELS) as VoucherPaymentMethod[]

// 'LKR 25,000'
export const voucherAmount = (amount: number | null, currency = 'LKR') =>
  amount == null
    ? null
    : `${currency} ${amount.toLocaleString('en-US', { minimumFractionDigits: amount % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

// Where a voucher can be used: Table by Nyne and the hotels.
export const TABLE_BY_NYNE = 'Table by Nyne'

export const pdfUrl = (id: number, download = false) => `/api/vouchers/${id}/pdf${download ? '?download=1' : ''}`
