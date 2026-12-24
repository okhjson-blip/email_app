import React, { useState } from 'react'
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Input,
  Spinner
} from '@fluentui/react-components'
import {
  CheckmarkCircle16Filled,
  Dismiss20Regular,
  DismissCircle16Filled,
  Info16Regular,
  Mail24Filled,
  Open16Regular,
  Sparkle20Regular
} from '@fluentui/react-icons'
import { useQueryClient } from '@tanstack/react-query'
import type { ConnectionTestResult, ProviderPreset } from '@shared/types'
import { QUERY_KEYS, useAccountsQuery, usePresetsQuery } from '../../hooks/useMailQueries'
import { useUiStore } from '../../store/uiStore'

export const AccountWizardModal: React.FC = () => {
  const qc = useQueryClient()
  const { data: accounts = [], isLoading: accountsLoading } = useAccountsQuery()
  const { data: presets = [] } = usePresetsQuery()
  const showAccountWizard = useUiStore((s) => s.showAccountWizard)
  const setShowAccountWizard = useUiStore((s) => s.setShowAccountWizard)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const pushToast = useUiStore((s) => s.pushToast)

  const mustOnboard = !accountsLoading && accounts.length === 0
  const isOpen = showAccountWizard || mustOnboard

  const [selectedPreset, setSelectedPreset] = useState<ProviderPreset | null>(null)
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [imapHost, setImapHost] = useState('')
  const [imapPort, setImapPort] = useState('993')
  const [imapSecure, setImapSecure] = useState(true)
  const [smtpHost, setSmtpHost] = useState('')
  const [smtpPort, setSmtpPort] = useState('465')
  const [smtpSecure, setSmtpSecure] = useState(true)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)

  const selectPreset = (preset: ProviderPreset) => {
    setSelectedPreset(preset)
    setImapHost(preset.imapHost)
    setImapPort(String(preset.imapPort))
    setImapSecure(preset.imapSecure)
    setSmtpHost(preset.smtpHost)
    setSmtpPort(String(preset.smtpPort))
    setSmtpSecure(preset.smtpSecure)
    setShowAdvanced(preset.id === 'custom')
    setTestResult(null)
  }

  const resetForm = () => {
    setSelectedPreset(null)
    setEmail('')
    setDisplayName('')
    setPassword('')
    setTestResult(null)
  }

  const handleEnableDemo = async () => {
    setSaving(true)
    try {
      await window.mailApi.enableDemoAccount()
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.accounts })
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.labels })
      await qc.invalidateQueries({ queryKey: ['threads'] })
      setActiveView({ type: 'all_inboxes' })
      setShowAccountWizard(false)
      resetForm()
      pushToast('success', '데모 샘플 메일함이 준비되었습니다!')
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    if (!email.trim() || !password.trim() || !imapHost.trim() || !smtpHost.trim()) {
      setTestResult({
        ok: false,
        imapOk: false,
        smtpOk: false,
        error: '이메일, 앱 비밀번호, IMAP/SMTP 호스트 정보를 모두 입력해 주세요.'
      })
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await window.mailApi.testConnection({
        email: email.trim(),
        password,
        providerPreset: selectedPreset?.id ?? 'custom',
        imapHost: imapHost.trim(),
        imapPort: Number(imapPort) || 993,
        imapSecure,
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort) || 465,
        smtpSecure
      })
      setTestResult(res)
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password.trim() || !imapHost.trim() || !smtpHost.trim()) {
      pushToast('error', '필수 계정 정보를 모두 입력해 주세요.')
      return
    }
    setSaving(true)
    try {
      await window.mailApi.saveAccount({
        email: email.trim(),
        displayName: displayName.trim() || email.split('@')[0],
        password,
        providerPreset: selectedPreset?.id ?? 'custom',
        imapHost: imapHost.trim(),
        imapPort: Number(imapPort) || 993,
        imapSecure,
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort) || 465,
        smtpSecure
      })
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.accounts })
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
      setActiveView({ type: 'all_inboxes' })
      setShowAccountWizard(false)
      resetForm()
      pushToast('success', '계정을 연결했습니다. 메일 동기화를 시작합니다.')
    } catch (err) {
      pushToast('error', `계정 저장 실패: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(_e, d) => {
        if (!d.open && !mustOnboard) {
          setShowAccountWizard(false)
          resetForm()
        }
      }}
    >
      <DialogSurface style={{ maxWidth: 640, width: '92vw' }}>
        <DialogBody>
          <DialogTitle
            action={
              !mustOnboard ? (
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<Dismiss20Regular />}
                  onClick={() => {
                    setShowAccountWizard(false)
                    resetForm()
                  }}
                />
              ) : undefined
            }
          >
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <Mail24Filled className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[16px] font-semibold">
                  {selectedPreset ? `${selectedPreset.name} 계정 연결` : 'FluentMail에 이메일 계정 연결'}
                </div>
                <div className="text-[12px] font-normal" style={{ color: 'var(--text-secondary)' }}>
                  비밀번호는 Windows DPAPI OS 자격 증명 저장소로 안전하게 암호화됩니다.
                </div>
              </div>
            </div>
          </DialogTitle>

          <DialogContent>
            {!selectedPreset ? (
              <div className="flex flex-col gap-3 mt-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`preset-card-${preset.id}`}
                      onClick={() => selectPreset(preset)}
                      className="text-left p-3.5 rounded-lg border cursor-pointer transition-all hover:border-[#0F6CBD] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6CBD]"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-subtle)'
                      }}
                    >
                      <div className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {preset.name}
                      </div>
                      <div className="text-[12px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                        {preset.description}
                      </div>
                    </button>
                  ))}
                </div>

                <div
                  className="mt-2 p-3.5 rounded-lg border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--brand-subtle)',
                    borderColor: 'var(--brand-primary)'
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkle20Regular style={{ color: 'var(--brand-primary)', flexShrink: 0 }} />
                    <div>
                      <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        계정 입력 없이 UX와 기능을 먼저 체험해 보세요
                      </div>
                      <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                        한국어 대화 스레드, 첨부파일, 외부 이미지 차단, FTS5 검색 샘플이 즉시 로드됩니다.
                      </div>
                    </div>
                  </div>
                  <Button
                    data-testid="enable-demo-btn"
                    appearance="primary"
                    size="small"
                    disabled={saving}
                    onClick={() => void handleEnableDemo()}
                  >
                    데모 시작
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-3 mt-3">
                {/* Provider App Password Guide */}
                <div
                  className="p-3 rounded-md border text-[12px]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  <div className="flex items-center justify-between font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    <span className="flex items-center gap-1.5">
                      <Info16Regular style={{ color: 'var(--brand-primary)' }} />
                      {selectedPreset.guideTitle}
                    </span>
                    {selectedPreset.guideUrl && (
                      <button
                        type="button"
                        onClick={() => void window.mailApi.openExternalUrl(selectedPreset.guideUrl!)}
                        className="inline-flex items-center gap-1 text-[11.5px] cursor-pointer hover:underline"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        설정 페이지 열기 <Open16Regular />
                      </button>
                    )}
                  </div>
                  <ol className="pl-4 m-0 flex flex-col gap-0.5">
                    {selectedPreset.guideSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                {/* Core Inputs */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium">이메일 주소 *</label>
                    <Input
                      type="email"
                      value={email}
                      onChange={(_e, d) => setEmail(d.value)}
                      placeholder="name@example.com"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium">표시 이름</label>
                    <Input
                      value={displayName}
                      onChange={(_e, d) => setDisplayName(d.value)}
                      placeholder="홍길동"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[12px] font-medium">앱 비밀번호 (또는 메일 비밀번호) *</label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(_e, d) => setPassword(d.value)}
                    placeholder="16자리 앱 비밀번호 입력"
                    required
                  />
                </div>

                {/* Toggle Advanced Server Settings */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="text-[12px] font-medium cursor-pointer hover:underline"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    {showAdvanced ? '▼ 서버 고급 설정 숨기기' : '▶ IMAP / SMTP 서버 포트 설정 보기'}
                  </button>
                </div>

                {showAdvanced && (
                  <div
                    className="grid grid-cols-2 gap-3 p-3 rounded-md border"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-subtle)'
                    }}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="text-[12px] font-semibold">수신 서버 (IMAP)</div>
                      <Input
                        size="small"
                        value={imapHost}
                        onChange={(_e, d) => setImapHost(d.value)}
                        placeholder="imap.example.com"
                      />
                      <div className="flex items-center gap-2">
                        <Input
                          size="small"
                          value={imapPort}
                          onChange={(_e, d) => setImapPort(d.value)}
                          style={{ width: 80 }}
                        />
                        <Checkbox
                          label="SSL/TLS"
                          checked={imapSecure}
                          onChange={(_e, d) => setImapSecure(Boolean(d.checked))}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <div className="text-[12px] font-semibold">발신 서버 (SMTP)</div>
                      <Input
                        size="small"
                        value={smtpHost}
                        onChange={(_e, d) => setSmtpHost(d.value)}
                        placeholder="smtp.example.com"
                      />
                      <div className="flex items-center gap-2">
                        <Input
                          size="small"
                          value={smtpPort}
                          onChange={(_e, d) => setSmtpPort(d.value)}
                          style={{ width: 80 }}
                        />
                        <Checkbox
                          label="SSL/TLS (465)"
                          checked={smtpSecure}
                          onChange={(_e, d) => setSmtpSecure(Boolean(d.checked))}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Connection Test Feedback */}
                {testResult && (
                  <div
                    className="p-2.5 rounded-md border text-[12px] flex flex-col gap-1"
                    style={{
                      backgroundColor: testResult.ok
                        ? 'rgba(16, 124, 16, 0.08)'
                        : 'rgba(209, 52, 56, 0.08)',
                      borderColor: testResult.ok ? 'var(--status-success)' : 'var(--status-flag)'
                    }}
                  >
                    <div className="flex items-center gap-3 font-medium">
                      <span className="inline-flex items-center gap-1">
                        {testResult.imapOk ? (
                          <CheckmarkCircle16Filled style={{ color: 'var(--status-success)' }} />
                        ) : (
                          <DismissCircle16Filled style={{ color: 'var(--status-flag)' }} />
                        )}
                        IMAP
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {testResult.smtpOk ? (
                          <CheckmarkCircle16Filled style={{ color: 'var(--status-success)' }} />
                        ) : (
                          <DismissCircle16Filled style={{ color: 'var(--status-flag)' }} />
                        )}
                        SMTP
                      </span>
                    </div>
                    <div>{testResult.ok ? testResult.details : testResult.error}</div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-between pt-2">
                  <Button
                    appearance="subtle"
                    onClick={() => {
                      setSelectedPreset(null)
                      setTestResult(null)
                    }}
                  >
                    ← 제공업체 다시 선택
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      appearance="secondary"
                      disabled={testing || saving}
                      onClick={() => void handleTest()}
                    >
                      {testing ? <Spinner size="extra-tiny" /> : '연결 테스트'}
                    </Button>
                    <Button appearance="primary" type="submit" disabled={saving}>
                      {saving ? '연결 중...' : '계정 저장 및 동기화'}
                    </Button>
                  </div>
                </div>
              </form>
            )}
          </DialogContent>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
