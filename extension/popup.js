const $ = (id) => document.getElementById(id);
const save = (change) => chrome.storage.local.set(change);
const toList = (value) => value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);

function showStatus(status) {
  const on = $("aiEnabled").checked;
  $("ai").hidden = !on;
  if (on && !$("apiKey").value) $("status").textContent = "Add an API key to start checking.";
  else if (!status) $("status").textContent = "Nothing checked yet.";
  else $("status").textContent = status.ok ? "Last check worked." : `Last check failed: ${status.message}. Covered posts stay covered.`;
}

(async () => {
  const s = await chrome.storage.local.get({ ...DS_DEFAULTS, apiKey: "", aiStatus: null });
  let status = s.aiStatus;

  for (const id of ["enabled", "aiEnabled"]) {
    $(id).checked = s[id];
    $(id).addEventListener("change", () => { save({ [id]: $(id).checked }); showStatus(status); });
  }
  for (const id of ["topics", "related"]) {
    $(id).value = s[id].join(", ");
    $(id).addEventListener("change", () => save({ [id]: toList($(id).value) }));
  }
  for (const id of ["aiScope", "aiModel"]) {
    $(id).value = s[id];
    $(id).addEventListener("change", () => save({ [id]: $(id).value }));
  }
  for (const radio of document.querySelectorAll('[name="mode"]')) {
    radio.checked = radio.value === s.mode;
    radio.addEventListener("change", () => save({ mode: radio.value }));
  }
  $("apiKey").value = s.apiKey;
  $("apiKey").addEventListener("input", () => { save({ apiKey: $("apiKey").value.trim() }); showStatus(status); });

  chrome.storage.onChanged.addListener((c) => {
    if (c.aiStatus) showStatus((status = c.aiStatus.newValue));
  });
  showStatus(status);
})();
