import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// Cross-stitch embroidery effect (adapted from shaderoo.org/KQ0Lsl).
// Builds per-stitch normals from luminance gradients + hash noise, applies
// diffuse lighting to simulate woven thread bumps, adds color bleeding,
// SSAO-like seam shading, and a vignette.
//
// Resolution is read from uInputSize (vec4: w, h, 1/w, 1/h) — PixiJS
// populates this automatically for every filter; no apply() override needed.

const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
// PixiJS built-in: (width, height, 1/width, 1/height) of the filter input texture
uniform vec4 uInputSize;
uniform float uCrossSize;
uniform float uLightStr;
uniform float uVignette;

float hash(vec2 p) {
    p = fract(p * vec2(234.34, 435.346));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
}

vec2 hash2(vec2 p) {
    return vec2(hash(p), hash(p + vec2(341.2, 127.6)));
}

float getLum(vec4 c) { return dot(c.rgb, vec3(0.299, 0.587, 0.114)); }

vec4 blur9(vec2 uv, vec2 step) {
    vec4 c = vec4(0.0);
    for (int x = -1; x <= 1; x++)
        for (int y = -1; y <= 1; y++)
            c += texture(uTexture, uv + vec2(float(x), float(y)) * step);
    return c / 9.0;
}

float sampleLum(vec2 uv) { return getLum(texture(uTexture, uv)); }

