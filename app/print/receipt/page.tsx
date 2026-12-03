"use client"

import { useEffect, useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"

interface PetitionReceipt {
  trackingNumber: string
  type: string
  title: string
  applicantName: string
  applicantPhone: string
  villageName: string | null
  mandalName: string | null
  status: string
  priority: string
  createdAt: string
  qrCode: string | null
}

const TYPE_LABELS: Record<string, string> = {
  CMRF_MEDICAL:       "CMRF / Medical",
  EMPLOYEE_TRANSFER:  "Employee Transfer",
  JOB_EMPLOYMENT:     "Job / Employment",
  PERSONAL_GRIEVANCE: "Personal Grievance",
  SCHEME_FINANCIAL:   "Scheme / Financial Aid",
  VILLAGE_WORK:       "Village Work",
  TTD_DARSHAN:        "TTD Darshan",
  OTHER:              "Other",
}

function ReceiptContent() {
  const searchParams = useSearchParams()
  const id   = searchParams.get("id")
  const lang = (searchParams.get("lang") || "en") as "en" | "te"

  const [data, setData]       = useState<PetitionReceipt | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState("")

  useEffect(() => {
    if (!id) { setError("No petition ID provided"); setLoading(false); return }
    fetch(`/api/print/receipt?id=${id}`, { credentials: "include" })
      .then(r => r.json())
      .then(d => {
        if (d.success) setData(d.data)
        else setError(d.error || "Petition not found")
      })
      .catch(() => setError("Network error"))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 40, height: 40, border: "3px solid #e2e8f0", borderTopColor: "#2563eb", borderRadius: "50%", animation: "spin 1s linear infinite", margin: "0 auto 12px" }} />
        <p style={{ color: "#64748b", fontSize: 14 }}>Loading receipt…</p>
      </div>
    </div>
  )

  if (error || !data) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
      <div style={{ textAlign: "center" }}>
        <p style={{ color: "#dc2626", fontSize: 14 }}>{error || "Receipt not found"}</p>
      </div>
    </div>
  )

  const isTE = lang === "te"

  return (
    <div style={{ minHeight: "100vh", background: "#f1f5f9", padding: "32px 16px" }}>
      <div style={{ maxWidth: 420, margin: "0 auto", background: "white", border: "2px solid #1e3a5f", borderRadius: 4, padding: 24, fontFamily: "serif" }}>
        {/* Header */}
        <div style={{ textAlign: "center", borderBottom: "2px solid #1e3a5f", paddingBottom: 16, marginBottom: 16 }}>
          <div style={{ width: 56, height: 56, background: "#1e40af", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 8px", color: "white", fontWeight: 800, fontSize: 18 }}>TS</div>
          <div style={{ fontSize: 15, fontWeight: 800, color: "#1e3a5f" }}>{isTE ? "తెలంగాణ ప్రభుత్వం" : "Government of Telangana"}</div>
          <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{isTE ? "మంత్రి కార్యాలయం" : "Minister's Office"}</div>
          <div style={{ marginTop: 8, display: "inline-block", background: "#dbeafe", color: "#1e40af", padding: "3px 14px", borderRadius: 4, fontSize: 12, fontWeight: 700, letterSpacing: "0.05em" }}>
            {isTE ? "దరఖాస్తు రసీదు" : "PETITION RECEIPT"}
          </div>
        </div>

        {/* Tracking Number */}
        <div style={{ textAlign: "center", background: "#fffbeb", border: "2px solid #f59e0b", borderRadius: 8, padding: "12px 16px", marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: "#92400e", marginBottom: 4 }}>{isTE ? "ట్రాకింగ్ నంబర్" : "Tracking Number"}</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: "#dc2626", fontFamily: "monospace", letterSpacing: "0.05em" }}>{data.trackingNumber}</div>
        </div>

        {/* Details */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
          {[
            [isTE ? "పేరు" : "Name",         data.applicantName],
            [isTE ? "ఫోన్" : "Phone",        data.applicantPhone],
            [isTE ? "రకం" : "Type",          TYPE_LABELS[data.type] || data.type],
            [isTE ? "గ్రామం" : "Village",    data.villageName || "—"],
            [isTE ? "మండలం" : "Mandal",      data.mandalName  || "—"],
            [isTE ? "స్థితి" : "Status",     data.status.replace(/_/g, " ")],
            [isTE ? "తేదీ" : "Date",         new Date(data.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })],
          ].map(([label, value]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #e2e8f0", paddingBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#475569" }}>{label}:</span>
              <span style={{ fontSize: 12, color: "#1e293b", textAlign: "right", maxWidth: "60%" }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Subject */}
        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 6, padding: 10, marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>{isTE ? "విషయం" : "Subject"}:</div>
          <div style={{ fontSize: 12, color: "#1e293b", lineHeight: 1.6 }}>{data.title}</div>
        </div>

        {/* Instructions */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#475569", marginBottom: 6 }}>{isTE ? "సూచనలు" : "Instructions"}:</div>
          <ul style={{ fontSize: 11, color: "#64748b", paddingLeft: 16, lineHeight: 1.8 }}>
            <li>{isTE ? "భవిష్యత్ రిఫరెన్స్ కోసం ఈ రసీదును సురక్షితంగా ఉంచండి" : "Keep this receipt safe for future reference"}</li>
            <li>{isTE ? "ట్రాకింగ్ నంబర్ ఉపయోగించి స్థితిని తనిఖీ చేయండి" : "Use tracking number to check status online"}</li>
            <li>{isTE ? "సహాయం కోసం కార్యాలయాన్ని సంప్రదించండి" : "Contact the office for assistance"}</li>
          </ul>
        </div>

        {/* Footer */}
        <div style={{ textAlign: "center", borderTop: "1px solid #e2e8f0", paddingTop: 12, fontSize: 10, color: "#94a3b8" }}>
          <div>{isTE ? "మా సేవలను ఉపయోగించినందుకు ధన్యవాదాలు" : "Thank you for using our services"}</div>
          <div style={{ marginTop: 4 }}>Generated: {new Date().toLocaleString("en-IN")}</div>
        </div>
      </div>

      <div style={{ textAlign: "center", marginTop: 16 }}>
        <button
          onClick={() => window.print()}
          style={{ background: "#1e40af", color: "white", border: "none", borderRadius: 8, padding: "10px 24px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          🖨️ {isTE ? "ప్రింట్ చేయండి" : "Print Receipt"}
        </button>
      </div>
    </div>
  )
}

export default function PrintReceiptPage() {
  return (
    <Suspense fallback={<div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}><p>Loading…</p></div>}>
      <ReceiptContent />
    </Suspense>
  )
}
