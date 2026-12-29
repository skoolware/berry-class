import { ResourcesService } from '@/services/ResourcesService'

const resourcesService = new ResourcesService()

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel()
})

chrome.runtime.onStartup?.addListener(() => {
  configureSidePanel()
})

function configureSidePanel() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => {
    console.warn('[Conticgo] No se pudo configurar el side panel:', error)
  })
}

configureSidePanel()

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'resources:find') {
    return false
  }

  resourcesService
    .find(message.id)
    .then((response) => {
      sendResponse(response.data)
    })
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error.message,
        status: error.response?.status,
        data: error.response?.data,
      })
    })

  // Mantiene abierto el canal hasta que llegue la respuesta asíncrona.
  return true
})

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const tab = await chrome.tabs.get(activeInfo.tabId)

  console.log('[Conticgo] Cambio de pestaña:', {
    activeInfo,
    tab: {
      id: tab.id,
      index: tab.index,
      windowId: tab.windowId,
      active: tab.active,
      highlighted: tab.highlighted,
      status: tab.status,
      title: tab.title,
      url: tab.url,
      pendingUrl: tab.pendingUrl,
    },
  })

  if (tab.id && /^https?:\/\//.test(tab.url ?? '')) {
    chrome.tabs
      .sendMessage(tab.id, {
        type: 'tab:activated',
        url: tab.url,
        tabId: tab.id,
        title: tab.title,
        windowId: tab.windowId,
      })
      .catch(() => {})
  }
})
