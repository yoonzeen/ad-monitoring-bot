# 광고 모니터링 봇 (Playwright) + 대시보드 (Vite/React)

이 레포는 **실제 브라우저(Playwright/Chromium)** 로 페이지를 열어 상태를 점검하고, 결과를 타깃별 JSON로 저장합니다.  
대시보드(React)는 이 JSON을 읽어 “이상 없음 / 이상 감지 / 고쳐야 할 항목”을 웹에서 확인할 수 있게 합니다.

- **모니터 실행기**: `scripts/monitor.js` (`npm run monitor`)
- **대시보드**: Vite + React (`npm run dev` / `npm run build`)
- **결과 파일**: `public/news/view/monitor-report.json`, `public/news/home/monitor-report.json`, `public/pann/view/monitor-report.json`, `public/pann/home/monitor-report.json` 및 PC용 `public/news/pc/*`, `public/pann/pc/*`
- **호환 경로**: 이전 대시보드/캐시 대응용으로 `public/news/monitor-report.json`, `public/pann/monitor-report.json`도 함께 생성됨

## 무엇을 감지하나

- **HTTP 상태 코드**: 2xx가 아니면 실패로 기록
- **JS 런타임 에러**: `pageerror` 이벤트 수집 (옵션에 따라 실패 처리)
- **콘솔 에러/경고**: `console`의 `error`/`warning` 수집 (옵션에 따라 실패 처리)
- **네트워크 실패**: `requestfailed` 수집 (옵션에 따라 실패 처리)

## 빠른 시작 (로컬)

> Node.js **24 이상**이 필요합니다. 기준 버전은 `.nvmrc`(24.22.1)이며 GitHub Actions도 이 파일을 따릅니다. GitLab CI는 Playwright Docker 이미지에 포함된 Node 24.x를 사용합니다.

### 1) 설치

```bash
npm ci
```

Playwright 브라우저(Chromium)는 최초 1회 설치가 필요할 수 있습니다.

```bash
npx playwright install chromium
```

### 2) `.env` 설정

`.env.example`을 `.env`로 복사 후 기사 페이지와 홈 페이지 URL을 각각 지정합니다.

```bash
MONITOR_TARGET_URL_NEWS_VIEW=https://m.news.nate.com/view/20260223n02867
MONITOR_TARGET_URL_NEWS_HOME=https://m.news.nate.com/
MONITOR_TARGET_URL_PANN_VIEW=https://m.pann.nate.com/talk/375312093
MONITOR_TARGET_URL_PANN_HOME=https://m.pann.nate.com/

MONITOR_TARGET_URL_NEWS_PC_VIEW=https://news.nate.com/view/20260615n08067
MONITOR_TARGET_URL_NEWS_PC_HOME=https://news.nate.com/
MONITOR_TARGET_URL_PANN_PC_VIEW=https://pann.nate.com/talk/375431569
MONITOR_TARGET_URL_PANN_PC_HOME=https://pann.nate.com/
```

> 참고: GitHub Actions 기본값은 모바일 기존 URL과 PC 추가 URL을 모두 포함하며, Variables/Secrets로 언제든 덮어쓸 수 있습니다.

### 3) 모니터 실행 (리포트 생성)

```bash
npm run monitor:all
```

성공/실패 여부와 무관하게(설정에 따라) 각 타깃의 `public/<scope>/monitor-report.json`이 갱신됩니다.

### 4) 대시보드 실행

```bash
npm run dev
```

대시보드는 `news/view`, `news/home`, `pann/view`, `pann/home` 및 PC용 `news/pc/*`, `pann/pc/*` 경로의 JSON을 fetch 해서 결과를 보여줍니다.  
리포트가 없으면 “리포트를 찾을 수 없습니다”로 표시됩니다.

## 환경변수

`.env.example`을 기준으로, 실제로 `scripts/monitor.js`에서 사용하는 주요 값들입니다.

### 타깃 URL

