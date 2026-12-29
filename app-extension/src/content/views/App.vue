<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import axios from 'axios'
import { getGoogleResourceType } from '@/utils/googleResources'
import { contentEvents } from '../events'

const YOUTUBE_LINKS_STORAGE_KEY = 'youtube_links'
const DRIVE_CANDIDATE_MAX_AGE_MS = 5 * 60 * 1000
const DEFAULT_DRIVE_TITLE = 'PDF de Google Drive'
const OWN_UI_SELECTOR = '#crxjs-app, [data-conticgo-root]'

const buttonVisible = ref(false)
const existsUrl = ref(false)
const drivePreviewResource = ref(null)
const lastDriveCandidate = ref(null)
const videoRect = ref(null)

const buttonStyle = computed(() =>
  videoRect.value
    ? {
        top: `${Math.max(12, videoRect.value.top + 12)}px`,
        right: `${Math.max(12, window.innerWidth - videoRect.value.right + 12)}px`,
        bottom: 'auto',
      }
    : {},
)

const buttonClass = computed(() => ({
  'floating-button-container--video': Boolean(videoRect.value),
}))

function findResource(id) {
  return chrome.runtime.sendMessage({
    type: 'resources:find',
    id,
  })
}

// --- Tipos de URL ---

function isYoutubeUrl(url) {
  try {
    const { hostname, pathname, searchParams } = new URL(url)
    const isYoutubeHost = hostname === 'youtube.com' || hostname.endsWith('.youtube.com')

    if (hostname === 'youtu.be') {
      return pathname.length > 1
    }

    return Boolean(
      isYoutubeHost &&
        ((pathname === '/watch' && searchParams.get('v')) ||
          pathname.startsWith('/shorts/') ||
          pathname.startsWith('/embed/') ||
          pathname.startsWith('/live/')),
    )
  } catch {
    return false
  }
}

function isPdfUrl(url) {
  try {
    const { pathname } = new URL(url)
    return pathname.toLowerCase().endsWith('.pdf')
  } catch {
    return false
  }
}

function isDriveResourceUrl(url) {
  try {
    const { hostname, pathname, searchParams } = new URL(url)
    if (hostname !== 'drive.google.com') {
      return false
    }

    return (
      pathname.startsWith('/file/d/') ||
      pathname === '/open' ||
      pathname === '/uc' ||
      Boolean(searchParams.get('id'))
    )
  } catch {
    return false
  }
}

function isDriveUrl(url) {
  try {
    return new URL(url).hostname === 'drive.google.com'
  } catch {
    return false
  }
}

function isDriveFileUrl(url) {
  try {
    const { hostname, pathname } = new URL(url)
    return hostname === 'drive.google.com' && pathname.startsWith('/file/d/')
  } catch {
    return false
  }
}

function getDriveFileId(url) {
  try {
    const { pathname, searchParams } = new URL(url)

    const fileMatch = pathname.match(/\/file\/d\/([^/]+)/)
    if (fileMatch?.[1]) {
      return fileMatch[1]
    }

    const genericMatch = pathname.match(/\/d\/([^/]+)/)
    if (genericMatch?.[1]) {
      return genericMatch[1]
    }

    return searchParams.get('id') || searchParams.get('srcid') || searchParams.get('docid')
  } catch {
    return null
  }
}

function isGoogleViewerUrl(url) {
  try {
    const { hostname, pathname, searchParams } = new URL(url)
    if (hostname !== 'docs.google.com') {
      return false
    }

    return (
      pathname === '/viewer' ||
      pathname === '/gview' ||
      pathname.startsWith('/viewerng/') ||
      Boolean(searchParams.get('url'))
    )
  } catch {
    return false
  }
}

function isGoogleResourceUrl(url) {
  return Boolean(getGoogleResourceType(url))
}

function isPdfResourceUrl(url) {
  return isPdfUrl(url) || isGoogleViewerUrl(url)
}

