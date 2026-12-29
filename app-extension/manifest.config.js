import { defineManifest } from '@crxjs/vite-plugin'

const icons = {
  16: 'isotipo-conticgo_16x16.png',
  48: 'isotipo-conticgo_48x48.png',
  128: 'isotipo-conticgo_128x128.png',
}

export default defineManifest({
  manifest_version: 3,
  name: 'ConTICgo Planifico',
  version: '0.7',
  icons,
  action: {
    default_icon: icons,
  },
  background: {
    service_worker: 'src/background/service-worker.js',
    type: 'module',
  },
  content_scripts: [
    {
      js: ['src/content/main.js'],
      matches: ['http://*/*', 'https://*/*'],
      run_at: 'document_idle',
    },
    {
      js: ['src/content/gemini.js'],
      matches: ['https://gemini.google.com/*'],
      run_at: 'document_idle',
    },
  ],
  host_permissions: ['http://*/*', 'https://*/*'],
  web_accessible_resources: [
    {
      matches: ['http://*/*', 'https://*/*'],
      resources: ['isotipo-conticgo_48x48.png'],
    },
  ],
  permissions: ['tabs', 'sidePanel', 'contentSettings', 'identity', 'identity.email', 'storage'],
  side_panel: {
    default_path: 'src/sidepanel/index.html',
  },
})
