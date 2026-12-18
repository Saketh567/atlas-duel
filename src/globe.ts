/** The globe: a paper-atlas map, the route and its flights, the friend's ghost, and the picture you can save. */
import { AttributionControl, LngLatBounds, Map as MapGL, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { FeatureCollection } from 'geojson'
import { arc } from './game.ts'
import type { Move } from './session.ts'

setWorkerUrl(workerUrl)

/** Route colours. -1 is the opening place, which belongs to nobody. */
export const PLAYERS = { '-1': '#6b6456', 0: '#1f4e8c', 1: '#b4532a' } as const
type LonLat = [number, number]

const collection = (features: FeatureCollection['features']): FeatureCollection => ({ type: 'FeatureCollection', features })
const point = (at: LonLat, properties: Record<string, unknown> = {}) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: at }, properties })
const line = (path: LonLat[], properties: Record<string, unknown> = {}) => ({ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: path }, properties })
const byPlayer = ['match', ['get', 'by'], 0, PLAYERS[0], 1, PLAYERS[1], PLAYERS['-1']] as never
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The stock light style is too busy behind a route, so roads and shops go and the rest is softened. */
function paper(map: MapGL) {
  for (const layer of map.getStyle().layers) {
    if (/road|highway|bridge|tunnel|rail|building|aeroway|poi|path|ferry/.test(layer.id)) map.setLayoutProperty(layer.id, 'visibility', 'none')
    else if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', '#f6f0e1')
    else if (layer.type === 'fill' && /water/.test(layer.id)) map.setPaintProperty(layer.id, 'fill-color', '#c5dbe0')
    else if (layer.type === 'symbol') {
      map.setPaintProperty(layer.id, 'text-color', '#8a8170')
      map.setPaintProperty(layer.id, 'text-halo-color', '#f6f0e1')
      map.setPaintProperty(layer.id, 'text-opacity', 0.75)
    }
  }
}

