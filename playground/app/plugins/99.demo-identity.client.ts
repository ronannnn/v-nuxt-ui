import { useAuth } from '#v/composables/useAuth'
// Public playground fixture, not an authentication mechanism for applications.
export default defineNuxtPlugin(() => {
  useAuth().setUserInfo({ id: 1, nickname: '演示用户' })
})
