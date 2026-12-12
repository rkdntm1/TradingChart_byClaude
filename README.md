# ChartView

트레이딩뷰 스타일의 실시간 차트 웹앱입니다. 코인은 빗썸(원화)·바이낸스(USDT) 공개 API, 미국 주식은 Alpaca 시세를 Cloudflare Worker로 중계해 보여줍니다.

데모: https://rkdntm1.github.io/TradingChart_byClaude/

## 기능

- **실시간 캔들 차트**: 1분 / 3분 / 5분 / 15분 / 30분 / 1시간 / 4시간 / 일봉 / 주봉 / 월봉, 거래량 히스토그램
  - 체결(trade) WebSocket으로 현재 캔들을 실시간 갱신
  - 왼쪽으로 스크롤하면 과거 캔들을 자동으로 추가 로딩
  - 과거 봉을 보는 중에는 차트 상단 가운데의 **최신 봉으로** 버튼으로 복귀
  - 어두운 차트에 노란 선택 표시, 고정폭 숫자와 가로 격자를 사용
  - 크로스헤어 위치의 시가/고가/저가/종가/등락률/거래량과 지표 값 표시 (RSI·MACD는 각 영역에)
  - 현재 봉 마감 카운트다운, log / % 가격 축, 과거로 스크롤했을 때 "최신 ⇥" 버튼
- **보조지표**: 이동평균(5·20·60·120·200), 볼린저밴드(20, 2), RSI(14), MACD(12, 26, 9)
  - RSI가 과매수 기준을 넘으면 기준선과 RSI 사이를 붉게, 과매도 기준 아래로 내려가면 파랗게 표시
  - **고점·저점**: 앞뒤 5봉에서 가장 높거나 낮고, 양쪽 가격 움직임이 최근 14봉 평균 실제 변동폭의 1.5배 이상인 봉을 검사. 뒤쪽 다섯 번째 봉의 종가도 후보 가격에서 반전 방향으로 평균 변동폭 이상 떨어져 있어야 화살표가 붙음
  - 고점은 RSI(14) 60 이상에서 5포인트 이상 하락, 저점은 40 이하에서 5포인트 이상 상승해야 함. 후보 봉과 직후 2봉 중 하나는 후보 직전 20봉 평균 거래량의 1.25배 이상이어야 함
  - 차트에서 빨간 ▼는 고점 후보, 파란 ▲는 저점 후보를 표시
  - **신호 검증**에서 시작일·종료일을 지정하거나 전반·후반을 나눠 가격 기준과 RSI·거래량을 포함한 기준의 5·10·20봉 후 방향 일치율과 등락률 중앙값을 비교
  - 볼린저밴드 설정에서 상단·중심·하단선과 범례의 색상을 함께 지정
  - 툴바 **⚙ 설정**에서 기간 변경: 이동평균 SMA/EMA·기간 5개, 볼린저 기간·배수, RSI 기간·과매수/과매도선, MACD 단기·장기·시그널. 일봉의 MA200은 최근 200개 일봉의 종가 이동평균
- **드로잉 도구**: 추세선, 연장선, 수평선, 피보나치 되돌림, 사각형, 텍스트 메모, 측정(가격·%·봉 수·기간)
  - 왼쪽 눈 아이콘으로 저장된 드로잉을 가리거나 다시 표시한다. 가린 상태에서 새 드로잉을 시작하면 다시 표시된다.
  - 왼쪽 도구 모음에서 실행취소·다시실행 (최대 50단계)
  - 드로잉을 선택해 가격 영역 메뉴에서 복사하고, 같은 종목의 지정한 위치에 붙여넣기
  - 자석 모드: 점이 가까운 시가/고가/저가/종가에 붙음
  - 두 번 클릭으로 그리기, 선택한 드로잉은 스타일 바 또는 왼쪽 도구 모음에서 삭제
  - 선택한 드로잉의 끝점(핸들) 드래그로 수정, 본체 드래그로 이동
  - 스타일 바에서 색상(6색)·실선/점선·선 두께 변경
  - 텍스트 메모는 선택 후 11·13·16·20·24px 중 하나로 크기 변경
  - 종목별로 저장되며, 기간을 바꿔도 같은 시점·가격에 유지
