import { isIos } from './reminderView'

export type InstallMode = 'hidden' | 'prompt' | 'android-manual' | 'ios-guide' | 'in-app'

export interface InstallEnv {
  userAgent: string
  maxTouchPoints: number
  standalone: boolean
  canPrompt: boolean
  /** An Android install was remembered on this phone. An iPhone has no install event, so it never sets this. */
  installed: boolean
}

export const INSTALL_DONE_KEY = 'oriri.install.done'

const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat|LinkedInApp/

export const inAppBrowser = (userAgent: string): boolean => IN_APP.test(userAgent)

export const installMode = (e: InstallEnv): InstallMode => {
  if (e.standalone) return 'hidden'
  if (inAppBrowser(e.userAgent)) return 'in-app'
  if (isIos(e.userAgent, e.maxTouchPoints)) return 'ios-guide'
  // Only Android phones get Chrome's dialog: desktop Chrome and Edge offer it too, but the card hides on computers.
  if (/Android/.test(e.userAgent)) return e.installed ? 'hidden' : e.canPrompt ? 'prompt' : 'android-manual'
  return 'hidden'
}

export const INSTALL_CARD = {
  title: 'Get Oriri on your phone',
  line: 'Your 7:30 am nudge from Bestie comes to Oriri on your Home Screen.',
  button: 'Add to Home Screen',
  showMe: 'Show me how',
  androidManual: 'In your browser menu, tap Install app or Add to Home screen.',
  inAppTitle: 'Open Oriri in Safari or Chrome',
  inAppLine: 'This app’s browser can’t add Oriri to your Home Screen. Open this page in Safari or Chrome, then tap Add to Home Screen.',
  copy: 'Copy link',
  copied: 'Link copied. Paste it into Safari or Chrome.',
  afterAndroid: 'Then open Oriri from your Home Screen.',
  after: 'Then open Oriri from your Home Screen and sign in with the code from your email.',
} as const

export const IOS_STEPS = [
  'Tap the menu button next to the address bar.',
  'Tap Share.',
  'Tap View More.',
  'Tap Add to Home Screen.',
  'Tap Add.',
] as const
