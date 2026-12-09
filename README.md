# 🧪 화학구조 편집기 · 물성 검색 (ChemDraw 스타일 웹 툴)

웹 브라우저에서 화학구조를 그리고, **화합물 이름 · 영어 약어 · CAS 번호 · SMILES**로 검색해
**PubChem 물성**(분자식·분자량·XLogP·TPSA·HBD/HBA·끓는점·녹는점·밀도·인화점·증기압)을
바로 확인할 수 있는 **순수 정적 HTML/JS 앱**입니다. GitHub Pages 같은 정적 호스팅에 그대로 올릴 수 있습니다.

---

## 파일 구성

```
chem-editor/
├── index.html                # 화면(레이아웃) — 한국어/영어 UI + 도구 팔레트
├── styles.css                # 스타일 (반응형: 데스크톱 2단 / 모바일 1단)
├── i18n.js                   # 한/EN 사전·전환 (localStorage 'chemEditorLang')
├── app.js                    # 검색·물성 조회·팔레트·클립보드·에디터 연동
├── data/compounds.js         # 내장 화합물 사전 230종 (PubChem에서 검증해 생성)
├── ketcher/                  # 구조 편집기 엔진 (Ketcher 3.21.0 standalone, Apache-2.0)
│   ├── index.html
│   ├── bridge.js             # Ketcher 기본 툴바 숨김 + 한/영 문구 전환 + 도구 API 브리지
│   ├── LICENSE
│   └── static/...
└── screenshots/              # 미리보기 이미지(데스크톱/전체/모바일)
```

- `ketcher/` 폴더는 지우거나 옮기지 마세요. `index.html`이 `ketcher/index.html`을 iframe으로 불러옵니다.
- 폴더 전체를 웹서버 루트 하위 아무 경로에나 올려도 됩니다(모든 경로가 상대 경로).

## 한/EN 이중 언어

- 헤더 우측 `한 / EN` 토글로 새로고침 없이 전체 UI 언어가 바뀌고, 고른 언어는 브라우저에 저장됩니다(`localStorage: chemEditorLang`).
- 저장된 값이 없으면 `navigator.language`가 `ko`로 시작할 때 한국어, 그 외에는 영어로 엽니다.
- 번역 대상: 상단 바·좌우 툴바 버튼/툴팁, n각 고리 팝업, 캔버스 우클릭 메뉴(Ketcher 브리지), 주기율표·직접 입력 모달,
  상태바·단축키 안내·토스트, 모바일 5개 탭, 물성 패널, 안내 카드.
- 화합물 이름은 한국어 UI에서 한국어 이름을, 영어 UI에서 영어 이름(`aspirin`, `PGMEA` 등)을 앞세웁니다.
- JS에서 문구를 만들 때는 `I18N.t('한국어 {변수}', {변수: 값})`, 정적 HTML은 한국어를 그대로 두고 필요한 곳에 `data-en`을 씁니다.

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

### 1) 구조 편집기 (Ketcher) — ACS Document 1996 흑백 스타일, 한국어 팔레트

- 기본 스타일: **ACS Document 1996** — 흑백 구조식(원소 색상 끔), Arial 10pt, 결합 길이 14.4pt,
  이중결합 간격 18%, 선 두께 0.6pt, 웨지 2pt, 해시 2.5pt, 내보내기 600dpi
  (`app.js`의 `ACS_SETTINGS` → `ketcher.settingsService`로 적용, 캔버스와 PNG/SVG 출력에 동일 적용)
- **말단 탄소 CH3 라벨 없음**: `showHydrogenLabels: 'Hetero'` — ChemDraw처럼 말단 탄소는 골격선으로만
  표시되고, 헤테로 원자(OH, NH 등)의 수소만 표시됩니다. 결합은 캔버스에 그대로 그려지고 저장/내보내기
  데이터(MOL·SMILES)에는 암묵적 수소가 그대로 반영됩니다.
- **ChemDraw식 원자 표기 (`ketcher/bridge.js`의 ChemDraw 규칙)**:
  - 결합이 없는 **고립 원자는 기호만** 표시합니다 (`N`, `O`, `S`, `P`, `Cl` … — `NH3`·`OH2`로 그리지 않음).
  - **골격 탄소에 전하**를 주면 `C` 없이 `+`/`−` 기호만 원자 자리에 붙습니다 (`+`/`−`만, 탄소 라벨은 숨김).
  - **원소 도구로 C를 직접 지정**한 탄소는 `C` 라벨을 그대로 보여 줍니다 (결합 도구로 그린 골격은 숨김 유지).
  - 결합이 있는 헤테로 원자는 `OH`·`HO`·`NH2`·`H2N`·`SH`처럼 ChemDraw와 같은 방향으로 수소를 붙입니다.
