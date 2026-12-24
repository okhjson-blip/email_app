import fs from 'fs'
import path from 'path'
import type { AccountPublic } from '@shared/types'
import type { DatabaseContext } from '../db'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export function seedDemoAccount(db: DatabaseContext, attachmentsDir: string): AccountPublic {
  const existing = db.accounts.getByEmail('minsu.kim@fluentmail.demo')
  if (existing) return existing

  const account = db.accounts.create(
    {
      email: 'minsu.kim@fluentmail.demo',
      displayName: '김민수 (Product Lead)',
      password: '',
      providerPreset: 'demo',
      imapHost: 'demo.local',
      imapPort: 993,
      imapSecure: true,
      smtpHost: 'demo.local',
      smtpPort: 465,
      smtpSecure: true,
      signatureHtml:
        '<p style="color:#616161;font-size:13px;margin-top:16px;border-top:1px solid #e0e0e0;padding-top:10px;"><strong>김민수</strong> | Product Lead<br/>FluentMail Workspace · minsu.kim@fluentmail.demo</p>'
    },
    { isDemo: true, id: 'acc_demo_001' }
  )

  // Folders
  const inbox = db.folders.upsert({
    accountId: account.id,
    remotePath: 'INBOX',
    name: '받은편지함',
    specialUse: 'inbox',
    isFavorite: true
  })
  const drafts = db.folders.upsert({
    accountId: account.id,
    remotePath: 'Drafts',
    name: '임시보관함',
    specialUse: 'drafts',
    isFavorite: false
  })
  const sent = db.folders.upsert({
    accountId: account.id,
    remotePath: 'Sent',
    name: '보낸편지함',
    specialUse: 'sent',
    isFavorite: true
  })
  const archive = db.folders.upsert({
    accountId: account.id,
    remotePath: 'Archive',
    name: '보관함',
    specialUse: 'archive',
    isFavorite: false
  })
  const junk = db.folders.upsert({
    accountId: account.id,
    remotePath: 'Junk',
    name: '스팸',
    specialUse: 'junk',
    isFavorite: false
  })
  const trash = db.folders.upsert({
    accountId: account.id,
    remotePath: 'Trash',
    name: '휴지통',
    specialUse: 'trash',
    isFavorite: false
  })
  const projectFolder = db.folders.upsert({
    accountId: account.id,
    remotePath: 'Projects/2026-Roadmap',
    name: '2026 로드맵',
    specialUse: 'custom',
    parentPath: 'Projects',
    isFavorite: true
  })

  // Labels
  const lblUrgent = db.folders.createLabel({
    accountId: account.id,
    name: '긴급',
    colorHex: '#D13438'
  })
  const lblProject = db.folders.createLabel({
    accountId: account.id,
    name: '프로젝트',
    colorHex: '#0F6CBD'
  })
  const lblReview = db.folders.createLabel({
    accountId: account.id,
    name: '결재/검토',
    colorHex: '#CA5010'
  })
  const lblNews = db.folders.createLabel({
    accountId: account.id,
    name: '뉴스레터',
    colorHex: '#107C10'
  })

  // Create real sample attachment files on disk so preview & download work immediately
  const demoAttDir = path.join(attachmentsDir, account.id, 'demo_files')
  fs.mkdirSync(demoAttDir, { recursive: true })

  const sampleChartSvg = path.join(demoAttDir, 'Q4_UX_Architecture_Preview.svg')
  fs.writeFileSync(
    sampleChartSvg,
    `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="440" viewBox="0 0 840 440">
      <rect width="840" height="440" fill="#F5F7FA" rx="16"/>
      <rect x="28" y="28" width="784" height="56" fill="#0F6CBD" rx="10"/>
      <text x="52" y="63" font-family="Segoe UI, sans-serif" font-size="22" font-weight="600" fill="#FFFFFF">FluentMail Q4 Performance &amp; UX Benchmark</text>
      <rect x="28" y="108" width="244" height="140" fill="#FFFFFF" stroke="#E0E0E0" rx="10"/>
      <text x="48" y="142" font-family="Segoe UI, sans-serif" font-size="14" fill="#616161">Local FTS5 Search</text>
      <text x="48" y="198" font-family="Segoe UI, sans-serif" font-size="40" font-weight="700" fill="#0F6CBD">14 ms</text>
      <text x="48" y="226" font-family="Segoe UI, sans-serif" font-size="13" fill="#107C10">Trigram Korean Match OK</text>
      <rect x="298" y="108" width="244" height="140" fill="#FFFFFF" stroke="#E0E0E0" rx="10"/>
      <text x="318" y="142" font-family="Segoe UI, sans-serif" font-size="14" fill="#616161">Virtual Scroll (10k mails)</text>
      <text x="318" y="198" font-family="Segoe UI, sans-serif" font-size="40" font-weight="700" fill="#0F6CBD">60 fps</text>
      <text x="318" y="226" font-family="Segoe UI, sans-serif" font-size="13" fill="#107C10">Zero Frame Drops</text>
      <rect x="568" y="108" width="244" height="140" fill="#FFFFFF" stroke="#E0E0E0" rx="10"/>
      <text x="588" y="142" font-family="Segoe UI, sans-serif" font-size="14" fill="#616161">HTML Security Score</text>
      <text x="588" y="198" font-family="Segoe UI, sans-serif" font-size="40" font-weight="700" fill="#107C10">100%</text>
      <text x="588" y="226" font-family="Segoe UI, sans-serif" font-size="13" fill="#616161">Sandboxed Iframe + DOMPurify</text>
      <rect x="28" y="272" width="784" height="140" fill="#FFFFFF" stroke="#E0E0E0" rx="10"/>
      <text x="48" y="308" font-family="Segoe UI, sans-serif" font-size="16" font-weight="600" fill="#242424">Release Milestones</text>
      <rect x="48" y="334" width="210" height="44" fill="#EBF3FC" rx="8"/>
      <text x="68" y="361" font-family="Segoe UI, sans-serif" font-size="14" fill="#0F6CBD">Phase 1-2: IMAP/SQLite</text>
      <rect x="280" y="334" width="240" height="44" fill="#EBF3FC" rx="8"/>
      <text x="300" y="361" font-family="Segoe UI, sans-serif" font-size="14" fill="#0F6CBD">Phase 3-4: Fluent 2 3-Pane</text>
      <rect x="542" y="334" width="250" height="44" fill="#DFF6DD" rx="8"/>
      <text x="562" y="361" font-family="Segoe UI, sans-serif" font-size="14" fill="#107C10">Phase 5-6: TipTap &amp; Search</text>
    </svg>`,
    'utf8'
  )

  const sampleBudgetCsv = path.join(demoAttDir, '2026_Q4_Cloud_Budget_Estimate.csv')
  fs.writeFileSync(
    sampleBudgetCsv,
    '항목,월 예상 비용(USD),비고\nIMAP/SMTP 릴레이 서버,420,HA 이중화 구성\n오브젝트 스토리지(첨부),185,암호화 백업 포함\n모니터링 및 APM,120,실시간 알림 연동\n합계,725,전분기 대비 12% 절감\n',
    'utf8'
  )

  const now = Date.now()
  let uidCounter = 100

  // --- Thread 1: 4-message realistic Korean product launch thread (Today) ---
  const t1m1 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<ux-review-01@fluentmail.demo>',
    subject: '2026 Q4 데스크톱 메일 클라이언트 UX 리뷰 및 출시 일정 공유',
    fromName: '박지연',
    fromAddress: 'jiyeon.park@company.kr',
    to: [{ name: '김민수', address: account.email }],
    cc: [{ name: '이도현', address: 'dohyun.lee@company.kr' }],
    dateTs: now - 6 * HOUR,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 18400,
    textBody:
      '안녕하세요 민수님, Fluent 2 기반 3단 레이아웃과 표시 밀도(컴팩트/기본/편안함) 시안을 완료했습니다. 첨부드린 벤치마크 이미지 확인 부탁드립니다.',
    htmlBody: `<p>안녕하세요 민수님,</p>
      <p><strong>Fluent 2 기반 3단 레이아웃</strong>과 표시 밀도(컴팩트/기본/편안함) 시안을 완료했습니다.</p>
      <ul>
        <li>라이트/다크 모드 시맨틱 토큰 100% 반영</li>
        <li>메일 카드 호버 퀵 액션(삭제/읽음/플래그/보관) 적용</li>
        <li>가상 스크롤 10,000건 기준 60fps 검증 완료</li>
      </ul>
      <p>첨부드린 아키텍처 프리뷰 이미지 확인 부탁드립니다!</p>
      <p>감사합니다.<br/>박지연 드림</p>`
  })
  db.messages.replaceAttachments(t1m1, [
    {
      filename: 'Q4_UX_Architecture_Preview.svg',
      contentType: 'image/svg+xml',
      sizeBytes: fs.statSync(sampleChartSvg).size,
      localPath: sampleChartSvg,
      isInline: false
    }
  ])

  const t1m2 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: sent.id,
    uid: ++uidCounter,
    messageIdHeader: '<ux-review-02@fluentmail.demo>',
    inReplyTo: '<ux-review-01@fluentmail.demo>',
    references: ['<ux-review-01@fluentmail.demo>'],
    subject: 'Re: 2026 Q4 데스크톱 메일 클라이언트 UX 리뷰 및 출시 일정 공유',
    fromName: '김민수',
    fromAddress: account.email,
    to: [{ name: '박지연', address: 'jiyeon.park@company.kr' }],
    cc: [{ name: '이도현', address: 'dohyun.lee@company.kr' }],
    dateTs: now - 4 * HOUR,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 6200,
    textBody:
      '지연님, 시안 정말 깔끔합니다! 다크 모드에서 외부 HTML 뉴스레터를 볼 때 눈부심 방지용 배경 토글만 읽기 창 상단에 추가하면 완벽할 것 같습니다.',
    htmlBody: `<p>지연님, 시안 정말 깔끔합니다!</p><p>다크 모드에서 밝은 HTML 뉴스레터를 볼 때 눈부심을 방지할 수 있도록 읽기 창 상단에 <strong>본문 배경 전환 토글</strong>만 추가하면 완벽할 것 같습니다.</p>`
  })

  const t1m3 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<ux-review-03@fluentmail.demo>',
    inReplyTo: '<ux-review-02@fluentmail.demo>',
    references: ['<ux-review-01@fluentmail.demo>', '<ux-review-02@fluentmail.demo>'],
    subject: 'Re: 2026 Q4 데스크톱 메일 클라이언트 UX 리뷰 및 출시 일정 공유',
    fromName: '이도현',
    fromAddress: 'dohyun.lee@company.kr',
    to: [
      { name: '김민수', address: account.email },
      { name: '박지연', address: 'jiyeon.park@company.kr' }
    ],
    dateTs: now - 2 * HOUR,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 7900,
    textBody:
      '백엔드 쪽 ImapFlow IDLE 실시간 푸시와 SQLite FTS5 trigram 한국어 검색도 테스트 통과했습니다. 오늘 오후 4시 최종 점검 미팅 진행하시죠!',
    htmlBody: `<p>백엔드 쪽 <code>ImapFlow IDLE</code> 실시간 푸시와 SQLite FTS5 <code>trigram</code> 한국어 검색도 테스트 통과했습니다.</p><p>오늘 오후 4시 최종 점검 미팅 진행하시죠!</p>`
  })

  const t1m4 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<ux-review-04@fluentmail.demo>',
    inReplyTo: '<ux-review-03@fluentmail.demo>',
    references: [
      '<ux-review-01@fluentmail.demo>',
      '<ux-review-02@fluentmail.demo>',
      '<ux-review-03@fluentmail.demo>'
    ],
    subject: 'Re: 2026 Q4 데스크톱 메일 클라이언트 UX 리뷰 및 출시 일정 공유',
    fromName: '박지연',
    fromAddress: 'jiyeon.park@company.kr',
    to: [
      { name: '김민수', address: account.email },
      { name: '이도현', address: 'dohyun.lee@company.kr' }
    ],
    dateTs: now - 25 * 60 * 1000,
    isRead: false,
    isFlagged: true,
    bodyDownloaded: true,
    sizeBytes: 9100,
    textBody:
      '다크 모드 HTML 배경 토글 반영 완료했습니다! 오후 4시 3층 대회의실(또는 온라인)에서 데모 시연 준비해 두겠습니다.',
    htmlBody: `<p>민수님, 도현님!</p><p>요청하신 <strong>다크 모드 HTML 배경 전환 토글</strong>과 <strong>7초 발송 취소(Undo Send)</strong> 배너까지 모두 반영했습니다.</p><p>오후 4시 3층 대회의실에서 최종 데모 시연 준비해 두겠습니다. 🙌</p>`
  })
  db.messages.assignLabel([t1m1, t1m2, t1m3, t1m4], lblProject.id, true)
  db.messages.assignLabel([t1m4], lblUrgent.id, true)

  // --- Thread 2: Budget Approval with CSV Attachment (Today) ---
  const t2m1 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<budget-q4-01@company.kr>',
    subject: '[결재 요청] 2026 Q4 클라우드 인프라 비용 견적서 검토',
    fromName: '정서윤 (재무팀)',
    fromAddress: 'seoyoon.jung@company.kr',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 3 * HOUR,
    isRead: false,
    isFlagged: true,
    bodyDownloaded: true,
    sizeBytes: 14200,
    textBody:
      '안녕하세요 민수님, 4분기 메일 릴레이 및 스토리지 인프라 견적서를 첨부합니다. 금주 금요일 오전까지 검토 및 승인 회신 부탁드립니다.',
    htmlBody: `<p>안녕하세요 민수님,</p>
      <p>4분기 클라우드 인프라 비용 견적서를 정리해 첨부드립니다.</p>
      <table style="border-collapse:collapse;width:100%;max-width:520px;margin:12px 0;font-size:13px;">
        <thead>
          <tr style="background:#f3f4f6;">
            <th style="border:1px solid #d1d5db;padding:8px;text-align:left;">항목</th>
            <th style="border:1px solid #d1d5db;padding:8px;text-align:right;">월 예상(USD)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="border:1px solid #d1d5db;padding:8px;">IMAP/SMTP 릴레이 서버</td><td style="border:1px solid #d1d5db;padding:8px;text-align:right;">$420</td></tr>
          <tr><td style="border:1px solid #d1d5db;padding:8px;">오브젝트 스토리지(첨부)</td><td style="border:1px solid #d1d5db;padding:8px;text-align:right;">$185</td></tr>
          <tr><td style="border:1px solid #d1d5db;padding:8px;">모니터링 및 APM</td><td style="border:1px solid #d1d5db;padding:8px;text-align:right;">$120</td></tr>
          <tr style="font-weight:700;background:#ebf3fc;"><td style="border:1px solid #d1d5db;padding:8px;">합계 (전분기 대비 -12%)</td><td style="border:1px solid #d1d5db;padding:8px;text-align:right;">$725</td></tr>
        </tbody>
      </table>
      <p>금주 금요일 오전까지 검토 의견 회신 부탁드립니다.</p>`
  })
  db.messages.replaceAttachments(t2m1, [
    {
      filename: '2026_Q4_Cloud_Budget_Estimate.csv',
      contentType: 'text/csv',
      sizeBytes: fs.statSync(sampleBudgetCsv).size,
      localPath: sampleBudgetCsv,
      isInline: false
    }
  ])
  db.messages.assignLabel([t2m1], lblReview.id, true)

  // --- Thread 3: Newsletter with External Image (tests External Image Blocking Banner!) ---
  const t3m1 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<newsletter-dec-2026@designweekly.io>',
    subject: '[Design Weekly] Fluent 2 데스크톱 디자인 시스템과 키보드 중심 생산성 트렌드',
    fromName: 'Design Weekly',
    fromAddress: 'digest@designweekly.io',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 1 * DAY - 2 * HOUR,
    isRead: false,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 32500,
    textBody:
      '이번 주 디자인 위클리에서는 Microsoft Fluent 2의 다크 모드 설계, 3단 분할 정보 밀도 전략, 그리고 키보드 중심 커맨드 팔레트 UX 패턴을 다룹니다.',
    htmlBody: `<div style="max-width:600px;font-family:Segoe UI,sans-serif;color:#242424;">
      <h2 style="color:#0F6CBD;margin-bottom:8px;">Design Weekly #142</h2>
      <p style="color:#616161;font-size:13px;">데스크톱 생산성 앱의 부활: 왜 파워 유저는 네이티브 3단 레이아웃을 선택하는가</p>
      <img src="https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=800&q=80" alt="Workspace Banner" style="width:100%;border-radius:8px;margin:12px 0;" />
      <p>이 뉴스레터에는 외부 이미지가 포함되어 있습니다. FluentMail은 개인정보 보호 및 트래킹 픽셀 방지를 위해 외부 이미지를 기본적으로 차단합니다.</p>
      <p>상단의 <strong>[이미지 표시]</strong> 버튼을 눌러 안전하게 이미지를 로드하거나, <a href="https://fluent2.microsoft.design">Fluent 2 공식 가이드</a>를 확인해 보세요.</p>
    </div>`
  })
  db.messages.assignLabel([t3m1], lblNews.id, true)

  // --- Thread 4: Security Alert (Yesterday) ---
  db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<sec-alert-99@security.company.kr>',
    subject: '[보안 안내] IMAP 앱 비밀번호 주기적 갱신 권장',
    fromName: '정보보안팀',
    fromAddress: 'security@company.kr',
    to: [{ name: '전사 임직원', address: 'all@company.kr' }],
    dateTs: now - 1 * DAY - 5 * HOUR,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 5400,
    textBody:
      '데스크톱 메일 클라이언트 연동 시 2단계 인증 앱 비밀번호를 사용하고, OS 자격 증명 저장소(Windows DPAPI)로 암호화 보관되는 클라이언트를 이용해 주세요.',
    htmlBody: `<p>임직원 여러분 안녕하세요, 정보보안팀입니다.</p><p>외부 메일 클라이언트 연동 시 반드시 <strong>2단계 인증 앱 비밀번호</strong>를 발급해 사용해 주시기 바랍니다.</p>`
  })

  // --- Thread 5: English Partner Email (3 days ago - This Week) ---
  const t5m1 = db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<partner-sync-01@globaltech.com>',
    subject: 'Follow-up: API Integration & Q1 Joint Roadmap',
    fromName: 'Sarah Jenkins',
    fromAddress: 'sarah.jenkins@globaltech.com',
    to: [{ name: 'Minsu Kim', address: account.email }],
    dateTs: now - 3 * DAY,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 8900,
    textBody:
      'Hi Minsu, thanks for the productive call earlier this week. Could we confirm the milestone dates for the January beta rollout? Best, Sarah.',
    htmlBody: `<p>Hi Minsu,</p><p>Thanks for the productive call earlier this week. Could we confirm the milestone dates for the January beta rollout?</p><p>Best regards,<br/><strong>Sarah Jenkins</strong><br/>Partner Engineering, GlobalTech</p>`
  })
  db.messages.assignLabel([t5m1], lblProject.id, true)

  // --- Thread 6: Older Email (10 days ago) ---
  db.messages.upsertMessage({
    accountId: account.id,
    folderId: inbox.id,
    uid: ++uidCounter,
    messageIdHeader: '<hr-workshop-2026@company.kr>',
    subject: '2026 하반기 제품팀 워크숍 장소 투표 안내',
    fromName: '인사총무팀',
    fromAddress: 'hr@company.kr',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 10 * DAY,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 4200,
    textBody:
      '하반기 제품팀 워크숍 장소 후보(강릉/제주/속초) 투표가 오픈되었습니다. 이번 주 수요일까지 참여 부탁드립니다.',
    htmlBody: `<p>안녕하세요, 인사총무팀입니다.</p><p>하반기 제품팀 워크숍 장소 후보(강릉 / 제주 / 속초) 투표가 오픈되었습니다.</p>`
  })

  // --- Drafts folder sample ---
  db.messages.upsertMessage({
    accountId: account.id,
    folderId: drafts.id,
    uid: ++uidCounter,
    messageIdHeader: '<draft-q1-plan@fluentmail.demo>',
    subject: '[초안] 2027 Q1 이메일 앱 확장 로드맵 (캘린더/할 일 연동)',
    fromName: '김민수',
    fromAddress: account.email,
    to: [{ name: '박지연', address: 'jiyeon.park@company.kr' }],
    dateTs: now - 90 * 60 * 1000,
    isRead: true,
    isFlagged: false,
    isDraft: true,
    bodyDownloaded: true,
    sizeBytes: 3100,
    textBody: '1. CalDAV 일정 연동\n2. CardDAV 주소록 자동 동기화\n3. 스누즈 및 예약 발송 기능',
    htmlBody: '<p><strong>2027 Q1 확장 로드맵 초안</strong></p><ol><li>CalDAV 일정 연동</li><li>CardDAV 주소록 자동 동기화</li><li>스누즈 및 예약 발송 기능</li></ol>'
  })

  // --- Custom Project subfolder sample ---
  const projMsg = db.messages.upsertMessage({
    accountId: account.id,
    folderId: projectFolder.id,
    uid: ++uidCounter,
    messageIdHeader: '<roadmap-spec-2026@company.kr>',
    subject: '2026 제품 로드맵 v2.4 최종 확정본',
    fromName: '최현우 (CTO)',
    fromAddress: 'hyunwoo.choi@company.kr',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 5 * DAY,
    isRead: true,
    isFlagged: true,
    bodyDownloaded: true,
    sizeBytes: 11000,
    textBody: '확정된 2026 제품 로드맵 v2.4를 공유합니다. 보안과 속도를 최우선 KPI로 설정했습니다.',
    htmlBody: '<p>확정된 <strong>2026 제품 로드맵 v2.4</strong>를 공유합니다. 보안과 로컬-퍼스트 속도를 최우선 KPI로 설정했습니다.</p>'
  })
  db.messages.assignLabel([projMsg], lblProject.id, true)

  // --- Archive & Trash samples ---
  db.messages.upsertMessage({
    accountId: account.id,
    folderId: archive.id,
    uid: ++uidCounter,
    messageIdHeader: '<archive-2026-01@company.kr>',
    subject: 'Q3 고객 만족도 설문 결과 리포트',
    fromName: 'CX팀',
    fromAddress: 'cx@company.kr',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 25 * DAY,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 7500,
    textBody: 'Q3 고객 만족도(CSAT) 94.2점을 달성했습니다. 주요 피드백 요약을 보관합니다.',
    htmlBody: '<p>Q3 고객 만족도(CSAT) <strong>94.2점</strong>을 달성했습니다.</p>'
  })

  db.messages.upsertMessage({
    accountId: account.id,
    folderId: junk.id,
    uid: ++uidCounter,
    messageIdHeader: '<promo-junk-01@spam.example>',
    subject: '(광고) 지금 클릭하면 특별 혜택 제공!',
    fromName: '마케팅 프로모션',
    fromAddress: 'noreply@promo.example',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 4 * DAY,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 2100,
    textBody: '광고성 스팸 테스트 메일입니다.',
    htmlBody: '<p>광고성 스팸 테스트 메일입니다.</p>'
  })

  db.messages.upsertMessage({
    accountId: account.id,
    folderId: trash.id,
    uid: ++uidCounter,
    messageIdHeader: '<old-notice-trash@company.kr>',
    subject: '지난달 회의실 예약 알림 (만료)',
    fromName: '사내 예약 시스템',
    fromAddress: 'booking@company.kr',
    to: [{ name: '김민수', address: account.email }],
    dateTs: now - 14 * DAY,
    isRead: true,
    isFlagged: false,
    bodyDownloaded: true,
    sizeBytes: 1800,
    textBody: '만료된 회의실 예약 알림입니다.',
    htmlBody: '<p>만료된 회의실 예약 알림입니다.</p>'
  })

  // Recalculate folder counts
  for (const f of [inbox, drafts, sent, archive, junk, trash, projectFolder]) {
    db.folders.recalculateCounts(f.id)
  }

  return account
}
