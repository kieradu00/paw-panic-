// Pointy-top axial coordinates. World positions remain continuous.
const radius = 39
const islandRadius = 3
const origin = { x: 320, y: 200 }
const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
const centers = []
const indices = new Map()
const key = (q, r) => q + ',' + r

for (let r = -islandRadius; r <= islandRadius; r++) {
  for (let q = -islandRadius; q <= islandRadius; q++) {
    if (Math.abs(q + r) > islandRadius) continue
    indices.set(key(q, r), centers.length)
    centers.push({
      q, r,
      x: origin.x + radius * Math.sqrt(3) * (q + r / 2),
      y: origin.y + radius * 1.5 * r
    })
  }
}

const neighbors = centers.map(({ q, r }) => directions
  .map(([dq, dr]) => indices.get(key(q + dq, r + dr)))
  .filter(index => index !== undefined))

function tileAt(x, y) {
  const r = (y - origin.y) / (1.5 * radius)
  const q = (x - origin.x) / (Math.sqrt(3) * radius) - r / 2
  const s = -q - r
  let roundedQ = Math.round(q)
  let roundedR = Math.round(r)
  const roundedS = Math.round(s)
  const errorQ = Math.abs(roundedQ - q)
  const errorR = Math.abs(roundedR - r)
  const errorS = Math.abs(roundedS - s)
  if (errorQ > errorR && errorQ > errorS) roundedQ = -roundedR - roundedS
  else if (errorR > errorS) roundedR = -roundedQ - roundedS
  return indices.get(key(roundedQ, roundedR)) ?? -1
}

module.exports = { radius, centers, neighbors, tileAt }
