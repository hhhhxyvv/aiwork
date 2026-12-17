export async function encryptRegistration(encoded: string, data: unknown) {
  if (!globalThis.crypto?.subtle) throw new Error('请使用 HTTPS 或 localhost 访问注册页面')
  const rsa = await crypto.subtle.importKey('spki', Uint8Array.from(atob(encoded), c => c.charCodeAt(0)),
    { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt'])
  const key = crypto.getRandomValues(new Uint8Array(32))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt'])
  const plain = JSON.stringify({ payload: data, nonce: crypto.randomUUID(), time: Date.now() })
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(plain))
  const wrapped = await crypto.subtle.encrypt('RSA-OAEP', rsa, key)
  const encode = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  return { key: encode(wrapped), iv: encode(iv.buffer), data: encode(cipher) }
}
