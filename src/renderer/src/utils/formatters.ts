const AVATAR_COLORS = [
  '#0F6CBD',
  '#8764B8',
  '#038387',
  '#CA5010',
  '#107C10',
  '#C239B3',
  '#4F6BED',
  '#D13438',
  '#0078D4',
  '#8E562E'
]

export function getAvatarColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

export function getInitials(name: string, email?: string): string {
  const clean = (name || email || '?').replace(/\(.*?\)/g, '').trim()
  if (!clean) return '?'
  // Korean name (2-4 Hangul chars): take last 2 chars or first char
  if (/^[가-힣]{2,4}$/.test(clean)) {
    return clean.slice(-2)
  }
  const parts = clean.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return clean.slice(0, 2).toUpperCase()
}

export function formatListTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()

  if (isSameDay) {
    return d.toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return '어제'
  }

  if (d.getFullYear() === now.getFullYear()) {
    return `${d.getMonth() + 1}월 ${d.getDate()}일`
  }

  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

export function formatFullDateTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

export function getDateSectionLabel(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayMs = 24 * 60 * 60 * 1000

  if (ts >= startOfToday) return '오늘'
  if (ts >= startOfToday - dayMs) return '어제'
  if (ts >= startOfToday - 7 * dayMs) return '이번 주'
  if (ts >= startOfToday - 14 * dayMs) return '지난주'
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return '이번 달'
  return '이전'
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
