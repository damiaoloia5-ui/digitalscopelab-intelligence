"use client";

import { useEffect, useState } from "react";

import { toLocalEcoUrl } from "@/lib/eco-urls";

/**
 * 平台站点公告横幅（生态级）：
 * 读取平台管理→设置 的「站点公告」（siteNotice ≤200 字），非空时全站顶部展示。
 * API 地址本地评审自动改写（eco-urls，生产行为零变化）；访客可关闭
 * （localStorage 记忆公告文案，文案变更后重新出现）。
 * API 不可达时静默不渲染（非关键功能）。
 */

const DISMISS_KEY = "dsl-platform-notice-dismissed";

export function PlatformNoticeBar({ closeLabel }: { closeLabel: string }) {
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const url = toLocalEcoUrl(
      "https://api.digitalscopelab.com/api/v1/site-config",
      window.location.hostname,
    );
    fetch(url, { signal: AbortSignal.timeout(4000) })
      .then(async (res) => {
        const json = (await res.json()) as { data?: { siteNotice?: string } };
        const text = json.data?.siteNotice?.trim();
        if (text !== undefined && text.length > 0) {
          setNotice(text);
          setDismissed(localStorage.getItem(DISMISS_KEY) === text);
        }
      })
      .catch(() => {
        /* API 不可达时不展示（非关键功能） */
      });
  }, []);

  if (notice === null || dismissed) return null;

  return (
    <div role="status" className="platform-notice">
      <div className="platform-notice__inner">
        <span aria-hidden="true">📣</span>
        <p className="platform-notice__text">{notice}</p>
        <button
          type="button"
          className="platform-notice__close"
          aria-label={closeLabel}
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, notice);
            setDismissed(true);
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
