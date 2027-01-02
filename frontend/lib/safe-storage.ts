/**
 * localStorage 在隐私模式或禁用存储时会直接抛异常，裸读裸写会把用户打回根
 * 错误页。所有公开站与演示链路的 localStorage 读写统一走这里：存储不可用时
 * 返回空值 / 静默跳过，仅失去持久化，浏览不中断。
 */
export function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: apply for this session only */
  }
}
