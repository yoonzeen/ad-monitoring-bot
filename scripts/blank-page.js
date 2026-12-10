/**
 * 페이지 백화(본문이 통째로 비는 현상) 탐지.
 *
 * 광고 스크립트가 자리를 못 찾고 document.body 를 비우거나(innerHTML = ''), 로드가 끝난 뒤 document.write 로
 * 문서를 새로 열면 기사 본문이 사라지고 광고 하나만 남는다. 2026-10 모바일 뉴스 기사뷰 중간광고에서 실제로 있었다.
 *
 * 1) 측정 내내 1초마다 본문 요소 수를 재어, 가장 많았던 때보다 크게 줄었는지 본다(비었다가 다시 찬 경우도 남는다).
 * 2) body·html 을 통째로 바꾸는 호출(innerHTML·textContent·replaceChildren, 로드 뒤 document.open/write)을
 *    호출한 스크립트 위치와 함께 남긴다.
 */

/** 본문 요소가 가장 많았던 때의 이 비율 이하로 줄면 백화로 본다 */
const DROP_RATIO = 0.2
/** 가장 많았던 때의 요소 수가 이보다 적으면 비율로 판정하지 않는다(원래 작은 페이지) */
const MIN_PEAK_ELEMENTS = 100

/** 최상위 문서에만 심는다. 기록만 하고 원래 동작은 그대로 실행한다 */
export const BLANK_PAGE_CAPTURE_SCRIPT = `
(() => {
  if (window.top !== window) return;
  const KEY = '__adMonitorBlankPage__';
  if (globalThis[KEY]) return;
  const MIN_PEAK = ${MIN_PEAK_ELEMENTS};
  const store = { peak: null, lowest: null, wipes: [] };
  Object.defineProperty(globalThis, KEY, { value: store, configurable: false, enumerable: false, writable: false });

  const where = () => {
    try {
      for (const line of String(new Error().stack || '').split('\\n')) {
        const m = line.match(/\\(?(https?:\\/\\/[^\\s)]+):(\\d+):(\\d+)\\)?\\s*$/);
        if (m) return { sourceUrl: m[1], line: Number(m[2]), column: Number(m[3]) };
      }
    } catch {}
    return {};
  };
  const count = () => (document.body ? document.body.getElementsByTagName('*').length : 0);

  const sample = () => {
    try {
      if (!document.body) return;
      const s = { atMs: Math.round(performance.now()), elements: count() };
      if (!store.peak || s.elements > store.peak.elements) store.peak = s;
      if (store.peak.elements < MIN_PEAK) return;
      const ratio = s.elements / store.peak.elements;
      if (!store.lowest || ratio < store.lowest.ratio) store.lowest = { ...s, ratio, peakElements: store.peak.elements };
    } catch {}
  };
  setInterval(sample, 1000);

  const recordWipe = (method) => {
    try {
      if (store.wipes.length >= 10) return;
      store.wipes.push({ method, atMs: Math.round(performance.now()), elementsBefore: count(), ...where() });
      // 지운 직후 상태도 잰다 — 곧바로 다시 채워 1초 간격 측정에 안 걸리는 경우까지 잡는다
      setTimeout(sample, 0);
    } catch {}
  };
  const isRoot = (node) => node === document.body || node === document.documentElement;
  const wrapSetter = (proto, prop) => {
    try {
      const d = Object.getOwnPropertyDescriptor(proto, prop);
      if (!d || !d.set || !d.configurable) return;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: d.enumerable,
        get: d.get,
        set(value) {
          if (isRoot(this)) { sample(); recordWipe(prop); }
          return d.set.call(this, value);
        },
      });
    } catch {}
  };
  wrapSetter(Element.prototype, 'innerHTML');
  wrapSetter(Element.prototype, 'outerHTML');
  wrapSetter(Node.prototype, 'textContent');
  wrapSetter(HTMLElement.prototype, 'innerText');
  try {
    const original = Element.prototype.replaceChildren;
    if (typeof original === 'function') {
      Element.prototype.replaceChildren = function () {
        if (isRoot(this)) { sample(); recordWipe('replaceChildren'); }
        return original.apply(this, arguments);
      };
    }
  } catch {}
  // 로드가 끝난 문서에 document.write 를 하면 문서가 새로 열리며 기존 내용이 모두 지워진다
  for (const method of ['open', 'write', 'writeln']) {
    try {
      const original = Document.prototype[method];
      if (typeof original !== 'function') continue;
      Document.prototype[method] = function () {
        if (this === document && document.readyState === 'complete') { sample(); recordWipe('document.' + method); }
        return original.apply(this, arguments);
      };
    } catch {}
  }
})();
`

/**
 * 지금 상태를 한 번 더 재고 판정한다. 캡쳐 직전(측정 대기 뒤)에 부른다.
 * @returns {Promise<import('../src/monitor/types').BlankPageDiagnostics | null>}
 */
export async function collectBlankPage(page) {
  const raw = await page.evaluate(() => {
    const store = globalThis.__adMonitorBlankPage__
    const body = document.body
    return {
      installed: Boolean(store),
      peak: store?.peak ?? null,
      lowest: store?.lowest ?? null,
      wipes: store?.wipes ?? [],
      elements: body ? body.getElementsByTagName('*').length : 0,
      // 눈에 보이는 글자 수(script·style 제외). 레이아웃을 한 번 계산하므로 여기서만 잰다
      visibleTextChars: body ? (body.innerText || '').replace(/\s+/g, '').length : 0,
      atMs: Math.round(performance.now()),
    }
  })
  if (!raw.installed) return null

  const peakElements = Math.max(raw.peak?.elements ?? 0, raw.elements)
  const bigEnough = peakElements >= MIN_PEAK_ELEMENTS
  const blank =
    (bigEnough && raw.elements <= peakElements * DROP_RATIO) || (raw.visibleTextChars < 20 && raw.elements < 30)
  // 측정 중 한때 비었다가 다시 채워진 경우(사용자에게는 잠깐 하얗게 보였다)
  const recovered = !blank && Boolean(raw.lowest && raw.lowest.ratio <= DROP_RATIO)
  // 본문이 이미 그려진 뒤에 통째로 바꾼 호출만 원인 후보로 남긴다(처음 그릴 때 body 를 채우는 것은 정상).
  // 판정은 요소 수로만 한다 — 같은 내용으로 다시 그리는 스크립트를 백화로 잡지 않도록.
  const wipes = raw.wipes.filter((w) => w.elementsBefore >= MIN_PEAK_ELEMENTS)

  return {
    detected: blank || recovered,
    blank,
    recovered,
    peakElements,
    currentElements: raw.elements,
    visibleTextChars: raw.visibleTextChars,
    ...(raw.lowest && raw.lowest.ratio <= DROP_RATIO
      ? { lowest: { atMs: raw.lowest.atMs, elements: raw.lowest.elements, peakElements: raw.lowest.peakElements } }
      : {}),
    measuredAtMs: raw.atMs,
    wipes,
  }
}

/** 실패 목록에 넣을 한 줄. 대시보드는 'Blank page' 로 시작하는지로 구분한다 */
export function describeBlankPage(result) {
  const head = result.blank ? 'Blank page' : 'Blank page (recovered)'
  const low = result.blank ? result.currentElements : (result.lowest?.elements ?? result.currentElements)
  const wipe = result.wipes[0]
  const by = wipe ? ` — ${wipe.method}${wipe.sourceUrl ? ` ← ${wipe.sourceUrl}:${wipe.line}` : ''}` : ''
  return `${head}: body elements ${result.peakElements} → ${low}${by}`
}
