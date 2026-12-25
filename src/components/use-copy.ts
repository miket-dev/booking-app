import { useToast } from "./ui/toast";

/** Copies the text and reports the result in a toast. */
export function useCopy() {
  const showToast = useToast();
  return async (text: string, success: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(success);
    } catch {
      showToast("Не получилось скопировать. Выделите текст вручную");
    }
  };
}
