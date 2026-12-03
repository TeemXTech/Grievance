"use client"
export const dynamic = 'force-dynamic'

import { useState, useEffect } from "react"
import { useSession, signOut } from "next-auth/react"
import Link from "next/link"
import { ArrowLeft, RefreshCw, LogOut, AlertTriangle, FileText, Clock, CheckCircle2, Users, Wrench, Mail, ClipboardList } from "lucide-react"

interface NightlyBriefing {
  generatedAt: string
  redFlags: string[]
  petitions: { today: number; overdue: number; resolvedToday: number; critical: Array<{ trackingNumber: string; title: string; applicantName: string; priority: string; dueDate: string | null }> }
  tasks: { overdue: number; urgentOpen: number; dueToday: number }
  letters: { overdue: number; draftsPending: number }
  funds: { stuck: number; stuckList: Array<{ referenceNumber: string; workTitle: string; status: string; mandalName: string | null }> }
  visitors: { today: number; waiting: number }
  surveys: { criticalBooths: Array<{ boothNumber: string; villageName: string | null; mandalName: string | null; totalScore: number }> }
  works: { stuck: number }
  recentActivity: Array<{ actionTaken: string; performedByName: string; performedByRole: string; toStatus: string; createdAt: string }>
}

function fmtTime(d: string) {
  return new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
}

