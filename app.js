/* 화학구조 편집기 · 물성 검색 — app.js
 * 구성: 내장 사전(compounds.js) → PubChem PUG REST / PUG View → Ketcher(iframe) 에디터
 */
(function () {
  'use strict';

  var DB = Array.isArray(window.CHEM_DB) ? window.CHEM_DB : [];
  var PUBCHEM = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  var PUBCHEM_VIEW = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view';
  var KETCHER_SRC = 'ketcher/index.html';

  /* ---------------------------------------------------- ACS Document 1996 스타일
   * Ketcher 3.21 내장 "ACS style" 프리셋과 같은 값입니다(설정 → Bonds/Atoms → ACS).
   * 흑백 구조식(atomColoring off), Arial 10pt, 결합 길이 14.4pt(0.2인치),
   * 이중결합 간격 18%, 선 두께 0.6pt, 웨지 2pt, 해시 2.5pt, 내보내기 600dpi.
   * 이 설정은 캔버스 렌더링과 PNG/SVG 내보내기에 함께 적용됩니다.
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
    aromaticCircle: false,
    imageResolution: 600
  };

  /* 화면 배율: ACS 기본 결합 길이(14.4pt)는 100%에서 화면에 작게 보이므로
   * ChemDraw처럼 그리기 편하도록 200%로 열어 줍니다(내보내기는 화학 단위라 영향 없음).
   */
  var EDITOR_ZOOM = 2;

  var $ = function (s, r) { return (r || document).querySelector(s); };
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
    seq: 0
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
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2400);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2800);
  }

  function setStatus(msg, kind) {
    var s = $('#searchStatus');
    s.className = 'status' + (kind ? ' ' + kind : '');
    s.innerHTML = msg || '';
  }

  /* -------------------------------------------------------------- info panel */
  function statRow(k, v) {
    return '<div class="phys-row"><span class="k">' + esc(k) + '</span><span class="v' +
      (v ? '' : ' muted') + '">' + (v ? esc(v) : '정보 없음') + '</span></div>';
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
    head.textContent = d.source === 'dict' ? '내장 사전 + PubChem'
      : d.source === 'canvas' ? '캔버스 구조 → PubChem'
      : d.source === 'pubchem' ? 'PubChem 검색 결과' : '';

    var imgSrc = d.cid
      ? PUBCHEM + '/compound/cid/' + d.cid + '/PNG?image_size=500x500'
      : (d.svgDataUrl || '');
    var imgBg = d.cid ? '#f5f5f5' : '#ffffff';

    var html = '';
    html += '<div class="mol-preview" style="background:' + imgBg + '">' + (imgSrc
      ? '<img alt="' + esc(d.ko || d.en || 'structure') + ' 구조식" src="' + esc(imgSrc) + '">'
      : '<span style="color:#94a3b8;font-size:12.5px">구조 이미지를 불러오지 못했습니다</span>') + '</div>';

    html += '<div class="name-line"><h3>' + esc(d.ko || d.en || '이름 없음') + '</h3>';
    if (d.en) html += '<span class="en">' + esc(d.en) + '</span>';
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
    html += prop('분자식', esc(d.formula || ''));
    html += prop('분자량', d.mw ? esc(num(d.mw, 2)) + ' <small>g/mol</small>' : '');
    html += prop('XLogP', d.xlogp !== null && d.xlogp !== undefined ? esc(num(d.xlogp, 1)) + ' <small>계산값</small>' : '');
    html += prop('TPSA', d.tpsa !== null && d.tpsa !== undefined ? esc(num(d.tpsa, 1)) + ' <small>Å²</small>' : '');
    html += prop('수소결합 공여체', d.hbd !== null && d.hbd !== undefined ? esc(d.hbd) : '');
    html += prop('수소결합 수용체', d.hba !== null && d.hba !== undefined ? esc(d.hba) : '');
    html += prop('회전 가능 결합', d.rot !== null && d.rot !== undefined ? esc(d.rot) : '');
    html += prop('중원자 수', d.heavy !== null && d.heavy !== undefined ? esc(d.heavy) : '');
    html += prop('전하', d.charge !== null && d.charge !== undefined ? esc(d.charge) : '');
    html += prop('이성질체 키', d.ik ? '<span style="font-family:var(--mono);font-size:10.5px">' + esc(d.ik) + '</span>' : '');
    html += '</div>';

    html += '<div class="section-title">실험적 물성 <span class="hint" id="physHint">PubChem PUG View</span></div>';
    html += '<div class="phys" id="physBody">' + (d.cid
      ? statRow('끓는점') + statRow('녹는점') + statRow('밀도') + statRow('인화점') + statRow('증기압')
      : '<div class="phys-row"><span class="v muted">캔버스 구조가 PubChem에 등록되어 있지 않아 실험값이 없습니다.</span></div>')
      + '</div>';

    if ((d.syn || []).length) {
      html += '<div class="section-title">동의어</div><div class="syn">' +
        d.syn.slice(0, 8).map(function (s) { return '<span class="tag">' + esc(s) + '</span>'; }).join('') + '</div>';
    }

    html += '<div class="section-title">SMILES</div>';
    html += '<code style="display:block;font-family:var(--mono);font-size:11.5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;word-break:break-all">' +
      esc(d.smiles || '—') + '</code>';

    html += '<div class="actions">';
    if (d.cid) html += '<a class="btn sm link-btn" target="_blank" rel="noopener" href="https://pubchem.ncbi.nlm.nih.gov/compound/' + esc(d.cid) + '">PubChem에서 보기 ↗</a>';
    if (d.smiles) html += '<button class="btn sm" data-act="to-editor">편집기에서 열기</button>';
    if (d.smiles) html += '<button class="btn sm" data-act="copy-smiles">SMILES 복사</button>';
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
      copyText(state.current.smiles, 'SMILES를 복사했습니다');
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
    var labels = ['끓는점', '녹는점', '밀도', '인화점', '증기압'];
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
      if (seq !== state.seq) return; // 오래된 요청 결과는 버린다
      render(rows);
    }).catch(function () { clearTimeout(timer); });
  }

  /* --------------------------------------------------------------- lookup UI */
  function showCandidates(list) {
    var box = $('#candidates');
    if (!list || list.length < 2) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    box.innerHTML = '<span class="chips" style="margin:0"><span class="label">후보</span>' +
      list.map(function (e, i) {
        return '<button class="chip" data-idx="' + i + '">' + esc(e.ko) +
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
    setStatus('내장 사전에서 찾았습니다 · ' + esc(e.ko) + (e.abbr && e.abbr.length ? ' (' + esc(e.abbr[0]) + ')' : ''), 'ok');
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

    setStatus('🔎 "' + esc(q) + '" 검색 중…');
    showCandidates([]);

    var hit = dictSearch(q);
    if (hit.exact && hit.entries.length === 1) {
      applyDictEntry(hit.entries[0]);
      return;
    }
    if (hit.exact && hit.entries.length > 1) {
      applyDictEntry(hit.entries[0]);
      showCandidates(hit.entries);
      setStatus('"' + esc(q) + '"에 해당하는 화합물이 ' + hit.entries.length + '개 있습니다. 후보를 선택해 주세요.', 'ok');
      return;
    }
    if (!hit.exact && hit.entries.length) {
      // 사전 부분일치 후보를 보여주면서, PubChem 검색도 함께 시도
      showCandidates(hit.entries);
      setStatus('사전에 정확히 일치하는 항목이 없습니다. 후보를 선택하거나 PubChem에서 찾는 중…');
    }

    // PubChem: 이름 → (실패 시) SMILES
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
        setStatus('PubChem에서 찾았습니다 · ' + esc(info.ko || info.en) + ' (CID ' + found.cid + ')', 'ok');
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
        setStatus('PubChem에서 "' + esc(q) + '"을(를) 찾지 못했습니다. 위 후보 중에서 선택해 주세요.', 'err');
      } else if (/^[가-힣]/.test(q)) {
        setStatus('"' + esc(q) + '"은(는) 내장 사전에 없는 이름입니다. 영어 이름·약어·CAS 번호나 SMILES로 검색해 보세요.', 'err');
      } else {
        setStatus('"' + esc(q) + '"에 해당하는 화합물을 찾지 못했습니다. 이름·약어·CAS·SMILES를 확인해 주세요.', 'err');
      }
    });
  }

  /* ---------------------------------------------- Ketcher conversion helper
   * Ketcher의 Indigo 변환은 연속 호출 시 응답이 뒤바뀔 수 있어, 변환을 직렬화하고
   * 포맷이 어긋나면 잠깐 쉬었다가 다시 요청한다.
   */
  var convChain = Promise.resolve();
  function spaced(fn) {
    var run = convChain.then(function () {
      return fn().then(function (r) {
        return new Promise(function (res) { setTimeout(function () { res(r); }, 160); });
      });
    });
    convChain = run.catch(function () {});
    return run;
  }
  function getSmiles() {
    var k = state.ketcher, tries = 4;
    function attempt() {
      return spaced(function () { return k.getSmiles(); }).then(function (r) {
        var bad = !r || /V2000|V3000/.test(String(r));
        if (bad && --tries > 0) return attempt();
        return bad ? '' : String(r);
      });
    }
    return attempt();
  }
  function getMol() {
    var k = state.ketcher, tries = 4;
    function attempt() {
      return spaced(function () { return k.getMolfile(); }).then(function (r) {
        var ok = r && /V2000|V3000/.test(String(r));
        if (!ok && --tries > 0) return attempt();
        return ok ? String(r) : '';
      });
    }
    return attempt();
  }

  /* -------------------------------------------------------------- Ketcher IO */
  function waitForKetcher(iframe, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now();
      var crossOrigin = false;
      (function tick() {
        var k = null;
        try { k = iframe.contentWindow && iframe.contentWindow.ketcher; }
        catch (e) { crossOrigin = true; }
        if (k && typeof k.getSmiles === 'function') return resolve(k);
        if (crossOrigin) return reject(new Error('cross-origin'));
        if (Date.now() - t0 > (timeoutMs || 90000)) return reject(new Error('timeout'));
        setTimeout(tick, 250);
      })();
    });
  }

  function showEditorLoading() {
    var host = $('#editorHost');
    host.innerHTML = '';
    var ph = el('div', 'placeholder');
    ph.innerHTML = '<div class="ph-icon">⚗️</div><h3>구조 편집기를 불러오는 중…</h3>' +
      '<p>최초 1회는 내려받는 데 시간이 걸릴 수 있습니다 (약 9MB).</p>' +
      '<div class="skeleton" style="width:200px"></div>';
    host.appendChild(ph);
  }

  function showEditorError(msg) {
    var host = $('#editorHost');
    host.innerHTML = '';
    var ph = el('div', 'placeholder');
    ph.innerHTML = '<div class="ph-icon">⚠️</div><h3>편집기를 열지 못했습니다</h3><p>' + esc(msg) + '</p>' +
      '<button class="btn primary" id="btnRetryEditor">다시 시도</button>';
    host.appendChild(ph);
    $('#btnRetryEditor').addEventListener('click', function () { loadEditor(true); });
  }

  /* 편집기 기본값: ACS 흑백 스타일 + 기본 도구 = Single Bond (ChemDraw식 클릭 그리기)
   * Ketcher 3.21은 settingsService.loadPreset('acs')로 내장 ACS 프리셋을 적용한다.
   * (구버전 번들을 위해 setSettings 경로도 남겨 둔다.)
   */
  function legacySetSettings(k) {
    return (typeof k.setSettings === 'function')
      ? Promise.resolve(k.setSettings(ACS_SETTINGS)).catch(function () { return null; })
      : Promise.resolve(null);
  }

  function acsPreset(k) {
    var ss = k.settingsService;
    if (ss && typeof ss.loadPreset === 'function') {
      var ok = false;
      try {
        var list = typeof ss.getAvailablePresets === 'function' ? ss.getAvailablePresets() : ['acs'];
        ok = !list || list.indexOf('acs') !== -1;
      } catch (e) { ok = true; }
      if (ok) {
        return Promise.resolve(ss.loadPreset('acs')).then(function () {
          /* ACS 1996은 방향족 고리를 케쿨레(홑·겹 교대) 결합으로 표기한다 */
          return (typeof ss.updateSettings === 'function')
            ? Promise.resolve(ss.updateSettings({ aromaticCircle: false })).catch(function () { return null; })
            : null;
        }).catch(function () { return legacySetSettings(k); });
      }
    }
    return legacySetSettings(k);
  }

  function applyEditorDefaults(k) {
    return acsPreset(k).then(function () {
      selectBondTool();
      setTimeout(selectBondTool, 400);
      setTimeout(selectBondTool, 1200);
      setEditorZoom(k);
      state.styleApplied = true;
      document.dispatchEvent(new CustomEvent('editorstyle', { detail: { acs: true } }));
    });
  }

  function setEditorZoom(k) {
    try {
      if (k.editor && typeof k.editor.zoom === 'function') k.editor.zoom(EDITOR_ZOOM);
      else if (typeof k.setZoom === 'function') k.setZoom(EDITOR_ZOOM);
    } catch (e) { /* 줌 실패는 그리기 기능에 영향 없음 */ }
  }

  function selectBondTool() {
    var iframe = $('#editorHost iframe');
    var doc = iframe && iframe.contentDocument;
    if (!doc) return;
    var btn = doc.querySelector('[data-testid="bonds"]');
    if (!btn) return;
    if (String(btn.className || '').indexOf('selected') === -1) btn.click();
  }

  function loadEditor(force) {
    if (state.editorReady) return Promise.resolve(state.ketcher);
    if (state.editorLoading && !force) return state._editorPromise;
    state.editorLoading = true;
    showEditorLoading();

    var iframe = document.createElement('iframe');
    iframe.src = KETCHER_SRC;
    iframe.title = '화학구조 편집기 (Ketcher)';
    iframe.setAttribute('allow', 'clipboard-write');
    var host = $('#editorHost');
    host.innerHTML = '';
    host.appendChild(iframe);

    state._editorPromise = waitForKetcher(iframe).then(function (k) {
      state.ketcher = k;
      state.editorReady = true;
      state.editorLoading = false;
      try {
        k.editor.subscribe('change', function () { onCanvasChange(); });
      } catch (e) { /* 구독 실패해도 수동 조회 버튼이 있다 */ }
      return applyEditorDefaults(k).then(function () {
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
      note.innerHTML = '검색한 <b>' + esc(state.current.ko || state.current.en) + '</b> 구조가 편집기에 그대로 열립니다 · 최초 1회 약 9MB';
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
              source: 'canvas', cid: null, ko: '캔버스 구조', en: '', abbr: [], cas: null, iupac: '',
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
              var info = propsToInfo(cid, r2[0], r2[1], 'canvas', '캔버스 구조');
              if (!info.formula && loc.formula) info.formula = loc.formula;
              if (!info.mw && loc.mw) info.mw = loc.mw;
              molCache[smiles] = info;
              renderInfo(info);
              setStatus('캔버스 구조 확인 · ' + esc(info.ko || info.en) + ' (CID ' + cid + ')', 'ok');
            });
        }).catch(function () {
          if (seq !== state.seq) return;
          setStatus('PubChem 조회에 실패했습니다. 인터넷 연결을 확인해 주세요.', 'err');
        });
    }).catch(function () { /* 편집기 준비 전 */ });
  }

  function renderEmpty(msg) {
    $('#infoSource').textContent = '';
    $('#infoBody').innerHTML = '<div class="empty"><span class="big">🔍</span>' + msg + '</div>';
    state.current = null;
  }

  function setMoleculeSafe(struct) {
    var k = state.ketcher;
    if (!k) { state.pendingSmiles = struct; return Promise.resolve(); }
    state.suppressUntil = Date.now() + 3000;
    return k.setMolecule(struct).then(function () {
      try { k.editor.clearHistory(); } catch (e) {}
      setEditorZoom(k);
      state.suppressUntil = Date.now() + 2000;
      return getSmiles().then(function (s) { state.lastSmilesQueried = s || ''; });
    }).catch(function (e) {
      toast('구조를 캔버스에 넣지 못했습니다: ' + (e && e.message ? e.message : e), 'err');
    });
  }

  function openInEditor(smiles) {
    state.pendingSmiles = smiles;
    if (state.editorReady) {
      setMoleculeSafe(smiles).then(function () { toast('캔버스에 구조를 불러왔습니다'); });
    } else {
      loadEditor().then(function () { toast('편집기를 열고 구조를 불러왔습니다'); }).catch(function () {});
    }
  }

  /* ---------------------------------------------------------------- exports */
  function copyText(text, okMsg) {
    if (!text) { toast('복사할 내용이 없습니다', 'err'); return; }
    var done = function () { toast(okMsg || '복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('복사에 실패했습니다', 'err'); }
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
    var n = (state.current && (state.current.ko || state.current.en)) || 'structure';
    return String(n).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'structure';
  }

  function needEditor() {
    if (state.editorReady) return true;
    toast('먼저 구조 편집기를 열어 주세요', 'err');
    return false;
  }

  function exportImage(fmt) {
    if (!needEditor()) return;
    var k = state.ketcher;
    getMol().then(function (mol) {
      if (!mol) throw new Error('구조를 읽지 못했습니다');
      return spaced(function () { return k.generateImage(mol, { outputFormat: fmt, backgroundColor: '255,255,255' }); });
    }).then(function (blob) {
      if (!blob || !blob.size) throw new Error('빈 이미지');
      download(blob, fileBase() + '.' + fmt);
      toast(fmt.toUpperCase() + ' 이미지를 저장했습니다');
    }).catch(function (e) {
      toast('이미지 저장 실패: ' + (e && e.message ? e.message : e), 'err');
    });
  }

  function openExport() {
    if (!needEditor()) return;
    var k = state.ketcher;
    var pSmiles = getSmiles();
    var pMol = getMol();
    Promise.all([pSmiles, pMol]).then(function (r) {
      var smiles = r[0] || '', mol = r[1] || '';
      var base = fileBase();
      var back = el('div', 'modal-back');
      back.innerHTML =
        '<div class="modal"><div class="modal-head"><h3>구조 내보내기</h3>' +
        '<button class="btn sm ghost" data-close>✕</button></div>' +
        '<div class="modal-body">' +
        '<div class="section-title" style="margin-top:0">SMILES</div>' +
        '<code style="display:block;font-family:var(--mono);font-size:11.5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;word-break:break-all;margin-bottom:8px">' + (esc(smiles) || '—') + '</code>' +
        '<div style="display:flex;gap:6px;margin-bottom:14px"><button class="btn sm" id="exCopySmi">SMILES 복사</button>' +
        '<button class="btn sm" id="exSaveSmi">.smi 파일 저장</button></div>' +
        '<div class="section-title">MOL (V2000)</div>' +
        '<textarea id="exMol" readonly style="height:120px">' + esc(mol) + '</textarea>' +
        '<div style="display:flex;gap:6px;margin-top:8px"><button class="btn sm" id="exCopyMol">MOL 복사</button>' +
        '<button class="btn sm" id="exSaveMol">.mol 파일 저장</button></div>' +
        '<div class="section-title">이미지</div>' +
        '<div style="display:flex;gap:6px"><button class="btn sm" id="exPng">PNG 저장</button>' +
        '<button class="btn sm" id="exSvg">SVG 저장</button></div>' +
        '</div><div class="modal-foot"><button class="btn" data-close>닫기</button></div></div>';
      document.body.appendChild(back);
      back.addEventListener('click', function (e) {
        if (e.target === back || e.target.hasAttribute('data-close') || e.target.closest('[data-close]')) back.remove();
      });
      $('#exCopySmi', back).addEventListener('click', function () { copyText(smiles, 'SMILES를 복사했습니다'); });
      $('#exCopyMol', back).addEventListener('click', function () { copyText(mol, 'MOL 파일을 복사했습니다'); });
      $('#exSaveSmi', back).addEventListener('click', function () {
        download(new Blob([smiles + '\n'], { type: 'chemical/x-daylight-smiles' }), base + '.smi');
        toast('SMILES 파일을 저장했습니다');
      });
      $('#exSaveMol', back).addEventListener('click', function () {
        download(new Blob([mol], { type: 'chemical/x-mdl-molfile' }), base + '.mol');
        toast('MOL 파일을 저장했습니다');
      });
      $('#exPng', back).addEventListener('click', function () { exportImage('png'); });
      $('#exSvg', back).addEventListener('click', function () { exportImage('svg'); });
    }).catch(function (e) {
      toast('내보내기 실패: ' + (e && e.message ? e.message : e), 'err');
    });
  }

  /* ------------------------------------------------------------------ modal */
  function openImport() {
    var back = el('div', 'modal-back');
    back.innerHTML =
      '<div class="modal"><div class="modal-head"><h3>구조 가져오기 (SMILES / MOL)</h3>' +
      '<button class="btn sm ghost" data-close>✕</button></div>' +
      '<div class="modal-body">' +
      '<p style="margin:0 0 8px;font-size:12.5px;color:#64748b">SMILES 문자열 또는 MOL/SDF 파일 내용을 붙여넣으세요. ' +
      '<label class="file-btn">파일 선택<input type="file" id="molFile" accept=".mol,.sdf,.smi,.txt" class="hidden"></label></p>' +
      '<textarea id="importText" placeholder="예) CC(=O)Oc1ccccc1C(=O)O  또는  MOL 파일 전문"></textarea>' +
      '</div><div class="modal-foot"><button class="btn" data-close>취소</button>' +
      '<button class="btn primary" id="btnApplyImport">캔버스에 넣기</button></div></div>';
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
      if (!txt) { toast('내용을 입력해 주세요', 'err'); return; }
      if (!needEditor()) { back.remove(); return; }
      var isMol = /V2000|V3000/.test(txt) || /\n\s*\n/.test(txt) && txt.split('\n').length > 4;
      setMoleculeSafe(txt).then(function () {
        toast(isMol ? 'MOL 파일을 불러왔습니다' : 'SMILES를 불러왔습니다');
        back.remove();
        setTimeout(canvasLookup, 600);
      });
    });
  }

  /* ------------------------------------------------------------------ wire up */
  function buildQuickChips() {
    var picks = ['아스피린', '카페인', 'PGMEA', 'NMP', 'TMAH', 'HMDS', 'TEOS', 'EL', '벤젠', '톨루엔', '에탄올', 'DMSO', '아세트산에틸', '글루코오스'];
    var box = $('#quickChips');
    picks.forEach(function (p) {
      var b = el('button', 'chip', esc(p));
      b.type = 'button';
      b.addEventListener('click', function () { $('#q').value = p; search(p); });
      box.appendChild(b);
    });
  }

  function buildDatalist() {
    var list = $('#compoundList');
    var frag = document.createDocumentFragment();
    DB.slice().sort(function (a, b) { return a.ko.localeCompare(b.ko, 'ko'); }).forEach(function (e) {
      var o = document.createElement('option');
      o.value = e.ko;
      o.label = ((e.abbr && e.abbr[0]) ? e.abbr[0] + ' · ' : '') + ((e.en && e.en[0]) || '');
      frag.appendChild(o);
      (e.abbr || []).forEach(function (a) {
        var o2 = document.createElement('option');
        o2.value = a; o2.label = e.ko + ' · ' + ((e.en && e.en[0]) || '');
        frag.appendChild(o2);
      });
    });
    list.appendChild(frag);
    $('#dbCount').textContent = DB.length;
  }

  function checkEnv() {
    var notice = $('#envNotice');
    var msgs = [];
    if (location.protocol === 'file:') {
      msgs.push('지금은 <b>로컬 파일(file://)</b>로 열려 있습니다. 검색·물성 조회는 그대로 동작하지만, 브라우저 보안 정책 때문에 <b>구조 편집기 연동</b>이 차단될 수 있습니다. GitHub Pages 같은 웹서버 주소로 열면 모든 기능이 동작합니다.');
    }
    if (!window.fetch) msgs.push('이 브라우저는 fetch를 지원하지 않아 PubChem 조회가 동작하지 않습니다.');
    if (msgs.length) {
      notice.classList.remove('hidden');
      notice.innerHTML = msgs.join('<br>');
    }
  }

  function init() {
    checkEnv();
    buildQuickChips();
    buildDatalist();
    $('#infoBody').addEventListener('click', onInfoClick);

    $('#searchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      search($('#q').value);
    });
    $('#btnLoadEditor').addEventListener('click', function () {
      loadEditor().then(function () { toast('편집기가 준비되었습니다'); }).catch(function () {});
    });
    $('#btnClear').addEventListener('click', function () {
      if (!needEditor()) return;
      state.ketcher.setMolecule('').then(function () {
        try { state.ketcher.editor.clearHistory(); } catch (e) {}
        state.lastSmilesQueried = '';
        renderEmpty('캔버스가 비어 있습니다. 구조를 그리면 물성이 자동으로 표시됩니다.');
        toast('캔버스를 비웠습니다');
      }).catch(function () {});
    });
    $('#btnUndo').addEventListener('click', function () {
      if (!needEditor()) return;
      try { state.ketcher.editor.undo(); } catch (e) { toast('되돌리기 실패', 'err'); }
      setTimeout(canvasLookup, 400);
    });
    $('#btnRedo').addEventListener('click', function () {
      if (!needEditor()) return;
      try { state.ketcher.editor.redo(); } catch (e) { toast('다시 실행 실패', 'err'); }
      setTimeout(canvasLookup, 400);
    });
    $('#btnImport').addEventListener('click', function () {
      if (!state.editorReady) { toast('편집기를 먼저 열어 주세요', 'err'); loadEditor().then(openImport).catch(function () {}); return; }
      openImport();
    });
    $('#btnExport').addEventListener('click', function () {
      if (!state.editorReady) { toast('편집기를 먼저 열어 주세요', 'err'); loadEditor().then(openExport).catch(function () {}); return; }
      openExport();
    });
    $('#btnExportSmiles').addEventListener('click', function () {
      if (!needEditor()) return;
      getSmiles().then(function (s) { copyText(s, 'SMILES를 복사했습니다: ' + s); });
    });
    $('#btnExportMol').addEventListener('click', function () {
      if (!needEditor()) return;
      getMol().then(function (m) { copyText(m, 'MOL 파일을 복사했습니다'); });
    });
    $('#btnPng').addEventListener('click', function () { exportImage('png'); });
    $('#btnSvg').addEventListener('click', function () { exportImage('svg'); });
    $('#btnLookup').addEventListener('click', function () {
      if (!needEditor()) return;
      state.lastSmilesQueried = '';
      canvasLookup();
      toast('캔버스 구조로 다시 조회합니다');
    });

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
})();
