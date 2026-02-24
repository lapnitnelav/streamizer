import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// GL (WebGL) fragment shader — uLineBlend: line opacity, uBgBlend: video bleed-through in gaps
const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uLineBlend;
uniform float uBgBlend;

void main(void) {
    vec4 texColor = texture(uTexture, vTextureCoord.xy);
    float lum = length(texColor.rgb);

    finalColor = texColor * uBgBlend;

    if (lum < 1.00 && mod(gl_FragCoord.x + gl_FragCoord.y, 10.0) == 0.0)
        finalColor = vec4(0.0, 0.0, 0.0, uLineBlend);

    if (lum < 0.75 && mod(gl_FragCoord.x - gl_FragCoord.y, 10.0) == 0.0)
        finalColor = vec4(0.0, 0.0, 0.0, uLineBlend);

    if (lum < 0.50 && mod(gl_FragCoord.x + gl_FragCoord.y - 5.0, 10.0) == 0.0)
        finalColor = vec4(0.0, 0.0, 0.0, uLineBlend);

    if (lum < 0.30 && mod(gl_FragCoord.x - gl_FragCoord.y - 5.0, 10.0) == 0.0)
        finalColor = vec4(0.0, 0.0, 0.0, uLineBlend);
}
`

// WGSL (WebGPU) fragment shader — same logic
const WGSL_FRAGMENT = `
struct CrosshatchBlendUniforms {
    uLineBlend: f32,
    uBgBlend: f32,
};

@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> crosshatchBlendUniforms: CrosshatchBlendUniforms;

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let texColor: vec4<f32> = textureSample(uTexture, uSampler, uv);
    let lum: f32 = length(texColor.rgb);
    let lb: f32 = crosshatchBlendUniforms.uLineBlend;
    let bb: f32 = crosshatchBlendUniforms.uBgBlend;

    if (lum < 1.00 && modulo(position.x + position.y, 10.0) == 0.0) {
        return vec4<f32>(0.0, 0.0, 0.0, lb);
    }
    if (lum < 0.75 && modulo(position.x - position.y, 10.0) == 0.0) {
        return vec4<f32>(0.0, 0.0, 0.0, lb);
    }
    if (lum < 0.50 && modulo(position.x + position.y - 5.0, 10.0) == 0.0) {
        return vec4<f32>(0.0, 0.0, 0.0, lb);
    }
    if (lum < 0.30 && modulo(position.x - position.y - 5.0, 10.0) == 0.0) {
        return vec4<f32>(0.0, 0.0, 0.0, lb);
    }
    return texColor * bb;
}

fn modulo(x: f32, y: f32) -> f32 {
    return x - y * floor(x / y);
}
`

export class CrossHatchBlendFilter extends Filter {
  constructor(options = {}) {
    const lineBlend = options.lineBlend ?? 1.0
    const bgBlend = options.bgBlend ?? 0.0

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
          uBgBlend: { value: bgBlend, type: 'f32' }
        }
      }
    })

    this.uniforms = this.resources.crosshatchBlendUniforms.uniforms
  }

  get lineBlend() { return this.uniforms.uLineBlend }
  set lineBlend(v) { this.uniforms.uLineBlend = v }

  get bgBlend() { return this.uniforms.uBgBlend }
  set bgBlend(v) { this.uniforms.uBgBlend = v }
}
