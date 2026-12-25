"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ScrollText, Search, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
  };
}

export function AuditLogsTab({ isAr }: { isAr: boolean }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", "150");
      if (q.trim()) params.set("q", q.trim());
      if (entityFilter) params.set("entityType", entityFilter);

      const res = await apiFetch<{ logs: AuditLogEntry[] }>(
        `/api/admin/audit-logs?${params.toString()}`
      );
      setLogs(res.logs);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [q, entityFilter]);

  useEffect(() => {
    const id = setTimeout(() => void loadLogs(), 180);
    return () => clearTimeout(id);
  }, [loadLogs]);

  const badgeColor = (action: string) => {
    if (action.includes("DELETE") || action.includes("STATUS")) {
      return "var(--ml-danger)";
    }
    if (
      action.includes("CREATED") ||
      action.includes("APPROVED") ||
      action.includes("REVIEWED")
    ) {
      return "var(--ml-success)";
    }
    return "var(--ml-accent)";
  };

  return (
    <div className="space-y-4">
      <div className="ml-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5" style={{ color: "var(--ml-accent)" }} />
          <div>
            <h2 className="text-sm font-black">
              {isAr
                ? "سجل مراقبة نشاط الأدمن (خاص بالمدير العام فقط)"
                : "Admin Activity Audit Log (SUPER_ADMIN ONLY)"}
            </h2>
            <p className="text-[11px]" style={{ color: "var(--ml-text-muted)" }}>
              {isAr
                ? "يتتبع كل تعديل أو حذف أو اعتماد أو تحويل رصيد قام به أي أدمن مع التفاصيل الكاملة."
                : "Tracks every edit, deletion, approval, user change, and credit transfer with full metadata."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          className="ml-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {isAr ? "تحديث" : "Refresh"}
        </button>
      </div>

      <div className="ml-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-2">
          <Search
            className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3"
            style={{ color: "var(--ml-text-muted)" }}
          />
          <input
            className="ml-input !ps-9 text-xs"
            placeholder={
              isAr
                ? "ابحث باسم الأدمن، الإيميل، نوع الإجراء، أو المعرّف..."
                : "Search by admin name, email, action, or entity ID..."
            }
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <select
          className="ml-input text-xs"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
        >
          <option value="">{isAr ? "كل الكيانات" : "All Entities"}</option>
          <option value="Question">Question</option>
          <option value="SubCategory">SubCategory</option>
          <option value="User">User</option>
          <option value="UserWallet">UserWallet</option>
          <option value="QuestionReport">QuestionReport</option>
          <option value="SystemSetting">SystemSetting</option>
        </select>
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <div className="ml-card p-8 text-center text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "جاري تحميل السجلات..." : "Loading audit logs..."}
          </div>
        ) : logs.length === 0 ? (
          <div className="ml-card p-8 text-center text-xs" style={{ color: "var(--ml-text-muted)" }}>
            {isAr ? "لا توجد سجلات نشاط مطابقة." : "No audit logs found."}
          </div>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="ml-card p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ScrollText
                    className="w-4 h-4"
                    style={{ color: badgeColor(log.action) }}
                  />
                  <span
                    className="px-2.5 py-0.5 rounded-full font-black text-[11px]"
                    style={{
                      backgroundColor: "var(--ml-bg-elevated)",
                      color: badgeColor(log.action),
                    }}
                  >
                    {log.action}
                  </span>
                  <span className="font-bold">
                    {log.actor.firstName} {log.actor.lastName}
                  </span>
                  <span dir="ltr" style={{ color: "var(--ml-text-muted)" }}>
                    ({log.actor.email} • {log.actor.role})
                  </span>
                </div>

                <span
                  dir="ltr"
                  className="text-[11px] font-mono"
                  style={{ color: "var(--ml-text-muted)" }}
                >
                  {log.createdAt.slice(0, 19).replace("T", " ")}
                </span>
              </div>

              <div
                className="flex flex-wrap items-center gap-2 text-[11px]"
                style={{ color: "var(--ml-text-muted)" }}
              >
                <span>
                  {isAr ? "الهدف:" : "Target:"}{" "}
                  <strong style={{ color: "var(--ml-text)" }}>
                    {log.entityType}
                  </strong>
                </span>
                {log.entityId && (
                  <span className="font-mono">({log.entityId})</span>
                )}
              </div>

              {log.metadata && Object.keys(log.metadata).length > 0 && (
                <pre
                  dir="ltr"
                  className="p-2.5 rounded-xl text-[11px] overflow-x-auto font-mono"
                  style={{
                    backgroundColor: "var(--ml-bg-elevated)",
                    color: "var(--ml-text-muted)",
                  }}
                >
                  {JSON.stringify(log.metadata, null, 2)}
                </pre>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