- **가격 알림**: 헤더의 🔔 버튼 또는 차트 왼쪽 알림 도구(차트에서 가격 클릭)로 설정
  - 차트 가격 영역에서 우클릭하면 클릭한 가격으로 수평선을 긋거나 가격 알림을 추가할 수 있음
  - 목표가가 현재가보다 높으면 상승 돌파, 낮으면 하락 돌파 시 알림 (방향 자동)
  - 화면 안 토스트 + 알림음 + 브라우저 알림(허용 시), 차트에 노란 점선 표시
  - 보고 있는 종목이 아니어도 원화·USDT 전 종목을 감시, 발생 기록 보관
- **마켓 목록**: [원화 · 빗썸] 약 490종목 / [USDT · 바이낸스] 약 530종목 / [미국주식] 41종목 / [관심] 탭, 실시간 시세, 검색(한글/영문/심볼), 관심종목(★)
  - 바이낸스 종목에도 빗썸의 한글 이름을 심볼 기준으로 붙여 표시
  - 원화와 USDT 모두 한국시간 자정 직전에 마감한 전일 종가를 기준으로 등락률 표시
  - 현재가·등락률·거래대금 열을 눌러 정렬 (급등락 종목 찾기)
  - 관심 탭에서 PC는 행 드래그, 모바일은 순서 편집 버튼으로 이동. 새로고침 후에도 유지
  - 미국주식은 헤더에 정규장 / 프리·애프터 / 장 마감 / 휴장 상태와 최근 체결 시각 표시
  - 미국주식: 인기 종목·ETF 41개(애플, 엔비디아, 테슬라, SPY, QQQ…), Alpaca 무료 시세(IEX 기준), 몇 초 간격 갱신
  - 미국주식 탭에서 검색하면 미국 상장 전 종목(약 13,000개)에서 찾아 **+ 추가** 가능 (최대 59개, 추가한 종목은 "빼기"로 제거)
  - 가격 자릿수와 거래대금 단위는 마켓에 맞춰 표시 (원화: 억/조, USDT: 거래소 호가 단위, $M/$B)
- **여러 차트 동시 보기**: 차트 1개 · 좌우 2개 · 위아래 2개 · 2×2. 차트마다 종목/시간봉을 따로 저장하고, 클릭한 활성 차트가 헤더·종목 목록·도구 모음의 대상이 됨. 같은 종목 차트끼리 드로잉 동기화 (휴대폰에서는 활성 차트만 표시)
- **차트 연동**: 분할 화면에서 십자선을 시간 기준으로 맞추고, 활성 차트의 표시 범위를 다른 차트에 적용
- **차트 종류**: 캔들, 종가 라인, 하이킨아시. OHLC 범례와 지표는 실제 시세 기준
- **PNG 캡처**: 활성 차트 하단의 **캡처** 버튼으로 표시 중인 차트, 거래량, 지표, 드로잉을 이미지로 저장
- **차트 위 치이카와**: 활성 차트의 종가 흐름을 따라 오르막에서는 기어가고 내리막에서는 미끄러짐. 차트 하단의 **치이카와** 버튼으로 표시를 끄거나 켤 수 있음
- **종목 비교**: 비교할 종목을 한글·영문 이름이나 심볼로 검색한 뒤, 두 종목의 공통 일봉 첫 종가를 0%로 맞춰 누적 등락률을 비교
- 선택한 종목과 기간은 브라우저에 저장. 로그인하면 관심종목, 순서, 종목별 드로잉, 지표 켜기·끄기와 세부 설정을 Supabase 계정에 저장
- 다크/라이트 모드 자동 전환, 모바일 레이아웃
  - 모바일에서 상단 종목명을 누르면 종목 검색과 관심 목록을 바로 열 수 있고, 지표 설정의 적용 버튼은 하단에 고정
  - 모바일에서 시간봉은 가로로 밀어 보고, **차트 값**으로 범례를 펼친다. 수평선과 가격 알림은 그리기 도구에서도 추가할 수 있다. 관심 탭의 **순서 편집**에서 위·아래 버튼으로 종목을 이동
  - 차트 오른쪽 위 **네 모서리 아이콘**으로 전체화면을 열고 닫음
