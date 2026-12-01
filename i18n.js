/* 화학구조 편집기 · 물성 검색 — 한/EN 이중 언어 (i18n.js)
 *
 * 원칙
 *  - 한국어 원문은 index.html / app.js 에 그대로 둡니다(한국 사용자는 지금과 똑같은 화면).
 *  - 정적 HTML은 한국어 문구를 키로 하는 사전으로 영어를 입히고, 되돌릴 때는 원문을 복원합니다.
 *  - 문장이 <b>·<kbd> 등으로 잘려 있는 곳은 그 요소에 data-en="영어 HTML" 을 둡니다.
 *  - JS가 만드는 문구는 I18N.t('한국어 {변수}', {변수: 값}) 으로 만듭니다.
 *  - 처음 언어: localStorage 저장값 → navigator.language(ko* 이면 ko, 그 외 en)
 */
(function () {
  'use strict';

  var STORE_KEY = 'chemEditorLang';
  var TITLE = {
    ko: 'Free Online Chemical Structure Editor · 무료 화학구조 편집기 (ACS 1996 · SMILES/Molfile)',
    en: 'Free Online Chemical Structure Editor · Draw like ChemDraw (ACS 1996 · SMILES/Molfile)'
  };

  /* ---------------------------------------------------------------- 사전 */
  var EN = {
    /* ── 헤더 · 배지 ───────────────────────────────────────────── */
    '화학구조 편집기 · 물성 검색': 'Chemical Structure Editor · Property Lookup',
    'ChemDraw처럼 그리고, 이름·약어·SMILES로 찾고, PubChem 물성까지 한 화면에서':
      'Draw like ChemDraw, search by name, abbreviation or SMILES, and read PubChem properties on one screen',
    'PubChem 실시간 연동': 'Live PubChem data',
    'ACS 1996 흑백 스타일': 'ACS 1996 black & white',
    '내장 사전': 'Dictionary',
    '종': ' compounds',

    /* ── 검색 카드 ─────────────────────────────────────────────── */
    '화합물 이름 · 약어 · CAS · SMILES  (예: 아스피린, PGMEA, 108-65-6, CC(=O)Oc1ccccc1C(=O)O)':
      'Compound name, abbreviation, CAS or SMILES  (e.g. aspirin, PGMEA, 108-65-6, CC(=O)Oc1ccccc1C(=O)O)',
    '화합물 검색': 'Search compounds',
    '검색': 'Search',
    '빠른 예제': 'Examples',
    '후보': 'Candidates',

    /* ── 편집기 카드 머리 ──────────────────────────────────────── */
    '구조 편집기': 'Structure Editor',
    'ACS Document 1996 · 흑백': 'ACS Document 1996 · B&W',
    '편집기 준비 중…': 'Preparing editor…',
    '편집기 열기 전': 'Editor not loaded',
    '편집 도구 상단 모음': 'Top tool strip',
    '도구 탭': 'Tool tabs',
    '결합·고리·반응 도구': 'Bond, ring and reaction tools',
    '원소·확장 도구': 'Element and extra tools',

    /* ── 툴바 버튼 ─────────────────────────────────────────────── */
    '선택': 'Select',
    '올가미': 'Lasso',
    '이동': 'Pan',
    '지우개': 'Erase',
    '되돌리기': 'Undo',
    '다시실행': 'Redo',
    '구조 정리': 'Clean Up',
    '방향족화': 'Aromatize',
    '방향족 해제': 'Dearomatize',
    '전체 지우기': 'Clear All',
    '이미지 복사': 'Copy Image',
    'PNG 저장': 'Save PNG',
    'SVG 저장': 'Save SVG',
    '불러오기': 'Import',
    '물성 조회': 'Look Up',
    '확대': 'Zoom in',
    '축소': 'Zoom out',
    '결합': 'Bonds',
    '고리': 'Rings',
    '원소': 'Elements',

    /* ── 모바일 탭 ─────────────────────────────────────────────── */
    '반응·주석': 'Reaction · Notes',
    '확장·입력': 'Extras · Input',

    /* ── 좌측 팔레트 ───────────────────────────────────────────── */
    '단일': 'Single',
    '이중': 'Double',
    '삼중': 'Triple',
    '쐐기': 'Wedge',
    '점선': 'Hashed',
    '사슬': 'Chain',
    '벤젠': 'Benzene',
    '6각고리': '6-ring',
    '5각고리': '5-ring',
    'n각 고리': 'n-ring',
    '3각 고리': '3-ring',
    '사이클로프로판': 'Cyclopropane',
    '4각 고리': '4-ring',
    '사이클로부탄': 'Cyclobutane',
    '7각 고리': '7-ring',
    '사이클로헵탄': 'Cycloheptane',
    '8각 고리': '8-ring',
    '사이클로옥탄': 'Cyclooctane',
    '펜타다이엔': 'Pentadiene',
    '5각 · 이중 2개': '5-ring · 2 double',
    '반응 · 주석': 'Reaction · Notes',
    '화살표': 'Arrow',
    '플러스': 'Plus',
    '텍스트': 'Text',

    /* ── 우측 팔레트 ───────────────────────────────────────────── */
    '주요 원소': 'Common elements',
    '탄소': 'Carbon',
    '질소': 'Nitrogen',
    '산소': 'Oxygen',
    '황': 'Sulfur',
    '인': 'Phosphorus',
    '불소': 'Fluorine',
    '염소': 'Chlorine',
    '브롬': 'Bromine',
    '요오드': 'Iodine',
    '확장 · 입력': 'Extras · Input',
    '주기율표': 'Periodic Table',
    '직접 입력': 'Custom Label',
    '작용기': 'Groups',
    '전하 +': 'Charge +',
    '전하 −': 'Charge −',

    /* ── 툴팁(title) ───────────────────────────────────────────── */
    '선택 도구 (Esc) — 끌어서 사각형 선택': 'Select tool (Esc) — drag a rectangle to select',
    '올가미 선택 — 자유 곡선으로 그려 선택': 'Lasso select — draw a freehand outline to select',
    '화면 이동 (Ctrl+Alt+H)': 'Pan the canvas (Ctrl+Alt+H)',
    '지우개 (Del) — 원자·결합 클릭 삭제': 'Eraser (Del) — click atoms or bonds to delete them',
    '되돌리기 (Ctrl+Z)': 'Undo (Ctrl+Z)',
    '다시 실행 (Ctrl+Shift+Z)': 'Redo (Ctrl+Shift+Z)',
    '구조 정리 — 겹치거나 기울어진 구조를 반듯하게 다시 배치 (Clean Up)':
      'Clean Up — straighten overlapping or tilted structures',
    '방향족화 — 케쿨레 고리를 고리 안 원(○)이 있는 방향족 고리로':
      'Aromatize — turn a Kekulé ring into an aromatic ring with a circle (○)',
    '방향족 해제 — 방향족 고리를 홑·겹 교대 결합으로':
      'Dearomatize — turn aromatic rings back into alternating single and double bonds',
    '캔버스 전체 지우기 (Ctrl+Del)': 'Clear the whole canvas (Ctrl+Del)',
    '그린 구조를 그림으로 복사 — PPT·워드·한글에 Ctrl+V (Ctrl+C). PPT 슬라이드에 맞는 크기·흰 배경으로 들어갑니다':
      'Copy the drawing as an image — Ctrl+V in PowerPoint, Word or Hangul (Ctrl+C). Arrives slide-sized on a white background',
    'PNG 이미지 파일로 저장': 'Save as a PNG image file',
    'SVG 벡터 파일로 저장': 'Save as an SVG vector file',
    '구조를 SMILES 문자열로 복사': 'Copy the structure as a SMILES string',
    '구조를 MOL 파일 형식으로 복사': 'Copy the structure as a MOL file',
    'SMILES · MOL 붙여넣기 또는 파일로 불러오기': 'Paste SMILES or MOL, or import from a file',
    '캔버스 구조로 물성 다시 조회': 'Look up the canvas structure again',
    '단일 결합 (1)': 'Single bond (1)',
    '이중 결합 (2)': 'Double bond (2)',
    '삼중 결합 (3)': 'Triple bond (3)',
    '쐐기 결합 — 앞으로 나온 입체 (위)': 'Wedge bond — stereo coming forward (up)',
    '점선 쐐기 결합 — 뒤로 들어간 입체': 'Hashed wedge bond — stereo going back',
    '사슬 — 끌어서 여러 결합을 한 번에': 'Chain — drag to draw several bonds at once',
    '벤젠 고리 — 고른 뒤 캔버스를 클릭': 'Benzene ring — pick it, then click the canvas',
    '사이클로헥산 (6각 고리) — 고른 뒤 캔버스를 클릭':
      'Cyclohexane (6-membered ring) — pick it, then click the canvas',
    '사이클로펜탄 (5각 고리) — 고른 뒤 캔버스를 클릭':
      'Cyclopentane (5-membered ring) — pick it, then click the canvas',
    'n각 고리 — 3·4·7·8각 등 원하는 크기의 고리 고르기':
      'n-ring — choose the ring size: 3-, 4-, 7-, 8-membered and more',
    '반응 화살표 (→) — 고른 뒤 캔버스에서 드래그': 'Reaction arrow (→) — pick it, then drag on the canvas',
    '반응 플러스 (+) — 고른 뒤 캔버스를 클릭': 'Reaction plus (+) — pick it, then click the canvas',
    '텍스트 입력 — 반응 조건·주석을 캔버스에 적기 (Alt+T)':
      'Text — write reaction conditions or notes on the canvas (Alt+T)',
    '탄소 (C)': 'Carbon (C)',
    '질소 (N)': 'Nitrogen (N)',
    '산소 (O)': 'Oxygen (O)',
    '황 (S)': 'Sulfur (S)',
    '인 (P)': 'Phosphorus (P)',
    '불소 (F)': 'Fluorine (F)',
    '염소 (Cl)': 'Chlorine (Cl)',
    '브롬 (Br)': 'Bromine (Br)',
    '요오드 (I)': 'Iodine (I)',
    '주기율표 — 모든 원소를 표에서 골라 배치': 'Periodic table — pick any element from the table and place it',
    '직접 입력 — Si·CF3·COOH 같은 라벨·치환기를 직접 적어 넣기':
      'Custom label — type atom labels or substituents such as Si, CF3 or COOH',
    '작용기 — 아미노산·작용기·고리 템플릿 라이브러리':
      'Groups — library of amino acids, functional groups and ring templates',
    'S-그룹 — 고분자 반복단위 괄호(SRU)·다중 그룹·슈퍼아톰':
      'S-Group — polymer repeat-unit brackets (SRU), multiple groups and superatoms',
    '전하 + — 선택한 원자에 양전하 (＝)': 'Charge + — give the selected atom a positive charge (=)',
    '전하 − — 선택한 원자에 음전하 (−)': 'Charge − — give the selected atom a negative charge (−)',

    /* ── 편집기 자리표시자 ─────────────────────────────────────── */
    '구조 편집기를 불러오세요': 'Load the structure editor',
    '구조 편집기 열기': 'Open structure editor',
    '최초 1회 약 9MB 내려받습니다 · 검색과 물성 조회는 지금 바로 사용할 수 있습니다':
      'About 9 MB on first use · search and property lookup work right away',
    '펜타다이엔 · 5각': 'Pentadiene · 5-ring',

    /* ── 물성 패널 ─────────────────────────────────────────────── */
    '물성 정보': 'Properties',
    '정보 없음': 'Not available',
    '이름 없음': 'Unnamed',
    '구조식': 'structure',
    '내장 사전 + PubChem': 'Built-in dictionary + PubChem',
    '캔버스 구조 → PubChem': 'Canvas structure → PubChem',
    'PubChem 검색 결과': 'PubChem search result',
    '구조 이미지를 불러오지 못했습니다': 'Could not load the structure image',
    '분자식': 'Formula',
    '분자량': 'Molecular weight',
    '계산값': 'calculated',
    '수소결합 공여체': 'H-bond donors',
    '수소결합 수용체': 'H-bond acceptors',
    '회전 가능 결합': 'Rotatable bonds',
    '중원자 수': 'Heavy atoms',
    '전하': 'Charge',
    '이성질체 키': 'InChIKey',
    '실험적 물성': 'Experimental properties',
    '끓는점': 'Boiling point',
    '녹는점': 'Melting point',
    '밀도': 'Density',
    '인화점': 'Flash point',
    '증기압': 'Vapor pressure',
    '캔버스 구조가 PubChem에 등록되어 있지 않아 실험값이 없습니다.':
      'This structure is not registered in PubChem, so there are no experimental values.',
    '동의어': 'Synonyms',
    'PubChem에서 보기 ↗': 'View on PubChem ↗',
    '한국어로 보기': 'View in Korean',
    '편집기에서 열기': 'Open in editor',
    'SMILES 복사': 'Copy SMILES',
    '캔버스 구조': 'Canvas structure',

    /* ── 검색 상태 문구 ────────────────────────────────────────── */
    '검색어를 입력해 주세요.': 'Enter a search term.',
    '🔎 "{q}" 검색 중…': '🔎 Searching for "{q}"…',
    '"{q}"에 해당하는 화합물이 {n}개 있습니다. 후보를 선택해 주세요.':
      'Found {n} compounds for "{q}". Pick one from the candidates.',
    '사전에 정확히 일치하는 항목이 없습니다. 후보를 선택하거나 PubChem에서 찾는 중…':
      'No exact match in the dictionary. Pick a candidate, or wait while PubChem is searched…',
    '내장 사전에서 찾았습니다 · {name}': 'Found in the built-in dictionary · {name}',
    'PubChem에서 찾았습니다 · {name} (CID {cid})': 'Found on PubChem · {name} (CID {cid})',
    'PubChem 서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.':
      'Could not reach the PubChem server. Check your connection and try again.',
    'PubChem에서 "{q}"을(를) 찾지 못했습니다. 위 후보 중에서 선택해 주세요.':
      'PubChem has no match for "{q}". Pick one of the candidates above.',
    '"{q}"은(는) 내장 사전에 없는 이름입니다. 영어 이름·약어·CAS 번호나 SMILES로 검색해 보세요.':
      '"{q}" is not in the built-in dictionary. Try an English name, an abbreviation, a CAS number or a SMILES string.',
    '"{q}"에 해당하는 화합물을 찾지 못했습니다. 이름·약어·CAS·SMILES를 확인해 주세요.':
      'No compound found for "{q}". Check the name, abbreviation, CAS number or SMILES.',
    '사전에 없는 이름은 PubChem에서 자동 조회': 'Names missing from the dictionary are looked up on PubChem',
    '캔버스 구조를 PubChem에서 조회하는 중…': 'Looking up the canvas structure on PubChem…',
    '이 구조는 PubChem 데이터베이스에 없습니다. 계산된 분자식·분자량만 표시합니다.':
      'This structure is not in the PubChem database. Only the calculated formula and molecular weight are shown.',
    '캔버스 구조 확인 · {name} (CID {cid})': 'Canvas structure matched · {name} (CID {cid})',
    'PubChem 조회에 실패했습니다. 인터넷 연결을 확인해 주세요.':
      'PubChem lookup failed. Check your internet connection.',
    '캔버스가 비어 있습니다. 구조를 그리면 물성이 자동으로 표시됩니다.':
      'The canvas is empty. Draw a structure and its properties appear automatically.',

    /* ── 편집기 상태 ───────────────────────────────────────────── */
    '구조 편집기를 불러오는 중…': 'Loading the structure editor…',
    '최초 1회는 내려받는 데 시간이 걸릴 수 있습니다 (약 9MB).':
      'The first load downloads about 9 MB and can take a moment.',
    '불러오는 중…': 'Loading…',
    '편집기를 열지 못했습니다': 'Could not open the editor',
    '다시 시도': 'Try again',
    '열기 실패': 'Failed to open',
    '사용 가능': 'Ready',
    '화학구조 편집기': 'Chemical structure editor',
    '검색한 <b>{name}</b> 구조가 편집기에 그대로 열립니다 · 최초 1회 약 9MB':
      'The <b>{name}</b> you searched opens in the editor · about 9 MB on first use',
    '로컬 파일(file://)로 열어서 브라우저가 편집기 연동을 차단했습니다. GitHub Pages 같은 웹서버 주소로 열어 주세요.':
      'The page was opened as a local file (file://), so the browser blocked the editor. Open it from a web address such as GitHub Pages.',
    '네트워크 상태를 확인한 뒤 다시 시도해 주세요. (Ketcher 파일이 chem-editor/ketcher/ 폴더에 있어야 합니다)':
      'Check your network connection and try again. (The Ketcher files must be in the chem-editor/ketcher/ folder.)',
    '지금은 <b>로컬 파일(file://)</b>로 열려 있습니다. 검색·물성 조회는 그대로 동작하지만, 브라우저 보안 정책 때문에 <b>구조 편집기 연동</b>이 차단될 수 있습니다. GitHub Pages 같은 웹서버 주소로 열면 모든 기능이 동작합니다.':
      'This page is open as a <b>local file (file://)</b>. Search and property lookup still work, but browser security may block the <b>structure editor</b>. Open it from a web address such as GitHub Pages for every feature.',
    '이 브라우저는 fetch를 지원하지 않아 PubChem 조회가 동작하지 않습니다.':
      'This browser does not support fetch, so PubChem lookup will not work.',

    /* ── 토스트 · 알림 ─────────────────────────────────────────── */
    '먼저 구조 편집기를 열어 주세요': 'Open the structure editor first',
    '복사할 구조가 없습니다. 먼저 구조를 그려 주세요.': 'Nothing to copy. Draw a structure first.',
    '이미지를 만들지 못했습니다': 'Could not create the image',
    '선택한 부분을 그림으로 복사했습니다 — PPT에서 Ctrl+V':
      'Copied the selection as an image — press Ctrl+V in PowerPoint',
    '구조 그림을 복사했습니다 — PPT에서 Ctrl+V': 'Structure copied as an image — press Ctrl+V in PowerPoint',
    '브라우저가 클립보드 그림을 막아 PNG 파일로 저장했습니다. PPT에서 [삽입 > 그림]으로 넣어 주세요.':
      'The browser blocked clipboard images, so the PNG was saved instead. Insert it in PowerPoint with Insert > Pictures.',
    '복사한 구조를 붙여넣었습니다 — 끌어서 위치를 옮기세요':
      'Pasted the copied structure — drag it to where you want it',
    'SMILES를 복사했습니다': 'SMILES copied',
    'SMILES를 복사했습니다: {s}': 'SMILES copied: {s}',
    'MOL 파일을 복사했습니다': 'MOL file copied',
    '복사할 내용이 없습니다': 'Nothing to copy',
    '복사했습니다': 'Copied',
    '복사에 실패했습니다': 'Copy failed',
    '구조를 읽지 못했습니다': 'Could not read the structure',
    '빈 이미지': 'Empty image',
    '{fmt} 이미지를 저장했습니다': '{fmt} image saved',
    '이미지 저장 실패: {msg}': 'Could not save the image: {msg}',
    '구조를 캔버스에 넣지 못했습니다: {msg}': 'Could not put the structure on the canvas: {msg}',
    '캔버스에 구조를 불러왔습니다': 'Structure loaded on the canvas',
    '편집기를 열고 구조를 불러왔습니다': 'Editor opened with the structure',
    '내용을 입력해 주세요': 'Enter some content',
    'MOL 파일을 불러왔습니다': 'MOL file loaded',
    'SMILES를 불러왔습니다': 'SMILES loaded',
    '"{label}" 을(를) 캔버스에 놓았습니다 — 원자를 끌어 위치를 옮기세요':
      'Placed "{label}" on the canvas — drag the atom to move it',
    '라벨을 놓지 못했습니다: {msg}': 'Could not place the label: {msg}',
    '라벨을 입력해 주세요': 'Enter a label',
    '캔버스를 클릭하면 고리가 놓입니다': 'Click the canvas to place the ring',
    '{atom} 원자를 놓을 위치를 캔버스에서 클릭하세요': 'Click the canvas where the {atom} atom should go',
    '되돌리기 실패': 'Undo failed',
    '다시 실행 실패': 'Redo failed',
    '캔버스를 비웠습니다': 'Canvas cleared',
    '구조를 반듯하게 정리하는 중…': 'Cleaning up the structure…',
    '구조를 정리했습니다 (Clean Up)': 'Structure cleaned up',
    '구조 정리에 실패했습니다: {msg}': 'Clean up failed: {msg}',
    '방향족 고리로 바꿨습니다 — 고리 안에 원(○)으로 표시됩니다':
      'Converted to aromatic rings — shown with a circle (○) inside each ring',
    '방향족화할 고리가 없습니다': 'No ring to aromatize',
    '방향족 고리를 홑·겹 교대 결합으로 바꿨습니다':
      'Aromatic rings changed to alternating single and double bonds',
    '방향족 해제할 고리가 없습니다': 'No aromatic ring to dearomatize',
    '캔버스 구조로 다시 조회합니다': 'Looking up the canvas structure again',
    '확대 {n}%': 'Zoom {n}%',
    '축소 {n}%': 'Zoom {n}%',
    '원소를 고르고 [추가]를 누른 뒤 캔버스를 클릭하세요': 'Pick an element, press Add, then click the canvas',
    '주기율표를 열지 못했습니다': 'Could not open the periodic table',
    '작용기 · 고리 템플릿을 골라 캔버스에 놓으세요': 'Pick a functional group or ring template to place',
    '라이브러리를 열지 못했습니다': 'Could not open the library',
    'S-그룹 종류를 고르세요': 'Choose an S-group type',
    '묶을 원자를 먼저 선택(또는 드래그)한 뒤 S-그룹을 누르세요':
      'Select (or drag over) the atoms to group, then press S-Group',
    '텍스트를 넣을 자리를 캔버스에서 클릭하세요': 'Click the canvas where the text should go',
    '화살표를 그을 자리에서 드래그하세요': 'Drag from the start to the end of the arrow',
    '플러스를 놓을 자리를 캔버스에서 클릭하세요': 'Click the canvas where the plus should go',
    '전하를 넣을 원자를 클릭하세요': 'Click the atom to charge',
    ' (음전하)': ' (negative)',
    ' (양전하)': ' (positive)',
    '편집기가 준비되었습니다 — 도구를 골라 캔버스를 클릭해 보세요':
      'Editor ready — pick a tool and click the canvas',
    '고리 · 작용기 템플릿': 'Rings and groups library',
    'S-그룹': 'S-Group',

    /* ── 모달: 구조 불러오기 ───────────────────────────────────── */
    '구조 불러오기 (SMILES / MOL)': 'Import a structure (SMILES / MOL)',
    'SMILES 문자열이나 MOL/SDF 파일 내용을 붙여넣으세요. ':
      'Paste a SMILES string or the contents of a MOL/SDF file. ',
    '파일 선택': 'Choose file',
    '예) CC(=O)Oc1ccccc1C(=O)O  또는  MOL 파일 전문':
      'e.g. CC(=O)Oc1ccccc1C(=O)O  or a full MOL file',
    '취소': 'Cancel',
    '캔버스에 넣기': 'Put on canvas',

    /* ── 모달: 직접 입력 ───────────────────────────────────────── */
    '직접 입력 — 원자 라벨 · 치환기': 'Custom label — atom label or substituent',
    '적고 싶은 라벨을 입력하세요. 원소 기호(<b>Si · Al · Li</b> …)는 그 원자로, 나머지(<b>CF3 · COOH · OMe</b> …)는 <b>치환기 약어</b>로 캔버스에 놓입니다.':
      'Type the label you want. Element symbols (<b>Si · Al · Li</b> …) are placed as that atom; anything else (<b>CF3 · COOH · OMe</b> …) is placed as a <b>substituent abbreviation</b>.',
    '예) Si   CF3   COOH   OMe   tBu   NO2': 'e.g. Si   CF3   COOH   OMe   tBu   NO2',
    '라벨': 'Label',
    '놓은 뒤에는 <b>선택</b> 도구로 끌어 옮기고, 결합 도구로 이어 그리면 됩니다.':
      'Once placed, drag it with the <b>Select</b> tool and draw bonds onward with a bond tool.',
    '캔버스에 놓기': 'Place on canvas',

    /* ── 안내 카드 ─────────────────────────────────────────────── */
    'ChemDraw처럼 그리기': 'Drawing like ChemDraw',
    '마우스·단축키': 'Mouse · shortcuts',
    '기본 도구 = 단일 결합 · 각도 15° 자동 스냅': 'Default tool = single bond · 15° angle snap',
    '클릭': 'Click',
    '드래그': 'Drag',
    '결합 위 클릭': 'Click a bond',
    '주기율표 · 직접 입력': 'Periodic table · custom label',
    '작용기 · S-그룹': 'Groups · S-Group',
    'PPT로 옮기기': 'Move to PowerPoint',
    '선택 이동': 'Move a selection',
    '사용 안내 · 지원 기능': 'Guide · Features',
    '① 구조 그리기': '① Draw a structure',
    '② 이름·약어로 찾기': '② Find by name or abbreviation',
    '③ 복사 · 저장': '③ Copy · Save',
    '출처 · 라이선스': 'Sources · License',
    '한국어 이름: 아스피린, 톨루엔, 아세트산에틸 …': 'English names: aspirin, toluene, ethyl acetate …',
    '공정·실험실 약어:': 'Process and lab abbreviations:',
    'CAS 번호·영어 이름·SMILES도 그대로 입력 가능': 'CAS numbers, English names and SMILES work as typed',

    /* ── 바닥글 ───────────────────────────────────────────────── */
    '이 페이지는 정적 HTML/JS로 동작하며, GitHub Pages 등 정적 호스팅에 그대로 올릴 수 있습니다.':
      'This page runs on plain HTML/JS and can be hosted as-is on GitHub Pages or any static host.',
    '케미테크 노트 블로그 ↗': 'ChemTech Note blog ↗',
    '케미테크 노트 유튜브 ↗': 'ChemTech Note YouTube ↗',

    /* ── 직접 입력 예시 칩 (라벨은 원문 유지가 자연스러움) ─────── */
    'PGMEA': 'PGMEA'
  };

  var lang = detect();
  var listeners = [];
  var missing = Object.create(null);
  var collected = false;
  var reg = { blocks: [], texts: [], attrs: [] };

  /* 동적으로 다시 그리는 영역은 사전 변환 대상에서 뺍니다(JS가 T()로 직접 만듭니다). */
  var DYN_IDS = {
    dbCount: 1, editorState: 1, searchStatus: 1, candidates: 1, quickChips: 1,
    toasts: 1, infoBody: 1, infoSource: 1, envNotice: 1
  };

  function detect() {
    try {
      var saved = localStorage.getItem(STORE_KEY);
      if (saved === 'ko' || saved === 'en') return saved;
    } catch (e) { /* 사생활 보호 모드 등 */ }
    var nav = '';
    try { nav = String(navigator.language || (navigator.languages && navigator.languages[0]) || ''); } catch (e) {}
    return /^ko/i.test(nav) ? 'ko' : 'en';
  }

  function t(ko, vars) {
    var out = ko;
    if (lang === 'en') {
      out = Object.prototype.hasOwnProperty.call(EN, ko) ? EN[ko] : ko;
      if (out === ko && /[가-힣]/.test(ko)) missing[ko] = 1;
    }
    if (vars) {
      out = String(out).replace(/\{(\w+)\}/g, function (m, k) {
        return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m;
      });
    }
    return out;
  }

  function insideDyn(node) {
    var p = node && (node.nodeType === 1 ? node : node.parentNode);
    while (p && p !== document.body) {
      if (p.nodeType === 1 && p.id && DYN_IDS[p.id]) return true;
      p = p.parentNode;
    }
    return false;
  }

  function collect() {
    if (collected || !document.body) return;
    collected = true;

    /* 1) 문장이 태그로 잘린 블록: data-en 에 영어 HTML */
    Array.prototype.forEach.call(document.querySelectorAll('[data-en]'), function (el) {
      var en = el.getAttribute('data-en');
      if (en) reg.blocks.push({ el: el, ko: el.innerHTML, en: en });
    });

    /* 2) 텍스트 노드 */
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      var p = n.parentNode;
      if (!p || p.nodeType !== 1) continue;
      var tag = p.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'OPTION' || tag === 'TITLE') continue;
      if (p.closest && p.closest('[data-en]')) continue;
      if (insideDyn(n)) continue;
      var ko = String(n.nodeValue).trim();
      if (!ko || !/[가-힣]/.test(ko)) continue;
      if (ko === '종') { /* 배지 뒤쪽 단위 */ }
      var en = EN[ko];
      if (!en) { missing[ko] = 1; continue; }
      reg.texts.push({ node: n, ko: ko, en: en });
    }

    /* 3) 속성 (툴팁·자리표시·접근성 이름) */
    ['title', 'placeholder', 'aria-label', 'alt'].forEach(function (attr) {
      Array.prototype.forEach.call(document.querySelectorAll('[' + attr + ']'), function (el) {
        if (el.closest && el.closest('[data-en]')) return;
        if (insideDyn(el)) return;
        var v = el.getAttribute(attr);
        if (!v || !/[가-힣]/.test(v)) return;
        var en = EN[v.trim()];
        if (!en) { missing[v] = 1; return; }
        reg.attrs.push({ el: el, attr: attr, ko: v, en: en });
      });
    });
  }

  function applyStatic() {
    /* 블록 먼저: innerHTML 을 바꾸면 그 안의 텍스트 노드가 새로 생깁니다. */
    reg.blocks.forEach(function (b) {
      if (!b.el.isConnected) return;
      var html = lang === 'en' ? b.en : b.ko;
      if (b.el.innerHTML !== html) {
        b.el.innerHTML = html;
        if (lang === 'en') markLinksEnglish(b.el);
      }
    });
    reg.texts.forEach(function (e) {
      if (!e.node.isConnected) return;
      var v = String(e.node.nodeValue);
      var target = lang === 'en' ? e.en : e.ko;
      if (v.trim() === target) return;
      /* 앞뒤 공백은 그대로 두고 글자만 바꿈 (영어↔한국어 양방향) */
      var trimmed = v.trim();
      e.node.nodeValue = trimmed ? v.replace(trimmed, target) : target;
    });
    reg.attrs.forEach(function (a) {
      if (!a.el.isConnected) return;
      a.el.setAttribute(a.attr, lang === 'en' ? a.en : a.ko);
    });
  }

  function markLinksEnglish() { /* 링크 문구는 data-en 안에 이미 영어로 들어 있습니다 */ }

  function updateSwitch() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
      var on = b.getAttribute('data-lang') === lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function apply() {
    collect();
    document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : 'ko');
    document.documentElement.classList.toggle('lang-en', lang === 'en');
    document.title = TITLE[lang] || TITLE.ko;
    applyStatic();
    updateSwitch();
    listeners.forEach(function (fn) { try { fn(lang); } catch (e) { /* 한 영역 실패가 전체를 막지 않게 */ } });
  }

  function set(next) {
    next = next === 'en' ? 'en' : 'ko';
    try { localStorage.setItem(STORE_KEY, next); } catch (e) {}
    lang = next;
    apply();
  }

  /* 전환 버튼 */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-lang]') : null;
    if (!b) return;
    e.preventDefault();
    set(b.getAttribute('data-lang'));
  }, true);

  window.I18N = {
    get lang() { return lang; },
    t: t,
    set: set,
    apply: apply,
    detect: detect,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    missing: missing,
    dict: EN
  };
  window.CHEM_I18N = window.I18N;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();
