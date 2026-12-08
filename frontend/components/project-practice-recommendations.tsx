"use client";

import {
  selectRecommendations,
  type GapLike,
} from "@/lib/practice-recommendations";
import type { JobAnalysis } from "@/lib/api";

const REFLOW = "https://github.com/wenmo-yu/careerlens/blob/main/tutorials/%E4%B8%AA%E4%BA%BA%E4%BD%9C%E5%93%81/07-%E6%8A%8A%E5%AE%9E%E8%B7%B5%E6%88%90%E6%9E%9C%E5%B8%A6%E5%9B%9E%E8%81%8C%E4%B8%9A%E6%A1%A3%E6%A1%88.md";

export function ProjectPracticeRecommendations({ matches, groups }: {
  matches: GapLike[]; groups?: JobAnalysis["report"]["group_results"];
}) {
  const items = selectRecommendations(matches, groups);
  if (!items.length) return null;

  return (
    <section className="practice-recommendations" aria-label="与你的目标岗位相关的项目实践">
      <div className="section-heading">
        <h3>补证与项目实践</h3>
        <p>待核实的要求先找依据。确认需要学习的要求可参考下方练习和交付物。</p>
      </div>
      <div className="practice-grid">
        {items.map((item) => (
          <article key={item.taskId} className="practice-card">
            <span className="practice-skill">{item.skill}</span>
            <strong>{item.task}</strong>
            <p className="practice-reason">{item.reason}</p>
            {item.kind !== "review" && <>
              <p className="practice-course">{item.kind === "learn" ? "推荐课程" : "参考说明"}：{item.course}</p>
              <div className="practice-links">
                <a href={item.courseUrl} target="_blank" rel="noreferrer">{item.kind === "learn" ? "查看课程" : "查看证据示例"}</a>
                <a href={item.taskUrl} target="_blank" rel="noreferrer">{item.kind === "learn" ? "查看改造任务" : "查看成果回流指南"}</a>
              </div>
            </>}
          </article>
        ))}
      </div>
      <p className="practice-note">
        完成后可到「档案与产出」记录实践成果，再走
        <a href={REFLOW} target="_blank" rel="noreferrer">成果回流指南</a>
        ，把真实做过的事带回职业档案。
      </p>
    </section>
  );
}
