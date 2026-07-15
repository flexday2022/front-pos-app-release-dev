# 개발팀 성과·기여도 KPI 측정 기준

## 0. 배경 및 현재 저장소 상태

이 문서 작성 시점(2026-07-15) 기준 `front-pos-app-release-dev` 저장소 실측 현황:

| 항목 | 값 |
| --- | --- |
| 총 커밋 수 | 1 (Initial commit) |
| Pull Request 수 | 0 |
| Issue 수 | 0 |
| Collaborator 수 | 9 (admin 2, read 7) |

즉 아직 실제 개발 이력이 거의 없어 "과거 데이터 분석"은 불가능하고, **앞으로 커밋·PR·이슈가 쌓이면 바로 적용할 수 있는 측정 기준과 수집 스크립트**를 마련하는 것이 이 문서의 목적입니다.

측정 기준이 의미를 가지려면 최소한 다음 워크플로우가 선행되어야 합니다:
- 모든 변경은 `main`에 직접 푸시하지 않고 **PR을 통해 머지**한다.
- PR에는 최소 1인 이상 **코드 리뷰**를 받는다.
- 버그/작업은 **GitHub Issue**로 등록하고 라벨(`bug`, `feature`, `hotfix`, `tech-debt` 등)을 붙인다.
- 배포는 **태그/릴리즈**로 기록한다.

이 4가지가 지켜지지 않으면 아래 지표 대부분이 계산 불가능하거나 왜곡됩니다.

## 1. 측정 원칙

1. **Vanity metric 지양**: 단순 커밋 수·코드 라인 수는 보조 지표로만 사용한다 (분할 커밋, 자동 생성 코드로 쉽게 왜곡됨).
2. **개인 랭킹이 아닌 팀 트렌드 중심**: 개인 지표는 코칭·병목 발견용으로 쓰고, 평가는 팀 단위 추세 + 정성 리뷰를 병행한다.
3. **속도와 안정성을 함께 본다**: 처리량(Throughput)만 올리고 품질(Change Failure Rate)이 나빠지면 실패로 간주한다.
4. **자동 수집 가능한 지표만 채택**: 사람이 수기로 입력해야 하는 지표는 지속되지 않으므로 GitHub API로 뽑을 수 있는 것 위주로 구성한다.

## 2. 핵심 카테고리 및 지표

### 2.1 생산성 / 딜리버리 (Delivery Throughput)

| 지표 | 정의 | 계산식 |
| --- | --- | --- |
| PR 처리량 | 기간 내 머지된 PR 수 | `COUNT(PR.merged_at IN period)` |
| 리드타임 (Lead Time for Changes) | PR 오픈~머지 소요 시간 | `AVG(merged_at - created_at)` |
| 배포 빈도 (Deployment Frequency) | 태그/릴리즈 생성 빈도 | `COUNT(releases IN period) / period` |
| PR 크기 | 변경 규모 (중앙값 권장) | `MEDIAN(additions + deletions)` per PR |
| 리뷰 대기 후 병합까지 시간 | 첫 승인~머지 시간 | `AVG(merged_at - first_approval_at)` |

> 리드타임·배포 빈도는 **DORA 4 Key Metrics**의 2개 지표와 동일하다 (2.2 참고).

### 2.2 품질 / 안정성 (Stability) — DORA 매핑

| 지표 | 정의 | 계산식 | DORA 매핑 |
| --- | --- | --- | --- |
| 변경 실패율 (Change Failure Rate) | 배포 후 hotfix/revert가 발생한 비율 | `hotfix_or_revert_PR / total_merged_PR` | Change Failure Rate |
| 평균 복구 시간 (MTTR) | 장애 이슈 오픈~해결 시간 | `AVG(closed_at - created_at)` for `label:incident` | Time to Restore Service |
| 리버트율 | revert 커밋 비율 | `COUNT(commits matching /^Revert/) / total_commits` | - |
| CI 통과율 | 브랜치 Actions 성공률 | `success_runs / total_runs` | - |

### 2.3 협업 / 리뷰 기여도

| 지표 | 정의 | 계산식 |
| --- | --- | --- |
| 리뷰 참여율 | 팀 전체 PR 중 리뷰에 참여한 비율 | `PR_reviewed_by_person / total_team_PR` |
| 리뷰 응답 속도 | PR 오픈 → 첫 리뷰까지 시간 | `AVG(first_review_at - created_at)` |
| 리뷰 코멘트 수 | 남긴 리뷰 코멘트 총량 (품질 지적/제안) | `COUNT(review_comments authored)` |
| 코드 오너십 분산도 (Bus Factor) | 파일/모듈별 평균 기여자 수 | `AVG(distinct_authors per file)` — 낮을수록 리스크 |

### 2.4 이슈 / 작업 관리

| 지표 | 정의 | 계산식 |
| --- | --- | --- |
| 이슈 해결율 | 기간 내 닫힌 이슈 비율 | `closed_issues / created_issues` |
| 이슈 SLA 준수율 | 라벨별 목표 기한 내 해결 비율 | `on_time_closed / total_closed` (라벨별 SLA 사전 정의 필요) |
| 작업 유형 분포 | 버그/기능/기술부채 비율 | 라벨 기준 `COUNT(GROUP BY label)` |

### 2.5 오너십 / 영향도

| 지표 | 정의 | 계산식 |
| --- | --- | --- |
| 핵심 모듈 기여 비율 | 핵심 디렉토리(`src/core` 등) 변경 참여율 | `PR touching core paths / total PR by person` |
| Stale PR 비율 | 7일 이상 미머지 PR 비율 | `COUNT(open > 7d) / total_open_PR` |

## 3. 종합 스코어카드 (예시 가중치)

개인/팀 월간 리포트에 사용할 수 있는 가중 스코어 예시. **가중치는 팀 상황에 맞게 조정**하고, 절대 점수보다 전월 대비 추세로 활용한다.

| 카테고리 | 가중치 | 비고 |
| --- | --- | --- |
| 딜리버리 (처리량/리드타임) | 30% | 속도 |
| 안정성 (실패율/MTTR) | 30% | 품질 — 딜리버리와 동급 가중치로 속도만 밀어붙이는 것을 방지 |
| 협업 (리뷰 참여/응답속도) | 25% | 팀워크 |
| 오너십/이슈관리 | 15% | 책임범위 |

> 정량 점수는 **1차 스크리닝용**이며, 최종 평가는 리드의 정성 평가(코드 복잡도, 멘토링, 설계 기여 등)와 반드시 병행한다.

## 4. 데이터 수집 방법

`scripts/kpi/collect-github-kpi.mjs` 스크립트가 GitHub REST API로 아래 원본 데이터를 수집해 기간별 요약을 출력한다:

- `GET /repos/{owner}/{repo}/commits` — 커밋/작성자
- `GET /repos/{owner}/{repo}/pulls?state=all` — PR 생성/머지 시각, 작성자
- `GET /repos/{owner}/{repo}/pulls/{n}/reviews` — 리뷰어, 승인 시각
- `GET /repos/{owner}/{repo}/issues?state=all` — 이슈 생성/닫힌 시각, 라벨
- `GET /repos/{owner}/{repo}/releases` — 배포 빈도

사용법은 `scripts/kpi/README.md` 참고.

## 5. 운영 주기

- **주간**: 리드타임, PR 처리량, 리뷰 응답 속도 — 팀 스탠드업에서 트렌드만 공유.
- **월간**: 전체 스코어카드 + 이슈 SLA — 회고에서 병목 논의.
- **분기**: 오너십/Bus factor 재점검, 가중치 재조정.
