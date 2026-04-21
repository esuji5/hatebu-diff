// はてブDiff - content script
// 見出しが視野に入った記事だけを記録し、前回からの差分を表示する

(() => {
  const STORAGE_KEY = "hatebuDiff:entries";
  const META_KEY = "hatebuDiff:meta";
  const STYLE_KEY = "hatebuDiff:style";
  const EXPIRE_MS = 30 * 24 * 60 * 60 * 1000; // 30日
  const COOLDOWN_MS = 15 * 60 * 1000; // 15分: 同じ記事の基準値更新を抑制
  const PROCESSED_ATTR = "data-hatebu-diff-processed";
  const OBSERVED_ATTR = "data-hatebu-diff-observed";
  const USERS_ROW_CLASS = "hatebu-diff-users-row";
  const DEFAULT_STYLE = "subtle";

  const observedTargets = new WeakMap();
  let processingQueue = Promise.resolve();

  const visibilityObserver = new IntersectionObserver(
    (entries) => {
      for (const observed of entries) {
        if (!observed.isIntersecting) continue;

        const entry = observedTargets.get(observed.target);
        visibilityObserver.unobserve(observed.target);
        observedTargets.delete(observed.target);

        if (!entry) continue;
        enqueueProcess(entry);
      }
    },
    {
      root: null,
      threshold: 0.25,
    }
  );

  /**
   * ページ上の各エントリーから { url, users, container, userLink, titleLink } を抽出する
   */
  function extractEntries() {
    const results = [];
    const seen = new Set();
    const userLinks = document.querySelectorAll('a[href*="/entry/"]');

    for (const link of userLinks) {
      const text = (link.textContent || "").trim();
      const match = text.match(/^(\d+)\s*users?$/i);
      if (!match) continue;

      const users = parseInt(match[1], 10);
      if (!Number.isFinite(users)) continue;

      const entryUrl = normalizeEntryUrl(link.href);
      if (!entryUrl || seen.has(entryUrl)) continue;
      seen.add(entryUrl);

      const container =
        link.closest(
          ".entrylist-contents, .entrylist-item, li, article, .bookmark-item"
        ) || link.parentElement;
      if (!container) continue;

      results.push({
        url: entryUrl,
        users,
        container,
        userLink: link,
        titleLink: findTitleLink(container, entryUrl, link),
      });
    }

    return results;
  }

  /**
   * 見出しリンクを探す。見つからなければカード全体を監視対象にする。
   */
  function findTitleLink(container, entryUrl, userLink) {
    const selectors = [
      ".entrylist-contents-title a",
      "h1 a",
      "h2 a",
      "h3 a",
      "h4 a",
      'a.js-keyboard-openable[href]:not([href*="/entry/"])',
      'a[href]:not([href*="/entry/"]):not([href*="/site/"])',
    ];

    for (const selector of selectors) {
      const candidates = container.querySelectorAll(selector);
      for (const candidate of candidates) {
        if (candidate === userLink) continue;
        if (!(candidate instanceof HTMLAnchorElement)) continue;
        if (candidate.href === entryUrl) return candidate;
      }
    }

    return container;
  }

  /**
   * はてブのエントリーURL (/entry/s/example.com/path など) から元記事URLを復元する
   */
  function normalizeEntryUrl(hatebuUrl) {
    try {
      const u = new URL(hatebuUrl);
      let m = u.pathname.match(/^\/entry\/s\/(.+)$/);
      if (m) return "https://" + m[1];

      m = u.pathname.match(/^\/entry\/(https?:\/\/.+)$/);
      if (m) return m[1];

      m = u.pathname.match(/^\/entry\/(.+)$/);
      if (m) return "http://" + m[1];

      return null;
    } catch {
      return null;
    }
  }

  async function loadStore() {
    const data = await chrome.storage.local.get([STORAGE_KEY, META_KEY, STYLE_KEY]);
    return {
      entries: data[STORAGE_KEY] || {},
      meta: data[META_KEY] || {},
      style: normalizeStyle(data[STYLE_KEY]),
    };
  }

  function normalizeStyle(style) {
    return style === "subtle" ? "subtle" : DEFAULT_STYLE;
  }

  async function saveStore(entries, meta) {
    await chrome.storage.local.set({
      [STORAGE_KEY]: entries,
      [META_KEY]: meta,
    });
  }

  function pruneExpired(store) {
    const now = Date.now();
    for (const key of Object.keys(store)) {
      if (now - (store[key].lastSeen || 0) > EXPIRE_MS) {
        delete store[key];
      }
    }
  }

  function decorate(entry, previous, style) {
    const { container, users } = entry;
    if (!container || container.getAttribute(PROCESSED_ATTR)) return;
    container.setAttribute(PROCESSED_ATTR, "1");

    const badge = document.createElement("span");
    badge.className = "hatebu-diff-badge";
    badge.classList.add(`hatebu-diff-style-${normalizeStyle(style)}`);

    if (!previous) {
      badge.classList.add("hatebu-diff-new");
      badge.textContent = "NEW";
      badge.title = "今回初めて視野に入ったエントリー";
    } else {
      const delta = users - (previous.users || 0);
      if (delta > 0) {
        badge.classList.add("hatebu-diff-up");
        badge.textContent = `+${delta}`;
        badge.title = `前回視野に入った時は ${previous.users} users`;
      } else if (delta === 0) {
        return;
      } else {
        badge.classList.add("hatebu-diff-down");
        badge.textContent = `${delta}`;
        badge.title = `前回視野に入った時は ${previous.users} users`;
      }
    }

    if (entry.userLink && entry.userLink.parentElement) {
      entry.userLink.parentElement.classList.add(USERS_ROW_CLASS);
      entry.userLink.parentElement.appendChild(badge);
    } else {
      container.appendChild(badge);
    }
  }

  function enqueueProcess(entry) {
    processingQueue = processingQueue
      .then(() => processEntry(entry))
      .catch((error) => console.error("hatebu-diff:", error));
  }

  async function processEntry(entry) {
    const { entries: store, meta, style } = await loadStore();
    pruneExpired(store);

    const previous = store[entry.url];
    decorate(entry, previous, style);

    const now = Date.now();
    const shouldRecord =
      !previous || now - (previous.lastSeen || 0) >= COOLDOWN_MS;

    if (!shouldRecord) return;

    store[entry.url] = {
      users: entry.users,
      firstSeen: previous?.firstSeen || now,
      lastSeen: now,
    };

    await saveStore(store, { ...meta, lastRecordedAt: now });
  }

  function observeEntries() {
    const entries = extractEntries();
    for (const entry of entries) {
      if (!entry.container || entry.container.getAttribute(PROCESSED_ATTR)) {
        continue;
      }

      const target = entry.titleLink || entry.container;
      if (!target || target.getAttribute(OBSERVED_ATTR)) continue;

      target.setAttribute(OBSERVED_ATTR, "1");
      observedTargets.set(target, entry);
      visibilityObserver.observe(target);
    }
  }

  observeEntries();

  let scheduled = false;
  const mutationObserver = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      observeEntries();
    }, 300);
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
