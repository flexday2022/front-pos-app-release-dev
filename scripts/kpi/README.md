# KPI 수집 스크립트

`docs/TEAM_KPI_METRICS.md`에서 정의한 지표를 GitHub REST API로 계산해 콘솔에 출력한다.

## 요구사항

- Node.js 18 이상 (내장 `fetch` 사용, 외부 의존성 없음)
- `repo` 읽기 권한이 있는 GitHub 토큰

## 사용법

```bash
GITHUB_TOKEN=ghp_xxx node scripts/kpi/collect-github-kpi.mjs \
  --owner flexday2022 \
  --repo front-pos-app-release-dev \
  --since 2026-06-01
```

`--since`를 생략하면 최근 30일을 기본값으로 사용한다.

## 출력 항목

- Delivery: 머지 PR 수, 리드타임(중앙값), 배포 빈도, PR 크기(중앙값)
- Stability: 변경 실패율(hotfix/revert 휴리스틱), 인시던트 이슈 MTTR
- Collaboration: 리뷰 참여율, 작성자별 리뷰 수
- Issue management: 이슈 생성/해결 수, 해결율
- Per-author throughput: 커밋 수, PR 오픈 수

## 참고

- 변경 실패율은 PR 제목/브랜치명에 `hotfix` 또는 `revert`가 포함되는지로 판별하는 휴리스틱이다. 팀에서 별도 라벨(`hotfix`)을 쓰기로 했다면 스크립트의 `hotfixPattern` 대신 라벨 기준으로 교체하는 것을 권장한다.
- 리뷰 데이터는 API 호출량을 제한하기 위해 기간 내 PR 중 최근 50건만 조회한다. 필요 시 스크립트의 `slice(0, 50)`을 조정한다.
