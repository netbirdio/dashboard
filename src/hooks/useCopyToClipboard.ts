import { notify } from "@components/Notification";
import { useEffect, useRef, useState } from "react";

export default function useCopyToClipboard(
  textToCopy?: string,
  options?: { silent?: boolean },
) {
  const wrapper = useRef<HTMLDivElement>(null);
  // A reset can be batched with the next write. Only expire the copy it belongs to.
  const [copyCount, setCopyCount] = useState(0);
  const [expiredCopy, setExpiredCopy] = useState(0);
  useEffect(() => {
    if (!copyCount) return;
    const timeout = setTimeout(() => setExpiredCopy(copyCount), 400);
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

  return [wrapper, copyToClipboard, copyCount !== expiredCopy] as const;
}
