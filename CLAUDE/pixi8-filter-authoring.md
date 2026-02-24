# PixiJS 8 Custom Filter Authoring — Findings

## GLSL Version

PixiJS 8's `GlProgram` compiles shaders **without** a `#version 300 es` directive.
The shader runs as **GLSL ES 1.00** (or an unversioned profile treated that way by ANGLE).

Consequences:
- ❌ `textureSize(sampler2D, lod)` — not available (GLSL 300 es only)
- ❌ `dFdx()` / `dFdy()` — not available without `GL_OES_standard_derivatives`
- ✅ `in`/`out` / `texture()` / `for (int …)` — work (PixiJS preprocesses these)

## Getting Texture Resolution

Use `uInputSize` — PixiJS automatically populates it for every filter render call.

```glsl
uniform vec4 uInputSize;   // declare in fragment shader (not in csUniforms)
// uInputSize.xy = (width, height)
// uInputSize.zw = (1/width, 1/height)

vec2 px  = uInputSize.zw;
vec2 res = uInputSize.xy;
```

The uniform is set by PixiJS's global filter pipeline via name lookup — it just needs to
be declared in the shader source.

## Uniform Resources (GL path)

In `GlProgram`, all entries in a named resource group become individual `uniform float`
(or `uniform vec*`) locations in the linked GL program. They must be declared in the
fragment shader source to be usable:

```glsl
uniform float uCrossSize;
uniform float uLightStr;
uniform float uVignette;
```

```js
resources: {
  csUniforms: {
    uCrossSize: { value: 14,  type: 'f32' },
    uLightStr:  { value: 1.0, type: 'f32' },
    uVignette:  { value: 1.0, type: 'f32' },
    _pad0:      { value: 0,   type: 'f32' }  // see WGSL note below
  }
}
```

`this.uniforms = this.resources.csUniforms.uniforms` exposes them via getters/setters.

## WGSL Uniform Buffer Alignment

WebGPU requires uniform buffers to be multiples of **16 bytes**.
Each `f32` field = 4 bytes → always pad to a multiple of 4 fields.

| Fields | Bytes | Multiple of 16? |
|--------|-------|-----------------|
| 3 f32  | 12    | ❌ needs 1 pad  |
| 4 f32  | 16    | ✅              |
| 7 f32  | 28    | ❌ needs 1 pad  |
| 8 f32  | 32    | ✅              |

Add `_pad0: { value: 0, type: 'f32' }` entries to reach the next 16-byte boundary.
The corresponding WGSL struct field can be named anything valid (e.g. `_pad0: f32`).

## WGSL — Reading uInputSize

PixiJS 8 provides global filter uniforms at `@group(0) @binding(0)`. Declare the struct
to access them (layout from pixi-filters v6):

```wgsl
struct GlobalFilterUniforms {
    uInputSize:     vec4<f32>,
    uInputPixel:    vec4<f32>,
    uInputClamp:    vec4<f32>,
    uOutputFrame:   vec4<f32>,
    uGlobalFrame:   vec4<f32>,
    uOutputTexture: vec4<f32>,
};
@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;

// Usage:
let px  = gfu.uInputSize.zw;
let res = gfu.uInputSize.xy;
```

## Standard Binding Layout (GL + WGSL)

| Slot              | GL name       | WGSL                          |
|-------------------|---------------|-------------------------------|
| Input texture     | `uTexture`    | `@group(0) @binding(1)`       |
| Sampler           | —             | `@group(0) @binding(2)`       |
| Filter uniforms   | flat uniforms | `@group(1) @binding(0)`       |
| Global (PixiJS)   | auto by name  | `@group(0) @binding(0) (gfu)` |

## Gradient Computation in UV Space

When porting a Shadertoy/shaderoo shader that works in **pixel-space** coordinates,
central-difference gradients must divide by the **pixel-space epsilon**, not the UV step.

Shadertoy original (pixel coords):
```glsl
// eps = 0.1 pixels
vec2 grad = (getVal(coord + eps) - getVal(coord - eps)) / (2.0 * eps);
// result = dLum/dpixel ✓
```

Wrong UV port (inflates gradient by ~res.x):
```glsl
float e = 0.1 * px.x;  // UV step = 0.1px in UV
vec2 grad = (...diff...) / (2.0 * e);
// result = dLum/dUV = dLum/dpixel * res.x  ← WRONG, ~1920x too large
```

Correct UV port:
```glsl
float e = 0.1 * px.x;  // UV step = 0.1px in UV
vec2 grad = (...diff...) / 0.2;  // divide by pixel-eps constant (2 * 0.1)
// result = dLum/dpixel ✓
```

The large gradient made `diff ≈ 0` everywhere → the filter rendered as a faint blur.

## Shadertoy → PixiJS 8 Checklist

- [ ] `iChannel0` → `uTexture` / `vTextureCoord`
- [ ] `fragCoord/iResolution.xy` → `vTextureCoord` (UV)
- [ ] `iResolution.xy` → `uInputSize.xy`
- [ ] `texture(ch, uv, lodBias)` → approximate with box blur at proportional radius
- [ ] `iChannel0.w` (alpha-as-lum) → compute `dot(color.rgb, vec3(0.299, 0.587, 0.114))`
- [ ] `iChannel1` (noise texture) → hash function (e.g. `fract(sin(dot(p,…)) * N)`)
- [ ] Gradient division: use pixel-space epsilon, not UV-space step
- [ ] No `textureSize`, no `dFdx/dFdy` — use `uInputSize` instead
