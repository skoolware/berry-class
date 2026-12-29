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
  // Algunas SPA reemplazan el body y se llevan el botón: se vuelve a insertar.
  if (state.container && !state.container.isConnected && document.body) {
    document.body.appendChild(state.container)
    notifyPageChange()
  }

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
        title: message.title,
        url: message.url,
        windowId: message.windowId,
      })
    }
  })
}

function removePreviousInstances() {
  document.querySelectorAll(`#${ROOT_ID}, [data-conticgo-root]`).forEach((element) => element.remove())
  document.querySelectorAll('.floating-button-container, .conticgo-button').forEach((element) => {
    if (!element.closest(`#${ROOT_ID}`)) {
      element.remove()
    }
  })
}

function mountApp() {
  const container = document.createElement('div')
  container.id = ROOT_ID
  container.dataset.conticgoRoot = 'true'
  state.container = container
  document.body.appendChild(container)
  createApp(App).mount(container)
}

removePreviousInstances()
mountApp()

if (!state.listenersStarted) {
  state.listenersStarted = true
  watchPageChanges()
  watchTabMessages()
}

notifyPageChange()