export default function MinisterReportsPage() {
  const { data: session } = useSession()
  const [data, setData]     = useState<NightlyBriefing | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState("")

  const load = async () => {
    setLoading(true); setError("")
    try {
      const res = await fetch("/api/reports/nightly-briefing", { credentials: "include" })
      const d = await res.json()
      if (d.success) setData(d)
      else setError(d.error || "Failed to load briefing")
    } catch { setError("Network error") } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const userName = (session?.user as any)?.name || "Minister"

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/minister/dashboard" className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="font-bold text-slate-900">Executive Briefing</h1>
              <p className="text-xs text-slate-500">Live digest — all modules · {data ? `Generated ${fmtTime(data.generatedAt)}` : "Loading…"}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={load} className="p-2 hover:bg-slate-100 rounded-lg text-slate-600">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button onClick={() => signOut({ callbackUrl: "/auth/login" })} className="flex items-center gap-1.5 text-xs bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-lg font-medium">
              <LogOut className="w-3.5 h-3.5" />Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-5 space-y-5">
        {loading && (
          <div className="flex justify-center py-20">
            <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">{error}</div>
        )}

        {data && (
          <>
            {/* Red Flags */}
            {data.redFlags.length > 0 && (
              <div className="p-4 bg-red-50 border border-red-300 rounded-xl space-y-2">
                <p className="text-xs font-bold text-red-700 uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />Red Flags — Immediate Attention Required
                </p>
                {data.redFlags.map((f, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm text-red-800">
                    <span className="text-red-500 font-bold mt-0.5">•</span>{f}
                  </div>
                ))}
              </div>
            )}

            {/* KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {[
                { label: "Petitions Today",  value: data.petitions.today,       color: "text-blue-700",   bg: "bg-blue-50",   Icon: FileText },
                { label: "Overdue Petitions",value: data.petitions.overdue,     color: "text-red-700",    bg: "bg-red-50",    Icon: AlertTriangle },
                { label: "Resolved Today",   value: data.petitions.resolvedToday,color:"text-green-700",  bg: "bg-green-50",  Icon: CheckCircle2 },
                { label: "Tasks Overdue",    value: data.tasks.overdue,         color: "text-orange-700", bg: "bg-orange-50", Icon: ClipboardList },
                { label: "Visitors Waiting", value: data.visitors.waiting,      color: "text-purple-700", bg: "bg-purple-50", Icon: Users },
                { label: "Stuck Works",      value: data.works.stuck,           color: "text-slate-700",  bg: "bg-slate-100", Icon: Wrench },
              ].map(({ label, value, color, bg, Icon }) => (
                <div key={label} className={`${bg} rounded-xl p-4 border border-white shadow-sm`}>
                  <Icon className={`w-4 h-4 ${color} mb-2`} />
                  <p className={`text-2xl font-black ${color}`}>{value}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{label}</p>
                </div>
              ))}
            </div>

            {/* Two-column detail */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Critical Petitions */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <p className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />Critical Petitions ({data.petitions.critical.length})
                </p>
                {data.petitions.critical.length === 0 ? (
                  <p className="text-sm text-slate-400">No critical petitions. ✅</p>
                ) : (
                  <div className="space-y-2">
                    {data.petitions.critical.map(p => (
                      <div key={p.trackingNumber} className="p-3 bg-red-50 rounded-lg border border-red-100">
                        <div className="flex items-center justify-between mb-1">
                          <code className="text-xs font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded">{p.trackingNumber}</code>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${p.priority === "URGENT" ? "bg-red-200 text-red-800" : "bg-orange-100 text-orange-800"}`}>{p.priority}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{p.title}</p>
                        <p className="text-xs text-slate-500">{p.applicantName}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Stuck Funds */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <p className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-600" />Stuck Fund Allocations ({data.funds.stuck})
                </p>
                {data.funds.stuckList.length === 0 ? (
                  <p className="text-sm text-slate-400">No stuck funds. ✅</p>
                ) : (
                  <div className="space-y-2">
                    {data.funds.stuckList.map(f => (
                      <div key={f.referenceNumber} className="p-3 bg-amber-50 rounded-lg border border-amber-100">
                        <div className="flex items-center justify-between mb-1">
                          <code className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">{f.referenceNumber}</code>
                          <span className="text-xs text-slate-500">{f.mandalName || "—"}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{f.workTitle}</p>
                        <p className="text-xs text-amber-700">{f.status.replace(/_/g, " ")}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tasks summary */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <p className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-indigo-600" />Tasks Summary
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "Overdue",     value: data.tasks.overdue,    color: "text-red-700",    bg: "bg-red-50" },
                    { label: "Urgent Open", value: data.tasks.urgentOpen, color: "text-orange-700", bg: "bg-orange-50" },
                    { label: "Due Today",   value: data.tasks.dueToday,   color: "text-blue-700",   bg: "bg-blue-50" },
                  ].map(s => (
                    <div key={s.label} className={`${s.bg} rounded-lg p-3 text-center`}>
                      <p className={`text-xl font-black ${s.color}`}>{s.value}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Letters summary */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <p className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-purple-600" />Letters Summary
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Overdue",        value: data.letters.overdue,       color: "text-red-700",    bg: "bg-red-50" },
                    { label: "Drafts Pending", value: data.letters.draftsPending, color: "text-amber-700",  bg: "bg-amber-50" },
                  ].map(s => (
                    <div key={s.label} className={`${s.bg} rounded-lg p-3 text-center`}>
                      <p className={`text-xl font-black ${s.color}`}>{s.value}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Critical Booths */}
            {data.surveys.criticalBooths.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <p className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />Critical Booths — Grade D ({data.surveys.criticalBooths.length})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {data.surveys.criticalBooths.map(b => (
                    <div key={b.boothNumber} className="p-3 bg-red-50 rounded-lg border border-red-100 text-center">
                      <p className="font-black text-red-800 text-lg">{b.boothNumber}</p>
                      <p className="text-xs text-slate-600">{b.villageName || "—"}</p>
                      <p className="text-xs text-slate-500">{b.mandalName || "—"}</p>
                      <p className="text-xs font-bold text-red-700 mt-1">{b.totalScore.toFixed(0)}%</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Activity */}
            {data.recentActivity.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                <p className="font-bold text-slate-800 mb-3">Recent Activity</p>
                <div className="space-y-2">
                  {data.recentActivity.map((a, i) => (
                    <div key={i} className="flex items-start gap-3 text-sm p-2 rounded-lg hover:bg-slate-50">
                      <div className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold text-xs flex-shrink-0">{i + 1}</div>
                      <div className="flex-1">
                        <span className="font-medium text-slate-900">{a.actionTaken}</span>
                        <span className="text-slate-500"> — {a.performedByName} ({(a.performedByRole || "").replace(/_/g, " ")})</span>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap">{fmtTime(a.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
