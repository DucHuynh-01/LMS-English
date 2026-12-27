import { initializeApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getDatabase, type Database } from 'firebase/database'

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export interface FirebaseServices {
  auth: Auth
  db: Database
}

function connect(): FirebaseServices | null {
  if (Object.values(firebaseConfig).some((value) => !value)) return null
  const app = initializeApp(firebaseConfig)
  return { auth: getAuth(app), db: getDatabase(app) }
}

/** `null` khi chưa điền đủ file .env.local */
export const firebase = connect()