- **오늘의 재물운**: 한국시간 기준 하루 첫 방문에 오행을 소재로 한 재미용 운세 카드 100개 중 하나를 표시. 오행 포인트 카드에 한복 캐릭터 여섯 명 중 한 명이 무작위로 등장해 인사하고 오행별 한마디를 전함
  - `?fortune=design`에서 같은 운세와 캐릭터로 차트 카드, 달빛 한지, 오행 포인트, 현재 디자인을 비교
  - `?fortune=design&cast=chiikawa`에서 치이카와·우사기·하치와레·모몽가·쿠리만쥬·시사의 한복, 호칭, 오행별 말투를 같은 운세와 배경에 놓고 비교
- **지지·저항 영역**: 11봉 이상 떨어진 반응이 두 번 이상 확인된 가격대를 매수·매도 후보 사각형으로 표시. 영역 밖으로 나간 뒤 3봉 안에 종가가 복귀하고, 복귀 후 3봉 안에 반대쪽 경계 바깥으로 변동폭의 0.5배(14봉 ATR) 이상 밀어낼 때 복귀 반응으로 센다. 복귀 기한을 넘기거나 영역 밖 종가가 1 ATR 이상이면 해당 영역을 무효화한다.
  - **매수 후보**와 **매도 후보** 버튼으로 각 사각형 표시를 전환한다. 이탈 중인 영역은 점선으로 표시하며, 사각형을 누르면 봉 마감 상태와 무효화 가격, 기준 진입가에서 다음 반대 영역까지의 거리를 확인할 수 있다. 4시간봉은 마감 일봉, 일봉은 마감 주봉의 동일 방향 영역과 겹치는지 표시한다.

