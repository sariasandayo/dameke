// だめけー Web -- 画面側(app*.js)と data_regulations.js で共通に使う小さな関数・対応表。
// 以前は同じものが各ファイルにそれぞれ書かれていた。他のどのファイルにも依存しないので、
// index.html では最初に読み込む。
(function(){
  'use strict';

  // タイプ名 -> 色分け用CSSクラスの接尾辞(style.css の .dameke-type-xxx)。
  var TYPE_COLOR_MAP = { 'なし':'none', 'ノーマル':'normal', 'ほのお':'fire', 'みず':'water', 'でんき':'electric', 'くさ':'grass', 'こおり':'ice', 'かくとう':'fighting', 'どく':'poison', 'じめん':'ground', 'ひこう':'flying', 'エスパー':'psychic', 'むし':'bug', 'いわ':'rock', 'ゴースト':'ghost', 'ドラゴン':'dragon', 'あく':'dark', 'はがね':'steel', 'フェアリー':'fairy', 'ステラ':'stellar' };
  function typeColorClass(t){ return 'dameke-type-' + (TYPE_COLOR_MAP[t] || 'none'); }
  // タイプの色付きバッジ(HTML文字列)。
  function typeBadgesHtml(types){
    return (types||[]).map(function(t){ return '<span class="dameke-party-type-badge '+typeColorClass(t)+'">'+t+'</span>'; }).join('');
  }
  // タイプ相性の倍率 -> 相性表のセルのCSSクラス。
  function matchupClassFor(rate){
    if(rate === 0) return 'dameke-search-matchup-immune';
    if(rate >= 4) return 'dameke-search-matchup-weak4';
    if(rate === 2) return 'dameke-search-matchup-weak2';
    if(rate === 1) return 'dameke-search-matchup-neutral';
    if(rate === 0.5) return 'dameke-search-matchup-resist2';
    return 'dameke-search-matchup-resist4';
  }

  // 性格 -> [上がる能力, 下がる能力](補正なしの性格は [null, null])。
  var NATURE_STAT_MAP = {
    'さみしがり':['A','B'], 'いじっぱり':['A','C'], 'やんちゃ':['A','D'], 'ゆうかん':['A','S'],
    'ずぶとい':['B','A'], 'わんぱく':['B','C'], 'のうてんき':['B','D'], 'のんき':['B','S'],
    'ひかえめ':['C','A'], 'おっとり':['C','B'], 'うっかりや':['C','D'], 'れいせい':['C','S'],
    'おだやか':['D','A'], 'おとなしい':['D','B'], 'しんちょう':['D','C'], 'なまいき':['D','S'],
    'おくびょう':['S','A'], 'せっかち':['S','B'], 'ようき':['S','C'], 'むじゃき':['S','D'],
    'がんばりや':[null,null], 'すなお':[null,null], 'てれや':[null,null], 'きまぐれ':[null,null], 'まじめ':[null,null]
  };

  // 覚える技データ(data_learnsets.js)のキー。フォルム名を「ベース名(サフィックス)」ではなく
  // 「ベース名_サフィックス」で持っているので、それに合わせて変換する。
  function learnsetKeyFor(name){
    var m = String(name || '').match(/^(.+?)\(([^)]+)\)$/);
    return m ? (m[1] + '_' + m[2]) : name;
  }
  // ポケモン管理に保存された特性を、そのポケモンで使う特性にする(v3.0.0)。メガシンカの姿は「メガシンカ前の
  // 特性」が保存されているので、その姿の特性でなければメガシンカの姿の特性にする。それ以外はそのまま。
  function abilityForSavedEntry(pokemon, abilityId){
    var D = window.DAMEKE_DATA;
    if(pokemon && D && D.isMegaForm && D.isMegaForm(pokemon) && Array.isArray(pokemon.abilities) && pokemon.abilities.length && pokemon.abilities.indexOf(abilityId) < 0) return pokemon.abilities[0];
    return abilityId;
  }
  // チャンピオンズ参戦済み(覚える技データがある)かどうか。
  function hasChampionsEntry(p){
    var LS = window.DAMEKE_LEARNSETS;
    return !!(LS && LS.hasLearnset(learnsetKeyFor(p.name)));
  }

  // <select> に items({id, name}) を並べる。placeholder を渡すと先頭に値が空の選択肢を置く。
  function fillSelect(select, items, placeholder){
    select.textContent = '';
    if(placeholder){ var op0=document.createElement('option'); op0.value=''; op0.textContent=placeholder; select.appendChild(op0); }
    items.forEach(function(item){ var op=document.createElement('option'); op.value=item.id; op.textContent=item.name; select.appendChild(op); });
  }

  // カタカナ -> ひらがな・小文字化(ひらがなでの検索用)。
  function kanaNormalize(s){
    return String(s||'').replace(/[ァ-ヶ]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0x60); }).toLowerCase();
  }

  // 保存日時の表示(YYYY/MM/DD HH:MM、端末のタイムゾーン)。
  function formatDateTime(iso){
    try{
      var d = new Date(iso);
      var pad = function(n){ return (n<10?'0':'')+n; };
      return d.getFullYear()+'/'+pad(d.getMonth()+1)+'/'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes());
    } catch(e){ return ''; }
  }

  // ---- 採用率データ(data/data.usage.json) ----
  // ポケモン検索と、ダメージ計算の「採用率上位の提案」で共通に使う。読み込みは1回だけ。
  // 取得できない・形式が違う場合は null のまま(呼び出し側は「データなし」として何も表示しない)。
  var usageData = null;
  var usageLoadPromise = null;
  // 最低限のスキーマ検証。ここを通らないデータは一切使用しない(ブラウザ側は安全性優先)。
  function validateUsageData(obj){
    if(!obj || typeof obj !== 'object') return 'obj not an object';
    if(obj.schemaVersion !== 1) return 'schemaVersion !== 1 (got ' + obj.schemaVersion + ')';
    if(!obj.source || obj.source.sourceType !== 'pokemon-champions-in-game') return 'source.sourceType mismatch';
    if(!obj.formats || typeof obj.formats !== 'object') return 'formats missing/not object';
    if(!obj.formats.singles && !obj.formats.doubles) return 'both formats.singles and formats.doubles are empty';
    return null; // null = 検証OK
  }
  // 解決値は、検証に通ったデータ(なければ null)。失敗しても reject しない。
  function loadUsageData(){
    if(usageLoadPromise) return usageLoadPromise;
    // ブラウザのHTTPキャッシュ(cache:'no-store')に加え、GitHub Pages側のCDNキャッシュも
    // 回避するため、日付ベースのクエリを付与する(このデータは1日1回しか更新されないため、
    // 日付単位での区別で十分)。
    var cacheBustDate = new Date().toISOString().slice(0, 10);
    var url = 'data/data.usage.json?v=' + cacheBustDate;
    var resolvedUrl = (function(){ try{ return new URL(url, document.baseURI).href; }catch(e){ return url; } })();
    usageLoadPromise = fetch(url, { cache: 'no-store' })
      .then(function(res){ if(!res.ok) throw new Error('HTTP ' + res.status + '（URL: ' + resolvedUrl + '）'); return res.json(); })
      .then(function(json){
        var invalidReason = validateUsageData(json);
        if(invalidReason){ console.warn('[使用率] スキーマ検証に失敗したため無効化します。理由: ' + invalidReason); return null; }
        usageData = json;
        return usageData;
      })
      .catch(function(e){
        // 使用率データがまだ存在しない/取得できない場合は、使用率関連の表示なしで動作させる
        // だけでよいので、警告のみに留める(エラー表示やダイアログは出さない)。
        console.warn('[使用率] 読み込みに失敗しました。使用率機能なしで動作します。', e);
        return null;
      });
    return usageLoadPromise;
  }
  // format('singles'|'doubles')でのポケモン p の採用率データ。なければ null。
  // メガシンカのフォルムはデータがないので、メガシンカ前のポケモンのデータを返す。
  function usageEntryForPokemon(format, p){
    if(!usageData || !p) return null;
    var fd = usageData.formats && usageData.formats[format];
    var table = fd && fd.pokemon;
    if(!table) return null;
    if(table[p.name]) return table[p.name];
    if(!/^メガ[XYZ]?$/.test(p.formKey || '') || String(p.name).indexOf('メガ') !== 0) return null;
    var baseName = String(p.name).replace(/^メガ/, '').replace(/[XYZ]$/, '');
    if(table[baseName]) return table[baseName];
    // 名前から決まらない場合(例: フラエッテ)は、同じ種族でデータのあるフォルムが1つだけならそれを使う。
    var list = (window.DAMEKE_DATA && window.DAMEKE_DATA.pokemons) || [];
    var same = list.filter(function(x){ return x.speciesKey === p.speciesKey && table[x.name]; });
    return same.length === 1 ? table[same[0].name] : null;
  }

  // 採用率の表示用の文字列。データがある(0より大きい)ものは、四捨五入で0になっても最小の単位で出す
  // (「<1%」や「0.0%」とは書かない)。ちょうど0のときだけ 0% / 0.0%。
  function usageRateText(rate){        // 整数(ボタン・選択肢用)
    if(typeof rate !== 'number' || !isFinite(rate)) return '';
    if(rate > 0 && rate < 1) return '1%';
    return Math.round(rate) + '%';
  }
  function usageListRateText(rate){    // 小数第1位(候補一覧用)
    if(typeof rate !== 'number' || !isFinite(rate)) return '';
    if(rate > 0 && rate < 0.1) return '0.1%';
    return rate.toFixed(1) + '%';
  }

  window.DAMEKE_COMMON = {
    TYPE_COLOR_MAP: TYPE_COLOR_MAP,
    typeColorClass: typeColorClass,
    typeBadgesHtml: typeBadgesHtml,
    matchupClassFor: matchupClassFor,
    NATURE_STAT_MAP: NATURE_STAT_MAP,
    learnsetKeyFor: learnsetKeyFor,
    hasChampionsEntry: hasChampionsEntry,
    abilityForSavedEntry: abilityForSavedEntry,
    fillSelect: fillSelect,
    kanaNormalize: kanaNormalize,
    formatDateTime: formatDateTime,
    loadUsageData: loadUsageData,
    usageEntryForPokemon: usageEntryForPokemon,
    usageRateText: usageRateText,
    usageListRateText: usageListRateText
  };
})();

