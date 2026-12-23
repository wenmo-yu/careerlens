import type { Metadata } from "next";
import DesktopSettings from "@/components/desktop-settings";

export const metadata: Metadata = { title: "桌面设置 · CareerLens" };

export default function SettingsPage() {
  return <DesktopSettings />;
}
