import { useEffect, useState, lazy, Suspense } from 'react'
import { jdEditSendsBackToReview, APPROVED_JD_NOTICE } from '../../lib/approvals'
import { ROLE_PANEL_WIDTH } from './panelSize'
import { X, Briefcase, MapPin, Clock, FileText, Search } from 'lucide-react'
import type { OrgNode } from '../../types'
import type { RoleStatus } from '../../types/chart'
import type { JobDescription } from '../../types/jd'
import { usePermission } from '../../hooks/usePermission'
import { useChartLimit } from '../../hooks/useChartLimit'
import { useJobDescriptionStore } from '../../store/jobDescriptionStore'
import { useTemplateStore } from '../../store/templateStore'
import { useWorkspaceDepartmentStore } from '../../store/workspaceDepartmentStore'
import { mergeDepartments, findDepartment, departmentLabel, type DepartmentLike } from '../../lib/departments'
import { SalaryBandEditor, type SalaryBandChange } from './SalaryBandEditor'
import { useDialog } from '../../components/ui/useDialog'
import { AIJDDraft } from '../jd/AIJDDraft'
import { usePlanLimits } from '../../hooks/usePlanLimits'
import { LockedFeatureCard, PlanBadge, FeatureUpgradeModal } from '../../components/ui/FeatureLock'
import { CommentsTab } from '../comments/CommentsTab'

type PanelTab = 'overview' | 'responsibilities' | 'requirements' | 'comments'

const STATUS_COLOUR: Record<RoleStatus, string> = {
  draft:       'var(--muted)',
  'in-review': 'var(--purple)',
  approved:    'var(--brand)',
  published:   'var(--success)',
  hired:       'var(--success)',
}

const STATUS_LABEL: Record<RoleStatus, string> = {
  draft:       'Draft',
  'in-review': 'In Review',
  approved:    'Approved',
  published:   'Published',
  hired:       'Hired',
}

// TipTap is large and only needed once a job description is open, so the editor is a separate download (R-24).
const JDEditor = lazy(() => import('../jd/JDEditor').then(m => ({ default: m.JDEditor })))

