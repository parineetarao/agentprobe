import type { Version } from "../../lib/types";

interface SegmentedControlProps {
  value: Version;
  onChange: (value: Version) => void;
  "aria-label"?: string;
}

export function SegmentedControl({
  value,
  onChange,
  "aria-label": ariaLabel = "Version",
}: SegmentedControlProps) {
  return (
    <div className="ui-segmented" role="group" aria-label={ariaLabel}>
      {(["v1", "v2"] as const).map((version) => (
        <button
          aria-pressed={value === version}
          className="ui-segmented-option"
          key={version}
          onClick={() => onChange(version)}
          type="button"
        >
          {version.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
