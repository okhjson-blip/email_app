import { useEffect, useRef } from 'react'
import type { ThreadSummary } from '@shared/types'
import { useUiStore } from '../store/uiStore'
import { useAccountsQuery, useFoldersQuery, useMailMutations } from './useMailQueries'

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (target.isContentEditable) return true
  return Boolean(target.closest('[contenteditable="true"]'))
}

export function useKeyboardShortcuts(threads: ThreadSummary[]) {
  const selectedThread = useUiStore((s) => s.selectedThread)
  const setSelectedThread = useUiStore((s) => s.setSelectedThread)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const openCompose = useUiStore((s) => s.openCompose)
  const setShowCommandPalette = useUiStore((s) => s.setShowCommandPalette)
  const setShowShortcutsModal = useUiStore((s) => s.setShowShortcutsModal)
  const showCommandPalette = useUiStore((s) => s.showCommandPalette)

  const { data: accounts = [] } = useAccountsQuery()
  const { data: folders = [] } = useFoldersQuery()
  const mutations = useMailMutations()

  const gPrefixTimer = useRef<number | null>(null)
  const gPrefixActive = useRef(false)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Global combos that work even inside inputs
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowCommandPalette(!showCommandPalette)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('fluentmail:focus-search'))
        return
      }

      if (isEditableElement(e.target)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const key = e.key

      // Two-key Go-to navigation (g + i/s/d)
      if (gPrefixActive.current) {
        gPrefixActive.current = false
        if (gPrefixTimer.current) window.clearTimeout(gPrefixTimer.current)
        const lower = key.toLowerCase()
        if (lower === 'i') {
          e.preventDefault()
          setActiveView({ type: 'all_inboxes' })
          return
        }
        if (lower === 's') {
          e.preventDefault()
          const sent = folders.find((f) => f.specialUse === 'sent')
          if (sent) setActiveView({ type: 'folder', accountId: sent.accountId, folderId: sent.id })
          return
        }
        if (lower === 'd') {
          e.preventDefault()
          const drafts = folders.find((f) => f.specialUse === 'drafts')
          if (drafts) {
            setActiveView({ type: 'folder', accountId: drafts.accountId, folderId: drafts.id })
          }
          return
        }
      }

      if (key.toLowerCase() === 'g') {
        gPrefixActive.current = true
        if (gPrefixTimer.current) window.clearTimeout(gPrefixTimer.current)
        gPrefixTimer.current = window.setTimeout(() => {
          gPrefixActive.current = false
        }, 900)
        return
      }

      const currentIdx = selectedThread
        ? threads.findIndex(
            (t) =>
              t.threadId === selectedThread.threadId && t.accountId === selectedThread.accountId
          )
        : -1
      const activeThread = currentIdx >= 0 ? threads[currentIdx] : undefined

      switch (key) {
        case '/': {
          e.preventDefault()
          window.dispatchEvent(new CustomEvent('fluentmail:focus-search'))
          break
        }
        case '?': {
          e.preventDefault()
          setShowShortcutsModal(true)
          break
        }
        case 'n':
        case 'N': {
          if (accounts.length === 0) return
          e.preventDefault()
          openCompose({
            kind: 'new',
            accountId: activeThread?.accountId ?? accounts[0].id,
            inline: false
          })
          break
        }
        case 'j':
        case 'J':
        case 'ArrowDown': {
          if (threads.length === 0) return
          e.preventDefault()
          const next = threads[Math.min(threads.length - 1, currentIdx + 1)]
          if (next) {
            setSelectedThread({ threadId: next.threadId, accountId: next.accountId })
            if (next.unreadCount > 0) {
              mutations.markRead.mutate({ ids: next.messageIds, isRead: true })
            }
          }
          break
        }
        case 'k':
        case 'K':
        case 'ArrowUp': {
          if (threads.length === 0) return
          e.preventDefault()
          const prev = threads[Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1)]
          if (prev) {
            setSelectedThread({ threadId: prev.threadId, accountId: prev.accountId })
            if (prev.unreadCount > 0) {
              mutations.markRead.mutate({ ids: prev.messageIds, isRead: true })
            }
          }
          break
        }
        case 's':
        case 'S': {
          if (!activeThread) return
          e.preventDefault()
          mutations.toggleFlag.mutate({
            ids: activeThread.messageIds,
            isFlagged: !activeThread.isFlagged
          })
          break
        }
        case 'u':
        case 'U': {
          if (!activeThread) return
          e.preventDefault()
          mutations.markRead.mutate({ ids: activeThread.messageIds, isRead: false })
          break
        }
        case 'q':
        case 'Q': {
          if (!activeThread) return
          e.preventDefault()
          mutations.markRead.mutate({ ids: activeThread.messageIds, isRead: true })
          break
        }
        case 'e':
        case 'E': {
          if (!activeThread) return
          const archive = folders.find(
            (f) => f.accountId === activeThread.accountId && f.specialUse === 'archive'
          )
          if (!archive) return
          e.preventDefault()
          mutations.moveMessages.mutate({
            ids: activeThread.messageIds,
            targetFolderId: archive.id
          })
          setSelectedThread(null)
          break
        }
        case 'Delete':
        case '#': {
          if (!activeThread) return
          e.preventDefault()
          mutations.deleteMessages.mutate({ ids: activeThread.messageIds })
          setSelectedThread(null)
          break
        }
        case 'r':
        case 'R':
        case 'a':
        case 'A':
        case 'f':
        case 'F': {
          if (!activeThread) return
          e.preventDefault()
          const kind =
            key.toLowerCase() === 'r'
              ? 'reply'
              : key.toLowerCase() === 'a'
                ? 'replyAll'
                : 'forward'
          void window.mailApi
            .getThreadMessages(activeThread.threadId, activeThread.accountId)
            .then((msgs) => {
              const latest = msgs[msgs.length - 1]
              if (latest) {
                openCompose({
                  kind,
                  accountId: latest.accountId,
                  sourceMessage: latest,
                  inline: true
                })
              }
            })
          break
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    threads,
    selectedThread,
    accounts,
    folders,
    mutations,
    setSelectedThread,
    setActiveView,
    openCompose,
    setShowCommandPalette,
    setShowShortcutsModal,
    showCommandPalette
  ])
}
