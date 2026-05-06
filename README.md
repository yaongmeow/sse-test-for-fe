# SSE Generate Dashboard

React, TypeScript, Vite 기반의 GitHub 저장소 생성 진행 상태 대시보드입니다.

## 실행

1. 환경변수를 준비합니다.

```bash
cp .env.example .env
```

`.env`의 `VITE_API_BASE_URL` 값을 백엔드 주소로 수정합니다.

```env
VITE_API_BASE_URL=http://localhost:8000
```

2. 의존성을 설치하고 개발 서버를 실행합니다.

```bash
npm install
npm run dev
```

3. 검증 명령입니다.

```bash
npm run test
npm run build
```

## 구현 요약

- `POST /generate/stream` 요청을 `fetch()`로 보내고 `ReadableStream` reader로 SSE 응답을 읽습니다.
- `src/utils/sse.ts`에서 chunk buffer를 유지하며 `\n\n` 또는 `\r\n\r\n` 단위로 메시지를 파싱합니다.
- `explanation_chunk`는 설명 영역에 누적 표시합니다.
- `graph` payload는 JSON preview로 표시합니다.
- `complete` payload의 `diagram`, `explanation`, `graph`를 최종 결과로 반영합니다.
- `complete` 이벤트의 전체 payload를 Final Response 영역에 JSON으로 표시합니다.
- `complete` payload의 top-level `tech_stacks` 또는 `techStacks`를 별도 목록으로 표시합니다.
- `AbortController`로 요청 취소를 지원합니다.
- Mermaid diagram은 `mermaid` 패키지로 렌더링합니다.
