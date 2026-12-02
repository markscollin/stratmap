import { useState, useEffect, useId, createContext, useContext } from 'react'
import { X, ChevronDown, MapPin, Plus, Check } from 'lucide-react'
import type { OrgNode, OrgEdge, Department, EmploymentType, NodeStatus, RoleType } from '../../types'
import { useWorkspaceDepartmentStore, useDepartmentsLoad } from '../../store/workspaceDepartmentStore'
import { Dialog } from '../../components/ui/Dialog'
import { InlineLoadError } from '../../components/ui/InlineLoadError'
import { mergeDepartments, findDepartment } from '../../lib/departments'

// ─── Sub-components ───────────────────────────────────────────────────────────

// A field's label is tied to its input (by id), so a screen reader announces "Job title" and clicking the label focuses the input (R-32).
const FieldId = createContext<string | undefined>(undefined)

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <FieldId.Provider value={id}>
    <div style={{ marginBottom: 16 }}>
      <label htmlFor={id} style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 7, textTransform: 'uppercase', letterSpacing: '.4px' }}>
        {label}
      </label>
      {children}
    </div>
    </FieldId.Provider>
  )
}

function TextInput({ value, onChange, placeholder, autoFocus, hasError }: {
  value: string; onChange: (v: string) => void
  placeholder?: string; autoFocus?: boolean; hasError?: boolean
}) {
  const [focused, setFocused] = useState(false)
  const id = useContext(FieldId)
  return (
    <input
      id={id}
      autoFocus={autoFocus}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        width: '100%', padding: '9px 12px',
        background: 'var(--input-bg)',
        border: `1px solid ${hasError ? 'var(--danger)' : focused ? 'var(--brand)' : 'var(--border)'}`,
        boxShadow: focused ? `0 0 0 3px var(--brand-bg)` : 'none',
        borderRadius: 9, color: 'var(--text)', fontSize: 14, transition: 'all .15s',
        boxSizing: 'border-box',
      }}
    />
  )
}

function SegmentedControl<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div style={{ display: 'flex', gap: 2, background: 'var(--raised)', borderRadius: 8, padding: 2 }}>
      {options.map(opt => (
        <button key={opt.value} type="button" onClick={() => onChange(opt.value)} style={{
          flex: 1, padding: '6px 4px', borderRadius: 6, border: 'none', fontSize: 12,
          fontWeight: 500, cursor: 'pointer', transition: 'all .12s',
          background: value === opt.value ? 'var(--surface)' : 'transparent',
          color: value === opt.value ? 'var(--text)' : 'var(--muted)',
          boxShadow: value === opt.value ? 'var(--shadow-sm)' : 'none',
        }}>
          {opt.label}
        </button>
      ))}
    </div>
  )
}

const DEPT_COLOURS = [
  '#0EA5E9', '#10B981', '#8B5CF6', '#F59E0B',
  '#EF4444', '#06B6D4', '#F97316', '#EC4899',
]

