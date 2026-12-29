const INPUT_SELECTORS = [
  'rich-textarea .ql-editor',
  "div.ql-editor[contenteditable='true']",
  "div[contenteditable='true'][role='textbox']",
]

const MAX_WAIT_MS = 15000
const POLL_INTERVAL_MS = 300
const PENDING_PROMPT_KEY = 'pendingPrompt'
const MAX_PROMPT_AGE_MS = 2 * 60 * 1000

function findInputElement() {
  for (const selector of INPUT_SELECTORS) {
    const element = document.querySelector(selector)
    if (element) {
      return element
    }
  }

  return null
}

function insertTextIntoEditor(element, text) {
  element.focus()

  const inserted = document.execCommand('insertText', false, text)
  if (!inserted) {
    element.textContent = text
  }

  element.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

function waitForInputAndInsert(text) {
  const start = Date.now()

  return new Promise((resolve) => {
    const tryInsert = () => {
      const inputElement = findInputElement()
      if (inputElement) {
        insertTextIntoEditor(inputElement, text)
        resolve(true)
        return
      }
      if (Date.now() - start > MAX_WAIT_MS) {
        resolve(false)
        return
      }
      setTimeout(tryInsert, POLL_INTERVAL_MS)
    }
    tryInsert()
  })
}

async function insertPendingPrompt() {
  const { pendingPrompt } = await chrome.storage.local.get(PENDING_PROMPT_KEY)
  if (!pendingPrompt?.text) {
    return
  }

  const isRecent = Date.now() - pendingPrompt.createdAt < MAX_PROMPT_AGE_MS
  if (!isRecent) {
    await chrome.storage.local.remove(PENDING_PROMPT_KEY)
    return
  }

  const inserted = await waitForInputAndInsert(pendingPrompt.text)
  if (inserted) {
    await chrome.storage.local.remove(PENDING_PROMPT_KEY)
  }
}

insertPendingPrompt()
