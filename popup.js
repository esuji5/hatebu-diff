const STORAGE_KEY = "hatebuDiff:entries";
const META_KEY = "hatebuDiff:meta";
const STYLE_KEY = "hatebuDiff:style";
const COOLDOWN_MS = 15 * 60 * 1000;
const DEFAULT_STYLE = "subtle";

function formatRelative(ms) {
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}秒`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}分`;
  const hour = Math.round(min / 60);
  if (hour < 24) return `${hour}時間`;
  return `${Math.round(hour / 24)}日`;
}

function normalizeStyle(style) {
  return style === "subtle" ? "subtle" : DEFAULT_STYLE;
}

function renderLegend(style) {
  const legend = document.getElementById("legend");
  legend.className = `legend style-${normalizeStyle(style)}`;
}

async function reloadActiveHatenaTab() {
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (tab && tab.url && tab.url.startsWith("https://b.hatena.ne.jp/")) {
    await chrome.tabs.reload(tab.id);
    return true;
  }
  return false;
}

async function render() {
  const data = await chrome.storage.local.get([STORAGE_KEY, META_KEY, STYLE_KEY]);
  const store = data[STORAGE_KEY] || {};
  const meta = data[META_KEY] || {};
  const style = normalizeStyle(data[STYLE_KEY]);
  const keys = Object.keys(store);

  document.getElementById("count").textContent = keys.length.toLocaleString();
  document.getElementById("style").value = style;
  renderLegend(style);

  const latestSeen =
    meta.lastRecordedAt ||
    keys.reduce((max, key) => Math.max(max, store[key]?.lastSeen || 0), 0);
  const lastEl = document.getElementById("last");
  const cdEl = document.getElementById("cooldown");

  if (!latestSeen) {
    lastEl.textContent = "まだ記録なし";
    cdEl.textContent =
      "記事見出しが視野に入ったタイミングで、その記事だけ記録されます。";
    cdEl.classList.add("ready");
    return;
  }

  const now = Date.now();
  const elapsed = now - latestSeen;
  lastEl.textContent = `${formatRelative(elapsed)}前`;

  if (elapsed >= COOLDOWN_MS) {
    cdEl.textContent =
      "最後に記録した記事から15分以上経過しています。視野に入った記事は次回の閲覧時に新しい基準値へ更新されます。";
    cdEl.classList.add("ready");
  } else {
    const remain = COOLDOWN_MS - elapsed;
    cdEl.textContent = `同じ記事の基準値更新まではあと ${formatRelative(
      remain
    )}。この間は以前の記録との差分が表示されます。`;
    cdEl.classList.remove("ready");
  }
}

document.getElementById("style").addEventListener("change", async (event) => {
  const style = normalizeStyle(event.target.value);
  await chrome.storage.local.set({ [STYLE_KEY]: style });
  renderLegend(style);

  const reloaded = await reloadActiveHatenaTab();
  if (!reloaded) {
    await render();
  }
});

document.getElementById("force").addEventListener("click", async () => {
  const data = await chrome.storage.local.get([STORAGE_KEY, META_KEY]);
  const store = data[STORAGE_KEY] || {};

  for (const key of Object.keys(store)) {
    if (!store[key]) continue;
    store[key].lastSeen = 0;
  }

  await chrome.storage.local.set({
    [STORAGE_KEY]: store,
    [META_KEY]: { ...(data[META_KEY] || {}), lastRecordedAt: 0 },
  });

  const reloaded = await reloadActiveHatenaTab();
  if (reloaded) {
    window.close();
  } else {
    await render();
    alert(
      "次に視野に入った記事から、新しい基準値で記録し直します。"
    );
  }
});

document.getElementById("reset").addEventListener("click", async () => {
  if (!confirm("記録をすべて削除します。よろしいですか？")) return;
  await chrome.storage.local.remove([STORAGE_KEY, META_KEY]);
  await render();
});

render();
