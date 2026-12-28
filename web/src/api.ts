import type { CustomNetwork } from './wagmi'
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Asset } from './data'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: init.body ? { 'Content-Type': 'application/json', ...init.headers } : init.headers,
    })
  } catch {
    throw new ApiError(0, 'Can’t reach the VaultStake server. Check that it is running.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`)
  return data as T
}

export { api }

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: (n, e) => !(e instanceof ApiError && e.status > 0 && e.status < 500) && n < 2, refetchOnWindowFocus: true },
  },
})

// ── Public: assets admins chose to show. Polled so edits in /admin appear without a reload.
export const POLL_MS = 15_000
export function usePublicAssets() {
  return useQuery({
    queryKey: ['assets'],
    queryFn: () => api<{ assets: Asset[] }>('/assets').then(r => r.assets),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
  })
}

// ── Admin
export const fetchMe = () => api<{ admin?: { email: string } }>('/admin/me').then(r => {
  if (!r.admin) throw new ApiError(401, 'Sign in first')
  return r.admin
})
export const useMe = () => useQuery({ queryKey: ['admin', 'me'], queryFn: fetchMe, retry: false, staleTime: 60_000 })

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: { email: string; password: string }) => api<{ admin: { email: string } }>('/admin/login', { method: 'POST', body: JSON.stringify(b) }),
    onSuccess: r => qc.setQueryData(['admin', 'me'], r.admin),
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api('/admin/logout', { method: 'POST', body: '{}' }),
    onSettled: () => qc.removeQueries({ queryKey: ['admin'] }),
  })
}

export const useAdminAssets = () =>
  useQuery({ queryKey: ['admin', 'assets'], queryFn: () => api<{ assets: Asset[] }>('/admin/assets').then(r => r.assets) })

export type AssetInput = Omit<Asset, 'id' | 'updatedAt'>

export function useSaveAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...a }: AssetInput & { id?: string }) =>
      api<{ asset: Asset }>(id ? `/admin/assets/${id}` : '/admin/assets', { method: id ? 'PUT' : 'POST', body: JSON.stringify(a) }).then(r => r.asset),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'assets'] }); qc.invalidateQueries({ queryKey: ['assets'] }); qc.invalidateQueries({ queryKey: ['logo'] }) },
  })
}

export function useToggleAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      api<{ asset: Asset }>(`/admin/assets/${id}/active`, { method: 'PATCH', body: JSON.stringify({ active }) }),
    onMutate: async ({ id, active }) => {
      await qc.cancelQueries({ queryKey: ['admin', 'assets'] })
      const prev = qc.getQueryData<Asset[]>(['admin', 'assets'])
      qc.setQueryData<Asset[]>(['admin', 'assets'], l => l?.map(a => (a.id === id ? { ...a, active } : a)))
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(['admin', 'assets'], ctx.prev),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['admin', 'assets'] }); qc.invalidateQueries({ queryKey: ['assets'] }) },
  })
}

export function useDeleteAsset() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/assets/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'assets'] }); qc.invalidateQueries({ queryKey: ['assets'] }) },
  })
}

// ── Networks
export type NetworkInput = Omit<CustomNetwork, 'id'>
export const useAdminNetworks = () =>
  useQuery({ queryKey: ['admin', 'networks'], queryFn: () => api<{ networks: CustomNetwork[] }>('/admin/networks').then(r => r.networks) })

export function useSaveNetwork() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...n }: NetworkInput & { id?: string }) =>
      api<{ network: CustomNetwork }>(id ? `/admin/networks/${id}` : '/admin/networks', { method: id ? 'PUT' : 'POST', body: JSON.stringify(n) }).then(r => r.network),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'networks'] }),
  })
}
export function useToggleNetwork() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      api(`/admin/networks/${id}/enabled`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin', 'networks'] }),
  })
}
export function useDeleteNetwork() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/admin/networks/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'networks'] }),
  })
}

// ── CMS
export function useSaveSection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ page, section, data }: { page: string; section: string; data: Record<string, unknown> }) =>
      api(`/admin/content/${page}/${section}`, { method: 'PUT', body: JSON.stringify({ data }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['content'] }),
  })
}

export function useResetSection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ page, section }: { page: string; section: string }) => api(`/admin/content/${page}/${section}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['content'] }),
  })
}
