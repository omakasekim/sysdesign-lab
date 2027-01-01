(() => {
  const BADGE_ID = "aether-sysdesign-lab-hud";
  // First path segments on github.com that are pages of GitHub itself, not account names.
  const NOT_OWNERS = new Set(["about", "account", "advisories", "apps", "codespaces", "collections", "contact", "copilot", "customer-stories", "dashboard", "discussions", "enterprise", "enterprises", "events", "explore", "features", "issues", "join", "login", "logout", "marketplace", "models", "new", "notifications", "open-source", "organizations", "orgs", "pricing", "pulls", "readme", "resources", "search", "security", "sessions", "settings", "signup", "site", "solutions", "sponsors", "stars", "team", "topics", "trending", "user-attachments", "users"]);
  let on = true;

  /** Distinct repositories a README links to; links into the same repository count once. */
  function countRepos() {
    const repos = new Set();
    for (const a of document.querySelectorAll("article.markdown-body a[href^='https://github.com/']")) {
      const [owner, repo] = new URL(a.href).pathname.split("/").filter(Boolean);
      if (owner && repo && !NOT_OWNERS.has(owner.toLowerCase())) repos.add(`${owner}/${repo.replace(/\.git$/, "")}`.toLowerCase());
    }
    return repos.size;
  }

  function renderHud() {
    document.getElementById(BADGE_ID)?.remove();
    const count = on ? countRepos() : 0;
    if (count === 0) return;
    const bar = document.createElement("div");
    bar.id = BADGE_ID;
    bar.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:99999;background:#070B14;color:#e2e8f0;border:1px solid #1E293B;border-radius:12px;padding:10px 14px;font:600 12px ui-monospace,monospace;box-shadow:0 16px 40px rgba(0,0,0,0.6)";
    bar.textContent = `sysdesign-lab · ${count} linked ${count === 1 ? "repository" : "repositories"}`;
    document.body.appendChild(bar);
  }

  chrome.storage.local.get("enabled").then(({ enabled = true }) => { on = enabled; renderHud(); });
  // The popup's switch reaches every open tab through the stored setting.
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes.enabled) { on = Boolean(changes.enabled.newValue ?? true); renderHud(); } });
  // GitHub changes pages without a reload.
  for (const event of ["turbo:load", "soft-nav:end"]) document.addEventListener(event, renderHud);
})();