// ---- 項目名の枠(label)の余白・文字を押したときに、中の欄が選ばれないようにする(v2.6.2) ----
// <label> は項目名と欄をまとめて横いっぱいに広がっているため、ブラウザの標準動作では、欄の右の余白や
// 項目名の文字を押しただけで欄が選ばれてしまう(選択欄が開く・入力欄にフォーカスが移る)。欄そのもの
// 以外を押したときはこの動作を止める。チェックボックス・ラジオボタンは、文字を押しても切り替わる
// 従来の動作のまま(押せる範囲は style.css で文字の幅までにしてある)。全画面(全ツール)に効く。
(function(){
  'use strict';
  if(typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;   // ブラウザ以外(テストでの読み込みなど)では何もしない
  var FIELD = 'input,select,textarea,button,a,summary,[contenteditable],.v082h-search-combo,.v082h-search-list';
  document.addEventListener('click', function(e){
    var t = e.target;
    if(!t || !t.closest) return;
    var lab = t.closest('label');
    if(!lab || t.closest(FIELD)) return;
    var c = lab.control;
    if(!c || c.type === 'checkbox' || c.type === 'radio') return;
    e.preventDefault();
  }, true);
})();

// ==================== 数値入力の共通部品(DAMEKE_NUM) ====================
// 全ツールの数値入力を、次の3つの形にそろえる。値はどれも元の入力欄(input / select)が持ち、ここでは
// その欄へ値を入れて change を発火するだけ(手で入力したときと同じ。保存・計算・履歴は元の欄をそのまま使う)。
//  1. 小さい数(回数・ランクなど)      … その場の「− 値 ＋」(steppify)
//  2. 大きい数(現HP・威力の下限など)  … 押すと入力パネルが開き、スライダーと数字キーで入力(openSingle。指で操作する端末だけ)
//  3. 6つの能力(努力値・ランク・個体値) … 表を押すと入力パネルが開き、全能力をまとめて入力(openGroup)
// 入力パネルは1つだけで、狭い画面では画面の下(計算結果の固定枠のすぐ上)、広い画面では表の下に出す。
(function(){
  'use strict';
  if(typeof document === 'undefined' || typeof document.addEventListener !== 'function' || typeof window.matchMedia !== 'function') return;
  var NAMES = { H:'HP', A:'こうげき', B:'ぼうぎょ', C:'とくこう', D:'とくぼう', S:'すばやさ', acc:'命中', eva:'回避', critical:'急所', lv:'Lv' };
  var PAGE_NAMES = { ev:'努力値', rank:'ランク', iv:'個体値' };
  function make(tag, cls, text){ var e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }
  function button(cls, text, label){ var b = make('button', cls, text); b.type = 'button'; if(label) b.setAttribute('aria-label', label); return b; }
  function coarse(){ return window.matchMedia('(pointer:coarse)').matches; }
  function narrow(){ return window.matchMedia('(max-width:78.125em)').matches; }
  function num(v){ var n = parseFloat(v); return isNaN(n) ? null : n; }
  function bound(el, name, fallback){ var n = num(el.getAttribute(name)); return n == null ? fallback : n; }
  var lastCost = 0;   // 直前の入力1回にかかった時間(ms)。連続入力の間隔を端末の速さに合わせる
  function commit(el, value){
    value = value == null ? '' : String(value);
    if(!el || el.disabled || el.value === value) return;
    var t = performance.now();
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles:true }));
    lastCost = performance.now() - t;
  }
  // 押している間くり返す。押した直後に1回、0.4秒後から連続。
  function holdRepeat(btn, fn){
    var timer = null;
    function stop(){ if(timer){ clearTimeout(timer); timer = null; } }
    function again(){ if(!btn.isConnected || btn.disabled){ stop(); return; } fn(); timer = setTimeout(again, Math.max(70, lastCost * 2)); }
    btn.addEventListener('pointerdown', function(e){
      if(e.button) return;
      e.stopPropagation();
      stop();
      timer = setTimeout(function(){ btn._held = true; again(); }, 400);
    });
    ['pointerup','pointercancel','pointerleave'].forEach(function(n){ btn.addEventListener(n, stop); });
    btn.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    btn.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation();
      if(btn._held){ btn._held = false; return; }   // 長押しで動かした分のあとのclickは数えない
      fn();
    });
  }

  // ---- 1. その場の「− 値 ＋」 ----
  function steppify(el){
    if(!el || el._damekeStep || !el.parentNode) return;
    var isSelect = el.tagName === 'SELECT';
    var wrap = make('span', 'dameke-num-step');
    var minus = button('dameke-num-btn', '−', '1つ下げる'), plus = button('dameke-num-btn', '＋', '1つ上げる');
    el.parentNode.insertBefore(wrap, el);
    wrap.appendChild(minus); wrap.appendChild(el); wrap.appendChild(plus);
    function pos(){ return isSelect ? el.selectedIndex : (num(el.value) == null ? bound(el, 'min', 0) : num(el.value)); }
    function lo(){ return isSelect ? 0 : bound(el, 'min', 0); }
    function hi(){ return isSelect ? el.options.length - 1 : bound(el, 'max', 99); }
    function sync(){ var p = pos(); minus.disabled = p <= lo(); plus.disabled = p >= hi(); }
    function step(d){
      var p = Math.max(lo(), Math.min(hi(), pos() + d));
      commit(el, isSelect ? el.options[p].value : p);
      sync();
    }
    holdRepeat(minus, function(){ step(-1); }); holdRepeat(plus, function(){ step(1); });
    el.addEventListener('change', sync);
    el._damekeStep = sync;
    steppers.push(sync);
    sync();
  }
  var steppers = [];
  // 履歴の呼び出し・攻防交代は change を出さずに書き換えるので、ときどき合わせる。
  setInterval(function(){ if(!document.hidden) steppers.forEach(function(s){ s(); }); }, 500);

  // ---- スライダー(線のどこを押しても、その位置の値になる) ----
  function slider(o){
    var s = make('div', 'dameke-num-slider'); s.setAttribute('role', 'slider'); s.tabIndex = 0;
    if(o.label) s.setAttribute('aria-label', o.label);
    var track = make('span', 'dameke-num-track'), fill = make('span', 'dameke-num-fill'), knob = make('span', 'dameke-num-knob');
    track.appendChild(fill); track.appendChild(knob); s.appendChild(track);
    var dragging = false, shown = null, timer = null, lastAt = 0;
    function paint(v){
      var lo = o.min(), hi = o.max(), r = hi > lo ? (v - lo) / (hi - lo) : 0;
      r = Math.max(0, Math.min(1, r)); shown = v;
      fill.style.width = knob.style.left = (r * 100) + '%';
      s.setAttribute('aria-valuemin', lo); s.setAttribute('aria-valuemax', hi); s.setAttribute('aria-valuenow', v);
    }
    function flush(){ if(timer){ clearTimeout(timer); timer = null; } lastAt = performance.now(); o.set(shown); }
    function move(e){
      var b = track.getBoundingClientRect(), lo = o.min(), hi = o.max();
      var v = Math.round(lo + Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (hi - lo));
      if(v === shown) return;
      paint(v); if(o.preview) o.preview(v);
      // 計算が軽いときは動かしている間も反映する。重いときは離したときだけ。
      if(lastCost > 90 || timer) return;
      timer = setTimeout(flush, Math.max(0, Math.max(60, lastCost * 2.5) - (performance.now() - lastAt)));
    }
    s.addEventListener('pointerdown', function(e){
      if(e.button) return;
      dragging = true; try{ s.setPointerCapture(e.pointerId); }catch(x){}
      s.classList.add('dameke-num-dragging'); move(e); e.preventDefault(); s.focus({ preventScroll:true });
    });
    s.addEventListener('pointermove', function(e){ if(dragging) move(e); });
    function end(){ if(!dragging) return; dragging = false; s.classList.remove('dameke-num-dragging'); flush(); }
    s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
    s.addEventListener('keydown', function(e){
      var d = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1 }[e.key], v = shown;
      if(d) v += d; else if(e.key === 'Home') v = o.min(); else if(e.key === 'End') v = o.max(); else return;
      e.preventDefault(); paint(Math.max(o.min(), Math.min(o.max(), v))); flush();
    });
    return { el:s, paint:function(v){ if(!dragging) paint(v == null ? o.min() : v); } };
  }

  // ---- 入力パネル ----
  var dock = null, body = null, state = null, syncTimer = null, lastPlace = null;
  function ensureDock(){
    if(dock) return;
    dock = make('div', 'dameke-dock'); dock.hidden = true; dock.setAttribute('role', 'group'); dock.setAttribute('aria-label', '数値の入力');
    document.body.appendChild(dock);
    if(window.ResizeObserver) new ResizeObserver(measure).observe(dock);
    window.addEventListener('resize', function(){ if(state) place(); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && state){ e.preventDefault(); close(); } });
  }
  function measure(){ document.documentElement.style.setProperty('--dameke-dock-h', (state && dock.classList.contains('dameke-dock-fixed') ? dock.offsetHeight : 0) + 'px'); }
  function place(){
    var fixed = narrow() || !state.inlineHost;
    dock.classList.toggle('dameke-dock-fixed', fixed);
    var calc = document.getElementById('panel-calculator');
    dock.classList.toggle('dameke-dock-over-result', fixed && !!(calc && !calc.hidden));
    var host = fixed ? null : state.inlineHost();
    if(host){ if(host.nextSibling !== dock) host.parentNode.insertBefore(dock, host.nextSibling); }
    else if(dock.parentNode !== document.body) document.body.appendChild(dock);
    measure();
  }
  // 開いたとき、押した欄がパネルに隠れていれば見える位置まで動かす。
  function reveal(){
    if(!state || !dock.classList.contains('dameke-dock-fixed')) return;
    var a = state.anchor && state.anchor(); if(!a) return;
    var r = a.getBoundingClientRect(), limit = window.innerHeight - dock.offsetHeight - (parseFloat(getComputedStyle(dock).bottom) || 0) - 10, top = 60;
    if(r.bottom > limit) window.scrollBy({ top: Math.min(r.bottom - limit, r.top - top), behavior:'smooth' });
    else if(r.top < top) window.scrollBy({ top: r.top - top, behavior:'smooth' });
  }
  function close(){
    if(!state) return;
    if(state.apply) state.apply();
    var s = state; state = null;
    dock.hidden = true; dock.textContent = ''; clearInterval(syncTimer); measure();
    if(dock.parentNode !== document.body) document.body.appendChild(dock);
    if(s.onClose) s.onClose();
  }
  function open(s){
    ensureDock();
    if(state && state.onClose && state.id !== s.id) state.onClose();
    state = s;
    dock.className = 'dameke-dock' + (s.side ? ' dameke-dock-' + s.side : '');
    dock.hidden = false;
    build(); place();
    clearInterval(syncTimer);
    syncTimer = setInterval(function(){ if(!state) return; if(!state.alive()){ close(); return; } refresh(); }, 300);
    requestAnimationFrame(reveal);
  }
  function refresh(){ if(state && state.refresh) state.refresh(); }
  function headRow(){
    var h = make('div', 'dameke-dock-head');
    var x = button('dameke-dock-close', '✕', '閉じる'); x.addEventListener('click', close);
    return { el:h, end:function(){ h.appendChild(x); } };
  }
  function build(){
    dock.textContent = '';
    if(state.keypad) buildKeypad(); else buildGroup();
    refresh();
  }

  // 数字キー。target = { label, sub, get, set, min, max, soft, empty, decimal, next, done }
  function buildKeypad(){
    var t = state.keypad, buf = null;
    var head = headRow();
    head.el.appendChild(make('span', 'dameke-dock-title', t.label));
    if(t.min != null && t.max != null) head.el.appendChild(make('span', 'dameke-dock-note', t.min + '〜' + t.max));
    head.end(); dock.appendChild(head.el);
    var line = make('div', 'dameke-dock-single');
    var minus = button('dameke-num-btn', '−', '1下げる'), plus = button('dameke-num-btn', '＋', '1上げる'), val = make('output', 'dameke-dock-value');
    var sHi = t.soft != null ? t.soft : t.max, sl = null;
    function clamp(v){ if(v == null) return null; if(t.min != null) v = Math.max(t.min, v); if(t.max != null) v = Math.min(t.max, v); return v; }
    function cur(){ var v = num(t.get()); return v == null ? null : v; }
    function put(v){ buf = null; t.set(clamp(v)); show(); }
    function base(){ var v = cur(); return v != null ? v : (t.emptyAs != null ? t.emptyAs : (t.min || 0)); }
    var st = t.decimal ? 0.1 : 1;
    function step(d){ put(Math.round((base() + d * st) * 100) / 100); }
    holdRepeat(minus, function(){ step(-1); }); holdRepeat(plus, function(){ step(1); });
    line.appendChild(val); line.appendChild(minus);
    if(t.min != null && sHi != null && sHi - t.min <= 800 && !t.decimal){
      sl = slider({ label:t.label, min:function(){ return t.min; }, max:function(){ return sHi; }, set:put, preview:function(v){ buf = null; val.textContent = v; } });
      line.appendChild(sl.el);
    } else line.classList.add('dameke-dock-single-noslider');
    line.appendChild(plus); dock.appendChild(line);
    function show(){ var c = cur(); val.textContent = buf != null ? (buf || '0') : (c == null ? (t.emptyText || '-') : c); val.classList.toggle('dameke-dock-typing', buf != null); if(sl && buf == null) sl.paint(c == null && t.emptyAs != null ? t.emptyAs : c); }
    // 入力の途中の数字は表示だけ。「決定」「次へ」か、閉じる・ほかの操作で確定する。
    function apply(){ if(buf == null) return; var v = num(buf); buf = null; if(v != null) t.set(clamp(v)); }
    function press(k){
      if(k === 'back'){ var s0 = buf != null ? buf : String(cur() == null ? '' : cur()); buf = s0.slice(0, -1); show(); return; }
      var s = (buf == null ? '' : buf) + k;
      if(k === '.' && (buf || '').indexOf('.') >= 0) return;
      s = s.replace(/^0+(?=\d)/, '');
      if(t.max != null && num(s) > t.max) s = String(t.max);
      buf = s; show();
    }
    var pad = make('div', 'dameke-dock-pad');
    function key(text, cls, fn, label){ var b = button('dameke-dock-key' + (cls ? ' ' + cls : ''), text, label); b.addEventListener('click', fn); pad.appendChild(b); }
    ['1','2','3'].forEach(function(k){ key(k, '', function(){ press(k); }); });
    key('⌫', 'dameke-dock-key-sub', function(){ press('back'); }, '1文字消す');
    ['4','5','6'].forEach(function(k){ key(k, '', function(){ press(k); }); });
    if(t.empty) key(t.emptyKey || '空欄', 'dameke-dock-key-sub', function(){ buf = null; t.set(null); show(); });
    else key('最小', 'dameke-dock-key-sub', function(){ put(t.min || 0); });
    ['7','8','9'].forEach(function(k){ key(k, '', function(){ press(k); }); });
    if(sHi != null) key('最大', 'dameke-dock-key-sub', function(){ put(sHi); }); else pad.appendChild(make('span'));
    if(t.decimal) key('.', '', function(){ press('.'); });
    else pad.appendChild(make('span'));
    key('0', '', function(){ press('0'); });
    if(t.next) key('次へ', 'dameke-dock-key-sub', function(){ apply(); t.next(); }); else pad.appendChild(make('span'));
    key('決定', 'dameke-dock-key-ok', function(){ apply(); t.done(); });
    dock.appendChild(pad);
    state.refresh = function(){ if(buf == null) show(); };
    state.apply = apply;
  }

  // 6能力の表。state.pages = [{ key:'ev'|'rank'|'iv', rows:[{ key, el(), actual() }] }]
  function buildGroup(){
    var g = state, page = g.pages.filter(function(p){ return p.key === g.page; })[0] || g.pages[0];
    g.page = page.key; g.apply = null;
    var head = headRow();
    if(g.title) head.el.appendChild(make('span', 'dameke-dock-title', g.title));
    if(g.pages.length > 1){
      var tabs = make('div', 'dameke-dock-tabs');
      g.pages.forEach(function(p){
        var b = button('dameke-dock-tab' + (p === page ? ' active' : ''), PAGE_NAMES[p.key]);
        b.setAttribute('aria-pressed', p === page ? 'true' : 'false');
        b.addEventListener('click', function(){ g.page = p.key; g.focus = null; build(); if(g.onChange) g.onChange(); });
        tabs.appendChild(b);
      });
      head.el.appendChild(tabs);
    } else if(!g.title) head.el.appendChild(make('span', 'dameke-dock-title', PAGE_NAMES[page.key]));
    var rest = make('span', 'dameke-dock-note'); head.el.appendChild(rest);
    head.end(); dock.appendChild(head.el);
    var list = make('div', 'dameke-dock-rows dameke-dock-rows-' + page.key + (page.rows.some(function(r){ return r.actual; }) ? ' dameke-dock-rows-actual' : ''));
    dock.appendChild(list);
    var painters = page.rows.map(function(r){ return page.key === 'rank' ? rankRow(r) : barRow(r, page); });
    painters.forEach(function(p){ list.appendChild(p.el); });
    if(page.key === 'ev' && page.rows[0].actual){
      var cap = make('div', 'dameke-dock-row dameke-dock-cap');
      ['', '', '', '', '努力値', '実数値'].forEach(function(t){ cap.appendChild(make('span', '', t)); });
      list.insertBefore(cap, list.firstChild);
    }
    if(page.key === 'rank'){
      var z = button('dameke-dock-reset', 'すべて±0'); z.addEventListener('click', function(){ page.rows.forEach(function(r){ commit(r.el(), 0); }); refresh(); });
      list.appendChild(z);
    }
    g.refresh = function(){
      painters.forEach(function(p){ p.paint(); });
      if(page.key === 'ev'){
        var total = 0; page.rows.forEach(function(r){ total += num(r.el() && r.el().value) || 0; });
        rest.textContent = '残り ' + (66 - total); rest.classList.toggle('dameke-dock-over', total > 66);
      } else rest.textContent = '';
    };
  }
  function rowLabel(r){
    var l = make('span', 'dameke-dock-label', r.key.length === 1 ? r.key : NAMES[r.key]);
    if(state.natureClass) l.setAttribute('data-dock-stat', r.key);
    return l;
  }
  // 値の欄。指で操作する端末では数字キーを開き、それ以外ではそのまま文字を打てる。
  function valueCell(r, page, kind){
    var inp = make('input', 'dameke-dock-cell'); inp.type = 'text'; inp.autocomplete = 'off'; inp.setAttribute('enterkeyhint', 'done');
    inp.setAttribute('aria-label', NAMES[r.key] + ' ' + (kind === 'actual' ? '実数値' : (r.key === 'lv' ? 'レベル' : PAGE_NAMES[page.key])));
    var src = kind === 'actual' ? r.actual : r.el;
    var touch = coarse();
    inp.inputMode = touch ? 'none' : 'numeric'; inp.readOnly = touch;
    inp.addEventListener('click', function(){ if(touch) keypadFor(r, page, kind); });
    if(!touch){
      inp.addEventListener('focus', function(){ inp.select(); });
      inp.addEventListener('input', function(e){ e.stopPropagation(); var d = inp.value.normalize('NFKC').replace(/[^0-9]/g, ''); if(inp.value !== d) inp.value = d; });
      inp.addEventListener('change', function(e){ e.stopPropagation(); setFrom(src(), inp.value); inp.blur(); refresh(); });
      inp.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); setFrom(src(), inp.value); refresh(); inp.select(); } });
    }
    return inp;
  }
  function setFrom(el, text){
    if(!el) return;
    var v = num(text), lo = bound(el, 'min', 0), hi = bound(el, 'max', 999);
    if(v == null){ if(el.hasAttribute('data-num-empty')) commit(el, ''); return; }
    commit(el, Math.max(lo, Math.min(hi, Math.round(v))));
  }
  function keypadFor(r, page, kind){
    var g = state, src = kind === 'actual' ? r.actual : r.el, el = src(); if(!el) return;
    var i = page.rows.indexOf(r), nx = page.rows[(i + 1) % page.rows.length];
    function back(){ g.keypad = null; build(); }
    g.keypad = {
      label: (r.key.length === 1 ? r.key + ' ' : '') + (r.key === 'lv' ? 'レベル' : NAMES[r.key]) + (r.key === 'lv' ? '' : ' ' + (kind === 'actual' ? '実数値' : PAGE_NAMES[page.key])),
      get:function(){ var e = src(); return e ? e.value : ''; }, set:function(v){ commit(src(), v); },
      min:bound(el, 'min', 0), max:bound(el, 'max', kind === 'actual' ? 999 : 32),
      empty:kind !== 'actual' && el.hasAttribute('data-num-empty'), emptyKey:'指定なし', emptyAs:0,
      next:function(){ keypadFor(nx, page, kind); }, done:back
    };
    build();
  }
  function barRow(r, page){
    var row = make('div', 'dameke-dock-row');
    var lab = rowLabel(r), minus = button('dameke-num-btn', '−', NAMES[r.key] + 'を1下げる'), plus = button('dameke-num-btn', '＋', NAMES[r.key] + 'を1上げる');
    var cell = valueCell(r, page, 'value'), act = r.actual ? valueCell(r, page, 'actual') : null;
    function lo(){ var e = r.el(); return e ? bound(e, 'min', 0) : 0; } function hi(){ var e = r.el(); return e ? bound(e, 'max', 32) : 32; }
    function cur(){ var e = r.el(); return e ? num(e.value) : null; }
    function step(d){ var c = cur(); commit(r.el(), Math.max(lo(), Math.min(hi(), c == null ? (d > 0 ? 1 : 0) : c + d))); refresh(); }
    holdRepeat(minus, function(){ step(-1); }); holdRepeat(plus, function(){ step(1); });
    var sl = slider({ label:NAMES[r.key], min:lo, max:hi, set:function(v){ commit(r.el(), v); refresh(); }, preview:function(v){ cell.value = v; } });
    [lab, minus, sl.el, plus, cell].forEach(function(e){ row.appendChild(e); }); if(act) row.appendChild(act);
    return { el:row, paint:function(){
      var c = cur(), dragging = sl.el.classList.contains('dameke-num-dragging');
      sl.paint(c); minus.disabled = c != null && c <= lo(); plus.disabled = c != null && c >= hi();
      if(document.activeElement !== cell && !dragging) cell.value = c == null ? '-' : c;
      if(act && document.activeElement !== act){ var e = r.actual(); act.value = e ? e.value : ''; }
      row.classList.toggle('dameke-dock-row-on', state && state.focus === r.key);
      if(state && state.natureClass) lab.className = 'dameke-dock-label ' + state.natureClass(r.key);
    } };
  }
  function signed(n){ return n > 0 ? '+' + n : String(n); }
  function rankRow(r){
    var row = make('div', 'dameke-dock-rank');
    var minus = button('dameke-num-btn', '−', NAMES[r.key] + 'ランクを1下げる'), plus = button('dameke-num-btn', '＋', NAMES[r.key] + 'ランクを1上げる'), val = make('output', 'dameke-dock-rankval');
    var zero = button('dameke-dock-zero', '±0', NAMES[r.key] + 'ランクを0に戻す');
    function cur(){ var e = r.el(); return e ? num(e.value) || 0 : 0; }
    function step(d){ var e = r.el(); commit(e, Math.max(bound(e, 'min', -6), Math.min(bound(e, 'max', 6), cur() + d))); refresh(); }
    holdRepeat(minus, function(){ step(-1); }); holdRepeat(plus, function(){ step(1); });
    zero.addEventListener('click', function(){ commit(r.el(), 0); refresh(); });
    [rowLabel(r), minus, val, plus, zero].forEach(function(e){ row.appendChild(e); });
    return { el:row, paint:function(){
      var c = cur(), e = r.el();
      val.textContent = signed(c); val.classList.toggle('dameke-statgrid-rank-up', c > 0); val.classList.toggle('dameke-statgrid-rank-down', c < 0);
      minus.disabled = !e || c <= bound(e, 'min', -6); plus.disabled = !e || c >= bound(e, 'max', 6); zero.disabled = c === 0;
      row.classList.toggle('dameke-dock-row-on', state && state.focus === r.key);
    } };
  }

  // ---- 2. 1つの数。指で操作する端末では、数値欄を押すと標準のキーボードの代わりに入力パネルを開く ----
  function openSingle(el){
    var lab = el.closest('label'), text = el.getAttribute('data-num-label') || '';
    if(!text && lab) text = Array.prototype.filter.call(lab.childNodes, function(n){ return n.nodeType === 3 || (n.nodeType === 1 && n.tagName === 'SPAN' && !n.querySelector('input,select')); }).map(function(n){ return n.textContent.trim(); }).join('');
    if(!text) text = el.placeholder || el.getAttribute('aria-label') || '数値';
    var step = el.getAttribute('step'), soft = num(el.getAttribute('data-num-soft'));
    el.classList.add('dameke-num-editing');
    open({ id:el, single:true, side:null, anchor:function(){ return el; }, alive:function(){ return el.isConnected && !!el.getClientRects().length && !el.disabled; },
      onClose:function(){ el.classList.remove('dameke-num-editing'); },
      keypad:{ label:text, get:function(){ return el.value; }, set:function(v){ commit(el, v); },
        min:num(el.getAttribute('min')), max:num(el.getAttribute('max')), soft:soft, emptyAs:soft, emptyText:'空欄',
        empty:!!el.placeholder || el.hasAttribute('data-num-empty'), decimal:!!step && step !== '1', next:null, done:close } });
  }
  function isSingle(t){ return t && t.tagName === 'INPUT' && t.type === 'number' && !t.disabled && !t._damekeStep; }
  document.addEventListener('pointerdown', function(e){
    // 打ちかけの数字は、パネルの外を押したら確定する。
    if(state && state.apply && !dock.contains(e.target)) state.apply();
    if(isSingle(e.target) && coarse()){ e.target.readOnly = true; e.target.inputMode = 'none'; }
  }, true);
  document.addEventListener('click', function(e){
    var t = e.target; if(!t || !t.closest) return;
    var cell = t.closest('[data-num]'), scope = cell && cell.closest('[data-num-scope]');
    if(scope){ openScope(scope, cell); return; }
    if(isSingle(t) && coarse()){ openSingle(t); return; }
    // 1つの数の入力中に、パネルの外を押したら閉じる(6能力の表は、簡易入力などと一緒に使うので閉じない)。
    if(state && state.single && !dock.contains(t)) close();
  });

  // ---- 3. 6つの能力 ----
  function openGroup(g){ g.keypad = null; open(g); if(g.onChange) g.onChange(); }
  // 表の入力欄に data-num="ev:A" / "actual:A" / "iv:A" / "iv:lv"、それを含む作り直されない枠に data-num-scope を
  // 付けておくと、その表をまとめて入力パネルで扱う(表が作り直されても、欄はそのつど探し直す)。
  function openScope(scope, cell){
    var p = cell.getAttribute('data-num').split(':'), kind = p[0] === 'actual' ? 'ev' : p[0];
    if(!coarse() && cell.tagName === 'INPUT' && narrow() === false && state && state.id === scope && state.page === kind) return;
    function find(k, s){ return scope.querySelector('[data-num="' + k + ':' + s + '"]'); }
    function row(k, s){ return find(k, s) ? { key:s, el:function(){ return find(k, s); }, actual:k === 'ev' && find('actual', s) ? function(){ return find('actual', s); } : null } : null; }
    var pages = [['ev', ['H','A','B','C','D','S']], ['iv', ['lv','H','A','B','C','D','S']]].map(function(d){ return { key:d[0], rows:d[1].map(function(s){ return row(d[0], s); }).filter(Boolean) }; }).filter(function(x){ return x.rows.length; });
    openGroup({ id:scope, page:kind, focus:p[1], pages:pages,
      anchor:function(){ var c = find(p[0], p[1]); return c && (c.closest('.dameke-num-table') || c.parentNode.parentNode); },
      alive:function(){ return scope.isConnected && !!scope.getClientRects().length && pages.every(function(x){ return !!x.rows[0].el(); }); },
      inlineHost:function(){ return scope.querySelector('[data-num-slot]') || scope; } });
    // 指で操作する端末では、欄に標準のキーボードを出さない。
    if(coarse() && cell.tagName === 'INPUT') cell.blur();
  }

  window.DAMEKE_NUM = { steppify:steppify, openGroup:openGroup, openSingle:openSingle, close:close, refresh:refresh, current:function(){ return state; } };

  // ---- 1行に収まらない文字を縮める(折り返しで枠の高さが変わらないようにする) ----
  window.DAMEKE_FIT = function(el, min){
    if(!el) return;
    el.style.fontSize = ''; el.style.lineHeight = '';
    // 幅は小数まで測る(整数の scrollWidth では、1px未満のはみ出しを見落として「…」になる)。
    var cs = getComputedStyle(el), w = el.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth), r = document.createRange(); r.selectNodeContents(el);
    var s = r.getBoundingClientRect().width;
    if(!w || s <= w - 0.5) return;
    el.style.lineHeight = getComputedStyle(el).lineHeight;   // 文字を縮めても行の高さは変えない
    el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * Math.max(min || 0.7, (w / s) * 0.985)).toFixed(2) + 'px';
  };

  // ---- 欄・表示の文字を、枠の大きさを変えずに収める ----
  // 枠の幅は CSS で固定し、入っている値が長いときだけ文字を縮める(折り返し・途中で切れるのを防ぐ)。
  // 値はプログラムからも書き換わる(呼び出し・攻防交代)ので、値と幅が前と違うときだけ測り直す。
  var FIELDS = '.v082h-search-input,.dameke-tool-panel select';
  var LINES = '.dameke-history-title,.dameke-history-move-line,.dameke-history-infoline,.dameke-history-infoline2,.v082h-ability-chip,.v091-form-chip,.v082h-result-value,.v082h-result-key,.dameke-history-focus-row > *,.dameke-party-move-cell,.dameke-party-chip,.dameke-party-member-head .dameke-pokemon-card-sub,.dameke-party-member-head .dameke-party-tera-row';
  var pen = null;
  function textWidth(text, cs){
    if(!pen) pen = document.createElement('canvas').getContext('2d');
    pen.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    return pen.measureText(text).width;
  }
  function fitField(el){
    var w = el.clientWidth; if(!w) return;
    var typing = el.tagName === 'INPUT' && document.activeElement === el;
    var text = el.tagName === 'SELECT' ? (el.selectedIndex >= 0 ? el.options[el.selectedIndex].textContent : '') : (el.value || el.placeholder || '');
    var key = (typing ? '*' : text) + '|' + w;
    if(el._fitKey === key) return;
    el._fitKey = key;
    el.style.fontSize = ''; el.style.height = '';
    if(typing || !text) return;   // 入力中は元の大きさ(iPhoneで画面が拡大されない16px)のまま
    var cs = getComputedStyle(el), room = w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (el.tagName === 'SELECT' && cs.appearance !== 'none' ? 20 : 1);
    var need = textWidth(text, cs);
    if(need <= room || room <= 0) return;
    el.style.height = el.offsetHeight + 'px';   // 文字を縮めても枠の高さは変えない
    el.style.fontSize = Math.max(7, parseFloat(cs.fontSize) * room / need * 0.99).toFixed(2) + 'px';
  }
  function fitAll(){
    if(document.hidden) return;
    document.querySelectorAll('.dameke-tool-panel:not([hidden])').forEach(function(p){
      p.querySelectorAll(FIELDS).forEach(fitField);
      p.querySelectorAll(LINES).forEach(function(el){
        var w = el.clientWidth; if(!w) return;
        var key = el.textContent + '|' + w; if(el._fitKey === key) return;
        el._fitKey = key; window.DAMEKE_FIT(el, .4);
      });
    });
  }
  var fitQueued = false;
  function queueFit(){ if(fitQueued) return; fitQueued = true; requestAnimationFrame(function(){ fitQueued = false; fitAll(); }); }
  ['change','click','focusin','focusout'].forEach(function(n){ document.addEventListener(n, queueFit); });
  window.addEventListener('resize', queueFit);
  setInterval(fitAll, 400);
  window.__damekeFitAll = fitAll;
})();
