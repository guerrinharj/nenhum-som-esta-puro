import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { draw, clamp } from './core'
export function room(canvas, c, click, refresh) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true }),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(54, 1, 0.03, 200),
    ortho = new T.OrthographicCamera(),
    orbit = new OrbitControls(cam, canvas)
  gl.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  orbit.enablePan = false
  orbit.maxPolarAngle = Math.PI / 2 - 0.01
  let view = 'Pessoa',
    eye: T.PerspectiveCamera | T.OrthographicCamera = cam,
    stage = new T.Group(),
    actors = new Map(),
    fields = [],
    floor
  scene.add(stage, new T.HemisphereLight(0xffffff, 0x333333, 1))
  let key = new T.DirectionalLight(0xffffff, 3.5)
  key.position.set(-3, 4, -4)
  scene.add(key)
  const map = new Map()
  function material(col) {
    if (typeof col !== 'number') return col
    if (!map.has(col))
      map.set(col, new T.MeshStandardMaterial({ color: col, roughness: 0.8 }))
    return map.get(col)
  }
  function mesh(group, geo, col, x = 0, y = 0, z = 0) {
    let m = new T.Mesh(geo, material(col))
    m.position.set(x, y, z)
    group.add(m)
    return m
  }
  function box(g, x, y, z, w, h, d, col) {
    return mesh(g, new T.BoxGeometry(w, h, d), col, x, y, z)
  }
  function clear(group) {
    group.traverse((m) => {
      m.geometry?.dispose()
      if (m.material && ![...map.values()].includes(m.material)) {
        if (m.material.map !== screen) m.material.map?.dispose()
        m.material.dispose()
      }
    })
    group.clear()
  }
  const sheet = document.createElement('canvas')
  sheet.width = 3072
  sheet.height = 768
  let screen = new T.CanvasTexture(sheet)
  function plane(w, h, x, y, z, rx, ry, type) {
    let mat = new T.ShaderMaterial({
      uniforms: { size: { value: new T.Vector2(w, h) }, kind: { value: type } },
      vertexShader: `
varying vec2 u;
void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,
      fragmentShader: `
varying vec2 u; uniform vec2 size;uniform float kind;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.31,289.1)))*43758.54);}
void main(){
vec2 p=(u-.5)*size;
float grain=hash(floor(p*155.))-.5;
vec2 q=abs(fract(p/2.)-.5);
float joint=smoothstep(.495,.5,max(q.x,q.y));
float l=.09;
if(kind==0.){
l=.118+.135*exp(-abs(p.x)*.49)*(.7+.3*cos(p.y))+.055*exp(-abs(p.y-4.)*.5);
l+=.08*exp(-length(vec2(abs(p.x)-4.,abs(p.y)-3.))*.8);
l+=.025*hash(floor(p*vec2(10.,43.)));
}else if(kind==1.){
float dx=abs(fract((p.x+2.)/4.)-.5)*4.;
l=.073+.225*exp(-dx*dx/(.18+2.*(1.-u.y)))*sin(3.14*pow(u.y,1.7));
l*=.64+.36*sin(3.14*u.y);
}else{l=.072+.027*cos(p.x*3.14159);}
l+=grain*.064-joint*.035;
gl_FragColor=vec4(vec3(l),1.);
}`,
    })
    let m = mesh(stage, new T.PlaneGeometry(w, h), mat, x, y, z)
    m.rotation.set(rx, ry, 0)
    return m
  }
  const basic = (color) => new T.MeshBasicMaterial({ color })
  function rebuild() {
    clear(stage)
    fields = []
    let { width: w, length: d, height: h } = c
    floor = plane(w, d, 0, 0, 0, -Math.PI / 2, 0, 0)
    plane(w, d, 0, h, 0, Math.PI / 2, 0, 2)
    for (let s of [-1, 1]) {
      plane(d, h, (s * w) / 2, h / 2, 0, 0, (-s * Math.PI) / 2, 1)
      plane(w, h, 0, h / 2, (s * d) / 2, 0, s < 0 ? 0 : Math.PI, 1)
      for (let b of [-1, 1]) {
        let x = s * w * 0.4,
          z = b * d * 0.41
        box(stage, x, 0.58, z, 0.045, 1.16, 0.045, 0x222222)
        box(stage, x, 0.018, z, 0.49, 0.035, 0.45, 0x171717)
        box(stage, x, 1.46, z, 0.44, 0.77, 0.4, 0x141414)
        for (let [y, r] of [
          [1.34, 0.167],
          [1.68, 0.069],
        ]) {
          mesh(
            stage,
            new T.CircleGeometry(r, 32),
            basic(0x292929),
            x,
            y,
            z - b * 0.204,
          ).rotation.y = b > 0 ? Math.PI : 0
          mesh(
            stage,
            new T.CircleGeometry(r * 0.83, 32),
            basic(0x090909),
            x,
            y,
            z - b * 0.207,
          ).rotation.y = b > 0 ? Math.PI : 0
        }
      }
      for (let k of [0.15, 0.37]) {
        box(stage, s * w * k, h - 0.053, 0, 0.075, 0.1, d, 0x090909)
        for (let i = -6; i <= 6; i += 3) {
          mesh(
            stage,
            new T.CylinderGeometry(0.08, 0.08, 0.15, 16),
            0x111111,
            s * w * k,
            h - 0.16,
            (i * d) / 14,
          )
          mesh(
            stage,
            new T.CircleGeometry(0.067, 16),
            basic(0xffffff),
            s * w * k,
            h - 0.237,
            (i * d) / 14,
          ).rotation.x = Math.PI / 2
        }
      }
    }
    mesh(
      stage,
      new T.PlaneGeometry(w * 0.68, h * 0.78),
      new T.MeshBasicMaterial({ map: screen }),
      0,
      h * 0.52,
      -d / 2 + 0.02,
    )
    for (let f of c.fields) {
      let cv = document.createElement('canvas')
      cv.width = cv.height = f.surface === 'floor' ? 768 : 512
      let g = cv.getContext('2d')
      g.scale(cv.width / 768, cv.width / 768)
      g.translate(384, 384)
      g.strokeStyle = g.fillStyle = 'white'
      g.lineWidth = 2 * c.ink
      let round = ['sphere', 'cylinder'].includes(f.shape)
      for (let i = 0; i < c.rings; i++) {
        let r = 370 - i * 19
        g.beginPath()
        if (round) g.arc(0, 0, r, 0, Math.PI * 2)
        else g.rect(-r, -r, 2 * r, 2 * r)
        g.stroke()
      }
      for (let i = 0; i < 120; i++) {
        if (round) g.fillRect(-1, -370, 2, i % 10 ? 7 : 34)
        g.rotate(Math.PI / 60)
      }
      g.textAlign = 'center'
      g.font = '500 78px Arial'
      g.fillText('H' + String(f.n).padStart(2, '0'), 0, 0)
      g.font = '32px monospace'
      g.fillText(c.f0 * f.n + ' Hz', 0, 54)
      let tex = new T.CanvasTexture(cv)
      tex.anisotropy = 8
      let a = round ? f.r * 2 : f.w,
        b = round ? f.r * 2 : f.d
      let m = mesh(
        stage,
        new T.PlaneGeometry((a * 384) / 370, (b * 384) / 370),
        new T.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
        }),
        f.x,
        f.y,
        f.z,
      )
      let axis = {
        floor: [0, 1, 0],
        ceiling: [0, -1, 0],
        left: [1, 0, 0],
        right: [-1, 0, 0],
        back: [0, 0, -1],
        front: [0, 0, 1],
      }[f.surface]
      let normal = new T.Vector3(...axis)
      m.position.addScaledVector(normal, 0.008)
      m.rotation.fromArray(
        {
          floor: [-Math.PI / 2, 0, 0],
          ceiling: [Math.PI / 2, 0, 0],
          left: [0, Math.PI / 2, Math.PI / 2],
          right: [0, -Math.PI / 2, Math.PI / 2],
          back: [0, Math.PI, 0],
          front: [0, 0, 0],
        }[f.surface],
      )
      let geom =
        f.shape === 'sphere'
          ? new T.SphereGeometry(f.r, 16, 10)
          : f.shape === 'cylinder'
            ? new T.CylinderGeometry(f.r, f.r, f.h, 24)
            : new T.BoxGeometry(a, f.h, b)
      let vol = mesh(
        stage,
        geom,
        new T.MeshBasicMaterial({
          transparent: true,
          wireframe: true,
          opacity: 0.15,
        }),
        f.x,
        f.y,
        f.z,
      )
      vol.quaternion.copy(m.quaternion)
      vol.rotateX(Math.PI / 2)
      if (f.shape !== 'sphere') vol.position.addScaledVector(normal, f.h / 2)
      fields.push({ m, vol, f })
    }
    camera(view)
  }
  function camera(v) {
    view = v
    let { width: w, length: d, height: h } = c
    orbit.enabled = v === 'Orbital'
    eye = ['Topo', 'Axonométrica'].includes(v) ? ortho : cam
    cam.position.set(0, h * 0.72, d * 0.485)
    cam.lookAt(0, 0.63, -0.8)
    if (v === 'Orbital') {
      orbit.target.set(0, 1, 0)
      cam.position.set(4, 5, 8)
      orbit.update()
    }
    ortho.position.fromArray(v === 'Topo' ? [0, 50, 0.001] : [30, 32, 30])
    ortho.lookAt(0, 0, 0)
  }
  let start, drag, editable
  const gestures = new Map()
  function handSide(e) {
    const bounds = canvas.getBoundingClientRect()
    return e.clientX < bounds.left + bounds.width / 2 ? 'left' : 'right'
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (view !== 'Pessoa' || !editable) return
      e.preventDefault()
      const hand = editable[handSide(e)]
      hand[2] = clamp(hand[2] - Math.sign(e.deltaY) * 0.045, -0.45, 0.91)
      refresh()
    },
    { passive: false },
  )
  function pointerRay(e) {
    let b = canvas.getBoundingClientRect(),
      ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - b.left)) / b.width - 1,
        1 - (2 * (e.clientY - b.top)) / b.height,
      ),
      eye,
    )
    return ray
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      start = [e.clientX, e.clientY]
      if (!editable) return
      if (view === 'Pessoa') {
        const side = handSide(e)
        gestures.set(e.pointerId, {
          side,
          owner: editable,
          x: e.clientX,
          y: e.clientY,
          initial: [...editable[side]],
          moved: false,
        })
        canvas.setPointerCapture?.(e.pointerId)
        return
      }
      const group = actors.get(editable.id)
      if (!group?.visible) return
      const hit = pointerRay(e).intersectObjects(
        group.children.filter((m) => m.visible && m.userData.side),
      )[0]
      if (!hit) return
      e.stopImmediatePropagation()
      const origin = hit.object.position.clone()
      drag = {
        side: hit.object.userData.side,
        plane: new T.Plane().setFromNormalAndCoplanarPoint(
          eye.getWorldDirection(new T.Vector3()),
          origin,
        ),
      }
      canvas.setPointerCapture(e.pointerId)
    },
    true,
  )
  canvas.addEventListener('pointermove', (e) => {
    const gesture = gestures.get(e.pointerId)
    if (gesture) {
      if (gesture.owner !== editable || view !== 'Pessoa') return
      const dx = e.clientX - gesture.x,
        dy = e.clientY - gesture.y
      if (!gesture.moved && Math.hypot(dx, dy) < 6) return
      gesture.moved = true
      const hand = editable[gesture.side]
      hand[0] = clamp(
        gesture.initial[0] + (dx * 3) / canvas.clientWidth,
        -0.93,
        0.93,
      )
      hand[1] = clamp(
        gesture.initial[1] - (dy * 2.4) / canvas.clientHeight,
        0.65,
        2.2,
      )
      return
    }
    if (!drag || !editable) return
    let point = pointerRay(e).ray.intersectPlane(drag.plane, new T.Vector3())
    if (!point) return
    let p = editable,
      dx = point.x - p.x,
      dz = point.z - p.z,
      u = Math.cos(p.yaw),
      v = Math.sin(p.yaw)
    p[drag.side] = [
      clamp(dx * u - dz * v, -0.93, 0.93),
      clamp(point.y + p.bend, 0.65, 2.2),
      clamp(-dx * v - dz * u, -0.45, 0.91),
    ]
  })
  canvas.addEventListener('pointercancel', (e) => {
    gestures.delete(e.pointerId)
    drag = start = null
  })
  canvas.addEventListener('pointerup', (e) => {
    const gesture = gestures.get(e.pointerId)
    gestures.delete(e.pointerId)
    if (gesture) {
      if (gesture.moved || gesture.owner !== editable || view !== 'Pessoa') {
        refresh()
        return
      }
      start = [gesture.x, gesture.y]
    }
    if (drag) {
      drag = start = null
      refresh()
      return
    }
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6)
      return
    let ray = pointerRay(e)
    for (let [id, g] of actors)
      if (
        !g.userData.self &&
        g.visible &&
        ray.intersectObjects(g.children.filter((m) => m.visible)).length
      )
        return click(null, id)
    let hit = ray.intersectObject(floor)[0]
    if (hit) click([hit.point.x, hit.point.z])
  })
  function body(p) {
    let group = new T.Group(),
      parts = [],
      dots = []
    scene.add(group)
    function limb(a, b, r, s, col = 0x252525) {
      let m = mesh(group, new T.CylinderGeometry(s, r, 1, 16), col)
      parts.push({ a, b, m })
    }
    limb('hip', 'body', 0.155, 0.184)
    limb('body', 'neck', 0.184, 0.21)
    limb('neck', 'head', 0.071, 0.06, 0x555555)
    for (let side of ['left', 'right']) {
      limb('hip', side + 'Knee', 0.099, 0.067, 0x181818)
      limb(side + 'Knee', side + 'Foot', 0.068, 0.047, 0x181818)
      limb(side + 'Shoulder', side + 'Elbow', 0.074, 0.054)
      limb(side + 'Elbow', side + 'Hand', 0.055, 0.036, 0x494949)
    }
    for (let k of [
      'head',
      'hip',
      'body',
      ...['left', 'right'].flatMap((side) =>
        ['Shoulder', 'Elbow', 'Hand', 'Foot', 'Knee'].map((j) => side + j),
      ),
    ]) {
      let r =
        k === 'head'
          ? 0.111
          : k === 'hip'
            ? 0.15
            : k === 'body'
              ? 0.18
              : k.includes('Shoulder')
                ? 0.078
                : 0.06
      let m = mesh(
        group,
        new T.SphereGeometry(r, 16, 12),
        k.includes('Hand') ? 0x888888 : 0x202020,
      )
      if (k.endsWith('Hand')) {
        // Orient the palm along the forearm, with the thumb facing inward.
        m.scale.set(0.94, 0.52, 1.18)
        const sign = k.startsWith('left') ? -1 : 1
        for (let i = 0; i < 4; i++) {
          const finger = mesh(
            m,
            new T.CapsuleGeometry(0.012, [0.044, 0.064, 0.072, 0.059][i], 4, 8),
            0x888888,
            sign * (i - 1.5) * 0.024,
            0,
            0.071,
          )
          finger.rotation.x = Math.PI * 0.46
        }
        const thumb = mesh(
          m,
          new T.CapsuleGeometry(0.017, 0.047, 4, 8),
          0x888888,
          sign * 0.061,
          0.012,
          0.021,
        )
        thumb.rotation.set(Math.PI / 2, 0, -sign * 0.63)
      }
      if (k === 'head') m.scale.y = 1.24
      if (k.includes('Foot')) m.scale.z = 2
      let d = mesh(
        group,
        new T.SphereGeometry(0.032, 12, 10),
        new T.MeshBasicMaterial({ depthTest: false }),
      )
      if (k.endsWith('Hand')) d.userData.side = k.slice(0, -4)
      dots.push({ k, m, d })
    }
    let shadow = mesh(
      group,
      new T.CircleGeometry(0.34, 36),
      new T.MeshBasicMaterial({ color: 0, opacity: 0.58, transparent: true }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.y = 1.6
    group.userData.update = (p, self) => {
      group.userData.self = self
      let j = p.joints,
        neck =
          j.leftShoulder && j.rightShoulder
            ? j.leftShoulder.map((x, i) => (x + j.rightShoulder[i]) / 2)
            : j.body
      let point = (k) => (k === 'neck' ? neck : j[k])
      for (let { m, a, b } of parts) {
        m.visible =
          (!self || b.endsWith('Hand') || b.endsWith('Elbow')) &&
          !!(point(a) && point(b))
        if (!m.visible) continue
        let u = new T.Vector3().fromArray(point(a)),
          v = new T.Vector3().fromArray(point(b))
        m.position.lerpVectors(u, v, 0.5)
        v.sub(u)
        m.scale.y = v.length()
        m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
      }
      for (let { k, m, d } of dots) {
        if (!j[k] || (self && !k.endsWith('Hand') && !k.endsWith('Elbow'))) {
          d.visible = m.visible = false
          continue
        }
        m.visible = true
        m.position.fromArray(j[k])
        if (k.endsWith('Hand')) {
          const elbow = j[k.replace('Hand', 'Elbow')]
          if (elbow) {
            const dir = m.position.clone().sub(new T.Vector3().fromArray(elbow))
            m.rotation.set(
              Math.asin(clamp(dir.normalize().y, -1, 1)),
              Math.atan2(-dir.x, -dir.z),
              0,
              'YXZ',
            )
            m.rotateY(Math.PI)
          }
        }
        d.position.copy(m.position)
        let handle = !self && editable?.id === p.id && d.userData.side
        d.visible = !!handle || c.bones
        d.scale.setScalar(handle ? 2.6 : 1)
        d.renderOrder = 10
        d.material.color.setScalar(j[k][3] ?? 1)
      }
      shadow.visible = !!j.hip
      if (j.hip) shadow.position.set(j.hip[0], 0.012, j.hip[2])
    }
    actors.set(p.id, group)
    return group
  }
  rebuild()
  return {
    rebuild,
    camera,
    project(data) {
      draw(sheet, data)
      screen.needsUpdate = true
    },
    render(people, a, p, selected, editing) {
      editable = editing ? p : null
      let w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      if (
        canvas.width !== Math.floor(w * gl.getPixelRatio()) ||
        canvas.height !== Math.floor(h * gl.getPixelRatio())
      )
        gl.setSize(w, h, false)
      let ratio = w / h,
        r =
          Math.max(c.width / ratio, c.length) * (view === 'Topo' ? 0.54 : 0.78)
      cam.aspect = ratio
      cam.fov = Math.max(
        view === 'Pessoa' ? 68 : 54,
        (2 * Math.atan(0.82 / ratio) * 180) / Math.PI,
      )
      Object.assign(ortho, {
        left: -r * ratio,
        right: r * ratio,
        top: r,
        bottom: -r,
      })
      eye.updateProjectionMatrix()
      if (view === 'Pessoa' && p) {
        cam.position.set(p.x, 1.63 - p.bend, p.z)
        cam.rotation.set(-0.18, p.yaw, 0, 'YXZ')
      }
      for (let [id, g] of actors)
        if (!people.some((p) => p.id === id)) {
          scene.remove(g)
          clear(g)
          actors.delete(id)
        }
      for (let item of people) {
        let g = actors.get(item.id) || body(item)
        g.userData.update(item, view === 'Pessoa' && item.id === p?.id)
      }
      for (let { m, vol, f } of fields) {
        m.visible = c.marks && f.visible
        m.material.opacity =
          selected === f.n
            ? 1
            : Math.min(
                1,
                (f.surface === 'ceiling'
                  ? 0.13
                  : f.surface === 'floor'
                    ? 0.64
                    : 0.45) +
                  a[f.n - 1] * 0.08,
              )
        vol.visible = c.volumes || selected === f.n
      }
      gl.render(scene, eye)
    },
  }
}
