import { useState } from "react";
import { Copy, CopyCheck } from "lucide-react";
import { Button } from "./Button";

interface CodeBlockProps {
  code: string;
  title?: string;
}

export function CodeBlock({ code, title = "Code" }: CodeBlockProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };

  return (
    <section className="ui-code-block" aria-label={title}>
      <div className="ui-code-header">
        <span>{title}</span>
        <Button
          aria-label="Copy code"
          className="ui-code-copy"
          onClick={copyCode}
          variant="ghost"
        >
          {copyStatus === "copied" ? (
            <CopyCheck aria-hidden="true" size={14} />
          ) : (
            <Copy aria-hidden="true" size={14} />
          )}
          <span>
            {copyStatus === "copied"
              ? "Copied"
              : copyStatus === "failed"
                ? "Copy failed"
                : "Copy"}
          </span>
        </Button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
      <span aria-live="polite" className="sr-only">
        {copyStatus === "failed" ? "Could not copy code to clipboard." : ""}
      </span>
    </section>
  );
}
