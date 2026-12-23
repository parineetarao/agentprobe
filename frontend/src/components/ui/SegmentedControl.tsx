import type { Version } from "../../lib/types";

interface SegmentedControlProps {
  value: Version;
  options: Version[];
  onChange: (value: Version) => void;
  "aria-label"?: string;
}

export function SegmentedControl({
  value,
  options,
  onChange,
  "aria-label": ariaLabel = "Version",
}: SegmentedControlProps) {
  return (
    <div className="ui-segmented" role="group" aria-label={ariaLabel}>
      {options.map((version) => (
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