function isKolibriUrl() {
  const query = document.location.hash.split('?')
  if (query.length > 0 && query[0].startsWith('#/topics/c/')) {
    return Boolean(query[0].replace('#/topics/c/', ''))
  }

  return false
}

// --- Detección de PDF en Google Drive ---

function getElementText(element) {
  return [
    element?.getAttribute?.('aria-label') ?? '',
    element?.getAttribute?.('title') ?? '',
    element?.textContent ?? '',
  ]
    .filter(Boolean)
    .join('\n')
}

function getPageText(root = document) {
  const ogTitle = document.querySelector('meta[property="og:title"]')?.content ?? ''
  const ogDescription = document.querySelector('meta[property="og:description"]')?.content ?? ''
  const pageTitle = document.title ?? ''
  const bodyText = root?.innerText ?? document.body?.innerText ?? ''
  const labels = Array.from(root?.querySelectorAll?.('[aria-label], [title]') ?? [])
    .slice(0, 300)
    .map((element) => getElementText(element))
    .join('\n')

  return [pageTitle, ogTitle, ogDescription, labels, bodyText.slice(0, 5000)]
    .filter(Boolean)
    .join('\n')
    .toLowerCase()
}

function mentionsPdf(root = document) {
  const text = getPageText(root)
  if (!text) {
    return false
  }

  return (
    text.includes('.pdf') ||
    text.includes('pdf document') ||
    text.includes('application/pdf') ||
    text.includes('documento pdf') ||
    text.includes('archivo pdf')
  )
}

function isLargeVisibleElement(element) {
  if (!element || element.closest?.(OWN_UI_SELECTOR)) {
    return false
  }

  const style = window.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false
  }

  const rect = element.getBoundingClientRect()
  const minWidth = Math.min(360, window.innerWidth * 0.35)
  const minHeight = Math.min(260, window.innerHeight * 0.35)
  const isInViewport =
    rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight

  return rect.width >= minWidth && rect.height >= minHeight && isInViewport
}

function isOverlayElement(element) {
  if (!element || element.closest?.(OWN_UI_SELECTOR)) {
    return false
  }

  const style = window.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false
  }

  const rect = element.getBoundingClientRect()
  const coversScreen =
    rect.width >= window.innerWidth * 0.55 &&
    rect.height >= window.innerHeight * 0.55 &&
    rect.right > window.innerWidth * 0.45 &&
    rect.bottom > window.innerHeight * 0.45
  const isLayered =
    ['fixed', 'absolute', 'sticky'].includes(style.position) || Number(style.zIndex) >= 10

  return coversScreen && isLayered
}

function getPreviewCandidates() {
  const viewers = Array.from(
    document.querySelectorAll(
      [
        'iframe[src*="/file/d/"]',
        'iframe[src*="/d/"]',
        'iframe[src*="srcid="]',
        'iframe[src*="docid="]',
        'iframe[src*="drive.google.com"][src*="preview"]',
        'iframe[src*="docs.google.com"]',
        'embed[type="application/pdf"]',
        'object[type="application/pdf"]',
      ].join(','),
    ),
  ).filter(isLargeVisibleElement)

  return viewers.length ? viewers : Array.from(document.body?.children ?? []).filter(isOverlayElement)
}

function getPreviewElement() {
  const candidates = getPreviewCandidates()
  return candidates.length ? candidates[0] : null
}

function getPreviewContainer() {
  const preview = getPreviewElement()
  if (!preview) {
    return null
  }

  return (
    preview.closest(
      '[role="dialog"], [aria-modal="true"], [aria-label*="Preview" i], [aria-label*="Vista previa" i]',
    ) ?? preview
  )
}

function isDrivePreviewOpen() {
  return isDriveFileUrl(getCurrentUrl()) ? true : Boolean(getPreviewContainer())
}

