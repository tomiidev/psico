import { resolveValue, toast, useToaster } from "react-hot-toast/headless";

export { toast };

// Static styles also work on the standalone questionnaire with its strict CSP.
export function Notifications() {
  const { toasts } = useToaster({ duration: 2000, removeDelay: 0 });
  return (
    <div className="notifications" aria-live="polite">
      {toasts
        .filter((item) => item.visible)
        .map((item) => (
          <div
            key={item.id}
            className={"notification " + item.type}
            {...item.ariaProps}
          >
            {resolveValue(item.message, item)}
          </div>
        ))}
    </div>
  );
}
