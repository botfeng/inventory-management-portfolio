import { AlertCircle, LoaderCircle } from "lucide-react";

export function LoadingState({ label = "正在读取数据" }: { label?: string }) {
  return <div className="page-state"><LoaderCircle className="spin" /><span>{label}</span></div>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="page-state error"><AlertCircle /><strong>{message}</strong>{retry ? <button className="button button-secondary" onClick={retry}>重新加载</button> : null}</div>;
}
