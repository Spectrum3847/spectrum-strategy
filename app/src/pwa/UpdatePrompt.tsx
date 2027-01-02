import { useRegisterSW } from "virtual:pwa-register/react";
import { useState } from "react";

export function UpdatePrompt() {
  const [replacing, setReplacing] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedRefresh() {
      navigator.serviceWorker
        ?.getRegistration()
        .then((registration) => setReplacing(Boolean(registration?.active)));
    },
  });

  if (!needRefresh || !replacing) return null;
  return (
    <div className="update" role="status">
      <span>A new version is ready</span>
      <button
        type="button"
        className="btn"
        onClick={() => updateServiceWorker(true)}
      >
        Reload
      </button>
    </div>
  );
}
