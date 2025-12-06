# Easy English 실행 가이드

## 실행 방법

### 1. 백엔드 실행 (터미널 1)

```bash
cd backend
npm run dev
```

백엔드는 `http://localhost:3000`에서 실행됩니다.

**중요**: `.env` 파일에 실제 `ANTHROPIC_API_KEY`를 설정해야 AI 기능이 작동합니다.
현재는 placeholder 값(`your_anthropic_api_key_here`)이 설정되어 있습니다.

### 2. 프론트엔드 실행 (터미널 2)

새 터미널을 열고:

```bash
cd frontend
npm run dev
```

프론트엔드는 `http://localhost:5173`에서 실행됩니다.

### 3. 브라우저에서 확인

1. 브라우저에서 `http://localhost:5173` 접속
2. "대화 시작" 버튼 클릭
3. 마이크 권한 허용
4. 영어로 말하면 AI가 응답합니다

## 환경 변수 설정

백엔드 `.env` 파일을 수정하세요:

```env
PORT=3000
ANTHROPIC_API_KEY=sk-ant-api03-실제_API_키_여기에_입력
NODE_ENV=development
```

## 문제 해결

### 포트가 이미 사용 중인 경우
```bash
# 포트 3000 사용 중인 프로세스 확인
lsof -i :3000

# 포트 5173 사용 중인 프로세스 확인
lsof -i :5173

# 프로세스 종료
kill -9 <PID>
```

### 의존성 설치가 필요한 경우
```bash
# 백엔드
cd backend
npm install

# 프론트엔드
cd frontend
npm install
```

### API 키 오류
- `.env` 파일에 올바른 API 키가 설정되어 있는지 확인
- API 키가 유효한지 확인
- Anthropic API 키는 `sk-ant-api03-`로 시작해야 합니다

