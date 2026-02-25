import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// Ballpoint pen effect.
// Sobel edge detection + two filtering stages:
//   1. Continuity check — edge must also be strong ±uEdgeLen px along the tangent
//      (suppresses isolated speckles and short noise edges)
//   2. Density control — local luminance variance raises the ink threshold in
//      busy/textured areas so only the strongest contours survive there

const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uStrength;
uniform float uEdgeStr;
uniform float uEdgeLen;
uniform float uVignette;
uniform float uDensity;
uniform float uDensityRadius;

float luma(vec4 c) {
    return dot(c.rgb, vec3(0.299, 0.587, 0.114));
}

float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash(i),                    hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)),   hash(i + vec2(1.0, 1.0)), u.x),
        u.y
    );
}

// 4-tap corner gradient — returns (gx, gy, magnitude)
vec3 edgeAt(vec2 uv_, vec2 px_) {
    float tl = luma(texture(uTexture, uv_ + vec2(-px_.x, -px_.y)));
    float tr = luma(texture(uTexture, uv_ + vec2( px_.x, -px_.y)));
    float bl = luma(texture(uTexture, uv_ + vec2(-px_.x,  px_.y)));
    float br = luma(texture(uTexture, uv_ + vec2( px_.x,  px_.y)));
    float gx = -tl + tr - bl + br;
    float gy = -tl - tr + bl + br;
    return vec3(gx, gy, sqrt(gx*gx + gy*gy));
}

