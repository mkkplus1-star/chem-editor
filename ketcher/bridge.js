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
    return Object.prototype.hasOwnProperty.call(DICT, key) ? DICT[key] : null;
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
        document.title = '화학구조 편집기';
        watchTranslation();
        translateNode(document.body);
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
