"use client";

import { useEffect, useState } from "react";
import { recordGuideStep } from "@/lib/demo-guide";
import { getCareerDocuments, type CareerDocumentVersion } from "@/lib/api";

/** 展示已经生成的简历/自我介绍，让案例用户直接看到产出效果。 */
export function DocumentShowcase({ userId, demo }: { userId: string; demo?: boolean }) {
  const [versions, setVersions] = useState<CareerDocumentVersion[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getCareerDocuments(userId).then((rows) => {
      if (active) {
        setVersions(rows);
        setOpen(rows[0]?.document_id ?? null);
      }
    }, () => undefined);
    return () => { active = false; };
  }, [userId]);

  if (!versions.length) return null;

  const latestByDoc = new Map<string, CareerDocumentVersion>();
  for (const row of versions) {
    const current = latestByDoc.get(row.document_id);
    if (!current || row.version > current.version) latestByDoc.set(row.document_id, row);
  }
  const docs = [...latestByDoc.values()];

  return (
    <section className="doc-showcase" aria-label="已生成的产出">
      <div className="doc-showcase-head">
        <span>OUTPUT PREVIEW / 产出预览</span>
        <div>
          <h3>{demo ? "已生成的简历与自我介绍" : "你已经生成的简历与自我介绍"}</h3>
          <p>内容来自已确认的档案。点开可直接核对措辞与证据来源，也可以在下方重新生成新版本。</p>
        </div>
      </div>
      <div className="doc-tabs">
        {docs.map((doc) => (
          <button key={doc.document_id} type="button"
            className={open === doc.document_id ? "active" : ""}
            onClick={() => {
              setOpen(doc.document_id);
              if (doc.kind === "resume" && doc.content.sections.some((section) => section.visible && section.lines.length)) {
                recordGuideStep("resume", doc.id);
              }
            }}>
            {doc.kind === "resume" ? "个人简历" : doc.kind === "interview_intro" ? "面试自我介绍" : "个人简介"}
            <small>v{doc.version}</small>
          </button>
        ))}
      </div>
      {docs.filter((doc) => doc.document_id === open).map((doc) => (
        doc.kind === "resume"
          ? <ResumeSheet key={doc.id} doc={doc} />
          : <article className="doc-preview" key={doc.id}>
            <h4>{doc.content.title}</h4>
            {doc.content.sections.filter((section) => section.visible).map((section, index) => (
              <div key={index} className="doc-section">
                <h5>{section.heading || "正文"}</h5>
                {section.lines.map((line, row) => <p key={row}>{line}</p>)}
              </div>
            ))}
            <small className="doc-note">生成于 {doc.created_at.slice(0, 10)} · 基于档案版本 {doc.dossier_revision}</small>
          </article>
      ))}
    </section>
  );
}

function ResumeSheet({ doc }: { doc: CareerDocumentVersion }) {
  const sections = doc.content.sections.filter((section) => section.visible);
  const linesOf = (heading: string) =>
    sections.find((section) => section.heading === heading)?.lines ?? [];
  const basic = linesOf("基本信息");
  const intent = linesOf("求职意向");
  const [name, ...contactParts] = (basic[0] ?? doc.content.title).split(" · ");
  const meta = basic[1] ?? "";
  const github = meta.includes("https://") ? meta.slice(meta.indexOf("https://")) : "";
  const educationMeta = github ? meta.slice(0, meta.indexOf("https://")).replace(/\s*·\s*$/, "") : meta;
  const contacts = [...contactParts, educationMeta].filter(Boolean);
  const scoreLine = intent.find((line) => line.includes("匹配"));
  const goalLine = intent.find((line) => line !== scoreLine) ?? intent[0] ?? "";

  return (
    <article className="doc-preview resume-sheet" aria-label="简历预览">
      <header className="resume-sheet-head">
        <div>
          <span className="resume-sheet-kicker">CURRICULUM VITAE / 个人简历</span>
          <h4>{name}</h4>
          <p className="resume-sheet-goal">{goalLine}</p>
          {scoreLine && <span className="resume-sheet-score">{scoreLine}</span>}
        </div>
        <ul className="resume-sheet-contact">
          {contacts.map((item, index) => <li key={index}>{item}</li>)}
          {github && <li><a href={github} target="_blank" rel="noreferrer">{github}</a></li>}
        </ul>
      </header>

      {sections.filter((section) => !["基本信息", "求职意向"].includes(section.heading)).map((section, index) => {
        const heading = section.heading || "正文";
        if (heading === "技能与证据") {
          return (
            <div key={index} className="doc-section resume-sheet-section">
              <h5>{heading}</h5>
              <div className="resume-skill-groups">
                {section.lines.map((line, row) => {
                  const [label, ...rest] = line.split("：");
                  const body = rest.join("：");
                  return (
                    <div className="resume-skill-group" key={row}>
                      <b>{label}</b>
                      <div className="resume-skill-tags">
                        {body.split(/\s*·\s*/).map((tag, i) => <span key={i}>{tag}</span>)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }
        if (heading === "项目经历" || heading === "教育经历") {
          return (
            <div key={index} className="doc-section resume-sheet-section">
              <h5>{heading}</h5>
              <div className="resume-entries">
                {section.lines.map((line, row) => {
                  if (line.startsWith("· ")) {
                    return <p className="resume-bullet" key={row}>{line.slice(2)}</p>;
                  }
                  if (line.startsWith("课程：") || line.startsWith("项目开源：")) {
                    return <p className="resume-subline" key={row}>{line}</p>;
                  }
                  const parts = line.includes("｜") ? line.split("｜").map((p) => p.trim())
                    : line.split(" · ").map((p) => p.trim());
                  const period = parts.length >= 3 ? parts[parts.length - 1] : "";
                  const title = parts[0] || line;
                  const role = parts.slice(1, period ? -1 : undefined).join(" · ");
                  return (
                    <div className="resume-entry-head" key={row}>
                      <div><strong>{title}</strong>{role && <span>{role}</span>}</div>
                      {period && <time>{period}</time>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }
        return (
          <div key={index} className="doc-section resume-sheet-section">
            <h5>{heading}</h5>
            {section.lines.map((line, row) => <p className="resume-note" key={row}>{line}</p>)}
          </div>
        );
      })}

      <footer className="resume-sheet-foot">
        <span>生成于 {doc.created_at.slice(0, 10)} · 基于档案版本 {doc.dossier_revision}</span>
        <span>CareerLens · 证据可回查</span>
      </footer>
    </article>
  );
}
