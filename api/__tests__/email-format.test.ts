import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { htmlToText, sendWorkspaceInvite, sendCommentNotification } from '../_lib/email'

function lastMessage(outbox: string) {
  const lines = readFileSync(outbox, 'utf8').trim().split('\n')
  return JSON.parse(lines[lines.length - 1])
}

describe('email format', () => {
  let outbox: string
  beforeEach(() => {
    outbox = join(mkdtempSync(join(tmpdir(), 'mail-')), 'outbox.jsonl')
    vi.stubEnv('RESEND_API_KEY', '')
    vi.stubEnv('E2E_EMAIL_OUTBOX', outbox)
    vi.stubEnv('APP_URL', 'https://orgsmith.app')
    vi.stubEnv('EMAIL_REPLY_TO', '')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

  it('puts the logo from the app address above the title', async () => {
    await sendWorkspaceInvite({ to: 'a@x.test', workspaceName: 'Acme', inviterName: 'Sam', inviteUrl: 'https://orgsmith.app/invite/t' })
    const { html } = lastMessage(outbox)
    expect(html).toContain('<img src="https://orgsmith.app/apple-touch-icon.png"')
    expect(html.indexOf('apple-touch-icon')).toBeLessThan(html.indexOf('<h1'))
  })

  it('leaves the image out when the app address is local', async () => {
    vi.stubEnv('APP_URL', 'http://localhost:3000')
    await sendWorkspaceInvite({ to: 'a@x.test', workspaceName: 'Acme', inviterName: 'Sam', inviteUrl: 'http://localhost:3000/invite/t' })
    const { html } = lastMessage(outbox)
    expect(html).not.toContain('<img')
    expect(html).toContain('Orgsmith</span>')
  })

  it('sends a plain-text part with the link and no markup', async () => {
    await sendWorkspaceInvite({ to: 'a@x.test', workspaceName: 'A & B <Ltd>', inviterName: 'Sam', inviteUrl: 'https://orgsmith.app/invite/t' })
    const { text } = lastMessage(outbox)
    expect(text).toMatch(/^Orgsmith\n\nYou've been invited to A & B <Ltd>/)
    expect(text).toContain('Accept invitation: https://orgsmith.app/invite/t')
    expect(text).not.toMatch(/<[a-z/]|&amp;|&lt;/)
    expect(text).not.toMatch(/\n{3}/)
  })

  it('keeps the comment text, line breaks included, in the plain-text part', async () => {
    await sendCommentNotification({
      to: 'a@x.test', reason: 'mention', authorName: 'Sam', workspaceName: 'Acme', chartName: 'Org',
      roleTitle: 'CTO', body: 'First line\nsecond <b>line</b>', url: 'https://orgsmith.app/charts/c?role=n',
    })
    const { text } = lastMessage(outbox)
    expect(text).toContain('First line\nsecond <b>line</b>')
    expect(text).toContain('Open the discussion: https://orgsmith.app/charts/c?role=n')
  })

  it('adds the reply-to address only when EMAIL_REPLY_TO is set', async () => {
    await sendWorkspaceInvite({ to: 'a@x.test', workspaceName: 'Acme', inviterName: 'Sam', inviteUrl: 'https://orgsmith.app/invite/t' })
    expect(lastMessage(outbox)).not.toHaveProperty('replyTo')
    vi.stubEnv('EMAIL_REPLY_TO', 'support@orgsmith.app')
    await sendWorkspaceInvite({ to: 'a@x.test', workspaceName: 'Acme', inviterName: 'Sam', inviteUrl: 'https://orgsmith.app/invite/t' })
    expect(lastMessage(outbox).replyTo).toBe('support@orgsmith.app')
  })

  it('writes a bare link once when it is its own label', () => {
    expect(htmlToText('<p>Go: <a href="https://x.test/a">https://x.test/a</a></p>')).toBe('Go: https://x.test/a')
    expect(htmlToText('<ul><li>one</li><li>two</li></ul>')).toBe('- one\n\n- two')
  })
})