function DeptSelect({ value, onChange, chartDepartments = [] }: {
  value: string; onChange: (id: string) => void
  /** The chart's own departments, so a role on a template chart shows its department's name (R-47). */
  chartDepartments?: Department[]
}) {
  const { departments, create } = useWorkspaceDepartmentStore()
  const deptLoad = useDepartmentsLoad()
  const [open, setOpen]         = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName]   = useState('')
  const [newColour, setNewColour] = useState(DEPT_COLOURS[0])
  const [saving, setSaving]     = useState(false)

  const selected = findDepartment(mergeDepartments(chartDepartments, departments), value)

  const handleCreate = async () => {
    if (!newName.trim()) return
    setSaving(true)
    const dept = await create(newName.trim(), newColour)
    setSaving(false)
    if (dept) {
      onChange(dept.id)
      setCreating(false)
      setNewName('')
      setOpen(false)
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen(o => !o)} style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 8,
        padding: '9px 12px', background: 'var(--input-bg)',
        border: `1px solid ${open ? 'var(--brand)' : 'var(--border)'}`,
        boxShadow: open ? '0 0 0 3px var(--brand-bg)' : 'none',
        borderRadius: 9, cursor: 'pointer', color: 'var(--text)', fontSize: 14, textAlign: 'left',
        transition: 'all .15s',
      }}>
        {selected
          ? <span style={{ width: 8, height: 8, borderRadius: '50%', background: selected.colour, flexShrink: 0 }} />
          : <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--dim)', flexShrink: 0 }} />
        }
        <span style={{ flex: 1, color: selected ? 'var(--text)' : 'var(--dim)' }}>
          {selected?.name ?? 'Select department'}
        </span>
        <ChevronDown size={13} color="var(--muted)" />
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 100,
          background: 'var(--surface)', border: '1px solid var(--border-hover)',
          borderRadius: 9, boxShadow: 'var(--shadow)', overflow: 'hidden',
          animation: 'slideDown .12s ease-out',
        }}>
          {deptLoad.failed && <InlineLoadError what="departments" onRetry={deptLoad.retry} busy={deptLoad.loading} />}
          {/* Existing departments */}
          {departments.map(dept => (
            <button key={dept.id} type="button"
              onClick={() => { onChange(dept.id); setOpen(false); setCreating(false) }}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                padding: '9px 12px',
                background: dept.id === value ? 'var(--brand-bg)' : 'transparent',
                border: 'none', cursor: 'pointer', color: 'var(--text)', fontSize: 14, textAlign: 'left',
              }}
              onMouseEnter={e => { if (dept.id !== value) e.currentTarget.style.background = 'var(--raised)' }}
              onMouseLeave={e => { e.currentTarget.style.background = dept.id === value ? 'var(--brand-bg)' : 'transparent' }}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: dept.colour, flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{dept.name}</span>
              {dept.id === value && <Check size={12} color="var(--brand)" />}
            </button>
          ))}

          {departments.length > 0 && <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />}

          {/* Inline create */}
          {!creating ? (
            <button type="button" onClick={() => setCreating(true)} style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 8,
              padding: '9px 12px', background: 'transparent',
              border: 'none', cursor: 'pointer', color: 'var(--brand)', fontSize: 13, textAlign: 'left',
            }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--raised)' }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
            >
              <Plus size={12} /> New department
            </button>
          ) : (
            <div style={{ padding: '10px 12px', borderTop: '1px solid var(--border)' }}>
              <input
                autoFocus
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
                placeholder="Department name"
                style={{
                  width: '100%', padding: '7px 10px', fontSize: 13,
                  background: 'var(--input-bg)', border: '1px solid var(--border)',
                  borderRadius: 7, color: 'var(--text)', boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                {DEPT_COLOURS.map(c => (
                  <button key={c} type="button" onClick={() => setNewColour(c)} style={{
                    width: 20, height: 20, borderRadius: '50%', background: c,
                    border: 'none', cursor: 'pointer', flexShrink: 0,
                    outline: newColour === c ? `2px solid ${c}` : '2px solid transparent',
                    outlineOffset: 2,
                  }} />
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button type="button" onClick={() => { setCreating(false); setNewName('') }} style={{
                  flex: 1, padding: '6px', fontSize: 12, background: 'transparent',
                  border: '1px solid var(--border)', borderRadius: 6, color: 'var(--muted)', cursor: 'pointer',
                }}>Cancel</button>
                <button type="button" onClick={handleCreate}
                  disabled={!newName.trim() || saving}
                  style={{
                    flex: 2, padding: '6px', fontSize: 12, fontWeight: 600,
                    background: newName.trim() ? 'var(--brand-fill)' : 'var(--raised)',
                    border: 'none', borderRadius: 6,
                    color: newName.trim() ? '#fff' : 'var(--dim)',
                    cursor: newName.trim() ? 'pointer' : 'default',
                  }}
                >{saving ? 'Creating…' : 'Create'}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ReportsToSelect({ nodes, value, onChange }: {
  nodes: OrgNode[]; value: string; onChange: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = nodes.find(n => n.id === value)
  return (
    <div style={{ position: 'relative' }}>
      <button type="button" data-testid="reports-to" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 8,
        padding: '9px 12px', background: 'var(--input-bg)',
        border: `1px solid ${open ? 'var(--brand)' : 'var(--border)'}`,
        boxShadow: open ? '0 0 0 3px var(--brand-bg)' : 'none',
        borderRadius: 9, cursor: 'pointer', color: selected ? 'var(--text)' : 'var(--dim)',
        fontSize: 14, textAlign: 'left', transition: 'all .15s',
      }}>
        <span style={{ flex: 1 }}>{selected ? `${selected.name} · ${selected.title}` : 'None (top of the chart)'}</span>
        <ChevronDown size={13} color="var(--muted)" />
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 100,
          background: 'var(--surface)', border: '1px solid var(--border-hover)',
          borderRadius: 9, boxShadow: 'var(--shadow)', overflow: 'hidden', maxHeight: 220, overflowY: 'auto',
          animation: 'slideDown .12s ease-out',
        }}>
          <button type="button" onClick={() => { onChange(''); setOpen(false) }} style={{
            width: '100%', display: 'flex', alignItems: 'center',
            padding: '9px 12px', background: !value ? 'var(--brand-bg)' : 'transparent',
            border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 13, textAlign: 'left',
          }}>None (top of the chart)</button>
          {nodes.map(n => (
            <button key={n.id} type="button" onClick={() => { onChange(n.id); setOpen(false) }} style={{
              width: '100%', display: 'flex', flexDirection: 'column',
              padding: '8px 12px', background: n.id === value ? 'var(--brand-bg)' : 'transparent',
              border: 'none', cursor: 'pointer', textAlign: 'left',
            }}
              onMouseEnter={e => { if (n.id !== value) e.currentTarget.style.background = 'var(--raised)' }}
              onMouseLeave={e => { e.currentTarget.style.background = n.id === value ? 'var(--brand-bg)' : 'transparent' }}
            >
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{n.name}</span>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{n.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)} style={{
      width: 42, height: 24, borderRadius: 12, border: 'none', cursor: 'pointer',
      background: value ? 'var(--brand-fill)' : 'var(--raised)',
      position: 'relative', transition: 'background .2s', flexShrink: 0,
    }}>
      <span style={{
        position: 'absolute', top: 3, left: value ? 21 : 3, width: 18, height: 18,
        borderRadius: '50%', background: '#fff', transition: 'left .2s',
        boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
      }} />
    </button>
  )
}

// ─── Main modal ───────────────────────────────────────────────────────────────

export interface NodeModalProps {
  isOpen: boolean
  onClose: () => void
  mode: 'add' | 'edit'
  node?: OrgNode
  departments: Department[]
  allNodes: OrgNode[]
  allEdges: OrgEdge[]
  onAdd: (data: Omit<OrgNode, 'id'>, reportsToId: string) => void
  onUpdate: (id: string, updates: Partial<OrgNode>, reportsToId: string) => void
  onDelete: (id: string) => void
  /** Removes one reporting line right away (saved by the canvas). Left out on a read-only canvas. */
  onRemoveLine?: (edgeId: string) => void
  /** Add mode: who the new role reports to unless changed (R-64: the selected role, else the chart's one top role). */
  defaultReportsTo?: string
}

const EMPLOYMENT_OPTIONS: { value: EmploymentType; label: string }[] = [
  { value: 'full-time',  label: 'Full-time'  },
  { value: 'part-time',  label: 'Part-time'  },
  { value: 'contractor', label: 'Contractor' },
  { value: 'advisor',    label: 'Advisor'    },
]

const STATUS_OPTIONS: { value: NodeStatus; label: string }[] = [
  { value: 'active',   label: 'Active'   },
  { value: 'open',     label: 'Open'     },
  { value: 'planned',  label: 'Planned'  },
  { value: 'backfill', label: 'Backfill' },
]

const ROLE_TYPE_OPTIONS: { value: RoleType; label: string; color: string }[] = [
  { value: 'existing',      label: 'Existing',  color: 'var(--muted)'   },
  { value: 'new-headcount', label: 'New HC',    color: 'var(--success)' },
  { value: 'backfill',      label: 'Backfill',  color: 'var(--warn)'    },
  { value: 'contractor',    label: 'Contract',  color: 'var(--purple)'  },
  { value: 'tbd',           label: 'TBD',       color: 'var(--dim)'     },
]

function RoleTypeControl({ value, onChange }: { value: RoleType; onChange: (v: RoleType) => void }) {
  return (
    <div style={{ display: 'flex', gap: 2, background: 'var(--raised)', borderRadius: 8, padding: 2 }}>
      {ROLE_TYPE_OPTIONS.map(opt => (
        <button key={opt.value} type="button" onClick={() => onChange(opt.value)} style={{
          flex: 1, padding: '6px 4px', borderRadius: 6, border: 'none', fontSize: 11,
          fontWeight: 500, cursor: 'pointer', transition: 'all .12s',
          background: value === opt.value ? 'var(--surface)' : 'transparent',
          color: value === opt.value ? opt.color : 'var(--muted)',
          boxShadow: value === opt.value ? 'var(--shadow-sm)' : 'none',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: value === opt.value ? opt.color : 'var(--dim)', flexShrink: 0, display: 'inline-block' }} />
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function NodeModal({
  isOpen, onClose, mode, node, allNodes, allEdges, departments: chartDepartments,
  onAdd, onUpdate, onDelete, onRemoveLine, defaultReportsTo = '',
}: NodeModalProps) {
  const { departments: wsDepts, fetch: fetchDepts } = useWorkspaceDepartmentStore()
  const fallbackDept = wsDepts[0]?.id ?? ''

  // Find the current manager edge for this node (edit mode)
  const currentManagerId = mode === 'edit' && node
    ? (allEdges.find(e => e.targetId === node.id)?.sourceId ?? '')
    : ''

  const [name,           setName]           = useState('')
  const [jobTitle,       setJobTitle]       = useState('')
  const [deptId,         setDeptId]         = useState(fallbackDept)
  const [employment,     setEmployment]     = useState<EmploymentType>('full-time')
  const [status,         setStatus]         = useState<NodeStatus>('active')
  const [roleType,       setRoleType]       = useState<RoleType>('existing')
  const [reportsTo,      setReportsTo]      = useState('')
  const [location,       setLocation]       = useState('')
  const [isNew,          setIsNew]          = useState(false)
  const [submitted,      setSubmitted]      = useState(false)
  const [deleteConfirm,  setDeleteConfirm]  = useState(false)

  // Fetch workspace departments whenever the modal opens
  useEffect(() => {
    if (isOpen) fetchDepts()
  }, [isOpen]) // eslint-disable-line

  // Populate fields when modal opens in edit mode
  useEffect(() => {
    if (!isOpen) { setSubmitted(false); setDeleteConfirm(false); return }
    if (mode === 'edit' && node) {
      setName(node.name)
      setJobTitle(node.title)
      setDeptId(node.departmentId)
      setEmployment(node.employmentType)
      setStatus(node.status)
      setRoleType(node.roleType ?? 'existing')
      setReportsTo(currentManagerId)
      setLocation(node.location ?? '')
      setIsNew(node.isNew ?? false)
    } else {
      setName(''); setJobTitle(''); setDeptId(fallbackDept)
      setEmployment('full-time'); setStatus('active')
      setRoleType('existing')
      setReportsTo(allNodes.some(n => n.id === defaultReportsTo) ? defaultReportsTo : ''); setLocation(''); setIsNew(false)
    }
  }, [isOpen, mode, node?.id]) // eslint-disable-line

  if (!isOpen) return null

  const isValid  = name.trim() !== '' && jobTitle.trim() !== ''
  const nameErr  = submitted && !name.trim()
  const titleErr = submitted && !jobTitle.trim()

  const handleSubmit = () => {
    setSubmitted(true)
    if (!isValid) return
    const data = {
      name: name.trim(),
      title: jobTitle.trim(),
      departmentId: deptId,
      employmentType: employment,
      status,
      roleType,
      managerId: reportsTo || null,
      location: location.trim() || undefined,
      isNew,
      x: 0, y: 0,
    }
    if (mode === 'add') {
      onAdd(data, reportsTo)
    } else if (mode === 'edit' && node) {
      onUpdate(node.id, { ...data, x: node.x, y: node.y }, reportsTo)
    }
    onClose()
  }

  // Every other reporting line that touches this role. The "Reports to" menu above holds the first line in; a role can have more
  // than one (the Connect tool allows it) and the lines to its own reports, and those used to be removable only by clicking them (R-45).
  const primaryLineId = mode === 'edit' && node ? allEdges.find(e => e.targetId === node.id)?.id : undefined
  const otherLines = mode === 'edit' && node && onRemoveLine
    ? allEdges.filter(e => e.id !== primaryLineId && (e.sourceId === node.id || e.targetId === node.id)).map(e => {
        const incoming = e.targetId === node.id
        const other = allNodes.find(n => n.id === (incoming ? e.sourceId : e.targetId))
        return { id: e.id, text: incoming ? `Reports to ${other?.name ?? 'a removed role'}` : `${other?.name ?? 'A removed role'} reports to this role` }
      })
    : []

  // Nodes available for "reports to" — exclude the node being edited
  const reportingOptions = allNodes.filter(n => n.id !== node?.id)

  return (
    <Dialog
      label={mode === 'add' ? 'Add role' : 'Edit role'}
      onClose={onClose}
      panelStyle={{ borderRadius: 20, padding: '28px 28px 24px', width: 480, maxHeight: '90vh', overflowY: 'auto' }}
    >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text)', letterSpacing: '-.3px' }}>
            {mode === 'add' ? 'Add role' : 'Edit role'}
          </h2>
          <button aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted)', display: 'flex' }}>
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <Field label="Name or role title">
          <TextInput
            autoFocus
            value={name}
            onChange={setName}
            placeholder="e.g. Sarah Chen, or Head of Product (if open)"
            hasError={nameErr}
          />
          {nameErr && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 4 }}>Name is required</p>}
        </Field>

        <Field label="Job title">
          <TextInput
            value={jobTitle}
            onChange={setJobTitle}
            placeholder="e.g. Senior Engineer"
            hasError={titleErr}
          />
          {titleErr && <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 4 }}>Job title is required</p>}
        </Field>

        <Field label="Department">
          <DeptSelect value={deptId} onChange={setDeptId} chartDepartments={chartDepartments} />
        </Field>

        <Field label="Employment type">
          <SegmentedControl options={EMPLOYMENT_OPTIONS} value={employment} onChange={setEmployment} />
        </Field>

        <Field label="Status">
          <SegmentedControl options={STATUS_OPTIONS} value={status} onChange={setStatus} />
        </Field>

        <Field label="Role type">
          <RoleTypeControl value={roleType} onChange={setRoleType} />
        </Field>

        <Field label="Reports to">
          <ReportsToSelect nodes={reportingOptions} value={reportsTo} onChange={setReportsTo} />
        </Field>

        {otherLines.length > 0 && (
          <div role="group" aria-label="Other reporting lines" style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 7, textTransform: 'uppercase', letterSpacing: '.4px' }}>Other reporting lines</div>
            {otherLines.map(l => (
              <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', fontSize: 13, color: 'var(--text)' }}>
                <span style={{ flex: 1 }}>{l.text}</span>
                <button type="button" aria-label={`Remove reporting line: ${l.text}`} onClick={() => onRemoveLine?.(l.id)} style={{
                  padding: '4px 10px', background: 'transparent', border: '1px solid var(--danger)',
                  borderRadius: 7, color: 'var(--danger)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}>Remove</button>
              </div>
            ))}
          </div>
        )}

        <Field label="Location">
          <div style={{ position: 'relative' }}>
            <MapPin size={13} color="var(--dim)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              aria-label="Location"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="e.g. London, Remote"
              style={{
                width: '100%', padding: '9px 12px 9px 32px',
                background: 'var(--input-bg)', border: '1px solid var(--border)',
                borderRadius: 9, color: 'var(--text)', fontSize: 14,
                boxSizing: 'border-box',
              }}
            />
          </div>
        </Field>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, padding: '12px 14px', background: 'var(--raised)', borderRadius: 9 }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 2 }}>New role</p>
            <p style={{ fontSize: 12, color: 'var(--muted)' }}>Shows ★ NEW badge on the node card</p>
          </div>
          <Toggle value={isNew} onChange={setIsNew} label="New role" />
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {mode === 'edit' && node && (
            <div style={{ flex: 1 }}>
              {!deleteConfirm ? (
                <button type="button" onClick={() => setDeleteConfirm(true)} style={{
                  padding: '10px 14px', background: 'var(--danger-bg)', border: '1px solid var(--danger)',
                  borderRadius: 9, color: 'var(--danger)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                }}>
                  Delete
                </button>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--danger)', fontWeight: 600 }}>Are you sure?</span>
                  <button type="button" onClick={() => { onDelete(node.id); onClose() }} style={{
                    padding: '6px 10px', background: 'var(--danger)', border: 'none',
                    borderRadius: 7, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  }}>Confirm</button>
                  <button type="button" onClick={() => setDeleteConfirm(false)} style={{
                    padding: '6px 10px', background: 'transparent', border: '1px solid var(--border)',
                    borderRadius: 7, color: 'var(--muted)', fontSize: 12, cursor: 'pointer',
                  }}>Cancel</button>
                </div>
              )}
            </div>
          )}

          {!deleteConfirm && (
            <>
              {mode === 'add' && (
                <button type="button" onClick={onClose} style={{
                  flex: 1, padding: '11px', background: 'transparent',
                  border: '1px solid var(--border)', borderRadius: 9,
                  color: 'var(--muted)', fontSize: 14, cursor: 'pointer',
                }}>
                  Cancel
                </button>
              )}
              <button type="button" onClick={handleSubmit} style={{
                flex: 2, padding: '11px',
                background: isValid ? 'var(--grad-brand)' : 'var(--raised)',
                border: 'none', borderRadius: 9,
                color: isValid ? '#fff' : 'var(--dim)',
                fontSize: 14, fontWeight: 600,
                cursor: isValid ? 'pointer' : 'default',
                transition: 'all .2s',
                boxShadow: isValid ? '0 4px 14px var(--brand-glow)' : 'none',
              }}>
                {mode === 'add' ? 'Create role' : 'Save changes'}
              </button>
            </>
          )}
        </div>
    </Dialog>
  )
}
