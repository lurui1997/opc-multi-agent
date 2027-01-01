export function relTime(iso: string): string {
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return "—";
  const delta = Date.now() - at;
  const minutes = Math.round(delta / 60000);
  if (Math.abs(minutes) < 1) return "刚刚";
  const suffix = minutes < 0 ? "后" : "前";
  const elapsed = Math.abs(minutes);
  if (elapsed < 60) return elapsed + " 分钟" + suffix;
  const hours = Math.round(elapsed / 60);
  if (hours < 24) return hours + " 小时" + suffix;
  const days = Math.round(hours / 24);
  return days + " 天" + suffix;
}

export function spanTime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms} 毫秒`;
  const seconds = ms / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)} 秒`;
  // Round first so 59.6s becomes 1 分 0 秒 instead of 60 秒, and 119.6s never shows 1 分 60 秒.
  const rounded = Math.round(seconds);
  if (rounded < 60) return `${rounded} 秒`;
  const minutes = Math.floor(rounded / 60);
  return `${minutes} 分 ${rounded % 60} 秒`;
}
