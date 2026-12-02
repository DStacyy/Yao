import React from "react";
import { X, CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { useYao } from "../../context/YaoContext";

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useYao();
  if (toasts.length === 0) return null;

  return (
    <div className="yao-toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`yao-toast yao-toast-${t.kind}`}>
          <span className="yao-toast-icon">
            {t.kind === "success" ? (
              <CheckCircle2 size={15} />
            ) : t.kind === "error" || t.kind === "warning" ? (
              <AlertTriangle size={15} />
            ) : (
              <Info size={15} />
            )}
          </span>
          <span className="yao-toast-text">{t.text}</span>
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
