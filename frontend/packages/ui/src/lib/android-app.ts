/** True when running inside the Connected Care Android WebView shell. */
export function isAndroidApp(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.classList.contains('android-app')) return true;
  if (typeof window !== 'undefined') {
    if ((window as Window & { __CC_ANDROID__?: boolean }).__CC_ANDROID__) return true;
    return new URLSearchParams(window.location.search).get('app') === 'android';
  }
  return false;
}
