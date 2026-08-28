import { AuthProvider } from './auth/AuthContext'
import { DataStoreProvider } from './data/DataStore'
import { ThemeProvider } from './theme/ThemeContext'
import { AppRouter } from './app/router'

export default function App() {
  return (
    <ThemeProvider>
      <DataStoreProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </DataStoreProvider>
    </ThemeProvider>
  )
}