- **`MONITOR_TARGET_URL_NEWS_VIEW`**: 뉴스 뷰 모니터링 대상 URL
- **`MONITOR_TARGET_URL_NEWS_HOME`**: 뉴스 홈 모니터링 대상 URL
- **`MONITOR_TARGET_URL_PANN_VIEW`**: 판 뷰 모니터링 대상 URL
- **`MONITOR_TARGET_URL_PANN_HOME`**: 판 홈 모니터링 대상 URL
- **`MONITOR_TARGET_URL_NEWS_PC_VIEW`**: PC 뉴스 기사뷰 모니터링 대상 URL
- **`MONITOR_TARGET_URL_NEWS_PC_HOME`**: PC 뉴스 홈 모니터링 대상 URL
- **`MONITOR_TARGET_URL_PANN_PC_VIEW`**: PC 판 뷰 모니터링 대상 URL
- **`MONITOR_TARGET_URL_PANN_PC_HOME`**: PC 판 홈 모니터링 대상 URL
- **`MONITOR_TARGET_URL`**: 단일 타깃 수동 실행용 override

### 출력

- **`MONITOR_TARGET_SCOPE`**: 타깃 구분값 (`news`, `news-home`, `pann`, `pann-home`, `news-pc`, `news-pc-home`, `pann-pc`, `pann-pc-home`, 스코프 실행 스크립트에서 자동 지정)
- **`MONITOR_REPORT_PATH`**: 리포트 저장 경로 (기본 `public/<scope>/monitor-report.json`)
  - 값이 `none`(대소문자 무관) 또는 `0`이면 파일 저장을 생략합니다.

### 타임아웃/대기

- **`MONITOR_TIMEOUT_MS`**: Playwright 액션 기본 타임아웃 (기본 45000)
- **`MONITOR_NAV_TIMEOUT_MS`**: 네비게이션 타임아웃 (기본 30000)
- **`MONITOR_WAIT_AFTER_LOAD_MS`**: 로딩 후 추가 대기(ms) (기본 1500)

### 실패 판정 옵션

- **`MONITOR_FAIL_ON_PAGEERROR`**: `pageerror`가 있으면 실패로 기록 (기본 `true`)
- **`MONITOR_FAIL_ON_CONSOLE_ERROR`**: console `error`가 있으면 실패로 기록 (기본 `true`)
- **`MONITOR_FAIL_ON_BLANK_PAGE`**: 페이지 백화(본문 요소가 가장 많았던 때의 20% 이하로 줄어듦, 잠깐 비었다가 다시 찬 경우 포함)를 실패로 기록 (기본 `true`). 본문을 통째로 지운 스크립트 위치도 함께 남기고, 팀룸 알림 지면 맨 위에 싣는다
- **`MONITOR_FAIL_ON_REQUEST_FAILED`**: `requestfailed`가 있으면 실패로 기록 (기본 `false`)
- **`MONITOR_IGNORE_ERROR_PATTERNS`**: 무시할 에러 패턴(부분 문자열) 목록 (콤마 구분)

### 기타

- **`MONITOR_USER_AGENT`**: User-Agent (기본 `ad-monitoring-bot/1.0 (+https://github.com)`)

## 리포트 포맷 (`public/<scope>/monitor-report.json`)

대시보드가 기대하는 타입은 `src/monitor/types.ts`의 `MonitorReport`입니다.

```json
{
  "ok": true,
  "url": "https://example.com",
  "status": 200,
  "durationMs": 1234,
  "checkedAt": "2026-02-20T12:34:56.000Z",
  "failures": [],
  "diagnostics": {
    "pageErrors": [{ "message": "…", "stack": "…" }],
    "consoleMessages": [{ "type": "error|warning", "text": "…" }],
    "requestFailures": [
      { "url": "…", "method": "GET", "resourceType": "script", "errorText": "net::ERR_FAILED" }
    ]
  }
}
```

- `ok`: 최종 성공 여부
- `failures`: 사람이 읽을 수 있는 실패 사유 목록
- `diagnostics`: 원인 파악용 상세 로그(에러/콘솔/네트워크)

