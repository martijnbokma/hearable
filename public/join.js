(function () {
      var I18N = Hearable.withBaseI18n({
        en: {
          navBack: "Back",
          joinKicker: "Speaker mode",
          joinTitle: "Join as a speaker",
          joinHint: "Enter the room code and 4-digit PIN shown on the reading screen",
          roomLabel: "Room code or invite link",
          roomPlaceholder: "abc123 or invite link",
          pinLabel: "4-digit PIN",
          pinPlaceholder: "0000",
          joinError: "Enter a valid room code and 4-digit PIN",
          joinBtn: "Join conversation",
          hostPrompt: "Starting a conversation yourself?",
          hostLink: "Open reading screen"
        },
        nl: {
          navBack: "Terug",
          joinKicker: "Sprekermodus",
          joinTitle: "Deelnemen als spreker",
          joinHint: "Vul de kamercode en 4-cijferige pincode van het leesscherm in",
          roomLabel: "Kamercode of uitnodigingslink",
          roomPlaceholder: "abc123 of uitnodigingslink",
          pinLabel: "4-cijferige pincode",
          pinPlaceholder: "0000",
          joinError: "Vul een geldige kamercode en 4-cijferige pincode in",
          joinBtn: "Deelnemen",
          hostPrompt: "Zelf een gesprek starten?",
          hostLink: "Open leesscherm"
        }
      });

      Hearable.initTheme(document.getElementById("themeToggle"));
      Hearable.initI18n(I18N, document.getElementById("langToggle"), function (lang) {
        document.title = lang === "nl" ? "Hearable | Deelnemen" : "Hearable | Join";
      });

      var roomInput = document.getElementById("roomInput");
      var pinInput = document.getElementById("pinInput");
      var joinError = document.getElementById("joinError");

      [roomInput, pinInput].forEach(function (el) {
        el.addEventListener("input", function () {
          el.removeAttribute("aria-invalid");
          joinError.classList.add("hidden");
        });
      });

      document.getElementById("joinForm").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var rawRoom = /** @type {HTMLInputElement} */ (roomInput).value.trim();
        var pin = /** @type {HTMLInputElement} */ (pinInput).value.trim();
        var roomId = rawRoom;
        try {
          if (rawRoom.indexOf("://") !== -1 || rawRoom.indexOf("room=") !== -1) {
            var parsed = new URL(rawRoom, location.origin);
            roomId = parsed.searchParams.get("room") || roomId;
            if (!pin && parsed.searchParams.get("pin")) pin = parsed.searchParams.get("pin");
          }
        } catch (e) { }

        var roomOk = /^[A-Za-z0-9_-]{6,64}$/.test(roomId);
        var pinOk = /^\d{4}$/.test(pin);
        roomInput.setAttribute("aria-invalid", roomOk ? "false" : "true");
        pinInput.setAttribute("aria-invalid", pinOk ? "false" : "true");
        if (!roomOk || !pinOk) {
          joinError.classList.remove("hidden");
          (roomOk ? pinInput : roomInput).focus();
          return;
        }
        joinError.classList.add("hidden");
        location.href = "/sender?room=" + encodeURIComponent(roomId) + "&pin=" + encodeURIComponent(pin);
      });
    })();
