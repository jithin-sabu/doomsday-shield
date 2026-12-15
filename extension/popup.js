const $ = (id) => document.getElementById(id);
const save = (change) => chrome.storage.local.set(change);

const MODE_HINTS = {
  movie: "Covers every post that mentions the movie.",
  likely: "Covers text that also sounds like a spoiler. Images in posts about the movie stay blurred.",
};

function chipList(id, words) {
  const box = $(id);
  const input = document.createElement("input");
  input.placeholder = "Add a word";
  input.setAttribute("aria-label", `Add to ${id === "topics" ? "always cover" : "cover with spoiler wording"}`);

  const update = (next) => {
    words = next;
    save({ [id]: words });
    render();
  };
  function render() {
    const chips = words.map((word) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${word}`);
      remove.addEventListener("click", () => {
        update(words.filter((w) => w !== word));
        input.focus();
      });
      chip.append(word, remove);
      return chip;
    });
    box.replaceChildren(...chips, input);
    $(`${id}Count`).textContent = words.length;
  }
  function add() {
    const typed = input.value.split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
    input.value = "";
    if (typed.length) update([...new Set([...words, ...typed])]);
  }
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
      input.focus();
    } else if (e.key === "Backspace" && !input.value && words.length) {
      update(words.slice(0, -1));
      input.focus();
    }
  });
  input.addEventListener("change", add);
  render();
}

function ago(time) {
  const minutes = Math.round((Date.now() - time) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

// What to tell the user about the key and the checks. Returns [colour, words].
function describe({ typed, savedKey, testing, problem, status }) {
  if (testing) return ["", "Testing your key…"];
  if (problem) return ["bad", problem];
  if (typed !== savedKey) return ["", typed ? "Not saved yet." : "Press Save to remove your key."];
  if (!savedKey) return ["", "Paste your key, then press Save."];
  if (!status) return ["", "Key saved. Press Test to try it."];
  if (!status.ok) return ["bad", `Last check failed: ${status.message}.`];
  if (status.checked) return ["ok", `Working. ${status.checked} checked, last ${ago(status.at)}.`];
  return [
    "ok",
    $("aiScope").value === "all"
      ? "Key saved and working. Images are checked as they come on screen."
      : "Key saved and working. Posts are checked when one matches your words.",
  ];
}

(async () => {
  const s = await chrome.storage.local.get({ ...DS_DEFAULTS, apiKey: "", aiStatus: null });
  const key = { savedKey: s.apiKey, testing: false, problem: "", status: s.aiStatus };

  const showKey = () => {
    const typed = $("apiKey").value.trim();
    const changed = typed !== key.savedKey;
    const [colour, words] = describe({ ...key, typed });
    $("status").className = colour;
    $("status").textContent = words;
    $("saveKey").textContent = key.testing ? "Testing" : changed || !typed ? "Save" : "Test";
    $("saveKey").className = changed ? "" : "quiet";
    $("saveKey").disabled = key.testing || (!typed && !changed);
  };

  const sync = () => {
    $("main").classList.toggle("off", !$("enabled").checked);
    $("ai").hidden = !$("aiEnabled").checked;
    $("modeHint").textContent = MODE_HINTS[document.querySelector('[name="mode"]:checked').value];
    showKey();
  };

  for (const id of ["enabled", "aiEnabled"]) {
    $(id).checked = s[id];
    $(id).addEventListener("change", () => { save({ [id]: $(id).checked }); sync(); });
  }
  for (const id of ["aiScope", "aiModel"]) {
    $(id).value = s[id];
    $(id).addEventListener("change", () => { save({ [id]: $(id).value }); sync(); });
  }
  for (const radio of document.querySelectorAll('[name="mode"]')) {
    radio.checked = radio.value === s.mode;
    radio.addEventListener("change", () => { save({ mode: radio.value }); sync(); });
  }
  chipList("topics", s.topics);
  chipList("related", s.related);

  $("apiKey").value = s.apiKey;
  $("apiKey").addEventListener("input", () => { key.problem = ""; showKey(); });
  $("keyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const typed = $("apiKey").value.trim();
    key.problem = "";
    key.testing = true;
    showKey();
    // The background script tests and saves it, so closing this popup does not interrupt that.
    const answer = await chrome.runtime.sendMessage({ type: "saveKey", apiKey: typed }).catch(() => null);
    key.testing = false;
    if (!answer) key.problem = "The test did not finish. Try again.";
    else if (!answer.saved) key.problem = `Not saved. ${answer.message}.`;
    showKey();
  });

  chrome.storage.onChanged.addListener((c) => {
    if (c.apiKey) key.savedKey = c.apiKey.newValue ?? "";
    if (c.aiStatus) key.status = c.aiStatus.newValue;
    if (c.apiKey || c.aiStatus) showKey();
  });
  sync();
})();
