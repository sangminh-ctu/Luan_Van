function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatInline(escapedLine) {
  return escapedLine
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/`([^`\n]+?)`/g, '<code>$1</code>')
}

export function renderSafeMarkdown(markdown) {
  const escaped = escapeHtml(String(markdown || '').replace(/\r\n/g, '\n').trim())
  if (!escaped) return ''

  const lines = escaped.split('\n')
  const html = []
  let listType = null
  let paragraphLines = []

  const flushParagraph = () => {
    if (!paragraphLines.length) return
    html.push(`<p>${paragraphLines.map(formatInline).join('<br>')}</p>`)
    paragraphLines = []
  }

  const closeList = () => {
    if (!listType) return
    html.push(`</${listType}>`)
    listType = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) {
      flushParagraph()
      closeList()
      continue
    }

    const headingMatch = line.match(/^#{1,6}\s+(.+)$/)
    if (headingMatch) {
      flushParagraph()
      closeList()
      html.push(`<p class="chat-md-heading"><strong>${formatInline(headingMatch[1])}</strong></p>`)
      continue
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/)
    if (ulMatch) {
      flushParagraph()
      if (listType !== 'ul') {
        closeList()
        html.push('<ul class="chat-md-list">')
        listType = 'ul'
      }
      html.push(`<li>${formatInline(ulMatch[1])}</li>`)
      continue
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/)
    if (olMatch) {
      flushParagraph()
      if (listType !== 'ol') {
        closeList()
        html.push('<ol class="chat-md-list">')
        listType = 'ol'
      }
      html.push(`<li>${formatInline(olMatch[1])}</li>`)
      continue
    }

    closeList()
    paragraphLines.push(line)
  }

  flushParagraph()
  closeList()
  return html.join('')
}
