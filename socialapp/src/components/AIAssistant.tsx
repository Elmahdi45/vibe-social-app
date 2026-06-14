import { useState } from 'react'
import { Sparkles, X, RefreshCw, Check, ChevronDown } from 'lucide-react'
import { getToken } from '../api'
import './AIAssistant.css'

interface Props {
  currentText: string
  onApply: (text: string) => void
}

const TONES = [
  { key: 'casual',        label: 'Casual',        emoji: '😊' },
  { key: 'professional',  label: 'Professional',  emoji: '💼' },
  { key: 'funny',         label: 'Funny',         emoji: '😂' },
  { key: 'inspirational', label: 'Inspirational', emoji: '🔥' },
]

const ACTIONS = [
  { key: 'improve',  label: 'Improve my post',  desc: 'Makes your text more engaging'   },
  { key: 'caption',  label: 'Write a caption',  desc: 'Generate from a topic you type'  },
  { key: 'shorter',  label: 'Make it shorter',  desc: 'Trim without losing the message' },
  { key: 'hashtags', label: 'Add hashtags',     desc: 'Suggest relevant hashtags'       },
]

async function callAI(prompt: string): Promise<string> {
  const token = getToken()
  const res = await fetch('http://localhost:5000/api/ai/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'AI request failed')
  return data.result
}

export default function AIAssistant({ currentText, onApply }: Props) {
  const [open, setOpen] = useState(false)
  const [tone, setTone] = useState('casual')
  const [action, setAction] = useState('improve')
  const [topic, setTopic] = useState('')
  const [result, setResult] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showTones, setShowTones] = useState(false)

  const selectedTone = TONES.find(t => t.key === tone)!
  const selectedAction = ACTIONS.find(a => a.key === action)!

  const buildPrompt = (): string | null => {
    const toneInstruction = `Write in a ${tone} tone suitable for a social media post.`

    if (action === 'improve') {
      if (!currentText.trim()) return null
      return `You are a social media writing assistant. Improve this post to be more engaging. ${toneInstruction} Keep it under 280 characters if possible. Return ONLY the improved post text, no quotes, no explanation.\n\nOriginal: "${currentText}"`
    }
    if (action === 'caption') {
      const subject = topic.trim() || currentText.trim()
      if (!subject) return null
      return `You are a social media writing assistant. Write a captivating social media post about: "${subject}". ${toneInstruction} Keep it under 280 characters. Return ONLY the post text, no quotes, no explanation.`
    }
    if (action === 'shorter') {
      if (!currentText.trim()) return null
      return `You are a social media writing assistant. Shorten this post while keeping its core message. ${toneInstruction} Return ONLY the shortened text, no quotes, no explanation.\n\nPost: "${currentText}"`
    }
    if (action === 'hashtags') {
      const subject = currentText.trim() || topic.trim()
      if (!subject) return null
      return `You are a social media writing assistant. Suggest 5-8 relevant hashtags for this post. Return ONLY the hashtags separated by spaces, nothing else.\n\nPost: "${subject}"`
    }
    return null
  }

  const generate = async () => {
    const prompt = buildPrompt()
    if (!prompt) {
      setError(
        action === 'caption' || action === 'hashtags'
          ? 'Please type a topic or write something in the composer first.'
          : 'Please write something in the composer first.'
      )
      return
    }

    setLoading(true)
    setError('')
    setResult('')

    try {
      const text = await callAI(prompt)
      setResult(text)
    } catch (err: any) {
      setError(err.message || 'Failed to generate. Try again.')
    } finally {
      setLoading(false)
    }
  }

  const apply = () => {
    if (action === 'hashtags') {
      onApply((currentText + '\n\n' + result).trim())
    } else {
      onApply(result)
    }
    setResult('')
    setOpen(false)
  }

  if (!open) {
    return (
      <button className="ai-trigger-btn" onClick={() => setOpen(true)} type="button">
        <Sparkles size={14} />
        <span>AI Assistant</span>
      </button>
    )
  }

  return (
    <div className="ai-panel">
      {/* Header */}
      <div className="ai-panel-header">
        <div className="ai-panel-title">
          <Sparkles size={15} />
          <span>AI Post Assistant</span>
        </div>
        <button className="ai-close" type="button"
          onClick={() => { setOpen(false); setResult(''); setError('') }}>
          <X size={15} />
        </button>
      </div>

      {/* Action pills */}
      <div className="ai-actions">
        {ACTIONS.map(a => (
          <button key={a.key} type="button"
            className={`ai-action-pill ${action === a.key ? 'ai-action-pill--active' : ''}`}
            onClick={() => { setAction(a.key); setResult(''); setError('') }}>
            {a.label}
          </button>
        ))}
      </div>

      <p className="ai-action-desc">{selectedAction.desc}</p>

      {/* Topic input */}
      {(action === 'caption' || (action === 'hashtags' && !currentText.trim())) && (
        <input className="ai-topic-input" type="text"
          placeholder={action === 'caption' ? 'What do you want to post about?' : 'What is the post about?'}
          value={topic} onChange={e => setTopic(e.target.value)} />
      )}

      {/* Tone selector */}
      <div className="ai-tone-wrap">
        <button type="button" className="ai-tone-btn" onClick={() => setShowTones(s => !s)}>
          <span>{selectedTone.emoji} {selectedTone.label}</span>
          <ChevronDown size={13} style={{ transform: showTones ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
        </button>
        {showTones && (
          <div className="ai-tone-dropdown">
            {TONES.map(t => (
              <button key={t.key} type="button"
                className={`ai-tone-option ${tone === t.key ? 'ai-tone-option--active' : ''}`}
                onClick={() => { setTone(t.key); setShowTones(false) }}>
                <span>{t.emoji} {t.label}</span>
                {tone === t.key && <Check size={13} />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Generate button */}
      {!result && (
        <button type="button"
          className={`ai-generate-btn ${loading ? 'ai-generate-btn--loading' : ''}`}
          onClick={generate} disabled={loading}>
          {loading
            ? <><span className="ai-spinner" /><span>Generating...</span></>
            : <><Sparkles size={14} /><span>Generate</span></>
          }
        </button>
      )}

      {/* Error */}
      {error && <p className="ai-error">{error}</p>}

      {/* Result */}
      {result && (
        <div className="ai-result">
          <div className="ai-result-label"><Sparkles size={12} /> AI suggestion</div>
          <p className="ai-result-text">{result}</p>
          <div className="ai-result-actions">
            <button type="button" className="ai-apply-btn" onClick={apply}>
              <Check size={14} /> Use this
            </button>
            <button type="button" className="ai-regen-btn" onClick={() => { setResult(''); generate() }}>
              <RefreshCw size={14} /> Regenerate
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
