import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'

export default createVuetify({
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        colors: {
          primary: '#687184',
          secondary: '#4e5668',
          background: '#e7e7e7',
          surface: '#ffffff',
        },
      },
    },
  },
})
