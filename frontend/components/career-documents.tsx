"use client";

import { useEffect, useRef, useState } from "react";
import {
  deleteCareerDocument, downloadCareerDocument, draftCareerDocument, getCareerDocuments,
  getCareerDossier, getDossierSourceDraft, saveCareerDocument, saveCareerDossier,
  type CareerDocumentDraft, type CareerDocumentVersion, type CareerDossier,
  type DocumentInput, type DossierEntry, type EvidenceItem,
} from "@/lib/api";

const SECTIONS: Record<DossierEntry["section"], string> = {
  education: "教育", project: "项目", work: "工作", internship: "实习", award: "获奖",
  research: "科研", skill: "技能", certificate: "证书", volunteering: "校园与志愿活动",
};
const KINDS = { personal_bio: "个人简介", interview_intro: "面试自我介绍", resume: "简历" };
const BASIC_FIELDS = [
  ["name", "姓名"], ["headline", "经历概述"], ["city", "城市"], ["email", "邮箱"], ["phone", "电话"],
] as const;
const ENTRY_FIELDS = [
  ["title", "名称"], ["organization", "学校或组织"], ["role", "角色或专业"],
  ["period", "起止时间"], ["status", "状态（如在读、已毕业）"],
] as const;

function emptyEntry(section: DossierEntry["section"]): DossierEntry {
  return {
    id: crypto.randomUUID(), section, title: "", organization: "", role: "", period: "",
    status: "", url: null, skills: [], bullets: [], source_refs: [],
  };
}

