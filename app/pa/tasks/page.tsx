"use client"

import { useEffect, useState, useCallback } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import {
  Calendar, ChevronDown, FileText, Mail, MessageCircle,
  Plus, RefreshCw, Settings, Users, X, CheckCircle2,
  Clock3, AlertTriangle, ClipboardList, Megaphone,
} from "lucide-react"
import { GovSidebar, type NavItem } from "@/components/GovSidebar"
import { NotificationBell } from "@/components/NotificationBell"

interface Task {
  id: string
  title: string
  description: string | null
  status: string
  priority: string
  officeName: string | null
  assignedToName: string | null
  assignedToRole: string | null
  createdByName: string
  dueDate: string | null
  completedAt: string | null
  isOverdue: boolean
  notes: string | null
  linkedPetitionId: string | null
  linkedWorkId: string | null
  linkedLetterId: string | null
  createdAt: string
}

interface Stats {
  total: number; open: number; inProgress: number; completed: number; overdue: number
}

const READ_ROLES  = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER", "FIELD_OFFICER"]
const WRITE_ROLES = ["MINISTER", "PA", "ADMIN", "BACK_OFFICER"]

const NAV: NavItem[] = [
  { key: "petitions", label: "All Petitions", Icon: FileText },
  { key: "new",       label: "New Petition",  Icon: Plus },
  { key: "tasks",     label: "Tasks",         Icon: ClipboardList },
  { key: "visitors",  label: "Visitors",      Icon: Users },
  { key: "letters",   label: "Letters",       Icon: Mail },
  { key: "campaigns", label: "Campaigns",     Icon: Megaphone },
  { key: "calendar",  label: "Calendar",      Icon: Calendar },
  { key: "settings",  label: "Settings",      Icon: Settings },
]

const STATUS_COLORS: Record<string, { color: string; bg: string }> = {
  OPEN:         { color: "#92400e", bg: "#fef3c7" },
  IN_PROGRESS:  { color: "#1e40af", bg: "#dbeafe" },
  PENDING_INFO: { color: "#7c3aed", bg: "#ede9fe" },
  COMPLETED:    { color: "#065f46", bg: "#d1fae5" },
  CANCELLED:    { color: "#475569", bg: "#f1f5f9" },
}

const PRIORITY_COLORS: Record<string, { color: string; bg: string }> = {
  URGENT: { color: "#991b1b", bg: "#fee2e2" },
  HIGH:   { color: "#92400e", bg: "#fef3c7" },
  MEDIUM: { color: "#1e40af", bg: "#dbeafe" },
  LOW:    { color: "#475569", bg: "#f1f5f9" },
}

function fmtDate(d: string | null) {
  if (!d) return "—"
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
}

function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return <span className="gov-badge" style={{ color, background: bg }}>{label}</span>
}

