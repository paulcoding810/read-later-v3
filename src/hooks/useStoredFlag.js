import { useCallback, useEffect, useState } from 'react'

export function useStoredFlag(key) {
  const [value, setValue] = useState(false)

  useEffect(() => {
    chrome.storage.local.get(key, (stored) => setValue(stored?.[key] === true))

    const handleChange = (changes, areaName) => {
      if (areaName === 'local' && changes[key]) setValue(changes[key].newValue === true)
    }
    chrome.storage.onChanged.addListener(handleChange)
    return () => chrome.storage.onChanged.removeListener(handleChange)
  }, [key])

  const toggle = useCallback(() => {
    const next = !value
    setValue(next)
    chrome.storage.local.set({ [key]: next })
  }, [key, value])

  return [value, toggle]
}
