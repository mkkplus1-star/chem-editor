/* 화학구조 편집기 — Ketcher iframe 브리지 (ketcher/index.html 에서 로드)
 * 1) Ketcher 기본 아이콘 툴바를 숨기고 캔버스만 남깁니다(한국어 팔레트는 상위 페이지에 있음).
 * 2) 상위 페이지가 도구를 조작할 수 있도록 window.__chem API 를 노출합니다.
 * 3) 캔버스 위에 뜨는 메뉴·팝업·알림 문구를 한국어로 바꿉니다.
 */
(function () {
  'use strict';

  var CHROME_ATTR = 'data-chem-chrome';
  var main = { top: null, left: null, bottom: null, right: null };
  var ready = false;

  var STYLE = [
    /* Ketcher 기본 툴바 숨김 */
    '[data-chem-chrome="main"] { display: none !important; }',
    /* 캔버스가 iframe 전체를 채우도록 그리드 재정의 */
    '[class*="App-module_app__"] {',
    '  grid-template: "canvas" 1fr / 1fr !important;',
    '  grid-template-areas: "canvas" !important;',
    '}',
    'html, body, #root { height: 100%; margin: 0; background: #fff; }',
    'body { overflow: hidden; }',
    '.Ketcher-root { border: 0 !important; }',
    /* 캔버스 여백·테두리 정리 */
    '[data-testid="ketcher-canvas"] { border: 0 !important; }',
    /* 우클릭 메뉴·팝업 글꼴을 페이지와 맞춤 */
    '[class*="ContextMenu"], [class*="contextMenu"] {',
    '  font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif !important;',
    '}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById('chem-bridge-style')) return;
    var s = document.createElement('style');
    s.id = 'chem-bridge-style';
    s.textContent = STYLE;
    (document.head || document.documentElement).appendChild(s);
  }

  /* --------------------------------------------------------------- 한국어 사전 */
  /* 모드에 따라 번역문이 달라지므로 tr() 앞에 선언합니다. */
  var mode = (function () {
    try {
      if (window.parent && window.parent !== window && window.parent.I18N) {
        if (window.parent.I18N.lang === 'en') return 'en';
      }
    } catch (e) {}
    return 'ko';
  })();

  var DICT = {
    /* 캔버스 우클릭 메뉴 */
    'Copy': '복사',
    'Cut': '잘라내기',
    'Paste': '붙여넣기',
    'Delete': '삭제',
    'Select All': '전체 선택',
    'Deselect All': '선택 해제',
    'Add/Remove explicit hydrogens': '수소 원자 표시/숨기기',
    'Add Remove explicit hydrogens': '수소 원자 표시/숨기기',
    'Expand Abbreviation': '약어 펼치기',
    'Contract Abbreviation': '약어로 접기',
    'Atom Properties...': '원자 속성…',
    'Atom Properties…': '원자 속성…',
    'Bond Properties...': '결합 속성…',
    'Bond Properties…': '결합 속성…',
    'Edit...': '편집…',
    'Edit…': '편집…',
    'Set Explicit H Count': '수소 개수 지정',
    'Expand': '펼치기',
    'Collapse': '접기',
    /* 원자·결합 속성 다이얼로그 */
    'Atom Properties': '원자 속성',
    'Atom properties': '원자 속성',
    'Bond Properties': '결합 속성',
    'Bond properties': '결합 속성',
    'General': '일반',
    'Atom Type': '원자 종류',
    'Label': '라벨',
    'Number': '원자번호',
    'Alias': '별칭',
    'Charge': '전하',
    'Isotope (atomic mass)': '동위원소(질량수)',
    'Valence': '원자가',
    'Radical': '라디칼',
    'Query specific': '쿼리 속성',
    'Reaction flags': '반응 플래그',
    'Reaction': '반응',
    'Type': '종류',
    'Bond Topology': '결합 위상',
    'Topology': '위상',
    'Stereo': '입체',
    'Ring bond count': '고리 결합 수',
    'Substitution count': '치환 수',
    'Unsaturated': '불포화',
    'Saturated': '포화',
    'As drawn': '그린 대로',
    'aromatic': '방향족',
    'aliphatic': '지방족',
    'anticlockwise': '반시계 방향',
    'clockwise': '시계 방향',
    'Unknown': '알 수 없음',
    'No highlight': '강조 없음',
    'Save': '저장',
    /* 다이얼로그·버튼 */
    'Cancel': '취소',
    'Apply': '적용',
    'Close': '닫기',
    'Reset': '초기화',
    'Add': '추가',
    'OK': '확인',
    /* 편집기 알림 */
    'Structure has been copied': '구조를 복사했습니다',
    'Structure has been pasted': '구조를 붙여넣었습니다',
    'Nothing to copy': '복사할 구조가 없습니다',
    /* 주기율표 */
    'Periodic Table': '주기율표',
    'Single': '단일',
    'List': '목록',
    'Not List': '목록 제외',
    /* 텍스트 편집 */
    'Text Editor': '텍스트 입력',
    'Font Size': '글자 크기',
    'Text:': '내용',
    'Text': '텍스트',
    /* S-그룹 */
    'S-Group Properties': 'S-그룹 속성',
    'S-Group': 'S-그룹',
    'Data': '데이터',
    'Context': '속성',
    'Field name': '필드 이름',
    'Field value': '필드 값',
    'Absolute': '절대',
    'Relative': '상대',
    'Attached': '부착',
    'Multiple group': '다중 그룹',
    'Superatom': '슈퍼아톰',
    'Copolymer': '공중합체',
    'Crosslink': '가교',
    'Graft': '그라프트',
    'Mer': '머',
    'Monomer': '모노머',
    'Modification': '변형',
    'Component': '성분',
    'SRU': '반복단위',
    /* 작용기 · 구조 라이브러리 */
    'Structure Library': '작용기 · 구조 라이브러리',
    'Template Library': '구조 라이브러리',
    'Functional Groups': '작용기',
    'Functional groups': '작용기',
    'Salts and Solvents': '염 · 용매',
    'Aromatics': '방향족',
    'Rings': '고리',
    'Click to add to canvas': '클릭하면 캔버스에 추가됩니다',
    'Save to SDF': 'SDF로 저장'
  };

  function tr(text) {
    var key = String(text || '').trim();
    if (!key) return null;
    var plain = key.replace(/…/g, '...');
    /* 영어 UI: 우리가 한국어로 바꿔 놓은 문구를 Ketcher 원문(영어)으로 되돌립니다. */
    if (mode === 'en') {
      var rev = reverseDict();
      if (Object.prototype.hasOwnProperty.call(rev, key)) return rev[key];
      if (Object.prototype.hasOwnProperty.call(rev, plain)) return rev[plain];
      return null;
    }
    if (Object.prototype.hasOwnProperty.call(DICT, key)) return DICT[key];
    if (Object.prototype.hasOwnProperty.call(MENU_DICT, plain)) return MENU_DICT[plain];
    var bare = plain.replace(/\.{2,}$/, '').trim();
    if (bare !== plain && Object.prototype.hasOwnProperty.call(MENU_DICT, bare)) return MENU_DICT[bare];
    return null;
  }

  var REVERSE = null;
  function reverseDict() {
    if (REVERSE) return REVERSE;
    REVERSE = Object.create(null);
    [MENU_DICT, DICT].forEach(function (src) {
      Object.keys(src).forEach(function (k) {
        var ko = src[k];
        if (!Object.prototype.hasOwnProperty.call(REVERSE, ko)) REVERSE[ko] = k;
      });
    });
    return REVERSE;
  }

  /* 우클릭 메뉴·속성 팝업에 남아 있던 영문 (Ketcher 3.21 기본 문구) */
  var MENU_DICT = {
    /* 메뉴 항목 */
    'Copy': '복사',
    'Cut': '잘라내기',
    'Paste': '붙여넣기',
    'Delete': '삭제',
    'Remove': '제거',
    'Duplicate': '복제',
    'Copy Image': '그림 복사',
    'Copy as MOL': 'MOL로 복사',
    'Copy as KET': 'KET로 복사',
    'Select All': '전체 선택',
    'Deselect All': '선택 해제',
    'Select descriptors': '설명자 선택',
    'Any atom': '임의 원자',
    'Error message': '오류 메시지',
    'Edit': '편집…',
    'Edit selected atoms': '선택한 원자 편집…',
    'Edit selected bonds': '선택한 결합 편집…',
    'Bond type': '결합 종류',
    'Query bonds': '쿼리 결합',
    'Query properties': '쿼리 속성',
    'Change direction': '방향 바꾸기',
    'Attach S-Group': 'S-그룹 붙이기…',
    'Edit S-Group': 'S-그룹 편집…',
    'Remove Abbreviation': '약어 없애기',
    'Mark as a': '다음으로 표시…',
    'Mark as Base': '염기로 표시',
    'Mark as Sugar': '당으로 표시',
    'Mark as Phosphate': '인산으로 표시',
    'Enhanced stereochemistry': '강화 입체화학…',
    'Create a monomer': '단량체 만들기',
    'Highlight': '강조',
    'No highlight': '강조 없음',
    /* 원자 쿼리 속성 */
    'Ring bond count': '고리 결합 수',
    'H count': 'H 개수',
    'Implicit H count': '암시적 H 개수',
    'Substitution count': '치환 수',
    'Unsaturated': '불포화',
    'Saturated': '포화',
    'Aromaticity': '방향족성',
    'Ring membership': '고리 소속',
    'Ring size': '고리 크기',
    'Connectivity': '연결성',
    'Chirality': '키랄성',
    'none': '없음',
    /* 결합 종류 */
    'Single': '단일 결합',
    'Single Up': '위 쐐기',
    'Single Down': '아래 쐐기',
    'Single Up/Down': '위/아래 쐐기',
    'Double': '이중 결합',
    'Double Cis/Trans': '이중 시스/트랜스',
    'Triple': '삼중 결합',
    'Aromatic': '방향족 결합',
    'Any': '임의 결합',
    'Hydrogen': '수소 결합',
    'Dative': '배위 결합',
    'Single/Double': '단일/이중',
    'Single/Aromatic': '단일/방향족',
    'Double/Aromatic': '이중/방향족',
    /* 상단 메뉴 · 구조 서버 */
    'Clear Canvas': '캔버스 비우기',
    'Open': '열기…',
    'Save As': '다른 이름으로 저장…',
    'Undo': '되돌리기',
    'Redo': '다시 실행',
    'Settings': '설정',
    'About': '정보',
    'Reaction Auto-Mapping Tool': '반응 자동 매핑',
    'Periodic Table': '주기율표',
    'Extended Table': '확장 주기율표',
    'Layout': '구조 정리',
    'Clean Up': '구조 정리',
    'Aromatize': '방향족화',
    'Dearomatize': '방향족 해제',
    'Calculate CIP': 'CIP 계산',
    'Check Structure': '구조 검사',
    'Calculated Values': '계산 값',
    'Recognize Molecule': '분자 인식',
    '3D Viewer': '3D 뷰어',
    'Add/Remove explicit hydrogens': '수소 원자 표시/숨기기',
    'Zoom In': '확대',
    'Zoom Out': '축소',
    'Zoom 100%': '100%로 보기',
    'Fullscreen mode': '전체 화면',
    'Structure Library': '구조 라이브러리',
    'Functional Groups': '작용기',
    'Expand monomer': '단량체 펼치기',
    'Collapse monomer': '단량체 접기',
    'Expand monomers': '단량체 펼치기',
    'Collapse monomers': '단량체 접기',
    'Remove Grouping': '그룹 해제',
    'Edit Monomer': '단량체 편집',
    'Create Monomer': '단량체 만들기'
  };

  /* data-testid 로 직접 찾는 항목 — 문구가 바뀌어도 한국어가 유지됩니다. */
  var TESTID_DICT = {
    'Delete-option': '삭제',
    'Edit...-option': '편집…',
    'Bond type-option': '결합 종류',
    'Query bonds-option': '쿼리 결합',
    'Query properties-option': '쿼리 속성',
    'Change direction-option': '방향 바꾸기',
    'Attach S-Group...-option': 'S-그룹 붙이기…',
    'Edit S-Group...-option': 'S-그룹 편집…',
    'Expand Abbreviation-option': '약어 펼치기',
    'Contract Abbreviation-option': '약어로 접기',
    'Remove Abbreviation-option': '약어 없애기',
    'Highlight-option': '강조',
    'No highlight-option': '강조 없음',
    'Enhanced stereochemistry...-option': '강화 입체화학…',
    'Aromaticity-option': '방향족성',
    'Ring bond count-option': '고리 결합 수',
    'H count-option': 'H 개수',
    'Implicit H count-option': '암시적 H 개수',
    'Substitution count-option': '치환 수',
    'Unsaturated-option': '불포화',
    'Ring membership-option': '고리 소속',
    'Ring size-option': '고리 크기',
    'Connectivity-option': '연결성',
    'Chirality-option': '키랄성',
    'bond-single-option': '단일 결합',
    'bond-up-option': '위 쐐기',
    'bond-down-option': '아래 쐐기',
    'bond-updown-option': '위/아래 쐐기',
    'bond-double-option': '이중 결합',
    'bond-crossed-option': '이중 시스/트랜스',
    'bond-triple-option': '삼중 결합',
    'bond-hydrogen-option': '수소 결합',
    'bond-dative-option': '배위 결합',
    'bond-any-option': '임의 결합',
    'bond-aromatic-option': '방향족 결합',
    'bond-singledouble-option': '단일/이중',
    'bond-singlearomatic-option': '단일/방향족',
    'bond-doublearomatic-option': '이중/방향족',
    'Unsaturated-Unsaturated-option': '불포화',
    'Unsaturated-Saturated-option': '포화',
    'Chirality-anticlockwise-option': '반시계 방향',
    'Chirality-clockwise-option': '시계 방향'
  };

  /* 영어 모드에서 되돌릴 Ketcher 원문 (data-testid 기준) — 문구가 섞이지 않게 직접 적어 둡니다. */
  var TESTID_EN = {
    'Delete-option': 'Delete',
    'Edit...-option': 'Edit...',
    'Bond type-option': 'Bond type',
    'Query bonds-option': 'Query bonds',
    'Query properties-option': 'Query properties',
    'Change direction-option': 'Change direction',
    'Attach S-Group...-option': 'Attach S-Group...',
    'Edit S-Group...-option': 'Edit S-Group...',
    'Expand Abbreviation-option': 'Expand Abbreviation',
    'Contract Abbreviation-option': 'Contract Abbreviation',
    'Remove Abbreviation-option': 'Remove Abbreviation',
    'Highlight-option': 'Highlight',
    'No highlight-option': 'No highlight',
    'Enhanced stereochemistry...-option': 'Enhanced stereochemistry...',
    'Aromaticity-option': 'Aromaticity',
    'Ring bond count-option': 'Ring bond count',
    'H count-option': 'H count',
    'Implicit H count-option': 'Implicit H count',
    'Substitution count-option': 'Substitution count',
    'Unsaturated-option': 'Unsaturated',
    'Ring membership-option': 'Ring membership',
    'Ring size-option': 'Ring size',
    'Connectivity-option': 'Connectivity',
    'Chirality-option': 'Chirality',
    'bond-single-option': 'Single',
    'bond-up-option': 'Single Up',
    'bond-down-option': 'Single Down',
    'bond-updown-option': 'Single Up/Down',
    'bond-double-option': 'Double',
    'bond-crossed-option': 'Double Cis/Trans',
    'bond-triple-option': 'Triple',
    'bond-hydrogen-option': 'Hydrogen',
    'bond-dative-option': 'Dative',
    'bond-any-option': 'Any',
    'bond-aromatic-option': 'Aromatic',
    'bond-singledouble-option': 'Single/Double',
    'bond-singlearomatic-option': 'Single/Aromatic',
    'bond-doublearomatic-option': 'Double/Aromatic',
    'Unsaturated-Unsaturated-option': 'Unsaturated',
    'Unsaturated-Saturated-option': 'Saturated',
    'Chirality-anticlockwise-option': 'anticlockwise',
    'Chirality-clockwise-option': 'clockwise'
  };

  function setOwnText(el, text) {
    var nodes = el.childNodes || [];
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.nodeType === 3 && String(n.nodeValue).trim()) {
        n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), text);
        return true;
      }
    }
    return false;
  }

  function translateNode(node) {
    if (node.nodeType === 3) {
      var parent = node.parentNode;
      if (!parent) return;
      var tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') return;
      var t = tr(node.nodeValue);
      if (t) node.nodeValue = node.nodeValue.replace(node.nodeValue.trim(), t);
      return;
    }
    if (node.nodeType !== 1) return;
    var el = node;
    var tid = el.getAttribute && el.getAttribute('data-testid');
    if (tid) {
      var mapped;
      if (mode === 'en') {
        mapped = TESTID_EN[tid];
      } else {
        mapped = TESTID_DICT[tid];
        if (!mapped && /--option$/.test(tid)) mapped = '없음';        /* 쿼리 값 none 토글 */
      }
      if (mapped) setOwnText(el, mapped);
    }
    ['title', 'aria-label', 'placeholder'].forEach(function (attr) {
      var v = el.getAttribute && el.getAttribute(attr);
      if (!v) return;
      var tv = tr(v) || tr(String(v).replace(/\s*\([^)]*\)\s*$/, ''));
      if (tv) el.setAttribute(attr, tv);
    });
    /* <input type="button" value="Apply"> 같은 버튼 라벨 */
    if (el.tagName === 'INPUT' && (el.getAttribute('type') || '').toLowerCase() !== 'text') {
      var val = el.getAttribute('value');
      var tv2 = val ? tr(val) : null;
      if (tv2) el.setAttribute('value', tv2);
    }
    if (el.childNodes && el.childNodes.length) {
      for (var i = 0; i < el.childNodes.length; i++) translateNode(el.childNodes[i]);
    }
  }

  var observer = null;
  var reTranslateTimer = null;
  function watchTranslation() {
    if (observer) return;
    observer = new MutationObserver(function () {
      if (reTranslateTimer) return;
      reTranslateTimer = setTimeout(function () {
        reTranslateTimer = null;
        translateNode(document.body);
      }, 80);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ------------------------------------- 선택 영역 안 아무 곳이나 끌어서 이동
   * Ketcher 기본값은 선택 안쪽 빈 곳을 끌면 "새 사각 선택"이 시작됩니다.
   * 여기서는 선택 영역(바운딩 박스) 안쪽을 잡고 끌면 선택된 구조 전체가 따라 움직이게 합니다.
   * 짧게 클릭만 하면 기존처럼 선택이 해제됩니다. */
  var dragState = null;

  function selectedAtomIds(ed) {
    try {
      var sel = ed.selection();
      if (!sel || !sel.atoms) return [];
      var a = sel.atoms;
      if (Array.isArray(a)) return a.slice();
      if (typeof a.keys === 'function') return Array.prototype.slice.call(a.keys());
    } catch (e) {}
    return [];
  }

  function chemAtom(ed, id) {
    try {
      var mol = ed.render && ed.render.ctab && ed.render.ctab.molecule;
      if (mol && mol.atoms && mol.atoms.get) return mol.atoms.get(id);
      var it = ed.struct().atoms.get(id);
      return it && (it.a || it);
    } catch (e) { return null; }
  }

  function canvasSvg() {
    var all = document.querySelectorAll('svg');
    var list = [];
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (!s.getAttribute('viewBox')) continue;
      if (!s.querySelector('[class*=backgroundLayer], [class*=atomLayer], [class*=bondSkeletonLayer]')) continue;
      var r = s.getBoundingClientRect();
      if (r.width > 50 && r.height > 50) list.push({ svg: s, area: r.width * r.height });
    }
    list.sort(function (a, b) { return b.area - a.area; });
    return list.length ? list[0].svg : null;
  }

  /* 페이지(iframe) 좌표 → 분자 좌표 (Ketcher 내부 변환식과 같은 식) */
  function pageToMol(ed, rect, cx, cy) {
    var r = ed.render || {};
    var vb = r.viewBox;
    var opt = r.options || {};
    var z = opt.zoom || 1;
    var scale = opt.microModeScale;
    if (!vb || !scale) return null;
    return {
      x: (((cx - rect.left) / z) + vb.minX) / scale,
      y: (((cy - rect.top) / z) + vb.minY) / scale
    };
  }

  function selectionBounds(ed, ids) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < ids.length; i++) {
      var a = chemAtom(ed, ids[i]);
      if (!a || !a.pp) continue;
      if (a.pp.x < minX) minX = a.pp.x;
      if (a.pp.x > maxX) maxX = a.pp.x;
      if (a.pp.y < minY) minY = a.pp.y;
      if (a.pp.y > maxY) maxY = a.pp.y;
    }
    if (minX === Infinity) return null;
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function refreshRender(ed) {
    try { ed.render.update(true, false); return; } catch (e) {}
    try { ed.render.update(); } catch (e2) {}
  }

  function applyDragDelta(st) {
    var ed = st.ed;
    for (var i = 0; i < st.ids.length; i++) {
      var id = st.ids[i];
      var o = st.origin[id];
      var a = chemAtom(ed, id);
      if (!a || !a.pp || !o) continue;
      var C = a.pp.constructor;
      a.pp = new C(o.x + st.dx, o.y + st.dy);
    }
    refreshRender(ed);
  }

  function onDocMouseDown(e) {
    if (e.button !== 0 || dragState) return;
    if (!window.ketcher || !window.ketcher.editor) return;
    var ed = window.ketcher.editor;
    if (typeof chem.activeTool === 'function' && chem.activeTool() !== 'select-rectangle') return;
    var ids = selectedAtomIds(ed);
    if (!ids.length) return;
    var svg = canvasSvg();
    if (!svg) return;
    var rect = svg.getBoundingClientRect();
    var p = pageToMol(ed, rect, e.clientX, e.clientY);
    var bb = selectionBounds(ed, ids);
    if (!p || !bb) return;
    var pad = 0.45;
    if (p.x < bb.minX - pad || p.x > bb.maxX + pad || p.y < bb.minY - pad || p.y > bb.maxY + pad) return;

    var origin = Object.create(null);
    for (var i = 0; i < ids.length; i++) {
      var a = chemAtom(ed, ids[i]);
      if (!a || !a.pp) continue;
      /* 선택된 원자 바로 위에서 시작하면 Ketcher 기본 이동에 맡깁니다. */
      if (Math.abs(a.pp.x - p.x) < 0.3 && Math.abs(a.pp.y - p.y) < 0.3) return;
      origin[ids[i]] = { x: a.pp.x, y: a.pp.y };
    }
    if (!Object.keys(origin).length) return;

    dragState = { ed: ed, ids: ids, rect: rect, start: p, origin: origin, dx: 0, dy: 0, moved: false, frame: 0 };
    e.preventDefault();
    e.stopPropagation();
    document.addEventListener('mousemove', onDocMouseMove, true);
    document.addEventListener('mouseup', onDocMouseUp, true);
  }

  function onDocMouseMove(e) {
    if (!dragState) return;
    e.preventDefault();
    e.stopPropagation();
    var p = pageToMol(dragState.ed, dragState.rect, e.clientX, e.clientY);
    if (!p) return;
    var dx = p.x - dragState.start.x;
    var dy = p.y - dragState.start.y;
    if (!dragState.moved && Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) return;   /* 떨림은 클릭으로 취급 */
    dragState.moved = true;
    dragState.dx = dx;
    dragState.dy = dy;
    if (dragState.frame) return;
    dragState.frame = requestAnimationFrame(function () {
      if (!dragState) return;
      dragState.frame = 0;
      applyDragDelta(dragState);
    });
  }

  function onDocMouseUp(e) {
    if (!dragState) return;
    var st = dragState;
    e.preventDefault();
    e.stopPropagation();
    document.removeEventListener('mousemove', onDocMouseMove, true);
    document.removeEventListener('mouseup', onDocMouseUp, true);
    if (st.frame) cancelAnimationFrame(st.frame);
    dragState = null;
    if (st.moved) applyDragDelta(st);
    try {
      if (st.moved) {
        st.ed.selection({ atoms: st.ids });
        try {
          if (window.parent && window.parent !== window && window.parent.__chemApp && window.parent.__chemApp.refresh) {
            window.parent.__chemApp.refresh();
          }
        } catch (e2) {}
      } else {
        st.ed.selection(null);       /* 클릭만 했으면 기존처럼 선택 해제 */
      }
      refreshRender(st.ed);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ 도구 API */
  function visible(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.push(list[i]);
    }
    return out;
  }

  function markChrome() {
    if (main.left) return true;
    var found = false;
    ['top', 'left', 'bottom', 'right'].forEach(function (k) {
      var el = visible(document.querySelectorAll('[data-testid="' + k + '-toolbar"]'))[0];
      if (el) { el.setAttribute(CHROME_ATTR, 'main'); main[k] = el; found = true; }
    });
    return found;
  }

  function clickEl(el) {
    if (!el) return false;
    try {
      if (typeof el.click === 'function') { el.click(); return true; }
    } catch (e) { /* SVG 등 */ }
    try {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      return true;
    } catch (e2) { return false; }
  }

  /* Ketcher 버튼은 mousedown~click 전체 시퀀스를 받아야 선택 상태가 바뀌는 경우가 있습니다. */
  function fire(el) {
    if (!el) return false;
    try {
      ['mousedown', 'mouseup', 'click'].forEach(function (t) {
        el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
      });
      return true;
    } catch (e) { return clickEl(el); }
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function kq(part, testid) {
    if (!main[part]) return null;
    return main[part].querySelector('[data-testid="' + testid + '"]');
  }

  var chem = {
    get ready() { return ready; },
    ketcher: function () { return window.ketcher || null; },

    /* 상위 페이지가 언어를 바꾸면 캔버스 위 팝업·메뉴 문구도 같이 바뀝니다. */
    setLang: function (l) {
      mode = l === 'en' ? 'en' : 'ko';
      document.documentElement.setAttribute('lang', mode);
      document.title = mode === 'en' ? 'Chemical structure editor' : '화학구조 편집기';
      try { translateNode(document.body); } catch (e) {}
      return mode;
    },

    tool: function (name) {
      if (name === 'lasso') {
        var dd0 = kq('left', 'select-drop-down-button');
        if (!dd0) return Promise.resolve(false);
        var ex0 = dd0.querySelector('[data-testid="dropdown-expand"]') || dd0;
        fire(ex0);
        return sleep(260).then(function () {
          var opt = document.querySelector('[data-testid="select-lasso"]');
          if (!opt) { fire(kq('left', 'select-rectangle')); return false; }
          fire(opt);
          return true;
        });
      }
      var map = { select: 'select-rectangle', hand: 'hand', erase: 'erase', chain: 'chain' };
      var id = map[name];
      return id ? fire(kq('left', id)) : false;
    },

    bond: function (type) {
      if (type === 'single') return fire(kq('left', 'bonds'));
      var dd = kq('left', 'bonds-drop-down-button');
      if (!dd) return Promise.resolve(false);
      var exps = dd.querySelectorAll('[data-testid="dropdown-expand"]');
      fire(exps[exps.length - 1] || dd);
      var id = { double: 'bond-double', triple: 'bond-triple', up: 'bond-up', down: 'bond-down' }[type];
      if (!id) return Promise.resolve(false);
      return (function wait(n) {
        if (n <= 0) return Promise.resolve(false);
        var opt = document.querySelector('[data-testid="multi-tool-dropdown"] [data-testid="' + id + '"]');
        if (opt) { fire(opt); return Promise.resolve(true); }
        return sleep(40).then(function () { return wait(n - 1); });
      })(25);
    },

    ring: function (index) { return fire(kq('bottom', 'template-' + index)); },

    atom: function (symbol) { return fire(kq('right', symbol + '-button')); },

    /* 확장 · 입력 도구 */
    periodicTable: function () { return fire(kq('right', 'period-table')); },
    templateLib: function () { return fire(kq('bottom', 'template-lib')); },
    sgroup: function () { return fire(kq('left', 'sgroup')); },
    text: function () { return fire(kq('left', 'text')); },
    reactionPlus: function () { return fire(kq('left', 'reaction-plus')); },
    reactionArrow: function () { return fire(kq('left', 'reaction-arrow-open-angle')); },
    charge: function (sign) { return fire(kq('left', sign === '-' ? 'charge-minus' : 'charge-plus')); },

    activeTool: function () {
      if (!main.left) return null;
      var btn = main.left.querySelector('button[class*="selected"]');
      return btn ? btn.getAttribute('data-testid') : null;
    },

    canvasSize: function () {
      var el = window.ketcher && window.ketcher.editor && document.querySelector('[data-testid="ketcher-canvas"]');
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    }
  };

  /* ---------------------------------------------------------------- 초기화 루프 */
  function boot() {
    injectStyle();
    var start = Date.now();
    (function tick() {
      var hasKetcher = window.ketcher && window.ketcher.editor;
      if (hasKetcher && markChrome()) {
        ready = true;
        document.documentElement.setAttribute('lang', mode);
        document.title = mode === 'en' ? 'Chemical structure editor' : '화학구조 편집기';
        watchTranslation();
        translateNode(document.body);
        document.addEventListener('mousedown', onDocMouseDown, true);
        window.dispatchEvent(new Event('resize'));
        return;
      }
      if (Date.now() - start > 120000) return;
      setTimeout(tick, 120);
    })();
  }

  window.__chem = chem;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
