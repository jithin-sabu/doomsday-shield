(() => {
  const onYouTube = location.hostname.endsWith("youtube.com");

  // ---- Where things are on each site ----------------------------------------------------------

  const YT = {
    cards: [
      "ytd-video-renderer", "ytd-compact-video-renderer", "ytd-grid-video-renderer",
      "ytd-playlist-panel-video-renderer", "yt-lockup-view-model", "ytm-shorts-lockup-view-model",
      "ytd-comment-view-model", "ytd-post-renderer", "ytd-watch-metadata",
    ].join(","),
    text: [
      "#video-title", "h3 a", "h4", ".metadata-snippet-text", "#expander #content",
      "#content-text", "h1 yt-formatted-string", "#description-inner",
      'yt-content-metadata-view-model a[href*="/watch"]', // tracks listed under a mix or playlist
    ].join(","),
    media: "ytd-thumbnail > a#thumbnail, yt-thumbnail-view-model, ytd-macro-markers-list-item-renderer #thumbnail, #content-attachment",
    textParts: (card) => [...card.querySelectorAll(YT.text)],
    mediaParts: (card) => [...card.querySelectorAll(YT.media)],
    image(card) {
      const href = card.querySelector('a[href*="/watch?v="], a[href*="/shorts/"]')?.getAttribute("href") ?? "";
      const id = href.match(/(?:[?&]v=|\/shorts\/)([\w-]{11})/)?.[1];
      return id && card.querySelector(YT.media) ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null;
    },
  };

  const X_MEDIA = /pbs\.twimg\.com\/(media|card_img|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//;
  const PROFILE_LINK = /^\/\w{1,15}$/;
  const X = {
    cards: 'article, a[href*="src=trend_click"]',
    textParts(card) {
      if (card.matches("a")) return [card.parentElement];
      return [...card.querySelectorAll('[data-testid="tweetText"], [dir="auto"]')].filter((el) => {
        if (el.closest("button") || el.parentElement.closest('[data-testid="tweetText"]')) return false;
        return !PROFILE_LINK.test(el.closest("a")?.getAttribute("href") ?? "");
      });
    },
    mediaParts(card) {
      const found = [...card.querySelectorAll("img, video")]
        .filter((el) => el.tagName === "VIDEO" || X_MEDIA.test(el.src))
        .map((el) => el.parentElement);
      return [...new Set(found)];
    },
    image(card) {
      const img = [...card.querySelectorAll("img")].find((el) => X_MEDIA.test(el.src));
      const src = img?.src ?? card.querySelector("video[poster]")?.poster;
      if (!src) return null;
      const url = new URL(src);
      if (url.searchParams.has("name")) url.searchParams.set("name", "small");
      return url.href;
    },
  };

  const site = onYouTube ? YT : X;

  // ---- State ----------------------------------------------------------------------------------

  let settings = DS_DEFAULTS;
  let judge = dsMakeRules(settings);
  const seen = new WeakMap(); // card -> signature it was last judged on
  const shown = new Set(); // signatures the user chose to reveal
  const verdicts = new Map(); // signature -> verdict promise from the AI check

  // ---- Covering and uncovering ----------------------------------------------------------------

  function paint(card, cover, pending = false) {
    const texts = cover.text ? site.textParts(card) : [];
    const media = cover.media ? site.mediaParts(card) : [];
    const scope = card.matches("a") ? card.parentElement : card;

    for (const el of [scope, ...scope.querySelectorAll("[data-ds-text]")]) {
      if (!texts.includes(el)) el.removeAttribute("data-ds-text");
    }
    for (const el of scope.querySelectorAll("[data-ds-media]")) {
      if (!media.includes(el)) el.removeAttribute("data-ds-media");
    }
    for (const el of texts) el.setAttribute("data-ds-text", "");
    for (const el of media) {
      if (el.hasAttribute("data-ds-media")) continue;
      el.setAttribute("data-ds-media", getComputedStyle(el).position === "static" ? "static" : "");
    }

    const covered = texts.length > 0 || media.length > 0;
    scope.toggleAttribute("data-ds-card", covered);
    scope.toggleAttribute("data-ds-pending", covered && pending);
    if (!covered) scope.removeAttribute("data-ds-armed");

    // Tooltips repeat the title, so they are put aside while the text is covered.
    for (const el of scope.querySelectorAll(texts.length ? "[title]" : "[data-ds-title]")) {
      if (texts.length) {
        el.setAttribute("data-ds-title", el.title);
        el.removeAttribute("title");
      } else {
        if (!el.title) el.title = el.getAttribute("data-ds-title");
        el.removeAttribute("data-ds-title");
      }
    }
  }

  function check(card, force = false) {
    if (!settings.enabled) return paint(card, { text: false, media: false });

    const text = site.textParts(card).map((el) => el.textContent.trim()).filter(Boolean).join("\n");
    const image = site.image(card);
    const sig = `${image ?? ""}|${text}`;
    const rule = judge(text);

    if (shown.has(sig)) rule.text = rule.media = false;
    const flagged = rule.text || rule.media;
    const wantsAI =
      settings.aiEnabled && !shown.has(sig) && (flagged || (settings.aiScope === "all" && image));

    if (!wantsAI) {
      seen.set(card, sig);
      return paint(card, rule);
    }

    const known = verdicts.get(sig);
    if (known?.value) {
      seen.set(card, sig);
      return paint(card, known.value);
    }
    // Stay covered until the answer arrives.
    paint(card, flagged ? rule : { text: false, media: true }, true);
    if (!force && seen.get(card) === sig) return;
    seen.set(card, sig);
    nearby.unobserve(card);
    nearby.observe(card);
  }

  // Only posts close to the screen are sent to the AI check.
  const nearby = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        nearby.unobserve(target);
        ask(target);
      }
    },
    { rootMargin: "500px" },
  );

  async function ask(card) {
    const sig = seen.get(card);
    if (!sig) return;
    const split = sig.indexOf("|");
    const image = sig.slice(0, split) || null;
    const text = sig.slice(split + 1);

    let entry = verdicts.get(sig);
    if (!entry) {
      entry = {};
      verdicts.set(sig, entry);
      entry.done = chrome.runtime
        .sendMessage({ type: "classify", text, image })
        .catch(() => null)
        .then((v) => {
          // If the check fails, fall back to what the keywords said.
          entry.value = v && !v.error ? { text: v.text, media: v.media } : judge(text);
        });
    }
    await entry.done;
    if (seen.get(card) !== sig || shown.has(sig) || !settings.enabled) return;
    paint(card, entry.value);
  }

  // ---- Watching the page ----------------------------------------------------------------------

  // Runs as a microtask, so a card is covered before the browser draws it.
  const observer = new MutationObserver((records) => {
    const cards = new Set();
    for (const { target, addedNodes } of records) {
      const el = target.nodeType === 1 ? target : target.parentElement;
      const card = el?.closest(site.cards);
      if (card) cards.add(card);
      for (const node of addedNodes) {
        if (node.nodeType !== 1) continue;
        for (const c of node.querySelectorAll(site.cards)) cards.add(c);
        if (node.matches(site.cards)) cards.add(node);
      }
    }
    for (const card of cards) check(card);
    if (cards.size) matchTheme();
  });

  function checkAll() {
    for (const card of document.querySelectorAll(site.cards)) check(card, true);
    matchTheme();
  }

  // Bars are black on light pages and grey on dark ones. Pages set their background late, so wait a beat.
  let themeTimer = null;
  function matchTheme() {
    themeTimer ??= setTimeout(() => {
      themeTimer = null;
      if (!document.body) return;
      const root = document.documentElement;
      const channels = [document.body, root]
        .map((el) => getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number))
        .find((c) => c && c[3] !== 0);
      const dark = root.hasAttribute("dark") || (channels && channels[0] + channels[1] + channels[2] < 300);
      root.toggleAttribute("data-ds-dark", Boolean(dark));
    }, 250);
  }
  addEventListener("load", matchTheme);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", matchTheme);

  // ---- Revealing: first click arms, second click shows ----------------------------------------

  function onClick(e) {
    if (!(e.target instanceof Element)) return;
    const parts = "[data-ds-text], [data-ds-media]";
    const link = e.target.closest("a");
    if (!e.target.closest(parts) && !link?.querySelector(parts)) return;
    const scope = e.target.closest("[data-ds-card]");
    if (!scope) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    if (!scope.hasAttribute("data-ds-armed")) {
      scope.setAttribute("data-ds-armed", "");
      setTimeout(() => scope.removeAttribute("data-ds-armed"), 3000);
      return;
    }
    const card = scope.matches(site.cards) ? scope : scope.querySelector(site.cards);
    shown.add(seen.get(card));
    check(card);
  }
  addEventListener("click", onClick, true);
  addEventListener("auxclick", onClick, true);

  // YouTube plays a preview when the pointer rests on a thumbnail. Keep it from noticing covered ones.
  if (onYouTube) {
    for (const type of ["pointerover", "pointerenter", "pointermove", "mouseover", "mouseenter", "mousemove"]) {
      addEventListener(type, (e) => {
        if (!(e.target instanceof Element)) return;
        const covered = Boolean(e.target.closest("[data-ds-card]"));
        if (covered) e.stopImmediatePropagation();
        if (type === "pointerover" && !e.target.closest("ytd-video-preview")) {
          document.documentElement.toggleAttribute("data-ds-nopreview", covered);
        }
      }, true);
    }
  }

  // ---- Start ----------------------------------------------------------------------------------

  async function load() {
    settings = await chrome.storage.local.get(DS_DEFAULTS);
    judge = dsMakeRules(settings);
    verdicts.clear();
    checkAll();
  }
  observer.observe(document, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["href"],
  });
  chrome.storage.onChanged.addListener((changes) => {
    // A new key means posts that could not be checked before can be checked now.
    const newKey = changes.apiKey?.newValue?.length > 20;
    if (newKey || Object.keys(changes).some((k) => k in DS_DEFAULTS)) load();
  });
  load();
})();
