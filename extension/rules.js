// Keyword rules. Shared by the content script and the popup.
const DS_DEFAULTS = {
  enabled: true,
  mode: "movie", // "movie": cover anything about the film. "likely": cover text only when it also sounds like a spoiler.
  // Enough on their own.
  topics: [
    "doomsday", "avengers", "doctor doom", "dr doom", "victor von doom", "secret wars",
  ],
  // Too broad alone; they count when the post also sounds like a spoiler.
  related: [
    "doom", "marvel", "mcu", "rdj", "robert downey", "tony stark", "iron man", "steve rogers",
    "captain america", "chris evans", "thor", "loki", "x-men", "fantastic four", "wolverine",
    "deadpool", "spider-man", "magneto", "professor x", "cyclops", "gambit", "sue storm",
    "reed richards", "franklin richards", "russo brothers", "multiverse",
  ],
  aiEnabled: false,
  aiScope: "related", // "related": only posts the keywords picked out. "all": every thumbnail and image.
  aiModel: "claude-opus-5-5",
};

const DS_SIGNAL =
  /spoil|leak|\bend(ing|s)?\b|finale|\bdie[sd]?\b|\bdying\b|\bdea(d|th)s?\b|\bkill|sacrific|cameo|(post|mid|end).?credit|twist|reveal|\breturn(s|ed)?\b|comes? back|\balive\b|explain|breakdown|\bplot\b|reaction|review|\bscenes?\b|just (saw|watched)|variant|identity|unmask/i;

// No film named, but the image is a fair bet to be a spoiler.
const DS_VAGUE =
  /spoil(er|ed|ing)|(post|mid|end).?credits? scene|ending explained|leaked (scene|footage|clip|image|photo)|(that|the) ending|just (saw|watched) (it|the movie)/i;

function dsCompile(list) {
  const parts = list
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .map((t) => {
      const body = t
        .split(/[\s\-_.]+/)
        .filter(Boolean)
        .map((w) => w.replace(/[^\p{L}\p{N}]/gu, "\\$&"))
        .join("[\\s\\-_.]*");
      // Long terms also match inside hashtags such as #AvengersDoomsday.
      return t.length >= 7 ? body : `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`;
    });
  return parts.length ? new RegExp(parts.join("|"), "iu") : null;
}

function dsMakeRules({ topics, related, mode }) {
  const topic = dsCompile(topics);
  const loose = dsCompile(related);
  return (raw) => {
    const text = raw.normalize("NFKC");
    const signal = DS_SIGNAL.test(text);
    if (topic?.test(text)) return { text: mode === "movie" || signal, media: true };
    if (signal && loose?.test(text)) return { text: true, media: true };
    return { text: false, media: DS_VAGUE.test(text) };
  };
}

