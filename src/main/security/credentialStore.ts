import { safeStorage } from 'electron'

export interface ICredentialStore {
  encrypt(plaintext: string): Buffer
  decrypt(encrypted: Buffer | Uint8Array | null): string
}

export class ElectronCredentialStore implements ICredentialStore {
  encrypt(plaintext: string): Buffer {
    if (!plaintext) return Buffer.alloc(0)
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.encryptString(plaintext)
    }
    // Fallback encoding only if OS keychain is unavailable (e.g. headless CI)
    return Buffer.from(`plain:${Buffer.from(plaintext, 'utf8').toString('base64')}`, 'utf8')
  }

  decrypt(encrypted: Buffer | Uint8Array | null): string {
    if (!encrypted || encrypted.length === 0) return ''
    const buf = Buffer.isBuffer(encrypted) ? encrypted : Buffer.from(encrypted)
    const asUtf8 = buf.toString('utf8')
    if (asUtf8.startsWith('plain:')) {
      return Buffer.from(asUtf8.slice('plain:'.length), 'base64').toString('utf8')
    }
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(buf)
    }
    return ''
  }
}
