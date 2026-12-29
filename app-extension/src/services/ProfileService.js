export class ProfileService {
  getChromeProfile() {
    return new Promise((resolve, reject) => {
      if (!globalThis.chrome?.identity?.getProfileUserInfo) {
        reject(new Error('Chrome identity no disponible'))
        return
      }

      chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' }, (userInfo) => {
        const error = chrome.runtime?.lastError
        if (error) {
          reject(new Error(error.message))
          return
        }

        if (!userInfo?.id) {
          reject(new Error('Perfil sin identificador'))
          return
        }

        resolve({ sub: userInfo.id, email: userInfo.email ?? '' })
      })
    })
  }
}
