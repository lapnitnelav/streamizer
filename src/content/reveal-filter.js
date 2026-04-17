import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// Progressive strip-scan reveal filter.
// progress=0 → all transparent (original video shows through canvas)
// progress=1 → fully revealed
//
// uDirection: 0=L→R  1=R→L  2=B→T  3=T→B
//
// Each direction sweeps in strips along the primary axis; within each strip
// the secondary axis is scanned smoothly.
//   L→R: vertical strips activate left-to-right, each scanned top-to-bottom
//   R→L: vertical strips activate right-to-left, each scanned top-to-bottom
//   B→T: horizontal strips activate bottom-to-top, each scanned left-to-right
//   T→B: horizontal strips activate top-to-bottom, each scanned left-to-right
//
// uStrips: number of strips (default 20)

const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uProgress;
uniform float uDirection;
uniform float uStrips;

void main() {
    vec2 uv = vTextureCoord;
    float N = uStrips;
    float primary, secondary, aaScale;
    if (uDirection < 0.5) {
        primary = uv.x; secondary = uv.y; aaScale = uInputSize.y;
    } else if (uDirection < 1.5) {
        primary = 1.0 - uv.x; secondary = uv.y; aaScale = uInputSize.y;
    } else if (uDirection < 2.5) {
        primary = 1.0 - uv.y; secondary = uv.x; aaScale = uInputSize.x;
    } else {
        primary = uv.y; secondary = uv.x; aaScale = uInputSize.x;
    }
    // t in [0,1]: when progress reaches t this pixel gets revealed.
    // Strip index determines when the strip activates; secondary determines
    // how far down/across the strip the front has progressed.
    float t  = (floor(primary * N) + secondary) / N;
    // Remap t to (aa, 1-aa) so progress=0 → all hidden, progress=1 → all shown.
    float aa = 2.0 / (N * aaScale);
    t = aa + (1.0 - 2.0 * aa) * t;
    float reveal = smoothstep(t - aa, t + aa, uProgress);
    finalColor = texture(uTexture, uv) * reveal;
}
`

const WGSL_FRAGMENT = `
struct GlobalFilterUniforms {
    uInputSize:     vec4<f32>,
    uInputPixel:    vec4<f32>,
    uInputClamp:    vec4<f32>,
    uOutputFrame:   vec4<f32>,
    uGlobalFrame:   vec4<f32>,
    uOutputTexture: vec4<f32>,
};
@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;

struct RevealUniforms {
    uProgress:  f32,
    uDirection: f32,
    uStrips:    f32,
    _pad0:      f32,
};

@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> rvUniforms: RevealUniforms;

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let progress  = rvUniforms.uProgress;
    let direction = rvUniforms.uDirection;
    let N         = rvUniforms.uStrips;
    var primary:   f32 = uv.x;
    var secondary: f32 = uv.y;
    var aaScale:   f32 = gfu.uInputSize.y;
    if (direction < 0.5) {
        primary = uv.x; secondary = uv.y; aaScale = gfu.uInputSize.y;
    } else if (direction < 1.5) {
        primary = 1.0 - uv.x; secondary = uv.y; aaScale = gfu.uInputSize.y;
    } else if (direction < 2.5) {
        primary = 1.0 - uv.y; secondary = uv.x; aaScale = gfu.uInputSize.x;
    } else {
        primary = uv.y; secondary = uv.x; aaScale = gfu.uInputSize.x;
    }
    var t  = (floor(primary * N) + secondary) / N;
    let aa = 2.0 / (N * aaScale);
    t = aa + (1.0 - 2.0 * aa) * t;
    let reveal = smoothstep(t - aa, t + aa, progress);
    return textureSample(uTexture, uSampler, uv) * reveal;
}
`

export class RevealFilter extends Filter {
  constructor() {
    const gpuProgram = GpuProgram.from({
      vertex:   { source: wgslVertex,    entryPoint: 'mainVertex'   },
      fragment: { source: WGSL_FRAGMENT, entryPoint: 'mainFragment' }
    })

    const glProgram = GlProgram.from({
      vertex,
      fragment: GL_FRAGMENT,
      name: 'reveal-filter'
    })

    super({
      gpuProgram,
      glProgram,
      resources: {
        rvUniforms: {
          uProgress:  { value: 1.0, type: 'f32' },
          uDirection: { value: 0,   type: 'f32' },
          uStrips:    { value: 20,  type: 'f32' },
          _pad0:      { value: 0,   type: 'f32' }
        }
      }
    })

    this.uniforms = this.resources.rvUniforms.uniforms
  }

  get progress()    { return this.uniforms.uProgress }
  set progress(v)   { this.uniforms.uProgress = v }

  get direction()   { return this.uniforms.uDirection }
  set direction(v)  { this.uniforms.uDirection = v }

  get strips()      { return this.uniforms.uStrips }
  set strips(v)     { this.uniforms.uStrips = v }
}
