# Easy English - AI 영어 대화 앱

초보자를 위한 AI 전화 영어 대화 앱입니다. 사용자의 수준에 맞는 AI 영어 대화를 제공합니다.

## 프로젝트 구조

```
easy_english/
├── frontend/          # SvelteKit 프론트엔드
│   ├── src/
│   │   ├── routes/    # 페이지 라우트
│   │   ├── lib/       # 공통 컴포넌트/유틸리티
│   │   └── components/ # 재사용 컴포넌트
│   └── static/        # 정적 파일
└── backend/           # Node.js 백엔드
    └── src/
        ├── routes/    # API 라우트
        ├── services/  # 비즈니스 로직
        └── middleware/ # 미들웨어
```

## 설치 및 실행

### 프론트엔드

```bash
cd frontend
npm install
npm run dev
```

프론트엔드는 `http://localhost:5173`에서 실행됩니다.

### 백엔드

```bash
cd backend
npm install
cp .env.example .env  # .env 파일을 생성하고 ANTHROPIC_API_KEY를 설정하세요
npm run dev
```

백엔드는 `http://localhost:3000`에서 실행됩니다.

## 필요한 환경 변수

백엔드 `.env` 파일에 다음을 설정하세요:

```
PORT=3000
ANTHROPIC_API_KEY=your_anthropic_api_key_here
NODE_ENV=development
```

## 주요 기능 (예정)

- 🎤 실시간 음성 인식
- 🤖 AI 기반 영어 대화
- 📊 사용자 수준별 맞춤 대화
- 💬 대화 기록 저장

## 기술 스택

- **프론트엔드**: SvelteKit, TypeScript, Vite
- **백엔드**: Node.js, Express, TypeScript
- **AI**: Anthropic Claude API (claude-3-5-sonnet)
- **실시간 통신**: Socket.io

