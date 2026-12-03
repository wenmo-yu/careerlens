"use client";

/** 分区概览：用少量关键指标 + 进度条，解决“页面很长但看不出重点”的问题。 */

export type Metric = {
  label: string;
  value: string | number;
  hint?: string;
  ratio?: number;
  tone?: "brand" | "good" | "warn" | "muted";
};

export function PaneOverview({ kicker, title, summary, metrics }: {
  kicker: string; title: string; summary: string; metrics: Metric[];
}) {
  return (
    <section className="pane-overview" aria-label={`${title}概览`}>
      <div className="pane-overview-head">
        <span>{kicker}</span>
        <div><h3>{title}</h3><p>{summary}</p></div>
      </div>
      <div className="pane-overview-grid">
        {metrics.map((metric) => (
          <div key={metric.label} className={`pane-metric pane-metric-${metric.tone ?? "brand"}`}>
            <span>{metric.label}</span>
            <b>{metric.value}</b>
            {metric.hint && <small>{metric.hint}</small>}
            {metric.ratio !== undefined && <div className="pane-metric-bar">
              <i style={{ width: `${Math.max(0, Math.min(100, metric.ratio * 100))}%` }} />
            </div>}
          </div>
        ))}
      </div>
    </section>
  );
}
