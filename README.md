# 🧪 화학구조 편집기 · 물성 검색 (ChemDraw 스타일 웹 툴)

웹 브라우저에서 화학구조를 그리고, **화합물 이름 · 영어 약어 · CAS 번호 · SMILES**로 검색해
**PubChem 물성**(분자식·분자량·XLogP·TPSA·HBD/HBA·끓는점·녹는점·밀도·인화점·증기압)을
바로 확인할 수 있는 **순수 정적 HTML/JS 앱**입니다. GitHub Pages 같은 정적 호스팅에 그대로 올릴 수 있습니다.

---

## 파일 구성

```
chem-editor/
├── index.html                # 화면(레이아웃) — 한국어 UI
├── styles.css                # 스타일 (반응형: 데스크톱 2단 / 모바일 1단)
├── app.js                    # 검색·물성 조회·에디터 연동 로직
├── data/compounds.js         # 내장 화합물 사전 230종 (PubChem에서 검증해 생성)
├── ketcher/                  # 구조 편집기 엔진 (Ketcher 3.21.0 standalone, Apache-2.0)
│   ├── index.html
│   ├── LICENSE
│   └── static/...
└── screenshots/              # 미리보기 이미지(데스크톱/전체/모바일)
```

- `ketcher/` 폴더는 지우거나 옮기지 마세요. `index.html`이 `ketcher/index.html`을 iframe으로 불러옵니다.
- 폴더 전체를 웹서버 루트 하위 아무 경로에나 올려도 됩니다(모든 경로가 상대 경로).

## 배포 방법 (GitHub Pages)

이 저장소는 **저장소 루트 = 앱 루트** 구조로 배포되어 있습니다.

- 공개 URL: **https://mkkplus1-star.github.io/chem-editor/**
- 예시 딥링크: https://mkkplus1-star.github.io/chem-editor/?q=PGMEA
- 설정: 저장소 **Settings → Pages → Source: Deploy from a branch, Branch: `main`, Folder: `/ (root)`**
- `.nojekyll` 파일이 있어 `_`로 시작하는 파일·폴더도 그대로 배포됩니다. (지우지 마세요)

다른 계정·다른 경로에 올릴 때는 폴더 전체를 웹서버 루트 하위 아무 경로에나 올려도 됩니다(모든 경로가 상대 경로).

> 네이버 블로그 등에서 링크로 안내하거나, `<iframe>`으로 감쌀 수 있습니다.
> iframe으로 넣을 때는 `height`를 최소 900px 이상 주세요(모바일은 1400px 권장).

## 로컬에서 확인하기

`file://`로 열면 브라우저 보안 정책 때문에 **편집기 연동이 차단**될 수 있습니다. 간단한 웹서버로 여세요.

```bash
cd chem-editor
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000 접속
```

## 주요 기능

### 1) 구조 편집기 (Ketcher) — ACS Document 1996 흑백 스타일

- 기본 스타일: **ACS Document 1996** — 흑백 구조식(원소 색상 끔), Arial 10pt, 결합 길이 14.4pt,
  이중결합 간격 18%, 선 두께 0.6pt, 웨지 2pt, 해시 2.5pt, 내보내기 600dpi
  (`app.js`의 `ACS_SETTINGS` → `ketcher.setSettings()`로 적용, 캔버스와 PNG/SVG 출력에 동일 적용)
- 기본 도구: **단일 결합(Single Bond)** — 캔버스 클릭만으로 결합이 그려집니다(ChemDraw식).
- 클릭 = 결합 · 드래그 = 방향 지정(15° 각도 스냅) · 결합 위 클릭 = 단일→이중→삼중 순환
- 단일 · 이중 · 삼중 · **쐐기(입체) 결합** (왼쪽 결합 버튼 모서리 삼각형에서 종류 선택)
- 고리 템플릿(벤젠, 사이클로헥산, 피리딘, 사이클로펜탄 등)과 체인 도구
- 원소 팔레트(C, N, O, S, P, F, Cl, Br, I, Si, B, 금속 등) · 전하/라디칼/원자 편집
- 지우개, 실행취소/다시 실행, 캔버스 초기화
- **SMILES / MOL 가져오기·내보내기**, **PNG(600dpi) / SVG 저장**
- 구조를 고치면 오른쪽 물성 패널이 **자동으로 다시 조회**됩니다.

