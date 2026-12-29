<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { contentEvents } from '../events'
import axios from 'axios'

const buttonVisible = ref(false)
const existsUrl = ref(false)
const YOUTUBE_LINKS_STORAGE_KEY = 'youtube_links'

function findResource(id) {
  return chrome.runtime.sendMessage({
    type: 'resources:find',
    id,
  })
}

function isYoutubeUrl(url) {
  try {
    const { hostname, pathname, searchParams } = new URL(url)
    const isYoutubeHost = hostname === 'youtube.com' || hostname.endsWith('.youtube.com')

    if (hostname === 'youtu.be') {
      return pathname.length > 1
    }

    if (
      isYoutubeHost &&
      ((pathname === '/watch' && Boolean(searchParams.get('v'))) ||
        pathname.startsWith('/shorts/') ||
        pathname.startsWith('/embed/'))
    ) {
      return true
    } else {
      return false
    }
  } catch {
    return false
  }
}

function isKolibriUrl(url) {
  const query = document.location.hash.split('?')
  if (query.length > 0) {
    if (query[0].startsWith('#/topics/c/')) {
      const kolibri_content_file_id = query[0].replace('#/topics/c/', '')
      if (kolibri_content_file_id) {
        return true
      } else {
        return false
      }
    }
  }
  // ... continúa con la lógica de detección restante
}
