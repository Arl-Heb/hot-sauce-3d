import * as THREE from 'three'

const FONT = '"Holtwood One SC", Georgia, serif'

// The big headline sits inside the 3D scene, between the wall and the bottle, so
// the bottle really does stand in front of it and drops its shadow on the letters.
// The real <h1> is still in the page for screen readers and search
export function makeWord(text: string, colour: string) {
  const EM = 420, c = document.createElement('canvas')
  let g = c.getContext('2d')!
  g.font = `${EM}px ${FONT}`
  const m = g.measureText(text)
  const pad = 6
  const left = m.actualBoundingBoxLeft + pad, right = m.actualBoundingBoxRight + pad
  const up = m.actualBoundingBoxAscent + pad, down = m.actualBoundingBoxDescent + pad
  c.width = Math.ceil(left + right); c.height = Math.ceil(up + down)
  g = c.getContext('2d')!
  // White letters on black, used as a stencil. The colour comes from the material, so
  // the edges stay clean however big or small it's drawn
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#fff'; g.font = `${EM}px ${FONT}`; g.fillText(text, left, up)
  const alphaMap = new THREE.CanvasTexture(c)
  alphaMap.anisotropy = 4
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: colour, alphaMap, transparent: true, depthWrite: false, toneMapped: false }))
  mesh.renderOrder = -7
  return { mesh, w: c.width / EM, h: c.height / EM } // size in ems
}

// The red sign, with the words drawn around the edge one letter at a time
export function makeSign(small: boolean) {
  // Drawn at 2048 and shrunk to half on phones, where that's still sharper than the screen
  const S = 2048, k = small ? 0.5 : 1, c = document.createElement('canvas'); c.width = c.height = S * k
  const g = c.getContext('2d')!, TAU = Math.PI * 2
  g.scale(k, k)
  g.fillStyle = '#c5180f'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 4, 0, TAU); g.fill()
  g.strokeStyle = '#ffc928'; g.lineWidth = 9
  for (const r of [S / 2 - 48, S / 2 - 296]) { g.beginPath(); g.arc(S / 2, S / 2, r, 0, TAU); g.stroke() }
  g.fillStyle = '#ffc928'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = `176px ${FONT}`
  const letters = [...'ORIGINAL ✦ HOT SAUCE ✦ '.repeat(2)], R = S / 2 - 172
  const widths = letters.map((ch) => g.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0)
  let a = 0
  letters.forEach((ch, i) => {
    const w = (widths[i] / total) * TAU
    g.save(); g.translate(S / 2, S / 2); g.rotate(a + w / 2); g.fillText(ch, 0, -R); g.restore()
    a += w
  })
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = small ? 2 : 8
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(3.3, 96), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }))
  mesh.renderOrder = -6
  return mesh
}
