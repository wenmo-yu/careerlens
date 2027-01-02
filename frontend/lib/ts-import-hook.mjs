/**
 * 测试辅助：node 的 strip-only ESM 解析不补 .ts 扩展名，
 * 而 lib 内源码用的是 Next.js 风格的无扩展名相对导入。
 * 这个 resolve 钩子在找不到模块时尝试追加 .ts。
 */
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (error?.code === "ERR_MODULE_NOT_FOUND" && !/\.[cm]?js(\?.*)?$/.test(specifier)
      && (specifier.startsWith("./") || specifier.startsWith("../"))) {
      return next(specifier + ".ts", context);
    }
    throw error;
  }
}
