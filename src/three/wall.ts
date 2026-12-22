import * as THREE from 'three'

// Background: a wall with soft window light on it. It's one flat shape covering
// the screen, with the colours worked out in the shader
export function makeWall() {
  // plain = 1 turns off the darker corners, for the cream ending
  const uniforms = {
    edge: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, c: { value: new THREE.Vector2() },
    asp: { value: 1 }, slats: { value: 0 }, pan: { value: 0 }, plain: { value: 0 },
  }
  const material = new THREE.ShaderMaterial({
    depthWrite: false, uniforms,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `varying vec2 p; uniform vec3 edge, glow; uniform vec2 c; uniform float asp, slats, pan, plain;
      float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 q = (p - c) * vec2(min(asp, 1.7), 1.0);
        float g = exp(-dot(q, q) * 0.85);
        vec2 r = vec2(p.x * asp * 0.8 + p.y * 0.55 + pan, p.y - p.x * asp * 0.28);
        float band = smoothstep(0.08, 0.36, abs(fract(r.y * 1.55 + 0.1) - 0.5)) * smoothstep(-1.5, -0.5, r.x) * (1.0 - smoothstep(0.7, 1.7, r.x));
        vec3 col = mix(edge, glow, clamp(g * (1.0 - 0.3 * slats) + band * 0.3 * slats * (0.35 + g), 0.0, 1.0));
        // Corners fall away a little, like the edge of a lit backdrop
        col *= 1.0 - 0.3 * (1.0 - plain) * smoothstep(0.75, 1.9, length(p * vec2(1.0, 0.9)));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(gl_FragCoord.xy) - 0.5) / 160.0;
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false; mesh.renderOrder = 5 // after the solid things, so it only fills in the gaps they leave
  return { mesh, uniforms }
}

// Soft shadow the bottle throws on the wall behind it
export function makeShade() {
  const opacity = { value: 0.4 }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 5.4), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { o: opacity },
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform float o; void main(){ float d = length(u * vec2(1.25, 1.0)); gl_FragColor = vec4(0.05, 0.0, 0.0, o * pow(smoothstep(1.0, 0.0, d), 1.6)); }',
  }))
  mesh.renderOrder = -5
  return { mesh, opacity }
}
