import path from 'path'
import { app, BrowserWindow, Notification, shell } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import { isSafeExternalUrl } from '@shared/htmlSanitizer'
import { createDatabaseContext, type DatabaseContext } from './db'
import { ElectronCredentialStore } from './security/credentialStore'
import { SyncManager } from './mail/syncManager'
import { registerIpcHandlers } from './ipcHandlers'

let mainWindow: BrowserWindow | null = null
let dbContext: DatabaseContext | null = null
let syncManager: SyncManager | null = null

function createMainWindow(): BrowserWindow {
  const settings = dbContext?.accounts.getSettings()
  const isDark = settings?.theme === 'dark'

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: isDark ? '#1F1F1F' : '#F5F5F5',
    titleBarStyle: 'hidden',
    titleBarOverlay:
      process.platform === 'win32'
        ? {
            color: isDark ? '#1F1F1F' : '#F5F5F5',
            symbolColor: isDark ? '#FFFFFF' : '#242424',
            height: 44
          }
        : false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  })

  win.on('ready-to-show', () => {
    win.show()
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return win
}

app.whenReady().then(async () => {
  app.setAppUserModelId('com.fluentmail.desktop')

  const dataDir = process.env['FLUENTMAIL_DATA_DIR'] || app.getPath('userData')
  const dbPath = path.join(dataDir, 'fluentmail.db')
  const attachmentsDir = path.join(dataDir, 'attachments')

  const credStore = new ElectronCredentialStore()
  dbContext = await createDatabaseContext(dbPath, credStore)

  syncManager = new SyncManager(dbContext, attachmentsDir, {
    onSyncStatus: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.EVENT_SYNC_STATUS, event)
      }
    },
    onNewMail: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.EVENT_NEW_MAIL, event)
      }
      if (Notification.isSupported()) {
        const notif = new Notification({
          title: `새 메일 도착 (${event.latestFrom})`,
          body: event.latestSubject || '새 메일이 도착했습니다.'
        })
        notif.on('click', () => {
          mainWindow?.show()
          mainWindow?.focus()
        })
        notif.show()
      }
    }
  })

  registerIpcHandlers(dbContext, syncManager, () => mainWindow)

  mainWindow = createMainWindow()
  void syncManager.startAllAccounts()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow()
    }
  })
})

app.on('before-quit', async () => {
  await syncManager?.disposeAll()
  dbContext?.close()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
