import type { Metadata } from "next";
import AgentWorkspace from "@/components/agent-workspace";

export const metadata: Metadata = { title: "职业 Agent · CareerLens" };

export default function AgentPage() {
  return <AgentWorkspace />;
}
