// Classic service worker extension. No fetch handler and no user content.
;(() => {
  const valid = value => typeof value === 'string' && /^[\w-]{43}$/.test(value)
  self.addEventListener('push', event => {
    let notice
    try { notice = event.data.json().notice } catch { return }
    if (!valid(notice)) return
    const tag = 'lh-' + notice
    event.waitUntil((async () => {
      if ((await self.registration.getNotifications({tag})).length) return
      await self.registration.showNotification('LearnHarness', {
        icon:'/assets/icon-192.png', body:'回答已完成，点击继续学习。', tag, data:{notice}, renotify:false
      })
    })())
  })
  self.addEventListener('notificationclick', event => {
    const notice = event.notification.data?.notice
    if (!valid(notice) || event.notification.tag !== 'lh-' + notice) return
    event.notification.close()
    event.waitUntil(self.clients.openWindow('/#notice=' + notice))
  })
})()
