import Link from "next/link";
import { SiteFiling } from "@/components/site-filing";
export const metadata = { title: "隐私说明" };
export default function PrivacyPage() { return <main className="privacy-page"><Link href="/">返回商品目录</Link><h1>智能客服隐私说明</h1><p>智能客服会处理您主动输入的店铺类型、设备需求和聊天内容，用于商品选型。聊天内容保存90天后清理。</p><p>称呼、电话或微信仅在您主动勾选同意并提交时保存，用于人工跟进，您可联系管理员要求删除。</p><p>聊天内容会发送至页面标明的 DeepSeek 模型处理。请勿输入身份证号、银行卡号、密码等敏感信息。</p><p>AI回答可能存在误差，商品型号、价格和库存状态以系统实际展示和人工确认为准。</p><SiteFiling /></main>; }
