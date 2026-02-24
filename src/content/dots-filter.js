import { Filter, GpuProgram, GlProgram } from 'pixi.js'
import { vertex, wgslVertex } from 'pixi-filters'

// Halftone dot screentone filter.
// Divides the screen into square cells; within each cell a circle is drawn
// whose radius scales with (1 - normLum) — darker pixels → bigger dot.
// uLumMin / uLumMax are set by the luminance probe for adaptive range.

const GL_FRAGMENT = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uLineBlend;
uniform float uBgBlend;
uniform float uCellSize;
uniform float uMaxDot;
uniform float uUseVideoColor;
uniform float uWhiteBg;
uniform float uLumMin;
uniform float uLumMax;

void main(void) {
    vec4 texColor = texture(uTexture, vTextureCoord.xy);
    float lum = length(texColor.rgb);
    float normLum = clamp((lum - uLumMin) / max(uLumMax - uLumMin, 0.001), 0.0, 1.0);
    vec3 dotColor = uUseVideoColor >= 0.5 ? texColor.rgb : vec3(0.0, 0.0, 0.0);

    float halfCell = uCellSize * 0.5;
    // Stagger odd rows by half a cell so dots nest between each other
    float row = floor(gl_FragCoord.y / uCellSize);
    float xShift = mod(row, 2.0) * halfCell;
    vec2 cellPos = mod(vec2(gl_FragCoord.x - xShift, gl_FragCoord.y), vec2(uCellSize));
    float dist = length(cellPos - vec2(halfCell));
    float dotRadius = (1.0 - normLum) * halfCell * uMaxDot;

    finalColor = uWhiteBg >= 0.5 ? vec4(1.0, 1.0, 1.0, 1.0) : texColor * uBgBlend;
    if (dist < dotRadius) {
        finalColor = vec4(dotColor, uLineBlend);
    }
}
`

const WGSL_FRAGMENT = `
struct DotsUniforms {
    uLineBlend: f32,
    uBgBlend: f32,
    uCellSize: f32,
    uMaxDot: f32,
    uUseVideoColor: f32,
    uWhiteBg: f32,
    uLumMin: f32,
    uLumMax: f32,
};

@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler: sampler;
@group(1) @binding(0) var<uniform> dotsUniforms: DotsUniforms;

@fragment
fn mainFragment(
    @location(0) uv: vec2<f32>,
    @builtin(position) position: vec4<f32>
) -> @location(0) vec4<f32> {
    let texColor = textureSample(uTexture, uSampler, uv);
    let lum = length(texColor.rgb);
    let lmn = dotsUniforms.uLumMin;
    let lmx = dotsUniforms.uLumMax;
    let normLum = clamp((lum - lmn) / max(lmx - lmn, 0.001), 0.0, 1.0);
    let dotColor = select(vec3<f32>(0.0, 0.0, 0.0), texColor.rgb, dotsUniforms.uUseVideoColor >= 0.5);

    let cellSize = dotsUniforms.uCellSize;
    let halfCell = cellSize * 0.5;
    // Stagger odd rows by half a cell so dots nest between each other
    let row = floor(position.y / cellSize);
    let xShift = modulo(row, 2.0) * halfCell;
    let cellPos = vec2<f32>(modulo(position.x - xShift, cellSize), modulo(position.y, cellSize));
    let dist = length(cellPos - vec2<f32>(halfCell));
    let dotRadius = (1.0 - normLum) * halfCell * dotsUniforms.uMaxDot;

    var color = select(texColor * dotsUniforms.uBgBlend, vec4<f32>(1.0, 1.0, 1.0, 1.0), dotsUniforms.uWhiteBg >= 0.5);
    if (dist < dotRadius) {
        color = vec4<f32>(dotColor, dotsUniforms.uLineBlend);
    }
    return color;
}

fn modulo(x: f32, y: f32) -> f32 {
    return x - y * floor(x / y);
}
`

export class DotsFilter extends Filter {
  constructor(options = {}) {
    const lineBlend    = options.lineBlend    ?? 1.0
    const bgBlend      = options.bgBlend      ?? 0.0
    const cellSize     = options.cellSize     ?? 8
    const maxDot       = options.maxDot       ?? 0.9
    const useVideoColor = options.useVideoColor ?? 0
    const whiteBg      = options.whiteBg      ?? 0
    const lumMin       = options.lumMin       ?? 0.0
    const lumMax       = options.lumMax       ?? 1.732

    const gpuProgram = GpuProgram.from({
      vertex: { source: wgslVertex, entryPoint: 'mainVertex' },
      fragment: { source: WGSL_FRAGMENT, entryPoint: 'mainFragment' }
    })

    const glProgram = GlProgram.from({
      vertex,
      fragment: GL_FRAGMENT,
      name: 'dots-filter'
    })

    super({
      gpuProgram,
      glProgram,
      resources: {
        dotsUniforms: {
          uLineBlend:     { value: lineBlend,     type: 'f32' },
          uBgBlend:       { value: bgBlend,       type: 'f32' },
          uCellSize:      { value: cellSize,      type: 'f32' },
          uMaxDot:        { value: maxDot,        type: 'f32' },
          uUseVideoColor: { value: useVideoColor, type: 'f32' },
          uWhiteBg:       { value: whiteBg,       type: 'f32' },
          uLumMin:        { value: lumMin,        type: 'f32' },
          uLumMax:        { value: lumMax,        type: 'f32' }
        }
      }
    })

    this.uniforms = this.resources.dotsUniforms.uniforms
  }

  get lineBlend()     { return this.uniforms.uLineBlend }
  set lineBlend(v)    { this.uniforms.uLineBlend = v }

  get bgBlend()       { return this.uniforms.uBgBlend }
  set bgBlend(v)      { this.uniforms.uBgBlend = v }

  get cellSize()      { return this.uniforms.uCellSize }
  set cellSize(v)     { this.uniforms.uCellSize = v }

  get maxDot()        { return this.uniforms.uMaxDot }
  set maxDot(v)       { this.uniforms.uMaxDot = v }

  get useVideoColor() { return this.uniforms.uUseVideoColor }
  set useVideoColor(v){ this.uniforms.uUseVideoColor = v }

  get whiteBg()       { return this.uniforms.uWhiteBg }
  set whiteBg(v)      { this.uniforms.uWhiteBg = v }

  get lumMin()        { return this.uniforms.uLumMin }
  set lumMin(v)       { this.uniforms.uLumMin = v }

  get lumMax()        { return this.uniforms.uLumMax }
  set lumMax(v)       { this.uniforms.uLumMax = v }
}