주요 단축키: `1` 단일 결합 · `Esc` 선택 도구 · `Del` 삭제 · `Ctrl+Del` 전체 지우기 ·
`Ctrl+Z`/`Ctrl+Shift+Z` 실행취소/다시 실행 · `C N O S P F L(Cl) B(Br) I` 원소 · `T` 벤젠 · `Shift+T` 구조 라이브러리

### 2) 이름 · 약어 · SMILES 검색
검색 우선순위: **내장 사전(230종) → PubChem 이름 검색 → PubChem SMILES 검색**

- 한국어 이름: 아스피린, 톨루엔, 아세톤, 아세트산에틸 …
- 영어 이름/약어: `PGMEA` `PGME` `NMP` `TMAH` `HMDS` `IPA` `DMSO` `DMF` `THF` `MEK` `EL` `GBL` `PC` `EC` `DMC` `DCM` `ACN` `TEA` `EDTA` `BHT` `TEOS` 등
- CAS 번호: `108-65-6`, `67-64-1` …
- SMILES: `CC(=O)OC1=CC=CC=C1C(=O)O`
- "에탄올의 물성"처럼 조사(의/을/를/은/는)가 붙어도 인식합니다.
- 사전에 없는 이름은 PubChem PUG REST로 실시간 조회합니다. (예: `pravastatin`)

### 3) 물성 패널
- 분자식, 분자량, XLogP, TPSA, 수소결합 공여체/수용체, 회전 가능 결합, 중원자 수, 전하, InChIKey
- PubChem PUG View 실험값: 끓는점 / 녹는점 / 밀도 / 인화점 / 증기압
- 동의어, PubChem 상세 페이지 링크, "편집기에서 열기" 버튼
- 캔버스에 그린 구조가 PubChem에 없으면 **Indigo로 계산한 분자식·분자량**만 표시합니다.

## 딥링크

- `index.html?q=PGMEA` 또는 `index.html#PGMEA` — 접속하면 바로 검색됩니다. (블로그 본문에 특정 물질 링크를 걸 때 유용)

## 데이터 출처 · 라이선스

| 항목 | 출처 | 라이선스 |
|---|---|---|
| 물성 데이터 | [PubChem](https://pubchem.ncbi.nlm.nih.gov) PUG REST / PUG View | 공개 데이터 |
| 구조 편집기 | [Ketcher](https://github.com/epam/ketcher) 3.21.0 standalone | Apache-2.0 (`ketcher/LICENSE`, [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)) |
| 화합물 사전 | PubChem에서 조회해 생성한 `data/compounds.js` | 자유 사용 |

> PubChem API는 개인·교육용 트래픽에 적합합니다. 과도한 자동 호출은 삼가 주세요(초당 5회 이하 권장).

## 사전에 화합물 추가하기

`data/compounds.js`의 배열에 항목을 추가하면 됩니다. (PubChem에서 값을 받아 넣는 것을 권장)

```js
{
  "ko": "표시이름", "alias": ["다른이름", "별칭"],
  "en": ["english name"], "abbr": ["약어"],
  "cid": 1234, "cas": "00-00-0", "formula": "C2H6O", "mw": 46.07,
  "xlogp": -0.1, "tpsa": 20.2, "hbd": 1, "hba": 1, "rot": 0,
  "charge": 0, "heavy": 3, "ik": "LFQSCWFLJHTTHZ-UHFFFAOYSA-N",
  "smiles": "CCO", "iupac": "ethanol", "syn": []
}
```

## 성능 메모

- 첫 화면(검색·물성 조회)은 약 **200KB**만 내려받습니다.
- 구조 편집기는 "구조 편집기 열기"를 누를 때 **최초 1회 약 9MB**(gzip 기준, Ketcher+Indigo WASM)를 내려받고 이후 캐시됩니다.
  블로그 방문자 대부분이 검색만 한다면 이 비용은 발생하지 않습니다.
- 물성 실험값(PUG View)은 화합물별로 5회 요청하며, 같은 화합물은 세션 내 캐시합니다.
