import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// Cross-stitch embroidery effect.
// Each stitch cell samples color from its CENTER (flat per-cell color), then
// draws an explicit X pattern with a cream Aida canvas background between cells.

const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;   // (width, height, 1/width, 1/height) — PixiJS built-in
uniform float uCrossSize;
uniform float uLightStr;
uniform float uVignette;

float hash(vec2 p) {
    p = fract(p * vec2(234.34, 435.346));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
}

void main() {
    vec2 uv  = vTextureCoord;
    vec2 px  = uInputSize.zw;
    vec2 res = uInputSize.xy;

    // --- Flat per-stitch color ---
    // Use UV-space pixel position (vTextureCoord * res) for cell indexing so the
    // cell grid stays aligned with the texture. gl_FragCoord.y is flipped relative
    // to vTextureCoord.y in PixiJS FBO rendering, which would ghost the bottom half
    // onto the top half if used here.
    vec2 texPx     = uv * res;                          // pixel pos in texture space
    vec2 cellIdx   = floor(texPx / uCrossSize);
    vec2 cellCtrUV = (cellIdx + 0.5) * uCrossSize * px;
    vec4 stitchCol = texture(uTexture, cellCtrUV);
    vec4 origCol   = texture(uTexture, uv);

    // --- Position within cell [0, 1] ---
    vec2 p = fract(texPx / uCrossSize);

    // --- X pattern: perpendicular distance to each diagonal ---
    float d1 = abs(p.y - p.x)       * 0.7071;   // ↘ diagonal
    float d2 = abs(p.y + p.x - 1.0) * 0.7071;   // ↗ diagonal
    float tw = 0.22;                              // thread half-width in cell-space
    float aa = 1.5 * px.x / uCrossSize;          // ~1.5 px soft edge
    float thread = 1.0 - smoothstep(tw - aa, tw + aa, min(d1, d2));

    // --- Gap between cells (reveals canvas below) ---
    float gap = max(1.5 * px.x / uCrossSize, 0.04);
    float inCell = step(gap, p.x) * step(gap, p.y)
                 * step(p.x, 1.0 - gap) * step(p.y, 1.0 - gap);

    // --- Aida canvas (warm cream) with subtle per-cell weave noise ---
    float noise = hash(cellIdx) * 0.05 - 0.025;
    vec3 fabric = clamp(vec3(0.83, 0.79, 0.70) + noise, 0.0, 1.0);

    // --- Compose: fabric → thread color where X is drawn, shadowed gap ---
    vec3 result = mix(fabric, stitchCol.rgb, thread * inCell);
    result      = mix(fabric * 0.88, result, inCell);

    // --- Vignette ---
    vec2 sc = (uv - 0.5) * 2.0;
    vec2 ds = (uv - 0.5) * vec2(1.0, res.y / res.x);
    result *= (1.0 - uVignette * 1.5 * dot(ds, ds)) * 1.1
            * (1.0 - smoothstep(0.9, 1.4, abs(sc.x)))
            * (1.0 - smoothstep(0.9, 1.4, abs(sc.y)));

    finalColor = vec4(mix(origCol.rgb, result, uLightStr), origCol.a);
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

struct CrossStitchUniforms {
    uCrossSize: f32,
    uLightStr:  f32,
    uVignette:  f32,
    _pad0:      f32,
};

@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> csUniforms: CrossStitchUniforms;

fn hash(p: vec2<f32>) -> f32 {
    var q = fract(p * vec2<f32>(234.34, 435.346));
    let d = dot(q, q + vec2<f32>(34.23, 34.23));
    q = q + vec2<f32>(d, d);
    return fract(q.x * q.y);
}

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let crossSize = csUniforms.uCrossSize;
    let lightStr  = csUniforms.uLightStr;
    let vignette  = csUniforms.uVignette;
    let px        = gfu.uInputSize.zw;
    let res       = gfu.uInputSize.xy;

    let texPx     = uv * res;
    let cellIdx   = floor(texPx / crossSize);
    let cellCtrUV = (cellIdx + vec2<f32>(0.5)) * crossSize * px;
    let stitchCol = textureSample(uTexture, uSampler, cellCtrUV);
    let origCol   = textureSample(uTexture, uSampler, uv);

    let p  = fract(texPx / crossSize);
    let d1 = abs(p.y - p.x)       * 0.7071;
    let d2 = abs(p.y + p.x - 1.0) * 0.7071;
    let tw = 0.22_f32;
    let aa = 1.5 * px.x / crossSize;
    let thread = 1.0 - smoothstep(tw - aa, tw + aa, min(d1, d2));

    let gap    = max(1.5 * px.x / crossSize, 0.04);
    let inCell = step(gap, p.x) * step(gap, p.y)
               * step(p.x, 1.0 - gap) * step(p.y, 1.0 - gap);

    let noise  = hash(cellIdx) * 0.05 - 0.025;
    let fabric = clamp(vec3<f32>(0.83, 0.79, 0.70) + vec3<f32>(noise), vec3<f32>(0.0), vec3<f32>(1.0));

    var result = mix(fabric, stitchCol.rgb, thread * inCell);
    result     = mix(fabric * 0.88, result, inCell);

    let sc  = (uv - vec2<f32>(0.5)) * 2.0;
    let ds  = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, res.y / res.x);
    let vig = (1.0 - vignette * 1.5 * dot(ds, ds)) * 1.1
            * (1.0 - smoothstep(0.9, 1.4, abs(sc.x)))
            * (1.0 - smoothstep(0.9, 1.4, abs(sc.y)));
    result *= vig;

    return vec4<f32>(mix(origCol.rgb, result, lightStr), origCol.a);
}
`

export class CrossStitchFilter extends Filter {
  constructor(options = {}) {
    const crossSize = options.crossSize ?? 14
    const lightStr  = options.lightStr  ?? 1.0
    const vignette  = options.vignette  ?? 1.0

    const gpuProgram = GpuProgram.from({
      vertex:   { source: wgslVertex,    entryPoint: 'mainVertex'   },
      fragment: { source: WGSL_FRAGMENT, entryPoint: 'mainFragment' }
    })

    const glProgram = GlProgram.from({
      vertex,
      fragment: GL_FRAGMENT,
      name: 'crossstitch-filter'
    })

    super({
      gpuProgram,
      glProgram,
      resources: {
        csUniforms: {
          uCrossSize: { value: crossSize, type: 'f32' },
          uLightStr:  { value: lightStr,  type: 'f32' },
          uVignette:  { value: vignette,  type: 'f32' },
          _pad0:      { value: 0,         type: 'f32' }
        }
      }
    })

    this.uniforms = this.resources.csUniforms.uniforms
  }

  get crossSize() { return this.uniforms.uCrossSize }
  set crossSize(v) { this.uniforms.uCrossSize = v }

  get lightStr()  { return this.uniforms.uLightStr }
  set lightStr(v) { this.uniforms.uLightStr = v }

  get vignette()  { return this.uniforms.uVignette }
  set vignette(v) { this.uniforms.uVignette = v }
}
