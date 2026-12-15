import { colors, hairPalette } from './kit.mjs'

// All drawings share a 100-unit artboard. The canvas only paints the part
// being chosen. Keep the top right corner free for the selection check.
const fur = { 'Boh Boh': '#fff0cf', Yuzu: '#c18a58' }
const originalHair = {
  Fashion: '#30282b',
  DJ: '#9277cd',
  Runner: '#713f29',
  'Muay Thai': '#432727',
  Tech: '#38272a',
  Yuzu: '#75492d',
  'Boh Boh': '#674335',
}
const faces = {
  Fashion: '#ce8a57',
  Tech: '#f3bb8d',
  'Muay Thai': '#bc7549',
  Runner: '#ebaa74',
  DJ: '#ffdcac',
  ...fur,
}
const indigo = '#253252',
  orange = '#f67b27',
  cream = '#fff7de',
  wine = '#b9302e'
const originalFabric = {
  Fashion: indigo,
  Tech: '#eea832',
  'Muay Thai': '#35366d',
  DJ: '#483b61',
  Runner: '#21a794',
  ...fur,
}

function match(part, r) {
  const seat = !!fur[r.outfit] || r.outfit === 'Tech'
  if (part === 'hat')
    return (
      { Runner: 'Track cap', DJ: 'Headphones', Tech: 'Glasses', 'Muay Thai': 'Headband' }[r.head] ||
      'Auto'
    )
  if (part === 'prop') return { DJ: 'Record', Fashion: 'Keys' }[r.outfit] || 'Auto'
  if (part === 'bottoms') return seat && r.shoes !== 'Matching' ? 'DJ' : r.outfit
  if (part === 'shoes') return seat && r.bottoms !== 'Matching' ? 'DJ' : r.outfit
}
export function drawCatalog(nodes, r) {
  for (const tile of nodes) {
    const { part, pick } = tile.closest('button').dataset
    const type = pick === 'Matching' ? match(part, r) : pick
    const color =
      part === 'outfit' || (part === 'bottoms' && pick === 'Matching') ? colors[r.color] : null
    const guide = ['style', 'expression', 'mouth'].includes(part) ? r.head : ''
    const key = [part, type, guide, color, part === 'style' ? r.hair : ''].join('/')
    if (tile.dataset.art === key) continue
    tile.width = tile.height = 224
    const ctx = tile.getContext('2d')
    ctx.scale(2.24, 2.24)
    illustrate(ctx, part, type, guide, color, hairPalette[r.hair])
    tile.dataset.art = key
  }
}
function illustrate(ctx, part, pick, head, color, dye) {
  const ink = '#493331',
    bone = '#ddd9ca',
    line = '#838274',
    blush = '#e7976e'
  ctx.lineCap = ctx.lineJoin = 'round'
  function oval(x, y, rx, ry, color, edge, width = 1.8) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    if (color) {
      ctx.fillStyle = color
      ctx.fill()
    }
    if (edge) {
      ctx.lineWidth = width
      ctx.strokeStyle = edge
      ctx.stroke()
    }
  }
  function stroke(path, color, width) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke(new Path2D(path))
  }
  function shape(path, color, edge, width = 1) {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path))
    if (edge) stroke(path, edge, width)
  }
  function mirror(draw) {
    ctx.save()
    draw()
    ctx.translate(100, 0)
    ctx.scale(-1, 1)
    draw()
    ctx.restore()
  }
  function star(x, y, size, tint) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    shape('M0 -1 Q.12 -.18 .72 0Q.12 .18 0 1Q-.12 .18 -.72 0Q-.12 -.18 0 -1', tint)
    ctx.restore()
  }
  function catEars(name) {
    mirror(() => {
      shape('M14 44Q10 13 17 13Q26 14 38 29Z', name === 'Yuzu' ? '#7d4b34' : '#99532d')
      shape('M18 38L18 19L31 31Z', '#f7a786')
    })
  }
  function eyes(name, mood) {
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(50 + s * 19, mood === 'Curious' ? 50 - s * 2 : 50)
      if (mood === 'Happy') {
        stroke('M-11 4Q0 -13 11 4', '#482d24', 4.4)
        ctx.restore()
        continue
      }
      if (mood === 'Sleepy') ctx.scale(1, 0.48)
      if (mood === 'Curious') ctx.scale(1, s < 0 ? 0.84 : 1.17)
      if (fur[name] || name === 'DJ' || name === 'Runner') {
        stroke(name === 'Runner' ? 'M-11 3Q0 -12 11 3' : 'M-11 -2Q0 8 11 -2', '#482d24', 4.2)
      } else {
        oval(0, 0, 11, 11.5, cream, '#452d26', 1.6)
        oval(-s * 1.5, 0, 8.6, 11, '#302026')
        oval(-3, -5, 1.35, 1.35, '#ffffff90')
        if (name === 'Muay Thai') stroke(s > 0 ? 'M-9 -12L9 -19' : 'M-9 -19L9 -12', ink, 3.4)
      }
      ctx.restore()
    }
  }
  if (pick === 'None' || pick === 'Auto') {
    if (pick === 'Auto')
      stroke(
        'M30 52L30 38Q30 32 36 32H63L57 26M63 32L57 38 M70 48L70 62Q70 68 64 68H37L43 74 M37 68L43 62',
        line,
        3.8,
      )
    else {
      oval(50, 50, 22, 22, null, line, 3)
      stroke('M35 65L65 35', line, 3)
    }
  } else if (part === 'head') {
    const face = faces[pick]
    if (fur[pick]) catEars(pick)
    else mirror(() => oval(17, 56, 5, 7, face, '#70492e44', 1.4))
    oval(50, 51, 34, 31, face, '#643a2e30', 1.5)
    if (pick === 'Boh Boh') {
      shape('M16 48Q19 23 48 20Q48 35 35 42L30 45Q23 48 16 48', '#d9803a')
      shape('M48 20Q67 18 78 33Q59 37 48 20', '#694337')
    }
    if (pick === 'Yuzu') {
      for (let i = -1; i <= 1; i++) {
        ctx.save()
        ctx.translate(50 + i * 11, 22 + Math.abs(i) * 3)
        ctx.rotate(-i * 0.12)
        shape('M-3 0Q-3 16 0 17Q3 16 3 0Z', '#75432d')
        ctx.restore()
      }
    }
    ctx.save()
    ctx.translate(17, 22)
    ctx.scale(0.66, 0.66)
    eyes(pick, 'Original')
    ctx.restore()
    if (fur[pick]) {
      oval(50, 63, 2, 1.5, ink)
      stroke('M44 65q3 4 6 0q3 4 6 0', ink, 1.4)
      mirror(() => stroke('M21 59l7 2M22 65l6 -1', ink, 1.5))
    } else if (pick === 'Runner') oval(50, 65, 4, 3, ink)
    else stroke('M46 65q4 3 8 0', ink, 1.7)
  } else if (part === 'style') {
    const fill = dye || originalHair[head]
    const cat = fur[head]
    const crop = pick === 'Crop'
    if (pick === 'Buns')
      mirror(() => {
        oval(25, 31, 13, 14, fill)
        stroke('M16 32Q17 22 25 21', '#ffffff2e', 2.3)
      })
    if (cat) catEars(head)
    if (pick === 'Bob') shape('M18 41Q13 72 21 78Q35 85 50 80Q65 85 79 78Q87 72 82 41Z', fill)
    else if (!crop && !cat && head === 'Fashion')
      mirror(() => shape('M18 43Q21 69 13 69Q20 77 29 71L35 52Z', fill))
    oval(50, 53, 29, 29, '#e7e6dc', '#bcbcb0', 1.5)
    if (cat && !crop) {
      if (head === 'Yuzu') stroke('M41 26l2 9M50 24v13M59 26l-2 9', fill, 3.5)
      else shape('M22 49Q26 24 51 24Q49 38 22 49', fill)
    } else {
      const crown = 'M19 60C8 30 25 15 48 15C74 13 91 32 81 60'
      const bangs = crop
        ? 'L76 42Q49 29 24 42Z'
        : head === 'Muay Thai'
          ? 'L71 37L60 46L55 36L42 44L38 39L23 53Z'
          : 'L72 43Q61 41 52 31Q48 41 38 46L40 38Q35 45 29 46Z'
      shape(crown + bangs, fill)
      if (!crop) {
        stroke('M28 34Q32 23 46 21M48 22Q43 32 31 40M54 22Q61 32 70 35', '#ffffff22', 2.1)
        if (head === 'Muay Thai') shape('M26 26Q24 13 32 17L40 21Q42 6 52 16Q61 11 64 22Z', fill)
      }
    }
  } else if (part === 'expression') {
    eyes(head, pick)
  } else if (part === 'mouth') {
    if (pick === 'Surprised') oval(50, 50, 9, 12, '#69312c')
    else if (pick === 'Smile') stroke('M25 41Q50 71 75 41', '#69312c', 6)
    else if (pick === 'Pout') stroke('M29 55Q50 38 71 55', '#69312c', 6)
    else if (head === 'Runner') {
      oval(50, 50, 14, 12, ink)
      oval(50, 55, 8, 4, '#eb9076')
    } else if (fur[head]) stroke('M26 49Q38 62 50 45Q62 62 74 49', ink, 4)
    else stroke('M35 47Q50 57 65 47', '#69312c', 4.7)
  } else if (part === 'outfit') {
    const swatch = color || originalFabric[pick]
    const trim = '#13111d33'
    if (['Tech', 'DJ', 'Fashion'].includes(pick) || fur[pick]) {
      const jumper =
        'M35 20Q50 16 65 20Q80 22 85 40L91 67Q87 73 77 73L71 55L72 78Q51 86 28 78L29 55L23 73Q13 73 9 67L15 40Q20 22 35 20Z'
      if (pick === 'Tech') oval(50, 26, 23, 16, '#b56d26')
      shape(jumper, swatch, '#58403026', 1.3)
      stroke('M30 78Q50 83 70 78 M12 68L21 71 M79 71L88 68', trim, 5)
      stroke('M35 21Q50 36 65 21', trim, 6)
      if (pick === 'DJ') {
        stroke('M50 30L50 75', '#ac96d1', 1.8)
        oval(50, 38, 1.8, 3, '#e1d9fb')
      } else if (pick === 'Fashion') {
        shape('M31 21L39 16L50 26L37 34ZM69 21L61 16L50 26L63 34Z', '#ffffff26')
        stroke('M50 27V77M31 42H44L43 52L37 55L32 52ZM56 42H69L68 52L62 55L57 52Z', '#fff2c372', 1)
        for (let y = 32; y < 76; y += 10) oval(50, y, 1.4, 1.4, '#e5ddd2')
        star(62, 47, 3.5, '#ffbb29')
      } else if (pick === 'Tech') {
        stroke('M43 27L41 45M57 27L59 42', cream, 2.4)
        shape('M38 54H62L67 69H33Z', trim)
      } else {
        if (pick === 'Yuzu') shape('M36 26Q50 33 64 26L67 40L50 64L33 40Z', cream)
        stroke('M33 21Q50 35 67 21', pick === 'Boh Boh' ? orange : '#28886b', 6)
        star(50, 33, 6, '#ecad29')
      }
    } else {
      const tank = pick === 'Muay Thai'
      shape('M21 79L23 44Q32 37 30 18L40 16Q50 35 60 16L70 18Q68 37 77 44L79 79Q53 87 21 79', swatch)
      stroke('M22 44Q32 37 30 18 M70 18Q68 37 78 44 M40 16Q50 35 60 16', tank ? trim : '#c4e83f', 3.4)
      stroke('M24 77Q48 83 76 77', trim, 1.6)
      if (tank) star(50, 51, 17, '#ffba34')
      else {
        ctx.fillStyle = cream
        ctx.fillRect(34, 39, 32, 26)
        ctx.fillStyle = orange
        ctx.fillRect(34, 39, 32, 5)
        stroke('M40 48H47V60H40ZM52 48H60L55 60', '#20303b', 2.6)
      }
    }
  } else if (part === 'bottoms') {
    const skirt = pick === 'Skirt'
    const shorts = ['Shorts', 'Runner', 'Muay Thai'].includes(pick)
    const fight = pick === 'Muay Thai'
    const denim = ['Jeans', 'Fashion', 'Tech'].includes(pick)
    const fabric = skirt
      ? wine
      : fight
        ? color || '#284080'
        : shorts
          ? '#126352'
          : denim
            ? color || indigo
            : fur[pick]
              ? color || fur[pick]
              : '#433957'
    if (skirt) {
      shape('M28 23H72L86 71Q53 81 14 71Z', fabric)
      for (let i = -3; i <= 3; i++) stroke(`M${50 + i * 5} 30L${50 + i * 9} 72`, '#580c1a50', 2.5)
      stroke('M17 67Q50 75 83 67', cream, 2.6)
      stroke('M29 27H71', '#781d2c', 5)
    } else {
      const top = shorts ? 26 : 18
      const bottom = shorts ? 69 : 81
      ctx.translate(0, top)
      mirror(() => {
        shape(
          `M50 0H23L17 ${bottom - top - 3}Q32 ${bottom - top + 2} 46 ${bottom - top}L50 26Z`,
          fabric,
          '#11111c22',
          1,
        )
        stroke(
          `M20 ${bottom - top - 5}L44 ${bottom - top - 3}`,
          denim ? '#afa899' : fight ? '#eeac44' : '#00000022',
          denim ? 6 : 3,
        )
        stroke('M24 9Q28 18 35 10', '#ffffff58', 1.3)
      })
      stroke('M25 3H75', fight ? '#edac3d' : '#17171b3a', 7)
      stroke('M50 6V24', '#14112344', 2)
      if (denim) oval(50, 4, 1.5, 1.5, '#ede0bd')
      if (fight) stroke('M24 3H76', wine, 3)
    }
  } else if (part === 'shoes') {
    const boot = pick === 'Boots'
    const runner = pick === 'Trainers' || pick === 'Runner'
    const high = pick === 'High tops' || pick === 'DJ'
    const fighter = pick === 'Muay Thai'
    const shoe = runner
      ? orange
      : high
        ? '#8271b8'
        : fighter
          ? '#c8824d'
          : pick === 'Tech'
            ? cream
            : '#302930'
    for (let i = 0; i < 2; i++) {
      ctx.save()
      ctx.translate(i ? 53 : 12, i ? 45 : 36)
      if (fur[pick]) {
        oval(16, 9, 14, 16, cream, '#8a684b', 1.5)
        oval(16, 15, 7, 4, blush)
        for (let j = -1; j <= 1; j++) oval(16 + 7 * j, 5 + Math.abs(j) * 2, 2.6, 3, blush)
      } else {
        const sole = runner ? '#aaca3c' : high ? '#4c377d' : fighter ? '#ae693a' : '#805339'
        shape('M1 14H37V21Q27 27 5 24Q0 24 1 14Z', sole)
        const top = boot ? -12 : high ? -6 : 0
        shape(`M1 17Q-1 10 10 7L18 ${top}H36L37 18Q12 23 1 17Z`, shoe, '#231c2933', 1)
        oval(26.7, top, 9.4, 3.2, fighter ? wine : '#20192c99', fighter ? wine : shoe, 2.2)
        if (boot || fighter)
          stroke(
            `M18 ${top + 5}Q26 ${top + 8} 36 ${top + 5}`,
            fighter ? wine : '#864b36',
            fighter ? 7 : 2.2,
          )
        if (runner || pick === 'Tech') stroke('M12 9L21 10M15 6L24 7', runner ? cream : '#b19969', 1.7)
        if (runner) stroke('M25 14L34 8', '#bddc29', 2.6)
      }
      ctx.restore()
    }
  } else if (part === 'prop') {
    if (pick === 'Record') {
      oval(50, 50, 33, 33, '#211f29')
      for (let n = 18; n < 32; n += 3) oval(50, 50, n, n, null, '#494652', 0.8)
      oval(50, 50, 13, 13, orange)
      oval(50, 50, 2, 2, ink)
      star(50, 43, 3.5, cream)
    } else {
      ctx.save()
      ctx.translate(43, 30)
      ctx.rotate(-0.36)
      oval(0, 0, 11, 15, null, '#615b54', 5)
      oval(0, 0, 11, 15, null, '#dbd4bb', 2)
      oval(0, 18, 6, 6, null, '#615b54', 2.6)
      stroke('M3 21L13 45L18 43', '#72695a', 4)
      oval(-4, 27, 6, 8, '#352931')
      oval(3, 28, 4, 5, '#ffb53b')
      shape('M-11 35Q-3 23 4 35L2 49H-9Z', '#a2cc31', '#709920', 1.3)
      ctx.restore()
    }
  } else if (part === 'hat') {
    if (pick === 'Headphones') {
      stroke('M19 56C14 7 86 7 81 56', '#3e3653', 8)
      stroke('M18 45C22 11 78 11 82 45', '#ad99dc', 4.5)
      mirror(() => {
        oval(26, 63, 12, 17, '#292532')
        oval(20, 62, 10, 16, '#7961ab')
        oval(20, 62, 7, 13, '#69549d', '#b9a7ee', 1.4)
        star(20, 62, 6, '#ffdc56')
      })
    } else if (pick === 'Glasses') {
      mirror(() => {
        oval(30, 53, 16, 15, null, '#322633', 4.4)
        stroke('M15 49L9 38', ink, 3)
      })
      stroke('M46 49Q50 46 54 49', '#322633', 3.5)
    } else if (pick === 'Track cap') {
      shape('M17 55Q18 21 51 21Q81 22 84 55Z', '#25a48a')
      stroke('M19 55H82', '#bedd41', 6)
      shape('M14 55Q4 69 26 72Q51 73 80 58Z', '#176455')
      stroke('M20 68Q37 74 70 61', '#acd033', 2)
      oval(51, 21, 5, 3, '#19a288')
      star(41, 39, 7, cream)
    } else {
      const braid = 'M18 55C10 30 86 30 82 48Q78 63 18 55'
      stroke('M20 52L11 70M24 52L19 78', wine, 4)
      stroke(braid, wine, 7)
      ctx.setLineDash([4, 5])
      stroke(braid, cream, 3)
    }
  } else if (part === 'detail') {
    oval(50, 52, 32, 28, '#e4e1d6', '#bab7aa', 1.5)
    for (const s of [-1, 1]) {
      oval(50 + s * 13, 50, 2.6, 3.4, '#99968b')
      if (pick === 'Freckles')
        for (const [x, y] of [
          [12, 62],
          [19, 58],
          [24, 63],
        ])
          oval(50 + s * x, y, 2.1, 2.1, '#8d472a')
    }
    if (pick === 'Flower') {
      for (let i = 0; i < 6; i++)
        oval(
          29 + 10 * Math.cos((i * Math.PI) / 3),
          32 + 10 * Math.sin((i * Math.PI) / 3),
          6.9,
          6.9,
          '#fffdf2',
          '#dbd6bf',
          0.8,
        )
      oval(29, 32, 6, 6, '#ff821e')
    }
  } else if (part === 'body' || part === 'pose') {
    const [width, height] = { Tiny: [0.93, 0.8], Tall: [0.938, 1.17], Chunky: [1.18, 0.915] }[pick] || [
      1, 1,
    ]
    const [tilt, dx, dy] = {
      'Head tilt': [-0.29, -3, 0],
      'Looking up': [0.1, 6, -8],
      Shy: [0.18, -6, 6],
      Hop: [-0.16, 1, -3],
    }[pick] || [0, 0, 0]
    const hop = pick === 'Hop'
    oval(50, 87, 18, 2.5, '#d4d2c6')
    ctx.save()
    ctx.translate(50, hop ? 77 : 86)
    if (hop) ctx.rotate(0.11)
    ctx.save()
    ctx.scale(width, height)
    for (const s of [-1, 1]) {
      stroke(`M${s * 6} -15L${s * 7} -4`, line, 12)
      stroke(`M${s * 6} -15L${s * 7} -4`, bone, 9)
      const arm = `M${s * 10} -28L${s * 17} -14`
      stroke(arm, line, 10)
      stroke(arm, bone, 7)
    }
    ctx.fillStyle = bone
    ctx.lineWidth = 1.7
    ctx.strokeStyle = line
    ctx.beginPath()
    ctx.roundRect(-13, -35, 26, 25, 9)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    ctx.translate(0, -32 * height)
    ctx.rotate(tilt)
    oval(0, -15, 21, 19, part === 'body' ? '#f4f3ed' : '#edeadf', line, 1.6)
    if (part === 'pose') {
      for (const s of [-1, 1]) {
        oval(dx + s * 8, dy - 15, 2.2, 3, ink)
        if (pick === 'Shy') oval(dx + s * 11, dy - 10, 3, 1.65, blush)
      }
      stroke(`M${dx - 3} ${dy - 9} q3 3 6 0`, ink, 1.7)
    }
    ctx.restore()
    if (hop) stroke('M29 76l-5 6 M34 78l-1 5', line, 1.8)
  }
}