void main() {
    vec2 uv        = vTextureCoord;
    vec2 px        = uInputSize.zw;
    vec2 res       = uInputSize.xy;
    vec2 fragCoord = uv * res;

    // --- Stage 1: continuity check along edge tangent ---
    vec3 e0   = edgeAt(uv, px);
    vec2 tang = vec2(-e0.y, e0.x) / max(e0.z, 0.001);
    vec2 step = tang * px * uEdgeLen;
    float e1  = edgeAt(uv + step, px).z;
    float e2  = edgeAt(uv - step, px).z;
    float edge = min(e0.z, min(e1, e2));

    // --- Stage 2: local density — luminance variance at ~12 px radius ---
    float r    = px.x * uDensityRadius;
    float lumC = luma(texture(uTexture, uv));
    float lumN = luma(texture(uTexture, uv + vec2( 0.0,  -r)));
    float lumS = luma(texture(uTexture, uv + vec2( 0.0,   r)));
    float lumE = luma(texture(uTexture, uv + vec2( r,   0.0)));
    float lumW = luma(texture(uTexture, uv + vec2(-r,   0.0)));
    float localVar = (abs(lumN - lumC) + abs(lumS - lumC)
                    + abs(lumE - lumC) + abs(lumW - lumC)) * 0.25;

    // Raise the effective threshold in busy areas
    float threshold = (1.0 / uEdgeStr) + localVar * uDensity;
    float lineAlpha = smoothstep(0.0, threshold, edge);

    // --- Paper grain ---
    float grain = vnoise(fragCoord * 1.1 / 8.0)
                - vnoise((fragCoord * 1.1 + vec2(1.0, -1.0) * 1.5) / 8.0);

    // --- Cream paper + dark ballpoint ink ---
    vec3 paper  = vec3(0.94, 0.91, 0.84) * (1.0 + 0.06 * grain);
    vec3 ink    = vec3(0.04, 0.05, 0.14);
    vec3 result = mix(paper, ink, lineAlpha);

    // --- Vignette ---
    vec2 sc    = (uv - 0.5) * vec2(1.0, res.y / res.x);
    float vign = 1.0 - uVignette * 0.3 * dot(sc * 2.0, sc * 2.0);
    vign *= 1.0 - uVignette * 0.7 * exp(-sin(uv.x * 3.14159) * 40.0);
    vign *= 1.0 - uVignette * 0.7 * exp(-sin(uv.y * 3.14159) * 20.0);
    result *= vign;

    vec4 videoCol = texture(uTexture, uv);
    finalColor = vec4(mix(videoCol.rgb, result, uStrength), videoCol.a);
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

// 6 active fields — padded to 8×f32 = 32 bytes for WebGPU alignment
struct BallpointUniforms {
    uStrength:      f32,
    uEdgeStr:       f32,
    uEdgeLen:       f32,
    uVignette:      f32,
    uDensity:       f32,
    uDensityRadius: f32,
    _pad0:          f32,
    _pad1:          f32,
};

@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> bpUniforms: BallpointUniforms;

fn luma(c: vec4<f32>) -> f32 {
    return dot(c.rgb, vec3<f32>(0.299, 0.587, 0.114));
}

fn hash(p: vec2<f32>) -> f32 {
    var q = fract(p * vec2<f32>(127.1, 311.7));
    let d = dot(q, q + vec2<f32>(45.32, 45.32));
    q += vec2<f32>(d, d);
    return fract(q.x * q.y);
}

fn vnoise(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (vec2<f32>(3.0) - 2.0 * f);
    return mix(
        mix(hash(i),                       hash(i + vec2<f32>(1.0, 0.0)), u.x),
        mix(hash(i + vec2<f32>(0.0, 1.0)), hash(i + vec2<f32>(1.0, 1.0)), u.x),
        u.y
    );
}

fn edgeAt(uv_: vec2<f32>, px_: vec2<f32>) -> vec3<f32> {
    let tl = luma(textureSample(uTexture, uSampler, uv_ + vec2<f32>(-px_.x, -px_.y)));
    let tr = luma(textureSample(uTexture, uSampler, uv_ + vec2<f32>( px_.x, -px_.y)));
    let bl = luma(textureSample(uTexture, uSampler, uv_ + vec2<f32>(-px_.x,  px_.y)));
    let br = luma(textureSample(uTexture, uSampler, uv_ + vec2<f32>( px_.x,  px_.y)));
    let gx = -tl + tr - bl + br;
    let gy = -tl - tr + bl + br;
    return vec3<f32>(gx, gy, sqrt(gx*gx + gy*gy));
}

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let strength      = bpUniforms.uStrength;
    let edgeStr       = bpUniforms.uEdgeStr;
    let edgeLen       = bpUniforms.uEdgeLen;
    let vignette      = bpUniforms.uVignette;
    let density       = bpUniforms.uDensity;
    let densityRadius = bpUniforms.uDensityRadius;
    let px        = gfu.uInputSize.zw;
    let res       = gfu.uInputSize.xy;
    let fragCoord = uv * res;

    let e0   = edgeAt(uv, px);
    let tang = vec2<f32>(-e0.y, e0.x) / max(e0.z, 0.001);
    let step = tang * px * edgeLen;
    let e1   = edgeAt(uv + step, px).z;
    let e2   = edgeAt(uv - step, px).z;
    let edge = min(e0.z, min(e1, e2));

    let r     = px.x * densityRadius;
    let lumC  = luma(textureSample(uTexture, uSampler, uv));
    let lumN  = luma(textureSample(uTexture, uSampler, uv + vec2<f32>( 0.0, -r)));
    let lumS  = luma(textureSample(uTexture, uSampler, uv + vec2<f32>( 0.0,  r)));
    let lumE  = luma(textureSample(uTexture, uSampler, uv + vec2<f32>( r,  0.0)));
    let lumW  = luma(textureSample(uTexture, uSampler, uv + vec2<f32>(-r,  0.0)));
    let localVar  = (abs(lumN - lumC) + abs(lumS - lumC)
                   + abs(lumE - lumC) + abs(lumW - lumC)) * 0.25;

    let threshold = (1.0 / edgeStr) + localVar * density;
    let lineAlpha = smoothstep(0.0, threshold, edge);

    let grain  = vnoise(fragCoord * 1.1 / 8.0)
               - vnoise((fragCoord * 1.1 + vec2<f32>(1.0, -1.0) * 1.5) / 8.0);

    let paper  = vec3<f32>(0.94, 0.91, 0.84) * (1.0 + 0.06 * grain);
    let ink    = vec3<f32>(0.04, 0.05, 0.14);
    var result = mix(paper, ink, lineAlpha);

    let sc   = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, res.y / res.x);
    var vig  = 1.0 - vignette * 0.3 * dot(sc * 2.0, sc * 2.0);
    vig     *= 1.0 - vignette * 0.7 * exp(-sin(uv.x * 3.14159) * 40.0);
    vig     *= 1.0 - vignette * 0.7 * exp(-sin(uv.y * 3.14159) * 20.0);
    result  *= vig;

    let videoCol = textureSample(uTexture, uSampler, uv);
    return vec4<f32>(mix(videoCol.rgb, result, strength), videoCol.a);
}
`

export class BallpointFilter extends Filter {
  constructor(options = {}) {
    const strength      = options.strength      ?? 1.0
    const edgeStr       = options.edgeStr       ?? 8.0
    const edgeLen       = options.edgeLen       ?? 12.0
    const vignette      = options.vignette      ?? 1.0
    const density       = options.density       ?? 3.0
    const densityRadius = options.densityRadius ?? 24.0

    const gpuProgram = GpuProgram.from({
      vertex:   { source: wgslVertex,    entryPoint: 'mainVertex'   },
      fragment: { source: WGSL_FRAGMENT, entryPoint: 'mainFragment' }
    })

    const glProgram = GlProgram.from({
      vertex,
      fragment: GL_FRAGMENT,
      name: 'ballpoint-filter'
    })

    super({
      gpuProgram,
      glProgram,
      resources: {
        bpUniforms: {
          uStrength:      { value: strength,      type: 'f32' },
          uEdgeStr:       { value: edgeStr,       type: 'f32' },
          uEdgeLen:       { value: edgeLen,       type: 'f32' },
          uVignette:      { value: vignette,      type: 'f32' },
          uDensity:       { value: density,       type: 'f32' },
          uDensityRadius: { value: densityRadius, type: 'f32' },
          _pad0:          { value: 0,             type: 'f32' },
          _pad1:          { value: 0,             type: 'f32' }
        }
      }
    })

    this.uniforms = this.resources.bpUniforms.uniforms
  }

  get strength()   { return this.uniforms.uStrength }
  set strength(v)  { this.uniforms.uStrength = v }

  get edgeStr()    { return this.uniforms.uEdgeStr }
  set edgeStr(v)   { this.uniforms.uEdgeStr = v }

  get edgeLen()    { return this.uniforms.uEdgeLen }
  set edgeLen(v)   { this.uniforms.uEdgeLen = v }

  get vignette()   { return this.uniforms.uVignette }
  set vignette(v)  { this.uniforms.uVignette = v }

  get density()         { return this.uniforms.uDensity }
  set density(v)        { this.uniforms.uDensity = v }

  get densityRadius()   { return this.uniforms.uDensityRadius }
  set densityRadius(v)  { this.uniforms.uDensityRadius = v }
}
