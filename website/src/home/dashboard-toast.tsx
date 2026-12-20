import { AceIdleSvg } from "@/home/ace-studio";
import type { ToastNotice } from "@/home/dashboard-hooks";

export function DashboardToast({ notice, noticeVisible, onClose }: {
  readonly notice: ToastNotice | null;
  readonly noticeVisible: boolean;
  readonly onClose: () => void;
}) {
  if (!notice) return null;
  return (
    <div role={notice.tone === "error" ? "alert" : "status"} className="dash-toast"
      aria-hidden={!noticeVisible} data-open={noticeVisible}
      onTransitionEnd={(event) => {
        if (!noticeVisible && event.propertyName === "opacity") onClose();
      }}>
      <AceIdleSvg size={28} decorative />
      {notice.message}
    </div>
  );
}
