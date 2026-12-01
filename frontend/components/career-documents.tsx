"use client";

import { useEffect, useRef, useState } from "react";
import {
  deleteCareerDocument, downloadCareerDocument, draftCareerDocument, getCareerDocuments,
  getCareerDossier, getDossierSourceDraft, saveCareerDocument, saveCareerDossier,
  type CareerDocumentDraft, type CareerDocumentVersion, type CareerDossier,
  type DocumentInput, type DossierEntry, type EvidenceItem,
  createInterviewStory, deleteInterviewStory, draftInterviewStory, getInterviewStories,
  type InterviewStory, type InterviewStoryDraft,
} from "@/lib/api";
import { EvidenceReference } from "@/components/score-breakdown";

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
const STORY_FIELDS = [
  ["situation", "背景（Situation）"], ["task", "任务（Task）"],
  ["action", "行动（Action）"], ["result", "结果（Result）"],
] as const;

function emptyEntry(section: DossierEntry["section"]): DossierEntry {
  return {
    id: crypto.randomUUID(), section, title: "", organization: "", role: "", period: "",
    status: "", url: null, skills: [], bullets: [], source_refs: [],
  };
}

function moveItem<T>(items: T[], from: number, to: number) {
  const reordered = [...items];
  const [item] = reordered.splice(from, 1);
  reordered.splice(to, 0, item);
  return reordered;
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
  const [sourceDraft, setSourceDraft] = useState<DossierEntry | null>(null);
  const [sourceLines, setSourceLines] = useState<number[]>([]);
  const [includeSourceLink, setIncludeSourceLink] = useState(true);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [kind, setKind] = useState<DocumentInput["kind"]>("resume");
  const [language, setLanguage] = useState<DocumentInput["language"]>("zh-CN");
  const [purpose, setPurpose] = useState("");
  const [maxChars, setMaxChars] = useState(500);
  const [tailored, setTailored] = useState(false);
  const [draft, setDraft] = useState<CareerDocumentDraft | null>(null);
  const [editing, setEditing] = useState<CareerDocumentVersion>();
  const [storyEntryId, setStoryEntryId] = useState("");
  const [storyDraft, setStoryDraft] = useState<InterviewStoryDraft | null>(null);
  const [stories, setStories] = useState<InterviewStory[]>([]);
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
          <label>从已有资料起草<select value={source} onChange={(event) => {
            setSource(event.target.value);
            setSourceDraft(null);
          }}>
            <option value="">选择资料</option>
            {evidence.filter((item) => !item.source_metadata?.dossier_entry_id).map((item) =>
              <option key={item.id} value={item.id}>{item.source_name} · {item.content.slice(0, 45)}</option>)}
          </select></label>
          <button type="button" className="secondary" disabled={!source} onClick={() => void act(async () => {
            const entry = await getDossierSourceDraft(userId, source);
            if (dossier.entries.some((item) => item.id === entry.id || item.source_refs.includes(source))) {
              setMessage("这份项目或资料已关联档案。如有新成果，请编辑已有经历。");
              return;
            }
            setSourceDraft({ ...entry, section });
            setSourceLines([]);
            setIncludeSourceLink(true);
          })}>预览可导入内容</button>
          {sourceDraft && <fieldset>
            <legend>核对资料 · {SECTIONS[sourceDraft.section]}</legend>
            <label>经历名称<input maxLength={160} value={sourceDraft.title}
              onChange={(event) => setSourceDraft({ ...sourceDraft, title: event.target.value })} /></label>
            <p>勾选能描述你本人经历的内容。加入后可修改，保存档案时才会入库。</p>
            {sourceDraft.bullets.map((line, index) => <label key={index}>
              <input type="checkbox" checked={sourceLines.includes(index)} onChange={(event) =>
                setSourceLines((active) => event.target.checked
                  ? [...active, index] : active.filter((item) => item !== index))} />{line}
            </label>)}
            {sourceDraft.url && <label><input type="checkbox" checked={includeSourceLink}
              onChange={(event) => setIncludeSourceLink(event.target.checked)} />保留项目链接</label>}
            <button type="button" disabled={!sourceDraft.title.trim()} onClick={() => {
              editDossier({ ...dossier, entries: [...dossier.entries, {
                ...sourceDraft, url: includeSourceLink ? sourceDraft.url : null,
                bullets: sourceDraft.bullets.filter((_, index) => sourceLines.includes(index)),
              }] });
              setSourceDraft(null);
              setMessage("草稿已加入。确认并保存档案后才会写入。");
            }}>加入选中的内容</button>
            <button type="button" className="secondary" onClick={() => setSourceDraft(null)}>取消导入</button>
          </fieldset>}
        </fieldset>
        {dossier.entries.map((entry, index) => <fieldset key={entry.id} disabled={busy}>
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
          <button type="button" className="secondary" disabled={index === 0}
            onClick={() => editDossier({ ...dossier, entries: moveItem(dossier.entries, index, index - 1) })}>上移经历</button>
          <button type="button" className="secondary" disabled={index === dossier.entries.length - 1}
            onClick={() => editDossier({ ...dossier, entries: moveItem(dossier.entries, index, index + 1) })}>下移经历</button>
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
        <p>根据已确认的档案生成。请核对事实，再调整措辞。</p>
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
          <button type="button" className="secondary" disabled={index === 0} onClick={() =>
            editDraft({ ...draft, content: { ...draft.content, sections: moveItem(draft.content.sections, index, index - 1) } })
          }>上移区块</button>
          <button type="button" className="secondary" disabled={index === draft.content.sections.length - 1} onClick={() =>
            editDraft({ ...draft, content: { ...draft.content, sections: moveItem(draft.content.sections, index, index + 1) } })
          }>下移区块</button>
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
          const latestVersion = Math.max(...versions
            .filter((row) => row.document_id === version.document_id).map((row) => row.version));
          setEditing({ ...version, version: latestVersion });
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
      <details className="panel input-panel" onToggle={(event) => {
        if (event.currentTarget.open) void act(async () => {
          setStories((await getInterviewStories(userId)).stories);
        });
      }}>
        <summary>面试故事（STAR）</summary>
        <p>从一条已确认的经历开始，按背景、任务、行动和结果组织面试回答。结果还没记录时可以留空。</p>
        <label>已确认的经历<select value={storyEntryId} disabled={busy || dirty}
          onChange={(event) => setStoryEntryId(event.target.value)}>
          <option value="">选择项目、工作、实习或科研</option>
          {dossier?.entries.filter((entry) => ["project", "work", "internship", "research"].includes(entry.section))
            .map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
        </select></label>
        <button type="button" disabled={!storyEntryId || busy || dirty} onClick={() => void act(async () =>
          setStoryDraft(await draftInterviewStory(userId, storyEntryId))
        )}>起草面试故事</button>
        {storyDraft && <fieldset disabled={busy || dirty}>
          <legend>编辑故事草稿</legend>
          <label>故事名称<input maxLength={255} value={storyDraft.title}
            onChange={(event) => setStoryDraft({ ...storyDraft, title: event.target.value })} /></label>
          {storyDraft.notes.length > 0 && <details><summary>查看档案中的职责与成果</summary>
            <ul>{storyDraft.notes.map((line, index) => <li key={index}>{line}</li>)}</ul>
          </details>}
          {STORY_FIELDS.map(([key, label]) => <label key={key}>{label}<textarea rows={2} maxLength={2000}
            value={storyDraft[key] ?? ""} onChange={(event) =>
              setStoryDraft({ ...storyDraft, [key]: event.target.value })} /></label>)}
          <button type="button" disabled={!storyDraft.title.trim()} onClick={() => void act(async () => {
            const { title, situation, task, action, result, evidence_ids } = storyDraft;
            await createInterviewStory(userId, {
              user_id: userId, title, situation, task, action, result, evidence_ids,
            });
            setStoryDraft(null);
            setStories((await getInterviewStories(userId)).stories);
            setMessage("面试故事已保存。");
          })}>保存面试故事</button>
          <button type="button" className="secondary" onClick={() => setStoryDraft(null)}>放弃草稿</button>
        </fieldset>}
        {stories.map((story) => <article key={story.id}>
          <h4>{story.title}</h4>
          {STORY_FIELDS.map(([key, label]) => story[key] && <p key={key}><strong>{label}</strong> {story[key]}</p>)}
          {story.evidence_ids.map((id, index) => <EvidenceReference key={id} id={id} label={`依据 ${index + 1}`} />)}
          <button type="button" className="secondary" disabled={busy} onClick={() => {
            if (window.confirm("删除这份面试故事？")) void act(async () => {
              await deleteInterviewStory(userId, story.id);
              setStories((await getInterviewStories(userId)).stories);
            });
          }}>删除故事</button>
        </article>)}
      </details>
      {!!message && <p role="status">{message}</p>}
    </section>
  </>;
}
