import { CopyButton } from "@/components/lime/ui/copy-button";

type CodeSnippetProps = {
  readonly code: string;
  readonly label: string;
  readonly title?: string;
};

export function CodeSnippet({ code, label, title }: CodeSnippetProps) {
  return (
    <div className="flex flex-col rounded-panel border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
        <span className="font-mono text-xs text-fg-2">
          {title ?? "terminal"}
        </span>
        <CopyButton value={code} label={label} size="icon-sm" />
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-sm leading-normal text-fg">
        <code>{code}</code>
      </pre>
    </div>
  );
}
