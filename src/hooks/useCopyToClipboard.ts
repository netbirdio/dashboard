import { notify } from "@components/Notification";
import { useEffect, useRef, useState } from "react";

export default function useCopyToClipboard(
  textToCopy?: string,
  options?: { silent?: boolean },
) {
  const wrapper = useRef<HTMLDivElement>(null);
  // A second copy should restart the feedback even while the checkmark is visible.
  const [copyCount, setCopyCount] = useState(0);
  useEffect(() => {
    if (!copyCount) return;
    const timeout = setTimeout(() => setCopyCount(0), 400);
    return () => clearTimeout(timeout);
  }, [copyCount]);
  const copyToClipboard = async (
    description = "Text has been copied to your clipboard.",
  ) => {
    const copy = textToCopy ? textToCopy : wrapper.current?.innerText;
    if (!copy) return;
    try {
      await navigator.clipboard.writeText(copy);
      setCopyCount((count) => count + 1);

      if (!options?.silent) {
        notify({
          title: "Copied to clipboard",
          description: description,
        });
      }
    } catch (err) {
      return;
    }
  };

  return [wrapper, copyToClipboard, copyCount > 0] as const;
}
