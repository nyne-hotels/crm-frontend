import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, queryString } from '@/lib/api'
import { including, is, missing, neverStayed, set, type Clash } from '@/lib/filter-clashes'
import type { AudienceStatus, EmailList, EmailListExport, ExportHistoryRow, PushOutcome, PushStatus } from '@/lib/types'

// Marketing → Email list (and its push to Mailchimp), and Unsubscribes & bounces.
export const MARKETING = ['marketing']
const EMAIL_LIST = [...MARKETING, 'email-list']
const EXPORTS = [...MARKETING, 'exports']

// The "More filters" panel, kept in the address under the API's own names.
// Exports send them too, and the export log describes them.
export const EMAIL_LIST_MORE_FILTERS = [
  'contactType',
  'lastHotelId',
  'staysMin',
  'staysMax',
  'birthdayMonth',
  'optedInFrom',
  'optedInTo',
  'addedFrom',
  'addedTo',
  'upcomingStay',
  'lowRating',
  'filled',
  'filledMatch',
  'missing',
  'missingMatch',
] as const

// Filters that can't be combined; the one just chosen wins (see filter-clashes.ts).
export const EMAIL_LIST_CLASHES: Clash[] = [
  { a: set('country', 'Country'), b: missing('country', 'Country') },
  { a: set('birthdayMonth', 'Birthday in'), b: missing('birthday', 'Birthday') },
  { a: neverStayed, b: set(['from', 'to'], 'Last stay') },
  { a: neverStayed, b: set('hotel', 'Hotel stayed at') },
  { a: neverStayed, b: set('lastHotelId', 'Last stayed at') },
  { a: neverStayed, b: is('lowRating', 'yes', 'Gave a 1 or 2 star rating') },
  { a: neverStayed, b: including('stage', ['stayed', 'repeat_guest'], 'Stage: stayed or repeat guest') },
]

export interface EmailListFilter extends Partial<Record<(typeof EMAIL_LIST_MORE_FILTERS)[number], string>> {
  // filters that can have several values are sent as 'a,b'
  market?: string
  country?: string
  propertyId?: string // hotels stayed at
  stage?: string
  lastStayFrom?: string // 'YYYY-MM-DD'
  lastStayTo?: string
  tagId?: string
}

export const useEmailList = (filter: EmailListFilter & { page?: number; pageSize?: number }, enabled = true) =>
  useQuery({
    queryKey: [...EMAIL_LIST, filter],
    queryFn: () =>
      api<EmailList>(
        `/marketing/email-list${queryString({ ...filter, page: filter.page?.toString(), pageSize: filter.pageSize?.toString() })}`,
      ),
    // keep showing the last results while the next ones load
    placeholderData: (previous) => previous,
    enabled,
  })

export const useExportHistory = () =>
  useQuery({ queryKey: EXPORTS, queryFn: () => api<ExportHistoryRow[]>('/marketing/exports') })

export function useMarketingMutations() {
  const queryClient = useQueryClient()
  return {
    // the rows for the spreadsheet; the export is logged
    exportList: useMutation({
      mutationFn: (filter: EmailListFilter) =>
        api<EmailListExport>('/marketing/email-list/export', {
          method: 'POST',
          body: filter, // filters with several values go as 'a,b', as in the address
        }),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: EXPORTS }),
    }),
  }
}

// ---------- Marketing → Unsubscribes & bounces (Mailchimp) ----------
const AUDIENCE = [...MARKETING, 'mailchimp']

export const useAudienceStatus = () =>
  useQuery({ queryKey: AUDIENCE, queryFn: () => api<AudienceStatus>('/marketing/mailchimp') })

// the webhook's address, with its secret: admins only
export const useWebhookUrl = (enabled: boolean) =>
  useQuery({
    queryKey: [...AUDIENCE, 'webhook'],
    queryFn: () => api<{ url: string | null; reachable: boolean }>('/marketing/mailchimp/webhook'),
    enabled,
  })

// Check now: opts guests out or marks emails bounced, so profiles and lists change too
export function useCheckAudience() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api<AudienceStatus>('/marketing/mailchimp/check', { method: 'POST' }),
    onSuccess: (status) => queryClient.setQueryData(AUDIENCE, status),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: MARKETING })
      queryClient.invalidateQueries({ queryKey: ['consent'] })
      queryClient.invalidateQueries({ queryKey: ['guests'] })
    },
  })
}

// ---------- Marketing → Email list, pushed to Mailchimp by itself ----------
const PUSH = [...AUDIENCE, 'push']

export const usePushStatus = () =>
  useQuery({
    queryKey: PUSH,
    queryFn: () => api<PushStatus>('/marketing/mailchimp/push'),
    refetchInterval: (query) => (query.state.data?.running ? 5_000 : 60_000),
  })

// Sync now: sends what's waiting at once
export function usePushNow() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ outcome: PushOutcome; status: PushStatus }>('/marketing/mailchimp/push', { method: 'POST' }),
    onSuccess: ({ status }) => queryClient.setQueryData(PUSH, status),
    onError: () => queryClient.invalidateQueries({ queryKey: PUSH }),
  })
}