- **한국어 도구 팔레트 (3면 분산 배치)**: Ketcher 기본 아이콘 툴바는 `ketcher/bridge.js`가 숨기고,
  페이지 쪽 도구를 **상단 슬림 바 / 좌측 패널 / 우측 패널**로 나눠 배치해 가운데 캔버스가 넓게 보입니다.
  (모바일에서는 좌·우 패널이 **탭 5개**(결합·고리·반응·원소·확장)로 접혀 캔버스 위를 차지하지 않습니다.)
  - **상단 바** — 선택 · 올가미 · 이동 · 지우개 | 되돌리기 · 다시실행 | 구조 정리(Clean Up) · 방향족화 · 방향족 해제 · 전체 지우기 |
    이미지 복사 · PNG 저장 · SVG 저장 · SMILES · MOL · 불러오기 | 물성 조회 · 확대 · 축소
  - **좌측 패널** — `결합` 단일·이중·삼중·쐐기·점선·사슬 / `고리` 벤젠·6각·5각 + **n각 고리**(3·4·7·8각·펜타다이엔 팝업) /
    `반응·주석` 화살표(→)·플러스(+)·텍스트
  - **우측 패널** — `주요 원소` C N O S P F Cl Br I (한글 이름) / `확장·입력` **주기율표** · **직접 입력** · 작용기 · S-그룹 · 전하 + · 전하 −
- **주기율표**: 모든 원소를 표에서 골라 `추가` → 캔버스를 클릭하면 그 자리에 배치됩니다.
- **직접 입력**: `Si`, `Al`, `CF3`, `COOH`, `OMe`, `tBu` 같은 라벨을 적어 넣는 창. 원소 기호는 그 원자로,
  나머지는 **치환기 약어**(Ketcher alias)로 캔버스에 놓이고, 놓인 원자는 선택 상태라 바로 끌어 옮길 수 있습니다.
- **실무 기능**: 구조 정리(Indigo 레이아웃 재배치) · 방향족화/해제 · S-그룹(SRU 반복단위·다중 그룹·슈퍼아톰) ·
  반응 화살표·플러스 · 텍스트 주석 · 올가미 선택 · 전하 표시 · 작용기 라이브러리
- **PNG/SVG·PPT 복사는 화면 그대로**: 내보내기 이미지는 Ketcher 기본 생성기(Indigo) 대신 **캔버스 SVG를 그대로
  떠서** 만들기 때문에, 캔버스의 ChemDraw 표기·선 굵기·비율이 이미지에서도 동일합니다. (선택한 일부만 복사할 때만 기존 경로)
- 기본 도구: **단일 결합** — 캔버스 클릭만으로 결합이 그려집니다(ChemDraw식).
- 클릭 = 결합 · 드래그 = 방향 지정(15° 각도 스냅) · 결합 위 클릭 = 단일→이중→삼중 순환
- 원자를 바꾸려면 `선택` 도구에서 원자를 **더블클릭** → 원자 속성(라벨 칸)에 `Si`, `CF3`, `COOH` 등 직접 입력
- 구조를 고치면 오른쪽 물성 패널이 **자동으로 다시 조회**됩니다.

주요 단축키: `1` 단일 결합 · `Esc` 선택 도구 · `Del` 삭제 · `Ctrl+Del` 전체 지우기 ·
`Ctrl+Z`/`Ctrl+Shift+Z` 실행취소/다시 실행 · `Ctrl+C` 이미지 복사 · `Ctrl+V` 붙여넣기

### 1-1) 클립보드 — PPT에 바로 붙여넣기

- **이미지 복사** 버튼 또는 `Ctrl+C`: 선택한 원자/결합(선택이 없으면 전체 구조)을 **투명 배경 고해상도 PNG**로
  시스템 클립보드에 넣습니다. SVG를 3배로 래스터화해 PowerPoint·Word·한글에서 `Ctrl+V`로 바로 붙여넣을 수 있습니다.
  (구조 데이터(MOL)도 내부 클립보드에 함께 보관)
- `Ctrl+V`: 내부 클립보드 구조를 캔버스에 살짝 어긋나게(1 결합 단위) 붙여넣고 **선택 상태**로 놓습니다 → 바로 드래그 이동.
  내부 클립보드가 비어 있으면 Ketcher 기본 붙여넣기(SMILES 텍스트 등)로 넘어갑니다.
- 클립보드 이미지를 쓸 수 없는 브라우저(비보안 컨텍스트 등)에서는 PNG 파일로 저장합니다.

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
