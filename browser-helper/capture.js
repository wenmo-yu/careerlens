export function capturePage(kind) {
  const host = location.hostname.toLowerCase();

  // Each rule matches one platform. Host matching is exact / suffix-anchored
  // (audit D9: a bare substring regex like /bilibili\.com\// also matched
  // third-party hosts such as evil-bilibili.com) and every path pattern is
  // anchored to the start of the pathname.
  const hostMatchesDomain = (candidate, domain) =>
    candidate === domain || candidate.endsWith(`.${domain}`);

  const SITES = [
    {
      platform: "bilibili",
      host: (candidate) => hostMatchesDomain(candidate, "bilibili.com"),
      paths: (kind) => kind === "following"
        ? [{ host: (candidate) => candidate === "space.bilibili.com", path: /^\/\d+/ }]
        : [{ path: /^\/video\/BV\w+/i }],
    },
    {
      platform: "weibo",
      host: (candidate) => hostMatchesDomain(candidate, "weibo.com")
        || hostMatchesDomain(candidate, "weibo.cn"),
      paths: (kind) => kind === "following"
        ? [{ path: /^\/(?:u\/)?\d+/ }]
        : [
          { path: /^\/(?:status|detail)\// },
          { path: /^\/\d{5,}\/[A-Za-z0-9]{5,}/ },
        ],
    },
    {
      platform: "douyin",
      host: (candidate) => hostMatchesDomain(candidate, "douyin.com"),
      paths: () => [{ path: /^\/user\// }, { path: /^\/video\// }],
    },
    {
      platform: "juejin",
      host: (candidate) => hostMatchesDomain(candidate, "juejin.cn"),
      paths: () => [{ path: /^\/post\/\d+/ }],
    },
    {
      platform: "csdn",
      host: (candidate) => candidate === "blog.csdn.net",
      paths: () => [{ path: /^\/[^/]+\/article\/details\/\d+/ }],
    },
    {
      platform: "zhihu",
      host: (candidate) => hostMatchesDomain(candidate, "zhihu.com"),
      paths: () => [
        { path: /^\/question\/\d+\/answer\/\d+/ },
        { path: /^\/p\/\d+/ },
      ],
    },
    {
      platform: "xiaohongshu",
      host: (candidate) => hostMatchesDomain(candidate, "xiaohongshu.com"),
      paths: () => [{ path: /^\/explore\/\w+/ }],
    },
    {
      platform: "github",
      host: (candidate) => candidate === "github.com",
      paths: () => [{ path: /^\/[^/]+\/[^/]+\/(?:pull|issues)\/\d+/ }],
    },
  ];

  const site = SITES.find((entry) => entry.host(host));
  if (!site) {
    throw new Error("请打开 Bilibili、微博、抖音、掘金、CSDN、知乎、小红书或 GitHub 的个人页面。");
  }
  const rules = site.paths(kind);

  // Patterns match the current page's visible cards only. No navigation, no polling.
  const cardSelector = [
    "article", "[data-testid*='post']", "[class*='video-card']", "[class*='VideoCard']",
    "[class*='card-wrap']", "[class*='feed-card']", "[class*='FeedCard']",
    "[class*='aweme']", "[class*='Aweme']", "li"
  ].join(",");
  const items = [];
  const seen = new Set();
  for (const anchor of document.querySelectorAll("a[href]")) {
    let url;
    try { url = new URL(anchor.getAttribute("href"), location.href); } catch { continue; }
    if (url.protocol !== "https:") continue;
    const linkHost = url.hostname.toLowerCase();
    if (!site.host(linkHost)) continue;
    if (!rules.some((rule) =>
      (!rule.host || rule.host(linkHost)) && rule.path.test(url.pathname)
    )) {
      continue;
    }
    url.hash = "";
    url.search = "";
    const normalized = url.toString();
    if (seen.has(normalized)) continue;
    const card = anchor.closest(cardSelector) || anchor.parentElement;
    if (!card || getComputedStyle(card).display === "none" || getComputedStyle(card).visibility === "hidden") continue;
    const title = (anchor.getAttribute("title") || anchor.getAttribute("aria-label") || anchor.textContent || "").replace(/\s+/g, " ").trim().slice(0, 300);
    const text = (card.innerText || card.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1200);
    if (!title && !text) continue;
    seen.add(normalized);
    items.push({ url: normalized, title, text });
    if (items.length >= 100) break;
  }
  return {
    format: "careerlens-browser-capture-v1",
    platform: site.platform,
    kind,
    source_url: location.origin + location.pathname,
    captured_at: new Date().toISOString(),
    items,
  };
}
