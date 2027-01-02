"use client";

import { useEffect, useState } from "react";
import { recordGuideStep } from "@/lib/demo-guide";
import { getCareerDocuments, type CareerDocumentVersion } from "@/lib/api";

/** 展示简历与自我介绍，让案例用户直接看到产出效果。 */
export function DocumentShowcase({ userId, demo, refreshKey = 0 }: {
  userId: string; demo?: boolean; refreshKey?: number;
}) {
  const [versions, setVersions] = useState<CareerDocumentVersion[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getCareerDocuments(userId).then((rows) => {
      if (active) {
        setVersions(rows);
        const latest = new Map<string, typeof rows[number]>();
        for (const row of rows) {
          const current = latest.get(row.document_id);
          if (!current || row.version > current.version) latest.set(row.document_id, row);
        }
        const intro = [...latest.values()].find((row) => row.kind === "interview_intro");
        setOpen((intro ?? rows[0])?.document_id ?? null);
      }
    }, () => undefined);
    return () => { active = false; };
  }, [userId, refreshKey]);

  if (!versions.length) return null;

  const latestByDoc = new Map<string, CareerDocumentVersion>();
  for (const row of versions) {
    const current = latestByDoc.get(row.document_id);
    if (!current || row.version > current.version) latestByDoc.set(row.document_id, row);
  }
  const docs = [...latestByDoc.values()];

  return (
    <section className="doc-showcase" aria-label="简历与自我介绍">
      <div className="doc-showcase-head">
        <span>RESUME &amp; INTRO / 简历与自我介绍</span>
        <div>
          <h3>{demo ? "简历与自我介绍" : "我的简历与自我介绍"}</h3>
          <p>内容来自已确认的档案。点开可直接核对措辞与证据来源，也可以重新编辑。</p>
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
          </article>
      ))}
    </section>
  );
}

function ResumeAvatar() {
  return (
    <svg className="resume-avatar" viewBox="0 0 96 120" role="img" aria-label="示例证件头像">
      <rect x="0.5" y="0.5" width="95" height="119" rx="3" fill="#efe7d8" stroke="#d6c9b6" />
      <circle cx="48" cy="49" r="37" fill="#e8dcc8" opacity="0.65" />
      <path d="M14 120c2-26 14-40 34-40s32 14 34 40z" fill="#a3441d" />
      <path d="M38 81l10 14 10-14-10 5z" fill="#f7f2e8" />
      <path d="M45 67h6v16h-6z" fill="#e2c2a3" />
      <ellipse cx="48" cy="47" rx="20" ry="24" fill="#e9c9a8" />
      <path d="M27 47c0-16 8-26 21-26s21 10 21 26c-4-8-9-12-21-12s-17 4-21 12z" fill="#3a3128" />
      <path d="M28 39c1-12 9-20 20-20s19 8 20 20c-5-5-11-8-20-8s-15 3-20 8z" fill="#2e261f" />
      <path d="M40 49c2 1 4 1 6 0M50 49c2 1 4 1 6 0" stroke="#5c4a3a" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <path d="M45 58c2 1.5 4 1.5 6 0" stroke="#a4765b" strokeWidth="1.3" strokeLinecap="round" fill="none" />
    </svg>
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
        <div className="resume-sheet-identity">
          <span className="resume-sheet-kicker">CURRICULUM VITAE / 个人简历</span>
          <h4>{name}</h4>
          <p className="resume-sheet-goal">{goalLine}</p>
          {scoreLine && <span className="resume-sheet-score">{scoreLine}</span>}
        </div>
        <div className="resume-sheet-id">
          <ResumeAvatar />
          <ul className="resume-sheet-contact">
            {contacts.map((item, index) => <li key={index}>{item}</li>)}
            {github && <li><a href={github} target="_blank" rel="noreferrer">{github.replace("https://", "")}</a></li>}
          </ul>
        </div>
      </header>

      {sections.filter((section) => !["基本信息", "求职意向"].includes(section.heading)).map((section, index) => {
        const heading = section.heading || "正文";
        if (heading === "技能与证据" || heading === "专业技能") {
          return (
            <div key={index} className="doc-section resume-sheet-section">
              <h5>{heading === "技能与证据" ? "专业技能" : heading}</h5>
              <div className="resume-skill-groups">
                {section.lines.map((line, row) => {
                  const [label, ...rest] = line.split("：");
                  const body = rest.join("：").replace(/（[^）]*）/, "").replace(/；[^；]*尚未掌握[^；]*/, "");
                  return (
                    <div className="resume-skill-group" key={row}>
                      <b>{label}</b>
                      <div className="resume-skill-tags">
                        {body.split(/\s*·\s*/).filter(Boolean).map((tag, i) => <span key={i}>{tag}</span>)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }
        if (heading === "实习经历" || heading === "项目经历" || heading === "教育经历") {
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
    </article>
  );
}
