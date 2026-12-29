import { createApp } from 'vue'
import '@fontsource/roboto/latin-100.css'
import '@fontsource/roboto/latin-300.css'
import '@fontsource/roboto/latin-400.css'
import '@fontsource/roboto/latin-500.css'
import '@fontsource/roboto/latin-700.css'
import '@fontsource/roboto/latin-900.css'
import vuetify from '@/plugins/vuetify'
import '@/css/app.css'
import App from './App.vue'

createApp(App).use(vuetify).mount('#app')
