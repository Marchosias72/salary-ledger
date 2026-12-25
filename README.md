# 월급 가계부

월급에서 남은 생활비를 바로 확인하는 가계부 웹앱. 데이터는 각 기기에 저장하고, 원하면 비공개 GitHub 저장소로 여러 기기를 맞춘다.

```powershell
npm install      # 처음 한 번
npm run dev      # 개발용 실행: http://localhost:5173
npm test         # 단위 테스트
npm run build    # 배포용 파일을 dist 폴더에 만들기
npm run preview  # 빌드한 앱 실행(오프라인 확인용): http://localhost:4173
```

- `src/logic`: 계산, 지출 분석, 날짜, 공휴일, 백업 검사 (화면과 분리한 순수 함수)
- `src/storage.ts`: IndexedDB 저장
- `src/sync`: GitHub 저장소와 맞추기, 두 기기의 변경 합치기
- `src/ui`: 화면

## 여러 기기 맞추기

설정의 기기 동기화에서 비공개 저장소와 접근 토큰을 연결한다. 저장소에는 `ledger.json` 파일이 생기고, 바꿀 때마다 커밋이 하나씩 쌓인다. 지운 지출도 저장소의 이력에는 남는다.

- 토큰은 fine-grained 토큰으로 만들고, 데이터 저장소 하나에 Contents 읽기·쓰기만 허용한다.
- 같은 값을 두 기기에서 다르게 고치면 나중에 맞춘 기기의 값이 남는다. 그 밖의 변경은 모두 합친다.

## 웹에 올리기

`main` 브랜치에 올리면 `.github/workflows/deploy.yml`이 테스트와 빌드를 거쳐 GitHub Pages에 올린다. 저장소의 Settings → Pages에서 Source를 GitHub Actions로 한 번 바꿔 둔다.

실제 월급과 예산은 코드에 넣지 않는다. `private` 폴더와 `SPEC.md`는 git에 올라가지 않는다.

## 알아둘 점

데이터는 브라우저와 주소마다 따로 저장된다. 주소를 옮길 때는 먼저 내보내고 새 주소에서 가져온다.

공휴일의 음력 날짜는 2040년까지 `src/logic/holidays.ts`에 들어 있다. 임시공휴일은 반영되지 않는다.
