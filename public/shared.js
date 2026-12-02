(function (global) {
  'use strict';

  var COLORS = ['#38bdf8', '#a78bfa', '#fbbf24', '#34d399', '#f472b6', '#fb923c'];
  var QUESTION_STARTERS_RE = /^(wie|wat|waar|wanneer|waarom|hoe|welke|kunnen|kan|mag|moet|wil|zou|heb|hebt|heeft|ben|bent|is|zijn|doet|doe|who|what|where|when|why|how|which|can|could|may|might|must|will|would|do|does|did|is|are|was|were|have|has)\b/i;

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

    function colorFor(name) {
      if (!(name in speakerColors)) {
        speakerColors[name] = COLORS[speakerOrder.length % COLORS.length];
        speakerOrder.push(name);
      }
      return speakerColors[name];
    }

    function notifyChange() {
      if (emptyEl) emptyEl.classList.toggle('hidden', turns.length > 0);
      if (options.onTurnsChange) options.onTurnsChange(turns);
    }

    var scrollPending = false;
    function scrollDown() {
      var nearBottom = containerEl.scrollHeight - containerEl.scrollTop - containerEl.clientHeight < 120;
      if (!nearBottom || scrollPending) return;
      scrollPending = true;
      requestAnimationFrame(function () {
        scrollPending = false;
        containerEl.scrollTop = containerEl.scrollHeight;
      });
    }

    function renderNewTurn(name, timeOverride) {
      var color = colorFor(name);
      var wrap = document.createElement('div');
      wrap.className = options.wrapClass || 'flex gap-3';

      var dot = document.createElement('span');
      dot.className = options.dotClass || 'w-3 h-3 rounded-full mt-2 flex-shrink-0';
      dot.style.background = color;

      var body = document.createElement('div');
      body.className = 'min-w-0';

      var head = document.createElement('p');
      head.className = options.headClass || 'font-bold';
      head.style.color = color;
      var time = timeOverride || new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      head.textContent = options.showTime ? (name + ' · ' + time) : name;

      var textEl = document.createElement('p');
      textEl.className = options.textClass || 'text';

      body.appendChild(head);
      body.appendChild(textEl);
      wrap.appendChild(dot);
      wrap.appendChild(body);
      containerEl.appendChild(wrap);

      var turn = { name: name, text: '', dotEl: dot, textEl: textEl, time: time };
      turns.push(turn);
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
        '<span class="italic text-slate-400">' + escapeHtml(text) + '</span>';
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
      containerEl.innerHTML = '';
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

  global.Hearable = {
    detectLang: detectLang,
    initI18n: initI18n,
    speechLocaleFor: speechLocaleFor,
    formatSentence: formatSentence,
    createTranscript: createTranscript,
    connectRoom: connectRoom,
    keepScreenAwake: keepScreenAwake
  };
})(window);
