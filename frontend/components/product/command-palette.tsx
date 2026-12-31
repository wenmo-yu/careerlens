"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { toast } from "sonner";
import {
  ArrowRight, Copy, Link2, Moon, PanelLeftClose, PanelLeftOpen,
  RotateCcw, Search, Sparkles,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { setNavigationCollapsed, useNavigationCollapsed } from "@/components/site-sidebar";
import { subscribeCommandPalette } from "@/lib/ui/shell-events";
import { enterDemoCase, exitDemoCase, useDemoMode } from "@/lib/local-workspace";
import { openWorkspacePane, workspaceAreas } from "@/lib/workspace-routes";

const sitePages = [
  { label: "首页", path: "/" },
  { label: "虚构案例", path: "/demo" },
  { label: "开发学习中心", path: "/learn" },
  { label: "快速开始", path: "/start" },
  { label: "系统设计", path: "/architecture" },
];

const itemClass = [
  "flex cursor-pointer select-none items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] text-ink-2",
  "outline-none transition-colors data-[selected=true]:bg-brand-soft data-[selected=true]:text-brand-hover",
].join(" ");

const groupClass = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.14em] [&_[cmdk-group-heading]]:text-faint";

/** Workspace ⌘K palette: keyboard-first navigation and quick actions. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const demo = useDemoMode();
  const collapsed = useNavigationCollapsed();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    const unsubscribe = subscribeCommandPalette(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      unsubscribe();
    };
  }, []);

  function run(action: () => void, message: string) {
    setOpen(false);
    action();
    toast.success(message);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        hideClose
        className="w-[min(92vw,620px)] overflow-hidden p-0"
        onCloseAutoFocus={(event) => {
          const trigger = document.querySelector<HTMLButtonElement>('button[aria-label="打开命令面板"]');
          if (trigger) { event.preventDefault(); trigger.focus(); }
        }}
      >
        <DialogTitle className="sr-only">命令面板</DialogTitle>
        <Command label="命令面板" className="bg-surface text-ink">
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Search className="size-4 shrink-0 text-faint" aria-hidden="true" />
            <Command.Input
              aria-label="搜索命令"
              placeholder="跳转到工作区页面，或执行快捷操作…"
              className="h-12 w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-faint focus:border-0 focus:shadow-none"
            />
          </div>
          <Command.List className="max-h-[min(62vh,460px)] overflow-y-auto px-2 pb-3">
            <Command.Empty className="px-3 py-8 text-center text-sm text-muted">
              没有匹配的命令。试试「岗位」「报告」或「案例」。
            </Command.Empty>

            <Command.Group heading="跳转到工作区" className={groupClass}>
              {workspaceAreas.flatMap((area) => area.entries.filter((entry) => !(demo && ["privacy", "quality", "settings"].includes(entry.id))).map((entry) => (
                <Command.Item
                  key={entry.id}
                  value={`${area.label} ${entry.label} ${entry.id}`}
                  className={itemClass}
                  onSelect={() => run(() => openWorkspacePane(entry.id), `已跳转到「${entry.label}」`)}
                >
                  <ArrowRight className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  <span className="font-medium">{entry.label}</span>
                  <span className="ml-auto font-mono text-xs uppercase tracking-[0.1em] text-faint">{area.label}</span>
                </Command.Item>
              )))}
            </Command.Group>

            <Command.Group heading="站点页面" className={groupClass}>
              {sitePages.map((page) => (
                <Command.Item
                  key={page.path}
                  value={`站点 ${page.label} ${page.path}`}
                  className={itemClass}
                  onSelect={() => run(() => router.push(page.path), `正在前往「${page.label}」`)}
                >
                  <Link2 className="size-4 shrink-0 text-faint" aria-hidden="true" />
                  <span>{page.label}</span>
                </Command.Item>
              ))}
            </Command.Group>

            <Command.Group heading="快捷操作" className={groupClass}>
              {demo && (
                <Command.Item
                  value="案例引导 六步 查看进度 demo guide"
                  className={itemClass}
                  onSelect={() => run(() => router.push("/demo/guide"), "正在前往案例引导")}
                >
                  <Sparkles className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  <span>查看案例引导</span>
                </Command.Item>
              )}
              {demo ? (
                <Command.Item
                  value="退出案例 重置案例 demo"
                  className={itemClass}
                  onSelect={() => {
                    setOpen(false);
                    if (exitDemoCase()) toast.success("已重置虚构案例");
                  }}
                >
                  <RotateCcw className="size-4 shrink-0 text-warn" aria-hidden="true" />
                  <span>重置虚构案例</span>
                </Command.Item>
              ) : (
                <Command.Item
                  value="进入案例 林澈 demo"
                  className={itemClass}
                  onSelect={() => run(() => {
                    enterDemoCase();
                    router.push("/workspace/profile?demo=1");
                  }, "已进入林澈虚构案例")}
                >
                  <Sparkles className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  <span>进入林澈虚构案例</span>
                </Command.Item>
              )}
              <Command.Item
                value="复制当前链接 地址"
                className={itemClass}
                onSelect={() => {
                  setOpen(false);
                  void navigator.clipboard.writeText(window.location.href)
                    .then(() => toast.success("已复制当前链接"))
                    .catch(() => toast.error("复制失败，请手动复制地址栏链接"));
                }}
              >
                <Copy className="size-4 shrink-0 text-faint" aria-hidden="true" />
                <span>复制当前链接</span>
              </Command.Item>
              <Command.Item
                value={collapsed ? "展开导航 侧栏" : "收起导航 侧栏"}
                className={itemClass}
                onSelect={() => run(() => setNavigationCollapsed(!collapsed), collapsed ? "已展开导航" : "已收起导航")}
              >
                {collapsed
                  ? <PanelLeftOpen className="size-4 shrink-0 text-faint" aria-hidden="true" />
                  : <PanelLeftClose className="size-4 shrink-0 text-faint" aria-hidden="true" />}
                <span>{collapsed ? "展开侧边导航" : "收起侧边导航"}</span>
              </Command.Item>
              <Command.Item
                value="切换减少动效 无障碍"
                className={itemClass}
                onSelect={() => run(() => {
                  const next = document.documentElement.dataset.motion !== "reduced" ? "reduced" : "normal";
                  document.documentElement.dataset.motion = next;
                  window.localStorage.setItem("careerlens-motion", next === "reduced" ? "reduced" : "");
                }, "已切换动效偏好")}
              >
                <Moon className="size-4 shrink-0 text-faint" aria-hidden="true" />
                <span>切换减少动效</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
          <div className="flex items-center justify-between border-t border-line px-4 py-2 font-mono text-xs uppercase tracking-[0.1em] text-faint">
            <span>CareerLens Command</span>
            <span>↑↓ 选择 · Enter 执行 · Esc 关闭</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
