import { createApp } from 'vue'
import App from './views/App.vue'
import { contentEvents } from './events'

const CONTENT_SCRIPT_STATE_KEY = '__conticgoContentScriptState'
const ROOT_ID = 'crxjs-app'
const state = window[CONTENT_SCRIPT_STATE_KEY] ?? {
  listenersStarted: false,
  intervalId: null,
}

window[CONTENT_SCRIPT_STATE_KEY] = state

let currentUrl = window.location.href

function notifyPageChange(url = window.location.href) {
  currentUrl = url

  contentEvents.emit('page:changed', {
    url: currentUrl,
  })
}

function notifyIfUrlChanged() {
  if (window.location.href !== currentUrl) {
    notifyPageChange()
  }
}

function watchPageChanges() {
  if (state.intervalId) {
    return
  }

  window.addEventListener('popstate', notifyIfUrlChanged)
  window.addEventListener('hashchange', notifyIfUrlChanged)
  state.intervalId = window.setInterval(notifyIfUrlChanged, 500)
}

function watchTabMessages() {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'tab:activated' && message.url) {
      notifyPageChange(message.url)
      contentEvents.emit('tab:activated', {
        tabId: message.tabId,
        // ... resto de datos del mensaje
      })
    }
  })
}
