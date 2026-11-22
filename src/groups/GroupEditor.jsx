import { useState } from 'react'
import { messages } from '../background/message'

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
    <div className="h-full w-full py-2">
      {error && <p className="mb-1 text-red-500">{error}</p>}
      <textarea
        value={json}
        onChange={(e) => setJson(e.target.value)}
        className="h-[400px] w-full resize-none rounded-sm border p-2 font-mono text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
      />
      <div className="mt-2 flex flex-row justify-between">
        <button onClick={goBack} className="rounded-sm bg-red-500 p-2 text-white hover:bg-red-600">
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="rounded-sm bg-blue-500 p-2 text-white hover:bg-blue-600"
        >
          Save
        </button>
      </div>
    </div>
  )
}
