'use strict'
const {createECDH, ECDH} = require('node:crypto')
const webpush = require('web-push')

// Match the entire raw endpoint. No redirects, generic URL parsing, custom
// ports, credentials, path escapes, subdomain wildcards or query strings.
const endpoints = [
  /^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_-]+(?::[A-Za-z0-9_-]+)?$/,
  /^https:\/\/updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/[A-Za-z0-9_-]+={0,2}$/,
  /^https:\/\/web\.push\.apple\.com\/[A-Za-z0-9_-]+$/
]
function bytes(value, length) {
  if (typeof value !== 'string' || value.length > length*2) return false
  const decoded = Buffer.from(value, 'base64url')
  return decoded.length === length && decoded.toString('base64url') === value
}
function point(value) {
  if (!bytes(value,65)) return false
  const key = Buffer.from(value, 'base64url')
  try { return key[0] === 4 && ECDH.convertKey(key, 'prime256v1').equals(key) }
  catch { return false }
}
function subscription(input) {
  const {endpoint,keys} = input || {}
  if (typeof endpoint !== 'string' || endpoint.length > 2048 ||
      !endpoints.some(pattern => pattern.test(endpoint)) ||
      !point(keys?.p256dh) || !bytes(keys.auth,16)) return null
  return {endpoint,keys:{auth:keys.auth,p256dh:keys.p256dh}}
}
function validVapid(v) {
  if (!bytes(v?.privateKey,32) || !point(v.publicKey)) return false
  const ec = createECDH('prime256v1')
  ec.setPrivateKey(Buffer.from(v.privateKey, 'base64url'))
  return ec.getPublicKey().toString('base64url') === v.publicKey
}
async function deliver(input, notice, vapid, origin) {
  const sub = subscription(input)
  if (!sub || !bytes(notice,32)) return 'invalid'
  try {
    await webpush.sendNotification(sub, JSON.stringify({notice}), {
      TTL:86400, timeout:10000, urgency:'normal', contentEncoding:'aes128gcm',
      vapidDetails:{subject:origin,publicKey:vapid.publicKey,privateKey:vapid.privateKey}
    })
    return 'sent'
  } catch (err) {
    return [404,410].includes(err?.statusCode) ? 'invalid' : 'failed'
  }
}
module.exports = {subscription, deliver, generate:webpush.generateVAPIDKeys, bytes, point, validVapid}
