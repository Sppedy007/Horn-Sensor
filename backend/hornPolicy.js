// Count includes the current press. Traffic context is displayed separately.
const WINDOW_SECONDS = 5;
const REPEAT_THRESHOLD = 3;
function classifyHorn(count) {
  return {
    repeated: count >= REPEAT_THRESHOLD,
    window_count: count,
    window_seconds: WINDOW_SECONDS,
  };
}
module.exports = { classifyHorn, WINDOW_SECONDS, REPEAT_THRESHOLD };
