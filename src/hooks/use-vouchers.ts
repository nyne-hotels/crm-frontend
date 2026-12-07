import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { api, errorMessage, queryString } from '@/lib/api'
import type { GiftFor, GiftOccasion, LeadVoucher, Voucher, VoucherList, VoucherPaymentMethod, VoucherShow } from '@/lib/types'

// Vouchers. Issuing, emailing and the rest add notes to the lead, and a new
// recipient is a new contact, so leads and guests are refreshed too.
const VOUCHERS = ['vouchers']
const detailKey = (id: number) => [...VOUCHERS, 'detail', id]

export const useVouchers = (query: { show: VoucherShow; q: string; page: number }) =>
  useQuery({
    queryKey: [...VOUCHERS, 'list', query],
    queryFn: () =>
      api<VoucherList>(`/vouchers${queryString({ show: query.show, q: query.q || undefined, page: String(query.page) })}`),
    placeholderData: keepPreviousData,
  })

export const useVoucher = (id: number) =>
  useQuery({ queryKey: detailKey(id), queryFn: () => api<Voucher>(`/vouchers/${id}`) })

export const useLeadVouchers = (leadId: number, enabled: boolean) =>
  useQuery({
    queryKey: [...VOUCHERS, 'lead', leadId],
    queryFn: () => api<LeadVoucher[]>(`/vouchers/lead/${leadId}`),
    enabled,
  })

// a recipient added from the voucher page: an email, a phone or an address will do
// A recipient, or the purchaser of a voucher added by hand; they become a contact.
export interface NewPersonInput {
  firstName: string
  lastName: string | null
  email: string | null
  phone: { value: string; country: string | null } | null
  address: string | null
}

export type VoucherChanges = {
  purchaserContactId?: number
  recipientContactId?: number | null
  newRecipient?: NewPersonInput
  giftFor?: GiftFor | null
  occasion?: GiftOccasion | null
  amount?: number | null
  validUntil?: string | null
  message?: string | null
  paymentMethod?: VoucherPaymentMethod | null
  paymentReference?: string | null
}

export function useVoucherMutations() {
  const queryClient = useQueryClient()
  const saved = (voucher: Voucher) => {
    queryClient.setQueryData(detailKey(voucher.id), voucher)
    queryClient.invalidateQueries({ queryKey: VOUCHERS })
    queryClient.invalidateQueries({ queryKey: ['leads'] })
    queryClient.invalidateQueries({ queryKey: ['guests'] })
  }
  const post = <T>(path: string, body?: T) => api<Voucher>(path, { method: 'POST', body })
  return {
    // on a lead, or by hand: the purchaser picked or added
    create: useMutation({
      mutationFn: (from: { leadId: number } | { purchaserContactId: number } | { newPurchaser: NewPersonInput }) =>
        post('/vouchers', from),
      onSuccess: saved,
    }),
    update: useMutation({
      mutationFn: ({ id, ...input }: { id: number } & VoucherChanges) =>
        api<Voucher>(`/vouchers/${id}`, { method: 'PATCH', body: input }),
      onSuccess: saved,
    }),
    issue: useMutation({ mutationFn: (id: number) => post(`/vouchers/${id}/issue`), onSuccess: saved }),
    email: useMutation({
      mutationFn: ({ id, to }: { id: number; to: ('purchaser' | 'recipient')[] }) => post(`/vouchers/${id}/email`, { to }),
      onSuccess: saved,
      // some may have gone before a failure: show what's logged
      onError: (_err, { id }) => queryClient.invalidateQueries({ queryKey: detailKey(id) }),
    }),
    redeem: useMutation({
      mutationFn: ({ id, ...input }: { id: number; redeemedOn: string; place: string; note: string | null }) =>
        post(`/vouchers/${id}/redeem`, input),
      onSuccess: saved,
    }),
    undoRedeem: useMutation({ mutationFn: (id: number) => post(`/vouchers/${id}/undo-redeem`), onSuccess: saved }),
    cancel: useMutation({
      mutationFn: ({ id, reason }: { id: number; reason: string }) => post(`/vouchers/${id}/cancel`, { reason }),
      onSuccess: saved,
    }),
  }
}

// A new draft on the lead, then its page.
export function useStartVoucher(leadId: number) {
  const navigate = useNavigate()
  const { create } = useVoucherMutations()
  return {
    pending: create.isPending,
    run: async () => {
      try {
        const voucher = await create.mutateAsync({ leadId })
        toast.success('Voucher started. Add the recipient, amount and payment, then generate it.')
        navigate(`/vouchers/${voucher.id}`)
      } catch (err) {
        toast.error(errorMessage(err))
      }
    },
  }
}