function getDrivePdfTitle() {
  const container = getPreviewContainer()
  const candidates = [
    getRecentDriveCandidate()?.title ?? '',
    container?.getAttribute?.('aria-label') ?? '',
    container?.getAttribute?.('title') ?? '',
    ...Array.from(container?.querySelectorAll?.('[aria-label], [title]') ?? [])
      .map((element) => getElementText(element))
      .filter((text) => text.toLowerCase().includes('.pdf')),
    document.querySelector('meta[property="og:title"]')?.content ?? '',
    document.title ?? '',
  ]

  return (
    candidates
      .map((text) => text.replace(/\s+-\s+Google Drive$/i, '').trim())
      .find((text) => text && text.toLowerCase().includes('.pdf')) || DEFAULT_DRIVE_TITLE
  )
}

function getPdfTitleFromElement(element) {
  if (!element) {
    return ''
  }

  const candidates = [
    element.getAttribute?.('aria-label') ?? '',
    element.getAttribute?.('title') ?? '',
    element.textContent ?? '',
    ...Array.from(element.querySelectorAll?.('[aria-label], [title]') ?? []).map((child) =>
      getElementText(child),
    ),
  ]

  return (
    candidates
      .map((text) => text.replace(/\s+/g, ' ').trim())
      .find((text) => text.toLowerCase().includes('.pdf')) ?? ''
  )
}

function getFileIdFromAttributes(element) {
  if (!element) {
    return null
  }

  const values = [
    element.href,
    element.src,
    element.data,
    element.getAttribute?.('href'),
    element.getAttribute?.('src'),
    element.getAttribute?.('data'),
    element.getAttribute?.('data-id'),
    element.getAttribute?.('data-file-id'),
    element.getAttribute?.('data-target-id'),
  ].filter(Boolean)

  for (const value of values) {
    const fileId = getDriveFileId(value)
    if (fileId && /^[\w-]{20,}$/.test(fileId)) {
      return fileId
    }

    if (/^[\w-]{20,}$/.test(value)) {
      return value
    }
  }

  return null
}

function getFileIdFromTree(root) {
  if (!root) {
    return null
  }

  const elements = [
    root,
    ...Array.from(
      root.querySelectorAll?.(
        'a[href], iframe[src], embed[src], object[data], [data-id], [data-file-id], [data-target-id]',
      ) ?? [],
    ),
  ]

  for (const element of elements) {
    const fileId = getFileIdFromAttributes(element)
    if (fileId) {
      return fileId
    }

    const dataIds = [
      element.getAttribute?.('data-id'),
      element.getAttribute?.('data-file-id'),
      element.getAttribute?.('data-target-id'),
    ].filter(Boolean)

    for (const dataId of dataIds) {
      if (/^[\w-]{20,}$/.test(dataId)) {
        return dataId
      }
    }
  }

  const html = root.innerHTML?.slice(0, 300000) ?? ''
  const fileMatch = html.match(/\/file\/d\/([\w-]{20,})/)
  if (fileMatch?.[1]) {
    return fileMatch[1]
  }

  const paramMatch = html.match(/[?&](?:id|srcid|docid)=([\w-]{20,})/)
  return paramMatch?.[1] ? paramMatch[1] : null
}

function isVisibleElement(element) {
  if (!element || element.closest?.(OWN_UI_SELECTOR)) {
    return false
  }

  const style = window.getComputedStyle(element)
  const rect = element.getBoundingClientRect()

  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    Number(style.opacity) !== 0 &&
    rect.width > 0 &&
    rect.height > 0 &&
    rect.right > 0 &&
    rect.bottom > 0 &&
    rect.left < window.innerWidth &&
    rect.top < window.innerHeight
  )
}

function isCopyLinkElement(element) {
  const text = [
    element.getAttribute?.('aria-label') ?? '',
    element.getAttribute?.('title') ?? '',
    element.getAttribute?.('data-tooltip') ?? '',
    element.getAttribute?.('data-tooltip-id') ?? '',
    element.textContent ?? '',
  ]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

  return (
    text.includes('copiar vínculo') ||
    text.includes('copiar vinculo') ||
    text.includes('copiar enlace') ||
    text.includes('copy link')
  )
}

