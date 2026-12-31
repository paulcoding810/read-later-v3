import { useState } from 'react'
import { messages } from '../background/message'
import { Button } from '../components/ui/Button'

export default function GroupEditor({ groups, setGroups, goBack }) {
  const [json, setJson] = useState(JSON.stringify(groups, null, 2))
  const [error, setError] = useState(null)

  const handleSave = async () => {
    try {
      const parsed = JSON.parse(json)
      const response = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: messages.SAVE_GROUPS, groups: parsed }, resolve)
      })

      if (!response?.success) {
        throw new Error(response?.error ?? chrome.runtime.lastError?.message ?? 'No response')
      }

      setGroups(response.groups)
      goBack()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 p-2">
      <p className="text-fg-subtle text-xs">
        Every group as JSON. Saving replaces all groups with what is here.
      </p>
      {error && (
        <p className="rounded-control bg-danger-soft text-danger px-2 py-1.5 text-xs">{error}</p>
      )}
      <textarea
        value={json}
        spellCheck={false}
        onChange={(e) => setJson(e.target.value)}
        className="rounded-control border-line-strong bg-surface-sunken text-fg focus:border-accent h-[400px] w-full resize-none border p-2 font-mono text-xs outline-none"
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={goBack}>
          Cancel
        </Button>
        <Button variant="primary" onClick={handleSave}>
          Save
        </Button>
      </div>
    </div>
  )
}
