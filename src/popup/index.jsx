import React from 'react'
import ReactDOM from 'react-dom/client'
import { Popup, isTabView } from './Popup'
import './index.css'

if (isTabView()) {
  document.documentElement.classList.add('tab-view')
  document.title = 'Read Later'
}

ReactDOM.createRoot(document.getElementById('app')).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>,
)
