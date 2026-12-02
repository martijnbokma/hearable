(function (global) {
  'use strict';

  var SPEAKER_VARS = ['var(--sp-0)', 'var(--sp-1)', 'var(--sp-2)', 'var(--sp-3)', 'var(--sp-4)', 'var(--sp-5)'];
  var MAX_RENDERED_TURNS = 250;
  var QUESTION_STARTERS_RE = /^(wie|wat|waar|wanneer|waarom|hoe|welke|kunnen|kan|mag|moet|wil|zou|heb|hebt|heeft|ben|bent|is|zijn|doet|doe|who|what|where|when|why|how|which|can|could|may|might|must|will|would|do|does|did|is|are|was|were|have|has)\b/i;

  function applyThemeAttr(theme) {
    var val = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', val);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', val === 'light' ? '#f8fafc' : '#070b14');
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

  function escapeHtml(s) {
    var div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  function createTranscript(containerEl, emptyEl, options) {
    options = options || {};
    var speakerColors = {};
    var speakerOrder = [];
    var turns = [];
    var jumpBtnEl = options.jumpBtnEl || null;
    var autoScroll = true;
    var programmaticScroll = false;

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

    function isNearBottom() {
      return containerEl.scrollHeight - containerEl.scrollTop - containerEl.clientHeight < 120;
    }

    function updateJumpBtn() {
      if (!jumpBtnEl) return;
      var show = turns.length > 0 && !autoScroll;
      jumpBtnEl.classList.toggle('hidden', !show);
    }

    function scrollToBottom() {
      programmaticScroll = true;
      containerEl.scrollTop = containerEl.scrollHeight;
      updateJumpBtn();
      requestAnimationFrame(function () {
        programmaticScroll = false;
      });
    }

    containerEl.addEventListener('scroll', function () {
      if (programmaticScroll) return;
      autoScroll = isNearBottom();
      updateJumpBtn();
    }, { passive: true });

    if (jumpBtnEl) {
      jumpBtnEl.addEventListener('click', function () {
        autoScroll = true;
        scrollToBottom();
      });
    }

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function () {
        if (autoScroll) scrollToBottom();
      }).observe(containerEl);
    }

    var scrollPending = false;
    function scrollDown() {
      if (!autoScroll) {
        updateJumpBtn();
        return;
      }
      if (scrollPending) return;
      scrollPending = true;
      requestAnimationFrame(function () {
        scrollPending = false;
        if (!autoScroll) {
          updateJumpBtn();
          return;
        }
        scrollToBottom();
      });
    }

    function renderNewTurn(name, timeOverride) {
      var color = colorFor(name);
      var wrap = document.createElement('div');
      wrap.className = options.wrapClass || 'flex gap-3';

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

      body.appendChild(head);
      body.appendChild(textEl);
      wrap.appendChild(body);
      containerEl.appendChild(wrap);

      while (containerEl.children.length > MAX_RENDERED_TURNS) {
        containerEl.removeChild(containerEl.firstElementChild);
      }

      var turn = { name: name, text: '', dotEl: dot, textEl: textEl, time: time };
      turns.push(turn);
      while (turns.length > MAX_RENDERED_TURNS) {
        turns.shift();
      }
      notifyChange();
      return turn;
    }

    function currentTurn(name) {
      var last = turns[turns.length - 1];
      if (last && last.name === name) return last;
      return renderNewTurn(name);
    }

    function setInterim(name, text) {
      var turn = currentTurn(name);
      turn.textEl.innerHTML = (turn.text ? escapeHtml(turn.text) + ' ' : '') +
        '<span class="italic th-text-muted">' + escapeHtml(text) + '</span>';
      turn.dotEl.classList.add('animate-pulse', 'motion-reduce:animate-none');
      scrollDown();
    }

    function appendFinal(name, text, timeOverride) {
      var last = turns[turns.length - 1];
      var turn = (last && last.name === name) ? last : renderNewTurn(name, timeOverride);
      var clean = (text || '').trim();
      if (!clean) return;
      if (turn.text) {
        if (/^[a-zàáâäèéêëìíîïòóôöùúûü]/.test(clean) && /\.$/.test(turn.text)) {
          turn.text = turn.text.slice(0, -1) + ', ' + clean;
        } else {
          turn.text = turn.text + ' ' + clean;
        }
      } else {
        turn.text = clean;
      }
      turn.textEl.textContent = turn.text;
      turn.dotEl.classList.remove('animate-pulse');
      scrollDown();
    }

    function applyHistory(items) {
      if (!Array.isArray(items) || items.length === 0 || turns.length > 0) return;
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item && item.tekst) {
          appendFinal(item.naam || options.defaultSpeaker || 'Speaker', item.tekst, item.time);
        }
      }
    }

    function clear() {
      turns = [];
      autoScroll = true;
      containerEl.innerHTML = '';
      updateJumpBtn();
      notifyChange();
    }

    function getTurns() {
      return turns;
    }

    notifyChange();

    return {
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
    var pongTimer = null;
    var heartbeatTimer = null;
    var lastActivityAt = Date.now();
    var manualClose = false;
    var fatalClose = false;

    function clearPongTimer() {
      if (pongTimer) {
        clearTimeout(pongTimer);
        pongTimer = null;
      }
    }

    function probeConnection(timeoutMs) {
      if (!ws || ws.readyState !== WebSocket.OPEN || pongTimer) return;
      try {
        ws.send('{"type":"ping"}');
      } catch (e) {
        try { ws.close(); } catch (err) {}
        return;
      }
      var targetWs = ws;
      pongTimer = setTimeout(function () {
        pongTimer = null;
        if (ws === targetWs && targetWs.readyState === WebSocket.OPEN) {
          try { targetWs.close(); } catch (e) {}
        }
      }, timeoutMs);
    }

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
      clearPongTimer();
      manualClose = false;
      fatalClose = false;
      ws = new WebSocket(buildUrl());
      ws.onopen = function () {
        lastActivityAt = Date.now();
        if (handlers.onOpen) handlers.onOpen();
      };
      ws.onclose = function (ev) {
        clearPongTimer();
        if (handlers.onClose) handlers.onClose(ev);
        if (manualClose) return;
        if (ev && (ev.code === 4001 || ev.code === 4003 || ev.code === 4004)) {
          fatalClose = true;
          return;
        }
        retryTimer = setTimeout(connect, 2000);
      };
      ws.onmessage = function (ev) {
        lastActivityAt = Date.now();
        clearPongTimer();
        try {
          var msg = JSON.parse(ev.data);
          if (msg.type === 'pong') return;
          if (msg.type === 'history' && handlers.onHistory) {
            handlers.onHistory(msg.items);
          } else if (msg.type === 'room_state' && handlers.onRoomState) {
            handlers.onRoomState(msg);
          } else if (msg.type === 'result' && handlers.onResult) {
            handlers.onResult(msg);
          }
        } catch (e) {}
      };
    }

    heartbeatTimer = setInterval(function () {
      if (document.visibilityState !== 'visible' || !ws || ws.readyState !== WebSocket.OPEN) return;
      if (Date.now() - lastActivityAt > 20000) {
        probeConnection(5000);
      }
    }, 15000);

    function ensureAlive() {
      if (manualClose || fatalClose) return;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        connect();
      } else if (ws.readyState === WebSocket.OPEN) {
        probeConnection(4000);
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') ensureAlive();
    });
    global.addEventListener('online', ensureAlive);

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
    acquire();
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

  function createTalkDock(containerEl, options) {
    options = options || {};
    var getLang = options.getLang || detectLang;
    var getDict = options.getDict || function () { return {}; };
    var getConn = options.getConn || function () { return null; };
    var transcript = options.transcript;
    var requireName = !!options.requireName;

    containerEl.innerHTML =
      '<div data-dock="idle" class="flex flex-col items-center gap-2.5 sm:gap-3 w-full max-w-md mx-auto text-center">' +
        '<div class="flex flex-wrap items-center justify-center gap-2 w-full">' +
          '<div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full th-elevated border th-border text-xs font-medium th-text-secondary">' +
            '<span data-dock="connDot" class="w-2 h-2 rounded-full bg-slate-500 flex-shrink-0"></span>' +
            '<span data-dock="connLabel" data-i18n="connStatus">Connected</span>' +
          '</div>' +
          '<div class="inline-flex rounded-[11px] th-elevated border th-border p-0.5 text-xs font-semibold">' +
            '<button data-dock="engineWeb" type="button" aria-pressed="true" class="min-h-[38px] sm:min-h-[32px] px-3.5 py-1 rounded-[9px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400" data-i18n="engineWeb">Standard</button>' +
            '<button data-dock="engineLocal" type="button" aria-pressed="false" class="min-h-[38px] sm:min-h-[32px] px-3.5 py-1 rounded-[9px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400" data-i18n="engineLocal">Local AI</button>' +
          '</div>' +
        '</div>' +
        '<p data-dock="engineHint" class="hidden text-xs th-text-muted -mt-1" data-i18n="engineLocalHint">Runs privately on your device.</p>' +
        '<div class="w-full max-w-xs space-y-2">' +
          '<label for="dockNameInput" class="sr-only" data-i18n="namePlaceholder">Your name</label>' +
          '<input id="dockNameInput" type="text" autocomplete="nickname" enterkeyhint="done"' +
            ' class="w-full min-h-[44px] th-input rounded-[12px] px-4 py-2.5 text-center text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-sky-400"' +
            ' data-i18n-placeholder="namePlaceholder">' +
          '<p data-dock="nameError" role="alert" aria-live="polite" class="hidden text-rose-400 text-xs font-medium" data-i18n="nameError">Please type your name first.</p>' +
          '<div data-dock="pinBox" class="hidden w-full flex gap-2">' +
            '<label for="dockPinInput" class="sr-only" data-i18n="pinPlaceholder">4-digit PIN</label>' +
            '<input id="dockPinInput" type="text" inputmode="numeric" maxlength="4"' +
              ' class="flex-1 min-h-[44px] th-input rounded-[12px] px-4 py-2.5 text-center text-base font-mono tabular-nums tracking-[0.35em] outline-none focus-visible:ring-2 focus-visible:ring-sky-400"' +
              ' data-i18n-placeholder="pinPlaceholder">' +
            '<button data-dock="pinBtn" type="button" class="min-h-[44px] min-w-[44px] px-4 py-2.5 rounded-[12px] bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 motion-reduce:transition-none motion-reduce:active:scale-100" data-i18n="pinConnect">OK</button>' +
          '</div>' +
        '</div>' +
        '<button data-dock="talkBtn" type="button" class="w-[74px] h-[74px] sm:w-20 sm:h-20 rounded-full bg-sky-600 hover:bg-sky-500 shadow-lg shadow-sky-950/30 ring-4 ring-sky-500/15 disabled:opacity-50 active:scale-[0.96] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 motion-reduce:transition-none motion-reduce:active:scale-100 flex flex-col items-center justify-center gap-1">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="w-[22px] h-[22px] flex-shrink-0" aria-hidden="true">' +
            '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>' +
            '<path d="M19 10v2a7 7 0 0 1-14 0v-2"/>' +
            '<line x1="12" y1="19" x2="12" y2="23"/>' +
            '<line x1="8" y1="23" x2="16" y2="23"/>' +
          '</svg>' +
          '<span class="text-white font-semibold text-[11px] leading-none tracking-tight" data-i18n="talk">Talk</span>' +
        '</button>' +
        '<p data-dock="status" role="status" aria-live="polite" class="th-text-muted text-xs min-h-4"></p>' +
      '</div>' +
      '<div data-dock="live" class="hidden flex items-center gap-3 w-full max-w-sm mx-auto py-1">' +
        '<span class="flex items-center gap-1 text-rose-500 flex-shrink-0" aria-hidden="true">' +
          '<span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span>' +
        '</span>' +
        '<span class="flex-1 text-sm font-medium th-text-secondary text-left truncate" data-i18n="listening">Listening…</span>' +
        '<span data-dock="timer" class="text-xs font-mono tabular-nums th-text-muted">00:00</span>' +
        '<button data-dock="stopBtn" type="button" class="h-11 min-w-[88px] bg-rose-600 hover:bg-rose-500 text-white rounded-full px-5 font-semibold active:scale-[0.97] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 motion-reduce:transition-none motion-reduce:active:scale-100" data-i18n="stop">Stop</button>' +
      '</div>';

    function q(name) {
      return containerEl.querySelector('[data-dock="' + name + '"]');
    }

    var idleEl = q('idle');
    var liveEl = q('live');
    var connDot = q('connDot');
    var connLabel = q('connLabel');
    var nameInput = /** @type {HTMLInputElement} */ (containerEl.querySelector('#dockNameInput'));
    var nameError = q('nameError');
    var pinBox = q('pinBox');
    var pinInput = /** @type {HTMLInputElement} */ (containerEl.querySelector('#dockPinInput'));
    var pinBtn = q('pinBtn');
    var engineWebBtn = q('engineWeb');
    var engineLocalBtn = q('engineLocal');
    var engineHint = q('engineHint');
    var talkBtn = /** @type {HTMLButtonElement} */ (q('talkBtn'));
    var stopBtn = q('stopBtn');
    var statusEl = q('status');
    var timerEl = q('timer');

    try {
      var savedName = localStorage.getItem('hearable_name');
      if (savedName) nameInput.value = savedName;
    } catch (e) {}
    nameInput.addEventListener('input', function () {
      try { localStorage.setItem('hearable_name', nameInput.value.trim()); } catch (e) {}
    });

    if (options.initialPin) pinInput.value = options.initialPin;
    if (options.showPinBox) pinBox.classList.remove('hidden');

    pinBtn.addEventListener('click', function () {
      if (options.onPinSubmit) options.onPinSubmit(pinInput.value.trim());
    });

    var SpeechRecognition = global.SpeechRecognition || global.webkitSpeechRecognition;
    var engine = 'web';
    try {
      var savedEngine = localStorage.getItem('hearable_engine');
      if (savedEngine === 'local' || savedEngine === 'web') engine = savedEngine;
    } catch (e) {}
    if (!SpeechRecognition) engine = 'local';

    function applyEngineUi() {
      var t = getDict();
      var isLocal = engine === 'local';
      engineWebBtn.className = 'min-h-[38px] sm:min-h-[32px] px-3.5 py-1 rounded-[9px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ' + (!isLocal ? 'ios-seg-thumb' : 'th-text-muted');
      engineLocalBtn.className = 'min-h-[38px] sm:min-h-[32px] px-3.5 py-1 rounded-[9px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ' + (isLocal ? 'ios-seg-thumb' : 'th-text-muted');
      engineWebBtn.setAttribute('aria-pressed', isLocal ? 'false' : 'true');
      engineLocalBtn.setAttribute('aria-pressed', isLocal ? 'true' : 'false');
      engineHint.classList.toggle('hidden', !isLocal);
      if (!SpeechRecognition && !isLocal) {
        statusEl.textContent = t.unsupportedBrowser || '';
      } else if (statusEl.textContent === t.unsupportedBrowser) {
        statusEl.textContent = '';
      }
    }
    applyEngineUi();

    engineWebBtn.addEventListener('click', function () {
      engine = 'web';
      try { localStorage.setItem('hearable_engine', engine); } catch (e) {}
      applyEngineUi();
    });
    engineLocalBtn.addEventListener('click', function () {
      engine = 'local';
      try { localStorage.setItem('hearable_engine', engine); } catch (e) {}
      applyEngineUi();
    });

    var recognition = null;
    var listening = false;
    var shouldRestart = false;
    var restartTimer = null;
    var restartAttempts = 0;
    var timerInterval = null;
    var seconds = 0;

    // Local AI (Whisper Web Worker) state
    var whisperWorker = null;
    var whisperReady = false;
    var whisperBusy = false;
    var pendingChunk = null;
    var mediaStream = null;
    var audioCtx = null;
    var scriptNode = null;
    var workletNode = null;
    var workletUrl = null;
    var sampleBuffer = [];
    var sampleCount = 0;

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

    function setListening(on) {
      listening = on;
      idleEl.classList.toggle('hidden', on);
      liveEl.classList.toggle('hidden', !on);
      nameInput.disabled = on;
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

    function ensureWorker() {
      if (whisperWorker) return whisperWorker;
      whisperWorker = new Worker('/whisper-worker.js', { type: 'module' });
      whisperWorker.addEventListener('message', function (ev) {
        var msg = ev.data;
        var t = getDict();
        if (!msg) return;
        if (msg.type === 'progress') {
          if (!listening) {
            statusEl.textContent = (t.loadingModel || 'Loading Local AI…') + ' ' + msg.progress + '%';
          }
        } else if (msg.type === 'ready') {
          whisperReady = true;
        } else if (msg.type === 'result') {
          whisperBusy = false;
          if (msg.text) {
            sendResult(msg.text, true);
            if (transcript) transcript.appendFinal(speakerName(), msg.text);
          }
          if (pendingChunk && listening) {
            var next = pendingChunk;
            pendingChunk = null;
            sendAudioToWorker(next);
          }
        } else if (msg.type === 'error') {
          whisperBusy = false;
          if (!whisperReady) {
            setListening(false);
            stopLocalAudio();
            statusEl.textContent = t.modelError || '';
          }
        }
      });
      whisperWorker.addEventListener('error', function () {
        whisperBusy = false;
        setListening(false);
        stopLocalAudio();
        statusEl.textContent = getDict().modelError || '';
      });
      return whisperWorker;
    }

    function loadWhisperModel() {
      var w = ensureWorker();
      if (whisperReady) return Promise.resolve();
      return /** @type {Promise<void>} */ (new Promise(function (resolve, reject) {
        function onMsg(ev) {
          if (!ev.data) return;
          if (ev.data.type === 'ready') {
            w.removeEventListener('message', onMsg);
            resolve();
          } else if (ev.data.type === 'error') {
            w.removeEventListener('message', onMsg);
            reject(new Error(ev.data.message || 'load failed'));
          }
        }
        w.addEventListener('message', onMsg);
        w.postMessage({ type: 'load' });
      }));
    }

    function downsampleTo16k(input, inputRate) {
      if (inputRate === 16000) return input;
      var ratio = inputRate / 16000;
      var outLength = Math.floor(input.length / ratio);
      var result = new Float32Array(outLength);
      for (var i = 0; i < outLength; i++) {
        result[i] = input[Math.floor(i * ratio)];
      }
      return result;
    }

    function mergeAndCheckVoice(chunks, totalSamples) {
      var merged = new Float32Array(totalSamples);
      var offset = 0;
      var sumSq = 0;
      for (var i = 0; i < chunks.length; i++) {
        var c = chunks[i];
        merged.set(c, offset);
        offset += c.length;
        for (var j = 0; j < c.length; j++) sumSq += c[j] * c[j];
      }
      var rms = Math.sqrt(sumSq / Math.max(totalSamples, 1));
      return rms > 0.008 ? merged : null;
    }

    function sendAudioToWorker(pcm16k) {
      if (!pcm16k || !whisperWorker) return;
      if (whisperBusy) {
        pendingChunk = pcm16k;
        return;
      }
      whisperBusy = true;
      whisperWorker.postMessage(
        { type: 'transcribe', audio: pcm16k, language: getLang() === 'nl' ? 'dutch' : 'english' },
        [pcm16k.buffer]
      );
    }

    function flushSampleBuffer() {
      if (sampleCount === 0) return;
      var pcm = mergeAndCheckVoice(sampleBuffer, sampleCount);
      sampleBuffer = [];
      sampleCount = 0;
      if (pcm) sendAudioToWorker(pcm);
    }

    function startLocalAudio() {
      var t = getDict();
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !AudioCtx) {
        setListening(false);
        statusEl.textContent = t.micError || '';
        return;
      }
      statusEl.textContent = t.loadingModel || '';
      talkBtn.disabled = true;

      Promise.all([
        loadWhisperModel(),
        navigator.mediaDevices.getUserMedia({ audio: true })
      ]).then(function (results) {
        talkBtn.disabled = false;
        mediaStream = results[1];
        try {
          audioCtx = new AudioCtx({ sampleRate: 16000 });
        } catch (e) {
          audioCtx = new AudioCtx();
        }
        var source = audioCtx.createMediaStreamSource(mediaStream);
        sampleBuffer = [];
        sampleCount = 0;

        var CHUNK_SAMPLES = 16000 * 3.5;
        function pushAudioFrame(raw) {
          if (!listening || !audioCtx) return;
          var pcm16 = downsampleTo16k(new Float32Array(raw), audioCtx.sampleRate);
          sampleBuffer.push(pcm16);
          sampleCount += pcm16.length;
          if (sampleCount >= CHUNK_SAMPLES) flushSampleBuffer();
        }

        function attachScriptProcessor() {
          scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
          scriptNode.onaudioprocess = function (ev) {
            pushAudioFrame(ev.inputBuffer.getChannelData(0));
          };
          source.connect(scriptNode);
          scriptNode.connect(audioCtx.destination);
        }

        var finishStart = function () {
          statusEl.textContent = '';
          setListening(true);
        };

        if (audioCtx.audioWorklet && global.AudioWorkletNode && global.Blob && global.URL) {
          var procCode = 'class HearableCapture extends AudioWorkletProcessor{process(inputs){var c=inputs[0]&&inputs[0][0];if(c&&c.length){this.port.postMessage(c);}return true;}}registerProcessor("hearable-capture",HearableCapture);';
          workletUrl = URL.createObjectURL(new Blob([procCode], { type: 'application/javascript' }));
          return audioCtx.audioWorklet.addModule(workletUrl).then(function () {
            if (!audioCtx) return;
            workletNode = new global.AudioWorkletNode(audioCtx, 'hearable-capture');
            workletNode.port.onmessage = function (ev) {
              if (ev.data) pushAudioFrame(ev.data);
            };
            source.connect(workletNode);
            workletNode.connect(audioCtx.destination);
            finishStart();
          }).catch(function () {
            if (workletUrl) {
              try { URL.revokeObjectURL(workletUrl); } catch (e) {}
              workletUrl = null;
            }
            attachScriptProcessor();
            finishStart();
          });
        }

        attachScriptProcessor();
        finishStart();
      }).catch(function (err) {
        talkBtn.disabled = false;
        setListening(false);
        stopLocalAudio();
        statusEl.textContent = (err && err.name === 'NotAllowedError') ? (t.micError || '') : (t.modelError || '');
      });
    }

    function stopLocalAudio() {
      flushSampleBuffer();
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
      if (audioCtx) {
        try { audioCtx.close(); } catch (e) {}
        audioCtx = null;
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach(function (tr) { tr.stop(); });
        mediaStream = null;
      }
    }

    function startRecognition() {
      var t = getDict();
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = speechLocaleFor(getLang());

      recognition.onstart = function () {
        restartAttempts = 0;
      };
      recognition.onresult = function (event) {
        restartAttempts = 0;
        var name = speakerName();
        for (var i = event.resultIndex; i < event.results.length; i++) {
          var result = event.results[i];
          var rawText = result[0].transcript;
          if (result.isFinal) {
            var formatted = formatSentence(rawText);
            if (formatted) {
              sendResult(formatted, true);
              if (transcript) transcript.appendFinal(name, formatted);
            }
          } else {
            sendResult(rawText, false);
            if (transcript) transcript.setInterim(name, rawText);
          }
        }
      };
      recognition.onerror = function (event) {
        var cur = getDict();
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
          shouldRestart = false;
          setListening(false);
          statusEl.textContent = cur.micError || '';
        } else if (event.error === 'network') {
          shouldRestart = false;
          setListening(false);
          statusEl.textContent = cur.networkError || '';
        }
      };
      recognition.onend = function () {
        if (!shouldRestart) return;
        restartTimer = setTimeout(function () {
          if (!shouldRestart) return;
          try {
            recognition.start();
          } catch (e) {
            restartAttempts += 1;
            if (restartAttempts <= 3) {
              restartTimer = setTimeout(function () {
                if (shouldRestart) startRecognition();
              }, 300);
            } else {
              shouldRestart = false;
              setListening(false);
              statusEl.textContent = getDict().micError || '';
            }
          }
        }, 150);
      };
      shouldRestart = true;
      try {
        recognition.start();
      } catch (e) {
        shouldRestart = false;
        setListening(false);
        statusEl.textContent = t.micError || '';
      }
    }

    function stopRecognition() {
      shouldRestart = false;
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (recognition) {
        try { recognition.stop(); } catch (e) {}
      }
      statusEl.textContent = getDict().done || '';
    }

    talkBtn.addEventListener('click', function () {
      var t = getDict();
      if (requireName && !nameInput.value.trim()) {
        nameError.classList.remove('hidden');
        return;
      }
      nameError.classList.add('hidden');
      statusEl.textContent = '';
      if (engine === 'local') {
        startLocalAudio();
        return;
      }
      if (!SpeechRecognition) {
        statusEl.textContent = t.unsupportedBrowser || '';
        return;
      }
      setListening(true);
      startRecognition();
    });

    stopBtn.addEventListener('click', function () {
      var t = getDict();
      setListening(false);
      if (engine === 'local') {
        stopLocalAudio();
        statusEl.textContent = t.done || '';
      } else {
        stopRecognition();
      }
    });

    return {
      onConnOpen: function () {
        pinBox.classList.add('hidden');
        connDot.classList.remove('bg-slate-500');
        connDot.classList.add('bg-emerald-500');
        connLabel.textContent = getDict().connStatus || '';
      },
      onConnClose: function (ev) {
        var t = getDict();
        connDot.classList.remove('bg-emerald-500');
        connDot.classList.add('bg-slate-500');
        var code = ev && ev.code;
        if (code === 4001) {
          pinBox.classList.remove('hidden');
          connLabel.textContent = t.invalidPin || '';
        } else if (code === 4003) {
          connLabel.textContent = t.roomLocked || '';
        } else if (code === 4004) {
          connLabel.textContent = t.roomEnded || '';
        } else {
          connLabel.textContent = t.disconnStatus || '';
        }
      },
      onLangChange: function () {
        var t = getDict();
        var conn = getConn();
        if (conn) connLabel.textContent = conn.isOpen() ? (t.connStatus || '') : (t.disconnStatus || '');
        if (engine === 'web' && !SpeechRecognition) statusEl.textContent = t.unsupportedBrowser || '';
        if (listening && engine === 'web' && recognition) {
          shouldRestart = false;
          try { recognition.stop(); } catch (e) {}
          startRecognition();
        }
      }
    };
  }

  function createTwoTapConfirm(btnEl, options) {
    if (!btnEl) return;
    options = options || {};
    var timeoutMs = options.timeoutMs || 2500;
    var armed = false;
    var timer = null;

    function reset() {
      armed = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (options.onStateChange) options.onStateChange(false);
      else if (options.getIdleText) btnEl.textContent = options.getIdleText();
    }

    btnEl.addEventListener('click', function () {
      if (!armed) {
        armed = true;
        if (options.onStateChange) options.onStateChange(true);
        else if (options.getConfirmText) btnEl.textContent = options.getConfirmText();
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
    initTheme: initTheme,
    initFontSize: initFontSize,
    createTwoTapConfirm: createTwoTapConfirm,
    formatDuration: formatDuration,
    speechLocaleFor: speechLocaleFor,
    formatSentence: formatSentence,
    createTranscript: createTranscript,
    createTalkDock: createTalkDock,
    connectRoom: connectRoom,
    keepScreenAwake: keepScreenAwake
  };
})(window);
