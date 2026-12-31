// 跨年倒计时：目标为 2027-01-01 00:00:00（浏览器本地时间，默认即中国标准时间）
export const NEW_YEAR = 2027;
export const TARGET_DATE = new Date(NEW_YEAR, 0, 1, 0, 0, 0, 0);
export const TARGET_MS = TARGET_DATE.getTime();

// 最后 3 秒进入大数字倒数（3、2、1）
export const FINAL_COUNTDOWN_SECONDS = 3;
export const FINAL_COUNTDOWN_MS = FINAL_COUNTDOWN_SECONDS * 1000;

// 把剩余毫秒拆成 天 / 时 / 分 / 秒（向下取整，为标准倒计时显示）
export function splitRemaining(ms) {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  return {
    totalSec,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

// 最后 3 秒显示的大数字：剩余 (n-1, n] 秒时显示 n，范围 1..3
export function bigCountdownNumber(ms) {
  if (!(ms > 0)) return 0;
  return Math.max(1, Math.min(FINAL_COUNTDOWN_SECONDS, Math.ceil(ms / 1000)));
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}