## 데이터 축적(히스토리)

각 타깃 리포트는 “최신 1건”이고, 배포 환경에서는 타깃별 `history.json`에 계속 누적합니다.

- 뉴스 뷰 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/news/view/monitor-report.json`
- 뉴스 뷰 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/news/view/history.json`
- 뉴스 호환 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/news/monitor-report.json`
- 뉴스 호환 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/news/history.json`
- 뉴스 홈 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/news/home/monitor-report.json`
- 뉴스 홈 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/news/home/history.json`
- PC 뉴스 기사뷰 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/news/pc/view/monitor-report.json`
- PC 뉴스 기사뷰 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/news/pc/view/history.json`
- PC 뉴스 홈 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/news/pc/home/monitor-report.json`
- PC 뉴스 홈 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/news/pc/home/history.json`
- 판 뷰 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/pann/view/monitor-report.json`
- 판 뷰 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/pann/view/history.json`
- 판 호환 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/pann/monitor-report.json`
- 판 호환 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/pann/history.json`
- 판 홈 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/pann/home/monitor-report.json`
- 판 홈 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/pann/home/history.json`
- PC 판 뷰 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/pann/pc/view/monitor-report.json`
- PC 판 뷰 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/pann/pc/view/history.json`
- PC 판 홈 최신 결과: `https://yoonzeen.github.io/ad-monitoring-bot/pann/pc/home/monitor-report.json`
- PC 판 홈 누적 기록: `https://yoonzeen.github.io/ad-monitoring-bot/pann/pc/home/history.json`

대시보드 화면 하단의 **최근 실행 기록**에서 최근 N건을 바로 확인할 수 있습니다.

## GitHub Actions (스케줄 실행 + Pages 배포)

워크플로 파일: `.github/workflows/ad-monitor.yml`

- **스케줄**: `cron: '7,22,37,52 * * * *'` (UTC 기준 시간당 여러 fallback 시도)
  - GitHub scheduled event 누락에 대비해 한 시간에 여러 번 트리거하고, 같은 UTC 시간에 이미 성공한 scheduled run이 있으면 나머지는 자동 skip합니다.
- **실행 대상**: 매 실행마다 모바일 `news`, `news-home`, `pann`, `pann-home`과 PC `news-pc`, `news-pc-home`, `pann-pc`, `pann-pc-home`을 모두 수집
- **Node**: `.nvmrc` 기준 (24.22.1)
- **브라우저 설치**: `npx playwright install --with-deps chromium`
- **리포트 업로드**: Pages용 8개 타깃 `dist/*/monitor-report.json`을 artifact로 업로드
- **Pages 배포(선택)**: `npm run build` 후 `dist/`를 GitHub Pages로 배포
  - 이때 `VITE_BASE`를 `/<repo-name>/`로 주입해서 경로가 맞게 동작하도록 합니다. (`vite.config.ts` 참고)

필수 Variables/Secrets:

- **`MONITOR_TARGET_URL_NEWS_VIEW`**
- **`MONITOR_TARGET_URL_NEWS_HOME`**
- **`MONITOR_TARGET_URL_PANN_VIEW`**
- **`MONITOR_TARGET_URL_PANN_HOME`**
- **`MONITOR_TARGET_URL_NEWS_PC_VIEW`**
- **`MONITOR_TARGET_URL_NEWS_PC_HOME`**
- **`MONITOR_TARGET_URL_PANN_PC_VIEW`**
- **`MONITOR_TARGET_URL_PANN_PC_HOME`**

## 네이트온 팀룸 알림

매 실행 후 `npm run notify:teamroom`(`scripts/notify-teamroom.js`)이 돌지만, 실제로 보내는 건 **한국시간 오전 9시·오후 3시대의 첫 실행**뿐입니다. 그때 지난번 보낸 실행 이후의 실행을 한 묶음으로 보고 **새로 생긴 문제만** 보냅니다. 보낼 게 없으면 아무것도 보내지 않습니다.