function getCopyLinkElements() {
  return Array.from(
    document.querySelectorAll(
      '[aria-label], [title], [data-tooltip], [data-tooltip-id], [role="menuitem"], [role="button"]',
    ),
  ).filter((element) => isVisibleElement(element) && isCopyLinkElement(element))
}

function getFileIdFromCopyLink() {
  const copyLinkElements = getCopyLinkElements()

  for (const element of copyLinkElements) {
    const roots = [
      element,
      element.closest?.('[role="menu"]'),
      element.closest?.('[role="dialog"], [aria-modal="true"]'),
      getPreviewContainer(),
      getPreviewElement(),
    ].filter(Boolean)

    for (const root of roots) {
      const fileId = getFileIdFromTree(root)
      if (fileId) {
        return fileId
      }
    }
  }

  return null
}

function createDriveResource(fileId, title = DEFAULT_DRIVE_TITLE) {
  return {
    title: title || DEFAULT_DRIVE_TITLE,
    url: `https://drive.google.com/file/d/${fileId}/view`,
    type: 'drive-pdf',
    selected: true,
  }
}

function getRecentDriveCandidate() {
  const candidate = lastDriveCandidate.value
  if (!candidate || Date.now() - candidate.detectedAt > DRIVE_CANDIDATE_MAX_AGE_MS) {
    return null
  }

  return candidate
}

function findDriveItem(target) {
  let element = target instanceof Element ? target : null
  const initialTitle = getPdfTitleFromElement(element)

  for (let depth = 0; element && depth < 14; depth += 1) {
    const title = getPdfTitleFromElement(element)
    const fileId = getFileIdFromAttributes(element)

    if (fileId) {
      return { element, fileId, title: title || initialTitle || DEFAULT_DRIVE_TITLE }
    }

    element = element.parentElement
  }

  return null
}

function rememberDriveItem(event) {
  if (!isDriveUrl(getCurrentUrl())) {
    return
  }

  const item = findDriveItem(event.target)
  if (item?.fileId) {
    lastDriveCandidate.value = {
      ...createDriveResource(item.fileId, item.title),
      detectedAt: Date.now(),
    }
  }
}

function getPreviewFileId() {
  const fileId = getFileIdFromAttributes(getPreviewElement())
  if (fileId) {
    return fileId
  }

  const candidate = getRecentDriveCandidate()
  return candidate ? getDriveFileId(candidate.url) : getFileIdFromCopyLink() || null
}

function getDrivePdfResource() {
  const url = getCurrentUrl()
  if (!isDriveUrl(url)) {
    return null
  }

  const container = getPreviewContainer()
  const isFileUrl = isDriveFileUrl(url)
  const isPreviewOpen = isDrivePreviewOpen()
  const root = container ?? (isPreviewOpen || isFileUrl ? document : null)
  if (!root || (!isPreviewOpen && !isFileUrl)) {
    return null
  }

  const fileId = getDriveFileId(url) || getPreviewFileId()
  if (!fileId || (!isFileUrl && !mentionsPdf(root) && !mentionsPdf(document))) {
    return null
  }

  return createDriveResource(fileId, getDrivePdfTitle())
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds)
  })
}

async function waitForDrivePdf(url) {
  if (!isDriveFileUrl(url)) {
    return false
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (mentionsPdf()) {
      return true
    }

    await wait(350)
  }

  return false
}

// --- Posición del botón sobre el reproductor ---

function isPlayerSize(rect) {
  return (
    rect.width >= 280 &&
    rect.height >= 160 &&
    rect.right > 0 &&
    rect.bottom > 0 &&
    rect.left < window.innerWidth &&
    rect.top < window.innerHeight
  )
}

function findVideoPlayer() {
  return (
    [
      '#movie_player',
      '.html5-video-player',
      'ytd-player #player',
      '#player-container',
      '.ytp-player-content',
      '[data-testid*="video" i]',
      '.video-player',
      'video',
    ]
      .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
      .find((element) =>
        isVisibleElement(element) ? isPlayerSize(element.getBoundingClientRect()) : false,
      ) ?? null
  )
}

