# Google Cloud Text-to-Speech 설정 가이드

## 1. Google Cloud 프로젝트 생성

1. [Google Cloud Console](https://console.cloud.google.com/) 접속
2. 새 프로젝트 생성 또는 기존 프로젝트 선택
3. 프로젝트 ID 기록

## 2. Text-to-Speech API 활성화

1. [Text-to-Speech API 페이지](https://console.cloud.google.com/apis/library/texttospeech.googleapis.com)로 이동
2. "사용 설정" 클릭

## 3. 서비스 계정 생성 및 인증

### 방법 1: 서비스 계정 키 파일 (권장)

1. [서비스 계정 페이지](https://console.cloud.google.com/iam-admin/serviceaccounts)로 이동
2. "서비스 계정 만들기" 클릭
3. 이름 입력 (예: `tts-service`)
4. 역할: "Cloud Text-to-Speech API 사용자" 선택
5. "키 만들기" → JSON 선택 → 다운로드

### 방법 2: 환경 변수 설정

다운로드한 JSON 파일을 `backend/` 디렉토리에 저장하고 `.env` 파일에 추가:

```env
GOOGLE_APPLICATION_CREDENTIALS=./path/to/your-service-account-key.json
```

또는

```env
GOOGLE_CLOUD_PROJECT=your-project-id
```

## 4. .env 파일 설정

`backend/.env` 파일에 다음 추가:

```env
# Google Cloud TTS 설정
GOOGLE_APPLICATION_CREDENTIALS=./google-credentials.json
# 또는
GOOGLE_CLOUD_PROJECT=your-project-id
```

## 5. 무료 티어

- **월 0-4백만 문자**: 무료
- **4백만 문자 초과**: $4.00 / 1백만 문자 (Standard voices)
- **Neural2 voices**: $16.00 / 1백만 문자 (더 자연스러운 음성)

## 6. 사용 가능한 음성

현재 설정된 음성: `en-US-Neural2-F` (고품질 여성 음성)

다른 음성 옵션:
- `en-US-Neural2-D` (남성)
- `en-US-Neural2-J` (여성, 다른 톤)
- `en-US-Wavenet-F` (WaveNet 여성, 더 비쌈)
- `en-US-Standard-F` (표준 여성, 더 저렴)

## 7. 테스트

백엔드를 재시작하고 메시지를 보내면 Google Cloud TTS로 생성된 고품질 음성을 들을 수 있습니다.

## 문제 해결

### 인증 오류
- `GOOGLE_APPLICATION_CREDENTIALS` 경로 확인
- 서비스 계정 키 파일이 올바른 위치에 있는지 확인
- 서비스 계정에 Text-to-Speech API 권한이 있는지 확인

### API 비활성화 오류
- Text-to-Speech API가 활성화되어 있는지 확인
- 결제 계정이 연결되어 있는지 확인 (무료 티어도 필요)

