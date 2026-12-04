(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaScores = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const KEY = 'nusa.scores.v1';
  const MAX = 10;

  const isRecord = (r) => Boolean(r) && Number.isFinite(r.seconds) && r.seconds >= 0 && typeof r.at === 'string';

  // Keeps the longest survivals, longest first. A record is { seconds, at }, where at is an ISO date string.
  function addScore(list, entry, max = MAX) {
    if (!isRecord(entry)) return list.slice(0, max);
    const next = [...list, { seconds: Math.floor(entry.seconds), at: entry.at }];
    next.sort((a, b) => b.seconds - a.seconds);
    return next.slice(0, max);
  }

  // Storage that is missing, full, or holds other data gives an empty list, so the menu still opens.
  function loadScores(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(KEY));
      return Array.isArray(parsed) ? parsed.filter(isRecord).map((r) => ({ seconds: r.seconds, at: r.at })) : [];
    } catch {
      return [];
    }
  }

  function saveScores(storage, list) {
    storage.setItem(KEY, JSON.stringify(list));
  }

  // 65 becomes "01:05". From one hour up it becomes "1:02:03".
  function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  return { KEY, MAX, addScore, loadScores, saveScores, formatDuration };
});