export function CareerDocuments({ userId, evidence, analysisId, onDossierSaved }: {
  userId: string;
  evidence: EvidenceItem[];
  analysisId?: string;
  onDossierSaved: () => void;
}) {
  const [dossier, setDossier] = useState<CareerDossier | null>(null);
  const [dirty, setDirty] = useState(false);
  const [versions, setVersions] = useState<CareerDocumentVersion[]>([]);
  const [section, setSection] = useState<DossierEntry["section"]>("project");
  const [source, setSource] = useState("");
  const [selected, setSelected] = useState<string[] | null>(null);
  const [kind, setKind] = useState<DocumentInput["kind"]>("resume");
  const [language, setLanguage] = useState<DocumentInput["language"]>("zh-CN");
  const [purpose, setPurpose] = useState("");
  const [maxChars, setMaxChars] = useState(500);
  const [tailored, setTailored] = useState(false);
  const [draft, setDraft] = useState<CareerDocumentDraft | null>(null);
  const [editing, setEditing] = useState<CareerDocumentVersion>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const saveKey = useRef<string | null>(null);
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.all([getCareerDossier(userId), getCareerDocuments(userId)]).then(([data, rows]) => {
      if (active) { setDossier(data); setVersions(rows); }
    }, () => { if (active) setMessage("无法读取档案和已保存的产出。"); });
    return () => { active = false; };
  }, [userId]);

  async function act(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "操作失败，请重试。"); }
    finally { lock.current = false; setBusy(false); }
  }

  function editDossier(next: CareerDossier) {
    setDirty(true);
    const states = Object.fromEntries(Object.entries(next.section_states).filter(([, state]) => state === "none"));
    for (const entry of next.entries) states[entry.section] = "provided";
    setDossier({ ...next, section_states: states });
  }
  function editEntry(id: string, patch: Partial<DossierEntry>) {
    if (!dossier) return;
    editDossier({ ...dossier, entries: dossier.entries.map((entry) =>
      entry.id === id ? { ...entry, ...patch } : entry) });
  }
  function editDraft(value: CareerDocumentDraft) {
    saveKey.current = null;
    setDraft(value);
  }

  return <>
    <section className="workspace" id="dossier">
      <div className="section-heading"><div><h2>个人档案</h2></div><p>填写或从资料准备草稿，确认后可用于画像和简历。</p></div>
      {message && <p role="status">{message}</p>}
      {dossier && <form className="panel input-panel" onSubmit={(event) => {
        event.preventDefault();
        void act(async () => {
          const saved = await saveCareerDossier(userId, {
            ...dossier, entries: dossier.entries.map((entry) => ({
              ...entry, skills: entry.skills.map((value) => value.trim()).filter(Boolean),
              bullets: entry.bullets.map((value) => value.trim()).filter(Boolean),
            })),
          });
          setDossier(saved);
          setDirty(false);
          onDossierSaved();
          setMessage("档案已保存。");
        });
      }}>
        <fieldset disabled={busy}>
          <legend>基本信息</legend>
          {BASIC_FIELDS.map(([field, label]) => <label key={field}>{label}<input maxLength={160}
            value={dossier.basic_info[field]} onChange={(event) => editDossier({
              ...dossier, basic_info: { ...dossier.basic_info, [field]: event.target.value },
            })} /></label>)}
          <label>个人主页<input type="url" value={dossier.basic_info.website ?? ""}
            onChange={(event) => editDossier({
              ...dossier, basic_info: { ...dossier.basic_info, website: event.target.value || null },
            })} /></label>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>经历</legend>
          <label>经历类型<select value={section} onChange={(event) => setSection(event.target.value as DossierEntry["section"])}>
            {Object.entries(SECTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <button type="button" className="secondary" onClick={() =>
            editDossier({ ...dossier, entries: [...dossier.entries, emptyEntry(section)] })}>添加经历</button>
          <label><input type="checkbox" disabled={dossier.entries.some((entry) => entry.section === section)}
            checked={dossier.section_states[section] === "none"} onChange={(event) =>
              editDossier({ ...dossier, section_states: { ...dossier.section_states,
                [section]: event.target.checked ? "none" : "not_provided" } })} />确认没有此类经历</label>
          <label>从已有资料起草<select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="">选择资料</option>
            {evidence.filter((item) => !item.source_metadata?.dossier_entry_id).map((item) =>
              <option key={item.id} value={item.id}>{item.source_name} · {item.content.slice(0, 45)}</option>)}
          </select></label>
          <button type="button" className="secondary" disabled={!source} onClick={() => void act(async () => {
            const entry = await getDossierSourceDraft(userId, source);
            editDossier({ ...dossier, entries: [...dossier.entries, { ...entry, section }] });
            setMessage("已加入待确认内容。请核对并编辑，再保存档案。");
          })}>准备草稿</button>
        </fieldset>
        {dossier.entries.map((entry) => <fieldset key={entry.id} disabled={busy}>
          <legend>{SECTIONS[entry.section]} · {entry.title || "新经历"}</legend>
          {ENTRY_FIELDS.map(([key, label]) => <label key={key}>{label}<input maxLength={160}
            required={key === "title"} value={entry[key]}
            onChange={(event) => editEntry(entry.id, { [key]: event.target.value })} /></label>)}
          <label>技术或能力（用顿号分隔）<input value={entry.skills.join("、")}
            onChange={(event) => editEntry(entry.id, { skills: event.target.value.split("、") })} /></label>
          <label>职责与成果（每行一项）<textarea rows={4} maxLength={12000} value={entry.bullets.join("\n")}
            onChange={(event) => editEntry(entry.id, { bullets: event.target.value.split("\n") })} /></label>
          <label>项目或证明链接<input type="url" value={entry.url ?? ""}
            onChange={(event) => editEntry(entry.id, { url: event.target.value || null })} /></label>
          {entry.source_refs.map((id) => <small key={id}>来源 {id}</small>)}
          <button type="button" className="secondary" onClick={() => {
            if (window.confirm("从档案删除这条经历？相关产出版本和派生证据也会清理。")) {
              editDossier({ ...dossier, entries: dossier.entries.filter((item) => item.id !== entry.id) });
            }
          }}>移除经历</button>
        </fieldset>)}
        <button disabled={busy || !dirty}>确认并保存档案</button>
      </form>}
    </section>
    <section className="workspace" id="outputs">
      <div className="section-heading"><div><h2>我的产出</h2></div><p>选择经历、编辑草稿，保存后可下载指定版本。</p></div>
      {dossier && <div className="panel input-panel">
        <label>产出类型<select value={kind} onChange={(event) => setKind(event.target.value as DocumentInput["kind"])}>
          {Object.entries(KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>版式语言<select value={language} onChange={(event) => setLanguage(event.target.value as DocumentInput["language"])}>
          <option value="zh-CN">简体中文</option><option value="en">英文</option>
        </select></label>
        <label>用途或意向<input maxLength={160} value={purpose} onChange={(event) => setPurpose(event.target.value)} /></label>
        {kind !== "resume" && <label>字数上限<input type="number" min={50} max={2400} value={maxChars}
          onChange={(event) => setMaxChars(Number(event.target.value))} /></label>}
        {analysisId && <label><input type="checkbox" checked={tailored} onChange={(event) => setTailored(event.target.checked)} />
          按当前岗位分析调整相关经历顺序</label>}
        {dossier.entries.map((entry) => <label key={entry.id}>
          <input type="checkbox" checked={selected?.includes(entry.id) ?? true} onChange={(event) => {
            const ids = selected ?? dossier.entries.map((item) => item.id);
            setSelected(event.target.checked ? [...ids, entry.id] : ids.filter((id) => id !== entry.id));
          }} />{SECTIONS[entry.section]} · {entry.title}
        </label>)}
        <button disabled={busy || dirty} onClick={() => void act(async () => {
          const entryIds = selected?.filter((id) => dossier.entries.some((entry) => entry.id === id));
          editDraft(await draftCareerDocument(userId, {
            kind, language, purpose, max_chars: maxChars, entry_ids: entryIds ?? null,
            analysis_id: tailored ? analysisId ?? null : null,
          }));
          setEditing(undefined);
        })}>生成草稿</button>
        {dirty && <small>请先保存档案修改。</small>}
      </div>}
      {draft && <div className="panel input-panel">
        <h3>编辑草稿</h3>
        <label>文档标题<input maxLength={160} value={draft.content.title} onChange={(event) =>
          editDraft({ ...draft, content: { ...draft.content, title: event.target.value } })} /></label>
        {draft.content.sections.map((item, index) => <fieldset key={index}>
          <legend>{item.heading || "正文"}</legend>
          <label><input type="checkbox" checked={item.visible} onChange={(event) => editDraft({
            ...draft, content: { ...draft.content, sections: draft.content.sections.map((entry, idx) =>
              idx === index ? { ...entry, visible: event.target.checked } : entry) },
          })} />展示此区块</label>
          <label>正文<textarea rows={4} value={item.lines.join("\n")} onChange={(event) => editDraft({
            ...draft, content: { ...draft.content, sections: draft.content.sections.map((entry, idx) =>
              idx === index ? { ...entry, lines: event.target.value.split("\n") } : entry) },
          })} /></label>
        </fieldset>)}
        <details><summary>预览</summary><h4>{draft.content.title}</h4>
          {draft.content.sections.filter((item) => item.visible).map((item, index) =>
            <div key={index}>{item.heading && <h5>{item.heading}</h5>}
              {item.lines.map((line, row) => <p key={row}>{line}</p>)}</div>)}
        </details>
        <button disabled={busy || dirty || !draft.content.title.trim()} onClick={() => void act(async () => {
          saveKey.current ??= crypto.randomUUID();
          const clean = { ...draft, content: { ...draft.content, sections: draft.content.sections.map((item) =>
            ({ ...item, lines: item.lines.map((line) => line.trim()).filter(Boolean) })) } };
          await saveCareerDocument(userId, clean, saveKey.current, editing);
          setVersions(await getCareerDocuments(userId));
          setDraft(null);
          setEditing(undefined);
          setMessage("已保存产出的新版本。");
        })}>保存版本</button>
      </div>}
      {versions.map((version) => <article className="panel" key={version.id}>
        <h3>{version.content.title} · 版本 {version.version}</h3>
        {dossier && version.dossier_revision !== dossier.revision && <small>基于较早档案</small>}
        <button className="secondary" disabled={busy || dirty} onClick={() => void act(async () => {
          const input = version.input_snapshot;
          const newDraft = await draftCareerDocument(userId, {
            kind: input.kind, entry_ids: input.entry_ids, language: input.language,
            purpose: input.purpose, max_chars: input.max_chars, analysis_id: input.analysis_id,
          });
          editDraft({ ...newDraft, content: version.content });
          setEditing(version);
        })}>编辑为新版本</button>
        {(["md", ...(version.kind === "resume" ? ["docx"] : [])] as ("md" | "docx")[]).map((format) =>
          <button className="secondary" key={format} disabled={busy} onClick={() => void act(async () => {
            const blob = await downloadCareerDocument(userId, version.id, format);
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = `CareerLens-${version.kind}-v${version.version}.${format}`;
            anchor.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          })}>下载 {format.toUpperCase()}</button>)}
        <button className="secondary" disabled={busy} onClick={() => void act(async () => {
          await navigator.clipboard.writeText([version.content.title, ...version.content.sections
            .filter((item) => item.visible).flatMap((item) => [item.heading, ...item.lines])].filter(Boolean).join("\n"));
          setMessage("已复制文本。");
        })}>复制文本</button>
        <button className="secondary" disabled={busy} onClick={() => {
          if (window.confirm("删除这份产出的全部保存版本？")) void act(async () => {
            await deleteCareerDocument(userId, version.document_id);
            setVersions(await getCareerDocuments(userId));
            setMessage("产出版本已删除。");
          });
        }}>删除产出</button>
      </article>)}
      {!!message && <p role="status">{message}</p>}
    </section>
  </>;
}
