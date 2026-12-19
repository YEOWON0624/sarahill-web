# 사라힐 (SARAHILL) — 브랜드 교육 · 컨설팅 · 출판 아카데미 공식 웹사이트

> **Live Service**: https://sarahill-edu.kr/

브랜드 철학, 1:1 컨설팅, 책쓰기·출판 교육 과정, 수강생 실제 후기 및 신청 접수 시스템을 하나의 경험으로 통합한 반응형 공식 웹사이트입니다.

---

## 주요 구현 기능

- **브랜드 에디토리얼 UI & 멀티 섹션 네비게이션**
  - 데스크톱 · 태블릿 · 모바일(아이폰/갤럭시/인앱 브라우저) 전 기기 반응형 레이아웃 및 고배율(125%~150%) 대응
  - 큰 글씨 접근성 모드 및 부드러운 섹션 전환 인터랙션
- **1:1 컨설팅 · 교육 프로그램 상세 & 온라인 신청 시스템**
  - 프로그램별 커리큘럼 · 실제 현장 후기 라이트박스 갤러리 · FAQ 아코디언
  - 신청서 작성, 내용 자동 복사, 계좌입금/결제 안내, 문자·이메일 접수 연동
- **검색 최적화(SEO · AEO) 및 공유 메타데이터**
  - `JSON-LD` 구조화 데이터(`FAQPage`, 기관 정보), `robots.txt`, `sitemap.xml`, `rss.xml`, `llms.txt`, Open Graph 태그 완비
- **보안 헤더 및 정적 호스팅 최적화**
  - Firebase Hosting 기반 배포 설정(`firebase.json`) 및 보안 헤더 적용

---

## 기술 스택

- **Frontend**: HTML5, CSS3 (Custom Properties, Responsive Grid/Flex), Vanilla JavaScript
- **Hosting & Infra**: Firebase Hosting
- **SEO & Metadata**: Open Graph, JSON-LD, Sitemap, RSS

---

## 디렉터리 구조

```text
sarahill-web/
├── index.html       # 메인 단일 페이지 마크업 및 구조화 데이터
├── styles.css       # 반응형 스타일시트 및 브랜드 타이포그래피
├── app.js           # 신청 프로세스, 모달, 라이트박스, 인터랙션 로직
├── assets/          # 브랜드 비주얼, 현장 후기 이미지 및 미디어
├── firebase.json    # Firebase Hosting 설정 및 보안 헤더
├── robots.txt       # 검색 크롤러 정책
├── sitemap.xml      # 사이트맵
└── rss.xml          # RSS 피드
```

---

## 보안 안내

- 본 공개 저장소는 포트폴리오 열람용으로, 실제 운영 환경의 고객 연락처 · 입금 계좌번호 · 인증 설정값은 모두 마스킹 처리되어 있습니다.
