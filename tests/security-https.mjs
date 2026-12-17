import assert from 'node:assert/strict'
import { encryptRegistration } from '../src/utils/registrationCrypto.ts'
const root = 'https://127.0.0.1:' + Number(process.argv[2]) + '/api/auth/'
const res = await fetch(root + 'public-key')
assert.equal(res.status, 200)
const {data:key} = await res.json()
const payload = {username:'tls_student',password:'Test-case-123',role_code:'student',
  email:'tls@example.invalid',email_code:'123456'}
async function send(body) {
  const response = await fetch(root+'register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  return response.json()
}
const invalid = await send(await encryptRegistration(key,{...payload,email:'bad'}))
assert.match(invalid.message,/邮箱格式/)
const envelope = await encryptRegistration(key,payload)
assert.equal((await send(envelope)).code,200)
assert.match((await send(envelope)).message,/过期/)
assert.match((await send(await encryptRegistration(key,{...payload, username:'user2',email:'TLS@example.invalid'}))).message,/邮箱/)
console.log('HTTPS registration, validation, replay and email uniqueness passed')
