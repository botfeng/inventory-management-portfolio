import type { Metadata } from "next";
import { AiAssistant } from "@/components/admin/ai-assistant";
export const metadata: Metadata = { title: "智能助手" };
export default function Page() { return <AiAssistant />; }
