# FluentMail

**Modern Outlook (Fluent 2) 스타일 데스크톱 이메일 클라이언트**

Electron, React, TypeScript, Fluent UI v9, ImapFlow, Nodemailer, SQLite(sql.js + FTS5)를 기반으로 구축된 멀티 계정 데스크톱 메일 클라이언트입니다.

---

## 주요 기능

- **3-Pane Outlook 워크스페이스**
  - 폴더 사이드바 · 메일 목록 · 읽기 창으로 구성된 크기 조절 가능(`react-resizable-panels`) 레이아웃
  - 가상 스크롤(`@tanstack/react-virtual`) 기반 대용량 메일 목록 렌더링
  - `Light` / `Dark` / `System` 테마 및 `Compact` / `Cozy` / `Roomy` 밀도 설정 지원
  - Windows 네이티브 타이틀바 오버레이(`titleBarOverlay`) 테마 동기화
- **멀티 계정 & 실시간 IMAP/SMTP 동기화**
  - 여러 메일 계정의 통합 받은편지함(`All Inboxes`) 및 계정별 폴더 관리
  - **IMAP IDLE** 실시간 새 메일 수신 및 OS 데스크톱 알림
  - SMTP 발송 및 오프라인/재시도 발신함 큐(`outbox_queue`) 관리
  - 실제 메일 계정 없이 바로 체험할 수 있는 **데모 계정 모드** 제공
- **대화 스레드 & 리치 텍스트 작성**
  - `Message-ID`, `In-Reply-To`, `References`, 정규화된 제목 기반 스레드 묶기
  - **TipTap** 기반 리치 텍스트 편집기(서식, 색상, 링크, 테이블, 이미지 삽입, 수신자 칩 입력)
  - 답장 · 전체 답장 · 전달 인라인 작성 및 계정별 HTML 서명 지원
  - 첨부파일 바 및 미리보기 모달
- **빠른 로컬 전문 검색 (한국어 최적화)**
  - SQLite **FTS5 `trigram`** 토크나이저 우선 적용(미지원 시 `unicode61` 자동 폴백)으로 한국어 부분 문자열 검색 지원
  - 검색 연산자 파서 및 원격 IMAP 검색 연동
- **생산성 도구**
  - 명령 팔레트(`Ctrl+K` / `Cmd+K`) 및 단축키 안내 모달(`?`)
  - 라벨(카테고리) 색상 관리, 즐겨찾기 폴더, 필터 칩(`전체`, `안 읽음`, `중요`, `첨부파일`) 및 정렬

---

## 지원 메일 제공자 프리셋

계정 추가 마법사에서 아래 프리셋과 단계별 앱 비밀번호 설정 가이드를 제공하며, 추가 전 **IMAP/SMTP 연결 테스트**를 즉시 수행할 수 있습니다.

| 제공자 | IMAP 서버 | SMTP 서버 | 비고 |
| --- | --- | --- | --- |
| **Gmail** | `imap.gmail.com:993` (SSL/TLS) | `smtp.gmail.com:465` (SSL/TLS) | 2단계 인증 후 16자리 앱 비밀번호 사용 |
| **네이버 메일** | `imap.naver.com:993` (SSL/TLS) | `smtp.naver.com:465` (SSL/TLS) | 웹 설정에서 IMAP/SMTP 사용함 활성화 |
| **다음 / 카카오메일** | `imap.daum.net:993` (SSL/TLS) | `smtp.daum.net:465` (SSL/TLS) | 웹 설정에서 IMAP/POP3 활성화 |
| **Outlook / Microsoft 365** | `outlook.office365.com:993` (SSL/TLS) | `smtp.office365.com:587` (STARTTLS) | 앱 비밀번호 또는 테넌트 IMAP 정책 확인 |
| **사내 메일 / 직접 입력** | 사용자 지정 | 사용자 지정 | 호스트 · 포트 · SSL/STARTTLS 직접 구성 |
| **데모 계정** | 로컬 시드 데이터 | 로컬 시드 데이터 | 네트워크 설정 없이 UI/기능 즉시 체험 |

---

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| **Desktop / Build** | Electron 35, `electron-vite`, `electron-builder` (Windows NSIS), TypeScript 5.7 |
| **Frontend UI** | React 18, Fluent UI React v9 (`@fluentui/react-components`), Tailwind CSS v4, `react-resizable-panels` |
| **State & Data** | Zustand, TanStack React Query, TanStack React Virtual |
| **Rich Text Editor** | TipTap (`starter-kit`, `table`, `link`, `image`, `text-align`, `color`, `underline`, `placeholder`) |
| **Mail Protocols** | ImapFlow (IMAP + IDLE), Nodemailer (SMTP), Mailparser, `iconv-lite` |
| **Local Storage** | `sql.js` (SQLite + FTS5 `trigram`/`unicode61`) |
| **Security** | Electron `safeStorage` (OS 키체인 암호화), DOMPurify, Context Isolation & Sandbox |
| **Testing** | Vitest (단위 · 통합 테스트), Playwright (E2E 테스트) |

---

## 프로젝트 구조