function isVideoPage() {
  const url = getCurrentUrl()
  return isYoutubeUrl(url) || isKolibriUrl()
}

function updateVideoRect() {
  if (!buttonVisible.value || !isVideoPage()) {
    videoRect.value = null
    return
  }

  const player = findVideoPlayer()
  videoRect.value = player ? player.getBoundingClientRect() : null
}

function scheduleVideoRectUpdate() {
  window.requestAnimationFrame(updateVideoRect)
}

// --- Estado del botón ---

async function isSupportedPage(url) {
  drivePreviewResource.value = getDrivePdfResource()

  if (
    isYoutubeUrl(url) ||
    isPdfResourceUrl(url) ||
    isGoogleResourceUrl(url) ||
    drivePreviewResource.value ||
    (await waitForDrivePdf(url))
  ) {
    return true
  }

  return isKolibriUrl()
}

async function refreshSavedState() {
  const url = await getResourceUrl()
  existsUrl.value = url ? await isUrlSaved(url) : false
}

function handleStorageChange(changes, areaName) {
  if (areaName !== 'local' || !changes[YOUTUBE_LINKS_STORAGE_KEY]) {
    return
  }

  refreshSavedState()
}

async function handlePageChange({ url }) {
  buttonVisible.value = await isSupportedPage(url)
  scheduleVideoRectUpdate()
  console.log('[Conticgo] Cambio de pantalla:', { url, buttonVisible: buttonVisible.value })
  await refreshSavedState()
}

let mutationTimer = null

function handleDomMutation() {
  window.clearTimeout(mutationTimer)
  mutationTimer = window.setTimeout(async () => {
    const url = getCurrentUrl()
    if (!isDriveUrl(url) && !isVideoPage()) {
      return
    }

    buttonVisible.value = await isSupportedPage(url)
    scheduleVideoRectUpdate()
    await refreshSavedState()
  }, 250)
}

async function handleTabActivated(tab) {
  buttonVisible.value = await isSupportedPage(tab?.url)
  scheduleVideoRectUpdate()
  console.log('[Conticgo] App.vue recibió cambio de pestaña:', tab)
  await refreshSavedState()
}

// --- Recurso de la página actual ---

function getResourceIdFromTitle(title) {
  return title.match(/-(\d+)(?:-[^-]+)?$/)?.[1] ?? null
}

function getCurrentUrl() {
  return document.location.href
}

function getCurrentTitle() {
  return document.title
    .replace(/^\(\d+\)\s*/, '')
    .replace(/\s+-\s+YouTube$/, '')
    .replace(/\s+-\s+Google Docs$/, '')
    .replace(/\s+-\s+Google Slides$/, '')
    .trim()
}

async function getKolibriResource() {
  const contentId = document.location.hash.split('?')[0].replace('#/topics/c/', '')
  const url = `${document.location.protocol}//${document.location.host}/api/content/contentnode/${contentId}/`
  const { data } = await axios.get(url)
  const title = data.title
  const resource = await findResource(getResourceIdFromTitle(title))

  return {
    title,
    url: resource?.data?.youtube_link ?? resource?.youtube_link ?? null,
    type: 'youtube',
  }
}

function getPdfType(url) {
  if (isGoogleViewerUrl(url)) return 'pdf'
  return isDriveResourceUrl(url) ? 'drive-pdf' : 'pdf'
}

async function getCurrentResource() {
  const url = getCurrentUrl()

  if (isYoutubeUrl(url)) return createLink(url)
  if (isPdfResourceUrl(url)) return createLink(url, getCurrentTitle(), getPdfType(url))
  if (isGoogleResourceUrl(url)) return createLink(url, getCurrentTitle(), getGoogleResourceType(url))

  const driveResource = getDrivePdfResource() || drivePreviewResource.value
  if (driveResource) return driveResource

  if (await waitForDrivePdf(url)) return createLink(url, getCurrentTitle(), 'drive-pdf')

  return isKolibriUrl() ? getKolibriResource() : null
}