## 실행

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ 에 정적 파일 생성
```

코인 차트는 API 키 없이 볼 수 있습니다. 브라우저에서 빗썸 API(`api.bithumb.com`)와 바이낸스 시세 전용 API(`data-api.binance.vision`)를 직접 호출합니다.

> 처음에는 업비트 API를 썼지만, 업비트는 브라우저에서 보낸 요청(Origin 헤더 포함)을 10초당 1회로 제한해서 배포 사이트에서 시세를 불러올 수 없었습니다. 빗썸 v1 API는 업비트와 형식이 거의 같고 브라우저에서 바로 호출할 수 있어서 전환했습니다.

## 배포 (GitHub Pages)

`main`에 push하면 GitHub Actions(`.github/workflows/deploy.yml`)가 빌드해서 GitHub Pages에 배포합니다.

- 주소: https://rkdntm1.github.io/TradingChart_byClaude/
- 최초 1회 설정: 저장소 **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로 선택
- `vite.config.ts`의 `base: './'` 덕분에 하위 경로에서도 정적 파일이 올바르게 로드됩니다.

## Supabase 로그인 설정

상단 가격 알림 옆 **로그인**에서 Google 또는 카카오를 선택합니다. 비로그인 상태에서도 차트와 RSI 선을 볼 수 있고 종목당 드로잉 3개를 현재 페이지에서 임시로 사용할 수 있습니다. 드로잉 저장과 네 번째 드로잉, 관심종목, 매수·매도 후보, RSI 음영은 로그인 후 사용할 수 있습니다.

1. **Supabase 프로젝트를 만듭니다.** Free 플랜으로 시작하고 **SQL Editor → New query**에서 [설정 테이블 마이그레이션](supabase/migrations/202612090001_chartview_preferences.sql)을 한 번 실행합니다. Supabase Auth가 회원과 연결된 소셜 계정을 관리합니다. 이어서 [회원 프로필 마이그레이션](supabase/migrations/202612100001_chartview_profiles.sql)을 실행합니다. 마지막으로 [사주 이름 및 출생 시간 마이그레이션](supabase/migrations/202612100002_chartview_birth_details.sql)을 실행합니다. 기존 프로젝트에서는 아직 실행하지 않은 마이그레이션만 순서대로 적용하세요.
2. **ChartView 복귀 주소를 등록합니다.** Supabase **Authentication → URL Configuration**의 **Site URL**과 **Redirect URLs**에 `https://rkdntm1.github.io/TradingChart_byClaude/`를 설정합니다. 로컬에서 시험할 때만 `http://localhost:5173/`도 Redirect URLs에 등록합니다. Google과 카카오에 등록할 콜백은 이 주소와 별도로 Supabase 공급자 화면에 표시되는 `https://<project-ref>.supabase.co/auth/v1/callback`입니다. [Supabase 복귀 주소 안내](https://supabase.com/docs/guides/auth/redirect-urls)
3. **Google을 연결합니다.** Google Auth Platform에서 동의 화면과 외부 사용자를 설정하고 **Web application** OAuth 클라이언트를 만듭니다. **Authorized JavaScript origins**에 `https://rkdntm1.github.io`를, **Authorized redirect URIs**에 Supabase 콜백을 등록합니다. Google Client ID와 Client Secret은 Supabase **Authentication → Sign In / Providers → Google**에 입력하고 활성화합니다. 공개 사이트에서 일반 이용자도 로그인하도록 할 때는 테스트 사용자 설정과 게시 상태를 확인합니다. [Google 연결 안내](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
4. **카카오를 연결합니다.** 카카오디벨로퍼스에서 앱을 만들고 카카오 로그인을 켭니다. **앱 설정 → 플랫폼 키 → REST API 키**에 동일한 Supabase 콜백을 등록하고 카카오 로그인 Client Secret을 활성화합니다. REST API 키와 Client Secret을 Supabase의 **Kakao** 공급자 화면에 입력합니다. 카카오에서 이메일 제공 권한이 없으면 이메일 동의항목을 생략하고 Supabase의 **Allow users without an email**을 켭니다. [카카오 연결 안내](https://supabase.com/docs/guides/auth/social-sign-in/auth-kakao)
5. **GitHub Pages 변수 두 개를 등록합니다.** 저장소 **Settings → Secrets and variables → Actions → Variables**에 `VITE_SUPABASE_URL`과 `VITE_SUPABASE_PUBLISHABLE_KEY`를 추가합니다. 값은 Supabase 프로젝트 URL과 `sb_publishable_`로 시작하는 공개 키입니다. Google·카카오 Client Secret은 각 Supabase 공급자 설정에만 넣습니다. Supabase secret/service-role 키는 프런트엔드에서 사용하지 않습니다.
6. **다시 배포합니다.** GitHub **Actions → Deploy to GitHub Pages → Run workflow**를 실행합니다. 실제 사이트에서 두 공급자로 각각 로그인하고, 로그아웃 뒤 로그인 제한과 다른 기기에서 설정이 불러와지는지 확인합니다.

로컬 개발 시에는 위 공개 변수 두 개를 `.env.local`에 넣고 개발 서버를 다시 시작합니다. 변수가 없으면 로그인 안내창은 열리지만 두 공급자 버튼은 설정 완료까지 비활성화됩니다.

### ID·비밀번호 가입

1. Supabase **SQL Editor → New query**에서 [가입 제한](supabase/migrations/202612110002_chartview_email_signup_limit.sql)과 [ID 가입](supabase/migrations/202612110003_chartview_id_signup.sql)을 순서대로 실행합니다. 이미 성공한 파일은 건너뜁니다.
2. **Authentication → Hooks → Before User Created**에서 PostgreSQL 함수 `public.chartview_before_password_signup`을 선택하고 활성화합니다. 이전 안내의 `chartview_before_user_created`를 이미 선택했다면 새 함수로 바꿉니다. **Authentication → Sign In / Providers → Email** 공급자는 Supabase 비밀번호 인증에 쓰이므로 켜 둡니다. **Confirm email**은 켜 둔 채 사용합니다. ChartView ID는 예약된 내부 주소로 매핑되고 DB에서 해당 계정만 확인 처리되므로, 회원 가입에 이메일 입력이나 SMTP가 필요 없습니다. [Supabase Auth Hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
3. GitHub Pages를 배포합니다.

ID는 영문·숫자·밑줄 3~24자이며 대소문자를 구분하지 않습니다. 가입 제한은 Hook 활성화 후 새 일반 계정에 적용됩니다. 같은 공인 IP 또는 같은 브라우저 저장소로는 계정을 추가할 수 없으므로 공유 네트워크에서도 제한이 적용됩니다. 브라우저 저장소 기반 식별자는 물리 기기를 검증하지 않습니다. Google·카카오 로그인에는 이 가입 제한을 적용하지 않습니다.

**Talk**를 사용하려면 Supabase **SQL Editor → New query**에서 [Talk 마이그레이션](supabase/migrations/202612100003_chartview_talk.sql)과 [Talk 프로필 마이그레이션](supabase/migrations/202612100004_chartview_talk_profiles.sql)을 순서대로 실행합니다. 로그인한 회원끼리 게시글과 댓글을 읽고 쓸 수 있습니다. 게시글은 100자, 댓글은 500자까지이며 사진은 게시글당 1장(JPG·PNG·WebP·GIF, 최대 5MB)을 올릴 수 있습니다. **프로필 수정**에서 고유 ID와 프로필 사진을 등록하면 기존 게시글과 댓글에도 같은 프로필이 표시됩니다. 프로필 사진은 최대 2MB입니다.

게시글 좋아요와 인기 글 정렬을 사용하려면 [Talk 좋아요 마이그레이션](supabase/migrations/202612100005_chartview_talk_likes.sql)도 적용합니다. 좋아요 1위 게시글 하나를 맨 위에 고정하고, 나머지 게시글은 최신순으로 표시합니다. 좋아요 수가 같으면 더 최근 글이 우선입니다.

한글 프로필 ID를 사용하려면 [Talk 한글 ID 마이그레이션](supabase/migrations/202612100006_chartview_talk_korean_handles.sql)을 적용합니다. ID에는 한글, 영문, 숫자, 밑줄을 사용할 수 있습니다.

내 게시글·댓글 수정 및 삭제와 댓글 수를 사용하려면 [Talk 편집 마이그레이션](supabase/migrations/202612100007_chartview_talk_edit_delete.sql)을 적용합니다. 작성자만 자신의 글이나 댓글을 수정·삭제할 수 있습니다.

게시글 작성과 수정에 500자 한도를 적용하려면 [Talk 게시글 길이 마이그레이션](supabase/migrations/202612110005_chartview_talk_post_length.sql)을 실행합니다.

Talk 멘션 알림을 켜려면 [Talk 멘션 마이그레이션](supabase/migrations/202612110004_chartview_talk_mentions.sql)을 실행합니다. 적용 후 등록하거나 수정한 게시글과 댓글에서 받은 멘션을 상단 알림에서 확인할 수 있습니다.

로그인 후 **내 계정 → 이 기기의 설정 가져오기**를 선택하면 기존 브라우저의 드로잉·관심종목·지표 설정을 아직 비어 있는 계정 항목에 가져옵니다. 계정당 드로잉은 모든 종목을 합쳐 20개까지 저장할 수 있습니다. 기존 20개 초과 드로잉은 유지되며 한도 미만이 될 때까지 추가가 제한됩니다. 관리자는 Supabase의 `chartview_profiles` 테이블에서 해당 회원의 `role`을 `admin`으로 변경한 뒤 다시 로그인하면 드로잉 한도가 적용되지 않습니다. 회원은 **내 계정**에서 내 사주 정보를 등록하거나 수정할 수 있습니다. 로그인 세션과 토큰 갱신은 Supabase SDK가 처리하며, 설정 변경은 묶어서 저장합니다. 연결이 끊긴 동안의 미전송 변경은 해당 계정별로 브라우저에 임시 보관하고 다시 연결되면 전송합니다. 다른 기기에서는 새로고침하거나 다시 로그인할 때 서버에 저장된 최신 설정을 읽습니다.

## 미국 주식 (Cloudflare Worker)

미국 주식 시세는 API 키가 필요해서, 키를 숨겨 주는 Cloudflare Worker(`worker/`)를 거칩니다.

```
브라우저 ──▶ Cloudflare Worker (Alpaca 키 보관 · 짧은 캐시) ──▶ Alpaca Market Data (IEX)
```

- Worker 주소는 `.env`의 `VITE_US_STOCK_PROXY`로 지정합니다(공개 주소, 키 아님). 값이 없으면 미국주식 탭은 숨겨집니다.
- Worker 배포 (GitHub push로는 자동 배포되지 않음):

```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put ALPACA_KEY_ID      # 최초 1회
npx wrangler secret put ALPACA_SECRET_KEY  # 최초 1회
```

> Windows PowerShell에서 `npx`가 실행 정책 때문에 막히면 `npx.cmd`를 사용하세요.

## 구조

```
src/
  lib/market/            데이터 소스 계층 (거래소와 무관한 공통 형태)
    types.ts              Market/Ticker/Candle/Trade, DataSource 인터페이스, bucketStart
    net.ts                재시도·백오프 HTTP, 자동 재연결 WebSocket
    format.ts             마켓별 가격/거래대금 포맷 (KRW / USDT)
    bithumb.ts            빗썸 어댑터 (원화, KST 기준 캔들)
    binance.ts            바이낸스 어댑터 (USDT, UTC 기준 캔들)
    usstocks.ts           미국 주식 어댑터 (Worker 경유, polling)
    index.ts              SOURCES, sourceOf(코드)
  lib/indicators.ts       SMA / EMA / 볼린저밴드 / RSI / MACD 계산
  lib/chartIndicators.ts  지표 → lightweight-charts 시리즈 연결
  lib/drawings.ts         드로잉 렌더링(series primitive), 좌표 변환, 히트 테스트, 저장
  lib/alerts.ts           가격 알림 모델·저장, 브라우저 알림, 알림음
  hooks/useAlerts.ts      실시간 시세로 알림 조건 검사 및 발동
  components/AlertPanel.tsx 알림 추가/목록/기록 패널
  components/Toasts.tsx   화면 안 알림 토스트
  components/DrawingToolbar.tsx 왼쪽 드로잉 도구 모음
  hooks/useMarketData.ts  전체 마켓 목록 + 실시간 티커
  components/Chart.tsx    캔들 차트 (실시간 갱신, 과거 데이터 로딩, 지표 pane)
  components/Watchlist.tsx 종목 목록 / 검색 / 관심종목
  App.tsx                 레이아웃, 헤더, 툴바
```

## 기술 스택

- React 19 + TypeScript + Vite
- [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) v5 (Apache-2.0, 출처 표기 필요)
- 빗썸 공개 API v1, 바이낸스 Spot 시세 API (둘 다 인증 불필요)
- Alpaca Market Data API (무료 플랜, IEX) + Cloudflare Workers

## 다음 단계 아이디어

- 호가창 / 체결 내역 패널
- 탭을 닫아도 오는 알림 (서버 + 웹 푸시)
- 회원 기능 + 백엔드에 차트 설정 저장
- 국내 주식 (한국투자증권 KIS API)
- 미국 주식 한글 이름 검색

> 시세 데이터의 상업적 재배포에는 데이터 제공처의 약관을 확인하세요.
### 자산 시총 순위

1. [AssetMarketCap](https://assetmarketcap.com/api-info)에서 무료 API 키를 발급받고, ChartView에서 데이터 공개 표시가 허용되는지 확인합니다.
2. Supabase **Vault**에 `chartview_assetmarketcap_api_key`라는 이름으로 키를 저장합니다. 프런트엔드 환경 변수나 Git 파일에는 넣지 않습니다.
3. SQL Editor에서 [자산 순위 마이그레이션](supabase/migrations/202612120002_chartview_asset_rankings.sql)을 적용합니다. 초기 수집은 `select chartview_private.refresh_asset_rankings();`로 실행할 수 있습니다.

무료 API는 전체 자산 상위 100개를 제공합니다. 팝업은 그중 주식·코인·금·은만 USD 시총 순으로 표시합니다. Cron은 매시간 정각과 UTC 평일 13시부터 20시까지 매시 30분에 수집합니다. 31일 기준 최대 928회이며, 수동 호출도 무료 월 1,000회 한도에 포함됩니다. 수집에 실패하면 마지막 성공 데이터가 유지됩니다.