export function JDPanel({ node, allNodes = [], onClose, onEditNode, onAddReport, chartId, initialTab, commentCount = 0, onCommentsChanged, departments: chartDepartments = [] }: {
  node: OrgNode | null
  /** The chart's own departments (R-47). A role on a template chart points at these, not at the workspace's. */
  departments?: DepartmentLike[]
  allNodes?: OrgNode[]
  onClose: () => void
  onEditNode?: (node: OrgNode) => void
  /** Add a role that reports to this one (R-64). Left out on a read-only canvas. */
  onAddReport?: (node: OrgNode) => void
  /** The chart this role is on. The Comments tab only exists when it is known (roadmap 5). */
  chartId?: string
  /** Open on this tab (a comment email links straight to the discussion). */
  initialTab?: 'comments'
  /** Open comment threads on this role, shown on the tab. */
  commentCount?: number
  /** Called after a comment was added, resolved, edited or deleted, so the canvas badges can refresh. */
  onCommentsChanged?: () => void
}) {
  const [tab,              setTab]              = useState<PanelTab>(initialTab ?? 'overview')
  const [draftVersion,     setDraftVersion]     = useState(0)
  const [showTemplatePick, setShowTemplatePick] = useState(false)

  const { departments: wsDepts } = useWorkspaceDepartmentStore()
  // The chart's own departments first (R-47): a template chart's roles point at those, not at the workspace's.
  const dept = node ? findDepartment(mergeDepartments(chartDepartments, wsDepts), node.departmentId) : undefined
  const perm = usePermission()
  // Over the chart limit after a downgrade, chart content (JDs included) is view-only (roadmap 1.6).
  const { frozen } = useChartLimit()
  const canEdit = perm.canEdit && !frozen
  const canAdmin = perm.canAdmin && !frozen
  const { hasFeature } = usePlanLimits()
  // Free plan: job descriptions are read-only and approvals are locked (server enforces both).
  const jdLocked       = !hasFeature('jd-editor')
  const approvalLocked = !hasFeature('approval-workflow')
  const [showApprovalUpgrade, setShowApprovalUpgrade] = useState(false)

  const initJD    = useJobDescriptionStore(s => s.initJD)
  const updateJD  = useJobDescriptionStore(s => s.updateJD)
  const setStatus = useJobDescriptionStore(s => s.setStatus)
  const jd        = useJobDescriptionStore(s => node ? s.jobDescriptions[node.id] : undefined)
  const loadFailed = useJobDescriptionStore(s => node ? !!s.loadErrors[node.id] : false)

  const templateMap = useTemplateStore(s => s.templates)
  const templates   = Object.values(templateMap)

  useEffect(() => {
    if (node) { initJD(node.id); setDraftVersion(0); setShowTemplatePick(false) }
  }, [node?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const isVisible = !!node

  const handleDraftComplete = (responsibilities: string, requirements: string) => {
    if (!node) return
    updateJD(node.id, { responsibilities, requirements })
    setDraftVersion(v => v + 1)
  }

  const handleApplyTemplate = (resp: string, req: string) => {
    if (!node) return
    updateJD(node.id, { responsibilities: resp, requirements: req })
    setDraftVersion(v => v + 1)
    setShowTemplatePick(false)
  }

  const currentContent = jd && tab === 'responsibilities' ? jd.responsibilities : jd?.requirements ?? ''

  // A slide-out beside the canvas, so not modal (people keep using the canvas): focus moves in when a role opens, Escape closes it
  // while focus is inside, and focus goes back to where it was (R-32). Off-screen it is `inert`, so Tab cannot reach its buttons.
  const { ref: dialogRef, tabIndex: dialogTabIndex } = useDialog<HTMLDivElement>({ active: !!node, onClose, modal: false })

  return (
    <div
      ref={dialogRef}
      tabIndex={dialogTabIndex}
      role="dialog"
      aria-label={node ? `Job description: ${node.title}` : 'Job description'}
      aria-hidden={node ? undefined : true}
      inert={!node}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
      style={{
        position: 'absolute', top: 0, right: 0, bottom: 0,
        width: `min(${ROLE_PANEL_WIDTH}px, 100vw)`,
        background: 'var(--surface)',
        borderLeft: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column',
        transform: isVisible ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform .25s cubic-bezier(.4,0,.2,1)',
        zIndex: 30,
        boxShadow: isVisible ? 'var(--shadow)' : 'none',
        outline: 'none',
      }}>
      {node && (
        <>
          {/* Header */}
          <div style={{ padding: '20px 20px 0', flexShrink: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
              <div style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
                <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', lineHeight: 1.4, marginBottom: 6 }}>{node.title}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {jd && (
                    <span style={{
                      fontSize: 10, fontWeight: 700,
                      color: STATUS_COLOUR[jd.status],
                      background: `${STATUS_COLOUR[jd.status]}20`,
                      padding: '2px 8px', borderRadius: 20,
                      textTransform: 'uppercase', letterSpacing: '.5px',
                    }}>
                      {STATUS_LABEL[jd.status]}
                    </span>
                  )}
                  {dept && (
                    <span style={{ fontSize: 11, color: dept.colour, background: `${dept.colour}18`, padding: '2px 8px', borderRadius: 20, fontWeight: 600 }}>
                      {dept.name}
                    </span>
                  )}
                </div>
              </div>
              <button aria-label="Close" onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted)', padding: 4 }}>
                <X size={16} />
              </button>
            </div>

            {/* Person info */}
            {node.status === 'active' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: 'var(--raised)', borderRadius: 10, marginBottom: 14 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: dept?.colour ?? 'var(--brand)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0,
                }}>
                  {node.name.split(' ').map(w => w[0]).slice(0, 2).join('')}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{node.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 1 }}>{sentence(node.employmentType)}</div>
                </div>
              </div>
            )}

            {/* Meta */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 16 }}>
              {[
                { Icon: Briefcase, label: node.title },
                // Only a location someone entered (R-65): it used to claim "Remote / Hybrid" for every role without one.
                ...(node.location ? [{ Icon: MapPin, label: node.location }] : []),
                { Icon: Clock,     label: node.startDate ? `Started ${node.startDate}` : node.status === 'planned' ? 'Hiring soon' : 'Active' },
              ].map(({ Icon, label }) => (
                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
                  <Icon size={12} color="var(--dim)" /> {label}
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginLeft: -20, paddingLeft: 20, marginRight: -20, overflowX: 'auto' }}>
              {(['overview', 'responsibilities', 'requirements', ...(chartId ? ['comments'] : [])] as PanelTab[]).map(t => (
                <button key={t} onClick={(e) => { e.stopPropagation(); setTab(t); setShowTemplatePick(false) }} style={{
                  // The four tabs share the width so none is cut off in the 380 px panel (R-65); the row still scrolls if it must.
                  padding: '8px 4px', background: 'transparent', border: 'none', whiteSpace: 'nowrap', flex: '1 0 auto',
                  borderBottom: `2px solid ${tab === t ? 'var(--brand)' : 'transparent'}`,
                  color: tab === t ? 'var(--brand)' : 'var(--muted)',
                  fontSize: 12, fontWeight: tab === t ? 600 : 400,
                  cursor: 'pointer', marginBottom: -1, transition: 'all .15s',
                }}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}{t === 'comments' && commentCount > 0 ? ` (${commentCount})` : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Tab content */}
          <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }} onWheel={e => e.stopPropagation()}>
            {tab === 'comments' && chartId && <CommentsTab key={node.id} chartId={chartId} nodeId={node.id} onChanged={onCommentsChanged} />}

            {tab === 'overview' && <OverviewTab node={node} dept={dept} allNodes={allNodes} jd={jd} canAdmin={canAdmin && !jdLocked} onUpdateJD={updateJD} />}

            {(tab === 'responsibilities' || tab === 'requirements') && jd && jdLocked && (
              <>
                <LockedFeatureCard feature="jd-editor">
                  <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.6, margin: '6px 0 0' }}>
                    Starter also adds AI drafting and approval workflows for job descriptions.
                  </p>
                </LockedFeatureCard>
                {/* Anything written before a downgrade stays readable. */}
                {(tab === 'responsibilities' ? jd.responsibilities : jd.requirements) && (
                  <JDContentTab
                    key={`${node.id}-${tab}-locked`}
                    content={tab === 'responsibilities' ? jd.responsibilities : jd.requirements}
                    onSave={() => {}}
                    editable={false}
                    placeholder=""
                    jd={jd}
                  />
                )}
              </>
            )}

            {(tab === 'responsibilities' || tab === 'requirements') && jd && !jdLocked && (
              <>
                {/* AI draft button */}
                {canEdit && (
                  <AIJDDraft
                    node={node}
                    jd={jd}
                    deptName={departmentLabel(dept, node.departmentId)}
                    onDraftComplete={handleDraftComplete}
                  />
                )}

                {/* Apply template link — shown when current section is empty */}
                {canEdit && !currentContent && !showTemplatePick && (
                  <button
                    onClick={() => setShowTemplatePick(true)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      fontSize: 12, color: 'var(--muted)', background: 'transparent',
                      border: 'none', cursor: 'pointer', padding: '0 0 12px',
                    }}
                  >
                    <FileText size={12} />
                    Apply a template
                  </button>
                )}

                {/* Template picker */}
                {showTemplatePick && (
                  <TemplatePicker
                    templates={templates}
                    onApply={handleApplyTemplate}
                    onClose={() => setShowTemplatePick(false)}
                  />
                )}

                {/* D-7 (R-68): an editor is told before they type that changing an approved JD sends it back to review */}
                {canEdit && jdEditSendsBackToReview(jd.status, canAdmin) && (
                  <p data-testid="approved-jd-notice" role="note" style={{ fontSize: 12, color: 'var(--warn)', background: 'var(--warn-bg)', borderRadius: 8, padding: '8px 10px', margin: '0 0 10px' }}>
                    {APPROVED_JD_NOTICE}
                  </p>
                )}

                {/* Editor */}
                {tab === 'responsibilities' && (
                  <JDContentTab
                    key={`${node.id}-resp-${draftVersion}`}
                    content={jd.responsibilities}
                    onSave={html => updateJD(node.id, { responsibilities: html })}
                    editable={canEdit}
                    placeholder="Outline the key responsibilities of this role…"
                    jd={jd}
                  />
                )}
                {tab === 'requirements' && (
                  <JDContentTab
                    key={`${node.id}-req-${draftVersion}`}
                    content={jd.requirements}
                    onSave={html => updateJD(node.id, { requirements: html })}
                    editable={canEdit}
                    placeholder="List the qualifications and experience required…"
                    jd={jd}
                  />
                )}
              </>
            )}

            {(tab === 'responsibilities' || tab === 'requirements') && !jd && !loadFailed && (
              <div style={{ textAlign: 'center', paddingTop: 40, color: 'var(--dim)', fontSize: 13 }}>
                Loading…
              </div>
            )}

            {(tab === 'responsibilities' || tab === 'requirements') && !jd && loadFailed && (
              <div role="alert" data-testid="jd-load-error" style={{ textAlign: 'center', paddingTop: 32, color: 'var(--muted)', fontSize: 13, lineHeight: 1.6 }}>
                Couldn't load this job description. It stays closed so a blank page can't replace the saved text.
                <div style={{ marginTop: 12 }}>
                  <button
                    onClick={() => { if (node) void initJD(node.id) }}
                    style={{ padding: '7px 16px', background: 'var(--brand-fill)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
          </div>

          <FeatureUpgradeModal feature="approval-workflow" isOpen={showApprovalUpgrade} onClose={() => setShowApprovalUpgrade(false)} />

          {/* Footer */}
          {(canEdit || canAdmin) && (
            <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0 }}>
              {canEdit && (
                <button
                  onClick={(e) => { e.stopPropagation(); onEditNode?.(node) }}
                  style={{ flex: '1 1 auto', padding: '8px 12px', background: 'var(--raised)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--muted)', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  Edit role
                </button>
              )}
              {canEdit && onAddReport && (
                <button
                  onClick={(e) => { e.stopPropagation(); onAddReport(node) }}
                  style={{ flex: '1 1 auto', padding: '8px 12px', background: 'var(--brand-bg)', border: '1px solid var(--brand)', borderRadius: 8, color: 'var(--brand)', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  Add direct report
                </button>
              )}
              {jd && canEdit && (jdLocked || approvalLocked) && (
                <button
                  onClick={(e) => { e.stopPropagation(); setShowApprovalUpgrade(true) }}
                  style={{ flex: '1 1 auto', padding: '8px 12px', background: 'var(--raised)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--muted)', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, whiteSpace: 'nowrap' }}
                >
                  Submit for review <PlanBadge feature="approval-workflow" />
                </button>
              )}
              {jd && !jdLocked && !approvalLocked && (
                <StatusAction
                  status={jd.status}
                  canEdit={canEdit}
                  canAdmin={canAdmin}
                  onStatusChange={s => setStatus(node.id, s)}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function TemplatePicker({ templates, onApply, onClose }: {
  templates: import('../../store/templateStore').Template[]
  onApply: (resp: string, req: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const filtered = templates.filter(t =>
    t.title.toLowerCase().includes(query.toLowerCase()) ||
    t.department.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div style={{
      marginBottom: 12,
      border: '1px solid var(--border)', borderRadius: 10,
      background: 'var(--raised)', overflow: 'hidden',
    }}>
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Search size={12} color="var(--dim)" />
        <input
          autoFocus
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search templates…"
          style={{
            flex: 1, background: 'transparent', border: 'none',
            color: 'var(--text)', fontSize: 12, outline: 'none',
            fontFamily: 'inherit',
          }}
        />
        <button aria-label="Close template list" onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--dim)', display: 'flex', padding: 0 }}>
          <X size={12} />
        </button>
      </div>
      <div style={{ maxHeight: 180, overflow: 'auto' }} onWheel={e => e.stopPropagation()}>
        {filtered.length === 0 ? (
          <div style={{ padding: '16px 12px', textAlign: 'center', fontSize: 12, color: 'var(--dim)' }}>No templates found</div>
        ) : filtered.map(t => (
          <button
            key={t.id}
            onClick={() => onApply(t.responsibilities, t.requirements)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 12px', background: 'transparent', border: 'none',
              borderBottom: '1px solid var(--border)', cursor: 'pointer',
              textAlign: 'left',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <FileText size={13} color="var(--dim)" />
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{t.title}</div>
              <div style={{ fontSize: 11, color: 'var(--dim)' }}>{t.department}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

function JDContentTab({ content, onSave, editable, placeholder, jd }: {
  content: string
  onSave: (html: string) => void
  editable: boolean
  placeholder: string
  jd: JobDescription
}) {
  const colour = STATUS_COLOUR[jd.status]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{
          fontSize: 10, fontWeight: 700, color: colour,
          background: `${colour}20`,
          padding: '2px 8px', borderRadius: 20,
          textTransform: 'uppercase', letterSpacing: '.5px',
        }}>
          {STATUS_LABEL[jd.status]}
        </span>
        <span style={{ fontSize: 10, color: 'var(--dim)' }}>v{jd.version}</span>
        {jd.updatedAt && (
          <span style={{ fontSize: 10, color: 'var(--dim)' }}>
            · {new Date(jd.updatedAt).toLocaleDateString()}
          </span>
        )}
      </div>
      <Suspense fallback={<div style={{ padding: 16, fontSize: 12, color: 'var(--muted)' }}>Loading editor…</div>}>
        <JDEditor
          content={content}
          onSave={onSave}
          editable={editable}
          placeholder={placeholder}
        />
      </Suspense>
    </div>
  )
}

function StatusAction({ status, canEdit, canAdmin, onStatusChange }: {
  status: RoleStatus
  canEdit: boolean
  canAdmin: boolean
  onStatusChange: (s: RoleStatus) => void
}) {
  if (status === 'draft' && canEdit) {
    return (
      <button
        onClick={(e) => { e.stopPropagation(); onStatusChange('in-review') }}
        style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--grad-purple)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
      >
        Submit for review
      </button>
    )
  }
  if (status === 'in-review') {
    if (canAdmin) {
      return (
        <div style={{ display: 'flex', gap: 6, flex: '1 1 100%' }}>
          <button
            onClick={(e) => { e.stopPropagation(); onStatusChange('draft') }}
            style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--raised)', border: '1px solid var(--danger)', borderRadius: 8, color: 'var(--danger)', fontSize: 12, cursor: 'pointer' }}
          >
            Changes
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onStatusChange('approved') }}
            style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--grad-brand)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            Approve
          </button>
        </div>
      )
    }
    return (
      <span style={{ flex: 1, textAlign: 'center', fontSize: 12, color: 'var(--dim)', padding: '8px' }}>
        Awaiting review
      </span>
    )
  }
  if (status === 'approved' && canAdmin) {
    return (
      <button
        onClick={(e) => { e.stopPropagation(); onStatusChange('published') }}
        style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--grad-success)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
      >
        Publish
      </button>
    )
  }
  if (status === 'published') {
    if (canAdmin) {
      return (
        <button
          onClick={(e) => { e.stopPropagation(); onStatusChange('hired') }}
          style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--grad-success)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
        >
          Mark as hired
        </button>
      )
    }
    if (canEdit) {
      return (
        <button
          onClick={() => onStatusChange('draft')}
          style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--raised)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}
        >
          New revision
        </button>
      )
    }
  }
  if (status === 'hired' && canAdmin) {
    return (
      <button
        onClick={() => onStatusChange('draft')}
        style={{ flex: '1 1 auto', whiteSpace: 'nowrap', padding: '8px 12px', background: 'var(--raised)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--muted)', fontSize: 13, cursor: 'pointer' }}
      >
        Reopen role
      </button>
    )
  }
  return null
}

const ROLE_TYPE_LABEL: Record<string, string> = {
  'existing':      'Existing',
  'new-headcount': 'New Headcount',
  'backfill':      'Backfill',
  'contractor':    'Contractor',
  'tbd':           'TBD',
}


/** "full-time" → "Full-time": values read as words, without title-casing names and departments (R-65). */
const sentence = (v: string) => (v ? v.charAt(0).toUpperCase() + v.slice(1) : v)

function OverviewTab({ node, dept, allNodes, jd, canAdmin, onUpdateJD }: {
  node: OrgNode
  dept: { name: string; colour: string } | null | undefined
  allNodes: OrgNode[]
  jd: JobDescription | undefined
  canAdmin: boolean
  onUpdateJD: (nodeId: string, updates: SalaryBandChange) => void
}) {
  const manager = node.managerId ? allNodes.find(n => n.id === node.managerId) : null
  const fields = [
    { label: 'Employment type', value: sentence(node.employmentType) },
    { label: 'Status',          value: sentence(node.status) },
    { label: 'Role type',       value: ROLE_TYPE_LABEL[node.roleType ?? 'existing'] },
    { label: 'Department',      value: departmentLabel(dept, node.departmentId) },
    { label: 'Reports to',      value: manager ? `${manager.name} · ${manager.title}` : 'Nobody (top of the chart)' },
  ]

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {fields.map(({ label, value }) => (
          <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '.5px' }}>{label}</span>
            <span style={{ fontSize: 13, color: 'var(--text)' }}>{value}</span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 20, padding: '14px', background: 'var(--raised)', borderRadius: 10, border: '1px solid var(--border)' }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 10 }}>Salary band</div>
        {canAdmin ? (
          <SalaryBandEditor
            key={`${node.id}:${jd?.salaryBandMin ?? ''}:${jd?.salaryBandMax ?? ''}`}
            min={jd?.salaryBandMin}
            max={jd?.salaryBandMax}
            currency={jd?.salaryCurrency}
            onChange={changes => onUpdateJD(node.id, changes)}
          />
        ) : (
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>Admin access required to view compensation data.</div>
        )}
      </div>
    </div>
  )
}
