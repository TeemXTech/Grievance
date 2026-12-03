"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Bell, X, CheckCheck, AlertTriangle, FileText, Clock } from "lucide-react"

interface Notification {
  id: string
  type: string
  title: string
  message: string
  isRead: boolean
  createdAt: string
  data?: Record<string, unknown>
}

const TYPE_ICON: Record<string, React.ReactNode> = {
  OVERDUE_PETITION: <AlertTriangle size={13} color="#dc2626" />,
  OVERDUE_TASK:     <Clock size={13} color="#d97706" />,
  NEW_PETITION:     <FileText size={13} color="#2563eb" />,
  DEFAULT:          <Bell size={13} color="#6b7280" />,
}

function fmtAge(d: string) {
  const mins = Math.floor((Date.now() - new Date(d).getTime()) / 60000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export function NotificationBell() {
  const [open, setOpen]               = useState(false)
  const [notifications, setNotifs]    = useState<Notification[]>([])
  const [unread, setUnread]           = useState(0)
  const [loading, setLoading]         = useState(false)
  const panelRef                      = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // Fetch notifications + true unread count in parallel
      const [listRes, unreadRes] = await Promise.all([
        fetch("/api/notifications?pageSize=20", { credentials: "include" }),
        fetch("/api/notifications?pageSize=1&unreadOnly=true", { credentials: "include" }),
      ])
      const listData   = await listRes.json()
      const unreadData = await unreadRes.json()
      if (listData.notifications) setNotifs(listData.notifications)
      // Use total from unread-only query for accurate badge count
      if (typeof unreadData.total === "number") setUnread(unreadData.total)
      else if (listData.notifications) setUnread(listData.notifications.filter((n: Notification) => !n.isRead).length)
    } finally { setLoading(false) }
  }, [])

  // Poll every 60 seconds
  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [load])

  // Close on outside click
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [open])

  const markRead = async (id: string) => {
    await fetch("/api/notifications", {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    })
    setNotifs(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n))
    setUnread(prev => Math.max(0, prev - 1))
  }

  const markAllRead = async () => {
    await fetch("/api/notifications", { method: "POST", credentials: "include" })
    setNotifs(prev => prev.map(n => ({ ...n, isRead: true })))
    setUnread(0)
  }

  return (
    <div ref={panelRef} style={{ position: "relative" }}>
      <button
        className="gov-header-btn"
        onClick={() => { setOpen(o => !o); if (!open) load() }}
        style={{ position: "relative" }}
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
      >
        <Bell size={15} />
        {unread > 0 && (
          <span style={{
            position: "absolute", top: 2, right: 2,
            minWidth: 16, height: 16, borderRadius: 99,
            background: "#dc2626", color: "white",
            fontSize: 9, fontWeight: 800,
            display: "grid", placeItems: "center",
            padding: "0 3px", lineHeight: 1,
          }}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 8px)", right: 0,
          width: 340, maxHeight: 480,
          background: "white", border: "1px solid var(--border)",
          borderRadius: 12, boxShadow: "0 8px 32px rgba(20,37,68,.18)",
          zIndex: 200, display: "flex", flexDirection: "column",
          overflow: "hidden",
        }}>
          {/* Header */}
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)" }}>
              Notifications {unread > 0 && <span style={{ fontSize: 11, background: "#fee2e2", color: "#dc2626", borderRadius: 99, padding: "1px 7px", marginLeft: 4 }}>{unread} new</span>}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {unread > 0 && (
                <button onClick={markAllRead} style={{ fontSize: 11, color: "var(--blue)", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 3 }}>
                  <CheckCheck size={12} />Mark all read
                </button>
              )}
              <button onClick={() => setOpen(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--sub)", padding: 2 }}>
                <X size={14} />
              </button>
            </div>
          </div>

          {/* List */}
          <div style={{ overflowY: "auto", flex: 1 }}>
            {loading && notifications.length === 0 ? (
              <div style={{ padding: 24, textAlign: "center" }}>
                {[1,2,3].map(i => <div key={i} className="gov-skel" style={{ height: 52, borderRadius: 8, marginBottom: 8 }} />)}
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ padding: 32, textAlign: "center", color: "var(--sub)", fontSize: 13 }}>
                <Bell size={24} style={{ margin: "0 auto 8px", opacity: 0.3 }} />
                No notifications yet
              </div>
            ) : (
              notifications.map(n => (
                <button
                  key={n.id}
                  onClick={() => !n.isRead && markRead(n.id)}
                  style={{
                    width: "100%", textAlign: "left", padding: "12px 16px",
                    borderBottom: "1px solid var(--border)",
                    background: n.isRead ? "white" : "#f0f7ff",
                    border: "none", cursor: n.isRead ? "default" : "pointer",
                    display: "flex", gap: 10, alignItems: "flex-start",
                  }}
                >
                  <div style={{ marginTop: 2, flexShrink: 0 }}>
                    {TYPE_ICON[n.type] ?? TYPE_ICON.DEFAULT}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: n.isRead ? 500 : 700, color: "var(--navy)", marginBottom: 2 }}>{n.title}</div>
                    <div style={{ fontSize: 11, color: "var(--sub)", lineHeight: 1.5, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }}>{n.message}</div>
                    <div style={{ fontSize: 10, color: "var(--sub)", marginTop: 3 }}>{fmtAge(n.createdAt)}</div>
                  </div>
                  {!n.isRead && <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#2563eb", flexShrink: 0, marginTop: 4 }} />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
