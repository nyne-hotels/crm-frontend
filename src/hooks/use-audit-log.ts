import { useQuery } from '@tanstack/react-query'
import { api, queryString } from '@/lib/api'
import type { AuditEventDetail, AuditLogOptions, AuditLogPage } from '@/lib/types'

// ---------- Settings → Audit log ----------
export interface AuditLogFilter {
  q?: string
  staffId?: string
  area?: string
  action?: string
  actor?: string
  entityType?: string
  entityId?: string
  from?: string
  to?: string
  page: number
}

export const useAuditLog = (filter: AuditLogFilter) =>
  useQuery({
    queryKey: ['settings', 'audit-log', filter],
    queryFn: () =>
      api<AuditLogPage>(
        `/settings/audit-log${queryString({ ...filter, page: filter.page > 1 ? String(filter.page) : undefined })}`,
      ),
    placeholderData: (previous) => previous,
  })

export const useAuditEvent = (id: number | null) =>
  useQuery({
    queryKey: ['settings', 'audit-log', 'event', id],
    queryFn: () => api<AuditEventDetail>(`/settings/audit-log/${id}`),
    enabled: id !== null,
  })

export const useAuditLogOptions = () =>
  useQuery({
    queryKey: ['settings', 'audit-log', 'options'],
    queryFn: () => api<AuditLogOptions>('/settings/audit-log/options'),
    staleTime: 5 * 60_000,
  })
