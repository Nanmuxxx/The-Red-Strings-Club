const notice = document.getElementById('platformNotice')
let updateReady = false
function showStatus() {
  const messages = []
  if (!navigator.onLine) messages.push('网络已断开。你可以继续在本地拨弦、调酒。')
  if (updateReady) messages.push('新版酒馆已就绪。完成调酒后，关闭所有酒馆窗口再打开即可更新。')
  notice.textContent = messages.join(' ')
  notice.hidden = !messages.length
}
window.addEventListener('online', showStatus)
window.addEventListener('offline', showStatus)
showStatus()
// The offline manifest and worker are emitted by the production Web build.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
    function check() {
      updateReady = Boolean(registration.waiting && navigator.serviceWorker.controller)
      showStatus()
    }
    check()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', check)
    })
  }).catch(() => {
    notice.textContent = '本次未能准备离线资源。联网后重新打开酒馆可重试。'
    notice.hidden = false
  })
}
