import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// 8-level crosshatch progression:
//   1 (+45° diag)  → 2 (−45° diag)  → 3 (+45° offset)  → 4 (−45° offset)
//   5 (horizontal) → 6 (vertical)    → 7 (horiz offset)  → 8 (vert offset)
// uLevels gates how many layers are active (1–8).
// uUseVideoColor: 0 = black lines, 1 = lines use the video's pixel colour.
// uWhiteBg: 0 = video background (scaled by uBgBlend), 1 = solid white background.

const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uLineBlend;
uniform float uBgBlend;
uniform float uLevels;
uniform float uUseVideoColor;
uniform float uWhiteBg;
uniform float uLumMin;
uniform float uLumMax;

void main(void) {
    vec4 texColor = texture(uTexture, vTextureCoord.xy);
    float lum = length(texColor.rgb);
    // Normalise luminance to [0,1] within the probed scene range so thresholds
    // are always relative to the actual dynamic range of the current frame.
    float normLum = clamp((lum - uLumMin) / max(uLumMax - uLumMin, 0.001), 0.0, 1.0);
    vec3 lineColor = uUseVideoColor >= 0.5 ? texColor.rgb : vec3(0.0, 0.0, 0.0);

    finalColor = uWhiteBg >= 0.5 ? vec4(1.0, 1.0, 1.0, 1.0) : texColor * uBgBlend;

    if (uLevels >= 1.0 && normLum < 1.00 && mod(gl_FragCoord.x + gl_FragCoord.y, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 2.0 && normLum < 0.85 && mod(gl_FragCoord.x - gl_FragCoord.y, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 3.0 && normLum < 0.70 && mod(gl_FragCoord.x + gl_FragCoord.y - 5.0, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 4.0 && normLum < 0.55 && mod(gl_FragCoord.x - gl_FragCoord.y - 5.0, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 5.0 && normLum < 0.42 && mod(gl_FragCoord.y, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 6.0 && normLum < 0.30 && mod(gl_FragCoord.x, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 7.0 && normLum < 0.18 && mod(gl_FragCoord.y - 5.0, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);

    if (uLevels >= 8.0 && normLum < 0.08 && mod(gl_FragCoord.x - 5.0, 10.0) == 0.0)
        finalColor = vec4(lineColor, uLineBlend);
}
`

const WGSL_FRAGMENT = `
struct CrosshatchBlendUniforms {
    uLineBlend: f32,
    uBgBlend: f32,
    uLevels: f32,
    uUseVideoColor: f32,
    uWhiteBg: f32,
    uLumMin: f32,
    uLumMax: f32,
};

@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> crosshatchBlendUniforms: CrosshatchBlendUniforms;

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let texColor = textureSample(uTexture, uSampler, uv);
    let lum = length(texColor.rgb);
    let lb = crosshatchBlendUniforms.uLineBlend;
    let bb = crosshatchBlendUniforms.uBgBlend;
    let ul = crosshatchBlendUniforms.uLevels;
    let uvc = crosshatchBlendUniforms.uUseVideoColor;
    let wb  = crosshatchBlendUniforms.uWhiteBg;
    let lmn = crosshatchBlendUniforms.uLumMin;
    let lmx = crosshatchBlendUniforms.uLumMax;
    let normLum = clamp((lum - lmn) / max(lmx - lmn, 0.001), 0.0, 1.0);
    let lineColor = select(vec3<f32>(0.0, 0.0, 0.0), texColor.rgb, uvc >= 0.5);

    var color = select(texColor * bb, vec4<f32>(1.0, 1.0, 1.0, 1.0), wb >= 0.5);

    if (ul >= 1.0 && normLum < 1.00 && modulo(position.x + position.y, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 2.0 && normLum < 0.85 && modulo(position.x - position.y, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 3.0 && normLum < 0.70 && modulo(position.x + position.y - 5.0, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 4.0 && normLum < 0.55 && modulo(position.x - position.y - 5.0, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 5.0 && normLum < 0.42 && modulo(position.y, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 6.0 && normLum < 0.30 && modulo(position.x, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 7.0 && normLum < 0.18 && modulo(position.y - 5.0, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }
    if (ul >= 8.0 && normLum < 0.08 && modulo(position.x - 5.0, 10.0) == 0.0) {
        color = vec4<f32>(lineColor, lb);
    }

    return color;
}

fn modulo(x: f32, y: f32) -> f32 {
    return x - y * floor(x / y);
}
`

export class CrossHatchBlendFilter extends Filter {
  constructor(options = {}) {
    const lineBlend = options.lineBlend ?? 1.0
    const bgBlend = options.bgBlend ?? 0.0
    const levels = options.levels ?? 8
    const useVideoColor = options.useVideoColor ?? 0
    const whiteBg = options.whiteBg ?? 0
    // Default range covers full length(rgb) space: 0 → √3 ≈ 1.732.
    // The probe will tighten this to the actual scene range at runtime.
    const lumMin = options.lumMin ?? 0.0
    const lumMax = options.lumMax ?? 1.732

    const gpuProgram = GpuProgram.from({
      vertex: { source: wgslVertex, entryPoint: 'mainVertex' },
      fragment: { source: WGSL_FRAGMENT, entryPoint: 'mainFragment' }
    })

    const glProgram = GlProgram.from({
      vertex,
      fragment: GL_FRAGMENT,
      name: 'crosshatch-blend-filter'
    })

    super({
      gpuProgram,
      glProgram,
      resources: {
        crosshatchBlendUniforms: {
          uLineBlend: { value: lineBlend, type: 'f32' },
          uBgBlend: { value: bgBlend, type: 'f32' },
          uLevels: { value: levels, type: 'f32' },
          uUseVideoColor: { value: useVideoColor, type: 'f32' },
          uWhiteBg: { value: whiteBg, type: 'f32' },
          uLumMin: { value: lumMin, type: 'f32' },
          uLumMax: { value: lumMax, type: 'f32' }
        }
      }
    })

    this.uniforms = this.resources.crosshatchBlendUniforms.uniforms
  }

  get lineBlend() { return this.uniforms.uLineBlend }
  set lineBlend(v) { this.uniforms.uLineBlend = v }

  get bgBlend() { return this.uniforms.uBgBlend }
  set bgBlend(v) { this.uniforms.uBgBlend = v }

  get levels() { return this.uniforms.uLevels }
  set levels(v) { this.uniforms.uLevels = v }

  get useVideoColor() { return this.uniforms.uUseVideoColor }
  set useVideoColor(v) { this.uniforms.uUseVideoColor = v }

  get whiteBg() { return this.uniforms.uWhiteBg }
  set whiteBg(v) { this.uniforms.uWhiteBg = v }

  get lumMin() { return this.uniforms.uLumMin }
  set lumMin(v) { this.uniforms.uLumMin = v }

  get lumMax() { return this.uniforms.uLumMax }
  set lumMax(v) { this.uniforms.uLumMax = v }
}
