import React, { useState } from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Dropdown,
  Option,
  Switch,
  Tab,
  TabList,
  Textarea
} from '@fluentui/react-components'
import { Delete16Regular, Dismiss20Regular } from '@fluentui/react-icons'
import { useQueryClient } from '@tanstack/react-query'
import type { DensityMode, ThemeMode } from '@shared/types'
import { useUiStore } from '../../store/uiStore'
import { QUERY_KEYS, useAccountsQuery } from '../../hooks/useMailQueries'

export const SettingsModal: React.FC = () => {
  const qc = useQueryClient()
  const open = useUiStore((s) => s.showSettings)
  const setOpen = useUiStore((s) => s.setShowSettings)
  const settings = useUiStore((s) => s.settings)
  const hydrateSettings = useUiStore((s) => s.hydrateSettings)
  const pushToast = useUiStore((s) => s.pushToast)

  const { data: accounts = [] } = useAccountsQuery()
  const [tab, setTab] = useState<'general' | 'privacy' | 'accounts'>('general')
  const [editingSigId, setEditingSigId] = useState<string | null>(null)
  const [sigDraft, setSigDraft] = useState('')

  const updateSetting = async <K extends keyof typeof settings>(
    key: K,
    value: (typeof settings)[K]
  ) => {
    const updated = await window.mailApi.updateSettings({ [key]: value })
    hydrateSettings(updated)
  }

  const handleSaveSignature = async (accountId: string) => {
    await window.mailApi.updateAccount({ id: accountId, signatureHtml: sigDraft })
    await qc.invalidateQueries({ queryKey: QUERY_KEYS.accounts })
    setEditingSigId(null)
    pushToast('success', '이메일 서명을 저장했습니다.')
  }

  const handleDeleteAccount = async (accountId: string, email: string) => {
    if (!window.confirm(`"${email}" 계정을 앱에서 제거할까요? (로컬 캐시만 삭제되며 서버 메일은 유지됩니다.)`)) {
      return
    }
    await window.mailApi.deleteAccount(accountId)
    await qc.invalidateQueries({ queryKey: QUERY_KEYS.accounts })
    await qc.invalidateQueries({ queryKey: QUERY_KEYS.folders })
    await qc.invalidateQueries({ queryKey: ['threads'] })
    pushToast('info', `"${email}" 계정을 제거했습니다.`)
  }

  return (
    <Dialog open={open} onOpenChange={(_e, d) => setOpen(d.open)}>
      <DialogSurface style={{ maxWidth: 620, width: '90vw' }}>
        <DialogBody>
          <DialogTitle
            action={
              <Button
                size="small"
                appearance="subtle"
                icon={<Dismiss20Regular />}
                onClick={() => setOpen(false)}
              />
            }
          >
            설정
          </DialogTitle>

          <DialogContent>
            <TabList
              selectedValue={tab}
              onTabSelect={(_e, d) => setTab(d.value as 'general' | 'privacy' | 'accounts')}
              className="mb-4"
            >
              <Tab value="general">화면 및 일반</Tab>
              <Tab value="privacy">개인정보 및 보안</Tab>
              <Tab value="accounts">계정 및 서명</Tab>
            </TabList>

            {tab === 'general' && (
              <div className="flex flex-col gap-4 text-[13px]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">테마</div>
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      라이트, 다크 또는 Windows 시스템 테마를 따릅니다.
                    </div>
                  </div>
                  <Dropdown
                    size="small"
                    value={
                      settings.theme === 'light'
                        ? '라이트 모드'
                        : settings.theme === 'dark'
                          ? '다크 모드'
                          : '시스템 설정 따름'
                    }
                    selectedOptions={[settings.theme]}
                    onOptionSelect={(_e, d) => {
                      if (d.optionValue) void updateSetting('theme', d.optionValue as ThemeMode)
                    }}
                    style={{ minWidth: 150 }}
                  >
                    <Option value="light">라이트 모드</Option>
                    <Option value="dark">다크 모드</Option>
                    <Option value="system">시스템 설정 따름</Option>
                  </Dropdown>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">표시 밀도</div>
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      메일 목록의 행 높이와 미리보기 줄 수를 조절합니다.
                    </div>
                  </div>
                  <Dropdown
                    size="small"
                    value={
                      settings.density === 'compact'
                        ? '컴팩트'
                        : settings.density === 'roomy'
                          ? '편안함'
                          : '기본'
                    }
                    selectedOptions={[settings.density]}
                    onOptionSelect={(_e, d) => {
                      if (d.optionValue) void updateSetting('density', d.optionValue as DensityMode)
                    }}
                    style={{ minWidth: 150 }}
                  >
                    <Option value="compact">컴팩트</Option>
                    <Option value="cozy">기본</Option>
                    <Option value="roomy">편안함</Option>
                  </Dropdown>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">대화 스레드 묶어보기</div>
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      같은 대화의 답장들을 하나의 스레드로 그룹화해 표시합니다.
                    </div>
                  </div>
                  <Switch
                    checked={settings.conversationView}
                    onChange={(_e, d) => void updateSetting('conversationView', d.checked)}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">발송 취소 (Undo Send) 대기 시간</div>
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      보내기 버튼 클릭 후 오발송을 취소할 수 있는 유예 시간입니다.
                    </div>
                  </div>
                  <Dropdown
                    size="small"
                    value={settings.undoSendSeconds === 0 ? '사용 안 함' : `${settings.undoSendSeconds}초`}
                    selectedOptions={[String(settings.undoSendSeconds)]}
                    onOptionSelect={(_e, d) => {
                      if (d.optionValue !== undefined) {
                        void updateSetting(
                          'undoSendSeconds',
                          Number(d.optionValue) as 0 | 5 | 7 | 10
                        )
                      }
                    }}
                    style={{ minWidth: 150 }}
                  >
                    <Option value="0">사용 안 함</Option>
                    <Option value="5">5초</Option>
                    <Option value="7">7초 (권장)</Option>
                    <Option value="10">10초</Option>
                  </Dropdown>
                </div>
              </div>
            )}

            {tab === 'privacy' && (
              <div className="flex flex-col gap-4 text-[13px]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold">외부 이미지 및 트래킹 픽셀 기본 차단</div>
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      발신자의 열람 추적 픽셀 로딩을 막고 필요할 때만 수동으로 표시합니다.
                    </div>
                  </div>
                  <Switch
                    checked={settings.blockExternalImages}
                    onChange={(_e, d) => void updateSetting('blockExternalImages', d.checked)}
                  />
                </div>

                <div>
                  <div className="font-semibold mb-1">외부 이미지 허용 발신자 목록</div>
                  {settings.trustedSenders.length === 0 ? (
                    <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                      등록된 신뢰 발신자가 없습니다.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {settings.trustedSenders.map((email) => (
                        <span
                          key={email}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] border"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          {email}
                          <button
                            type="button"
                            onClick={() =>
                              void updateSetting(
                                'trustedSenders',
                                settings.trustedSenders.filter((s) => s !== email)
                              )
                            }
                            className="cursor-pointer opacity-70 hover:opacity-100"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'accounts' && (
              <div className="flex flex-col gap-3 text-[13px]">
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-lg border flex flex-col gap-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      borderColor: 'var(--border-subtle)'
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold">
                          {acc.displayName}{' '}
                          {acc.isDemo && (
                            <span
                              className="text-[11px] px-1.5 py-0.5 rounded ml-1"
                              style={{
                                backgroundColor: 'var(--brand-subtle)',
                                color: 'var(--brand-primary)'
                              }}
                            >
                              데모
                            </span>
                          )}
                        </div>
                        <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {acc.email} · {acc.imapHost}:{acc.imapPort}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="small"
                          appearance="secondary"
                          onClick={() => {
                            if (editingSigId === acc.id) {
                              setEditingSigId(null)
                            } else {
                              setEditingSigId(acc.id)
                              setSigDraft(acc.signatureHtml)
                            }
                          }}
                        >
                          서명 편집
                        </Button>
                        <Button
                          size="small"
                          appearance="subtle"
                          icon={<Delete16Regular />}
                          onClick={() => void handleDeleteAccount(acc.id, acc.email)}
                        />
                      </div>
                    </div>

                    {editingSigId === acc.id && (
                      <div className="flex flex-col gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <Textarea
                          value={sigDraft}
                          onChange={(_e, d) => setSigDraft(d.value)}
                          rows={3}
                          placeholder="HTML 서명을 입력하세요 (예: <p>홍길동 드림</p>)"
                        />
                        <div className="flex justify-end gap-2">
                          <Button size="small" appearance="subtle" onClick={() => setEditingSigId(null)}>
                            취소
                          </Button>
                          <Button
                            size="small"
                            appearance="primary"
                            onClick={() => void handleSaveSignature(acc.id)}
                          >
                            서명 저장
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </DialogContent>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