async function getResourceUrl() {
  return (await getCurrentResource())?.url ?? null
}

// --- Recursos guardados en la sesión ---

function getLinkUrl(link) {
  return typeof link === 'string' ? link : (link?.url ?? '')
}

function getLinkType(url) {
  if (isYoutubeUrl(url)) return 'youtube'
  if (isDriveFileUrl(url)) return 'drive-pdf'
  if (isGoogleViewerUrl(url)) return 'pdf'
  return getGoogleResourceType(url) || (isPdfUrl(url) ? 'pdf' : 'link')
}

function createLink(url, title = getCurrentTitle(), type = getLinkType(url)) {
  return { url, title, type, selected: true }
}

function normalizeLinks(links) {
  return links
    .map((link) =>
      typeof link === 'string'
        ? { url: link, title: link, type: getLinkType(link), selected: true }
        : {
            url: link?.url ?? '',
            title: link?.title || link?.url || '',
            type: link?.type || getLinkType(link?.url ?? ''),
            selected: link?.selected !== false,
          },
    )
    .filter((link) => link.url)
}

async function getSavedLinks() {
  const links = (await chrome.storage.local.get(YOUTUBE_LINKS_STORAGE_KEY))[YOUTUBE_LINKS_STORAGE_KEY]
  return Array.isArray(links) ? normalizeLinks(links) : []
}

async function isUrlSaved(url) {
  return (await getSavedLinks()).some((link) => getLinkUrl(link) === url)
}

async function saveLink(url, title = getCurrentTitle(), type = getLinkType(url)) {
  const links = await getSavedLinks()
  if (!links.some((link) => getLinkUrl(link) === url)) {
    links.push(createLink(url, title, type))
  }

  await chrome.storage.local.set({ [YOUTUBE_LINKS_STORAGE_KEY]: links })
}

async function removeFromSession() {
  const url = await getResourceUrl()
  if (!url) {
    existsUrl.value = false
    return
  }

  const links = await getSavedLinks()
  const index = links.findIndex((link) => getLinkUrl(link) === url)
  if (index > -1) {
    links.splice(index, 1)
    await chrome.storage.local.set({ [YOUTUBE_LINKS_STORAGE_KEY]: links })
  }

  existsUrl.value = await isUrlSaved(url)
}

async function addToSession() {
  existsUrl.value = false
  const resource = await getCurrentResource()
  if (!resource?.url) {
    return
  }

  if (!(await isUrlSaved(resource.url))) {
    await saveLink(resource.url, resource.title, resource.type)
  }

  existsUrl.value = true
}

onMounted(() => {
  contentEvents.on('page:changed', handlePageChange)
  contentEvents.on('tab:activated', handleTabActivated)
  chrome.storage.onChanged.addListener(handleStorageChange)
  document.addEventListener('pointerdown', rememberDriveItem, true)
  document.addEventListener('dblclick', rememberDriveItem, true)
  window.addEventListener('resize', scheduleVideoRectUpdate)
  window.addEventListener('scroll', scheduleVideoRectUpdate, true)

  window.__conticgoDrivePreviewObserver?.disconnect()
  const observer = new MutationObserver(handleDomMutation)
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      'aria-label',
      'title',
      'href',
      'src',
      'data',
      'data-id',
      'data-file-id',
      'data-target-id',
    ],
  })
  window.__conticgoDrivePreviewObserver = observer

  handlePageChange({ url: getCurrentUrl() })
})

onBeforeUnmount(() => {
  contentEvents.off('page:changed', handlePageChange)
  contentEvents.off('tab:activated', handleTabActivated)
  chrome.storage.onChanged.removeListener(handleStorageChange)
  document.removeEventListener('pointerdown', rememberDriveItem, true)
  document.removeEventListener('dblclick', rememberDriveItem, true)
  window.removeEventListener('resize', scheduleVideoRectUpdate)
  window.removeEventListener('scroll', scheduleVideoRectUpdate, true)
  window.clearTimeout(mutationTimer)
  window.__conticgoDrivePreviewObserver?.disconnect()
})
</script>

