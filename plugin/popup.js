document.getElementById("toggle")?.addEventListener("click", async () => {
  const { enabled = true } = await chrome.storage.local.get("enabled");
  await chrome.storage.local.set({ enabled: !enabled }); // every open GitHub tab listens to this setting
});
