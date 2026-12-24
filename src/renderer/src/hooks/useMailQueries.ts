import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ListThreadsParams, SearchQuery } from '@shared/types'
import { useUiStore } from '../store/uiStore'

export const QUERY_KEYS = {
  accounts: ['accounts'] as const,
  presets: ['presets'] as const,
  folders: ['folders'] as const,
  labels: ['labels'] as const,
  threads: (key: unknown) => ['threads', key] as const,
  threadDetail: (threadId: string, accountId: string) => ['threadDetail', accountId, threadId] as const
}

export function useAccountsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.accounts,
    queryFn: () => window.mailApi.listAccounts()
  })
}

export function usePresetsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.presets,
    queryFn: () => window.mailApi.getProviderPresets(),
    staleTime: Infinity
  })
}

export function useFoldersQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.folders,
    queryFn: () => window.mailApi.listFolders()
  })
}

export function useLabelsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.labels,
    queryFn: () => window.mailApi.listLabels()
  })
}

export function useThreadListQuery() {
  const activeView = useUiStore((s) => s.activeView)
  const filterChip = useUiStore((s) => s.filterChip)
  const sortField = useUiStore((s) => s.sortField)
  const conversationView = useUiStore((s) => s.settings.conversationView)
  const activeSearchQuery = useUiStore((s) => s.activeSearchQuery)

  return useQuery({
    queryKey: QUERY_KEYS.threads({
      activeView,
      filterChip,
      sortField,
      conversationView,
      activeSearchQuery
    }),
    queryFn: () => {
      if (activeView.type === 'search' && activeSearchQuery) {
        const q: SearchQuery = { ...activeSearchQuery }
        return window.mailApi.searchMessages(q)
      }
      const params: ListThreadsParams = {
        filter: filterChip,
        sort: sortField,
        conversationView
      }
      if (activeView.type === 'all_inboxes') {
        params.specialUse = 'inbox'
      } else if (activeView.type === 'folder') {
        params.accountId = activeView.accountId
        params.folderId = activeView.folderId
      } else if (activeView.type === 'label') {
        params.accountId = activeView.accountId
        params.labelId = activeView.labelId
      }
      return window.mailApi.listThreads(params)
    }
  })
}

export function useThreadDetailQuery(threadId?: string, accountId?: string) {
  return useQuery({
    queryKey: QUERY_KEYS.threadDetail(threadId ?? '', accountId ?? ''),
    queryFn: () => window.mailApi.getThreadMessages(threadId!, accountId!),
    enabled: Boolean(threadId && accountId)
  })
}

export function useMailMutations() {
  const qc = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const invalidateMail = () => {
    void qc.invalidateQueries({ queryKey: ['threads'] })
    void qc.invalidateQueries({ queryKey: ['threadDetail'] })
    void qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
  }

  const markRead = useMutation({
    mutationFn: ({ ids, isRead }: { ids: string[]; isRead: boolean }) =>
      window.mailApi.markRead(ids, isRead),
    onSuccess: invalidateMail
  })

  const toggleFlag = useMutation({
    mutationFn: ({ ids, isFlagged }: { ids: string[]; isFlagged: boolean }) =>
      window.mailApi.toggleFlag(ids, isFlagged),
    onSuccess: invalidateMail
  })

  const moveMessages = useMutation({
    mutationFn: ({ ids, targetFolderId }: { ids: string[]; targetFolderId: string }) =>
      window.mailApi.moveMessages(ids, targetFolderId),
    onSuccess: () => {
      invalidateMail()
      pushToast('success', '메일을 이동했습니다.')
    }
  })

  const deleteMessages = useMutation({
    mutationFn: ({ ids, permanent }: { ids: string[]; permanent?: boolean }) =>
      window.mailApi.deleteMessages(ids, permanent),
    onSuccess: (_data, vars) => {
      invalidateMail()
      pushToast('info', vars.permanent ? '메일을 영구 삭제했습니다.' : '휴지통으로 이동했습니다.')
    }
  })

  const assignLabel = useMutation({
    mutationFn: ({
      ids,
      labelId,
      assign
    }: {
      ids: string[]
      labelId: string
      assign: boolean
    }) => window.mailApi.assignLabel(ids, labelId, assign),
    onSuccess: invalidateMail
  })

  const toggleFavoriteFolder = useMutation({
    mutationFn: ({ folderId, isFavorite }: { folderId: string; isFavorite: boolean }) =>
      window.mailApi.toggleFolderFavorite(folderId, isFavorite),
    onSuccess: () => void qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
  })

  return {
    markRead,
    toggleFlag,
    moveMessages,
    deleteMessages,
    assignLabel,
    toggleFavoriteFolder,
    invalidateMail
  }
}

export function useSyncEventBridge() {
  const qc = useQueryClient()
  const setSyncStatus = useUiStore((s) => s.setSyncStatus)
  const setSyncStatuses = useUiStore((s) => s.setSyncStatuses)
  const pushToast = useUiStore((s) => s.pushToast)

  useEffect(() => {
    void window.mailApi.getSyncStatuses().then(setSyncStatuses)

    const offStatus = window.mailApi.onSyncStatus((ev) => {
      setSyncStatus(ev)
      if (ev.status === 'idle') {
        void qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
        void qc.invalidateQueries({ queryKey: ['threads'] })
      } else if (ev.status === 'error' && ev.message) {
        pushToast('error', `동기화 오류: ${ev.message}`)
      }
    })

    const offNew = window.mailApi.onNewMail((ev) => {
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
      void qc.invalidateQueries({ queryKey: ['threads'] })
      pushToast('info', `새 메일: ${ev.latestFrom} — ${ev.latestSubject}`)
    })

    return () => {
      offStatus()
      offNew()
    }
  }, [qc, setSyncStatus, setSyncStatuses, pushToast])
}