<template>
  <div class="floating-button-container" :class="buttonClass" :style="buttonStyle">
    <div v-if="existsUrl">
      <button
        v-if="buttonVisible"
        class="conticgo-button conticgo-button-saved"
        type="button"
        title="Quitar de la sesión"
        @click="removeFromSession"
      >
        <span class="conticgo-button-icon" aria-hidden="true">✓</span>
        Guardado en sesión
      </button>
    </div>
    <div v-else>
      <button
        v-if="buttonVisible"
        class="conticgo-button conticgo-button-not-saved"
        type="button"
        title="Guardar este recurso para usarlo en la sesión"
        @click="addToSession"
      >
        <span class="conticgo-button-icon" aria-hidden="true">+</span>
        Guardar para sesión
      </button>
    </div>
  </div>
</template>

<style scoped>
.floating-button-container {
  all: initial;
  box-sizing: border-box;
  z-index: 2147483647;
  isolation: isolate;
  pointer-events: none;
  -webkit-user-select: none;
  user-select: none;
  display: block;
  position: fixed;
  bottom: 96px;
  right: 24px;
}
.floating-button-container--video {
  position: fixed;
  bottom: auto;
  right: auto;
}
.floating-button-container--video .conticgo-button {
  background-color: #1a73e8f2;
  border-width: 1px;
  min-width: 158px;
  height: 40px;
  padding: 0 14px;
  font-size: 13px;
  box-shadow:
    0 6px 16px #00000047,
    0 2px 5px #00000038;
}
.floating-button-container--video .conticgo-button-saved {
  background-color: #188038f2;
}
.floating-button-container--video .conticgo-button-icon {
  width: 20px;
  height: 20px;
  font-size: 17px;
}
.conticgo-button {
  all: initial;
  box-sizing: border-box;
  color: #fff;
  cursor: pointer;
  pointer-events: auto;
  letter-spacing: 0;
  white-space: nowrap;
  border: 2px solid #fff;
  border-radius: 999px;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-width: 176px;
  height: 48px;
  padding: 0 18px;
  font-family:
    Google Sans,
    Google Sans Text,
    Roboto,
    Arial,
    sans-serif;
  font-size: 14px;
  font-weight: 700;
  line-height: 20px;
  transition:
    background-color 0.18s,
    box-shadow 0.18s,
    transform 0.18s;
  display: inline-flex;
  box-shadow:
    0 10px 24px #00000047,
    0 2px 6px #00000038;
}
.conticgo-button-icon {
  background: #fff3;
  border-radius: 50%;
  place-items: center;
  width: 22px;
  height: 22px;
  font-size: 19px;
  font-weight: 700;
  line-height: 1;
  display: grid;
}
.conticgo-button-saved {
  background: #188038;
}
.conticgo-button-not-saved {
  background: #1a73e8;
  animation: 0.24s ease-out conticgo-button-attention;
}
.conticgo-button:hover {
  filter: brightness(1.04);
  transform: translateY(-1px);
  box-shadow:
    0 14px 28px #00000052,
    0 4px 8px #0000003d;
}
.conticgo-button:active {
  transform: translateY(1px);
  box-shadow:
    0 7px 14px #0000003d,
    0 2px 4px #0003;
}
@keyframes conticgo-button-attention {
  0% {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@media (width<=720px) {
  .floating-button-container {
    bottom: 84px;
    right: 16px;
  }
  .conticgo-button {
    min-width: 158px;
    height: 44px;
    padding: 0 14px;
    font-size: 13px;
  }
}
.conticgo-button:disabled {
  box-shadow: none;
  color: #00000061;
  cursor: default;
  background: #0000001f;
  transform: none;
}
</style>