```text
.
├── src/
│   ├── main/                    # Electron 메인 프로세스
│   │   ├── index.ts             # 윈도우 생성, 앱 수명주기, 데스크톱 알림
│   │   ├── ipcHandlers.ts       # IPC 핸들러 등록
│   │   ├── db/                  # SQLite 어댑터, 마이그레이션(FTS5), 리포지토리
│   │   ├── mail/                # IMAP/SMTP 서비스, MIME 파서, 동기화 매니저, 스레드 빌더, 프리셋, 데모 시드
│   │   └── security/            # Electron safeStorage 기반 자격 증명 암호화 저장소
│   ├── preload/                 # contextBridge 기반 안전한 렌더러 API 노출
│   ├── renderer/                # React + Fluent UI 프론트엔드
│   │   └── src/
│   │       ├── components/      # layout, sidebar, list, reading, compose, search, modals, onboarding
│   │       ├── hooks/           # TanStack Query 훅, 키보드 단축키 훅
│   │       ├── store/           # Zustand UI 상태 스토어
│   │       ├── styles/          # 디자인 토큰 CSS
│   │       ├── theme/           # Fluent 2 라이트/다크 테마
│   │       └── utils/           # 포맷터 유틸리티
│   └── shared/                  # 메인·렌더러 공용 타입, IPC 채널, HTML 새니타이저, 검색 파서
└── tests/
    ├── unit/                    # HTML 새니타이저, MIME 파서, 검색 파서, SQLite FTS, 스레드, IMAP/SMTP 테스트
    └── e2e/                     # Playwright Electron E2E 테스트
```

---

## 시작하기

### 사전 요구 사항
- Node.js 20 이상
- npm

### 설치 및 실행

```bash
# 의존성 설치
npm install

# 개발 모드로 앱 실행
npm run dev
```

### 빌드 및 패키징

```bash
# TypeScript 타입 체크 (main/preload + renderer)
npm run typecheck

# 프로덕션 번들 빌드
npm run build

# 빌드 결과 미리보기
npm run preview

# Windows 인스톨러(NSIS) 패키징
npm run dist:win
```

### 데이터 저장 경로

기본적으로 로컬 데이터베이스(`fluentmail.db`)와 첨부파일 캐시(`attachments/`)는 OS의 Electron `userData` 디렉터리에 저장됩니다. 환경 변수 `FLUENTMAIL_DATA_DIR`을 지정하면 저장 경로를 변경할 수 있습니다.

---

## 테스트

```bash
# 단위 / 통합 테스트 실행 (Vitest)
npm test

# 단위 테스트 워치 모드
npm run test:watch

# E2E 테스트 실행 (Playwright)
npm run test:e2e
```

---

## 검색 연산자

검색창(`/` 또는 `Ctrl+E`)에서 자유 키워드와 함께 아래 연산자를 조합해 사용할 수 있습니다. 공백이 포함된 값은 큰따옴표(`"..."`)로 감쌉니다.

| 연산자 | 예시 | 설명 |
| --- | --- | --- |
| `from:` | `from:alice@example.com` | 보낸 사람 필터 |
| `to:` | `to:"홍길동"` | 받는 사람 필터 |
| `subject:` | `subject:견적서` | 제목 필터 |
| `label:` / `category:` | `label:업무` | 라벨(카테고리) 필터 |
| `has:attachment` | `has:attachment` | 첨부파일이 있는 메일 |
| `is:unread` / `is:read` | `is:unread` | 읽음 / 안 읽음 상태 |
| `is:flagged` / `is:starred` | `is:flagged` | 중요 표시된 메일 |
| `after:` / `since:` | `after:2026-01-01` | 지정 날짜 이후 (`YYYY-MM-DD`) |
| `before:` / `until:` | `before:2026-12-31` | 지정 날짜 이전 (`YYYY-MM-DD`) |

---

## 키보드 단축키

| 단축키 | 동작 |
| --- | --- |
| `Ctrl+K` / `Cmd+K` | 명령 팔레트 열기/닫기 |
| `Ctrl+E` / `Cmd+E` 또는 `/` | 검색창 포커스 |
| `?` | 단축키 안내 모달 열기 |
| `N` | 새 메일 작성 |
| `J` / `↓`, `K` / `↑` | 다음 / 이전 스레드 이동 |
| `R` / `A` / `F` | 답장 / 전체 답장 / 전달 |
| `S` | 중요 표시(플래그) 토글 |
| `U` / `Q` | 안 읽음 / 읽음으로 표시 |
| `E` | 보관함(Archive)으로 이동 |
| `Delete` 또는 `#` | 메일 삭제 |
| `G` 후 `I` / `S` / `D` | 통합 받은편지함 / 보낸편지함 / 임시보관함 이동 |

---

## 보안 설계

- **프로세스 격리**: 렌더러 윈도우에 `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` 적용
- **자격 증명 암호화**: 메일 계정 비밀번호는 Electron `safeStorage`를 통해 OS 키체인(Windows DPAPI 등)으로 암호화 저장
- **안전한 HTML 메일 렌더링**:
  - `DOMPurify`로 `<script>`, `<iframe>`, `<object>`, `<form>` 등 위험 태그 및 인라인 이벤트 핸들러 제거
  - 외부 이미지(`http:`/`https:` 및 CSS `background: url(...)`) 기본 차단으로 추적 픽셀 방지 (인라인 `cid:` 이미지는 안전하게 표시)
  - 링크는 `http:`, `https:`, `mailto:` 프로토콜만 허용하고 외부 기본 브라우저로 안전하게 열기
