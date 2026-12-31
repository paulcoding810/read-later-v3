import React, { useRef, useState } from 'react'
import ReactDOM from 'react-dom/client'
import '../tailwind.css'
import UploadIcon from '../assets/upload.svg?react'
import DownloadIcon from '../assets/download.svg?react'
import { messages } from '../background/message'
import { Button } from '../components/ui/Button'
import { Card, PageShell } from '../components/ui/PageShell'
import { save2Json } from '../utils/file'
import { summariseImport } from '../utils/importSummary'
import { parseImportFile } from '../utils/importFormats'

function sendImport(data) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: messages.IMPORT_DATA, data }, (response) => {
      resolve(response)
    })
  })
}

function exportJson() {
  chrome.runtime.sendMessage({ type: messages.EXPORT_DATA }, (response) => {
    if (response?.success) {
      save2Json(response.data)
    }
  })
}

function Backup() {
  const inputRef = useRef(null)
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)

  const handleFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setBusy(true)
    setStatus(null)
    try {
      const { data, ignored = 0 } = parseImportFile(file.name, await file.text())
      const response = await sendImport(data)
      if (response?.success) {
        setStatus(
          summariseImport({ ...response.result, rejected: response.result.rejected + ignored }),
        )
      } else {
        setStatus({ ok: false, message: response?.error ?? 'Import failed' })
      }
    } catch (error) {
      setStatus({ ok: false, message: error.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell current="backup.html" title="Backup & restore">
      <div className="flex flex-col gap-4">
        <Card
          title="Restore or import"
          description="Pick a JSON backup from Read Later, a Pocket export (CSV or HTML) or a bookmarks file exported from your browser. Entries are merged into what you already have — a tab whose URL is saved, or a group whose name is taken, is left untouched."
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json,text/csv,.csv,text/html,.html,.htm"
            className="hidden"
            onChange={handleFile}
          />
          <Button
            variant="primary"
            size="lg"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            <UploadIcon aria-hidden="true" className="size-4 [&_path]:fill-current" />
            {busy ? 'Importing…' : 'Choose file'}
          </Button>

          {status && (
            <p
              role="status"
              className={`rounded-control mt-4 px-3 py-2.5 text-[13px] leading-relaxed ${
                status.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'
              }`}
            >
              {status.message}
            </p>
          )}
        </Card>

        <Card
          title="Download a backup"
          description="Writes your whole reading list and every group to a JSON file, the same one this page reads back."
        >
          <Button size="lg" onClick={exportJson}>
            <DownloadIcon aria-hidden="true" className="text-accent size-4 [&_path]:fill-current" />
            Download backup
          </Button>
        </Card>
      </div>
    </PageShell>
  )
}

ReactDOM.createRoot(document.getElementById('app')).render(
  <React.StrictMode>
    <Backup />
  </React.StrictMode>,
)
