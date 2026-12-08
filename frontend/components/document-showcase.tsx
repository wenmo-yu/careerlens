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
        <article className="doc-preview" key={doc.id}>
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
