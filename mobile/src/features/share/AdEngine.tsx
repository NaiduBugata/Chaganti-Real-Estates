import { forwardRef, useCallback, useImperativeHandle, useRef, type ComponentType } from 'react'
import { View } from 'react-native'
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview'

// react-native-webview's class typings do not resolve against this React Native version's types; the runtime component is unchanged.
const WebView = RNWebView as unknown as ComponentType<any>
import ENGINE_HTML from '../../shared/generated/adEngineHtml'

/**
 * Hidden, offline poster renderer. It holds the web app's own template code (bundled at build time) and is used only
 * as a drawing surface: it has no network access (its page allows no requests) and never loads the website.
 */
export type AdEngineHandle = { call: <T = any>(msg: Record<string, any>, timeoutMs?: number) => Promise<T> }

const AdEngine = forwardRef<AdEngineHandle, { onReady?: () => void }>(function AdEngine({ onReady }, ref) {
  const web = useRef<any>(null)
  const pending = useRef(new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>())
  const seq = useRef(0)
  const ready = useRef(false)
  const queue = useRef<string[]>([])

  const send = (js: string) => { if (ready.current) web.current?.injectJavaScript(js); else queue.current.push(js) }
  const call = useCallback(<T,>(msg: Record<string, any>, timeoutMs = 60000) => new Promise<T>((resolve, reject) => {
    const id = ++seq.current
    const timer = setTimeout(() => { pending.current.delete(id); reject(new Error('ENGINE_TIMEOUT')) }, timeoutMs)
    pending.current.set(id, { resolve, reject, timer })
    send(`window.__creAds(${JSON.stringify({ ...msg, id })});true;`)
  }), [])
  useImperativeHandle(ref, () => ({ call }), [call])

  const onMessage = (e: WebViewMessageEvent) => {
    let m: any
    try { m = JSON.parse(e.nativeEvent.data) } catch { return }
    if (m.type === 'ready') {
      ready.current = true
      queue.current.splice(0).forEach((js) => web.current?.injectJavaScript(js))
      onReady?.()
      return
    }
    const p = pending.current.get(m.id)
    if (!p) return
    clearTimeout(p.timer)
    pending.current.delete(m.id)
    if (m.ok) p.resolve(m.result)
    else p.reject(new Error(m.error || 'ENGINE_ERROR'))
  }

  return (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }} pointerEvents="none">
      <WebView ref={web} source={{ html: ENGINE_HTML, baseUrl: 'about:blank' }} originWhitelist={['about:*', 'data:*']} onMessage={onMessage}
        javaScriptEnabled domStorageEnabled={false} incognito cacheEnabled={false} allowFileAccess={false} allowsLinkPreview={false}
        setSupportMultipleWindows={false} onShouldStartLoadWithRequest={(r: { url: string }) => r.url === 'about:blank' || r.url.startsWith('data:')}
        style={{ width: 1, height: 1 }} />
    </View>
  )
})

export default AdEngine
