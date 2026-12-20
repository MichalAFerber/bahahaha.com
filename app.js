(function () {
  "use strict";

  var SITE_ORIGIN = "https://bahahaha.com";
  var MAX_DISPLAY_CHARS = 88;
  var MAX_SLUG_CHARS = 80;
  var DEFAULT_HEADLINE = "Someone is laughing at this.";
  var DEFAULT_TITLE = "bahahaha.com — Someone is laughing at this.";

  var TIERS = [
    {
      name: "Polite Corporate Chuckle",
      label: "heh",
      vibrate: [18],
    },
    {
      name: "Genuine Snort",
      label: "HA",
      vibrate: [22, 30, 28],
    },
    {
      name: "Sitcom Studio Laugh",
      label: "HAHA",
      vibrate: [16, 24, 16, 24, 16, 24, 20],
    },
    {
      name: "Unhinged Cackle",
      label: "AHAHA",
      vibrate: [12, 16, 12, 16, 12, 16, 12, 16, 30],
    },
    {
      name: "Full Supervillain Monologue Laugh",
      label: "MWA",
      vibrate: [40, 30, 40, 30, 50, 40, 80],
    },
  ];

  var headlineEl = document.getElementById("headline");
  var laughButton = document.getElementById("laugh-button");
  var laughLabel = document.getElementById("laugh-button-label");
  var tierCaption = document.getElementById("tier-caption");
  var muteToggle = document.getElementById("mute-toggle");
  var laughTarget = document.getElementById("laugh-target");
  var previewUrl = document.getElementById("preview-url");
  var copyLink = document.getElementById("copy-link");
  var shareLink = document.getElementById("share-link");
  var copyStatus = document.getElementById("copy-status");

  var tapCount = 0;
  var muted = false;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var copyResetTimer = 0;
  var springTimer = 0;

  var audio = {
    ctx: null,
    master: null,
    limiter: null,
    active: [],
    generation: 0,
  };

  function safeDecode(value) {
    try {
      return decodeURIComponent(String(value).replace(/\+/g, " "));
    } catch (err) {
      return String(value);
    }
  }

  function collapseWhitespace(value) {
    return String(value).replace(/[\s\u00a0]+/g, " ").trim();
  }

  function humanizeSlug(raw) {
    var decoded = safeDecode(raw);
    decoded = decoded.replace(/[-_]+/g, " ");
    decoded = collapseWhitespace(decoded);
    decoded = decoded.replace(/[<>]/g, "");
    return decoded;
  }

  function truncateDisplay(text) {
    if (text.length <= MAX_DISPLAY_CHARS) {
      return { text: text, truncated: false };
    }
    var sliced = text.slice(0, MAX_DISPLAY_CHARS - 1).replace(/\s+\S*$/, "");
    if (!sliced) {
      sliced = text.slice(0, MAX_DISPLAY_CHARS - 1);
    }
    return { text: sliced + "…", truncated: true };
  }

  function readTargetPhrase() {
    var params = new URLSearchParams(window.location.search);
    var queryAt = params.get("at");
    if (queryAt) {
      return humanizeSlug(queryAt);
    }

    var path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (path.indexOf("/at/") === 0) {
      return humanizeSlug(path.slice(4));
    }
    return "";
  }

  function buildHeadline(phrase) {
    if (!phrase) {
      return DEFAULT_HEADLINE;
    }
    var clipped = truncateDisplay(phrase);
    var body = clipped.text;
    if (/[.!?…]$/.test(body)) {
      return "Someone is laughing at " + body;
    }
    return "Someone is laughing at " + body + ".";
  }

  function applyRoute() {
    var phrase = readTargetPhrase();
    var headline = buildHeadline(phrase);
    headlineEl.textContent = headline;
    document.title = phrase ? "bahahaha.com — " + headline : DEFAULT_TITLE;
    if (!reduceMotion) {
      headlineEl.classList.remove("is-pop");
      void headlineEl.offsetWidth;
      headlineEl.classList.add("is-pop");
    }
  }

  function slugify(text) {
    var cleaned = collapseWhitespace(text).toLowerCase();
    if (!cleaned) {
      return "your-crypto-pitch";
    }
    var slug = cleaned
      .replace(/['’"]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "");
    if (!slug) {
      slug = "this";
    }
    if (slug.length > MAX_SLUG_CHARS) {
      slug = slug.slice(0, MAX_SLUG_CHARS).replace(/-+$/g, "");
    }
    return slug || "this";
  }

  function currentShareUrl() {
    return SITE_ORIGIN + "/at/" + slugify(laughTarget.value);
  }

  function updatePreview() {
    previewUrl.textContent = currentShareUrl();
  }

  function setCopyStatus(message) {
    copyStatus.textContent = message;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      try {
        var ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (ok) {
          resolve();
        } else {
          reject(new Error("copy failed"));
        }
      } catch (err) {
        document.body.removeChild(area);
        reject(err);
      }
    });
  }

  function ensureAudio() {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    if (!audio.ctx) {
      audio.ctx = new AudioCtx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = muted ? 0 : 0.85;
      audio.limiter = audio.ctx.createDynamicsCompressor();
      audio.limiter.threshold.value = -18;
      audio.limiter.knee.value = 8;
      audio.limiter.ratio.value = 12;
      audio.limiter.attack.value = 0.003;
      audio.limiter.release.value = 0.12;
      audio.master.connect(audio.limiter);
      audio.limiter.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === "suspended") {
      audio.ctx.resume();
    }
    return audio.ctx;
  }

  function stopActiveLaughs() {
    var now = audio.ctx ? audio.ctx.currentTime : 0;
    audio.active.forEach(function (node) {
      try {
        if (node.gain) {
          node.gain.gain.cancelScheduledValues(now);
          node.gain.gain.setTargetAtTime(0.0001, now, 0.015);
        }
        if (node.stop) {
          node.stop(now + 0.04);
        }
      } catch (err) {
        /* already stopped */
      }
    });
    audio.active = [];
  }

  function track(node) {
    audio.active.push(node);
    return node;
  }

  function haBurst(ctx, start, duration, freq, gainValue, type) {
    var osc = ctx.createOscillator();
    var filter = ctx.createBiquadFilter();
    var gain = ctx.createGain();
    osc.type = type || "sawtooth";
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(70, freq * 0.82), start + duration);
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(Math.min(1800, freq * 3.2), start);
    filter.Q.value = 2.4;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
    track({
      gain: gain,
      stop: function (when) {
        osc.stop(when);
      },
    });
  }

  function noiseBurst(ctx, start, duration, gainValue, frequency) {
    var length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    var src = ctx.createBufferSource();
    var filter = ctx.createBiquadFilter();
    var gain = ctx.createGain();
    src.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.9;
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(start);
    src.stop(start + duration + 0.02);
    track({
      gain: gain,
      stop: function (when) {
        src.stop(when);
      },
    });
  }

  function playTier(tierIndex) {
    var ctx = ensureAudio();
    if (!ctx || muted) {
      return;
    }
    audio.generation += 1;
    stopActiveLaughs();
    var t = ctx.currentTime + 0.01;

    if (tierIndex === 0) {
      haBurst(ctx, t, 0.11, 210, 0.18, "triangle");
      haBurst(ctx, t + 0.16, 0.1, 198, 0.14, "triangle");
    } else if (tierIndex === 1) {
      noiseBurst(ctx, t, 0.09, 0.22, 1400);
      haBurst(ctx, t + 0.05, 0.16, 260, 0.28, "sawtooth");
      haBurst(ctx, t + 0.24, 0.12, 230, 0.2, "square");
    } else if (tierIndex === 2) {
      var sitcom = [0, 0.16, 0.32, 0.5, 0.66];
      sitcom.forEach(function (offset, i) {
        haBurst(ctx, t + offset, 0.13, 240 + (i % 2) * 18, 0.26, "sawtooth");
      });
    } else if (tierIndex === 3) {
      var cackle = [0, 0.09, 0.18, 0.28, 0.37, 0.48, 0.58, 0.7];
      cackle.forEach(function (offset, i) {
        haBurst(ctx, t + offset, 0.1, 280 + (i % 3) * 35, 0.24, "square");
        if (i % 2 === 0) {
          noiseBurst(ctx, t + offset, 0.05, 0.08, 1800);
        }
      });
    } else {
      haBurst(ctx, t, 0.28, 160, 0.3, "sawtooth");
      haBurst(ctx, t + 0.3, 0.18, 190, 0.28, "sawtooth");
      haBurst(ctx, t + 0.5, 0.16, 175, 0.26, "square");
      haBurst(ctx, t + 0.7, 0.16, 200, 0.26, "sawtooth");
      haBurst(ctx, t + 0.9, 0.22, 150, 0.3, "sawtooth");
      haBurst(ctx, t + 1.16, 0.34, 130, 0.32, "sawtooth");
      noiseBurst(ctx, t + 0.02, 0.12, 0.1, 900);
    }
  }

  function haptic(tier) {
    if (typeof navigator.vibrate !== "function") {
      return;
    }
    try {
      navigator.vibrate(tier.vibrate);
    } catch (err) {
      /* ignore unsupported vibrate quirks */
    }
  }

  function currentTier() {
    if (tapCount <= 0) {
      return null;
    }
    return TIERS[Math.min(tapCount, TIERS.length) - 1];
  }

  function renderTier() {
    var tier = currentTier();
    if (!tier) {
      laughButton.removeAttribute("data-tier");
      laughLabel.textContent = "HA";
      tierCaption.textContent = "Tap to begin the laughing.";
      return;
    }
    var index = Math.min(tapCount, TIERS.length);
    laughButton.setAttribute("data-tier", String(index));
    laughLabel.textContent = tier.label;
    tierCaption.textContent = "Tier " + index + " of " + TIERS.length + ": " + tier.name;
  }

  function pulseButton() {
    laughButton.classList.add("is-pressed");
    window.setTimeout(function () {
      laughButton.classList.remove("is-pressed");
    }, 90);
    if (reduceMotion) {
      return;
    }
    laughButton.classList.remove("is-spring");
    void laughButton.offsetWidth;
    laughButton.classList.add("is-spring");
    window.clearTimeout(springTimer);
    springTimer = window.setTimeout(function () {
      laughButton.classList.remove("is-spring");
    }, 430);
  }

  function onLaughTap() {
    tapCount += 1;
    var tier = currentTier();
    renderTier();
    pulseButton();
    haptic(tier);
    playTier(Math.min(tapCount, TIERS.length) - 1);
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    muteToggle.setAttribute("aria-pressed", muted ? "true" : "false");
    muteToggle.setAttribute("aria-label", muted ? "Unmute laughs" : "Mute laughs");
    muteToggle.textContent = muted ? "Sound off" : "Sound on";
    if (audio.master) {
      audio.master.gain.setTargetAtTime(muted ? 0 : 0.85, audio.ctx.currentTime, 0.01);
    }
    if (muted) {
      if (audio.ctx) {
        stopActiveLaughs();
      }
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(0);
      }
    }
  }

  laughButton.addEventListener("click", onLaughTap);

  muteToggle.addEventListener("click", function () {
    setMuted(!muted);
  });

  laughTarget.addEventListener("input", updatePreview);

  copyLink.addEventListener("click", function () {
    var url = currentShareUrl();
    copyText(url).then(
      function () {
        copyLink.textContent = "Copied!";
        setCopyStatus("Copied!");
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(function () {
          copyLink.textContent = "Copy Link";
          setCopyStatus("");
        }, 1600);
      },
      function () {
        setCopyStatus("Copy failed. Select the link and copy it manually.");
      }
    );
  });

  if (typeof navigator.share === "function") {
    shareLink.hidden = false;
    shareLink.addEventListener("click", function () {
      var url = currentShareUrl();
      navigator
        .share({
          title: "bahahaha.com",
          text: headlineEl.textContent,
          url: url,
        })
        .catch(function () {
          /* user cancelled share sheet */
        });
    });
  }

  window.addEventListener("popstate", applyRoute);

  applyRoute();
  updatePreview();
  renderTier();
})();
