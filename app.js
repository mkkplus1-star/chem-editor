/* 화학구조 편집기 · 물성 검색 — app.js
 * 구성: 내장 사전(compounds.js) → PubChem PUG REST / PUG View → Ketcher(iframe) 에디터
 * 에디터 UI는 이 페이지의 한국어 팔레트가 담당하고, iframe 안의 Ketcher 는 캔버스만 남깁니다.
 */
(function () {
  'use strict';

  /* 한/EN 사전은 i18n.js — 화면에 나가는 문구는 모두 T() 를 거칩니다. */
  var I18N = window.I18N || null;
  function T(ko, vars) { return I18N ? I18N.t(ko, vars) : ko; }
  function L() { return I18N ? I18N.lang : 'ko'; }
  /* 화합물 이름: 한국어 UI에서는 한국어 이름을, 영어 UI에서는 영어 이름을 앞세웁니다. */
  function dispName(d) {
    if (!d) return '';
    return L() === 'en' ? (d.en || d.ko || '') : (d.ko || d.en || '');
  }
  function subName(d) {
    if (!d) return '';
    return L() === 'en' ? '' : (d.en || '');
  }

  var DB = Array.isArray(window.CHEM_DB) ? window.CHEM_DB : [];
  var PUBCHEM = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  var PUBCHEM_VIEW = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view';
  var KETCHER_SRC = 'ketcher/index.html';

  /* ---------------------------------------------------- ACS Document 1996 스타일
   * Ketcher 3.21 내장 "ACS style" 프리셋과 같은 값입니다.
   * 흑백 구조식(atomColoring off), Arial 10pt, 결합 길이 14.4pt(0.2인치),
   * 이중결합 간격 18%, 선 두께 0.6pt, 웨지 2pt, 해시 2.5pt, 내보내기 600dpi.
   */
  var ACS_SETTINGS = {
    atomColoring: false,
    font: '30px Arial',
    fontsz: 10, fontszUnit: 'pt',
    fontszsub: 10, fontszsubUnit: 'pt',
    bondLength: 14.4, bondLengthUnit: 'pt',
    bondSpacing: 18,
    bondThickness: 0.6, bondThicknessUnit: 'pt',
    stereoBondWidth: 2, stereoBondWidthUnit: 'pt',
    hashSpacing: 2.5, hashSpacingUnit: 'pt',
    reactionComponentMarginSize: 1.6, reactionComponentMarginSizeUnit: 'pt',
    aromaticCircle: true,
    /* 말단 탄소의 CH3 라벨을 숨깁니다 → ChemDraw식 골격선(skeletal formula).
     * 'Heterro'는 헤테로 원자(OH, NH 등)의 수소만 표시합니다. */
    showHydrogenLabels: 'Hetero',
    imageResolution: 600
  };

  /* 화면 배율: ACS 기본 결합 길이(14.4pt)는 100%에서 작게 보이므로 200%로 엽니다. */
  var EDITOR_ZOOM = 2;
  var ZOOM_MIN = 0.5, ZOOM_MAX = 6;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var el = function (tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------ state */
  var state = {
    editorReady: false,
    editorLoading: false,
    editorError: null,
    ketcher: null,
    suppressUntil: 0,
    lastSmilesQueried: '',
    current: null,
    pendingSmiles: null,
    seq: 0,
    bond: 'single',
    zoom: EDITOR_ZOOM,
    emptyKey: null,
    clip: null            // 내부 클립보드 { mol, smiles, partial }
  };

  /* --------------------------------------------------------------- indexing */
  function norm(s) {
    return String(s)
      .toLowerCase()
      .replace(/[\s\u00a0]+/g, '')
      .replace(/[-‐‑–—_·.,;:'"`´]/g, '')
      .replace(/[()\[\]{}]/g, '');
  }
  var JOSA = /(의|이|가|은|는|을|를|에|에서|으로|로|와|과|도|만|랑|이랑|좀|구조식|구조|물성|분자식|정보|알려줘|보여줘|검색|알려|줘|주세요)$/u;

  function variants(raw) {
    var out = [];
    var base = String(raw || '').trim();
    if (!base) return out;
    var push = function (v) { v = norm(v); if (v && out.indexOf(v) === -1) out.push(v); };
    push(base);
    var s = base;
    for (var i = 0; i < 5; i++) {
      var m = s.match(JOSA);
      if (!m) break;
      s = s.slice(0, s.length - m[0].length).trim();
      if (!s) break;
      push(s);
    }
    return out;
  }

  var index = Object.create(null);
  var byCid = Object.create(null);

  function addKey(key, entry) {
    var k = norm(key);
    if (!k) return;
    var arr = index[k] || (index[k] = []);
    if (arr.indexOf(entry) === -1) arr.push(entry);
  }

  DB.forEach(function (e) {
    [e.ko].concat(e.alias || []).forEach(function (n) { addKey(n, e); });
    (e.en || []).forEach(function (n) { addKey(n, e); });
    (e.abbr || []).forEach(function (n) { addKey(n, e); });
    if (e.cas) addKey(e.cas, e);
    if (e.iupac) addKey(e.iupac, e);
    (e.syn || []).forEach(function (n) { addKey(n, e); });
    if (e.cid) byCid[e.cid] = e;
  });

  function dictSearch(raw) {
    var keys = variants(raw);
    for (var i = 0; i < keys.length; i++) {
      if (index[keys[i]]) return { entries: index[keys[i]].slice(), exact: true, key: keys[i] };
    }
    var subs = [];
    keys.forEach(function (k) {
      if (k.length < 2) return;
      Object.keys(index).forEach(function (key) {
        if (key.indexOf(k) !== -1) {
          index[key].forEach(function (e) { if (subs.indexOf(e) === -1) subs.push(e); });
        }
      });
    });
    return { entries: subs.slice(0, 12), exact: false, key: keys[0] || '' };
  }

  /* ------------------------------------------------------------- PubChem IO */
  function fetchJson(url, signal) {
    return fetch(url, { signal: signal, headers: { Accept: 'application/json' } }).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  }

  function pugCid(mode, value, signal) {
    var url = PUBCHEM + '/compound/' + mode + '/' + encodeURIComponent(value) + '/cids/JSON';
    return fetchJson(url, signal).then(function (d) {
      if (!d) return null;
      var list = d.IdentifierList && d.IdentifierList.CID;
      return list && list.length ? list[0] : null;
    });
  }

  var PROP_LIST = 'IUPACName,MolecularFormula,MolecularWeight,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,RotatableBondCount,InChIKey,SMILES,CanonicalSMILES,Charge,HeavyAtomCount';

  function pugProps(cid, signal) {
    var url = PUBCHEM + '/compound/cid/' + cid + '/property/' + PROP_LIST + '/JSON';
    return fetchJson(url, signal).then(function (d) {
      if (!d || !d.PropertyTable || !d.PropertyTable.Properties) return null;
      return d.PropertyTable.Properties[0];
    });
  }

  function pugSynonyms(cid, signal) {
    var url = PUBCHEM + '/compound/cid/' + cid + '/synonyms/JSON';
    return fetchJson(url, signal).then(function (d) {
      if (!d || !d.InformationList || !d.InformationList.Information) return [];
      return d.InformationList.Information[0].Synonym || [];
    });
  }

  var physCache = Object.create(null);

  function pugView(cid, heading, signal) {
    var url = PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=' + encodeURIComponent(heading);
    return fetchJson(url, signal).then(function (d) { return d ? extractHeading(d.Record, heading) : []; });
  }

  function extractHeading(record, heading) {
    var found = [];
    (function walk(sec) {
      if (!sec) return;
      if ((sec.TOCHeading || '').toLowerCase() === heading.toLowerCase()) {
        (sec.Information || []).forEach(function (info) {
          var v = info.Value || {};
          if (v.StringWithMarkup) {
            var txt = v.StringWithMarkup.map(function (x) { return x.String; }).join('').trim();
            if (txt) found.push(txt);
          } else if (v.Number !== undefined && v.Number !== null) {
            var unit = (v.Unit || '').replace(/^.*\//, '');
            found.push(String(v.Number) + (unit ? ' ' + unit : ''));
          }
        });
      }
      (sec.Section || []).forEach(walk);
    })(record && record.Section ? { Section: record.Section } : null);
    var seen = [];
    return found.filter(function (t) {
      var k = t.toLowerCase();
      if (!k || k.length > 160 || seen.indexOf(k) !== -1) return false;
      seen.push(k); return true;
    }).slice(0, 2);
  }

  var CAS_RE = /^\d{2,7}-\d{2}-\d$/;

  /* ------------------------------------------------------------------ toasts */
  function toast(msg, kind) {
    var box = $('#toasts');
    var t = el('div', 'toast' + (kind === 'err' ? ' err' : ''), esc(msg));
    box.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 3200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3600);
  }

  function setStatus(msg, kind, vars) {
    statusState = { key: msg || '', kind: kind || '', vars: vars || null };
    paintStatus();
  }

  /* 상태바에는 마지막 문구를 키로 보관해 두었다가 언어가 바뀌면 그 자리에서 다시 찍습니다. */
  function paintStatus() {
    var s = $('#searchStatus');
    if (!s) return;
    s.className = 'status' + (statusState.kind ? ' ' + statusState.kind : '');
    s.innerHTML = statusState.key ? T(statusState.key, statusState.vars) : '';
  }
  var statusState = { key: '', kind: '', vars: null };

  /* -------------------------------------------------------------- info panel */
  function statRow(k, v) {
    return '<div class="phys-row"><span class="k">' + esc(k) + '</span><span class="v' +
      (v ? '' : ' muted') + '">' + (v ? esc(v) : T('정보 없음')) + '</span></div>';
  }

  function num(v, digits) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    if (!isFinite(n)) return null;
    return digits === undefined ? String(n) : n.toFixed(digits).replace(/\.0+$/, '');
  }

  function prop(k, v, cls) {
    return '<div class="prop' + (cls ? ' ' + cls : '') + '"><span class="k">' + esc(k) + '</span><span class="v">' +
      (v === null || v === undefined || v === '' ? '<small>—</small>' : v) + '</span></div>';
  }

  function renderInfo(d) {
    state.current = d;
    var body = $('#infoBody');
    var head = $('#infoSource');
    head.textContent = d.source === 'dict' ? T('내장 사전 + PubChem')
      : d.source === 'canvas' ? T('캔버스 구조 → PubChem')
      : d.source === 'pubchem' ? T('PubChem 검색 결과') : '';

    var imgSrc = d.cid
      ? PUBCHEM + '/compound/cid/' + d.cid + '/PNG?image_size=500x500'
      : (d.svgDataUrl || '');
    var imgBg = d.cid ? '#f5f5f5' : '#ffffff';

    var html = '';
    html += '<div class="mol-preview" style="background:' + imgBg + '">' + (imgSrc
      ? '<img alt="' + esc(dispName(d) || 'structure') + ' ' + T('구조식') + '" src="' + esc(imgSrc) + '">'
      : '<span style="color:#94a3b8;font-size:12.5px">' + T('구조 이미지를 불러오지 못했습니다') + '</span>') + '</div>';

    html += '<div class="name-line"><h3>' + esc(dispName(d) || T('이름 없음')) + '</h3>';
    if (subName(d)) html += '<span class="en">' + esc(subName(d)) + '</span>';
    html += '</div>';

    var tags = '';
    (d.abbr || []).forEach(function (a) { tags += '<span class="tag abbr">' + esc(a) + '</span>'; });
    if (d.cas) tags += '<span class="tag cas">CAS ' + esc(d.cas) + '</span>';
    if (d.cid) tags += '<span class="tag">CID ' + esc(d.cid) + '</span>';
    if (tags) html += '<div class="tag-row">' + tags + '</div>';
    if (d.iupac && d.iupac.toLowerCase() !== String(d.en || '').toLowerCase()) {
      html += '<div class="iupac">IUPAC: ' + esc(d.iupac) + '</div>';
    }

    html += '<div class="props">';
    html += prop(T('분자식'), esc(d.formula || ''));
    html += prop(T('분자량'), d.mw ? esc(num(d.mw, 2)) + ' <small>g/mol</small>' : '');
    html += prop('XLogP', d.xlogp !== null && d.xlogp !== undefined ? esc(num(d.xlogp, 1)) + ' <small>' + T('계산값') + '</small>' : '');
    html += prop('TPSA', d.tpsa !== null && d.tpsa !== undefined ? esc(num(d.tpsa, 1)) + ' <small>Å²</small>' : '');
    html += prop(T('수소결합 공여체'), d.hbd !== null && d.hbd !== undefined ? esc(d.hbd) : '');
    html += prop(T('수소결합 수용체'), d.hba !== null && d.hba !== undefined ? esc(d.hba) : '');
    html += prop(T('회전 가능 결합'), d.rot !== null && d.rot !== undefined ? esc(d.rot) : '');
    html += prop(T('중원자 수'), d.heavy !== null && d.heavy !== undefined ? esc(d.heavy) : '');
    html += prop(T('전하'), d.charge !== null && d.charge !== undefined ? esc(d.charge) : '');
    html += prop(T('이성질체 키'), d.ik ? '<span style="font-family:var(--mono);font-size:10.5px">' + esc(d.ik) + '</span>' : '');
    html += '</div>';

    html += '<div class="section-title">' + T('실험적 물성') + ' <span class="hint" id="physHint">PubChem PUG View</span></div>';
    html += '<div class="phys" id="physBody">' + (d.cid
      ? statRow(T('끓는점')) + statRow(T('녹는점')) + statRow(T('밀도')) + statRow(T('인화점')) + statRow(T('증기압'))
      : '<div class="phys-row"><span class="v muted">' + T('캔버스 구조가 PubChem에 등록되어 있지 않아 실험값이 없습니다.') + '</span></div>')
      + '</div>';

    if ((d.syn || []).length) {
      html += '<div class="section-title">' + T('동의어') + '</div><div class="syn">' +
        d.syn.slice(0, 8).map(function (s) { return '<span class="tag">' + esc(s) + '</span>'; }).join('') + '</div>';
    }

    html += '<div class="section-title">SMILES</div>';
    html += '<code style="display:block;font-family:var(--mono);font-size:11.5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;word-break:break-all">' +
      esc(d.smiles || '—') + '</code>';

    html += '<div class="actions">';
    if (d.cid) html += '<a class="btn sm link-btn" target="_blank" rel="noopener" href="https://pubchem.ncbi.nlm.nih.gov/compound/' + esc(d.cid) + '">' + T('PubChem에서 보기 ↗') + '</a>';
    if (d.smiles) html += '<button class="btn sm" data-act="to-editor">' + T('편집기에서 열기') + '</button>';
    if (d.smiles) html += '<button class="btn sm" data-act="copy-smiles">' + T('SMILES 복사') + '</button>';
    html += '</div>';

    body.innerHTML = html;

    if (d.cid) loadPhysical(d.cid, d.seq);
  }

  function onInfoClick(ev) {
    var b = ev.target.closest('[data-act]');
    if (!b) return;
    var a = b.getAttribute('data-act');
    if (a === 'to-editor' && state.current && state.current.smiles) {
      openInEditor(state.current.smiles);
    } else if (a === 'copy-smiles' && state.current) {
      copyText(state.current.smiles, T('SMILES를 복사했습니다'));
    }
  }

  function loadPhysical(cid, seq) {
    var render = function (rows) {
      var box = $('#physBody');
      if (!box) return;
      box.innerHTML = rows.map(function (r) { return statRow(r[0], r[1]); }).join('');
    };
    if (physCache[cid]) return render(physCache[cid]);

    var heads = ['Boiling Point', 'Melting Point', 'Density', 'Flash Point', 'Vapor Pressure'];
    var labels = [T('끓는점'), T('녹는점'), T('밀도'), T('인화점'), T('증기압')];
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 15000);

    Promise.all(heads.map(function (h) {
      return pugView(cid, h, ctl.signal).catch(function () { return []; });
    })).then(function (res) {
      clearTimeout(timer);
      var rows = res.map(function (vals, i) {
        return [labels[i], vals && vals.length ? vals.join(' / ') : ''];
      });
      physCache[cid] = rows;
      if (seq !== state.seq) return;
      render(rows);
    }).catch(function () { clearTimeout(timer); });
  }

  /* --------------------------------------------------------------- lookup UI */
  function showCandidates(list) {
    var box = $('#candidates');
    if (!list || list.length < 2) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    box.innerHTML = '<span class="chips" style="margin:0"><span class="label">' + T('후보') + '</span>' +
      list.map(function (e, i) {
        return '<button class="chip" data-idx="' + i + '">' + esc(dispName({ ko: e.ko, en: (e.en && e.en[0]) || '' })) +
          (e.abbr && e.abbr.length ? ' (' + esc(e.abbr[0]) + ')' : '') + '</button>';
      }).join('') + '</span>';
    box.querySelectorAll('[data-idx]').forEach(function (b) {
      b.addEventListener('click', function () {
        applyDictEntry(list[Number(b.getAttribute('data-idx'))]);
        box.classList.add('hidden');
      });
    });
  }

  function entryToInfo(e, source) {
    return {
      source: source || 'dict', cid: e.cid, ko: e.ko,
      en: (e.en && e.en[0]) || '', abbr: e.abbr || [], cas: e.cas,
      iupac: e.iupac, formula: e.formula, mw: e.mw, xlogp: e.xlogp, tpsa: e.tpsa,
      hbd: e.hbd, hba: e.hba, rot: e.rot, charge: e.charge, heavy: e.heavy,
      ik: e.ik, smiles: e.smiles, syn: e.syn || [], seq: ++state.seq
    };
  }

  function applyDictEntry(e) {
    var d = entryToInfo(e, 'dict');
    renderInfo(d);
    setStatus('내장 사전에서 찾았습니다 · {name}', 'ok', { name: esc(dispName(d)) +
      (e.abbr && e.abbr.length ? ' (' + esc(e.abbr[0]) + ')' : '') });
    if (state.editorReady && e.smiles) setMoleculeSafe(e.smiles);
    else if (e.smiles) state.pendingSmiles = e.smiles;
    updatePlaceholderNote();
  }

  function propsToInfo(cid, p, syns, source, fallbackName) {
    var entry = byCid[cid];
    var smiles = p.SMILES || p.CanonicalSMILES || (entry && entry.smiles) || '';
    var cas = entry && entry.cas ? entry.cas : (syns || []).filter(function (s) { return CAS_RE.test(s); })[0] || null;
    var syn = (syns || []).filter(function (s) {
      return s.length <= 60 && /[A-Za-z]/.test(s) && !CAS_RE.test(s);
    }).slice(0, 8);
    return {
      source: source, cid: cid,
      ko: entry ? entry.ko : (fallbackName || p.IUPACName || ''),
      en: entry ? ((entry.en && entry.en[0]) || '') : (fallbackName || p.IUPACName || ''),
      abbr: entry ? (entry.abbr || []) : [],
      cas: cas, iupac: p.IUPACName, formula: p.MolecularFormula,
      mw: p.MolecularWeight, xlogp: p.XLogP, tpsa: p.TPSA,
      hbd: p.HBondDonorCount, hba: p.HBondAcceptorCount, rot: p.RotatableBondCount,
      charge: p.Charge, heavy: p.HeavyAtomCount, ik: p.InChIKey, smiles: smiles,
      syn: syn, seq: ++state.seq
    };
  }

  function search(raw) {
    var q = String(raw || '').trim();
    if (!q) { setStatus('검색어를 입력해 주세요.', 'err'); return; }

    setStatus('🔎 "{q}" 검색 중…', '', { q: esc(q) });
    showCandidates([]);

    var hit = dictSearch(q);
    if (hit.exact && hit.entries.length === 1) {
      applyDictEntry(hit.entries[0]);
      return;
    }
    if (hit.exact && hit.entries.length > 1) {
      applyDictEntry(hit.entries[0]);
      showCandidates(hit.entries);
      setStatus('"{q}"에 해당하는 화합물이 {n}개 있습니다. 후보를 선택해 주세요.', 'ok', { q: esc(q), n: hit.entries.length });
      return;
    }
    if (!hit.exact && hit.entries.length) {
      showCandidates(hit.entries);
      setStatus('사전에 정확히 일치하는 항목이 없습니다. 후보를 선택하거나 PubChem에서 찾는 중…');
    }

    var seq = ++state.seq;
    var signal = new AbortController().signal;

    pugCid('name', q, signal).then(function (cid) {
      if (cid) return { cid: cid, mode: 'name' };
      return pugCid('smiles', q, signal).then(function (c2) {
        return c2 ? { cid: c2, mode: 'smiles' } : null;
      });
    }).then(function (found) {
      if (!found) throw new Error('notfound');
      return Promise.all([
        pugProps(found.cid, signal),
        pugSynonyms(found.cid, signal).catch(function () { return []; })
      ]).then(function (res) {
        if (!res[0]) throw new Error('notfound');
        if (seq !== state.seq) return;
        var info = propsToInfo(found.cid, res[0], res[1], 'pubchem', q);
        renderInfo(info);
        setStatus('PubChem에서 찾았습니다 · {name} (CID {cid})', 'ok', { name: esc(dispName(info)), cid: found.cid });
        if (state.editorReady && info.smiles) setMoleculeSafe(info.smiles);
        else if (info.smiles) state.pendingSmiles = info.smiles;
        updatePlaceholderNote();
      });
    }).catch(function (err) {
      if (seq !== state.seq) return;
      var netErr = err && (err.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed/i.test(err.message || ''));
      if (netErr) {
        setStatus('PubChem 서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.', 'err');
        return;
      }
      if (hit.entries.length) {
        setStatus('PubChem에서 "{q}"을(를) 찾지 못했습니다. 위 후보 중에서 선택해 주세요.', 'err', { q: esc(q) });
      } else if (/^[가-힣]/.test(q)) {
        setStatus('"{q}"은(는) 내장 사전에 없는 이름입니다. 영어 이름·약어·CAS 번호나 SMILES로 검색해 보세요.', 'err', { q: esc(q) });
      } else {
        setStatus('"{q}"에 해당하는 화합물을 찾지 못했습니다. 이름·약어·CAS·SMILES를 확인해 주세요.', 'err', { q: esc(q) });
      }
    });
  }

  /* ================================================================ 에디터 연동 */
  function iframeEl() { return $('#editorHost iframe'); }

  /* iframe 안의 브리지(ketcher/bridge.js) */
  function chem() {
    var f = iframeEl();
    if (!f) return null;
    try { return f.contentWindow.__chem || null; } catch (e) { return null; }
  }

  function ketcherApi() { return state.ketcher; }

  /* 화면에 보이는 그대로의 구조 SVG — Ketcher iframe 안에서 캔버스를 그대로 떠 옵니다.
   * (Ketcher generateImage 는 Indigo 로 다시 그려 표기·비율이 달라집니다) */
  function canvasSvgText() {
    var c = chem();
    if (!c || typeof c.exportSvg !== 'function') return '';
    try { return c.exportSvg() || ''; } catch (e) { return ''; }
  }

  function canvasSvgBlob() {
    var text = canvasSvgText();
    return text ? new Blob([text], { type: 'image/svg+xml' }) : null;
  }

  function spaced(minGap) {
    var last = 0;
    return function (fn) {
      var wait = Math.max(0, last + (minGap || 120) - Date.now());
      last = Date.now() + wait;
      return new Promise(function (res) { setTimeout(res, wait); }).then(fn);
    };
  }
  var gate = spaced(140);

  function getSmiles() {
    var k = state.ketcher, tries = 4;
    function attempt() {
      return gate(function () { return k.getSmiles(); }).then(function (r) {
        var bad = !r || /V2000|V3000/.test(String(r));
        if (bad && --tries > 0) return attempt();
        return bad ? '' : String(r);
      });
    }
    return attempt();
  }
  function getMol(v3000) {
    var k = state.ketcher, tries = 4;
    function attempt() {
      return gate(function () { return k.getMolfile(v3000 ? 'v3000' : 'v2000'); }).then(function (r) {
        var ok = r && (/V2000/.test(String(r)) || (v3000 && /V3000/.test(String(r))));
        if (!ok && --tries > 0) return attempt();
        return ok ? String(r) : '';
      });
    }
    return attempt();
  }

  function waitForKetcher(iframe, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now();
      var crossOrigin = false;
      (function tick() {
        var k = null;
        try { k = iframe.contentWindow && iframe.contentWindow.ketcher; }
        catch (e) { crossOrigin = true; }
        if (k && typeof k.getSmiles === 'function') {
          var br = null;
          try { br = iframe.contentWindow.__chem; } catch (e2) { br = null; }
          if (br && br.ready) return resolve(k);
        }
        if (crossOrigin) return reject(new Error('cross-origin'));
        if (Date.now() - t0 > (timeoutMs || 90000)) return reject(new Error('timeout'));
        setTimeout(tick, 200);
      })();
    });
  }

  var editorStateLabel = { key: '편집기 준비 중…', kind: 'idle' };
  function setEditorState(text, kind) {
    editorStateLabel = { key: text, kind: kind || '' };
    paintEditorState();
  }
  function paintEditorState() {
    var node = $('#editorState');
    if (!node) return;
    node.textContent = T(editorStateLabel.key);
    node.className = 'editor-state' + (editorStateLabel.kind ? ' ' + editorStateLabel.kind : '');
  }

  function showEditorLoading() {
    var host = $('#editorHost');
    host.innerHTML = '';
    var ph = el('div', 'placeholder');
    ph.innerHTML = '<div class="ph-icon">⚗️</div><h3>' + T('구조 편집기를 불러오는 중…') + '</h3>' +
      '<p>' + T('최초 1회는 내려받는 데 시간이 걸릴 수 있습니다 (약 9MB).') + '</p>' +
      '<div class="skeleton" style="width:200px"></div>';
    host.appendChild(ph);
    setEditorState('불러오는 중…', 'busy');
  }

  function showEditorError(msg) {
    var host = $('#editorHost');
    host.innerHTML = '';
    var ph = el('div', 'placeholder');
    ph.innerHTML = '<div class="ph-icon">⚠️</div><h3>' + T('편집기를 열지 못했습니다') + '</h3><p>' + esc(T(msg)) + '</p>' +
      '<button class="btn primary" id="btnRetryEditor">' + T('다시 시도') + '</button>';
    host.appendChild(ph);
    setEditorState('열기 실패', 'idle');
    $('#btnRetryEditor').addEventListener('click', function () { loadEditor(true); });
  }

  /* ACS 흑백 스타일 + 말단 CH3 숨김 + 기본 도구 = 단일 결합 */
  function legacySetSettings(k) {
    return (typeof k.setSettings === 'function')
      ? Promise.resolve(k.setSettings(ACS_SETTINGS)).catch(function () { return null; })
      : Promise.resolve(null);
  }

  function applyStyle(k) {
    var ss = k.settingsService;
    var chain = Promise.resolve();
    if (ss && typeof ss.loadPreset === 'function') {
      chain = Promise.resolve(ss.loadPreset('acs')).catch(function () { return legacySetSettings(k); });
    } else {
      chain = legacySetSettings(k);
    }
    return chain.then(function () {
      if (ss && typeof ss.updateSettings === 'function') {
        return Promise.resolve(ss.updateSettings({
          aromaticCircle: true,        /* 방향족 고리는 ChemDraw처럼 고리 안 원(○) 표기 */
          showHydrogenLabels: 'Hetero', /* 말단 탄소 CH3 라벨 숨김 (골격선) */
          carbonExplicitly: false
        })).catch(function () { return null; });
      }
      return null;
    });
  }

  function setZoom(k, z) {
    state.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    try {
      if (k.editor && typeof k.editor.zoom === 'function') k.editor.zoom(state.zoom);
      else if (typeof k.setZoom === 'function') k.setZoom(state.zoom);
    } catch (e) { /* 줌 실패는 그리기 기능에 영향 없음 */ }
  }

  /* addFragment 뒤 Ketcher가 화면 배율·스크롤을 다시 잡는 경우가 있어 원래 배율로 되돌립니다. */
  function restoreView(k) {
    if (!k) return;
    setZoom(k, state.zoom);
    try { if (k.editor && typeof k.editor.centerStruct === 'function') k.editor.centerStruct(); } catch (e) {}
  }

  function loadEditor(force) {
    if (state.editorReady) return Promise.resolve(state.ketcher);
    if (state.editorLoading && !force) return state._editorPromise;
    state.editorLoading = true;
    showEditorLoading();

    var iframe = document.createElement('iframe');
    iframe.src = KETCHER_SRC;
    iframe.title = T('화학구조 편집기');
    iframe.setAttribute('allow', 'clipboard-write; clipboard-read');
    var host = $('#editorHost');
    host.innerHTML = '';
    host.appendChild(iframe);

    state._editorPromise = waitForKetcher(iframe).then(function (k) {
      state.ketcher = k;
      state.editorReady = true;
      state.editorLoading = false;
      attachEditorKeys(iframe);
      try { k.editor.subscribe('change', function () { onCanvasChange(); }); } catch (e) { /* 수동 조회 버튼이 있음 */ }
      return applyStyle(k).then(function () {
        var br = chem();
        if (br) br.bond('single');
        setZoom(k, EDITOR_ZOOM);
        setEditorState('사용 가능', '');
        syncBridgeLang();
        var pending = state.pendingSmiles || (state.current && state.current.smiles);
        if (pending) return setMoleculeSafe(pending).then(function () { return k; });
        return k;
      });
    }).catch(function (err) {
      state.editorLoading = false;
      state.editorError = err;
      var msg = err && err.message === 'cross-origin'
        ? '로컬 파일(file://)로 열어서 브라우저가 편집기 연동을 차단했습니다. GitHub Pages 같은 웹서버 주소로 열어 주세요.'
        : '네트워크 상태를 확인한 뒤 다시 시도해 주세요. (Ketcher 파일이 chem-editor/ketcher/ 폴더에 있어야 합니다)';
      showEditorError(msg);
      throw err;
    });
    return state._editorPromise;
  }

  function updatePlaceholderNote() {
    var note = $('#phNote');
    if (!note) return;
    if (state.current && state.current.smiles) {
      note.innerHTML = T('검색한 <b>{name}</b> 구조가 편집기에 그대로 열립니다 · 최초 1회 약 9MB',
        { name: esc(dispName(state.current)) });
    } else {
      note.textContent = T('최초 1회 약 9MB 내려받습니다 · 검색과 물성 조회는 지금 바로 사용할 수 있습니다');
    }
  }

  var debounceTimer = null;
  function onCanvasChange() {
    if (!state.editorReady) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(canvasLookup, 1400);
  }

  var molCache = Object.create(null);

  function canvasLookup() {
    if (!state.editorReady || Date.now() < state.suppressUntil) return;
    var k = state.ketcher;
    getSmiles().then(function (smiles) {
      if (!smiles || !smiles.trim()) {
        state.lastSmilesQueried = '';
        renderEmpty('캔버스가 비어 있습니다. 구조를 그리면 물성이 자동으로 표시됩니다.');
        return;
      }
      if (smiles === state.lastSmilesQueried) return;
      state.lastSmilesQueried = smiles;

      if (molCache[smiles]) { renderInfo(Object.assign({}, molCache[smiles], { seq: ++state.seq })); return; }

      var seq = ++state.seq;
      setStatus('캔버스 구조를 PubChem에서 조회하는 중…');
      var signal = new AbortController().signal;

      var local = (typeof k.calculate === 'function')
        ? k.calculate().then(function (c) {
          return {
            formula: c && c.gross ? c.gross.replace(/\s+/g, '') : null,
            mw: c && c['molecular-weight'] ? Number(c['molecular-weight']) : null
          };
        }).catch(function () { return {}; })
        : Promise.resolve({});

      Promise.all([pugCid('smiles', smiles, signal).catch(function () { return null; }), local])
        .then(function (res) {
          var cid = res[0], loc = res[1] || {};
          if (!cid) {
            if (seq !== state.seq) return;
            var d0 = {
              source: 'canvas', cid: null, ko: T('캔버스 구조'), en: T('캔버스 구조'), abbr: [], cas: null, iupac: '',
              formula: loc.formula, mw: loc.mw, xlogp: null, tpsa: null, hbd: null, hba: null,
              rot: null, charge: null, heavy: null, ik: '', smiles: smiles, syn: [], seq: seq
            };
            molCache[smiles] = d0;
            renderInfo(d0);
            setStatus('이 구조는 PubChem 데이터베이스에 없습니다. 계산된 분자식·분자량만 표시합니다.', 'err');
            return;
          }
          return Promise.all([pugProps(cid, signal), pugSynonyms(cid, signal).catch(function () { return []; })])
            .then(function (r2) {
              if (!r2[0] || seq !== state.seq) return;
              var info = propsToInfo(cid, r2[0], r2[1], 'canvas', T('캔버스 구조'));
              if (!info.formula && loc.formula) info.formula = loc.formula;
              if (!info.mw && loc.mw) info.mw = loc.mw;
              molCache[smiles] = info;
              renderInfo(info);
              setStatus('캔버스 구조 확인 · {name} (CID {cid})', 'ok', { name: esc(dispName(info)), cid: cid });
            });
        }).catch(function () {
          if (seq !== state.seq) return;
          setStatus('PubChem 조회에 실패했습니다. 인터넷 연결을 확인해 주세요.', 'err');
        });
    }).catch(function () { /* 편집기 준비 전 */ });
  }

  function renderEmpty(key) {
    state.current = null;
    state.emptyKey = key;
    $('#infoSource').textContent = '';
    $('#infoBody').innerHTML = '<div class="empty"><span class="big">🔍</span>' + T(key) + '</div>';
  }

  function setMoleculeSafe(struct) {
    var k = state.ketcher;
    if (!k) { state.pendingSmiles = struct; return Promise.resolve(); }
    state.suppressUntil = Date.now() + 3000;
    return k.setMolecule(struct).then(function () {
      try { k.editor.clearHistory(); } catch (e) {}
      setZoom(k, state.zoom);
      state.suppressUntil = Date.now() + 2000;
      return getSmiles().then(function (s) { state.lastSmilesQueried = s || ''; });
    }).catch(function (e) {
      toast(T('구조를 캔버스에 넣지 못했습니다: {msg}', { msg: (e && e.message ? e.message : e) }), 'err');
    });
  }

  function openInEditor(smiles) {
    state.pendingSmiles = smiles;
    if (state.editorReady) {
      setMoleculeSafe(smiles).then(function () { toast(T('캔버스에 구조를 불러왔습니다')); });
    } else {
      loadEditor().then(function () { toast(T('편집기를 열고 구조를 불러왔습니다')); }).catch(function () {});
    }
  }

  /* ------------------------------------------------------------- MOL 유틸 */
  function pad3(n) { return String(n).padStart(3, ' '); }

  /* 선택한 원자만 남긴 MOL(V2000) 만들기 — 선택 부분만 이미지로 복사할 때 사용
   * ordinals 는 MOL 파일의 원자 번호(1부터). Ketcher 원자 id 와는 다르므로
   * 반드시 atomOrdinals() 로 변환한 값을 넘깁니다. */
  function subMol(mol, ordinals) {
    var keep = Object.create(null);
    for (var i = 0; i < ordinals.length; i++) keep[ordinals[i]] = true;
    var lines = String(mol).split(/\r?\n/);
    var cIdx = 3;
    while (cIdx < lines.length && !/V2000|V3000/.test(lines[cIdx])) cIdx++;
    if (cIdx >= lines.length || /V3000/.test(lines[cIdx])) return mol;
    var na = parseInt(lines[cIdx].slice(0, 3), 10) || 0;
    var nb = parseInt(lines[cIdx].slice(3, 6), 10) || 0;
    var atoms = lines.slice(cIdx + 1, cIdx + 1 + na);
    var bonds = lines.slice(cIdx + 1 + na, cIdx + 1 + na + nb);
    var tail = lines.slice(cIdx + 1 + na + nb);

    var map = Object.create(null), outAtoms = [];
    for (var a = 1; a <= na; a++) {
      if (keep[a]) { map[a] = outAtoms.length + 1; outAtoms.push(atoms[a - 1]); }
    }
    if (!outAtoms.length) return '';

    var outBonds = [];
    bonds.forEach(function (l) {
      var b = parseInt(l.slice(0, 3), 10), e = parseInt(l.slice(3, 6), 10);
      if (map[b] && map[e]) outBonds.push(pad3(map[b]) + pad3(map[e]) + l.slice(6));
    });

    var props = [];
    tail.forEach(function (l) {
      var m = l.match(/^M  (CHG|ISO|RAD)(.*)$/);
      if (m) {
        var nums = m[2].trim().split(/\s+/).map(Number);
        var n = nums[0] || 0, kept = [];
        for (var p = 0; p < n; p++) {
          var ai = nums[1 + p * 2], val = nums[2 + p * 2];
          if (map[ai]) kept.push(pad3(map[ai]) + pad3(val));
        }
        if (kept.length) props.push('M  ' + m[1] + pad3(kept.length) + kept.join(''));
        return;
      }
      if (/^M  (STY|SAL|SMT|SBL|APO|ALS|SUB|UNS|RBC|SPL|SDI|SDD|SCD|SED|SST|SAP|SGH|SGP|RGP|CLS|RAS|REG|LOG|LIN|LIN1|LIN2|EXT)/.test(l)) return;
      if (/^M  (END|OFF)\b/.test(l) || !l.trim()) return;
      props.push(l);
    });

    var head = lines.slice(0, cIdx);
    var counts = pad3(outAtoms.length) + pad3(outBonds.length) + '  0  0  0  0  0  0  0  0999 V2000';
    return head.concat([counts], outAtoms, outBonds, props, ['M  END', '']).join('\n');
  }

  /* MOL 좌표를 살짝 이동 — 붙여넣기 오프셋 */
  function shiftMol(mol, dx, dy) {
    var lines = String(mol).split(/\r?\n/);
    var cIdx = 3;
    while (cIdx < lines.length && !/V2000|V3000/.test(lines[cIdx])) cIdx++;
    if (cIdx >= lines.length || /V3000/.test(lines[cIdx])) return mol;
    var na = parseInt(lines[cIdx].slice(0, 3), 10) || 0;
    for (var i = cIdx + 1; i <= cIdx + na && i < lines.length; i++) {
      var l = lines[i];
      var x = parseFloat(l.slice(0, 10)), y = parseFloat(l.slice(10, 20));
      if (!isFinite(x) || !isFinite(y)) continue;
      lines[i] = (x + dx).toFixed(4).padStart(10) + (y + dy).toFixed(4).padStart(10) + l.slice(20);
    }
    return lines.join('\n');
  }

  function selectionIds(k) {
    var out = [], seen = Object.create(null);
    function push(id) {
      if (id === undefined || id === null || seen[id]) return;
      seen[id] = true;
      out.push(id);
    }
    try {
      var sel = k.editor.selection();
      if (!sel) return null;
      toArray(sel.atoms).forEach(push);
      if (sel.bonds) {
        var st = k.editor.struct();
        toArray(sel.bonds).forEach(function (bid) {
          var b = st.bonds.get(bid);
          if (!b) return;
          push(b.begin);
          push(b.end);
        });
      }
    } catch (e) { return null; }
    return out;
  }

  function toArray(a) {
    if (!a) return [];
    try {
      if (Array.isArray(a)) return a.slice();
      if (typeof a.keys === 'function') return Array.prototype.slice.call(a.keys());
    } catch (e) {}
    return [];
  }

  /* Ketcher 원자 id → MOL 원자 번호(1부터).
   * id 는 원자를 지우고 다시 그리면 0,1,2… 순서를 벗어나므로(16,17,34…)
   * 반드시 struct 순서로 매핑해야 선택한 원자와 그림이 일치합니다. */
  function atomOrdinals(k) {
    var map = Object.create(null), n = 0;
    try {
      k.editor.struct().atoms.forEach(function (a, id) { map[id] = ++n; });
    } catch (e) {}
    return map;
  }

  function atomIds(k) {
    var out = [];
    try { k.editor.struct().atoms.forEach(function (a, id) { out.push(id); }); } catch (e) {}
    return out;
  }

  /* --------------------------------------------------------------- clipboard */
  async function copyStructureImage() {
    var k = ketcherApi();
    if (!k) { toast(T('먼저 구조 편집기를 열어 주세요'), 'err'); return false; }
    var ids = selectionIds(k);
    var partial = !!(ids && ids.length);
    var mol = await getMol(false);
    if (!mol) { toast(T('복사할 구조가 없습니다. 먼저 구조를 그려 주세요.'), 'err'); return false; }
    if (partial) {
      var ord = atomOrdinals(k);
      var picked = ids.map(function (id) { return ord[id]; }).filter(function (n) { return !!n; });
      var sub = picked.length ? subMol(mol, picked) : '';
      if (sub) mol = sub;
    }
    var smiles = '';
    try { smiles = await getSmiles(); } catch (e) {}
    state.clip = { mol: mol, smiles: smiles, partial: partial, at: Date.now() };

    var blob = await structurePng(k, mol, partial);
    if (!blob) { toast(T('이미지를 만들지 못했습니다'), 'err'); return false; }
    state.lastPng = { size: blob.size, type: blob.type };

    var ok = await writeClipboardPng(blob);
    if (ok) {
      toast(partial
        ? T('선택한 부분을 그림으로 복사했습니다 — PPT에서 Ctrl+V')
        : T('구조 그림을 복사했습니다 — PPT에서 Ctrl+V'));
      return true;
    }
    download(blob, fileBase() + '.png');
    toast(T('브라우저가 클립보드 그림을 막아 PNG 파일로 저장했습니다. PPT에서 [삽입 > 그림]으로 넣어 주세요.'), 'err');
    return false;
  }

  /* 클립보드는 사용자 동작 직후에만 열리므로 준비된 PNG로 곧바로 씁니다. */
  async function writeClipboardPng(blob) {
    if (!(navigator.clipboard && typeof window.ClipboardItem === 'function')) return false;
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* PPT·워드 붙여넣기용 PNG
   * - 크기: Ketcher SVG의 원래 크기(1x)로 되돌립니다. 예전에는 3배로 키워
   *   PPT에 20인치 넘게 들어가 슬라이드를 넘쳤습니다(96dpi 기준).
   * - 배경: 흰색. 투명 배경은 어두운 슬라이드·다크 테마에서 구조식이 사라집니다.
   * - 품질: 3배로 그린 뒤 줄여(supersampling) 선을 매끄럽게 유지합니다.
   * - pHYs(300dpi): 인쇄·확대해도 크기가 어긋나지 않도록 DPI 정보를 넣습니다. */
  var CLIP_EXPORT_DPI = 300;
  var CLIP_MAX_SCALE = 1;
  var CLIP_SUPERSAMPLE = 3;
  var CLIP_MAX_SUPER_PX = 2600;

  async function structurePng(k, mol, partial) {
    /* 1순위: 화면과 똑같이 생긴 캔버스 SVG (ChemDraw 표기·비율 그대로).
     * 선택한 일부만 복사할 때는 캔버스에 다른 원자도 같이 있으므로 기존 경로를 씁니다. */
    var canvasSvg = partial ? null : canvasSvgBlob();
    if (canvasSvg) {
      var ready = await rasterizePng(canvasSvg);
      if (ready) return ready;
    }
    var svg = await gate(function () { return k.generateImage(mol, { outputFormat: 'svg' }); }).catch(function () { return null; });
    if (svg) {
      var png = await rasterizePng(svg);
      if (png) return png;
    }
    /* SVG 경로가 막히면 Ketcher 기본 PNG(흰 배경)로 */
    return gate(function () {
      return k.generateImage(mol, { outputFormat: 'png', backgroundColor: '255,255,255' });
    }).catch(function () { return null; });
  }

  function svgSize(text) {
    var wm = text.match(/<svg[^>]*?\swidth="([\d.]+)/);
    var hm = text.match(/<svg[^>]*?\sheight="([\d.]+)/);
    var vb = text.match(/viewBox="([\d.\-]+)[\s,]+([\d.\-]+)[\s,]+([\d.\-]+)[\s,]+([\d.\-]+)"/);
    var w = wm ? parseFloat(wm[1]) : 0;
    var h = hm ? parseFloat(hm[1]) : 0;
    if ((!w || !h) && vb) { w = parseFloat(vb[3]); h = parseFloat(vb[4]); }
    return (w > 0 && h > 0) ? { w: w, h: h } : null;
  }

  function rasterizePng(svgBlob) {
    return svgBlob.text().then(function (text) {
      var size = svgSize(text);
      if (!size) return null;
      var longest = Math.max(size.w, size.h);
      var ss = Math.max(1, Math.min(CLIP_SUPERSAMPLE, CLIP_MAX_SUPER_PX / longest));
      var scale = Math.min(CLIP_MAX_SCALE, ss);
      var url = URL.createObjectURL(svgBlob);
      return new Promise(function (res) {
        var img = new Image();
        img.onload = function () {
          try {
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(size.w * ss));
            c.height = Math.max(1, Math.round(size.h * ss));
            var g = c.getContext('2d');
            g.fillStyle = '#ffffff';
            g.fillRect(0, 0, c.width, c.height);
            g.imageSmoothingEnabled = true;
            g.imageSmoothingQuality = 'high';
            g.drawImage(img, 0, 0, c.width, c.height);

            var outW = Math.max(1, Math.round(size.w * scale));
            var outH = Math.max(1, Math.round(size.h * scale));
            var out = c;
            if (outW !== c.width || outH !== c.height) {
              out = document.createElement('canvas');
              out.width = outW;
              out.height = outH;
              var og = out.getContext('2d');
              og.fillStyle = '#ffffff';
              og.fillRect(0, 0, outW, outH);
              og.imageSmoothingEnabled = true;
              og.imageSmoothingQuality = 'high';
              og.drawImage(c, 0, 0, outW, outH);
            }
            out.toBlob(function (blob) {
              URL.revokeObjectURL(url);
              res(blob ? withDpi(blob, CLIP_EXPORT_DPI) : null);
            }, 'image/png');
          } catch (e) { URL.revokeObjectURL(url); res(null); }
        };
        img.onerror = function () { URL.revokeObjectURL(url); res(null); };
        img.src = url;
      });
    }).catch(function () { return null; });
  }

  /* PNG 해상도(pHYs) 청크 — 96dpi로 읽는 프로그램에서도 크기가 어긋나지 않게 기준을 남깁니다. */
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function withDpi(blob, dpi) {
    return blob.arrayBuffer().then(function (buf) {
      var src = new Uint8Array(buf);
      if (src.length < 33) return blob;
      var ppm = Math.round(dpi / 0.0254);
      var chunk = new Uint8Array(21);
      var dv = new DataView(chunk.buffer);
      dv.setUint32(0, 9);
      chunk[4] = 0x70; chunk[5] = 0x48; chunk[6] = 0x59; chunk[7] = 0x73; /* pHYs */
      dv.setUint32(8, ppm);
      dv.setUint32(12, ppm);
      chunk[16] = 1;
      dv.setUint32(17, crc32(chunk.subarray(4, 17)));
      var out = new Uint8Array(src.length + chunk.length);
      out.set(src.subarray(0, 33), 0);
      out.set(chunk, 33);
      out.set(src.subarray(33), 33 + chunk.length);
      return new Blob([out], { type: 'image/png' });
    }).catch(function () { return blob; });
  }

  async function pasteStructure() {
    var k = ketcherApi();
    if (!k || !state.clip || !state.clip.mol) return false;
    var before = atomIds(k);
    var existing = await getMol(false);
    var off = pasteOffset(state.clip.mol, existing);
    var mol = shiftMol(state.clip.mol, off.dx, off.dy);
    await gate(function () { return k.addFragment(mol); });
    restoreView(k);
    var after = atomIds(k);
    var set = Object.create(null);
    before.forEach(function (id) { set[id] = true; });
    var added = after.filter(function (id) { return !set[id]; });
    try {
      if (added.length) k.editor.selection({ atoms: added });
    } catch (e) {}
    toast(T('복사한 구조를 붙여넣었습니다 — 끌어서 위치를 옮기세요'));
    canvasLookup();
    return true;
  }

  /* 붙여넣은 구조가 기존 구조와 포개지지 않도록 오른쪽(또는 아랭 줄) 빈 자리를 찾습니다. */
  function pasteOffset(clipMol, existingMol) {
    var cb = bboxMol(clipMol);
    var eb = existingMol ? bboxMol(existingMol) : null;
    var gap = 1.4;                       /* 결합 길이의 1.4배만큼 띄웁니다 */
    if (!cb || !eb) return { dx: gap, dy: 0 };
    if (eb.maxX - eb.minX > 14) {         /* 이미 가로로 넓으면 아래 줄로 내림 */
      return { dx: 0, dy: (eb.minY - gap) - cb.maxY };
    }
    return { dx: (eb.maxX + gap) - cb.minX, dy: eb.maxY - cb.maxY };
  }

  function bboxMol(mol) {
    var lines = String(mol || '').split(/\r?\n/);
    var cIdx = 3;
    while (cIdx < lines.length && !/V2000|V3000/.test(lines[cIdx])) cIdx++;
    if (cIdx >= lines.length) return null;
    var na = parseInt(lines[cIdx].slice(0, 3), 10) || 0;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = cIdx + 1; i <= cIdx + na && i < lines.length; i++) {
      var x = parseFloat(lines[i].slice(0, 10));
      var y = parseFloat(lines[i].slice(10, 20));
      if (!isFinite(x) || !isFinite(y)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (minX === Infinity) return null;
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function isEditableTarget(t) {
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable === true) {
      /* Ketcher 는 붙여넣기용 숨은 textarea(cliparea, 0x0)를 쓰므로 편집 필드로 보지 않습니다 */
      if (t.classList && t.classList.contains('cliparea')) return false;
      var r = t.getBoundingClientRect ? t.getBoundingClientRect() : null;
      if (r && r.width === 0 && r.height === 0) return false;
      return true;
    }
    return false;
  }

  function hasTextSelection() {
    try {
      var s = window.getSelection();
      if (s && String(s).trim()) return true;
    } catch (e) {}
    return false;
  }

  function attachEditorKeys(iframe) {
    var doc = null;
    try { doc = iframe.contentDocument; } catch (e) { doc = null; }
    if (!doc) return;
    if (doc.__chemKeysBound) return;
    doc.__chemKeysBound = true;
    doc.addEventListener('keydown', function (e) { globalKey(e); }, true);
  }

  function globalKey(e) {
    var mod = e.ctrlKey || e.metaKey;
    if (!mod || e.altKey) return;
    var key = String(e.key || '').toLowerCase();
    if (key !== 'c' && key !== 'v') return;
    if (isEditableTarget(e.target) || hasTextSelection()) return;
    if (!state.editorReady) return;
    if (key === 'c') {
      e.preventDefault(); e.stopPropagation();
      copyStructureImage();
      return;
    }
    if (state.clip && state.clip.mol) {
      e.preventDefault(); e.stopPropagation();
      pasteStructure();
    }
    /* 내부 클립보드가 없으면 Ketcher 기본 붙여넣기(SMILES 등)에 맡깁니다 */
  }

  /* ------------------------------------------------------------------ exports */
  function copyText(text, okMsg) {
    if (!text) { toast(T('복사할 내용이 없습니다'), 'err'); return; }
    var done = function () { toast(okMsg || T('복사했습니다')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast(T('복사에 실패했습니다'), 'err'); }
      document.body.removeChild(ta);
    }
  }

  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function fileBase() {
    var n = (state.current && (dispName(state.current))) || 'structure';
    return String(n).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'structure';
  }

  function needEditor() {
    if (state.editorReady) return true;
    toast(T('먼저 구조 편집기를 열어 주세요'), 'err');
    return false;
  }

  function exportImage(fmt) {
    if (!needEditor()) return;
    var k = state.ketcher;
    var canvasSvg = canvasSvgBlob();
    if (canvasSvg) {
      var ready = fmt === 'svg' ? Promise.resolve(canvasSvg) : rasterizePng(canvasSvg);
      ready.then(function (blob) {
        if (!blob || !blob.size) throw new Error(T('빈 이미지'));
        download(blob, fileBase() + '.' + fmt);
        toast(T('{fmt} 이미지를 저장했습니다', { fmt: fmt.toUpperCase() }));
      }).catch(function () { exportImageIndigo(k, fmt); });
      return;
    }
    exportImageIndigo(k, fmt);
  }

  /* 캔버스 SVG 를 못 얻었을 때만 쓰는 예비 경로 (Ketcher 기본 생성기) */
  function exportImageIndigo(k, fmt) {
    getMol(false).then(function (mol) {
      if (!mol) throw new Error(T('구조를 읽지 못했습니다'));
      return gate(function () { return k.generateImage(mol, { outputFormat: fmt, backgroundColor: '255,255,255' }); });
    }).then(function (blob) {
      if (!blob || !blob.size) throw new Error(T('빈 이미지'));
      download(blob, fileBase() + '.' + fmt);
      toast(T('{fmt} 이미지를 저장했습니다', { fmt: fmt.toUpperCase() }));
    }).catch(function (e) {
      toast(T('이미지 저장 실패: {msg}', { msg: (e && e.message ? e.message : e) }), 'err');
    });
  }

  /* ------------------------------------------------------------------ modal */
  function openImport() {
    var back = el('div', 'modal-back');
    back.innerHTML =
      '<div class="modal"><div class="modal-head"><h3>' + T('구조 불러오기 (SMILES / MOL)') + '</h3>' +
      '<button class="btn sm ghost" data-close>✕</button></div>' +
      '<div class="modal-body">' +
      '<p style="margin:0 0 8px;font-size:12.5px;color:#64748b">' + T('SMILES 문자열이나 MOL/SDF 파일 내용을 붙여넣으세요. ') +
      '<label class="file-btn">' + T('파일 선택') + '<input type="file" id="molFile" accept=".mol,.sdf,.smi,.txt" class="hidden"></label></p>' +
      '<textarea id="importText" placeholder="' + esc(T('예) CC(=O)Oc1ccccc1C(=O)O  또는  MOL 파일 전문')) + '"></textarea>' +
      '</div><div class="modal-foot"><button class="btn" data-close>' + T('취소') + '</button>' +
      '<button class="btn primary" id="btnApplyImport">' + T('캔버스에 넣기') + '</button></div></div>';
    document.body.appendChild(back);
    var ta = $('#importText', back);
    ta.focus();
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.hasAttribute('data-close') || e.target.closest('[data-close]')) back.remove();
    });
    $('#molFile', back).addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () { ta.value = String(reader.result || ''); };
      reader.readAsText(f);
    });
    $('#btnApplyImport', back).addEventListener('click', function () {
      var txt = ta.value.trim();
      if (!txt) { toast(T('내용을 입력해 주세요'), 'err'); return; }
      if (!needEditor()) { back.remove(); return; }
      var isMol = /V2000|V3000/.test(txt) || (/\n\s*\n/.test(txt) && txt.split('\n').length > 4);
      setMoleculeSafe(txt).then(function () {
        toast(isMol ? T('MOL 파일을 불러왔습니다') : T('SMILES를 불러왔습니다'));
        back.remove();
        setTimeout(canvasLookup, 600);
      });
    });
  }

  /* ------------------------------------------------------------------ 팔레트 */
  function markActive(selector) {
    $$('.tb.active, .pal-btn.active, .mob-tab.active').forEach(function (b) { b.classList.remove('active'); });
    var b = selector ? document.querySelector(selector) : null;
    if (b) b.classList.add('active');
  }

  function whenReady(fn) {
    if (state.editorReady) { try { fn(); } catch (e) {} return; }
    loadEditor().then(function () { setTimeout(function () { try { fn(); } catch (e) {} }, 350); }).catch(function () {});
  }

  /* n각 고리 팝업 */
  function toggleRingMenu(open) {
    var m = $('#ringMenu'), b = $('#ringMenuBtn');
    if (!m || !b) return;
    var show = (open === undefined) ? m.classList.contains('hidden') : !!open;
    m.classList.toggle('hidden', !show);
    b.classList.toggle('active', show);
    b.setAttribute('aria-expanded', show ? 'true' : 'false');
  }

  /* ---------------------------------------------- 직접 입력: 라벨 · 치환기
   * 원소 기호는 그 원자로, 나머지 문자열은 탄소에 붙은 약어(Ketcher alias)로 놓습니다.
   */
  var ELEMENTS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn ' +
    'Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd ' +
    'Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th ' +
    'Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' ');

  var ELEMENTS_SET = Object.create(null);
  ELEMENTS.forEach(function (s) { ELEMENTS_SET[s] = true; });

  var LABEL_PICKS = ['Si', 'CF3', 'COOH', 'OMe', 'tBu', 'NH2', 'NO2', 'CN', 'OEt', 'Ph', 'Ac', 'Boc'];

  function ketForLabel(label, pos) {
    var at = [pos ? pos.x : 0, pos ? pos.y : 0, 0];
    var atom = ELEMENTS_SET[label]
      ? { label: label, location: at }
      : { label: 'C', alias: label, location: at };
    return JSON.stringify({
      root: { nodes: [{ $ref: 'mol0' }] },
      mol0: { type: 'molecule', atoms: [atom], bonds: [] }
    });
  }

  /* 현재 구조의 좌표 범위 — 라벨을 구조 옆에 바로 놓기 위해 사용 */
  function structBounds(k) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, n = 0;
    try {
      k.editor.struct().atoms.forEach(function (a) {
        var p = a && a.pp;
        if (!p || !isFinite(p.x) || !isFinite(p.y)) return;
        n++;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      });
    } catch (e) { n = 0; }
    return n ? { minX: minX, minY: minY, maxX: maxX, maxY: maxY } : null;
  }

  function placeLabel(label) {
    var k = state.ketcher;
    if (!k) return Promise.resolve(false);

    /* 구조가 이미 있으면 편집기 모델에 원자를 직접 하나 더합니다.
     * (addFragment/setMolecule 같은 변환 경로는 떨어진 원자를 멀찍이 배치하고 화면 배율까지 바꿔 버립니다.)
     */
    var made = false, pos = null;
    try {
      var st = k.editor.struct();
      var ids = atomIds(k);
      if (ids.length) {
        var b = structBounds(k);
        pos = b ? { x: b.maxX + 1.8, y: (b.minY + b.maxY) / 2 } : { x: 0, y: 0 };
        var AtomCtor = Object.getPrototypeOf(st.atoms.get(ids[0])).constructor;
        var atom = new AtomCtor(ELEMENTS_SET[label] ? { label: label } : { label: 'C', alias: label });
        var id = st.atoms.add(atom);
        try { st.atomSetPos(id, pos); } catch (e) { if (atom.pp) { atom.pp.x = pos.x; atom.pp.y = pos.y; } }
        k.editor.struct(st.clone());   /* 모델을 다시 그립니다 */
        made = true;
      }
    } catch (e) { made = false; }

    if (!made) {
      /* 빈 캔버스: 원자 하나짜리 구조를 넣으면 화면 가운데에 놓입니다 */
      return setMoleculeSafe(ketForLabel(label, { x: 0, y: 0 })).then(function () {
        return new Promise(function (res) { setTimeout(res, 350); });
      }).then(function () {
        selectAt({ x: 0, y: 0 }, label);
        toast(T('"{label}" 을(를) 캔버스에 놓았습니다 — 원자를 끌어 위치를 옮기세요', { label: label }));
        return true;
      }).catch(function (e) {
        toast(T('라벨을 놓지 못했습니다: {msg}', { msg: (e && e.message ? e.message : e) }), 'err');
        return false;
      });
    }

    var c = chem();
    if (c) c.tool('select');
    var target = pos;
    setTimeout(function () {
      selectAt(target);
      toast(T('"{label}" 을(를) 캔버스에 놓았습니다 — 원자를 끌어 위치를 옮기세요', { label: label }));
    }, 260);
    return Promise.resolve(true);
  }

  /* 놓은 원자를 선택 상태로 만들어 바로 끌 수 있게 합니다 */
  function selectAt(pos, label) {
    var k = state.ketcher;
    if (!k || !pos) return;
    var picked = [];
    try {
      k.editor.struct().atoms.forEach(function (a, id) {
        var p = a && a.pp;
        if (!p) return;
        if (Math.abs(p.x - pos.x) < 0.6 && Math.abs(p.y - pos.y) < 0.6) {
          if (label && a.alias && a.alias !== label && a.label !== label) return;
          picked.push(id);
        }
      });
      if (picked.length) k.editor.selection({ atoms: picked });
    } catch (e) { /* 선택 실패해도 배치는 됨 */ }
  }

  function openDirectInput() {
    var back = el('div', 'modal-back');
    back.innerHTML =
      '<div class="modal modal-narrow"><div class="modal-head"><h3>' + T('직접 입력 — 원자 라벨 · 치환기') + '</h3>' +
      '<button class="btn sm ghost" data-close>✕</button></div>' +
      '<div class="modal-body">' +
      '<p class="di-help">' + T('적고 싶은 라벨을 입력하세요. 원소 기호(<b>Si · Al · Li</b> …)는 그 원자로, 나머지(<b>CF3 · COOH · OMe</b> …)는 <b>치환기 약어</b>로 캔버스에 놓입니다.') + '</p>' +
      '<input id="diLabel" class="di-input" type="text" maxlength="12" autocomplete="off" ' +
      'placeholder="' + esc(T('예) Si   CF3   COOH   OMe   tBu   NO2')) + '" aria-label="' + esc(T('라벨')) + '">' +
      '<div class="di-chips" id="diChips">' + LABEL_PICKS.map(function (s) {
        return '<button type="button" class="chip" data-label="' + esc(s) + '">' + esc(s) + '</button>';
      }).join('') + '</div>' +
      '<div class="di-note">' + T('놓은 뒤에는 <b>선택</b> 도구로 끌어 옮기고, 결합 도구로 이어 그리면 됩니다.') + '</div>' +
      '</div><div class="modal-foot"><button class="btn" data-close>' + T('취소') + '</button>' +
      '<button class="btn primary" id="diPlace">' + T('캔버스에 놓기') + '</button></div></div>';
    document.body.appendChild(back);
    var input = $('#diLabel', back);
    input.focus();
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.hasAttribute('data-close') || e.target.closest('[data-close]')) back.remove();
    });
    $('#diChips', back).addEventListener('click', function (e) {
      var c = e.target.closest('[data-label]');
      if (!c) return;
      input.value = c.getAttribute('data-label');
      input.focus();
    });
    function submit() {
      var label = String(input.value || '').trim();
      if (!label) { toast(T('라벨을 입력해 주세요'), 'err'); input.focus(); return; }
      back.remove();
      if (!state.editorReady) {
        loadEditor().then(function () { placeLabel(label); }).catch(function () {});
        return;
      }
      placeLabel(label);
    }
    $('#diPlace', back).addEventListener('click', submit);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  }

  function paletteClick(e) {
    var btn = e.target.closest('.pal-btn, .tb, .ring-menu button');
    if (!btn) return;
    var tool = btn.getAttribute('data-tool');
    var bond = btn.getAttribute('data-bond');
    var ring = btn.getAttribute('data-ring');
    var atom = btn.getAttribute('data-atom');
    var act = btn.getAttribute('data-act');

    if (tool) {
      markActive('.pal-btn[data-tool="' + tool + '"], .tb[data-tool="' + tool + '"]');
      whenReady(function () { var c = chem(); if (c) c.tool(tool); });
      return;
    }
    if (bond) {
      state.bond = bond;
      markActive('.pal-btn[data-bond="' + bond + '"]');
      whenReady(function () { var c = chem(); if (c) c.bond(bond); });
      return;
    }
    if (ring) {
      toggleRingMenu(false);
      markActive('.pal-btn[data-ring="' + ring + '"]');
      whenReady(function () {
        var c = chem(); if (!c) return;
        c.ring(Number(ring));
        toast(T('캔버스를 클릭하면 고리가 놓입니다'));
      });
      return;
    }
    if (atom) {
      markActive('.pal-btn[data-atom="' + atom + '"]');
      whenReady(function () {
        var c = chem(); if (!c) return;
        c.atom(atom);
        toast(T('{atom} 원자를 놓을 위치를 캔버스에서 클릭하세요', { atom: atom }));
      });
      return;
    }
    if (!act) return;

    switch (act) {
      case 'undo':
        if (!needEditor()) return;
        try { state.ketcher.editor.undo(); } catch (err) { toast(T('되돌리기 실패'), 'err'); }
        setTimeout(canvasLookup, 400);
        break;
      case 'redo':
        if (!needEditor()) return;
        try { state.ketcher.editor.redo(); } catch (err) { toast(T('다시 실행 실패'), 'err'); }
        setTimeout(canvasLookup, 400);
        break;
      case 'clear':
        if (!needEditor()) return;
        state.ketcher.setMolecule('').then(function () {
          try { state.ketcher.editor.clearHistory(); } catch (err) {}
          state.lastSmilesQueried = '';
          renderEmpty('캔버스가 비어 있습니다. 구조를 그리면 물성이 자동으로 표시됩니다.');
          toast(T('캔버스를 비웠습니다'));
        }).catch(function () {});
        break;
      case 'cleanup':
        if (!needEditor()) return;
        toast(T('구조를 반듯하게 정리하는 중…'));
        Promise.resolve(state.ketcher.layout()).then(function () {
          setTimeout(canvasLookup, 500);
          toast(T('구조를 정리했습니다 (Clean Up)'));
        }).catch(function (err) {
          toast(T('구조 정리에 실패했습니다: {msg}', { msg: (err && err.message ? err.message : err) }), 'err');
        });
        break;
      case 'aromatize':
        if (!needEditor()) return;
        Promise.resolve(state.ketcher.aromatize()).then(function () {
          setTimeout(canvasLookup, 500);
          toast(T('방향족 고리로 바꿨습니다 — 고리 안에 원(○)으로 표시됩니다'));
        }).catch(function (err) {
          toast(T('방향족화할 고리가 없습니다'), 'err');
        });
        break;
      case 'dearomatize':
        if (!needEditor()) return;
        Promise.resolve(state.ketcher.dearomatize()).then(function () {
          setTimeout(canvasLookup, 500);
          toast(T('방향족 고리를 홑·겹 교대 결합으로 바꿨습니다'));
        }).catch(function (err) {
          toast(T('방향족 해제할 고리가 없습니다'), 'err');
        });
        break;
      case 'copy-image':
        whenReady(function () { copyStructureImage(); });
        break;
      case 'png': exportImage('png'); break;
      case 'svg': exportImage('svg'); break;
      case 'smiles':
        if (!needEditor()) return;
        getSmiles().then(function (s) { copyText(s, T('SMILES를 복사했습니다: {s}', { s: s })); });
        break;
      case 'mol':
        if (!needEditor()) return;
        getMol(false).then(function (m) { copyText(m, T('MOL 파일을 복사했습니다')); });
        break;
      case 'import':
        if (!state.editorReady) { loadEditor().then(openImport).catch(function () {}); return; }
        openImport();
        break;
      case 'lookup':
        if (!needEditor()) return;
        state.lastSmilesQueried = '';
        canvasLookup();
        toast(T('캔버스 구조로 다시 조회합니다'));
        break;
      case 'zoom-in':
        if (!needEditor()) return;
        setZoom(state.ketcher, state.zoom * 1.5);
        toast(T('확대 {n}%', { n: Math.round(state.zoom * 100) }));
        break;
      case 'zoom-out':
        if (!needEditor()) return;
        setZoom(state.ketcher, state.zoom / 1.5);
        toast(T('축소 {n}%', { n: Math.round(state.zoom * 100) }));
        break;
      case 'ring-menu':
        toggleRingMenu();
        break;
      case 'direct':
        openDirectInput();
        break;
      case 'periodic':
        whenReady(function () {
          var c = chem();
          if (c && c.periodicTable()) toast(T('원소를 고르고 [추가]를 누른 뒤 캔버스를 클릭하세요'));
          else toast(T('주기율표를 열지 못했습니다'), 'err');
        });
        break;
      case 'template-lib':
        whenReady(function () {
          var c = chem();
          if (c && c.templateLib()) toast(T('작용기 · 고리 템플릿을 골라 캔버스에 놓으세요'));
          else toast(T('라이브러리를 열지 못했습니다'), 'err');
        });
        break;
      case 'sgroup':
        whenReady(function () {
          var c = chem(); if (!c) return;
          var sel = selectionIds(state.ketcher);
          c.sgroup();
          toast(sel && sel.length ? T('S-그룹 종류를 고르세요') : T('묶을 원자를 먼저 선택(또는 드래그)한 뒤 S-그룹을 누르세요'));
        });
        break;
      case 'text':
        whenReady(function () {
          var c = chem(); if (!c) return;
          c.text();
          toast(T('텍스트를 넣을 자리를 캔버스에서 클릭하세요'));
        });
        break;
      case 'reaction-arrow':
        whenReady(function () {
          var c = chem(); if (!c) return;
          c.reactionArrow();
          toast(T('화살표를 그을 자리에서 드래그하세요'));
        });
        break;
      case 'reaction-plus':
        whenReady(function () {
          var c = chem(); if (!c) return;
          c.reactionPlus();
          toast(T('플러스를 놓을 자리를 캔버스에서 클릭하세요'));
        });
        break;
      case 'charge-plus':
      case 'charge-minus':
        whenReady(function () {
          var c = chem(); if (!c) return;
          c.charge(act === 'charge-minus' ? '-' : '+');
          toast(T('전하를 넣을 원자를 클릭하세요') + (act === 'charge-minus' ? T(' (음전하)') : T(' (양전하)')));
        });
        break;
    }
  }

  /* 팔레트 활성 표시를 Ketcher 상태와 맞춥니다 */
  var toolPoll = null;
  function startToolPoll() {
    if (toolPoll) return;
    toolPoll = setInterval(function () {
      if (!state.editorReady) return;
      var c = chem();
      if (!c) return;
      var id = c.activeTool && c.activeTool();
      if (!id) return;
      if (id === 'select-lasso') markActive('.tb[data-tool="lasso"]');
      else if (id === 'select-rectangle') markActive('.tb[data-tool="select"]');
      else if (id === 'erase') markActive('.tb[data-tool="erase"]');
      else if (id === 'hand') markActive('.tb[data-tool="hand"]');
      else if (id === 'chain') markActive('.pal-btn[data-tool="chain"]');
      else if (id === 'bonds' || id === 'single-bond') markActive('.pal-btn[data-bond="' + state.bond + '"]');
    }, 800);
  }

  /* ------------------------------------------------------------------ wire up */
  var QUICK_PICKS = ['아스피린', '카페인', 'PGMEA', 'NMP', 'TMAH', 'HMDS', 'TEOS', 'EL', '벤젠', '톨루엔', '에탄올', 'DMSO', '아세트산에틸', '글루코오스'];

  /* 영어 UI에서는 같은 화합물을 영어 이름으로 보여 주고 그 이름으로 찾습니다.
   * 이미 PGMEA·DMSO 같은 라틴 약어로 고른 칩은 그대로 둡니다. */
  function quickLabel(ko) {
    if (L() !== 'en' || !/[가-힣]/.test(ko)) return ko;
    var hit = dictSearch(ko);
    var e = hit && hit.entries && hit.entries[0];
    return (e && e.en && e.en[0]) || ko;
  }

  function buildQuickChips() {
    var box = $('#quickChips');
    if (!box) return;
    box.innerHTML = '';
    box.appendChild(el('span', 'label', T('빠른 예제')));
    QUICK_PICKS.forEach(function (ko) {
      var label = quickLabel(ko);
      var b = el('button', 'chip', esc(label));
      b.type = 'button';
      b.addEventListener('click', function () { $('#q').value = label; search(label); });
      box.appendChild(b);
    });
  }

  function buildDatalist() {
    var list = $('#compoundList');
    if (!list) return;
    list.innerHTML = '';
    var frag = document.createDocumentFragment();
    var en = L() === 'en';
    DB.slice().sort(function (a, b) {
      var ka = (en && a.en && a.en[0]) || a.ko, kb = (en && b.en && b.en[0]) || b.ko;
      return ka.localeCompare(kb, en ? 'en' : 'ko');
    }).forEach(function (e) {
      var enName = (e.en && e.en[0]) || '';
      var o = document.createElement('option');
      o.value = en && enName ? enName : e.ko;
      o.label = ((e.abbr && e.abbr[0]) ? e.abbr[0] + ' · ' : '') + (en ? e.ko : enName);
      frag.appendChild(o);
      (e.abbr || []).forEach(function (a) {
        var o2 = document.createElement('option');
        o2.value = a; o2.label = (en && enName ? enName : e.ko) + ' · ' + (en ? e.ko : enName);
        frag.appendChild(o2);
      });
    });
    list.appendChild(frag);
    $('#dbCount').textContent = DB.length;
  }

  function checkEnv() {
    var notice = $('#envNotice');
    if (!notice) return;
    var msgs = [];
    if (location.protocol === 'file:') {
      msgs.push(T('지금은 <b>로컬 파일(file://)</b>로 열려 있습니다. 검색·물성 조회는 그대로 동작하지만, 브라우저 보안 정책 때문에 <b>구조 편집기 연동</b>이 차단될 수 있습니다. GitHub Pages 같은 웹서버 주소로 열면 모든 기능이 동작합니다.'));
    }
    if (!window.fetch) msgs.push(T('이 브라우저는 fetch를 지원하지 않아 PubChem 조회가 동작하지 않습니다.'));
    notice.classList.toggle('hidden', !msgs.length);
    notice.innerHTML = msgs.join('<br>');
  }

  /* 언어가 바뀌면 그 자리에서 다시 그리는 영역 (새로고침 없음, 그린 구조·검색 결과 유지) */
  function relocalize() {
    paintStatus();
    paintEditorState();
    buildQuickChips();
    buildDatalist();
    checkEnv();
    updatePlaceholderNote();
    if (state.current) renderInfo(Object.assign({}, state.current, { seq: ++state.seq }));
    else if (state.emptyKey) renderEmpty(state.emptyKey);
    /* 열려 있던 모달은 문구가 섞이지 않도록 닫고, iframe 안 Ketcher 팝업 언어도 맞춥니다. */
    $$('.modal-back').forEach(function (m) { m.remove(); });
    syncBridgeLang();
    try { window.dispatchEvent(new CustomEvent('chem:lang', { detail: { lang: L() } })); } catch (e) {}
  }

  function syncBridgeLang() {
    var c = chem();
    if (c && typeof c.setLang === 'function') {
      try { c.setLang(L()); } catch (e) {}
    }
    var f = iframeEl();
    if (f && f.contentDocument) {
      try { f.contentDocument.title = T('화학구조 편집기'); } catch (e) {}
    }
  }

  function init() {
    if (I18N && typeof I18N.onChange === 'function') I18N.onChange(relocalize);
    checkEnv();
    buildQuickChips();
    buildDatalist();
    setEditorState('편집기 열기 전', 'idle');
    updatePlaceholderNote();
    $('#infoBody').addEventListener('click', onInfoClick);
    $('#toolStrip').addEventListener('click', paletteClick);
    $('#editorCard').addEventListener('click', paletteClick);
    $('#mobTabs').addEventListener('click', function (e) {
      var t = e.target.closest('.mob-tab');
      if (!t) return;
      $$('.mob-tab').forEach(function (b) { b.classList.toggle('active', b === t); });
      $('#editorCard').setAttribute('data-mob-tab', t.getAttribute('data-tab'));
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest('#ringMenu') || e.target.closest('#ringMenuBtn')) return;
      toggleRingMenu(false);
    }, true);

    $('#searchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      search($('#q').value);
    });
    $('#btnLoadEditor').addEventListener('click', function () {
      loadEditor().then(function () {
        toast(T('편집기가 준비되었습니다 — 도구를 골라 캔버스를 클릭해 보세요'));
        startToolPoll();
      }).catch(function () {});
    });

    document.addEventListener('keydown', globalKey, true);

    // deep link: ?q=PGMEA 또는 #PGMEA
    var params = new URLSearchParams(location.search);
    var deep = params.get('q') || params.get('query') || decodeURIComponent((location.hash || '').replace(/^#/, ''));
    if (deep && deep.trim()) {
      $('#q').value = deep.trim();
      setTimeout(function () { search(deep.trim()); }, 150);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 자동화·디버그용 손잡이 (화면에는 영향 없음) */
  window.__chemApp = {
    copy: copyStructureImage,
    paste: pasteStructure,
    state: state,
    load: loadEditor,
    refresh: function () { if (state.editorReady) canvasLookup(); },
    png: structurePng,
    lastPng: function () { return state.lastPng || null; },
    lang: function () { return L(); },
    setLang: function (l) { if (I18N) I18N.set(l); }
  };
})();
