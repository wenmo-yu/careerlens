export default function Loading() {
  return (
    <main className="site-page state-page" aria-busy="true" aria-live="polite">
      <div className="state-card state-skeleton">
        <span className="site-kicker"><i /> LOADING</span>
        <h1>正在加载</h1>
        <p>正在准备工作台与最新数据，请稍候。</p>
        <noscript>
          <p>
            当前浏览器未启用 JavaScript，工作台无法加载。请访问
            <a className="mx-1 underline" href="https://wenmo-yu.github.io/careerlens/">
              在线教程站
            </a>
            或
            <a className="mx-1 underline" href="https://github.com/wenmo-yu/careerlens/blob/main/README.md">
              GitHub README
            </a>
            。
          </p>
        </noscript>
        <div className="skeleton-lines" aria-hidden="true">
          <span /><span /><span />
        </div>
      </div>
    </main>
  );
}
