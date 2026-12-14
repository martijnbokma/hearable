(function () {
  var I18N = Hearable.withBaseI18n({
    en: {
      jumpLatest: "Jump to latest ↑",
      title: "Live transcript",
      stageSubtitle: "Large, high-contrast captions, updated as people speak",
      skipTranscript: "Skip to transcript",
      textSizeGroup: "Transcript text size",
      langGroup: "Interface language",
      scanHint: "Scan to join as a speaker",
      emptyTitle: "You’re the first one here.",
      emptyHint: "Share the room code or link below. As soon as someone speaks, their words appear here as big, readable captions with colour-coded speakers so you always know who said what.",
      copy: "Copy", save: "Save", keep: "Keep", clear: "Clear",
      clearConfirm: "Tap again to clear",
      talk: "Speak", stop: "Stop",
      listening: "Listening…",
      done: "",
      connStatus: "Live",
      pinPlaceholder: "4-digit PIN",
      savedMeetings: "Saved meetings",
      savedBtn: "Saved meetings",
      savedShort: "Saved",
      noMeetings: "No saved meetings yet.",
      noMatches: "No matching conversations.",
      searchPlaceholder: "Search conversations or speakers…",
      kept: "Saved",
      copied: "Copied",
      copyLink: "Copy link",
      showQr: "Show QR code",
      emptyBadge: "Room ready",
      deleteMeeting: "Delete",
      confirmDelete: "Confirm?",
      turnLabel: "turn",
      turnsLabel: "turns",
      back: "Back",
      close: "Close",
      menu: "Menu",
      navNew: "New conversation",
      navNewShort: "New room",
      invite: "Invite",
      lock: "Lock",
      unlock: "Locked",
      end: "End",
      endConfirm: "Confirm end",
      codeLabel: "Room code",
      pinLabel: "Guest PIN",
      inviteLinkLabel: "Invite link",
      quickPlaceholder: "Type a message…",
      quickSend: "Send",
      tip1Title: "Speak naturally",
      tip1Body: "No need to slow down. Local AI smooths filler words and punctuation.",
      tip2Title: "Read at your size",
      tip2Body: "Use A− / A+ in the header to scale captions up to 64px.",
      tip3Title: "Nothing is lost",
      tip3Body: "Save any conversation to this browser to search or export later.",
      uncertain: "Unsure transcription, may be misheard",
      fullscreen: "Fullscreen",
      exitFullscreen: "Exit fullscreen",
      stageActions: "Conversation actions",
      pageCaption: "Hearable. Live speech transcription designed for hard-of-hearing conversations."
    },
    nl: {
      jumpLatest: "Naar nieuwste ↑",
      title: "Live transcript",
      stageSubtitle: "Grote, contrastrijke ondertiteling, direct bijgewerkt tijdens het spreken",
      scanHint: "Scan om mee te praten",
      emptyTitle: "Je bent de eerste in de kamer.",
      emptyHint: "Deel de kamercode of link hieronder. Zodra iemand spreekt, verschijnen de woorden hier als grote, leesbare ondertiteling met kleurcodes per spreker.",
      copy: "Kopiëren", save: "Opslaan", keep: "Bewaar", clear: "Wissen",
      clearConfirm: "Tik nogmaals om te wissen",
      talk: "Spreek", stop: "Stop",
      listening: "Luistert…",
      done: "",
      connStatus: "Live",
      pinPlaceholder: "4-cijferige pincode",
      savedMeetings: "Opgeslagen sessies",
      savedBtn: "Opgeslagen sessies",
      savedShort: "Bewaard",
      noMeetings: "Nog geen opgeslagen gesprekken.",
      noMatches: "Geen overeenkomende gesprekken.",
      searchPlaceholder: "Zoek op woord of spreker…",
      kept: "Bewaard",
      copied: "Gekopieerd",
      copyLink: "Kopieer link",
      showQr: "Toon QR-code",
      emptyBadge: "Kamer klaar",
      deleteMeeting: "Verwijder",
      confirmDelete: "Zeker?",
      turnLabel: "beurt",
      turnsLabel: "beurten",
      back: "Terug",
      close: "Sluiten",
      menu: "Menu",
      skipTranscript: "Ga naar transcript",
      textSizeGroup: "Tekstgrootte transcript",
      langGroup: "Interfacetaal",
      navNew: "Nieuw gesprek",
      navNewShort: "Nieuwe kamer",
      invite: "Uitnodigen",
      lock: "Vergrendel",
      unlock: "Vergrendeld",
      end: "Beëindigen",
      endConfirm: "Zeker?",
      codeLabel: "Kamercode",
      pinLabel: "Gast-PIN",
      inviteLinkLabel: "Uitnodigingslink",
      quickPlaceholder: "Typ een bericht…",
      quickSend: "Verstuur",
      tip1Title: "Spreek natuurlijk",
      tip1Body: "Je hoeft niet langzamer te praten. Lokale AI ruimt interpunctie op.",
      tip2Title: "Lees op jouw formaat",
      tip2Body: "Gebruik A− / A+ in de header om ondertiteling tot 64px te vergroten.",
      tip3Title: "Niets gaat verloren",
      tip3Body: "Bewaar elk gesprek in deze browser om later te zoeken of exporteren.",
      uncertain: "Onzekere transcriptie, mogelijk verkeerd gehoord",
      fullscreen: "Volledig scherm",
      exitFullscreen: "Sluit volledig scherm",
      stageActions: "Gespreksacties",
      pageCaption: "Hearable. Live spraaktranscriptie ontworpen voor gesprekken met slechthorenden."
    }
  });

  var lang = /** @type {string} */ (Hearable.detectLang());
  var t = I18N[lang];
  Hearable.initTheme(document.getElementById("themeToggle"));

  var params = new URLSearchParams(location.search);
  var roomMatch = location.pathname.match(/^\/r\/([^/]+)$/);
  var HOST_KEY = roomMatch ? (params.get("key") || "") : "";
  var IS_HOST = !!roomMatch && !!HOST_KEY;
  var ROOM_ID = IS_HOST ? roomMatch[1] : (params.get("room") || "");
  var roomPin = IS_HOST ? "" : (params.get("pin") || "");

  function senderUrl() {
    var link = /** @type {HTMLAnchorElement | null} */ (document.querySelector('a[href*="/sender?room="]'));
    return link ? link.href : "";
  }

  var toastEl = document.getElementById("toast");
  var toastTextEl = document.getElementById("toastText");
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl || !toastTextEl) return;
    toastTextEl.textContent = msg;
    toastEl.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-visible");
    }, 2200);
  }

  if (!ROOM_ID) {
    document.getElementById("app").classList.add("hidden");
    document.getElementById("invalidMsg").classList.remove("hidden");
    Hearable.initI18n(I18N, null);
    return;
  }

  var roomHeaderCode = document.getElementById("roomHeaderCode");
  if (roomHeaderCode && !IS_HOST) {
    roomHeaderCode.textContent = ROOM_ID;
  }

  var actionsEl = document.getElementById("transcriptActions");
  var transcriptCountEl = document.getElementById("transcriptCount");
  var statusBadgeEl = document.getElementById("statusBadge");
  var dotEl = document.getElementById("dot");
  var hostNavActions = document.getElementById("hostNavActions");
  var hostMobileActions = document.getElementById("hostMobileActions");
  var emptyHostCard = document.getElementById("emptyHostCard");
  var meetingsBtn = document.getElementById("meetingsBtn");

  if (!IS_HOST) {
    hostNavActions.classList.add("hidden");
    hostMobileActions.classList.add("hidden");
    emptyHostCard.classList.add("hidden");
    meetingsBtn.classList.add("hidden");
    document.getElementById("inviteSection").classList.add("hidden");
  }

  function ensureActions(currentTurns) {
    var show = IS_HOST && currentTurns.length > 0;
    actionsEl.classList.toggle("hidden", !show);
    if (transcriptCountEl) {
      var n = currentTurns.length;
      transcriptCountEl.textContent = n > 0 ? (n + " " + (n === 1 ? t.turnLabel : t.turnsLabel)) : "";
      transcriptCountEl.classList.toggle("hidden", !show);
    }
  }

  var transcript = Hearable.createTranscript(
    document.getElementById("transcript"),
    document.getElementById("empty"),
    {
      showTime: true,
      newestFirst: true,
      scrollEl: document.querySelector(".hr-stage-scroll"),
      jumpBtnEl: document.getElementById("jumpLatestBtn"),
      wrapClass: "turn",
      dotClass: "w-2.5 h-2.5 rounded-full flex-shrink-0",
      headClass: "font-semibold text-caption",
      textClass: "text",
      defaultSpeaker: "Speaker",
      uncertainLabel: function () { return t.uncertain || "Unsure transcription"; },
      onTurnsChange: ensureActions
    }
  );

  // Text size (18-64px, default 30)
  Hearable.initFontSize({
    storageKey: "hearable_size",
    min: 18,
    max: 64,
    step: 2,
    defaultSize: 30,
    minusEl: document.getElementById("aMinus"),
    plusEl: document.getElementById("aPlus"),
    badgeEl: document.getElementById("sizeBadge")
  });

  // Elapsed room timer
  var elapsedChip = document.getElementById("elapsedChip");
  var roomSecs = 0;
  setInterval(function () {
    roomSecs++;
    if (elapsedChip) elapsedChip.textContent = Hearable.formatDuration(roomSecs);
  }, 1000);

  // Copy buttons inside empty state cards
  document.querySelectorAll("[data-copy-value]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var val = btn.getAttribute("data-copy-value") || "";
      if (!val || !navigator.clipboard) return;
      navigator.clipboard.writeText(val).then(function () {
        showToast(t.copied + " · " + val);
      }).catch(function () {});
    });
  });

  // Footer / stage actions
  function formatTurnsText(turnsList) {
    return (turnsList || []).map(function (tn) { return tn.name + " (" + tn.time + "): " + tn.text; }).join("\n");
  }
  function plainText() {
    return formatTurnsText(transcript.getTurns());
  }
  function showIconFeedback(btnEl) {
    var idleIcon = btnEl.querySelector('[data-icon="idle"]');
    var doneIcon = btnEl.querySelector('[data-icon="done"]');
    if (idleIcon && doneIcon) {
      idleIcon.classList.add("hidden");
      doneIcon.classList.remove("hidden");
      setTimeout(function () {
        doneIcon.classList.add("hidden");
        idleIcon.classList.remove("hidden");
      }, 1500);
      return true;
    }
    return false;
  }

  function copyWithFeedback(btnEl, text, getIdleLabel) {
    if (!navigator.clipboard || !btnEl) return;
    var target = btnEl.querySelector("[data-copy-label]") || btnEl;
    navigator.clipboard.writeText(text).then(function () {
      showToast(t.copied);
      if (showIconFeedback(btnEl)) {
        btnEl.setAttribute("aria-label", t.copied);
        setTimeout(function () { btnEl.setAttribute("aria-label", getIdleLabel()); }, 1500);
        return;
      }
      target.textContent = t.copied;
      setTimeout(function () { target.textContent = getIdleLabel(); }, 1500);
    }).catch(function () {});
  }
  function downloadText(text, filename) {
    var blob = new Blob([text], { type: "text/plain" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  var copyBtn = document.getElementById("copyBtn");
  copyBtn.addEventListener("click", function () {
    copyWithFeedback(copyBtn, plainText(), function () { return t.copy; });
  });
  document.getElementById("saveBtn").addEventListener("click", function () {
    downloadText(plainText(), "hearable-transcript.txt");
    setStageActionsMenu(false);
  });

  var clearBtn = document.getElementById("clearBtn");
  var clearDefaultLabel = document.getElementById("clearDefaultLabel");
  var clearConfirmLabel = document.getElementById("clearConfirmLabel");
  Hearable.createTwoTapConfirm(clearBtn, {
    labelEl: clearConfirmLabel,
    getIdleText: function () {
      clearConfirmLabel.classList.add("hidden");
      if (clearDefaultLabel) clearDefaultLabel.classList.remove("hidden");
      clearBtn.setAttribute("aria-label", t.clear);
      return "";
    },
    getConfirmText: function () {
      clearConfirmLabel.classList.remove("hidden");
      if (clearDefaultLabel) clearDefaultLabel.classList.add("hidden");
      clearBtn.setAttribute("aria-label", t.clearConfirm);
      return t.clearConfirm;
    },
    onConfirm: function () {
      transcript.clear();
      setStageActionsMenu(false);
    }
  });

  // Saved meetings, kept only in this browser’s IndexedDB
  var STOPWORDS = new Set([
    "the", "a", "an", "and", "or", "but", "is", "are", "was", "were", "be", "been", "to", "of", "in", "on", "at",
    "for", "with", "as", "by", "that", "this", "it", "its", "i", "you", "he", "she", "we", "they", "not", "have",
    "has", "had", "will", "would", "can", "could", "do", "does", "did", "so", "if", "than", "then", "there",
    "here", "what", "which", "who", "when", "where", "how", "just", "also", "very", "my", "your", "our", "their",
    "de", "het", "een", "en", "of", "maar", "zijn", "was", "waren", "wordt", "worden", "te", "van", "aan", "voor",
    "met", "als", "door", "dat", "dit", "ik", "jij", "je", "hij", "zij", "we", "wij", "ze", "niet", "hebben", "heeft",
    "had", "zal", "zou", "kan", "kunnen", "kon", "doe", "doet", "deed", "dus", "dan", "er", "daar", "hier", "wat",
    "welke", "wie", "wanneer", "waar", "hoe", "gewoon", "ook", "heel", "mijn", "jouw", "onze", "hun", "die", "deze"
  ]);

  function summarize(fullText, maxSentences) {
    maxSentences = maxSentences || 5;
    var sentences = (fullText.match(/[^.!?]+[.!?]*/g) || []).map(function (s) { return s.trim(); }).filter(Boolean);
    if (sentences.length <= maxSentences) return sentences.join(" ");

    var wordsOf = function (s) { return s.toLowerCase().match(/[a-z0-9àáâäèéêëìíîïòóôöùúûüý']+/g) || []; };
    var freq = {};
    sentences.forEach(function (s) {
      wordsOf(s).forEach(function (w) {
        if (!STOPWORDS.has(w) && w.length > 2) freq[w] = (freq[w] || 0) + 1;
      });
    });

    var scored = sentences.map(function (s, idx) {
      var words = wordsOf(s);
      var score = 0;
      words.forEach(function (w) { score += freq[w] || 0; });
      return { idx: idx, text: s, score: score / Math.max(words.length, 1) };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    var top = scored.slice(0, maxSentences);
    top.sort(function (a, b) { return a.idx - b.idx; });
    return top.map(function (tn) { return tn.text; }).join(" ");
  }

  var MEETINGS_DB = "hearable-meetings", MEETINGS_STORE = "meetings";
  var meetingsDbPromise = null;
  function openMeetingsDb() {
    if (meetingsDbPromise) return meetingsDbPromise;
    meetingsDbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(MEETINGS_DB, 1);
      req.onupgradeneeded = function () {
        req.result.createObjectStore(MEETINGS_STORE, { keyPath: "id" });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onclose = function () { meetingsDbPromise = null; };
        resolve(db);
      };
      req.onerror = function () {
        meetingsDbPromise = null;
        reject(req.error);
      };
    });
    return meetingsDbPromise;
  }
  function saveMeeting(meeting) {
    return openMeetingsDb().then(function (db) {
      return /** @type {Promise<void>} */ (new Promise(function (resolve, reject) {
        var tx = db.transaction(MEETINGS_STORE, "readwrite");
        tx.objectStore(MEETINGS_STORE).put(meeting);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      }));
    });
  }
  function listMeetings() {
    return openMeetingsDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(MEETINGS_STORE, "readonly").objectStore(MEETINGS_STORE).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function deleteMeeting(id) {
    return openMeetingsDb().then(function (db) {
      return /** @type {Promise<void>} */ (new Promise(function (resolve, reject) {
        var tx = db.transaction(MEETINGS_STORE, "readwrite");
        tx.objectStore(MEETINGS_STORE).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      }));
    });
  }

  var keepBtn = document.getElementById("keepBtn");
  keepBtn.addEventListener("click", function () {
    var currentTurns = transcript.getTurns();
    if (currentTurns.length === 0) return;
    var fullText = plainText();
    var meeting = {
      id: Date.now() + "-" + Math.random().toString(36).slice(2),
      roomId: ROOM_ID,
      savedAt: new Date().toISOString(),
      turns: currentTurns.map(function (tn) { return { name: tn.name, text: tn.text, time: tn.time }; }),
      summary: summarize(fullText)
    };
    saveMeeting(meeting).then(function () {
      showToast(t.kept);
      if (showIconFeedback(keepBtn)) {
        keepBtn.setAttribute("aria-label", t.kept);
        setTimeout(function () { keepBtn.setAttribute("aria-label", t.keep); }, 1500);
      }
    });
  });

  // Saved-meetings overlay
  var meetingsOverlay = document.getElementById("meetingsOverlay");
  var meetingsList = document.getElementById("meetingsList");
  var meetingsEmpty = document.getElementById("meetingsEmpty");
  var meetingDetail = document.getElementById("meetingDetail");
  var meetingsBack = document.getElementById("meetingsBack");
  var meetingsSearchWrap = document.getElementById("meetingsSearchWrap");
  var meetingsSearch = document.getElementById("meetingsSearch");
  var cachedMeetings = [];

  function renderMeetingsList() {
    var q = (/** @type {HTMLInputElement} */ (meetingsSearch).value || "").trim().toLowerCase();
    var filtered = cachedMeetings.filter(function (m) {
      if (!q) return true;
      if ((m.summary || "").toLowerCase().indexOf(q) !== -1) return true;
      return (m.turns || []).some(function (tn) {
        return (tn.name || "").toLowerCase().indexOf(q) !== -1 || (tn.text || "").toLowerCase().indexOf(q) !== -1;
      });
    });

    meetingsList.innerHTML = "";
    meetingsEmpty.textContent = cachedMeetings.length === 0 ? t.noMeetings : t.noMatches;
    meetingsEmpty.classList.toggle("hidden", filtered.length > 0);
    meetingsList.classList.toggle("hidden", filtered.length === 0);

    var frag = document.createDocumentFragment();
    filtered.forEach(function (m) {
      var card = document.createElement("div");
      card.className = "th-surface border th-border rounded-2xl p-4 flex items-start gap-3";

      var main = document.createElement("button");
      main.type = "button";
      main.className = "cursor-pointer flex-1 min-w-0 text-left hr-focus rounded-lg";

      var metaRow = document.createElement("div");
      metaRow.className = "flex flex-wrap items-center gap-2 text-xs th-text-muted";
      var dateSpan = document.createElement("span");
      dateSpan.textContent = new Date(m.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      metaRow.appendChild(dateSpan);

      var turnsArr = m.turns || [];
      if (turnsArr.length > 0) {
        var countSpan = document.createElement("span");
        countSpan.textContent = "· " + turnsArr.length + " " + t.turnsLabel;
        metaRow.appendChild(countSpan);
      }

      var summaryLine = document.createElement("p");
      summaryLine.className = "mt-1.5 text-sm th-text line-clamp-2";
      summaryLine.textContent = m.summary || "";
      main.appendChild(metaRow);
      main.appendChild(summaryLine);
      main.addEventListener("click", function () { showMeetingDetail(m); });

      var del = document.createElement("button");
      del.type = "button";
      del.className = "cursor-pointer min-h-[38px] px-3.5 py-1.5 hr-btn-danger text-xs font-semibold flex-shrink-0 hr-focus";
      del.textContent = t.deleteMeeting;
      Hearable.createTwoTapConfirm(del, {
        getIdleText: function () { return t.deleteMeeting; },
        getConfirmText: function () { return t.confirmDelete; },
        onConfirm: function () {
          deleteMeeting(m.id).then(function () {
            cachedMeetings = cachedMeetings.filter(function (item) { return item.id !== m.id; });
            renderMeetingsList();
          });
        }
      });

      card.appendChild(main);
      card.appendChild(del);
      frag.appendChild(card);
    });
    meetingsList.appendChild(frag);
  }

  function showMeetingsList() {
    meetingDetail.classList.add("hidden");
    meetingsBack.classList.add("hidden");
    meetingsSearchWrap.classList.remove("hidden");
    listMeetings().then(function (meetings) {
      meetings.sort(function (a, b) { return b.savedAt.localeCompare(a.savedAt); });
      cachedMeetings = meetings;
      renderMeetingsList();
    });
  }

  function showMeetingDetail(m) {
    meetingsList.classList.add("hidden");
    meetingsSearchWrap.classList.add("hidden");
    meetingsEmpty.classList.add("hidden");
    meetingsBack.classList.remove("hidden");
    meetingDetail.classList.remove("hidden");
    meetingDetail.innerHTML = "";
    meetingsBack.focus();

    var topBar = document.createElement("div");
    topBar.className = "flex flex-wrap items-center justify-between gap-2";

    var dateLine = document.createElement("p");
    dateLine.className = "text-sm th-text-muted";
    dateLine.textContent = new Date(m.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    topBar.appendChild(dateLine);

    var actionWrap = document.createElement("div");
    actionWrap.className = "flex items-center gap-2";
    var detailCopy = document.createElement("button");
    detailCopy.type = "button";
    detailCopy.className = "cursor-pointer min-h-[38px] px-3.5 py-1.5 hr-btn-secondary text-xs font-semibold hr-focus";
    detailCopy.textContent = t.copy;
    detailCopy.addEventListener("click", function () {
      copyWithFeedback(detailCopy, formatTurnsText(m.turns), function () { return t.copy; });
    });

    var detailSave = document.createElement("button");
    detailSave.type = "button";
    detailSave.className = "cursor-pointer min-h-[38px] px-3.5 py-1.5 hr-btn-secondary text-xs font-semibold hr-focus";
    detailSave.textContent = t.save;
    detailSave.addEventListener("click", function () {
      downloadText(formatTurnsText(m.turns), "hearable-" + m.savedAt.slice(0, 10) + ".txt");
    });

    actionWrap.appendChild(detailCopy);
    actionWrap.appendChild(detailSave);
    topBar.appendChild(actionWrap);
    meetingDetail.appendChild(topBar);

    if (m.summary) {
      var summaryBox = document.createElement("div");
      summaryBox.className = "th-surface border th-border rounded-2xl p-4";
      var summaryText = document.createElement("p");
      summaryText.className = "text-sm leading-relaxed";
      summaryText.textContent = m.summary;
      summaryBox.appendChild(summaryText);
      meetingDetail.appendChild(summaryBox);
    }

    var turnsBox = document.createElement("div");
    turnsBox.className = "space-y-3";
    var turnsFrag = document.createDocumentFragment();
    (m.turns || []).forEach(function (tn) {
      var p = document.createElement("p");
      p.className = "text-base leading-relaxed";
      var strong = document.createElement("span");
      strong.className = "font-medium";
      strong.textContent = tn.name + " (" + tn.time + "): ";
      p.appendChild(strong);
      p.appendChild(document.createTextNode(tn.text));
      turnsFrag.appendChild(p);
    });
    turnsBox.appendChild(turnsFrag);
    meetingDetail.appendChild(turnsBox);
  }

  var searchTimer = null;
  meetingsSearch.addEventListener("input", function () {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(renderMeetingsList, 150);
  });
  var meetingsBtn = document.getElementById("meetingsBtn");
  var meetingsCloseBtn = document.getElementById("meetingsClose");
  var appEl = document.getElementById("app");

  function openMeetings() {
    setMoreMenu(false);
    meetingsOverlay.classList.remove("hidden");
    appEl.inert = true;
    showMeetingsList();
    meetingsCloseBtn.focus();
  }

  function closeMeetings() {
    meetingsOverlay.classList.add("hidden");
    appEl.inert = false;
    meetingsBtn.focus();
  }

  meetingsBtn.addEventListener("click", openMeetings);
  meetingsCloseBtn.addEventListener("click", closeMeetings);
  meetingsBack.addEventListener("click", function () {
    showMeetingsList();
    meetingsSearch.focus();
  });

  var moreMenu = document.getElementById("moreMenu");
  var moreMenuBtn = document.getElementById("moreMenuBtn");
  function setMoreMenu(open) {
    moreMenu.classList.toggle("is-open", open);
    moreMenuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  moreMenuBtn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    setMoreMenu(!moreMenu.classList.contains("is-open"));
  });
  document.addEventListener("click", function (ev) {
    if (moreMenu.classList.contains("is-open") && ev.target instanceof Node && !moreMenu.contains(ev.target) && !moreMenuBtn.contains(ev.target)) {
      setMoreMenu(false);
    }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    if (!meetingsOverlay.classList.contains("hidden")) {
      closeMeetings();
    } else if (moreMenu.classList.contains("is-open")) {
      setMoreMenu(false);
      moreMenuBtn.focus();
    } else if (stageActionsMenu && !stageActionsMenu.classList.contains("hidden")) {
      setStageActionsMenu(false);
      if (stageActionsBtn) stageActionsBtn.focus();
    } else if (inviteSection && !inviteSection.classList.contains("hidden")) {
      setInviteSection(false);
    } else if (appEl && appEl.classList.contains("is-fullscreen")) {
      setFullscreen(false);
    }
  });

  var topbarStageSlot = document.getElementById("topbarStageSlot");
  var stageActionsHome = document.getElementById("stageActionsHome");
  var stageActionsWrap = document.getElementById("stageActionsWrap");
  var stageActionsBtn = document.getElementById("stageActionsBtn");
  var stageActionsMenu = document.getElementById("stageActionsMenu");

  function syncStageActionsSlot(mq) {
    if (!stageActionsWrap || !topbarStageSlot || !stageActionsHome) return;
    if (mq.matches) {
      if (stageActionsWrap.parentNode !== topbarStageSlot) topbarStageSlot.appendChild(stageActionsWrap);
    } else if (stageActionsWrap.parentNode !== stageActionsHome) {
      stageActionsHome.appendChild(stageActionsWrap);
    }
  }
  if (typeof window.matchMedia === "function") {
    var stageMq = window.matchMedia("(max-width: 639.98px)");
    syncStageActionsSlot(stageMq);
    if (stageMq.addEventListener) {
      stageMq.addEventListener("change", syncStageActionsSlot);
    } else if (stageMq.addListener) {
      stageMq.addListener(syncStageActionsSlot);
    }
  }

  function setStageActionsMenu(open) {
    if (!stageActionsMenu || !stageActionsBtn) return;
    stageActionsMenu.classList.toggle("hidden", !open);
    stageActionsBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (stageActionsBtn) {
    stageActionsBtn.addEventListener("click", function () {
      setStageActionsMenu(stageActionsMenu.classList.contains("hidden"));
    });
  }
  document.addEventListener("click", function (ev) {
    if (stageActionsMenu && !stageActionsMenu.classList.contains("hidden") &&
        stageActionsWrap && !stageActionsWrap.contains(/** @type {Node} */ (ev.target))) {
      setStageActionsMenu(false);
    }
  });

  var appEl = document.getElementById("app");
  var fullscreenBtn = document.getElementById("fullscreenBtn");
  var exitFullscreenBtn = document.getElementById("exitFullscreenBtn");

  function setFullscreen(on, skipNative) {
    if (!appEl) return;
    setStageActionsMenu(false);
    appEl.classList.toggle("is-fullscreen", on);
    if (fullscreenBtn) fullscreenBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (exitFullscreenBtn) exitFullscreenBtn.classList.toggle("hidden", !on);
    if (skipNative) return;
    if (on) {
      setMoreMenu(false);
      setInviteSection(false);
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        try {
          var p = document.documentElement.requestFullscreen();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
      if (exitFullscreenBtn) exitFullscreenBtn.focus();
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          var ep = document.exitFullscreen();
          if (ep && ep.catch) ep.catch(function () {});
        } catch (e) {}
      }
      if (fullscreenBtn) fullscreenBtn.focus();
    }
  }

  if (fullscreenBtn) {
    fullscreenBtn.addEventListener("click", function () {
      setFullscreen(!appEl.classList.contains("is-fullscreen"));
    });
  }
  if (exitFullscreenBtn) {
    exitFullscreenBtn.addEventListener("click", function () {
      setFullscreen(false);
    });
  }
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && appEl && appEl.classList.contains("is-fullscreen")) {
      setFullscreen(false, true);
    }
  });

  var inviteSection = document.getElementById("inviteSection");
  var inviteBtn = document.getElementById("inviteBtn");
  var inviteBtnMobile = document.getElementById("inviteBtnMobile");
  var inviteCloseBtn = document.getElementById("inviteCloseBtn");
  var copyInviteBtn = document.getElementById("copyInviteBtn");
  var emptyCopyBtn = document.getElementById("emptyCopyBtn");
  var emptyQrBtn = document.getElementById("emptyQrBtn");
  var lockBtn = document.getElementById("lockBtn");
  var lockLabel = document.getElementById("lockLabel");
  var lockBtnMobile = document.getElementById("lockBtnMobile");
  var endBtn = document.getElementById("endBtn");
  var endLabel = document.getElementById("endLabel");
  var endBtnMobile = document.getElementById("endBtnMobile");
  var roomLocked = false;

  function setInviteSection(show) {
    if (show) setMoreMenu(false);
    inviteSection.classList.toggle("hidden", !show);
    inviteBtn.setAttribute("aria-expanded", show ? "true" : "false");
    inviteBtnMobile.setAttribute("aria-expanded", show ? "true" : "false");
  }

  function toggleInviteSection() {
    setInviteSection(inviteSection.classList.contains("hidden"));
  }

  inviteBtn.addEventListener("click", toggleInviteSection);
  inviteBtnMobile.addEventListener("click", toggleInviteSection);
  if (inviteCloseBtn) {
    inviteCloseBtn.addEventListener("click", function () {
      setInviteSection(false);
    });
  }
  if (emptyQrBtn) {
    emptyQrBtn.addEventListener("click", toggleInviteSection);
  }

  if (copyInviteBtn) {
    copyInviteBtn.addEventListener("click", function () {
      copyWithFeedback(copyInviteBtn, senderUrl(), function () { return t.copyLink; });
    });
  }
  if (emptyCopyBtn) {
    emptyCopyBtn.addEventListener("click", function () {
      copyWithFeedback(emptyCopyBtn, senderUrl(), function () { return t.copyLink; });
    });
  }

  function renderLockBtn() {
    var label = roomLocked ? t.unlock : t.lock;
    lockLabel.textContent = label;
    lockBtnMobile.textContent = label;
    [lockBtn, lockBtnMobile].forEach(function (btn) {
      btn.setAttribute("aria-pressed", roomLocked ? "true" : "false");
      btn.classList.toggle("hr-room-btn-locked", roomLocked);
    });
  }

  var roomConn = null;
  var talkDock = Hearable.createTalkDock(document.getElementById("talkDock"), {
    transcript: transcript,
    connDotEl: dotEl,
    connLabelEl: document.getElementById("connStatusText"),
    getLang: function () { return lang; },
    getDict: function () { return t; },
    getConn: function () { return roomConn; },
    defaultSpeaker: function () { return IS_HOST ? (lang === "nl" ? "Ik" : "Me") : (lang === "nl" ? "Spreker" : "Speaker"); },
    requireName: !IS_HOST,
    initialPin: roomPin,
    showPinBox: !IS_HOST && !roomPin,
    onPinSubmit: function (pin) {
      roomPin = pin;
      if (roomConn) roomConn.reconnectWith({ role: "sender", pin: roomPin });
    }
  });

  roomConn = Hearable.connectRoom(ROOM_ID, {
    onOpen: function () {
      statusBadgeEl.classList.remove("is-offline");
      talkDock.onConnOpen();
    },
    onClose: function (ev) {
      statusBadgeEl.classList.add("is-offline");
      talkDock.onConnClose(ev);
    },
    onHistory: function (items) {
      transcript.applyHistory(items);
    },
    onRoomState: function (state) {
      roomLocked = !!state.locked;
      renderLockBtn();
    },
    onResult: function (msg) {
      var name = msg.naam || (lang === "nl" ? "Spreker" : "Speaker");
      talkDock.noteParticipant(name);
      if (msg.isFinal) transcript.appendFinal(name, msg.tekst, undefined, { confidence: msg.confidence });
      else transcript.setInterim(name, msg.tekst);
    },
    onSpeaking: function (msg) {
      var name = msg.naam || (lang === "nl" ? "Spreker" : "Speaker");
      talkDock.noteParticipant(name);
      transcript.setSpeaking(name, !!msg.speaking);
    }
  }, IS_HOST ? { role: "host", key: HOST_KEY } : { role: "sender", pin: roomPin });

  function toggleLock() {
    roomConn.send({ type: "set_lock", locked: !roomLocked });
  }
  lockBtn.addEventListener("click", toggleLock);
  lockBtnMobile.addEventListener("click", toggleLock);

  function handleEndConfirm() {
    roomConn.send({ type: "end_room" });
    location.href = "/";
  }
  Hearable.createTwoTapConfirm(endBtn, {
    labelEl: endLabel,
    getIdleText: function () { return t.end; },
    getConfirmText: function () { return t.endConfirm; },
    onConfirm: handleEndConfirm
  });
  Hearable.createTwoTapConfirm(endBtnMobile, {
    getIdleText: function () { return t.end; },
    getConfirmText: function () { return t.endConfirm; },
    onConfirm: handleEndConfirm
  });

  function syncActionTooltips() {
    copyBtn.setAttribute("title", t.copy);
    document.getElementById("saveBtn").setAttribute("title", t.save);
    keepBtn.setAttribute("title", t.keep);
    clearBtn.setAttribute("title", t.clear);
  }
  syncActionTooltips();

  var langEnBtn = document.getElementById("langEnBtn");
  var langNlBtn = document.getElementById("langNlBtn");
  function syncLangButtons(activeLang) {
    if (langEnBtn) {
      langEnBtn.classList.toggle("th-surface", activeLang === "en");
      langEnBtn.classList.toggle("th-text", activeLang === "en");
      langEnBtn.classList.toggle("th-text-muted", activeLang !== "en");
      langEnBtn.classList.toggle("shadow-sm", activeLang === "en");
      langEnBtn.setAttribute("aria-pressed", activeLang === "en" ? "true" : "false");
    }
    if (langNlBtn) {
      langNlBtn.classList.toggle("th-surface", activeLang === "nl");
      langNlBtn.classList.toggle("th-text", activeLang === "nl");
      langNlBtn.classList.toggle("th-text-muted", activeLang !== "nl");
      langNlBtn.classList.toggle("shadow-sm", activeLang === "nl");
      langNlBtn.setAttribute("aria-pressed", activeLang === "nl" ? "true" : "false");
    }
  }

  var i18n = Hearable.initI18n(I18N, null, function (newLang, newDict) {
    lang = newLang;
    t = newDict;
    document.title = lang === "nl" ? "Hearable | Live transcript" : "Hearable | Live Transcript";
    syncLangButtons(lang);
    renderLockBtn();
    syncActionTooltips();
    ensureActions(transcript.getTurns());
    talkDock.onLangChange();
  });

  if (langEnBtn) {
    langEnBtn.addEventListener("click", function () {
      try { localStorage.setItem("hearable_lang", "en"); } catch (e) {}
      i18n.apply("en");
    });
  }
  if (langNlBtn) {
    langNlBtn.addEventListener("click", function () {
      try { localStorage.setItem("hearable_lang", "nl"); } catch (e) {}
      i18n.apply("nl");
    });
  }

  Hearable.keepScreenAwake();
})();
