import { useEffect, useState } from 'react'
import BackIcon from '../assets/arrow_back.svg?react'
import EditIcon from '../assets/edit.svg?react'
import OpenInNewIcon from '../assets/open_in_new.svg?react'
import { messages } from '../background/message'
import { createTab } from '../utils/tabs'
import Group from './Group'
import GroupEditor from './GroupEditor'
import { Button, IconButton } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { PageShell } from '../components/ui/PageShell'

function openInNewTab() {
  createTab(chrome.runtime.getURL('groups.html'), true)
  setTimeout(() => {
    window.close()
  }, 250)
}

async function getGroupsDatabase() {
  return await new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type: messages.GET_GROUPS }, (response) => {
      if (response?.success) {
        resolve(response.groups)
      } else {
        reject(new Error(response?.error ?? chrome.runtime.lastError?.message ?? 'No response'))
      }
    })
  })
}

const sampleGroups = [
  {
    name: 'read later',
    urls: ['https://github.com/paulcoding810/read-later-v3'],
  },
]

export default function Groups({ setShowsGroups, darkMode }) {
  const [groups, setGroups] = useState([])
  const [editing, setEditing] = useState(false)
  const [loadError, setLoadError] = useState(null)

  function loadGroups() {
    return getGroupsDatabase()
      .then((data) => {
        setGroups(data)
        setLoadError(null)
      })
      .catch((error) => {
        // Never fall back to an empty list: saving from that state would replace the
        // real groups with whatever the editor was prefilled with.
        setLoadError(error.message)
      })
  }

  function backFromEditor() {
    loadGroups()
    setEditing(false)
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      backFromEditor()
    }
  }

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    loadGroups()
  }, [])

  const content = editing ? (
    <GroupEditor
      groups={groups}
      setGroups={(newGroups) => setGroups(newGroups)}
      goBack={backFromEditor}
    />
  ) : loadError ? (
    <EmptyState title="Could not read your groups">
      <span>{loadError}</span>
      <Button size="sm" variant="ghost" onClick={loadGroups}>
        Try again
      </Button>
    </EmptyState>
  ) : groups.length === 0 ? (
    <div className="text-fg-subtle flex flex-col gap-2 p-3 text-xs">
      <span>No groups yet. Add tabs to one from the menu, or use Edit with JSON like:</span>
      <pre className="rounded-control bg-surface-sunken text-fg-muted max-h-56 overflow-auto p-3 leading-relaxed">
        {JSON.stringify(sampleGroups, null, 2)}
      </pre>
    </div>
  ) : (
    <div>
      {groups.map(({ name, urls }) => (
        <Group
          key={name}
          {...{ name, urls }}
          onChanged={loadGroups}
          defaultOpen={!setShowsGroups}
        />
      ))}
    </div>
  )

  const editButton = !editing && !loadError && (
    <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
      <EditIcon className="size-3.5 [&_path]:fill-current" />
      Edit
    </Button>
  )

  if (!setShowsGroups) {
    return (
      <PageShell current="groups.html" title="Groups" actions={editButton}>
        <div className="rounded-panel border-line bg-surface overflow-hidden border">{content}</div>
      </PageShell>
    )
  }

  return (
    <div className="bg-surface text-fg min-h-96">
      <div className="border-line bg-surface sticky top-0 z-10 flex h-[52px] items-center gap-1 border-b px-2">
        <IconButton title="Back" onClick={() => setShowsGroups(false)}>
          <BackIcon className="size-4 [&_path]:fill-current" />
        </IconButton>
        <span className="text-sm font-semibold">Groups</span>
        <div className="flex-1" />
        {editButton}
        <IconButton title="Open in a tab" onClick={openInNewTab}>
          <OpenInNewIcon className="size-4 [&_path]:fill-current" />
        </IconButton>
      </div>
      {content}
    </div>
  )
}