void main() {
    vec2 uv  = vTextureCoord;
    vec2 px  = uInputSize.zw;   // (1/width, 1/height)
    vec2 res = uInputSize.xy;   // (width,   height)

    // Per-stitch noise at two spatial frequencies (replaces iChannel1 noise texture).
    // Cells at crossSize*4 / crossSize so groups of stitches share direction.
    vec2 rnd  = hash2(floor(gl_FragCoord.xy / (uCrossSize * 4.0))) - 0.5;
    vec2 rnd2 = hash2(floor(gl_FragCoord.xy /  uCrossSize) + 31.3) - 0.5;

    // Base + blurred samples (approximate LOD ~0.85 and LOD ~3 from original)
    vec4 col  = texture(uTexture, uv);
    vec4 col1 = blur9(uv, px * 0.75);
    vec4 col2 = blur9(uv, px * max(uCrossSize * 0.5, 3.0));

    float lumCol  = getLum(col);
    float lumCol1 = getLum(col1);
    float lumCol2 = getLum(col2);

    // Luminance gradient at fine (0.1px) and coarse (2px) scale.
    // Divide by pixel-space eps (0.2, 4.0) — NOT the UV step — to get
    // dLum/dpixel, matching the original shader's pixel-coordinate formula.
    vec2 grad1 = vec2(
        sampleLum(uv + vec2(0.1*px.x,     0.0)) - sampleLum(uv - vec2(0.1*px.x,     0.0)),
        sampleLum(uv + vec2(0.0,     0.1*px.y)) - sampleLum(uv - vec2(0.0,     0.1*px.y))
    ) / 0.2;
    vec2 grad2 = vec2(
        sampleLum(uv + vec2(2.0*px.x,     0.0)) - sampleLum(uv - vec2(2.0*px.x,     0.0)),
        sampleLum(uv + vec2(0.0,     2.0*px.y)) - sampleLum(uv - vec2(0.0,     2.0*px.y))
    ) / 4.0;

    // Normal from gradient + noise (matches original formula)
    vec3 n = normalize(vec3(-grad1 - 2.0*grad2 + 0.75*rnd + 0.3*rnd2, 1.5));

    // Diffuse + ambient
    float diff = clamp(dot(n, normalize(vec3(0.5, 0.05, 1.0))), 0.0, 1.0);
    float amb  = 0.5;

    vec3 colCS = mix(
        ((col1.rgb - 0.5) * 2.0 + 0.5) * amb,
        0.15*col.rgb + 0.55*col1.rgb + 0.3*col2.rgb,
        diff
    ) * (0.5 + 0.5 * sqrt(lumCol));

    // Color bleeding (low-freq color bleed into final)
    colCS = mix(colCS, col2.rgb, 0.2);

    // SSAO-like thread-seam shading (luminance diff across blur scales)
    float ssao = clamp(1.0 - (0.75*(lumCol2 - lumCol1) - 0.25*(lumCol1 - lumCol)) * 0.2, 0.0, 1.0);
    colCS *= ssao;

    // Vignette
    vec2 sc = (uv - 0.5) * 2.0;
    vec2 ds = (uv - 0.5) * vec2(1.0, res.y / res.x);
    colCS *= (1.0 - uVignette * 1.5 * dot(ds, ds)) * 1.1
           * (1.0 - smoothstep(0.9, 1.4, abs(sc.x)))
           * (1.0 - smoothstep(0.9, 1.4, abs(sc.y)));

    finalColor = vec4(mix(col.rgb, max(colCS, vec3(0.0)), uLightStr), col.a);
}
`

// Global filter uniforms struct — PixiJS 8 populates this at group(0) binding(0).
// Layout matches pixi-filters convention (ZoomBlurFilter, etc.).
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

fn hash2(p: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(hash(p), hash(p + vec2<f32>(341.2, 127.6)));
}

fn getLum(c: vec4<f32>) -> f32 { return dot(c.rgb, vec3<f32>(0.299, 0.587, 0.114)); }

fn blur9(uv: vec2<f32>, step: vec2<f32>) -> vec4<f32> {
    var c = vec4<f32>(0.0);
    for (var x: i32 = -1; x <= 1; x = x + 1) {
        for (var y: i32 = -1; y <= 1; y = y + 1) {
            c += textureSample(uTexture, uSampler, uv + vec2<f32>(f32(x), f32(y)) * step);
        }
    }
    return c / 9.0;
}

fn sampleLum(uv: vec2<f32>) -> f32 { return getLum(textureSample(uTexture, uSampler, uv)); }

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let crossSize = csUniforms.uCrossSize;
    let lightStr  = csUniforms.uLightStr;
    let vignette  = csUniforms.uVignette;

    let px  = gfu.uInputSize.zw;
    let res = gfu.uInputSize.xy;

    let rnd  = hash2(floor(position.xy / (crossSize * 4.0))) - vec2<f32>(0.5);
    let rnd2 = hash2(floor(position.xy /  crossSize) + vec2<f32>(31.3)) - vec2<f32>(0.5);

    let col  = textureSample(uTexture, uSampler, uv);
    let col1 = blur9(uv, px * 0.75);
    let col2 = blur9(uv, px * max(crossSize * 0.5, 3.0));

    let lumCol  = getLum(col);
    let lumCol1 = getLum(col1);
    let lumCol2 = getLum(col2);

    let grad1 = vec2<f32>(
        sampleLum(uv + vec2<f32>(0.1*px.x,      0.0)) - sampleLum(uv - vec2<f32>(0.1*px.x,      0.0)),
        sampleLum(uv + vec2<f32>(0.0,      0.1*px.y)) - sampleLum(uv - vec2<f32>(0.0,      0.1*px.y))
    ) / 0.2;
    let grad2 = vec2<f32>(
        sampleLum(uv + vec2<f32>(2.0*px.x,      0.0)) - sampleLum(uv - vec2<f32>(2.0*px.x,      0.0)),
        sampleLum(uv + vec2<f32>(0.0,      2.0*px.y)) - sampleLum(uv - vec2<f32>(0.0,      2.0*px.y))
    ) / 4.0;

    let n = normalize(vec3<f32>(-grad1 - 2.0*grad2 + 0.75*rnd + 0.3*rnd2, 1.5));

    let diff = clamp(dot(n, normalize(vec3<f32>(0.5, 0.05, 1.0))), 0.0, 1.0);
    let amb  = 0.5_f32;

    var colCS = mix(
        ((col1.rgb - vec3<f32>(0.5)) * 2.0 + vec3<f32>(0.5)) * amb,
        0.15*col.rgb + 0.55*col1.rgb + 0.3*col2.rgb,
        diff
    ) * (0.5 + 0.5 * sqrt(lumCol));

    colCS = mix(colCS, col2.rgb, 0.2);

    let ssao = clamp(1.0 - (0.75*(lumCol2 - lumCol1) - 0.25*(lumCol1 - lumCol)) * 0.2, 0.0, 1.0);
    colCS *= ssao;

    let sc = (uv - vec2<f32>(0.5)) * 2.0;
    let ds = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, res.y / res.x);
    let vig = (1.0 - vignette * 1.5 * dot(ds, ds)) * 1.1
            * (1.0 - smoothstep(0.9, 1.4, abs(sc.x)))
            * (1.0 - smoothstep(0.9, 1.4, abs(sc.y)));
    colCS *= vig;

    return vec4<f32>(mix(col.rgb, max(colCS, vec3<f32>(0.0)), lightStr), col.a);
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