// ─── Task Detail Drawer ───────────────────────────────────────────────────────
function TaskDrawer({
  task, canWrite, onClose, onRefresh,
}: {
  task: Task; canWrite: boolean; onClose: () => void; onRefresh: () => void
}) {
  const [editStatus, setEditStatus] = useState(task.status)
  const [notes, setNotes]           = useState(task.notes || "")
  const [saving, setSaving]         = useState(false)
  const [msg, setMsg]               = useState("")

  const save = async () => {
    setSaving(true); setMsg("")
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: editStatus, notes: notes || null }),
    })
    const d = await res.json()
    setSaving(false)
    if (d.success) { setMsg("Saved successfully"); onRefresh() }
    else setMsg(d.error || "Failed to save")
  }

  const sc = STATUS_COLORS[task.status]    || STATUS_COLORS.OPEN
  const pc = PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.MEDIUM

  return (
    <>
      <button className="gov-overlay" onClick={onClose} />
      <aside className="gov-drawer">
        <header className="gov-drawer-header">
          <div>
            <div className="gov-drawer-title">{task.title}</div>
            <div className="gov-drawer-sub">Created {fmtDate(task.createdAt)} by {task.createdByName}</div>
          </div>
          <button className="gov-drawer-close" onClick={onClose}><X size={15} /></button>
        </header>
        <div className="gov-drawer-body">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Badge label={task.status.replace(/_/g, " ")} color={sc.color} bg={sc.bg} />
            <Badge label={task.priority} color={pc.color} bg={pc.bg} />
            {task.isOverdue && <Badge label="OVERDUE" color="#991b1b" bg="#fee2e2" />}
          </div>

          <div className="gov-info-grid">
            {task.officeName     && <div className="gov-info-box"><div className="gov-label">Office</div><div style={{ fontSize: 13 }}>{task.officeName}</div></div>}
            {task.assignedToName && <div className="gov-info-box"><div className="gov-label">Assigned To</div><div style={{ fontSize: 13 }}>{task.assignedToName}{task.assignedToRole ? ` (${task.assignedToRole.replace(/_/g, " ")})` : ""}</div></div>}
            {task.dueDate        && <div className="gov-info-box"><div className="gov-label">Due Date</div><div style={{ fontSize: 13, color: task.isOverdue ? "var(--crit)" : "var(--text)" }}>{fmtDate(task.dueDate)}</div></div>}
            {task.completedAt    && <div className="gov-info-box"><div className="gov-label">Completed</div><div style={{ fontSize: 13 }}>{fmtDate(task.completedAt)}</div></div>}
          </div>

          {task.description && (
            <div>
              <div className="gov-label">Description</div>
              <div style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.7 }}>{task.description}</div>
            </div>
          )}

          {(task.linkedPetitionId || task.linkedWorkId || task.linkedLetterId) && (
            <div>
              <div className="gov-label">Linked To</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {task.linkedPetitionId && <Badge label="Petition" color="#1e40af" bg="#dbeafe" />}
                {task.linkedWorkId     && <Badge label="Public Work" color="#065f46" bg="#d1fae5" />}
                {task.linkedLetterId   && <Badge label="Letter" color="#7c3aed" bg="#ede9fe" />}
              </div>
            </div>
          )}

          {msg && (
            <div style={{ padding: "10px 14px", borderRadius: 8, background: "#f0fdf4", border: "1px solid #bbf7d0", color: "#166534", fontSize: 13 }}>
              {msg}
            </div>
          )}

          {canWrite && task.status !== "COMPLETED" && task.status !== "CANCELLED" && (
            <div>
              <div className="gov-label">Update Status</div>
              <div style={{ display: "flex", gap: 8 }}>
                <select className="gov-select" value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="PENDING_INFO">Pending Info</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                <button className="gov-btn gov-btn-primary" disabled={saving || editStatus === task.status} onClick={save}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}

          {canWrite && (
            <div>
              <div className="gov-label">Notes</div>
              <textarea className="gov-textarea" rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Add follow-up notes…" />
              <button className="gov-btn gov-btn-outline" style={{ marginTop: 6 }} disabled={saving} onClick={save}>
                {saving ? "Saving…" : "Save Notes"}
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}

interface StaffUser { id: string; name: string; role: string }

// ─── New Task Drawer ──────────────────────────────────────────────────────────
function NewTaskDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    title: "", description: "", priority: "MEDIUM",
    assignedToId: "", officeName: "", dueDate: "", notes: "",
  })
  const [staff, setStaff]   = useState<StaffUser[]>([])
  const [saving, setSaving] = useState(false)
  const [err, setErr]       = useState("")
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    fetch("/api/users", { credentials: "include" })
      .then(r => r.json())
      .then(d => { if (d.success) setStaff(d.users.filter((u: StaffUser) => u.role !== "PUBLIC" && u.role !== "MINISTER")) })
      .catch(() => {})
  }, [])

  const selectedUser = staff.find(u => u.id === form.assignedToId)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setErr("")
    try {
      const res = await fetch("/api/tasks", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title:          form.title,
          description:    form.description || null,
          priority:       form.priority,
          assignedToId:   form.assignedToId   || null,
          assignedToName: selectedUser?.name  || null,
          assignedToRole: selectedUser?.role  || null,
          officeName:     form.officeName     || null,
          dueDate:        form.dueDate        || null,
          notes:          form.notes          || null,
        }),
      })
      const d = await res.json()
      if (!d.success) { setErr(d.error || "Failed"); return }
      onCreated()
    } catch { setErr("Network error") } finally { setSaving(false) }
  }

  return (
    <>
      <button className="gov-overlay" onClick={onClose} />
      <aside className="gov-drawer">
        <header className="gov-drawer-header">
          <div><div className="gov-drawer-title">New Task</div></div>
          <button className="gov-drawer-close" onClick={onClose}><X size={15} /></button>
        </header>
        <div className="gov-drawer-body">
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <div>
              <label className="gov-label">Title *</label>
              <input className="gov-input" required value={form.title} onChange={e => set("title", e.target.value)} placeholder="e.g. Follow up with District Collector on REQ-CMRF-2026-001" />
            </div>
            <div>
              <label className="gov-label">Description</label>
              <textarea className="gov-textarea" rows={3} value={form.description} onChange={e => set("description", e.target.value)} />
            </div>
            <div className="gov-form-grid gov-form-grid-2">
              <div>
                <label className="gov-label">Priority</label>
                <select className="gov-select" value={form.priority} onChange={e => set("priority", e.target.value)}>
                  <option value="URGENT">Urgent</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
              <div>
                <label className="gov-label">Due Date</label>
                <input className="gov-input" type="date" value={form.dueDate} onChange={e => set("dueDate", e.target.value)} />
              </div>
            </div>
            <div>
              <label className="gov-label">Assign To</label>
              <select className="gov-select" value={form.assignedToId} onChange={e => set("assignedToId", e.target.value)}>
                <option value="">Unassigned</option>
                {staff.map(u => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role.replace(/_/g, " ")})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="gov-label">Office</label>
              <input className="gov-input" value={form.officeName} onChange={e => set("officeName", e.target.value)} placeholder="e.g. Peddapalli Camp Office" />
            </div>
            <div>
              <label className="gov-label">Notes</label>
              <textarea className="gov-textarea" rows={2} value={form.notes} onChange={e => set("notes", e.target.value)} />
            </div>
            {err && <div style={{ color: "var(--crit)", fontSize: 13 }}>{err}</div>}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="gov-btn gov-btn-outline" onClick={onClose}>Cancel</button>
              <button type="submit" className="gov-btn gov-btn-primary" disabled={saving}>
                <Plus size={14} />{saving ? "Creating…" : "Create Task"}
              </button>
            </div>
          </form>
        </div>
      </aside>
    </>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function TasksPage() {
  const { data: session } = useSession()
  const router = useRouter()
  const user     = session?.user as any
  const role     = user?.role || ""
  const userName = user?.name || "Staff"

  const canRead  = READ_ROLES.includes(role)
  const canWrite = WRITE_ROLES.includes(role)

  const [tasks, setTasks]     = useState<Task[]>([])
  const [stats, setStats]     = useState<Stats | null>(null)
  const [total, setTotal]     = useState(0)
  const [loading, setLoading] = useState(true)
  const [filterStatus,   setFilterStatus]   = useState("")
  const [filterPriority, setFilterPriority] = useState("")
  const [overdueOnly,    setOverdueOnly]    = useState(false)
  const [selected, setSelected] = useState<Task | null>(null)
  const [showNew,  setShowNew]  = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams()
    if (filterStatus)   params.set("status",   filterStatus)
    if (filterPriority) params.set("priority", filterPriority)
    if (overdueOnly)    params.set("overdue",  "true")
    const [tRes, sRes] = await Promise.all([
      fetch(`/api/tasks?${params}`, { credentials: "include" }),
      fetch("/api/tasks/stats",     { credentials: "include" }),
    ])
    const td = await tRes.json(); const sd = await sRes.json()
    if (Array.isArray(td.tasks)) { setTasks(td.tasks); setTotal(td.total || 0) }
    if (sd.success) setStats(sd)
    setLoading(false)
  }, [filterStatus, filterPriority, overdueOnly])

  useEffect(() => { if (canRead) load() }, [canRead, load])

  const handleNav = (key: string) => {
    const routes: Record<string, string> = {
      petitions: "/pa/dashboard", new: "/pa/dashboard",
      visitors:  "/visitors/dashboard", letters: "/letters/dashboard",
      campaigns: "/pa/campaigns", calendar: "/minister/calendar",
      settings:  "/minister/settings",
    }
    if (key in routes) router.push(routes[key])
  }

  if (!canRead) return <div style={{ padding: 40, color: "var(--crit)" }}>Access denied.</div>

  return (
    <div className="gov-app">
      <GovSidebar items={NAV} active="tasks" onNav={handleNav} role={role} userName={userName} />
      <main className="gov-main">
        <header className="gov-header">
          <div>
            <div className="gov-header-title">Tasks</div>
            <div className="gov-header-sub">Assign and track follow-up actions across offices</div>
          </div>
          <div className="gov-header-actions">
            <button className="gov-header-btn" onClick={load}><RefreshCw size={15} /></button>
            <NotificationBell />
            {canWrite && (
              <button className="gov-btn gov-btn-primary" onClick={() => setShowNew(true)}>
                <Plus size={14} />New Task
              </button>
            )}
            <div className="gov-header-profile">
              <div className="gov-avatar">{userName.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase()}</div>
              <div><div className="gov-avatar-name">{userName}</div><div className="gov-avatar-role">{role.replace(/_/g, " ")}</div></div>
              <ChevronDown size={13} color="var(--sub)" />
            </div>
          </div>
        </header>

        <div className="gov-body">
          {/* KPIs */}
          <div className="gov-kpi-grid">
            {[
              { label: "Total Tasks",  value: stats?.total,      accent: "#2F6FED", Icon: ClipboardList },
              { label: "Open",         value: stats?.open,       accent: "#D97706", Icon: Clock3 },
              { label: "In Progress",  value: stats?.inProgress, accent: "#7c3aed", Icon: RefreshCw },
              { label: "Overdue",      value: stats?.overdue,    accent: "#DC2626", Icon: AlertTriangle },
            ].map(({ label, value, accent, Icon: Ic }) => (
              <div key={label} className="gov-kpi">
                <div className="gov-kpi-top"><div className="gov-kpi-icon" style={{ background: `${accent}18` }}><Ic size={17} color={accent} /></div></div>
                <div className="gov-kpi-value">{loading ? <div className="gov-skel gov-kpi-skel" /> : value ?? "—"}</div>
                <div className="gov-kpi-label">{label}</div>
              </div>
            ))}
          </div>

          {/* Filters + Table */}
          <div className="gov-card gov-card-p">
            <div className="gov-card-header">
              <div className="gov-card-title">
                <div className="gov-card-icon" style={{ background: "#eff6ff" }}><ClipboardList size={14} color="#2F6FED" /></div>
                All Tasks <span style={{ fontSize: 12, color: "var(--sub)", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 5, padding: "1px 8px" }}>{total}</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <select className="gov-select" style={{ width: 130 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                  <option value="">All Status</option>
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="PENDING_INFO">Pending Info</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
                <select className="gov-select" style={{ width: 120 }} value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
                  <option value="">All Priority</option>
                  <option value="URGENT">Urgent</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
                <button
                  className="gov-btn gov-btn-sm"
                  onClick={() => setOverdueOnly(o => !o)}
                  style={{ background: overdueOnly ? "#fef2f2" : "var(--bg)", color: overdueOnly ? "var(--crit)" : "var(--sub)", border: `1px solid ${overdueOnly ? "#fecaca" : "var(--border)"}` }}
                >
                  <AlertTriangle size={13} />Overdue
                </button>
              </div>
            </div>

            {loading ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[1,2,3,4].map(i => <div key={i} className="gov-skel" style={{ height: 48, borderRadius: 7 }} />)}
              </div>
            ) : tasks.length === 0 ? (
              <div className="gov-empty">
                <ClipboardList size={24} style={{ margin: "0 auto 10px", opacity: 0.3 }} />
                <div>No tasks found.</div>
                {canWrite && (
                  <button className="gov-btn gov-btn-primary" style={{ marginTop: 12 }} onClick={() => setShowNew(true)}>
                    <Plus size={14} />Create First Task
                  </button>
                )}
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="gov-table">
                  <thead>
                    <tr><th>Title</th><th>Priority</th><th>Status</th><th>Assigned To</th><th>Office</th><th>Due</th><th></th></tr>
                  </thead>
                  <tbody>
                    {tasks.map(t => {
                      const sc = STATUS_COLORS[t.status]     || STATUS_COLORS.OPEN
                      const pc = PRIORITY_COLORS[t.priority] || PRIORITY_COLORS.MEDIUM
                      return (
                        <tr key={t.id} style={{ background: t.isOverdue ? "#fff5f5" : undefined }}>
                          <td>
                            <div style={{ fontWeight: 600, color: "var(--navy)" }}>{t.title}</div>
                            {t.isOverdue && <span style={{ fontSize: 10, fontWeight: 800, color: "var(--crit)" }}>OVERDUE</span>}
                          </td>
                          <td><Badge label={t.priority} color={pc.color} bg={pc.bg} /></td>
                          <td><Badge label={t.status.replace(/_/g, " ")} color={sc.color} bg={sc.bg} /></td>
                          <td style={{ fontSize: 12 }}>{t.assignedToName || <span style={{ color: "var(--sub)" }}>Unassigned</span>}</td>
                          <td style={{ fontSize: 12, color: "var(--sub)" }}>{t.officeName || "—"}</td>
                          <td style={{ fontSize: 12, color: t.isOverdue ? "var(--crit)" : "var(--sub)", whiteSpace: "nowrap" }}>{fmtDate(t.dueDate)}</td>
                          <td><button className="gov-btn gov-btn-outline gov-btn-sm" onClick={() => setSelected(t)}>View</button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {showNew  && <NewTaskDrawer onClose={() => setShowNew(false)} onCreated={() => { setShowNew(false); load() }} />}
      {selected && <TaskDrawer task={selected} canWrite={canWrite} onClose={() => setSelected(null)} onRefresh={() => { load(); setSelected(null) }} />}
    </div>
  )
}