- 사이 시간(예: 오후 8시)에 생긴 문제는 다음 회차(오전 9시)에 실립니다.
- 그 시간대에 실행이 하나도 없으면(스케줄 지연·누락) 그 회차는 건너뛰고 다음 회차에 모아서 보냅니다.

- **새로 잡힌 오류**: 이 지면의 전체 기록에서 한 번도 나온 적 없는 오류·경고가 이번 실행에 나왔을 때. 같은 오류인지는 생애주기 화면과 같은 원인 코드로 판정하고, `무시 가능` 단계는 보내지 않습니다. 이전 기록이 3일 치 미만이면 판정하지 않습니다.
- **광고칸 연속 미노출**: 잘 나오던 광고태그가 3회 연속 미노출이 된 실행에 한 번, 다시 나온 실행에 한 번. `확인 불가`(잴 수 없음)는 미노출로 세지 않습니다. 노출 여부는 캡쳐 전과 후에 한 번씩 재서, 한 번이라도 나왔으면 노출로 봅니다(늦게 뜨는 칸이 캡쳐엔 보이는데 미노출로 잡히지 않도록). 히스토리에 광고칸 기록(`adSlots`)이 4회 이상 쌓인 뒤부터 동작합니다. 칸마다 미노출이었던 실행 시각과, 애드센스·데이블처럼 다른 광고사 칸이면 그 칸을 띄운 네이트 광고태그(`지면@슬롯`)를 함께 적습니다.

상태 파일 없이 히스토리만으로 판정하므로 같은 알림이 반복되지 않습니다. 판정 기준은 `src/monitor/alertDetection.ts`에 있습니다.

설정:

1. 네이트온 팀룸 대화창 → `팀룸 오픈API 연동하기` → Incoming Webhook 추가 후 URL 복사
2. GitHub 저장소 Secrets에 **`NATEON_TEAMROOM_WEBHOOK_URL`** 로 등록 (알림을 보낼 저장소 한 곳에만 — 두 저장소에 모두 넣으면 두 번 옵니다)
3. 대시보드 링크 주소를 바꾸려면 `DASHBOARD_BASE_URL` (기본: 해당 저장소의 GitHub Pages 주소)

로컬에서 보내지 않고 메시지만 확인:

```bash
npm run notify:teamroom -- --dry-run
```

시각과 상관없이 지금 보낸다면 어떤 내용일지 보려면 `--ignore-schedule` 을 함께 붙입니다.

## GitLab CI (참고)

`.gitlab-ci.yml`이 포함되어 있습니다(Playwright 이미지 기반).  
다만 현재 레포 기준으로는 CI 구성/Pages 경로가 조직별로 달라질 수 있으니, 필요에 맞게 조정하세요.

## 주의

- `.gitlab-ci.yml`은 예시로 포함된 상태이며, GitLab Pages 경로/변수는 조직 설정에 따라 다를 수 있습니다.

## 주요 파일

- **`scripts/monitor.js`**: Playwright로 모니터링 후 타깃별 리포트 생성
- **`scripts/run-monitor-target.js`**: 타깃 스코프별 모니터 실행 래퍼
- **`scripts/run-history-target.js`**: 타깃 스코프별 히스토리 갱신 래퍼
- **`public/news/view/monitor-report.json`**, **`public/news/home/monitor-report.json`**, **`public/news/pc/view/monitor-report.json`**, **`public/news/pc/home/monitor-report.json`**, **`public/pann/view/monitor-report.json`**, **`public/pann/home/monitor-report.json`**, **`public/pann/pc/view/monitor-report.json`**, **`public/pann/pc/home/monitor-report.json`**: 최신 리포트(자동 생성/갱신, `.gitignore` 대상)
- **`src/components/MonitorReportPanel.tsx`**: 리포트 로딩/표시 UI
- **`src/monitor/types.ts`**: 리포트 타입 정의
- **`.github/workflows/ad-monitor.yml`**: 스케줄 실행 + Pages 배포
- **`vite.config.ts`**: `VITE_BASE`로 배포 base 경로 제어
