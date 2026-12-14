(function (global) {
  'use strict';

  var SPEAKER_VARS = ['var(--sp-0)', 'var(--sp-1)', 'var(--sp-2)', 'var(--sp-3)', 'var(--sp-4)', 'var(--sp-5)'];
  var MAX_RENDERED_TURNS = 250;
  var QUESTION_STARTERS_RE = /^(wie|wat|waar|wanneer|waarom|hoe|welke|kunnen|kan|mag|moet|wil|zou|heb|hebt|heeft|ben|bent|is|zijn|doet|doe|who|what|where|when|why|how|which|can|could|may|might|must|will|would|do|does|did|is|are|was|were|have|has)\b/i;

  function applyThemeAttr(theme) {
    var val = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', val);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', val === 'light' ? '#f8f5f0' : '#100d0b');
    return val;
  }

  try {
    var initialTheme = localStorage.getItem('hearable_theme');
    if (initialTheme === 'light' || initialTheme === 'dark') {
      applyThemeAttr(initialTheme);
    }
  } catch (e) {}

  function initTheme(toggleEl) {
    var theme = 'dark';
    try {
      var saved = localStorage.getItem('hearable_theme');
      if (saved === 'light' || saved === 'dark') theme = saved;
    } catch (e) {}

    var SUN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
    var MOON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

    function render(val) {
      theme = applyThemeAttr(val);
      if (toggleEl) {
        toggleEl.innerHTML = theme === 'dark' ? SUN_SVG : MOON_SVG;
        toggleEl.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
      }
    }

    render(theme);

    if (toggleEl) {
      toggleEl.addEventListener('click', function () {
        var next = theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('hearable_theme', next); } catch (e) {}
        render(next);
      });
    }

    return {
      getTheme: function () { return theme; },
      apply: render
    };
  }

  function formatDuration(seconds) {
    var s = Math.max(0, Math.floor(seconds || 0));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function formatSentence(text) {
    var s = (text || '').trim().replace(/\s+/g, ' ');
    if (!s) return '';
    s = s.replace(/(\S+\s+\S+\s+\S+)\s+(want|maar|omdat|zodat|hoewel|terwijl|tenzij|because|although|though)\b/gi, function (m, before, conj) {
      if (/[,.;:!?]$/.test(before)) return m;
      return before + ', ' + conj;
    });
    if (!/[.!?…]$/.test(s)) {
      s += QUESTION_STARTERS_RE.test(s) ? '?' : '.';
    }
    return s;
  }

  function detectLang() {
    try {
      var saved = localStorage.getItem('hearable_lang');
      if (saved === 'nl' || saved === 'en') return saved;
    } catch (e) {}
    var langs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'en'];
    for (var i = 0; i < langs.length; i++) {
      var l = (langs[i] || '').toLowerCase();
      if (l.indexOf('nl') === 0 || /-nl\b/.test(l)) return 'nl';
    }
    return 'en';
  }

  function speechLocaleFor(l) {
    var nav = (navigator.language || '').toLowerCase();
    if (l === 'nl') {
      return nav.indexOf('nl-') === 0 ? navigator.language : 'nl-NL';
    }
    return (nav.indexOf('en-') === 0 && nav !== 'en-nl') ? navigator.language : 'en-US';
  }

  var HTML_ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return HTML_ESCAPE_MAP[ch];
    });
  }

  function createTranscript(containerEl, emptyEl, options) {
    options = options || {};
    var speakerColors = {};
    var speakerOrder = [];
    var turns = [];
    var activeInterims = {};
    var jumpBtnEl = options.jumpBtnEl || null;
    var newestFirst = !!options.newestFirst;
    var scrollEl = options.scrollEl || containerEl;

    function colorFor(name) {
      if (!(name in speakerColors)) {
        speakerColors[name] = SPEAKER_VARS[speakerOrder.length % SPEAKER_VARS.length];
        speakerOrder.push(name);
      }
      return speakerColors[name];
    }

    function notifyChange() {
      if (emptyEl) emptyEl.classList.toggle('hidden', turns.length > 0);
      if (options.onTurnsChange) options.onTurnsChange(turns);
    }

    function isNearLatest() {
      if (newestFirst) return scrollEl.scrollTop < 120;
      return scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 120;
    }

    function updateJumpBtn() {
      if (!jumpBtnEl) return;
      var show = turns.length > 0 && !isNearLatest();
      jumpBtnEl.classList.toggle('hidden', !show);
    }

    scrollEl.addEventListener('scroll', updateJumpBtn, { passive: true });
    if (jumpBtnEl) {
      jumpBtnEl.addEventListener('click', function () {
        scrollEl.scrollTop = newestFirst ? 0 : scrollEl.scrollHeight;
        updateJumpBtn();
      });
    }

    var scrollPending = false;
    function scrollDown() {
      if (!isNearLatest()) {
        updateJumpBtn();
        return;
      }
      if (scrollPending) return;
      scrollPending = true;
      requestAnimationFrame(function () {
        scrollPending = false;
        scrollEl.scrollTop = newestFirst ? 0 : scrollEl.scrollHeight;
        updateJumpBtn();
      });
    }

    function renderNewTurn(name, timeOverride) {
      var color = colorFor(name);
      var wrap = document.createElement('div');
      wrap.className = options.wrapClass || 'flex gap-3 pl-3 border-l-2';
      if (!options.wrapClass) {
        wrap.style.borderLeftColor = color;
      } else {
        var bar = document.createElement('span');
        bar.className = 'turn-bar';
        bar.setAttribute('aria-hidden', 'true');
        bar.style.background = color;
        wrap.appendChild(bar);
      }

      var body = document.createElement('div');
      body.className = 'min-w-0 flex-1';

      var head = document.createElement('div');
      head.className = 'flex items-center gap-2 mb-0.5';

      var dot = document.createElement('span');
      dot.className = options.dotClass || 'w-2.5 h-2.5 rounded-full flex-shrink-0';
      dot.style.background = color;

      var nameEl = document.createElement('span');
      nameEl.className = options.headClass || 'font-medium text-sm';
      nameEl.style.color = color;
      nameEl.setAttribute('dir', 'auto');
      nameEl.textContent = name;

      head.appendChild(dot);
      head.appendChild(nameEl);

      var time = timeOverride || new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      if (options.showTime) {
        var timeEl = document.createElement('span');
        timeEl.className = 'text-xs th-text-muted tabular-nums';
        timeEl.textContent = time;
        head.appendChild(timeEl);
      }

      var textEl = document.createElement('p');
      textEl.className = options.textClass || 'text';
      textEl.setAttribute('dir', 'auto');

      body.appendChild(head);
      body.appendChild(textEl);
      wrap.appendChild(body);
      if (newestFirst && containerEl.insertBefore && containerEl.firstChild) {
        containerEl.insertBefore(wrap, containerEl.firstChild);
      } else {
        containerEl.appendChild(wrap);
      }

      while (containerEl.children.length > MAX_RENDERED_TURNS) {
        var edgeChild = newestFirst ? containerEl.lastElementChild : containerEl.firstElementChild;
        if (!edgeChild) break;
        containerEl.removeChild(edgeChild);
      }

      var turn = { name: name, text: '', interimText: '', lastFinal: '', dotEl: dot, textEl: textEl, time: time, marks: [] };
      turns.push(turn);
      while (turns.length > MAX_RENDERED_TURNS) {
        turns.shift();
      }
      notifyChange();
      return turn;
    }

    function clearInterimTimer(name) {
      var entry = activeInterims[name];
      if (entry && entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
    }

    function ensureActiveTurn(name) {
      var entry = activeInterims[name];
      if (entry && entry.turn && turns.indexOf(entry.turn) !== -1) {
        return entry.turn;
      }
      var last = turns[turns.length - 1];
      var turn = (last && last.name === name) ? last : renderNewTurn(name);
      activeInterims[name] = { turn: turn, timer: null };
      return turn;
    }

    function uncertainLabel() {
      var v = options.uncertainLabel;
      if (typeof v === 'function') return v();
      return v || 'Unsure transcription';
    }

    function renderTurnText(turn) {
      if (turn.interimText) {
        turn.textEl.innerHTML = (turn.text ? escapeHtml(turn.text) + ' ' : '') +
          '<span class="italic th-text-muted">' + escapeHtml(turn.interimText) + '</span>';
        return;
      }
      if (!turn.marks.length) {
        turn.textEl.textContent = turn.text;
        return;
      }
      var html = '';
      var pos = 0;
      for (var i = 0; i < turn.marks.length; i++) {
        var m = turn.marks[i];
        if (m.start > pos) html += escapeHtml(turn.text.slice(pos, m.start));
        html += '<span class="uncertain" title="' + escapeHtml(uncertainLabel()) + '">' +
          escapeHtml(turn.text.slice(m.start, m.end)) + '</span>';
        pos = m.end;
      }
      if (pos < turn.text.length) html += escapeHtml(turn.text.slice(pos));
      turn.textEl.innerHTML = html;
    }

    function clearSpeakerState(name) {
      var entry = activeInterims[name];
      if (!entry) return;
      clearInterimTimer(name);
      var turn = entry.turn;
      turn.interimText = '';
      turn.dotEl.classList.remove('animate-pulse');
      renderTurnText(turn);
      delete activeInterims[name];
    }

    function setSpeaking(name, active) {
      if (!name) return;
      if (!active) {
        clearSpeakerState(name);
        return;
      }
      var turn = ensureActiveTurn(name);
      if (!turn.interimText && !turn.text) {
        turn.interimText = '…';
        renderTurnText(turn);
      }
      turn.dotEl.classList.add('animate-pulse', 'motion-reduce:animate-none');
      clearInterimTimer(name);
      activeInterims[name].timer = setTimeout(function () {
        clearSpeakerState(name);
      }, 6000);
      scrollDown();
    }

    function setInterim(name, text) {
      var clean = (text || '').trim();
      if (!clean) return;
      var turn = ensureActiveTurn(name);
      turn.interimText = clean;
      renderTurnText(turn);
      turn.dotEl.classList.add('animate-pulse', 'motion-reduce:animate-none');
      clearInterimTimer(name);
      activeInterims[name].timer = setTimeout(function () {
        clearSpeakerState(name);
      }, 4500);
      scrollDown();
    }

    function appendFinal(name, text, timeOverride, opts) {
      var clean = (text || '').trim();
      if (!clean) return;
      var entry = activeInterims[name];
      var last = turns[turns.length - 1];
      var turn = (entry && entry.turn && turns.indexOf(entry.turn) !== -1)
        ? entry.turn
        : (last && last.name === name ? last : renderNewTurn(name, timeOverride));

      clearInterimTimer(name);
      delete activeInterims[name];
      turn.interimText = '';
      turn.dotEl.classList.remove('animate-pulse');

      if (turn.lastFinal && turn.lastFinal.toLowerCase() === clean.toLowerCase()) {
        renderTurnText(turn);
        return;
      }
      turn.lastFinal = clean;

      var markStart = turn.text ? turn.text.length + 1 : 0;
      if (turn.text) {
        if (/^[a-zàáâäèéêëìíîïòóôöùúûü]/.test(clean) && /\.$/.test(turn.text)) {
          turn.text = turn.text.slice(0, -1) + ', ' + clean;
        } else {
          turn.text = turn.text + ' ' + clean;
        }
      } else {
        turn.text = clean;
      }
      if (opts && typeof opts.confidence === 'number' && opts.confidence < 0.55) {
        turn.marks.push({ start: markStart, end: turn.text.length });
      }
      renderTurnText(turn);
      scrollDown();
    }

    function applyHistory(items) {
      if (!Array.isArray(items) || items.length === 0 || turns.length > 0) return;
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item && item.tekst) {
          appendFinal(item.naam || options.defaultSpeaker || 'Speaker', item.tekst, item.time, { confidence: item.confidence });
        }
      }
    }

    function clear() {
      Object.keys(activeInterims).forEach(clearInterimTimer);
      activeInterims = {};
      turns = [];
      containerEl.innerHTML = '';
      notifyChange();
    }

    function getTurns() {
      return turns;
    }

    notifyChange();

    return {
      setSpeaking: setSpeaking,
      setInterim: setInterim,
      appendFinal: appendFinal,
      applyHistory: applyHistory,
      clear: clear,
      getTurns: getTurns
    };
  }

  function connectRoom(roomId, handlers, queryParams) {
    handlers = handlers || {};
    var params = queryParams || {};
    var ws = null;
    var retryTimer = null;
    var manualClose = false;

    function buildUrl() {
      var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      var qs = 'room=' + encodeURIComponent(roomId);
      if (params.role) qs += '&role=' + encodeURIComponent(params.role);
      if (params.key) qs += '&key=' + encodeURIComponent(params.key);
      if (params.pin) qs += '&pin=' + encodeURIComponent(params.pin);
      return proto + '//' + location.host + '/ws?' + qs;
    }

    function connect() {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      manualClose = false;
      ws = new WebSocket(buildUrl());
      ws.onopen = function () {
        if (handlers.onOpen) handlers.onOpen();
      };
      ws.onclose = function (ev) {
        if (handlers.onClose) handlers.onClose(ev);
        if (manualClose) return;
        if (ev && (ev.code === 4001 || ev.code === 4003 || ev.code === 4004)) return;
        retryTimer = setTimeout(connect, 2000);
      };
      ws.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (msg.type === 'history' && handlers.onHistory) {
            handlers.onHistory(msg.items);
          } else if (msg.type === 'room_state' && handlers.onRoomState) {
            handlers.onRoomState(msg);
          } else if (msg.type === 'result' && handlers.onResult) {
            handlers.onResult(msg);
          } else if (msg.type === 'speaking' && handlers.onSpeaking) {
            handlers.onSpeaking(msg);
          }
        } catch (e) {}
      };
    }

    connect();

    return {
      isOpen: function () {
        return !!(ws && ws.readyState === WebSocket.OPEN);
      },
      send: function (payload) {
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        ws.send(JSON.stringify(payload));
        return true;
      },
      reconnectWith: function (newParams) {
        params = newParams || params;
        manualClose = true;
        if (ws) {
          try { ws.close(); } catch (e) {}
        }
        connect();
      },
      getConnectionInfo: function () {
        return { roomId: roomId, params: params };
      }
    };
  }

  function keepScreenAwake() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    var lock = null;
    function acquire() {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(function (wl) {
        lock = wl;
        wl.addEventListener('release', function () { lock = null; });
      }).catch(function () {});
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !lock) acquire();
    });
    global.addEventListener('pageshow', function () {
      if (!lock) acquire();
    });
    acquire();
  }

  if ('serviceWorker' in navigator && global.isSecureContext) {
    global.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }

  /**
   * Bilingual strings shared by two or more pages. Pages merge their own
   * dictionary over this via withBaseI18n so a wording fix lands in one place.
   * Canonical values come from the speaker flow; a page may keep an override
   * key in its own dictionary when its copy intentionally differs.
   */
  var BASE_I18N = {
    en: {
      disconnStatus: "Reconnecting…",
      engineLocal: "Local AI",
      engineLocalHint: "Runs privately on your device.",
      engineSelect: "Speech recognition mode",
      engineServer: "Server AI",
      engineServerHint: "Streams in memory without storing audio.",
      engineWeb: "Standard",
      engineWebHint: "Uses your browser’s built-in speech.",
      contextWordsLabel: "Extra context words",
      contextWordsPlaceholder: "Extra words: names, terms…",
      invalidLink: "This link isn’t valid. Ask for a new one.",
      invalidPin: "Invalid or missing PIN.",
      jumpLatest: "Jump to latest ↓",
      largerText: "Increase text size",
      learnedContext: "Picked up",
      listening: "Listening…",
      loadingModel: "Loading Local AI…",
      micError: "Allow the microphone and tap again.",
      modelError: "Could not load Local AI.",
      nameError: "Please type your name first.",
      namePlaceholder: "Your name",
      navHome: "Home",
      networkError: "Speech service unreachable. Check your internet connection or try Local AI.",
      noisyRoom: "Noisy room",
      pinConnect: "OK",
      quickSend: "Send",
      roomEnded: "This conversation has ended.",
      roomLocked: "This conversation is locked.",
      smallerText: "Decrease text size",
      stop: "Stop",
      toggleTheme: "Switch light or dark theme",
      tuneRecognition: "Improve recognition",
      tuneWordsHint: "Words the transcriber often misses, like names or jargon.",
      unsupportedBrowser: "This browser doesn’t support speech recognition. Try Local AI or Chrome/Safari."
    },
    nl: {
      disconnStatus: "Opnieuw verbinden…",
      engineLocal: "Lokale AI",
      engineLocalHint: "Draait privé op je eigen apparaat.",
      engineSelect: "Spraakherkenning kiezen",
      engineServer: "Server AI",
      engineServerHint: "Streamt in het geheugen zonder audio-opslag.",
      engineWeb: "Standaard",
      engineWebHint: "Gebruikt de ingebouwde spraakherkenning.",
      contextWordsLabel: "Extra contextwoorden",
      contextWordsPlaceholder: "Extra woorden: namen, termen…",
      invalidLink: "Deze link is niet geldig. Vraag een nieuwe aan.",
      invalidPin: "Ongeldige of ontbrekende pincode.",
      jumpLatest: "Naar nieuwste ↓",
      largerText: "Tekst vergroten",
      learnedContext: "Meegenomen",
      listening: "Aan het luisteren…",
      loadingModel: "Lokale AI laden…",
      micError: "Sta de microfoon toe en tik opnieuw.",
      modelError: "Kon Lokale AI niet laden.",
      nameError: "Typ eerst je naam.",
      namePlaceholder: "Je naam",
      navHome: "Start",
      networkError: "Spraakdienst niet bereikbaar. Controleer je internet of probeer Lokale AI.",
      noisyRoom: "Rumoerige ruimte",
      pinConnect: "OK",
      quickSend: "Stuur",
      roomEnded: "Dit gesprek is beëindigd.",
      roomLocked: "Dit gesprek is vergrendeld.",
      smallerText: "Tekst verkleinen",
      stop: "Stop",
      toggleTheme: "Wissel licht of donker thema",
      tuneRecognition: "Herkenning verbeteren",
      tuneWordsHint: "Woorden die de herkenning vaak mist, zoals namen of jargon.",
      unsupportedBrowser: "Deze browser ondersteunt geen spraakherkenning. Probeer Lokale AI of Chrome/Safari."
    }
  };

  /**
   * Merge a page-specific dictionary over BASE_I18N. Page keys win, so a page
   * can override a shared string or add page-only strings.
   * @param {{en?: Object<string,string>, nl?: Object<string,string>}} pageDict
   * @returns {Record<string, Record<string,string>>}
   */
  function withBaseI18n(pageDict) {
    var merged = /** @type {Record<string, Record<string,string>>} */ ({});
    for (var lang in BASE_I18N) {
      merged[lang] = {};
      for (var k in BASE_I18N[lang]) merged[lang][k] = BASE_I18N[lang][k];
      var page = (pageDict && pageDict[lang]) || {};
      for (var pk in page) merged[lang][pk] = page[pk];
    }
    return merged;
  }

  function initI18n(I18N, toggleEl, onChange) {
    var lang = detectLang();
    var t = I18N[lang];

    function applyLang(newLang) {
      lang = newLang;
      t = I18N[lang];
      document.documentElement.lang = lang;
      document.querySelectorAll('[data-i18n]').forEach(function (el) {
        var key = el.getAttribute('data-i18n');
        if (t[key]) el.textContent = t[key];
      });
      document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
        var key = el.getAttribute('data-i18n-placeholder');
        if (t[key] && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
          el.placeholder = t[key];
        }
      });
      document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
        var key = el.getAttribute('data-i18n-aria');
        if (t[key]) el.setAttribute('aria-label', t[key]);
      });
      if (toggleEl) toggleEl.textContent = lang.toUpperCase();
      if (onChange) onChange(lang, t);
    }

    applyLang(lang);

    if (toggleEl) {
      toggleEl.addEventListener('click', function () {
        var next = lang === 'nl' ? 'en' : 'nl';
        try { localStorage.setItem('hearable_lang', next); } catch (e) {}
        applyLang(next);
      });
    }

    return {
      getLang: function () { return lang; },
      getDict: function () { return t; },
      apply: applyLang
    };
  }

  function downsampleTo16k(input, inputRate) {
    if (!inputRate || inputRate === 16000) return input;
    var ratio = inputRate / 16000;
    if (ratio < 1) {
      var upLen = Math.floor(input.length / ratio);
      var up = new Float32Array(upLen);
      for (var k = 0; k < upLen; k++) {
        var pos = k * ratio;
        var idx = Math.floor(pos);
        var frac = pos - idx;
        var s0 = input[idx];
        var s1 = idx + 1 < input.length ? input[idx + 1] : s0;
        up[k] = s0 + (s1 - s0) * frac;
      }
      return up;
    }
    var outLength = Math.floor(input.length / ratio);
    var result = new Float32Array(outLength);
    for (var i = 0; i < outLength; i++) {
      var start = Math.floor(i * ratio);
      var end = Math.min(input.length, Math.floor((i + 1) * ratio));
      if (end <= start) end = Math.min(input.length, start + 1);
      var sum = 0;
      for (var j = start; j < end; j++) sum += input[j];
      result[i] = sum / (end - start);
    }
    return result;
  }

  function mergeAudioChunks(chunks, totalSamples) {
    var merged = new Float32Array(totalSamples);
    var offset = 0;
    for (var i = 0; i < chunks.length; i++) {
      merged.set(chunks[i], offset);
      offset += chunks[i].length;
    }
    return merged;
  }

  function mergeAndCheckVoice(chunks, totalSamples, minRms) {
    var merged = mergeAudioChunks(chunks, totalSamples);
    var sumSq = 0;
    for (var j = 0; j < merged.length; j++) sumSq += merged[j] * merged[j];
    var rms = Math.sqrt(sumSq / Math.max(1, totalSamples));
    return rms > (minRms || 0.008) ? merged : null;
  }

  function takeTailSamples(pcm, maxSamples) {
    if (!pcm || pcm.length === 0 || maxSamples <= 0) return new Float32Array(0);
    if (pcm.length <= maxSamples) return pcm.slice();
    return pcm.slice(pcm.length - maxSamples);
  }

  function normalizeWord(w) {
    return String(w || '').toLowerCase().replace(/^[^\w\u00C0-\u024F]+|[^\w\u00C0-\u024F]+$/g, '');
  }

  function dedupeOverlap(prevText, nextText) {
    var nextTrimmed = String(nextText || '').trim();
    if (!prevText || !nextTrimmed) return nextTrimmed;
    var prevWords = String(prevText).trim().split(/\s+/);
    var nextWords = nextTrimmed.split(/\s+/);
    var maxCheck = Math.min(4, prevWords.length, nextWords.length);
    for (var overlap = maxCheck; overlap >= 1; overlap--) {
      var matched = true;
      for (var i = 0; i < overlap; i++) {
        var pw = normalizeWord(prevWords[prevWords.length - overlap + i]);
        var nw = normalizeWord(nextWords[i]);
        if (!pw || pw !== nw) {
          matched = false;
          break;
        }
      }
      if (matched) {
        return nextWords.slice(overlap).join(' ').trim();
      }
    }
    return nextTrimmed;
  }

  function renderTalkDockDom(containerEl) {
    containerEl.innerHTML =
      '<div data-dock="idle" class="flex flex-col gap-1.5 sm:gap-2 w-full">' +
        '<form data-dock="pinBox" class="hidden w-full max-w-xs mx-auto flex gap-2">' +
          '<label for="dockPinInput" class="sr-only" data-i18n="pinPlaceholder">4-digit PIN</label>' +
          '<input id="dockPinInput" type="text" inputmode="numeric" maxlength="4"' +
            ' class="flex-1 th-input rounded-xl px-3 py-1.5 text-center text-base hr-mono tracking-[0.35em] outline-none hr-focus"' +
            ' data-i18n-placeholder="pinPlaceholder">' +
          '<button data-dock="pinBtn" type="submit" class="cursor-pointer min-h-[38px] min-w-[44px] px-4 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium active:scale-95 transition-colors hr-focus motion-reduce:transition-none motion-reduce:active:scale-100" data-i18n="pinConnect">OK</button>' +
        '</form>' +
        '<div class="flex flex-wrap items-center gap-1.5 sm:gap-2">' +
          '<div class="flex items-center flex-1 sm:flex-none min-w-[96px] h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl th-elevated border th-border focus-within:border-[var(--accent-text)] transition-colors">' +
            '<svg class="w-4 h-4 mr-1.5 sm:mr-2 th-accent-text flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' +
            '<label for="dockNameInput" class="sr-only" data-i18n="namePlaceholder">Your name</label>' +
            '<input id="dockNameInput" type="text" autocomplete="nickname" enterkeyhint="done" aria-describedby="dockNameError"' +
              ' class="w-full sm:w-32 bg-transparent text-base sm:text-sm font-medium th-text placeholder:th-text-muted outline-none"' +
              ' data-i18n-placeholder="namePlaceholder">' +
          '</div>' +
          '<div data-dock="engineWrap" class="relative flex-none">' +
            '<button data-dock="engineMenuBtn" type="button" aria-haspopup="menu" aria-expanded="false" data-i18n-aria="engineSelect"' +
              ' class="cursor-pointer h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl th-elevated border th-border text-xs font-semibold th-text inline-flex items-center gap-1.5 whitespace-nowrap hover:border-[var(--border-strong)] transition-colors hr-focus">' +
              '<span data-dock="engineLabel" data-i18n="engineWeb">Standard</span>' +
              '<svg data-dock="engineChevron" class="w-3.5 h-3.5 th-text-muted transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>' +
            '</button>' +
            '<div data-dock="engineMenu" role="menu" class="hidden absolute bottom-full right-0 sm:left-0 sm:right-auto mb-2 w-60 max-w-[calc(100vw-24px)] rounded-2xl th-elevated border th-border-strong shadow-[0_18px_44px_-12px_rgba(0,0,0,0.65)] p-1.5 z-30 flex flex-col gap-1">' +
              '<button data-dock="engineWeb" type="button" role="menuitemradio" aria-checked="true" class="cursor-pointer w-full text-left px-3 py-2 rounded-xl transition-colors hr-focus">' +
                '<div class="flex items-center justify-between gap-2 text-xs font-semibold"><span data-i18n="engineWeb">Standard</span><span data-dock="engineCheck" class="text-[var(--accent-text)]">✓</span></div>' +
                '<p class="text-[11px] th-text-muted mt-0.5 leading-snug" data-i18n="engineWebHint">Uses your browser’s built-in speech.</p>' +
              '</button>' +
              '<button data-dock="engineLocal" type="button" role="menuitemradio" aria-checked="false" class="cursor-pointer w-full text-left px-3 py-2 rounded-xl transition-colors hr-focus">' +
                '<div class="flex items-center justify-between gap-2 text-xs font-semibold"><span data-i18n="engineLocal">Local AI</span><span data-dock="engineCheck" class="hidden text-[var(--accent-text)]">✓</span></div>' +
                '<p class="text-[11px] th-text-muted mt-0.5 leading-snug" data-i18n="engineLocalHint">Runs privately on your device.</p>' +
              '</button>' +
              '<button data-dock="engineServer" type="button" role="menuitemradio" aria-checked="false" class="hidden cursor-pointer w-full text-left px-3 py-2 rounded-xl transition-colors hr-focus">' +
                '<div class="flex items-center justify-between gap-2 text-xs font-semibold"><span data-i18n="engineServer">Server AI</span><span data-dock="engineCheck" class="hidden text-[var(--accent-text)]">✓</span></div>' +
                '<p class="text-[11px] th-text-muted mt-0.5 leading-snug" data-i18n="engineServerHint">Streams in memory without storing audio.</p>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<button data-dock="talkBtn" type="button" class="cursor-pointer h-10 sm:h-11 min-w-[96px] sm:min-w-[132px] flex-none px-4 sm:px-5 rounded-xl sm:rounded-[14px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] border border-white/10 shadow-[0_10px_24px_-12px_rgba(15,124,110,0.85)] disabled:opacity-45 active:scale-[0.985] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hr-focus motion-reduce:transition-none motion-reduce:active:scale-100 inline-flex items-center justify-center gap-2 whitespace-nowrap">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 flex-shrink-0" aria-hidden="true">' +
              '<rect x="9" y="2" width="6" height="12" rx="3"/>' +
              '<path d="M5 10v1a7 7 0 0 0 14 0v-1"/>' +
              '<path d="M12 18v4"/>' +
            '</svg>' +
            '<span class="text-white font-semibold text-sm sm:text-detail leading-none" data-i18n="talk">Speak</span>' +
          '</button>' +
          '<form data-dock="quickForm" class="flex-1 min-w-full sm:min-w-[220px] flex items-center gap-1.5 sm:gap-2">' +
            '<div class="flex-1 min-w-0 flex items-center gap-2 h-9 sm:h-11 rounded-xl sm:rounded-[14px] th-elevated border th-border focus-within:border-[var(--accent-text)] px-3 sm:px-3.5 transition-colors">' +
              '<svg class="w-3.5 h-3.5 sm:w-4 sm:h-4 th-text-muted flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
              '<label for="dockQuickInput" class="sr-only" data-i18n="quickPlaceholder">Or type a quick line…</label>' +
              '<input id="dockQuickInput" data-dock="quickInput" type="text" autocomplete="off" enterkeyhint="send"' +
                ' class="flex-1 min-w-0 bg-transparent text-base sm:text-detail th-text placeholder:th-text-muted outline-none"' +
                ' data-i18n-placeholder="quickPlaceholder">' +
              '<span class="hidden sm:inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-md border th-border text-xs hr-mono th-text-muted" aria-hidden="true">↵</span>' +
            '</div>' +
            '<button data-dock="quickSend" type="submit" class="cursor-pointer h-9 sm:h-11 px-3.5 sm:px-5 rounded-xl sm:rounded-[14px] th-elevated border th-border-strong th-text hover:bg-[var(--accent)] hover:text-white hover:border-transparent text-xs sm:text-sm font-semibold active:scale-95 transition-colors hr-focus motion-reduce:transition-none motion-reduce:active:scale-100 flex-shrink-0" data-i18n="quickSend">Send</button>' +
          '</form>' +
        '</div>' +
        '<div class="flex flex-wrap items-center justify-between gap-2 text-xs min-h-4 empty:hidden">' +
          '<p data-dock="engineHint" class="hidden th-text-muted" data-i18n="engineLocalHint">Runs privately on your device.</p>' +
          '<p id="dockNameError" data-dock="nameError" role="alert" class="hidden th-danger-text font-medium" data-i18n="nameError">Please type your name first.</p>' +
          '<button data-dock="tuneToggle" type="button" aria-expanded="false" aria-controls="dockTunePanel" class="hidden cursor-pointer flex items-center gap-1 px-1.5 py-1 -my-1 rounded-md font-medium th-text-muted hover:th-text transition-colors hr-focus">' +
            '<span data-i18n="tuneRecognition">Improve recognition</span>' +
            '<svg data-dock="tuneChevron" class="w-3.5 h-3.5 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
          '</button>' +
          '<p data-dock="status" role="status" class="th-text-muted ml-auto"></p>' +
        '</div>' +
        '<div id="dockTunePanel" data-dock="tunePanel" class="hidden flex flex-col gap-2 rounded-xl border th-border th-elevated px-3 py-2.5">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<button data-dock="noisyBtn" type="button" aria-pressed="false" class="cursor-pointer h-9 px-3 rounded-lg text-xs font-medium transition-colors hr-focus th-elevated border th-border th-text-muted" data-i18n="noisyRoom">Noisy room</button>' +
            '<label for="dockContextWords" class="sr-only" data-i18n="contextWordsLabel">Extra context words</label>' +
            '<input id="dockContextWords" data-dock="contextWords" type="text" autocomplete="off" enterkeyhint="done"' +
              ' class="flex-1 min-w-[150px] h-9 px-3 rounded-lg th-elevated border th-border text-base sm:text-xs th-text placeholder:th-text-muted outline-none focus:border-[var(--accent-text)] transition-colors hr-focus"' +
              ' data-i18n-placeholder="contextWordsPlaceholder">' +
          '</div>' +
          '<p class="th-text-muted text-xs leading-relaxed" data-i18n="tuneWordsHint">Words the transcriber often misses, like names or jargon.</p>' +
          '<p data-dock="learnedNames" class="hidden th-text-muted text-xs leading-relaxed"></p>' +
        '</div>' +
      '</div>' +
      '<div data-dock="live" class="hidden flex items-center gap-3 w-full max-w-md mx-auto py-1 sm:py-1.5">' +
        '<span class="flex items-center gap-1 text-[var(--ember)] flex-shrink-0" aria-hidden="true">' +
          '<span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span>' +
        '</span>' +
        '<span class="flex-1 text-sm font-medium th-text-secondary text-left truncate" data-i18n="listening">Listening…</span>' +
        '<span data-dock="timer" class="text-xs hr-mono tabular-nums th-text-muted">00:00</span>' +
        '<button data-dock="stopBtn" type="button" class="cursor-pointer h-10 sm:h-11 bg-[var(--ember)] hover:opacity-90 text-white rounded-xl px-5 font-medium active:scale-[0.98] transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hr-focus motion-reduce:transition-none motion-reduce:active:scale-100" data-i18n="stop">Stop</button>' +
      '</div>';

    function q(name) {
      return containerEl.querySelector('[data-dock="' + name + '"]');
    }

    return {
      idleEl: q('idle'),
      liveEl: q('live'),
      connDot: q('connDot'),
      connLabel: q('connLabel'),
      nameInput: /** @type {HTMLInputElement} */ (containerEl.querySelector('#dockNameInput')),
      nameError: q('nameError'),
      pinBox: q('pinBox'),
      pinInput: /** @type {HTMLInputElement} */ (containerEl.querySelector('#dockPinInput')),
      pinBtn: q('pinBtn'),
      engineWrap: q('engineWrap'),
      engineMenuBtn: q('engineMenuBtn'),
      engineLabel: q('engineLabel'),
      engineChevron: q('engineChevron'),
      engineMenu: q('engineMenu'),
      engineWebBtn: q('engineWeb'),
      engineLocalBtn: q('engineLocal'),
      engineServerBtn: q('engineServer'),
      noisyBtn: q('noisyBtn'),
      contextWordsEl: /** @type {HTMLInputElement} */ (q('contextWords')),
      tuneToggle: /** @type {HTMLButtonElement} */ (q('tuneToggle')),
      tuneChevron: q('tuneChevron'),
      tunePanel: q('tunePanel'),
      learnedNamesEl: q('learnedNames'),
      engineHint: q('engineHint'),
      talkBtn: /** @type {HTMLButtonElement} */ (q('talkBtn')),
      stopBtn: q('stopBtn'),
      statusEl: q('status'),
      timerEl: q('timer'),
      quickForm: q('quickForm'),
      quickInput: /** @type {HTMLInputElement} */ (q('quickInput'))
    };
  }

  /**
   * Shared microphone capture pipeline used by the Whisper and server-STT
   * controllers. Owns getUserMedia constraints, the AudioContext, the
   * AudioWorklet capture node with ScriptProcessor fallback, and teardown.
   * @param {any} deps - talk-dock deps (reads deps.isNoisy())
   * @param {(raw: Float32Array) => void} onFrame - float frames at context rate
   */
  function createMicCapture(deps, onFrame) {
    var mediaStream = null;
    var audioCtx = null;
    var silentGain = null;
    var scriptNode = null;
    var workletNode = null;
    var workletUrl = null;

    function isSupported() {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && AudioCtx);
    }

    function isActive() {
      return !!audioCtx;
    }

    function getSampleRate() {
      return audioCtx ? audioCtx.sampleRate : 16000;
    }

    function requestMic() {
      var constraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: !(deps.isNoisy && deps.isNoisy())
      };
      return navigator.mediaDevices.getUserMedia({ audio: constraints }).then(function (stream) {
        mediaStream = stream;
        return stream;
      });
    }

    function attach(onReady) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      try {
        audioCtx = new AudioCtx({ sampleRate: 16000 });
      } catch (e) {
        audioCtx = new AudioCtx();
      }
      var source = audioCtx.createMediaStreamSource(mediaStream);
      silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      silentGain.connect(audioCtx.destination);

      function attachScriptProcessor() {
        scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
        scriptNode.onaudioprocess = function (ev) {
          onFrame(new Float32Array(ev.inputBuffer.getChannelData(0)));
        };
        source.connect(scriptNode);
        scriptNode.connect(silentGain);
      }

      if (audioCtx.audioWorklet && global.AudioWorkletNode && global.Blob && global.URL) {
        var procCode = 'class HearableCapture extends AudioWorkletProcessor{process(inputs){var c=inputs[0]&&inputs[0][0];if(c&&c.length){this.port.postMessage(c);}return true;}}registerProcessor("hearable-capture",HearableCapture);';
        workletUrl = URL.createObjectURL(new Blob([procCode], { type: 'application/javascript' }));
        return audioCtx.audioWorklet.addModule(workletUrl).then(function () {
          if (!audioCtx) return;
          workletNode = new global.AudioWorkletNode(audioCtx, 'hearable-capture');
          workletNode.port.onmessage = function (ev) {
            if (ev.data) onFrame(ev.data);
          };
          source.connect(workletNode);
          workletNode.connect(silentGain);
          onReady();
        }).catch(function () {
          if (workletUrl) {
            try { URL.revokeObjectURL(workletUrl); } catch (e) {}
            workletUrl = null;
          }
          attachScriptProcessor();
          onReady();
        });
      }

      attachScriptProcessor();
      onReady();
      return null;
    }

    function stop() {
      if (workletNode) {
        try { workletNode.disconnect(); } catch (e) {}
        workletNode = null;
      }
      if (workletUrl) {
        try { URL.revokeObjectURL(workletUrl); } catch (e) {}
        workletUrl = null;
      }
      if (scriptNode) {
        try { scriptNode.disconnect(); } catch (e) {}
        scriptNode = null;
      }
      if (silentGain) {
        try { silentGain.disconnect(); } catch (e) {}
        silentGain = null;
      }
      if (audioCtx) {
        try { audioCtx.close(); } catch (e) {}
        audioCtx = null;
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach(function (tr) { tr.stop(); });
        mediaStream = null;
      }
    }

    return {
      isSupported: isSupported,
      isActive: isActive,
      getSampleRate: getSampleRate,
      requestMic: requestMic,
      attach: attach,
      stop: stop
    };
  }

  function createLocalWhisperController(deps) {
    var whisperWorker = null;
    var whisperReady = false;
    var whisperBusy = false;
    var chunkQueue = [];
    var inferenceWatchdog = null;
    var INFERENCE_TIMEOUT_MS = deps.inferenceTimeoutMs || 45000;
    var sampleBuffer = [];
    var sampleCount = 0;
    var preRollBuffer = new Float32Array(0);
    var hasVoiceInBuffer = false;
    var silenceSamples = 0;
    var lastSpeakingPing = 0;
    var lastTranscriptTail = '';
    var PRE_ROLL_SAMPLES = Math.floor(16000 * 0.32);
    var MAX_QUEUE_SAMPLES = 16000 * 12;

    function normalizeWhisperDeviceOverride(value) {
      var normalized = String(value || '').trim().toLowerCase();
      return normalized === 'auto' || normalized === 'wasm' || normalized === 'webgpu' ? normalized : null;
    }

    function getWhisperDeviceOverride() {
      var queryValue = null;
      var storedValue = null;
      try {
        queryValue = new URLSearchParams(global.location ? global.location.search : '').get('whisperDevice');
      } catch (e) {}
      try {
        storedValue = localStorage.getItem('hearable_whisper_device');
      } catch (e) {}
      return normalizeWhisperDeviceOverride(queryValue) || normalizeWhisperDeviceOverride(storedValue);
    }

    function whisperWorkerUrl() {
      var override = getWhisperDeviceOverride();
      return override ? '/whisper-worker.js?whisperDevice=' + encodeURIComponent(override) : '/whisper-worker.js';
    }

    function clearInferenceWatchdog() {
      if (inferenceWatchdog) {
        clearTimeout(inferenceWatchdog);
        inferenceWatchdog = null;
      }
    }

    function terminateWhisperWorker() {
      clearInferenceWatchdog();
      if (whisperWorker) {
        try { whisperWorker.terminate(); } catch (e) {}
      }
      whisperWorker = null;
      whisperReady = false;
      whisperBusy = false;
    }

    function stopAfterFatalWorkerError() {
      var t = deps.getDict();
      var startupInFlight = !!deps.talkBtn.disabled;
      chunkQueue = [];
      if (!deps.isListening() && !capture.isActive() && !startupInFlight) return;
      deps.talkBtn.disabled = false;
      deps.setListening(false);
      stop();
      deps.statusEl.textContent = t.modelError || '';
    }

    function handleFatalWorkerError() {
      terminateWhisperWorker();
      stopAfterFatalWorkerError();
    }

    function armInferenceWatchdog() {
      clearInferenceWatchdog();
      inferenceWatchdog = setTimeout(function () {
        if (whisperBusy) handleFatalWorkerError();
      }, INFERENCE_TIMEOUT_MS);
    }

    function ensureWorker() {
      if (whisperWorker) return whisperWorker;
      whisperWorker = new Worker(whisperWorkerUrl(), { type: 'module' });
      whisperWorker.addEventListener('error', handleFatalWorkerError);
      whisperWorker.addEventListener('messageerror', handleFatalWorkerError);
      whisperWorker.addEventListener('message', function (ev) {
        var msg = ev.data;
        var t = deps.getDict();
        if (!msg) return;
        if (msg.type === 'progress') {
          if (!deps.isListening()) {
            deps.statusEl.textContent = (t.loadingModel || 'Loading Local AI…') + ' ' + msg.progress + '%';
          }
        } else if (msg.type === 'ready') {
          whisperReady = true;
        } else if (msg.type === 'result') {
          whisperBusy = false;
          clearInferenceWatchdog();
          if (msg.text) {
            var deduped = dedupeOverlap(lastTranscriptTail, msg.text);
            if (deduped) {
              var formatted = formatSentence(deduped);
              lastTranscriptTail = formatted || deduped;
              deps.sendResult(formatted, true);
              if (deps.transcript) deps.transcript.appendFinal(deps.speakerName(), formatted);
            }
          } else if (chunkQueue.length === 0 && !hasVoiceInBuffer) {
            deps.sendSpeaking(false);
            if (deps.transcript) deps.transcript.setSpeaking(deps.speakerName(), false);
          }
          if (chunkQueue.length > 0 && deps.isListening()) {
            var next = chunkQueue.shift();
            sendAudioToWorker(next);
          }
        } else if (msg.type === 'error') {
          whisperBusy = false;
          clearInferenceWatchdog();
          chunkQueue = [];
          if (!whisperReady) {
            deps.setListening(false);
            stop();
            deps.statusEl.textContent = t.modelError || '';
          }
        }
      });
      return whisperWorker;
    }

    function loadModel() {
      var w = ensureWorker();
      if (whisperReady) return Promise.resolve();
      return /** @type {Promise<void>} */ (new Promise(function (resolve, reject) {
        function cleanup() {
          w.removeEventListener('message', onMsg);
          w.removeEventListener('error', onWorkerFailure);
          w.removeEventListener('messageerror', onWorkerFailure);
        }
        function onMsg(ev) {
          if (!ev.data) return;
          if (ev.data.type === 'ready') {
            cleanup();
            resolve();
          } else if (ev.data.type === 'error') {
            cleanup();
            reject(new Error(ev.data.message || 'load failed'));
          }
        }
        function onWorkerFailure() {
          cleanup();
          reject(new Error('worker failed'));
        }
        w.addEventListener('message', onMsg);
        w.addEventListener('error', onWorkerFailure);
        w.addEventListener('messageerror', onWorkerFailure);
        w.postMessage({ type: 'load' });
      }));
    }

    function sendAudioToWorker(pcm16k) {
      if (!pcm16k || !whisperWorker) return;
      if (whisperBusy) {
        if (chunkQueue.length >= 2) {
          var total = pcm16k.length;
          for (var i = 0; i < chunkQueue.length; i++) total += chunkQueue[i].length;
          var combined = mergeAudioChunks(chunkQueue.concat([pcm16k]), total);
          if (combined.length > MAX_QUEUE_SAMPLES) {
            combined = combined.slice(combined.length - MAX_QUEUE_SAMPLES);
          }
          chunkQueue = [combined];
          return;
        }
        chunkQueue.push(pcm16k);
        return;
      }
      whisperBusy = true;
      armInferenceWatchdog();
      var ctxNames = deps.getContextNames ? deps.getContextNames() : [];
      try {
        whisperWorker.postMessage(
          {
            type: 'transcribe',
            audio: pcm16k,
            language: deps.getLang() === 'nl' ? 'dutch' : 'english',
            prompt: ctxNames.length ? ctxNames.join(', ') : ''
          },
          [pcm16k.buffer]
        );
      } catch (err) {
        handleFatalWorkerError();
      }
    }

    function flushSampleBuffer(keepOverlap) {
      if (sampleCount === 0) return;
      var pcm = mergeAndCheckVoice(sampleBuffer, sampleCount, deps.isNoisy && deps.isNoisy() ? 0.012 : 0.008);
      sampleBuffer = [];
      sampleCount = 0;
      hasVoiceInBuffer = false;
      silenceSamples = 0;
      if (pcm) {
        if (keepOverlap) {
          var overlap = takeTailSamples(pcm, PRE_ROLL_SAMPLES);
          sampleBuffer.push(overlap);
          sampleCount = overlap.length;
          hasVoiceInBuffer = true;
        }
        sendAudioToWorker(pcm);
      }
    }

    function frameHasVoice(pcm16) {
      var sumSq = 0;
      for (var i = 0; i < pcm16.length; i++) sumSq += pcm16[i] * pcm16[i];
      var threshold = deps.isNoisy && deps.isNoisy() ? 0.018 : 0.012;
      return Math.sqrt(sumSq / Math.max(1, pcm16.length)) > threshold;
    }

    var MAX_CHUNK_SAMPLES = 16000 * 5.0;
    var MIN_CHUNK_SAMPLES = 16000 * 0.6;
    var SILENCE_FLUSH_SAMPLES = 16000 * 0.45;

    function pushAudioFrame(raw) {
      if (!deps.isListening() || !capture.isActive()) return;
      var pcm16 = downsampleTo16k(raw, capture.getSampleRate());
      var voiced = frameHasVoice(pcm16);

      if (!hasVoiceInBuffer) {
        if (voiced) {
          if (preRollBuffer.length > 0) {
            sampleBuffer.push(preRollBuffer);
            sampleCount += preRollBuffer.length;
            preRollBuffer = new Float32Array(0);
          }
          sampleBuffer.push(pcm16);
          sampleCount += pcm16.length;
          hasVoiceInBuffer = true;
          silenceSamples = 0;
        } else {
          var combinedPre = new Float32Array(preRollBuffer.length + pcm16.length);
          combinedPre.set(preRollBuffer, 0);
          combinedPre.set(pcm16, preRollBuffer.length);
          preRollBuffer = takeTailSamples(combinedPre, PRE_ROLL_SAMPLES);
          return;
        }
      } else {
        sampleBuffer.push(pcm16);
        sampleCount += pcm16.length;
      }

      if (voiced) {
        silenceSamples = 0;
        var now = Date.now();
        if (now - lastSpeakingPing > 2000) {
          lastSpeakingPing = now;
          deps.sendSpeaking(true);
          if (deps.transcript) deps.transcript.setSpeaking(deps.speakerName(), true);
        }
      } else {
        silenceSamples += pcm16.length;
      }

      if (sampleCount >= MAX_CHUNK_SAMPLES) {
        flushSampleBuffer(true);
      } else if (hasVoiceInBuffer && silenceSamples >= SILENCE_FLUSH_SAMPLES && sampleCount >= MIN_CHUNK_SAMPLES) {
        flushSampleBuffer(false);
      }
    }

    var capture = createMicCapture(deps, pushAudioFrame);

    function start() {
      var t = deps.getDict();
      if (!capture.isSupported()) {
        deps.setListening(false);
        deps.statusEl.textContent = t.micError || '';
        return;
      }
      deps.statusEl.textContent = t.loadingModel || '';
      deps.talkBtn.disabled = true;

      Promise.all([
        loadModel(),
        capture.requestMic()
      ]).then(function () {
        deps.talkBtn.disabled = false;
        sampleBuffer = [];
        sampleCount = 0;
        preRollBuffer = new Float32Array(0);
        hasVoiceInBuffer = false;
        silenceSamples = 0;
        chunkQueue = [];
        lastTranscriptTail = '';

        var finishStart = function () {
          deps.statusEl.textContent = '';
          deps.setListening(true);
        };

        return capture.attach(finishStart);
      }).catch(function (err) {
        deps.talkBtn.disabled = false;
        deps.setListening(false);
        stop();
        deps.statusEl.textContent = (err && err.name === 'NotAllowedError') ? (t.micError || '') : (t.modelError || '');
      });
    }

    function stop() {
      flushSampleBuffer(false);
      preRollBuffer = new Float32Array(0);
      lastTranscriptTail = '';
      deps.sendSpeaking(false);
      if (deps.transcript) deps.transcript.setSpeaking(deps.speakerName(), false);
      capture.stop();
    }

    return { start: start, stop: stop };
  }

  function createWebSpeechController(SpeechRecognition, deps) {
    var recognition = null;
    var shouldRestart = false;
    var restartTimer = null;
    var interimTimer = null;
    var pendingInterim = '';
    var lastInterimSentAt = 0;

    function clearInterimThrottle() {
      if (interimTimer) {
        clearTimeout(interimTimer);
        interimTimer = null;
      }
    }

    function sendInterimThrottled(text) {
      pendingInterim = text;
      var now = Date.now();
      var elapsed = now - lastInterimSentAt;
      if (elapsed >= 100) {
        lastInterimSentAt = now;
        clearInterimThrottle();
        deps.sendResult(pendingInterim, false);
        return;
      }
      if (!interimTimer) {
        interimTimer = setTimeout(function () {
          interimTimer = null;
          if (!pendingInterim) return;
          lastInterimSentAt = Date.now();
          deps.sendResult(pendingInterim, false);
        }, 100 - elapsed);
      }
    }

    function start() {
      var t = deps.getDict();
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = speechLocaleFor(deps.getLang());

      recognition.onresult = function (event) {
        var name = deps.speakerName();
        for (var i = event.resultIndex; i < event.results.length; i++) {
          var result = event.results[i];
          var rawText = result[0].transcript;
          if (result.isFinal) {
            pendingInterim = '';
            clearInterimThrottle();
            var formatted = formatSentence(rawText);
            if (formatted) {
              deps.sendResult(formatted, true);
              if (deps.transcript) deps.transcript.appendFinal(name, formatted);
            }
          } else {
            sendInterimThrottled(rawText);
            if (deps.transcript) deps.transcript.setInterim(name, rawText);
          }
        }
      };
      recognition.onerror = function (event) {
        var cur = deps.getDict();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
          shouldRestart = false;
          deps.setListening(false);
          deps.statusEl.textContent = cur.micError || '';
        } else if (event.error === 'network') {
          shouldRestart = false;
          deps.setListening(false);
          deps.statusEl.textContent = cur.networkError || '';
        }
      };
      recognition.onend = function () {
        if (!shouldRestart) return;
        restartTimer = setTimeout(function () {
          if (!shouldRestart) return;
          try { recognition.start(); } catch (e) {
            restartTimer = setTimeout(function () {
              if (!shouldRestart) return;
              try { recognition.start(); } catch (e2) {}
            }, 350);
          }
        }, 200);
      };
      shouldRestart = true;
      try {
        recognition.start();
      } catch (e) {
        shouldRestart = false;
        deps.setListening(false);
        deps.statusEl.textContent = t.micError || '';
      }
    }

    function stop() {
      shouldRestart = false;
      clearInterimThrottle();
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (pendingInterim) {
        var finalized = formatSentence(pendingInterim);
        pendingInterim = '';
        if (finalized) {
          deps.sendResult(finalized, true);
          if (deps.transcript) deps.transcript.appendFinal(deps.speakerName(), finalized);
        }
      }
      deps.sendSpeaking(false);
      if (deps.transcript) deps.transcript.setSpeaking(deps.speakerName(), false);
      if (recognition) {
        try { recognition.stop(); } catch (e) {}
      }
      deps.statusEl.textContent = deps.getDict().done || '';
    }

    function restartForLang() {
      if (!recognition) return;
      shouldRestart = false;
      try { recognition.stop(); } catch (e) {}
      start();
    }

    return { start: start, stop: stop, restartForLang: restartForLang };
  }

  function createServerSttController(deps) {
    var ws = null;
    var pcmBuffer = [];
    var pcmSamples = 0;

    function buildSttUrl() {
      var info = deps.getConnInfo ? deps.getConnInfo() : null;
      if (!info || !info.roomId) return '';
      var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      var p = info.params || {};
      var qs = 'room=' + encodeURIComponent(info.roomId) +
        '&lang=' + encodeURIComponent(deps.getLang()) +
        '&noisy=' + (deps.isNoisy() ? '1' : '0') +
        '&enhance=' + (deps.isNoisy() ? '1' : '0') +
        '&name=' + encodeURIComponent(deps.speakerName());
      if (p.role) qs += '&role=' + encodeURIComponent(p.role);
      if (p.key) qs += '&key=' + encodeURIComponent(p.key);
      if (p.pin) qs += '&pin=' + encodeURIComponent(p.pin);
      var names = deps.getContextNames ? deps.getContextNames() : [];
      if (names.length) qs += '&names=' + encodeURIComponent(names.join(', ').slice(0, 200));
      return proto + '//' + location.host + '/ws-stt?' + qs;
    }

    function flushPcm() {
      if (!ws || ws.readyState !== WebSocket.OPEN || pcmSamples === 0) return;
      var out = new Int16Array(pcmSamples);
      var offset = 0;
      for (var i = 0; i < pcmBuffer.length; i++) {
        var chunk = pcmBuffer[i];
        for (var j = 0; j < chunk.length; j++) {
          var s = Math.max(-1, Math.min(1, chunk[j]));
          out[offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
      }
      pcmBuffer = [];
      pcmSamples = 0;
      ws.send(out.buffer);
    }

    var capture = createMicCapture(deps, pushAudioFrame);

    function pushAudioFrame(raw) {
      if (!deps.isListening() || !capture.isActive()) return;
      var pcm16 = downsampleTo16k(raw, capture.getSampleRate());
      pcmBuffer.push(pcm16);
      pcmSamples += pcm16.length;
      // Send ~128ms chunks (2048 samples at 16 kHz)
      if (pcmSamples >= 2048) flushPcm();
    }

    function start() {
      var t = deps.getDict();
      var url = buildSttUrl();
      if (!url || !capture.isSupported()) {
        deps.setListening(false);
        deps.statusEl.textContent = t.micError || '';
        return;
      }

      deps.talkBtn.disabled = true;
      capture.requestMic().then(function () {
        deps.talkBtn.disabled = false;
        ws = new WebSocket(url);
        ws.onopen = function () {
          pcmBuffer = [];
          pcmSamples = 0;

          var finishStart = function () {
            deps.statusEl.textContent = '';
            deps.setListening(true);
          };

          capture.attach(finishStart);
        };
        ws.onerror = function () {
          deps.setListening(false);
          stop();
          deps.statusEl.textContent = t.networkError || '';
        };
      }).catch(function () {
        deps.talkBtn.disabled = false;
        deps.setListening(false);
        stop();
        deps.statusEl.textContent = t.micError || '';
      });
    }

    function stop() {
      flushPcm();
      if (ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: 'flush' })); } catch (e) {}
      }
      capture.stop();
      if (ws) {
        var closingWs = ws;
        ws = null;
        setTimeout(function () {
          try { closingWs.close(); } catch (e) {}
        }, 150);
      }
    }

    function updateConfig() {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({
            type: 'config',
            lang: deps.getLang(),
            noisy: deps.isNoisy(),
            enhance: deps.isNoisy(),
            names: deps.getContextNames ? deps.getContextNames() : []
          }));
        } catch (e) {}
      }
    }

    return { start: start, stop: stop, updateConfig: updateConfig };
  }

  function createTalkDock(containerEl, options) {
    options = options || {};
    var getLang = options.getLang || detectLang;
    var getDict = options.getDict || function () { return {}; };
    var getConn = options.getConn || function () { return null; };
    var transcript = options.transcript;
    var requireName = !!options.requireName;

    var dom = renderTalkDockDom(containerEl);
    var idleEl = dom.idleEl;
    var liveEl = dom.liveEl;
    var connDot = options.connDotEl || dom.connDot || null;
    var connLabel = options.connLabelEl || dom.connLabel || null;
    var nameInput = dom.nameInput;
    var nameError = dom.nameError;
    var pinBox = dom.pinBox;
    var pinInput = dom.pinInput;
    var pinBtn = dom.pinBtn;
    var engineWrap = dom.engineWrap;
    var engineMenuBtn = dom.engineMenuBtn;
    var engineLabel = dom.engineLabel;
    var engineChevron = dom.engineChevron;
    var engineMenu = dom.engineMenu;
    var engineWebBtn = dom.engineWebBtn;
    var engineLocalBtn = dom.engineLocalBtn;
    var engineServerBtn = dom.engineServerBtn;
    var noisyBtn = dom.noisyBtn;
    var contextWordsEl = dom.contextWordsEl;
    var tuneToggle = dom.tuneToggle;
    var tuneChevron = dom.tuneChevron;
    var tunePanel = dom.tunePanel;
    var learnedNamesEl = dom.learnedNamesEl;
    var engineHint = dom.engineHint;
    var talkBtn = dom.talkBtn;
    var stopBtn = dom.stopBtn;
    var statusEl = dom.statusEl;
    var timerEl = dom.timerEl;
    var quickForm = dom.quickForm;
    var quickInput = dom.quickInput;

    try {
      var savedName = localStorage.getItem('hearable_name');
      if (savedName) nameInput.value = savedName;
    } catch (e) {}
    nameInput.addEventListener('input', function () {
      nameInput.removeAttribute('aria-invalid');
      nameError.classList.add('hidden');
      try { localStorage.setItem('hearable_name', nameInput.value.trim()); } catch (e) {}
      syncLearnedNames();
    });

    if (options.initialPin) pinInput.value = options.initialPin;
    if (options.showPinBox) pinBox.classList.remove('hidden');

    pinBox.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (options.onPinSubmit) options.onPinSubmit(pinInput.value.trim());
    });

    var SpeechRecognition = global.SpeechRecognition || global.webkitSpeechRecognition;
    var serverSttAvailable = false;
    var engine = 'web';
    try {
      var savedEngine = localStorage.getItem('hearable_engine');
      if (savedEngine === 'local' || savedEngine === 'web' || savedEngine === 'server') engine = savedEngine;
    } catch (e) {}
    if (!SpeechRecognition && engine === 'web') engine = 'local';

    var noisyMode = false;
    try {
      noisyMode = localStorage.getItem('hearable_noisy') === '1';
    } catch (e) {}

    var wordsLoadedKey = '';
    function wordsStorageKey() {
      var conn = options.getConn ? options.getConn() : null;
      var info = conn && conn.getConnectionInfo ? conn.getConnectionInfo() : null;
      return 'hearable_words' + (info && info.roomId ? '_' + info.roomId : '');
    }
    function hydrateWords() {
      if (!contextWordsEl) return;
      var key = wordsStorageKey();
      if (key === wordsLoadedKey) return;
      wordsLoadedKey = key;
      try {
        var saved = localStorage.getItem(key) || localStorage.getItem('hearable_words');
        if (saved) contextWordsEl.value = saved;
      } catch (e) {}
    }
    function customWords() {
      if (!contextWordsEl) return [];
      var seen = {};
      return (contextWordsEl.value || '').split(',').map(function (w) { return w.trim(); }).filter(function (w) {
        var key = w.toLowerCase();
        if (!w || seen[key]) return false;
        seen[key] = true;
        return true;
      }).slice(0, 20);
    }
    if (contextWordsEl) {
      contextWordsEl.addEventListener('input', function () {
        try { localStorage.setItem(wordsStorageKey(), contextWordsEl.value); } catch (e) {}
        syncLearnedNames();
      });
      contextWordsEl.addEventListener('change', function () {
        if (listening && engine === 'server' && serverStt) serverStt.updateConfig();
      });
    }
    hydrateWords();

    function applyNoisyUi() {
      if (!noisyBtn) return;
      noisyBtn.setAttribute('aria-pressed', noisyMode ? 'true' : 'false');
      noisyBtn.className =
        'cursor-pointer h-9 px-3 rounded-lg text-xs font-medium transition-colors hr-focus ' +
        (noisyMode ? 'bg-[#d9480f] text-white' : 'th-elevated border th-border th-text-muted');
    }

    var tuneOpen = false;
    function applyTuneUi() {
      if (!tuneToggle || !tunePanel) return;
      var show = engine === 'server' || engine === 'local';
      tuneToggle.classList.toggle('hidden', !show);
      tuneToggle.setAttribute('aria-expanded', tuneOpen ? 'true' : 'false');
      tunePanel.classList.toggle('hidden', !(show && tuneOpen));
      if (tuneChevron) tuneChevron.classList.toggle('rotate-180', tuneOpen && show);
      if (tuneOpen && show) syncLearnedNames();
    }

    var engineMenuOpen = false;
    function setEngineMenu(open) {
      engineMenuOpen = !!open;
      if (engineMenu) engineMenu.classList.toggle('hidden', !engineMenuOpen);
      if (engineMenuBtn) engineMenuBtn.setAttribute('aria-expanded', engineMenuOpen ? 'true' : 'false');
      if (engineChevron) engineChevron.classList.toggle('rotate-180', engineMenuOpen);
    }

    function styleEngineItem(btn, active, visible) {
      if (!btn) return;
      btn.className = (visible ? '' : 'hidden ') +
        'cursor-pointer w-full text-left px-3 py-2 rounded-xl border transition-colors hr-focus ' +
        (active ? 'bg-[var(--accent-soft)] border-[var(--accent-text)]/30 th-text' : 'border-transparent th-text-secondary hover:th-surface');
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
      var check = btn.querySelector('[data-dock="engineCheck"]');
      if (check) check.classList.toggle('hidden', !active);
    }

    function applyEngineUi() {
      var t = getDict();
      if (engine === 'server' && !serverSttAvailable) {
        engine = SpeechRecognition ? 'web' : 'local';
      }
      var isWeb = engine === 'web';
      var isLocal = engine === 'local';
      var isServer = engine === 'server';
      if (engineLabel) {
        engineLabel.textContent = isServer
          ? (t.engineServer || 'Server AI')
          : (isLocal ? (t.engineLocal || 'Local AI') : (t.engineWeb || 'Standard'));
      }
      styleEngineItem(engineWebBtn, isWeb, true);
      styleEngineItem(engineLocalBtn, isLocal, true);
      styleEngineItem(engineServerBtn, isServer, serverSttAvailable);

      if (isLocal || isServer) {
        engineHint.classList.remove('hidden');
        engineHint.textContent = isServer
          ? (t.engineServerHint || t.engineLocalHint || '')
          : (t.engineLocalHint || '');
      } else {
        engineHint.classList.add('hidden');
      }
      applyNoisyUi();
      applyTuneUi();
      if (!SpeechRecognition && isWeb) {
        statusEl.textContent = t.unsupportedBrowser || '';
      } else if (statusEl.textContent === t.unsupportedBrowser) {
        statusEl.textContent = '';
      }
    }
    applyEngineUi();

    if (typeof fetch === 'function') {
      fetch('/api/capabilities').then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (caps) {
        if (caps && caps.serverStt) {
          serverSttAvailable = true;
          try {
            if (localStorage.getItem('hearable_engine') === 'server') engine = 'server';
          } catch (e) {}
          applyEngineUi();
        }
      }).catch(function () {});
    }

    if (engineMenuBtn) {
      engineMenuBtn.addEventListener('click', function () {
        setEngineMenu(!engineMenuOpen);
      });
    }
    document.addEventListener('click', function (ev) {
      if (engineMenuOpen && engineWrap && !engineWrap.contains(/** @type {Node} */ (ev.target))) {
        setEngineMenu(false);
      }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && engineMenuOpen) {
        setEngineMenu(false);
        if (engineMenuBtn) engineMenuBtn.focus();
      }
    });

    function selectEngine(next) {
      engine = next;
      try { localStorage.setItem('hearable_engine', engine); } catch (e) {}
      setEngineMenu(false);
      applyEngineUi();
    }

    engineWebBtn.addEventListener('click', function () { selectEngine('web'); });
    engineLocalBtn.addEventListener('click', function () { selectEngine('local'); });
    if (engineServerBtn) {
      engineServerBtn.addEventListener('click', function () { selectEngine('server'); });
    }
    if (noisyBtn) {
      noisyBtn.addEventListener('click', function () {
        noisyMode = !noisyMode;
        try { localStorage.setItem('hearable_noisy', noisyMode ? '1' : '0'); } catch (e) {}
        applyNoisyUi();
        if (listening && engine === 'server' && serverStt) serverStt.updateConfig();
      });
    }
    if (tuneToggle) {
      tuneToggle.addEventListener('click', function () {
        tuneOpen = !tuneOpen;
        applyTuneUi();
      });
    }

    var listening = false;
    var timerInterval = null;
    var seconds = 0;

    var participantSeen = {};
    var participantOrder = [];
    function noteParticipant(name) {
      var n = (name || '').trim();
      if (!n || participantSeen[n]) return;
      participantSeen[n] = true;
      participantOrder.push(n);
      if (participantOrder.length > 24) {
        delete participantSeen[participantOrder.shift()];
      }
      syncLearnedNames();
    }
    function getContextNames() {
      var own = speakerName();
      var list = customWords().filter(function (w) { return w !== own; });
      for (var i = 0; i < participantOrder.length; i++) {
        var n = participantOrder[i];
        if (n !== own && list.indexOf(n) === -1) list.push(n);
      }
      list.unshift(own);
      return list.slice(0, 24);
    }

    function syncLearnedNames() {
      if (!learnedNamesEl) return;
      var custom = {};
      customWords().forEach(function (w) { custom[w.toLowerCase()] = true; });
      var own = nameInput.value.trim();
      var list = own ? [own] : [];
      for (var i = 0; i < participantOrder.length; i++) {
        var n = participantOrder[i];
        if (n !== own && !custom[n.toLowerCase()]) list.push(n);
      }
      if (!list.length) {
        learnedNamesEl.textContent = '';
        learnedNamesEl.classList.add('hidden');
        return;
      }
      var t = getDict();
      learnedNamesEl.textContent = (t.learnedContext || 'Picked up') + ': ' + list.join(', ');
      learnedNamesEl.classList.remove('hidden');
    }

    function speakerName() {
      var typed = nameInput.value.trim();
      if (typed) return typed;
      if (typeof options.defaultSpeaker === 'function') return options.defaultSpeaker();
      return options.defaultSpeaker || (getLang() === 'nl' ? 'Spreker' : 'Speaker');
    }

    function sendResult(tekst, isFinal) {
      var conn = getConn();
      if (conn) {
        conn.send({ type: 'result', naam: speakerName(), tekst: tekst, isFinal: isFinal });
      }
    }

    function sendSpeaking(active) {
      var conn = getConn();
      if (conn) {
        conn.send({ type: 'speaking', naam: speakerName(), speaking: !!active });
      }
    }

    function setListening(on) {
      listening = on;
      var focused = document.activeElement;
      idleEl.classList.toggle('hidden', on);
      liveEl.classList.toggle('hidden', !on);
      nameInput.disabled = on;
      if (on && focused && idleEl.contains(focused)) {
        stopBtn.focus();
      } else if (!on && focused && liveEl.contains(focused)) {
        talkBtn.focus();
      }
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
      if (on) {
        seconds = 0;
        timerEl.textContent = '00:00';
        timerInterval = setInterval(function () {
          seconds += 1;
          timerEl.textContent = formatDuration(seconds);
        }, 1000);
      }
    }

    var controllerDeps = {
      transcript: transcript,
      talkBtn: talkBtn,
      statusEl: statusEl,
      getLang: getLang,
      getDict: getDict,
      isListening: function () { return listening; },
      setListening: setListening,
      speakerName: speakerName,
      sendResult: sendResult,
      sendSpeaking: sendSpeaking,
      isNoisy: function () { return noisyMode; },
      getContextNames: getContextNames,
      getConnInfo: function () {
        var conn = getConn();
        return conn && conn.getConnectionInfo ? conn.getConnectionInfo() : null;
      }
    };
    var localWhisper = createLocalWhisperController(controllerDeps);
    var serverStt = createServerSttController(controllerDeps);
    var webSpeech = SpeechRecognition ? createWebSpeechController(SpeechRecognition, controllerDeps) : null;

    talkBtn.addEventListener('click', function () {
      var t = getDict();
      if (requireName && !nameInput.value.trim()) {
        nameInput.setAttribute('aria-invalid', 'true');
        nameError.classList.remove('hidden');
        nameInput.focus();
        return;
      }
      nameError.classList.add('hidden');
      statusEl.textContent = '';
      if (engine === 'server') {
        serverStt.start();
        return;
      }
      if (engine === 'local') {
        localWhisper.start();
        return;
      }
      if (!webSpeech) {
        statusEl.textContent = t.unsupportedBrowser || '';
        return;
      }
      setListening(true);
      webSpeech.start();
    });

    if (quickForm && quickInput) {
      quickForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (requireName && !nameInput.value.trim()) {
          nameInput.setAttribute('aria-invalid', 'true');
          nameError.classList.remove('hidden');
          nameInput.focus();
          return;
        }
        nameError.classList.add('hidden');
        var raw = quickInput.value.trim();
        if (!raw) return;
        var formatted = formatSentence(raw);
        if (formatted) {
          sendResult(formatted, true);
          if (transcript) transcript.appendFinal(speakerName(), formatted);
        }
        quickInput.value = '';
      });
    }

    stopBtn.addEventListener('click', function () {
      var t = getDict();
      setListening(false);
      if (engine === 'server') {
        serverStt.stop();
        statusEl.textContent = t.done || '';
      } else if (engine === 'local') {
        localWhisper.stop();
        statusEl.textContent = t.done || '';
      } else if (webSpeech) {
        webSpeech.stop();
      }
    });

    return {
      noteParticipant: noteParticipant,
      onConnOpen: function () {
        hydrateWords();
        pinBox.classList.add('hidden');
        if (connDot) {
          connDot.classList.remove('bg-slate-500');
          connDot.classList.add('bg-emerald-500');
        }
        if (connLabel) connLabel.textContent = getDict().connStatus || '';
      },
      onConnClose: function (ev) {
        var t = getDict();
        if (connDot) {
          connDot.classList.remove('bg-emerald-500');
          connDot.classList.add('bg-slate-500');
        }
        var code = ev && ev.code;
        if (code === 4001) {
          pinBox.classList.remove('hidden');
        }
        if (connLabel) {
          if (code === 4001) {
            connLabel.textContent = t.invalidPin || '';
          } else if (code === 4003) {
            connLabel.textContent = t.roomLocked || '';
          } else if (code === 4004) {
            connLabel.textContent = t.roomEnded || '';
          } else {
            connLabel.textContent = t.disconnStatus || '';
          }
        }
      },
      onLangChange: function () {
        var t = getDict();
        var conn = getConn();
        if (conn && connLabel) connLabel.textContent = conn.isOpen() ? (t.connStatus || '') : (t.disconnStatus || '');
        applyEngineUi();
        syncLearnedNames();
        if (listening && engine === 'server' && serverStt) {
          serverStt.updateConfig();
        } else if (listening && engine === 'web' && webSpeech) {
          webSpeech.restartForLang();
        }
      }
    };
  }

  function createTwoTapConfirm(btnEl, options) {
    if (!btnEl) return;
    options = options || {};
    var labelEl = options.labelEl || btnEl;
    var timeoutMs = options.timeoutMs || 2500;
    var armed = false;
    var timer = null;

    function reset() {
      armed = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (options.getIdleText) labelEl.textContent = options.getIdleText();
    }

    btnEl.addEventListener('click', function () {
      if (!armed) {
        armed = true;
        if (options.getConfirmText) labelEl.textContent = options.getConfirmText();
        timer = setTimeout(reset, timeoutMs);
        return;
      }
      reset();
      if (options.onConfirm) options.onConfirm();
    });
  }

  function initFontSize(options) {
    options = options || {};
    var storageKey = options.storageKey || 'hearable_size';
    var min = options.min || 18;
    var max = options.max || 64;
    var step = options.step || 4;
    var size = options.defaultSize || 30;
    var badgeEl = options.badgeEl || null;

    try {
      var saved = parseInt(localStorage.getItem(storageKey), 10);
      if (saved >= min && saved <= max) size = saved;
    } catch (e) {}

    function apply() {
      document.documentElement.style.setProperty('--size', size + 'px');
      if (badgeEl) badgeEl.textContent = size + 'px';
      if (options.minusEl) options.minusEl.disabled = size <= min;
      if (options.plusEl) options.plusEl.disabled = size >= max;
      try { localStorage.setItem(storageKey, String(size)); } catch (e) {}
    }

    apply();

    if (options.minusEl) {
      options.minusEl.addEventListener('click', function () {
        size = Math.max(min, size - step);
        apply();
      });
    }
    if (options.plusEl) {
      options.plusEl.addEventListener('click', function () {
        size = Math.min(max, size + step);
        apply();
      });
    }

    return {
      getSize: function () { return size; },
      apply: apply
    };
  }

  global.Hearable = {
    detectLang: detectLang,
    initI18n: initI18n,
    withBaseI18n: withBaseI18n,
    initTheme: initTheme,
    initFontSize: initFontSize,
    createTwoTapConfirm: createTwoTapConfirm,
    formatDuration: formatDuration,
    speechLocaleFor: speechLocaleFor,
    formatSentence: formatSentence,
    downsampleTo16k: downsampleTo16k,
    dedupeOverlap: dedupeOverlap,
    takeTailSamples: takeTailSamples,
    createTranscript: createTranscript,
    createTalkDock: createTalkDock,
    connectRoom: connectRoom,
    keepScreenAwake: keepScreenAwake
  };

  if (typeof window === 'undefined') {
    /** @type {any} */ (global.Hearable).createLocalWhisperController = createLocalWhisperController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
