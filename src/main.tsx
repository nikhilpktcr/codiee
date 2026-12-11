import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import '@fontsource-variable/fredoka'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/nunito'
import './ui/styles.css'

createRoot(document.getElementById('root')!).render(<App />)