export function createGlobe(container: HTMLElement, onFail: () => void, onPin: (index: number) => void) {
  let map: MapGL
  try {
    map = new MapGL({ container, style: 'https://tiles.openfreemap.org/styles/positron', center: [40, 20], zoom: 1.6, attributionControl: false, canvasContextAttributes: { preserveDrawingBuffer: true } })
  } catch {
    onFail() // no WebGL: the game still works as a list
    return { refit() {}, focus() {}, show() {}, ghost() {}, glow() {}, idle() {}, replay() {}, async picture() {}, remove() {} }
  }
  map.addControl(new AttributionControl({ compact: true, customAttribution: '<a href="https://www.geonames.org/">GeoNames</a> CC BY 4.0' }), 'bottom-right')
  let stops: Move[] = []
  let legs: LonLat[][] = []
  let friend: LonLat[] = []
  let halo: LonLat | null = null
  let frame = 0
  let spin = 0
  let spinning = false
  let flight = 0
  let base = 2.3
  let ready = false
  const set = (id: string, features: FeatureCollection['features']) => void (map.getSource(id) as GeoJSONSource).setData(collection(features))
  /** The part of the screen the panel and the card leave free, measured, so every screen size works. */
  const padding = () => {
    const width = container.clientWidth
    const height = container.clientHeight
    const free = { top: 0, bottom: 0, left: 0, right: 0 }
    const panel = document.querySelector('.panel')?.getBoundingClientRect()
    const card = document.querySelector('.card:not(.more)')?.getBoundingClientRect()
    // a panel across the middle is a sheet along the bottom; otherwise it is a column on the left
    const sheet = !!panel && panel.left < width / 2 && panel.right > width / 2
    if (sheet) free.bottom = Math.min(height * 0.6, height - panel.top)
    else if (panel) free.left = panel.right
    if (card?.height) {
      if (sheet && card.right > width / 2 && card.left < width / 2) free.top = Math.min(height * 0.3, card.bottom)
      else free.right = width - card.left
    }
    container.style.setProperty('--sheet', `${free.bottom}px`)
    return free
  }
  /** Closer on a big free area, further on a small one. */
  const zoomFor = (base: number, free = padding()) => {
    const side = Math.min(container.clientWidth - free.left - free.right, container.clientHeight - free.top - free.bottom)
    return base + Math.max(-1.1, Math.min(1, Math.log2(Math.max(side, 1) / 640)))
  }

  /** Flies to a stop a moment later, so the card for it is on screen and can be measured. `base` is how close. */
  const fly = (at: Move, closeness: number) => {
    base = closeness
    clearTimeout(flight)
    flight = window.setTimeout(() => {
      const free = padding()
      map.flyTo({ center: [at.lon, at.lat], zoom: zoomFor(base, free), padding: free, duration: still() ? 0 : 1200 })
    }, 60)
  }

  /** A `grow` under 1 draws the last leg part of the way, so a new move seems to travel. */
  const draw = (shown = legs.length, grow = 1) => {
    if (!ready) return
    let tip: LonLat | undefined
    set('route', legs.slice(0, shown).map((path, i) => {
      const part = i === shown - 1 ? path.slice(0, Math.max(2, Math.ceil(path.length * grow))) : path
      if (i === shown - 1 && grow < 1) tip = part.at(-1)
      return line(part, { by: stops[i + 1].by })
    }))
    set('rider', tip ? [point(tip, { by: stops[shown].by })] : [])
    set('stops', stops.slice(0, shown + (grow < 1 ? 0 : 1)).map((s, i) => point([s.lon, s.lat], { by: s.by, n: i, label: s.name })))
  }
  const drawExtras = () => {
    if (!ready) return
    set('ghost-line', friend.length > 1 ? [line(friend.slice(1).reduce<LonLat[]>((path, p) => path.concat(arc(path.at(-1)!, p)), [friend[0]]))] : [])
    set('ghost', friend.map((p) => point(p)))
    set('glow', halo ? [point(halo)] : [])
  }
  const animate = (ms: number, step: (t: number) => void) => {
    cancelAnimationFrame(frame)
    const from = performance.now()
    const run = (now: number) => {
      const t = still() ? 1 : Math.min(1, (now - from) / ms)
      step(t)
      if (t < 1) frame = requestAnimationFrame(run)
    }
    frame = requestAnimationFrame(run)
  }
  const stopSpin = () => { spinning = false; cancelAnimationFrame(spin) }
  const turn = () => {
    if (!spinning) return
    const c = map.getCenter()
    map.jumpTo({ center: [c.lng + 0.06, c.lat] })
    spin = requestAnimationFrame(turn)
  }

  /** Re-centres on the latest stop after the free area has changed. */
  const refit = () => {
    if (!ready) return
    clearTimeout(flight)
    flight = window.setTimeout(() => {
      const free = padding()
      const last = stops.at(-1)
      map.easeTo({ ...(last && { center: [last.lon, last.lat] }), zoom: zoomFor(last ? base : 1.6, free), padding: free, duration: 0 })
    }, 60)
  }
  // turning the device or resizing the window
  map.on('resize', refit)

  map.on('load', () => {
    paper(map)
    map.setProjection({ type: 'globe' })
    for (const id of ['glow', 'ghost-line', 'ghost', 'route', 'stops', 'rider']) map.addSource(id, { type: 'geojson', data: collection([]) })
    map.addLayer({ id: 'glow', type: 'circle', source: 'glow', paint: { 'circle-color': '#f2a93b', 'circle-radius': 60, 'circle-blur': 0.8, 'circle-opacity': 0.75 } })
    map.addLayer({ id: 'ghost-line', type: 'line', source: 'ghost-line', paint: { 'line-color': '#7c3aed', 'line-width': 2, 'line-opacity': 0.45, 'line-dasharray': [2, 2] } })
    map.addLayer({ id: 'ghost', type: 'circle', source: 'ghost', paint: { 'circle-color': '#7c3aed', 'circle-radius': 4, 'circle-opacity': 0.55 } })
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': byPlayer, 'line-width': 3 } })
    map.addLayer({ id: 'dots', type: 'circle', source: 'stops', paint: { 'circle-color': byPlayer, 'circle-radius': 7, 'circle-stroke-color': '#fffaf0', 'circle-stroke-width': 2.5 } })
    map.addLayer({ id: 'rider', type: 'circle', source: 'rider', paint: { 'circle-color': '#fffaf0', 'circle-radius': 6, 'circle-stroke-color': byPlayer, 'circle-stroke-width': 4 } })
    map.addLayer({ id: 'names', type: 'symbol', source: 'stops', layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'symbol-sort-key': ['-', 0, ['get', 'n']] }, paint: { 'text-color': '#2b2620', 'text-halo-color': '#fffaf0', 'text-halo-width': 2 } })
    map.on('click', 'dots', (e) => onPin(Number(e.features![0].properties.n)))
    map.on('mouseenter', 'dots', () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', 'dots', () => (map.getCanvas().style.cursor = ''))
    // on small screens the credits start folded behind their (i) button, so they do not cover the map
    if (container.clientWidth < 700 || container.clientHeight <= 500) container.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
    ready = true
    refit()
    draw()
    drawExtras()
  })
  map.on('error', () => { if (!map.isStyleLoaded()) onFail() })
  for (const event of ['mousedown', 'touchstart', 'wheel'] as const) map.on(event, stopSpin)
  return {
    refit,
    /** Only a newly added stop is flown to; any other change redraws in place, so a re-render never re-flies. */
    show(next: Move[]) {
      cancelAnimationFrame(frame)
      const added = next.length === stops.length + 1 && next.length > 1
      const fresh = next[0]?.id !== stops[0]?.id || next.length < stops.length
      stops = next
      legs = next.slice(1).map((s, i) => arc([next[i].lon, next[i].lat], [s.lon, s.lat]))
      const last = next.at(-1)
      if (!last) return draw(), refit()
      if (!added && !fresh) return draw()
      stopSpin()
      fly(last, 2.3)
      if (added) animate(1000, (t) => draw(legs.length, t))
      else draw()
    },
    /** Shows one place on its own, from the look-up tab: a country from afar, a city close. */
    focus(at: Move) {
      cancelAnimationFrame(frame)
      stopSpin()
      stops = [at]
      legs = []
      draw()
      fly(at, [2.3, 3.2, 4.2][at.kind])
    },
    ghost(path: LonLat[]) { friend = path; drawExtras() },
    glow(at: LonLat | null) {
      halo = at
      drawExtras()
      if (at) map.easeTo({ center: at, duration: still() ? 0 : 800 })
    },
    /** Spins where nothing needs attention: the start screen and the computer's turn. */
    idle(on: boolean) {
      if (on === spinning) return
      if (!on) return stopSpin()
      if (still()) return
      spinning = true
      spin = requestAnimationFrame(turn)
    },
    /** The result screen replays the route so the game ends as a story, not a score. */
    replay() {
      if (!ready || !legs.length) return
      stopSpin()
      const per = Math.min(700, 5000 / legs.length)
      let shown = -1
      animate(per * legs.length, (t) => {
        const at = t * legs.length
        const leg = Math.min(legs.length - 1, Math.floor(at))
        if (leg !== shown) {
          shown = leg
          map.easeTo({ center: [stops[leg + 1].lon, stops[leg + 1].lat], zoom: zoomFor(1.7), padding: padding(), duration: per })
        }
        draw(leg + 1, t === 1 ? 1 : at - leg)
      })
    },
    /** Flat map, not the globe: a saved picture has to show the whole route at once. */
    async picture(caption: string) {
      if (!ready || stops.length < 2) return
      stopSpin()
      cancelAnimationFrame(frame)
      draw()
      const view = { center: map.getCenter(), zoom: map.getZoom() }
      const bounds = new LngLatBounds()
      for (const leg of legs) for (const p of leg) bounds.extend(p)
      map.setProjection({ type: 'mercator' })
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 })
      map.fitBounds(bounds, { padding: 60, maxZoom: 5, duration: 0 })
      await map.once('idle')
      const source = map.getCanvas()
      const scale = source.width / container.clientWidth
      const out = document.createElement('canvas')
      out.width = source.width
      out.height = source.height + 70 * scale
      const g = out.getContext('2d')!
      g.fillStyle = '#fffaf0'
      g.fillRect(0, 0, out.width, out.height)
      g.drawImage(source, 0, 0)
      g.fillStyle = '#2b2620'
      g.font = `600 ${18 * scale}px Georgia, serif`
      g.fillText(caption, 16 * scale, source.height + 30 * scale)
      g.fillStyle = '#6b6456'
      g.font = `${11 * scale}px system-ui, sans-serif`
      g.fillText('Places: GeoNames (CC BY 4.0). Map: OpenFreeMap, OpenMapTiles, OpenStreetMap.', 16 * scale, source.height + 54 * scale)
      const blob = await new Promise<Blob | null>((done) => out.toBlob(done, 'image/png'))
      if (blob) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'atlas-duel-route.png'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }
      map.setProjection({ type: 'globe' })
      map.jumpTo({ ...view, padding: padding() })
    },
    remove() {
      stopSpin()
      cancelAnimationFrame(frame)
      clearTimeout(flight)
      map.remove()
    },
  }
}
