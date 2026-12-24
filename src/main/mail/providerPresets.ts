import type { AccountProviderPreset, ProviderPreset } from '@shared/types'

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Google 개인 및 Workspace 메일 (앱 비밀번호 사용)',
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 465,
    smtpSecure: true,
    autoSavesSent: true,
    guideTitle: 'Gmail 앱 비밀번호 발급 방법',
    guideSteps: [
      'Google 계정 관리 → [보안]에서 2단계 인증을 활성화합니다.',
      '검색창에 "앱 비밀번호"를 검색하여 새 앱 비밀번호(16자리)를 생성합니다.',
      'Gmail 웹 설정 → [전달 및 POP/IMAP]에서 IMAP 사용이 켜져 있는지 확인합니다.',
      '생성된 16자리 앱 비밀번호를 공백 없이 아래 비밀번호 칸에 입력합니다.'
    ],
    guideUrl: 'https://myaccount.google.com/apppasswords'
  },
  {
    id: 'naver',
    name: '네이버 메일',
    description: 'Naver 개인 메일 (IMAP/SMTP 사용 설정 필요)',
    imapHost: 'imap.naver.com',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.naver.com',
    smtpPort: 465,
    smtpSecure: true,
    autoSavesSent: false,
    guideTitle: '네이버 메일 IMAP/SMTP 설정 방법',
    guideSteps: [
      '네이버 메일 웹 → 좌측 하단 [환경설정] → [POP3/IMAP 설정]으로 이동합니다.',
      '[IMAP/SMTP 설정] 탭에서 "사용함"을 선택하고 저장합니다.',
      '네이버 2단계 인증을 사용 중인 경우, [네이버 ID 보안설정]에서 애플리케이션 비밀번호를 발급해 입력합니다.'
    ],
    guideUrl: 'https://mail.naver.com'
  },
  {
    id: 'daum',
    name: '다음 / 카카오메일',
    description: 'Daum 및 Kakao 메일 계정',
    imapHost: 'imap.daum.net',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.daum.net',
    smtpPort: 465,
    smtpSecure: true,
    autoSavesSent: false,
    guideTitle: '다음/카카오메일 IMAP 설정 방법',
    guideSteps: [
      '다음 메일 웹 → [환경설정] → [IMAP/POP3]에서 IMAP/SMTP 사용함을 활성화합니다.',
      '카카오계정 2단계 인증 사용 시 [카카오계정 보안]에서 앱 비밀번호를 생성해 입력합니다.'
    ],
    guideUrl: 'https://mail.daum.net'
  },
  {
    id: 'outlook',
    name: 'Outlook / Microsoft 365',
    description: 'Outlook.com, Hotmail 및 사내 Exchange(IMAP 활성화 시)',
    imapHost: 'outlook.office365.com',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.office365.com',
    smtpPort: 587,
    smtpSecure: false,
    autoSavesSent: true,
    guideTitle: 'Outlook IMAP/SMTP 참고 사항',
    guideSteps: [
      'Microsoft 계정 보안 설정에서 2단계 인증 활성화 후 앱 비밀번호를 발급합니다.',
      '기업용 M365 테넌트에서 기본 인증이 차단된 경우 사내 관리자의 IMAP 정책을 확인하세요.'
    ]
  },
  {
    id: 'custom',
    name: '사내 메일 / 직접 입력',
    description: '호스트, 포트, TLS/STARTTLS를 직접 구성하는 사용자 정의 IMAP/SMTP',
    imapHost: '',
    imapPort: 993,
    imapSecure: true,
    smtpHost: '',
    smtpPort: 465,
    smtpSecure: true,
    autoSavesSent: false,
    guideTitle: '사내 메일 서버 설정 가이드',
    guideSteps: [
      '사내 IT 팀으로부터 IMAP 호스트/포트(보통 993 SSL/TLS)와 SMTP 호스트/포트(465 SSL 또는 587 STARTTLS)를 확인하세요.',
      '설정 입력 후 [연결 테스트] 버튼으로 IMAP 및 SMTP 인증을 즉시 점검할 수 있습니다.'
    ]
  }
]

export function getPresetById(id: AccountProviderPreset): ProviderPreset | undefined {
  return PROVIDER_PRESETS.find((p) => p.id === id)
}
