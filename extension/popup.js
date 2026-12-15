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

function showStatus(status) {
  const el = $("status");
  const hasKey = Boolean($("apiKey").value);
  el.className = !hasKey || !status ? "" : status.ok ? "ok" : "bad";
  if (!hasKey) el.textContent = "Add an API key to start checking.";
  else if (!status) el.textContent = "Nothing checked yet.";
  else el.textContent = status.ok ? "Last check worked." : `Last check failed: ${status.message}.`;
}

(async () => {
  const s = await chrome.storage.local.get({ ...DS_DEFAULTS, apiKey: "", aiStatus: null });
  let status = s.aiStatus;

  const sync = () => {
    $("main").classList.toggle("off", !$("enabled").checked);
    $("ai").hidden = !$("aiEnabled").checked;
    $("modeHint").textContent = MODE_HINTS[document.querySelector('[name="mode"]:checked').value];
    showStatus(status);
  };

  for (const id of ["enabled", "aiEnabled"]) {
    $(id).checked = s[id];
    $(id).addEventListener("change", () => { save({ [id]: $(id).checked }); sync(); });
  }
  for (const id of ["aiScope", "aiModel"]) {
    $(id).value = s[id];
    $(id).addEventListener("change", () => save({ [id]: $(id).value }));
  }
  for (const radio of document.querySelectorAll('[name="mode"]')) {
    radio.checked = radio.value === s.mode;
    radio.addEventListener("change", () => { save({ mode: radio.value }); sync(); });
  }
  chipList("topics", s.topics);
  chipList("related", s.related);

  $("apiKey").value = s.apiKey;
  $("apiKey").addEventListener("input", () => {
    status = null;
    save({ apiKey: $("apiKey").value.trim(), aiStatus: null });
    sync();
  });

  chrome.storage.onChanged.addListener((c) => {
    if (c.aiStatus) showStatus((status = c.aiStatus.newValue));
  });
  sync();
})();
